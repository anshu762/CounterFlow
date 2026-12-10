import { Router } from 'express';
import { requireAuth, requireOwner, requireStaff } from '../../middleware/auth.js';
import { requireCurrentRole } from '../../middleware/freshAuth.js';
import { logger } from '../../config/logger.js';
import { createCloudinaryStorage } from '../uploads/cloudinaryStorage.js';
import { createPgWalkinStore } from './walkin.store.js';
import { createWalkinService } from './walkin.service.js';
import { createExtractionService } from './walkin.extract.js';
import { createExtractorFromEnv } from './walkin.gemini.js';
import { createWalkinRoutes } from './walkin.routes.js';

// Mounted at /api. Staff routes: /api/admin/walkin.
// extractor: undefined = build from the environment (null when switched off), null = off, or an
// object with extract(buffer, mimeType) so tests can inject a fake.
export function createWalkinModule({ pool, authStore, walkinStore, imageStorage, extractor }) {
  const store = walkinStore ?? createPgWalkinStore(pool);
  const storage = imageStorage ?? createCloudinaryStorage();
  const service = createWalkinService({ store, imageStorage: storage });
  const extraction = createExtractionService({
    extractor: extractor === undefined ? createExtractorFromEnv(process.env) : extractor,
    imageStorage: storage,
    log: logger,
  });
  const guards = {
    staff: [requireAuth, requireStaff, requireCurrentRole(authStore, 'owner', 'staff')],
    owner: [requireAuth, requireOwner, requireCurrentRole(authStore, 'owner')],
  };

  const router = Router();
  router.use('/admin/walkin', createWalkinRoutes({ service, extraction, guards }));
  return router;
}
