import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import pinoHttp from 'pino-http';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { pool } from './config/db.js';
import { AppError } from './utils/errors.js';
import { notFound, errorHandler } from './middleware/error.js';
import healthRouter from './modules/health/health.routes.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { createCustomerAuthRouter } from './modules/auth/customer-auth.routes.js';
import { createAuthService } from './modules/auth/auth.service.js';
import { createPgAuthStore } from './modules/auth/auth.store.js';
import { createAuditLog } from './modules/audit/audit.js';
import { createSettingsService } from './modules/settings/settings.service.js';
import { createPgSettingsStore } from './modules/settings/settings.store.js';
import { createMenuModule } from './modules/menu/menu.module.js';
import { createMenuStore } from './modules/menu/menu.store.js';
import { createOrdersModule } from './modules/orders/orders.module.js';
import { createFeedbackModule } from './modules/feedback/feedback.module.js';
import { createOverviewModule } from './modules/overview/overview.module.js';
import { createWalkinModule } from './modules/walkin/walkin.module.js';
import { createAnalytics } from './modules/analytics/analytics.module.js';
import {
  createCafePublicRouter,
  createSettingsRouter,
} from './modules/settings/settings.routes.js';
import { createUsersService } from './modules/users/users.service.js';
import { createUsersRouter } from './modules/users/users.routes.js';

// Options exist so tests can inject in-memory stores and relaxed rate limits.
export function createApp({
  authStore,
  settingsStore,
  menuStore,
  orderStore,
  feedbackStore,
  overviewStore,
  walkinStore,
  walkinExtractor,
  analyticsStore,
  isCustomerActive,
  imageStorage,
  auditLog,
  loginRateLimit,
  refreshRateLimit,
  signupRateLimit,
} = {}) {
  const app = express();

  // Development convenience: Vite, Flutter web etc. use varying localhost ports.
  const LOCAL_DEV_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

  app.set('trust proxy', 1); // Render sits behind a proxy (needed for rate limiting)

  app.use(helmet());
  app.use(
    cors({
      origin(origin, cb) {
        // No origin = curl/Postman/mobile app; allowed.
        if (!origin) return cb(null, true);
        if (env.corsOrigins.includes(origin)) return cb(null, true);
        if (!env.isProd && LOCAL_DEV_ORIGIN.test(origin)) return cb(null, true);
        return cb(new AppError('Origin not allowed', 403, 'CORS_BLOCKED'));
      },
      credentials: true,
    }),
  );
  app.use(
    pinoHttp({
      logger,
      autoLogging: { ignore: (req) => req.url === '/health' },
    }),
  );
  app.use(express.json({ limit: '1mb' }));

  app.use('/health', healthRouter);
  app.use('/api/health', healthRouter);

  const adminStore = authStore ?? createPgAuthStore(pool);
  const audit = auditLog ?? createAuditLog(pool);
  const authService = createAuthService({ store: adminStore, audit });
  const sharedSettingsStore = settingsStore ?? createPgSettingsStore(pool);
  const settingsService = createSettingsService({ store: sharedSettingsStore, audit });
  const usersService = createUsersService({ store: adminStore, audit });

  app.use(
    '/api/auth',
    createAuthRouter({ service: authService, loginRateLimit, refreshRateLimit }),
  );
  app.use(
    '/api/customer/auth',
    createCustomerAuthRouter({
      service: authService,
      signupRateLimit,
      loginRateLimit,
      refreshRateLimit,
    }),
  );
  app.use('/api/cafe', createCafePublicRouter({ service: settingsService }));
  app.use('/api/settings', createSettingsRouter({ service: settingsService, adminStore }));
  app.use('/api/users', createUsersRouter({ service: usersService, adminStore }));
  const sharedMenuStore = menuStore ?? createMenuStore(pool);
  app.use(
    '/api',
    createOrdersModule({
      pool,
      authStore: adminStore,
      orderStore,
      menuStore: sharedMenuStore,
      settingsStore: sharedSettingsStore,
      isCustomerActive,
    }),
  );
  app.use('/api', createFeedbackModule({ pool, authStore: adminStore, feedbackStore }));
  app.use('/api', createOverviewModule({ pool, authStore: adminStore, overviewStore }));
  // Analytics reads the pre-aggregated summaries. The service is exposed on app.locals so that
  // server.js runs the scheduled jobs on the very same instance (one run lock, one status).
  const analytics = createAnalytics({ pool, authStore: adminStore, analyticsStore });
  app.locals.analyticsService = analytics.service;
  app.use('/api', analytics.router);
  app.use(
    '/api',
    createWalkinModule({
      pool,
      authStore: adminStore,
      walkinStore,
      imageStorage,
      extractor: walkinExtractor,
    }),
  );
  app.use(
    '/api',
    createMenuModule({
      pool,
      authStore: adminStore,
      menuStore: sharedMenuStore,
      imageStorage,
    }),
  );

  // More feature modules are mounted under /api in later parts.
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
