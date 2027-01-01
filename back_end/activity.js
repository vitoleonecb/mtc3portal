import express from 'express';
import { searchActivityAccounts } from './services/activityAccountSearch.js';
import { rateLimit } from 'express-rate-limit';
import { ActivityInputError, getActivity, listActivity, requireActivityRead } from './services/activityService.js';

export function createActivityRouter({ connection, authenticateTokenAdmin }) {
  const router = express.Router();
  router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  router.use(authenticateTokenAdmin, requireActivityRead);
  router.use(rateLimit({ windowMs: 60000, limit: 120,
    keyGenerator: req => String(req.user.user_id), standardHeaders: 'draft-7', legacyHeaders: false }));
  const handle = action => async (req, res) => {
    try { await action(req, res); }
    catch (error) {
      if (error instanceof ActivityInputError) return res.status(400).json({ error: error.message });
      console.error('[activity] read failed', { requestId: req.requestId });
      res.status(500).json({ error: 'Unable to read activity history', requestId: req.requestId });
    }
  };
  router.get('/', handle(async (req, res) => res.json(await listActivity(connection, req.query))));
  router.get('/accounts', handle(async (req, res) => res.json(await searchActivityAccounts(connection, req.query))));
  router.get('/:eventId', handle(async (req, res) => {
    const event = await getActivity(connection, req.params.eventId);
    if (!event) return res.status(404).json({ error: 'Activity event not found' });
    res.json(event);
  }));
  return router;
}
