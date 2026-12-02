import { Router, Request, Response, NextFunction } from 'express';
import { requireCouple } from '../middleware/requireCouple';
import { createError } from '../middleware/errorHandler';
import * as venue from '../services/venue.service';

const router = Router();
const attempts = new Map<string, { count: number; reset: number }>();

router.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  res.set('Referrer-Policy', 'no-referrer');
  next();
});

router.post('/link', requireCouple, async (req, res, next) => {
  try {
    const token = await venue.getOrCreateLink((req as Request & { coupleId: string }).coupleId, req.body.replace === true);
    res.json({ success: true, data: { token } });
  } catch (error) { next(error); }
});

router.delete('/link', requireCouple, async (req, res, next) => {
  try {
    await venue.revokeLink((req as Request & { coupleId: string }).coupleId);
    res.json({ success: true });
  } catch (error) { next(error); }
});

async function requireVenue(req: Request, res: Response, next: NextFunction) {
  try {
    const address = req.ip || 'unknown';
    const now = Date.now();
    if (attempts.size > 10000) attempts.clear();
    const attempt = attempts.get(address);
    const current = !attempt || attempt.reset < now ? { count: 0, reset: now + 60000 } : attempt;
    current.count += 1;
    attempts.set(address, current);
    if (current.count > 240) throw createError('יותר מדי בקשות, נסו שוב בעוד דקה', 429);
    const token = req.get('Authorization')?.match(/^Bearer (.+)$/)?.[1] ?? '';
    res.locals.venue = await venue.authenticateLink(token);
    next();
  } catch (error) { next(error); }
}

router.get('/snapshot', requireVenue, async (_req, res, next) => {
  try {
    res.json({ success: true, data: await venue.getVenueSnapshot(res.locals.venue.weddingId) });
  } catch (error) { next(error); }
});

router.put('/guests/:id/checkin', requireVenue, async (req, res, next) => {
  try {
    const data = await venue.updateCheckin(res.locals.venue.weddingId, res.locals.venue.linkId,
      req.params.id, req.body.arrived_count, req.body.version);
    res.json({ success: true, data });
  } catch (error) { next(error); }
});

export default router;