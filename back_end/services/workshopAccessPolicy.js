export async function getPromptContext(connection, promptId, lock = false) {
  const [[prompt]] = await connection.query(
    `SELECT wp.workshop_prompt_id AS promptId,
            wp.prompt_template_id AS templateId,
            wm.workshop_module_id AS moduleId,
            wm.workshop_module_status AS moduleStatus,
            wm.workshop_id AS workshopId,
            (w.workshop_date < UTC_TIMESTAMP()) AS workshopIsPast
     FROM workshop_prompts wp
     JOIN workshop_modules wm ON wm.workshop_module_id = wp.workshop_module_id
     JOIN workshops w ON w.workshop_id = wm.workshop_id
     WHERE wp.workshop_prompt_id = ? ${lock ? 'FOR UPDATE' : ''}`,
    [promptId]
  );
  return prompt || null;
}

export function promptMatchesRoute(prompt, workshopId, moduleId) {
  return prompt && Number(prompt.workshopId) === Number(workshopId)
    && Number(prompt.moduleId) === Number(moduleId);
}

export function isArchivedPrompt(prompt) {
  return prompt?.moduleStatus === 'completed' && Number(prompt.workshopIsPast) === 1;
}

export async function hasAnsweredPrompt(connection, userId, promptId) {
  const [rows] = await connection.query(
    'SELECT 1 FROM workshop_responses WHERE user_id = ? AND workshop_prompt_id = ? LIMIT 1',
    [userId, promptId]
  );
  return rows.length > 0;
}

export async function getWorkshopMaterialsAccess(connection, workshopId) {
  const [[counts]] = await connection.query(
    `SELECT COUNT(*) AS moduleCount,
            SUM(workshop_module_status IN ('processing', 'completed')) AS readyCount,
            SUM(workshop_module_status = 'completed') AS completedCount
     FROM workshop_modules WHERE workshop_id = ?`,
    [workshopId]
  );
  const moduleCount = Number(counts.moduleCount);
  return {
    canPrepare: moduleCount > 0 && Number(counts.readyCount) === moduleCount,
    canView: moduleCount > 0 && Number(counts.completedCount) === moduleCount,
  };
}

export async function canViewWorkshopMaterials(connection, workshopId) {
  return (await getWorkshopMaterialsAccess(connection, workshopId)).canView;
}

export async function canEditWorkshopMaterials(connection, workshopId) {
  return (await getWorkshopMaterialsAccess(connection, workshopId)).canPrepare;
}

export function requireCommunityAccess(connection) {
  return async (req, res, next) => {
    try {
      const prompt = await getPromptContext(connection, req.params.promptId);
      if (!prompt) return res.status(404).json({ error: 'Prompt not found' });
      if (req.user.user_type === 'guest') {
        return res.status(403).json({ error: 'Create an account to view community results.' });
      }
      if (isArchivedPrompt(prompt)) return next();
      if (!req.user.is_admin && !await hasAnsweredPrompt(connection, req.user.user_id, prompt.promptId)) {
        return res.status(403).json({ error: 'Respond to this prompt before viewing community results.' });
      }
      next();
    } catch (error) {
      console.error('Community access check error:', error);
      return res.status(500).json({ error: 'Internal Server Error' });
    }
  };
}
