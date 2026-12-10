import { Router } from 'express';
import { noStore } from '../orders/orders.guards.js';
import { MAX_IMAGE_BYTES, rawImageBody } from '../uploads/rawImageBody.js';

// Mounted at /api/admin/walkin. guards = { staff: [...], owner: [...] }
export function createWalkinRoutes({
  service,
  extraction,
  guards,
  maxImageBytes = MAX_IMAGE_BYTES,
}) {
  const router = Router();
  router.use(noStore, ...guards.staff);

  router.get('/status', (_req, res) => {
    res.json({ extraction: { enabled: extraction.enabled }, maxImageBytes });
  });

  // Stores the photo and returns a DRAFT. Nothing is saved as a bill here.
  router.post('/extract', rawImageBody(maxImageBytes), async (req, res) => {
    res.json(await extraction.extractFromImage(req.body, { userId: req.auth.userId }));
  });

  router.get('/summary', async (req, res) => {
    const { date } = req.query;
    const blank = date === undefined || (typeof date === 'string' && date.trim() === '');
    res.json({ summary: await service.summaryForDate(blank ? undefined : date) });
  });

  router.get('/bills', async (req, res) => {
    res.json(await service.listBills(req.query));
  });

  router.get('/bills/:id', async (req, res) => {
    res.json({ bill: await service.getBill(req.params.id) });
  });

  router.post('/bills', async (req, res) => {
    const bill = await service.saveBill(req.body, { userId: req.auth.userId });
    res.status(201).json({ bill });
  });

  router.delete('/bills/:id', ...guards.owner, async (req, res) => {
    res.json(await service.deleteBill(req.params.id));
  });

  return router;
}
