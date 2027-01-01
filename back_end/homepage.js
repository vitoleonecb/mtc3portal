import { recordActivity } from './services/activityService.js';
import express from 'express';
import { connection } from './app.js';
import dayjs from 'dayjs';
import bcrypt from 'bcrypt';
import { randomUUID } from 'crypto';
import rateLimit from 'express-rate-limit';
import notificationQueue from './queues/notificationQueue.js';
import { ensureWorkshopRsvpForCompletedPrompts } from './services/rsvpService.js';
import { getPromptContext } from './services/workshopAccessPolicy.js';
import { verifyGuestWorkshopToken } from './services/guestWorkshopLinks.js';
import { enqueueEmailConfirmation } from './services/emailConfirmation.js';
import { guestWorkshopSaveAccess } from './services/guestWorkshopSaveAccess.js';
import { saveGuestReminderChoice, readGuestReminder, reminderEnabled, enqueueGuestReminder } from './services/guestWorkshopReminder.js';
import {
  getMCAnalytics,
  getCLAnalytics,
  getDragAndDropAnalytics,
  getShortResponseAnalytics,
  getDropDownAnalytics,
  getSampleRaterAnalytics,
  getNotationAnalytics,
} from './services/analyticsService.js';

export const homepageRouter = express.Router();

const SALT_ROUNDS = 10;

const moduleOpenEmailSettings = {
  channel: 'email',
  module_open: true,
  last_day_reminder: false,
  materials_ready: false,
  workshop_rsvp: false,
  showcase_announcements: false,
  showcase_ticket: false,
};

function extractPublicResponseText(rawContent) {
  let parsed = rawContent;
  if (typeof parsed === 'string') {
    try { parsed = JSON.parse(parsed); } catch { return parsed.trim(); }
  }

  const parts = [];
  const collect = (value) => {
    if (value == null) return;
    if (typeof value === 'string' || typeof value === 'number') {
      const text = String(value).trim();
      if (text) parts.push(text);
      return;
    }
    if (Array.isArray(value)) {
      value.forEach(collect);
      return;
    }
    if (typeof value === 'object') {
      if (value.answer) collect(value.answer);
      if (value.notationResponse) collect(value.notationResponse);
      if (value.optionLabel) collect(value.optionLabel);
      if (value.keyName) collect(value.keyName);
      if (value.rating != null) {
        const rating = Number(value.rating);
        if (Number.isFinite(rating) && rating >= 1 && rating <= 5) collect(rating);
      }
      if (Array.isArray(value.options)) {
        value.options
          .filter((option) => option?.selected)
          .forEach((option) => collect(option.optionText));
      }
    }
  };

  collect(parsed);
  const text = parts.join(' ').replace(/\s+/g, ' ').trim();
  return text.length > 180 ? `${text.slice(0, 177)}...` : text;
}

async function getPublicAnalyticsForPrompt(promptId, templateId) {
  switch (Number(templateId)) {
    case 1: return getMCAnalytics(promptId);
    case 3: return getCLAnalytics(promptId);
    case 4: return getShortResponseAnalytics(promptId);
    case 6: return getDragAndDropAnalytics(promptId);
    case 7: return getSampleRaterAnalytics(promptId);
    case 8: return getNotationAnalytics(promptId);
    case 9: return getDropDownAnalytics(promptId);
    default: return null;
  }
}

// Rate limiter for the public batch response endpoint
const responseLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 5,                    // 5 submissions per IP per hour
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many submissions from this IP. Please try again later.' },
});

const guestProgressLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
});

const guestLinkLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
});

homepageRouter.post('/guest-progress', guestProgressLimiter, async (req, res) => {
  const guest = verifyGuestWorkshopToken(req.body?.guestToken, process.env.ACCESS_TOKEN_SECRET);
  if (!guest) return res.status(403).json({ error: 'This continuation link has expired or is invalid.' });

  try {
    const [[user]] = await connection.query(
      'SELECT user_id, email, user_type FROM users WHERE user_id = ? AND email = ? LIMIT 1',
      [guest.userId, guest.email]
    );
    if (!user || user.user_type !== 'guest') {
      return res.status(403).json({ error: 'This guest link is no longer available.' });
    }
    const [rows] = await connection.query(
      `SELECT wp.workshop_prompt_id AS promptId, wp.prompt_template_id AS templateId,
              wm.workshop_module_id AS moduleId, wr.workshop_response_content AS content
       FROM workshop_responses wr
       JOIN workshop_prompts wp ON wp.workshop_prompt_id = wr.workshop_prompt_id
       JOIN workshop_modules wm ON wm.workshop_module_id = wp.workshop_module_id
       WHERE wr.user_id = ? AND wm.workshop_id = ?`,
      [guest.userId, guest.workshopId]
    );
    const [[rsvp]] = await connection.query(
      'SELECT 1 FROM workshop_rsvps WHERE user_id = ? AND workshop_id = ? LIMIT 1',
      [guest.userId, guest.workshopId]
    );
    const reminder = await readGuestReminder(connection, guest.userId, guest.workshopId);
    return res.json({ workshopId: guest.workshopId, email: user.email, reminderOptIn: reminderEnabled(reminder), emailOwnershipProof: guest.emailOwnershipProof === true, rsvpEarned: Boolean(rsvp), responses: rows.map((row) => {
      let content = row.content;
      if (typeof content === 'string') {
        try { content = JSON.parse(content); } catch { /* Plain text response. */ }
      }
      return { ...row, content };
    }) });
  } catch (error) {
    console.error('Guest progress error:', error.message);
    return res.status(500).json({ error: 'Could not load workshop progress.' });
  }
});

homepageRouter.post('/guest-reminder', guestProgressLimiter, async (req, res) => {
  const guest = verifyGuestWorkshopToken(req.body?.guestToken, process.env.ACCESS_TOKEN_SECRET);
  if (!guest) return res.status(403).json({ error: 'This continuation link has expired or is invalid.' });
  if (req.body?.reminderOptIn !== false) return res.status(400).json({ error: 'Use this action to cancel a reminder.' });
  try {
    const [[user]] = await connection.query('SELECT user_type FROM users WHERE user_id=? AND email=?', [guest.userId,guest.email]);
    if (user?.user_type !== 'guest') return res.status(403).json({ error: 'This guest link is no longer available.' });
    await connection.query('UPDATE guest_workshop_reminders SET opted_in=FALSE WHERE user_id=? AND workshop_id=?', [guest.userId,guest.workshopId]);
    return res.json({ reminderOptIn: false });
  } catch { return res.status(500).json({ error: 'Could not cancel your reminder.' }); }
});

homepageRouter.post('/guest-link', guestLinkLimiter, async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const workshopId = Number(req.body?.workshopId);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !Number.isInteger(workshopId) || workshopId <= 0) {
    return res.status(400).json({ error: 'Valid email and workshopId are required.' });
  }

  try {
    const [[account]] = await connection.query(
      'SELECT user_id, user_type, email_verified FROM users WHERE email = ? LIMIT 1',
      [email]
    );
    if (account?.user_type === 'guest') {
      const [[savedResponse]] = await connection.query(
        `SELECT 1 FROM workshop_responses wr
         JOIN workshop_prompts wp ON wp.workshop_prompt_id = wr.workshop_prompt_id
         JOIN workshop_modules wm ON wm.workshop_module_id = wp.workshop_module_id
         WHERE wr.user_id = ? AND wm.workshop_id = ? LIMIT 1`,
        [account.user_id, workshopId]
      );
      if (savedResponse) {
        const [[rsvp]] = await connection.query(
          'SELECT 1 FROM workshop_rsvps WHERE user_id = ? AND workshop_id = ? LIMIT 1',
          [account.user_id, workshopId]
        );
        await notificationQueue.add('guestRegistrationInvite', {
          userId: account.user_id, email, workshopId, rsvpEarned: Boolean(rsvp),
        });
      }
    } else if (account && !account.email_verified) {
      await enqueueEmailConfirmation({
        notificationQueue, userId: account.user_id, email, secret: process.env.ACCESS_TOKEN_SECRET,
      });
    }
    return res.json({ message: 'If this email has saved workshop work or an unverified account, a fresh link is on its way.' });
  } catch (error) {
    console.error('Guest link request error:', error.message);
    return res.status(500).json({ error: 'Could not request a new link.' });
  }
});

/**
 * GET /api/homepage/feed
 *
 * Public (no auth). Returns everything the dynamic homepage needs:
 *   - currentWorkshop  – the nearest upcoming workshop
 *   - openModules      – all open modules with their full prompt lists
 *   - publicPreviewModules – processing/completed modules with anonymized approved response previews
 *   - firstPromptPath  – convenience path for logged-in CTA
 *   - recentResponses  – privacy-safe snippets for the typewriter ticker
 *   - communityStats   – aggregate counts for social proof
 *   - sampleAnalytics  – chart-ready data for the analytics showcase
 */
homepageRouter.get('/feed', async (req, res) => {
  try {
    // ---------- Current Workshop + Public-Visible Modules + Prompts ----------
    const requestedWorkshopId = Number(req.query.workshopId);
    const hasRequestedWorkshop = Number.isInteger(requestedWorkshopId) && requestedWorkshopId > 0;
    if (req.query.workshopId != null && !hasRequestedWorkshop) {
      return res.status(400).json({ error: 'Valid workshopId is required.' });
    }
    const [[nearestUpcoming]] = await connection.query(`
      SELECT workshop_id
      FROM workshops
      WHERE workshop_date > UTC_TIMESTAMP()
      ORDER BY workshop_date ASC, workshop_id DESC
      LIMIT 1
    `);
    const currentWorkshopId = Number(nearestUpcoming?.workshop_id);
    if (hasRequestedWorkshop && requestedWorkshopId !== currentWorkshopId) {
      const [[archiveWorkshop]] = await connection.query(`
        SELECT w.workshop_id
        FROM workshops w
        JOIN showcases s ON s.showcase_id = w.showcase_id
        JOIN workshop_modules wm ON wm.workshop_id = w.workshop_id
        WHERE w.workshop_id = ? AND w.workshop_date <= UTC_TIMESTAMP()
          AND wm.workshop_module_status != 'pending'
        LIMIT 1
      `, [requestedWorkshopId]);
      if (!archiveWorkshop) {
        return res.status(404).json({ error: 'Public workshop preview not found.' });
      }
    }
    const [workshopRows] = await connection.query(`
      SELECT w.workshop_id, w.workshop_name, w.workshop_description,
             w.workshop_date,
             (w.workshop_date > UTC_TIMESTAMP()) AS is_upcoming,
             (w.workshop_location IS NOT NULL AND TRIM(w.workshop_location) != '') AS has_workshop_location
      FROM workshops w
      WHERE w.workshop_id = ?
      LIMIT 1
    `,
      [hasRequestedWorkshop ? requestedWorkshopId : currentWorkshopId || 0]
    );
    if (hasRequestedWorkshop && workshopRows.length === 0) {
      return res.status(404).json({ error: 'Public workshop preview not found.' });
    }

    let currentWorkshop = null;
    let openModules = [];
    let publicPreviewModules = [];
    let firstPromptPath = null;

    if (workshopRows.length) {
      const ws = workshopRows[0];
      const [[moduleReadiness]] = await connection.query(
        `SELECT COUNT(*) AS moduleCount,
                SUM(wm.workshop_module_status != 'open') AS unavailableCount,
                SUM(NOT EXISTS (
                  SELECT 1 FROM workshop_prompts wp
                  WHERE wp.workshop_module_id = wm.workshop_module_id
                )) AS emptyCount
         FROM workshop_modules wm WHERE wm.workshop_id = ?`,
        [ws.workshop_id]
      );
      currentWorkshop = {
        workshopId: ws.workshop_id,
        workshopName: ws.workshop_name,
        workshopDescription: ws.workshop_description,
        workshopDate: ws.workshop_date,
        hasWorkshopLocation: Boolean(ws.has_workshop_location),
        canCompleteInPreview: Number(moduleReadiness.moduleCount) > 0
          && Number(moduleReadiness.unavailableCount) === 0
          && Number(moduleReadiness.emptyCount) === 0,
      };

      // Fetch all non-pending modules for this workshop
      const [moduleRows] = await connection.query(`
        SELECT wm.workshop_module_id, wm.workshop_module_name, wm.workshop_module_status
        FROM workshop_modules wm
        WHERE wm.workshop_id = ? AND wm.workshop_module_status != 'pending'
        ORDER BY wm.workshop_module_id ASC
      `, [ws.workshop_id]);

      // Fetch all prompts for these modules in one query
      const moduleIds = moduleRows.map(m => m.workshop_module_id);
      let promptRows = [];
      if (moduleIds.length) {
        [promptRows] = await connection.query(`
          SELECT wp.workshop_prompt_id, wp.workshop_module_id,
                 wp.prompt_template_id, wp.workshop_prompt_options,
                 wp.workshop_prompt_reference
          FROM workshop_prompts wp
          WHERE wp.workshop_module_id IN (?)
          ORDER BY wp.workshop_prompt_id ASC
        `, [moduleIds]);
      }

      // Group prompts by module
      const promptsByModule = {};
      for (const p of promptRows) {
        if (!promptsByModule[p.workshop_module_id]) {
          promptsByModule[p.workshop_module_id] = [];
        }
        let opts = p.workshop_prompt_options;
        if (typeof opts === 'string') {
          try { opts = JSON.parse(opts); } catch { /* keep as-is */ }
        }
        promptsByModule[p.workshop_module_id].push({
          promptId: p.workshop_prompt_id,
          templateId: p.prompt_template_id,
          options: opts,
          reference: p.workshop_prompt_reference,
        });
      }

      const publicModules = moduleRows.map(m => ({
        moduleId: m.workshop_module_id,
        moduleName: m.workshop_module_name,
        moduleStatus: m.workshop_module_status,
        prompts: promptsByModule[m.workshop_module_id] || [],
      }));

      const isArchivedWorkshop = Boolean(hasRequestedWorkshop && !ws.is_upcoming);
      openModules = publicModules
        .filter((module) => !isArchivedWorkshop && module.moduleStatus === 'open')
        .map((module) => ({
          moduleId: module.moduleId,
          moduleName: module.moduleName,
          moduleStatus: 'open',
          prompts: module.prompts.map((prompt) => ({
            promptId: prompt.promptId,
            templateId: prompt.templateId,
            options: prompt.options,
            reference: prompt.reference,
          })),
        }));

      const previewModules = publicModules.filter((module) =>
        ['processing', 'completed'].includes(module.moduleStatus)
      );

      if (previewModules.length) {
        const previewModuleIds = previewModules.map((module) => module.moduleId);
        const [previewRows] = await connection.query(`
          SELECT
            wm.workshop_module_id,
            wp.workshop_prompt_id,
            wp.prompt_template_id,
            wr.workshop_response_content,
            wr.workshop_response_created
          FROM workshop_responses wr
          JOIN workshop_prompts wp ON wr.workshop_prompt_id = wp.workshop_prompt_id
          JOIN workshop_modules wm ON wp.workshop_module_id = wm.workshop_module_id
          WHERE wm.workshop_module_id IN (?)
            AND wr.workshop_response_acceptance = 1
          ORDER BY wr.workshop_response_created DESC
          ${isArchivedWorkshop ? '' : 'LIMIT 30'}
        `, [previewModuleIds]);

        const responsesByModule = {};
        const responsesByPrompt = {};
        const archiveResponsesByPrompt = {};
        for (const row of previewRows) {
          if (isArchivedWorkshop && previewModules.some((module) => module.moduleId === row.workshop_module_id && module.moduleStatus === 'completed')) {
            if (!archiveResponsesByPrompt[row.workshop_prompt_id]) archiveResponsesByPrompt[row.workshop_prompt_id] = [];
            archiveResponsesByPrompt[row.workshop_prompt_id].push({
              workshop_response_content: row.workshop_response_content,
              workshop_response_acceptance: 1,
            });
          }
          const text = extractPublicResponseText(row.workshop_response_content);
          if (!text) continue;
          if (!responsesByModule[row.workshop_module_id]) {
            responsesByModule[row.workshop_module_id] = [];
          }
          if (!responsesByPrompt[row.workshop_prompt_id]) responsesByPrompt[row.workshop_prompt_id] = [];
          if (responsesByModule[row.workshop_module_id].length < 6) {
            responsesByModule[row.workshop_module_id].push({
              promptId: row.workshop_prompt_id,
              templateId: row.prompt_template_id,
              text,
            });
          }
          if (responsesByPrompt[row.workshop_prompt_id].length < 6) {
            responsesByPrompt[row.workshop_prompt_id].push({ text });
          }
        }

        publicPreviewModules = await Promise.all(previewModules.map(async (module) => {
          const prompts = await Promise.all(module.prompts.map(async (prompt) => {
            const analytics = await getPublicAnalyticsForPrompt(prompt.promptId, prompt.templateId).catch((error) => {
              console.error('Public analytics preview error:', error.message);
              return null;
            });

            return {
              promptId: prompt.promptId,
              templateId: prompt.templateId,
              options: prompt.options,
              reference: prompt.reference,
              analytics,
              responses: responsesByPrompt[prompt.promptId] || [],
              archiveResponses: isArchivedWorkshop && module.moduleStatus === 'completed'
                ? archiveResponsesByPrompt[prompt.promptId] || [] : undefined,
            };
          }));

          return {
            moduleId: module.moduleId,
            moduleName: module.moduleName,
            moduleStatus: module.moduleStatus,
            promptCount: module.prompts.length,
            prompts,
            responsePreviews: responsesByModule[module.moduleId] || [],
          };
        }));
      }

      // Build convenience path for logged-in CTA
      if (openModules.length && openModules[0].prompts.length) {
        const firstMod = openModules[0];
        const firstPrompt = firstMod.prompts[0];
        firstPromptPath = `/workshops/${ws.workshop_id}/modules/${firstMod.moduleId}/prompts/${firstPrompt.promptId}`;
      }

      if (hasRequestedWorkshop) {
        if (!ws.is_upcoming) {
          const openReadOnlyModules = openModules.map((module) => ({
            ...module,
            prompts: module.prompts.map((prompt) => ({
              ...prompt,
              analytics: null,
              responses: [],
            })),
          }));
          publicPreviewModules = [...openReadOnlyModules, ...publicPreviewModules]
            .sort((a, b) => a.moduleId - b.moduleId);
          openModules = [];
          firstPromptPath = null;
        }
      }
    }

    // ---------- Recent Responses (typewriter ticker) ----------
    const [recentRows] = await connection.query(`
      SELECT
        wr.workshop_response_content,
        wr.workshop_response_created
      FROM workshop_responses wr
      JOIN workshop_prompts wp ON wr.workshop_prompt_id = wp.workshop_prompt_id
      WHERE wr.workshop_response_acceptance = 1
        AND wp.prompt_template_id IN (4, 8)
      ORDER BY wr.workshop_response_created DESC
      LIMIT 30
    `);

    const recentResponses = recentRows.map((r) => {
      let text = '';
      try {
        const parsed = typeof r.workshop_response_content === 'string'
          ? JSON.parse(r.workshop_response_content)
          : r.workshop_response_content;

        if (Array.isArray(parsed)) {
          text = parsed.map((q) => q.answer || q.notationResponse || '').join(' ').trim();
        } else if (parsed && typeof parsed === 'object') {
          text = parsed.notationResponse || parsed.answer || '';
        } else {
          text = String(parsed || '');
        }
      } catch {
        text = String(r.workshop_response_content || '');
      }
      if (text.length > 140) text = text.slice(0, 137) + '…';

      return {
        text,
      };
    }).filter((r) => r.text.length > 0);

    // ---------- Community Stats ----------
    const [[{ totalResponses }]] = await connection.query(
      'SELECT COUNT(*) AS totalResponses FROM workshop_responses'
    );
    const [[{ totalUsers }]] = await connection.query(
      'SELECT COUNT(*) AS totalUsers FROM users WHERE user_type IS NULL OR user_type != "guest"'
    );
    const [[{ totalWorkshops }]] = await connection.query(
      'SELECT COUNT(*) AS totalWorkshops FROM workshops'
    );

    const communityStats = {
      totalResponses: Number(totalResponses),
      totalUsers: Number(totalUsers),
      totalWorkshops: Number(totalWorkshops),
    };

    // ---------- Sample Analytics ----------
    const [topPromptRows] = await connection.query(`
      SELECT wp.workshop_prompt_id, wp.prompt_template_id, COUNT(*) AS cnt
      FROM workshop_responses wr
      JOIN workshop_prompts wp ON wr.workshop_prompt_id = wp.workshop_prompt_id
      WHERE wr.workshop_response_acceptance = 1
        AND wp.prompt_template_id IN (1, 3, 9)
      GROUP BY wp.workshop_prompt_id
      ORDER BY cnt DESC
      LIMIT 1
    `);

    let sampleAnalytics = null;
    if (topPromptRows.length) {
      const { workshop_prompt_id: samplePromptId, prompt_template_id: sampleTemplateId } = topPromptRows[0];

      const [sampleRows] = await connection.query(
        `SELECT workshop_response_content, workshop_response_created
         FROM workshop_responses
         WHERE workshop_prompt_id = ? AND workshop_response_acceptance = 1`,
        [samplePromptId]
      );

      const questions = {};
      const timeSeries = {};

      sampleRows.forEach((row) => {
        let content = row.workshop_response_content;
        if (typeof content === 'string') {
          try { content = JSON.parse(content); } catch { return; }
        }
        if (!Array.isArray(content)) return;

        content.forEach((item, qIndex) => {
          if (!questions[qIndex]) {
            questions[qIndex] = {
              questionText: item.questionText || `Question ${qIndex + 1}`,
              totalResponses: 0,
              options: {},
            };
          }
          questions[qIndex].totalResponses++;

          if (item.optionLabel || item.answer) {
            const label = (item.optionLabel || item.answer || '').trim();
            if (label) {
              if (!questions[qIndex].options[label]) {
                questions[qIndex].options[label] = { optionText: label, count: 0 };
              }
              questions[qIndex].options[label].count++;
            }
          }

          if (Array.isArray(item.options)) {
            item.options.forEach((opt) => {
              if (!opt || !opt.optionText) return;
              const lbl = opt.optionText.trim();
              if (!lbl) return;
              if (!questions[qIndex].options[lbl]) {
                questions[qIndex].options[lbl] = { optionText: lbl, count: 0 };
              }
              if (opt.selected) questions[qIndex].options[lbl].count++;
            });
          }
        });

        const day = dayjs(row.workshop_response_created).format('YYYY-MM-DD');
        timeSeries[day] = (timeSeries[day] || 0) + 1;
      });

      sampleAnalytics = {
        promptId: samplePromptId,
        templateId: sampleTemplateId,
        totalResponses: sampleRows.length,
        questions,
        timeSeries,
      };
    }

    return res.status(200).json({
      currentWorkshop,
      openModules,
      publicPreviewModules,
      firstPromptPath,
      recentResponses: hasRequestedWorkshop ? [] : recentResponses,
      communityStats,
      sampleAnalytics: hasRequestedWorkshop ? null : sampleAnalytics,
    });
  } catch (error) {
    console.error('Homepage feed error:', error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
});

/**
 * POST /api/homepage/responses
 *
 * Public (no auth, IP rate-limited). Batch-saves anonymous responses.
 * Creates a guest account if the email is new. Appending to an existing guest
 * requires their emailed workshop continuation token.
 *
 * Body: { email, workshopId, responses: [{ promptId, templateId, content }] }
 */
homepageRouter.post('/responses', responseLimiter, async (req, res) => {
  let db;
  let committed = false;
  try {
    const { email, workshopId, responses, guestToken, reminderOptIn } = req.body;
    if (reminderOptIn !== undefined && typeof reminderOptIn !== 'boolean') {
      return res.status(400).json({ error: 'Reminder choice must be true or false.' });
    }
    const guest = guestToken
      ? verifyGuestWorkshopToken(guestToken, process.env.ACCESS_TOKEN_SECRET)
      : null;
    if (guestToken && (!guest || Number(workshopId) !== guest.workshopId)) {
      return res.status(403).json({ error: 'This continuation link has expired or is invalid.' });
    }

    if ((!email && !guest) || !Array.isArray(responses) || responses.length === 0) {
      return res.status(400).json({ error: 'Email or guest link and responses[] are required.' });
    }

    const recipientEmail = guest?.email || email.trim().toLowerCase();

    // Basic email format validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(recipientEmail)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    const normalizedWorkshopId = Number(workshopId);
    if (!Number.isInteger(normalizedWorkshopId) || normalizedWorkshopId <= 0) {
      return res.status(400).json({ error: 'Valid workshopId is required.' });
    }
    db = await connection.getConnection();
    await db.beginTransaction();
    const [currentRows] = await db.query(
      `SELECT DISTINCT w.workshop_id, w.workshop_date
       FROM workshops w
       WHERE w.workshop_date > UTC_TIMESTAMP()
       ORDER BY w.workshop_date ASC, w.workshop_id DESC LIMIT 1 FOR UPDATE`
    );
    if (Number(currentRows[0]?.workshop_id) !== normalizedWorkshopId) {
      return res.status(409).json({ error: 'Only the current workshop accepts preview responses.' });
    }

    const seenPromptIds = new Set();
    const validatedResponses = [];
    for (const response of responses) {
      const promptId = Number(response?.promptId);
      if (!Number.isInteger(promptId) || promptId <= 0 || response.content == null || seenPromptIds.has(promptId)) {
        return res.status(400).json({ error: 'Each response must identify a distinct prompt and include content.' });
      }
      await db.query(`SELECT wm.workshop_module_id FROM workshop_modules wm JOIN workshop_prompts wp
        ON wp.workshop_module_id = wm.workshop_module_id WHERE wp.workshop_prompt_id = ? FOR UPDATE`, [promptId]);
      const prompt = await getPromptContext(db, promptId, true);
      if (!prompt || Number(prompt.workshopId) !== normalizedWorkshopId
          || (response.moduleId != null && Number(response.moduleId) !== Number(prompt.moduleId))) {
        return res.status(400).json({ error: 'A response does not belong to this workshop.' });
      }
      if (prompt.moduleStatus !== 'open') {
        return res.status(409).json({ error: 'A preview module is no longer open for responses.' });
      }
      seenPromptIds.add(promptId);
      validatedResponses.push({ promptId, templateId: Number(prompt.templateId), content: response.content });
    }

    // 1. Check if user with this email already exists
    const [existingRows] = await db.query(
      'SELECT user_id, user_type FROM users WHERE email = ? LIMIT 1 FOR UPDATE',
      [recipientEmail]
    );

    let userId;
    let statusLabel;

    const saveAccess = guestWorkshopSaveAccess(existingRows[0], guest);
    if (saveAccess === 'existing_user') {
        return res.status(200).json({
          status: 'existing_user',
          message: 'An account with this email already exists. Please log in to save your responses.',
        });
    }
    if (saveAccess === 'guest_link_required') {
      return res.status(200).json({
        status: 'guest_link_required',
        message: 'Use the link sent to this email to save more responses.',
      });
    }
    if (saveAccess === 'invalid_link') {
      return res.status(403).json({ error: 'This continuation link does not match the guest.' });
    }

    if (saveAccess === 'returning_guest') {
      // Returning guest: reuse their user_id
      userId = existingRows[0].user_id;
      statusLabel = 'appended';
    } else {
      // 2. Create a new guest user
      const emailPrefix = recipientEmail.split('@')[0] || 'Guest';
      const guestUsername = `guest_${randomUUID().slice(0, 8)}`;
      const tempPassword = await bcrypt.hash(randomUUID(), SALT_ROUNDS);

      const [insertResult] = await db.query(
        `INSERT INTO users (username, email, first_name, last_name, user_password, user_type, user_phone)
         VALUES (?, ?, ?, ?, ?, 'guest', '0000000000')`,
        [guestUsername, recipientEmail, emailPrefix, '', tempPassword]
      );

      userId = insertResult.insertId;
      statusLabel = 'created';
    }

    // 3. Batch-insert responses (with dedup for returning guests)
    let insertedCount = 0;
    const savedPromptIds = [];
    const skippedPromptIds = [];
    for (const r of validatedResponses) {
      const { promptId, templateId, content } = r;

      // Check for existing response from this user for this prompt
      const [dupCheck] = await db.query(
        'SELECT 1 FROM workshop_responses WHERE user_id = ? AND workshop_prompt_id = ? LIMIT 1',
        [userId, promptId]
      );
      if (dupCheck.length > 0) {
        skippedPromptIds.push(promptId);
        continue;
      }

      const contentStr = typeof content === 'string' ? content : JSON.stringify(content);
      const autoAccept = [1, 3, 6, 7, 9].includes(Number(templateId)) ? 1 : 0;

      await db.query(
        `INSERT INTO workshop_responses
          (user_id, workshop_prompt_id, workshop_response_content,
           workshop_response_acceptance, moderation_status)
         VALUES (?, ?, ?, ?, ?)`,
        [userId, promptId, contentStr, autoAccept, autoAccept ? 'approved' : 'pending']
      );
      insertedCount++;
      savedPromptIds.push(promptId);
    }

    if (insertedCount > 0) await recordActivity(db, {
      eventType: 'guest.responses_saved', actorKind: 'guest', actorUserId: userId,
      userId, workshopId: normalizedWorkshopId, requestId: req.requestId,
      metadata: { savedCount: insertedCount },
    });
    // 4. Check if guest has completed all prompts → auto-RSVP
    let rsvpResult = null;
    if (validatedResponses.length > 0) {
      try {
        rsvpResult = await ensureWorkshopRsvpForCompletedPrompts({
          connection: db,
          inTransaction: true,
          requestId: req.requestId,
          notificationQueue,
          userId,
          workshopId: normalizedWorkshopId,
          notifyOnCreate: false,
        });
      } catch (rsvpErr) {
        console.error('RSVP check error:', rsvpErr.message);
        throw rsvpErr;
      }
    }

    const reminder = await saveGuestReminderChoice(db, {
      userId, workshopId: normalizedWorkshopId, optedIn: reminderOptIn, completed: Boolean(rsvpResult?.eligible),
    });
    await db.commit();
    committed = true;
    db.release();
    db = null;

    // 5. Enqueue registration invite email
    if (insertedCount > 0 || rsvpResult?.created) {
      try {
        await notificationQueue.add('guestRegistrationInvite', {
          userId,
          email: recipientEmail,
          workshopId: normalizedWorkshopId,
          rsvpEarned: Boolean(rsvpResult?.eligible),
        });

      } catch (notifErr) {
        console.error('Failed to enqueue guestRegistrationInvite:', notifErr.message);
      }
    }

    try { await enqueueGuestReminder(notificationQueue, reminder, userId, normalizedWorkshopId); }
    catch { console.error('Failed to enqueue guest workshop reminder'); }

    console.log(`[homepage] guest responses: userId=${userId}, status=${statusLabel}, insertedCount=${insertedCount}`);
    return res.status(201).json({
      status: statusLabel,
      userId,
      insertedCount,
      savedPromptIds,
      skippedPromptIds,
      rsvpEarned: Boolean(rsvpResult?.eligible),
      reminderOptIn: reminderEnabled(reminder),
      message: insertedCount === 0
        ? 'These responses were already saved.'
        : statusLabel === 'created'
        ? 'Responses saved! Check your email to complete your account.'
        : 'Additional responses saved to your guest account.',
    });
  } catch (error) {
    console.error('[homepage] guest save failed', { requestId: req.requestId });
    return res.status(500).json({ error: 'Internal Server Error', requestId: req.requestId });
  } finally {
    if (db) {
      try { if (!committed) await db.rollback(); } finally { db.release(); }
    }
  }
});

/**
 * POST /api/homepage/module-open-notify
 *
 * Public email opt-in for visitors who want to know when a new module opens.
 * Creates or reuses a guest account and enables email-only module_open
 * notifications. Registered accounts must log in to edit notification settings.
 */
homepageRouter.post('/module-open-notify', responseLimiter, async (req, res) => {
  try {
    const { email } = req.body;
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(normalizedEmail)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    const [existingRows] = await connection.query(
      'SELECT user_id, user_type FROM users WHERE email = ? LIMIT 1',
      [normalizedEmail]
    );

    if (existingRows.length) {
      const existing = existingRows[0];
      if (existing.user_type !== 'guest') {
        return res.status(200).json({
          status: 'existing_user',
          message: 'That email already has an account. Log in to manage workshop notifications.',
        });
      }

      await connection.query(
        'UPDATE users SET notification_settings = ? WHERE user_id = ?',
        [JSON.stringify(moduleOpenEmailSettings), existing.user_id]
      );

      return res.status(200).json({
        status: 'updated',
        userId: existing.user_id,
        message: "You're on the list. We'll email you when a new module opens.",
      });
    }

    const emailPrefix = normalizedEmail.split('@')[0] || 'Guest';
    const guestUsername = `guest_${randomUUID().slice(0, 8)}`;
    const tempPassword = await bcrypt.hash(randomUUID(), SALT_ROUNDS);

    const [insertResult] = await connection.query(
      `INSERT INTO users
        (username, email, first_name, last_name, user_password, user_type, user_phone, notification_settings)
       VALUES (?, ?, ?, ?, ?, 'guest', '0000000000', ?)`,
      [guestUsername, normalizedEmail, emailPrefix, '', tempPassword, JSON.stringify(moduleOpenEmailSettings)]
    );

    return res.status(201).json({
      status: 'created',
      userId: insertResult.insertId,
      message: "You're on the list. We'll email you when a new module opens.",
    });
  } catch (error) {
    console.error('Homepage module-open notify error:', error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
});
