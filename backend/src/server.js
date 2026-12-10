import { createServer } from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { closeDb, pool } from './config/db.js';
import { startAnalyticsJobs } from './modules/analytics/analytics.jobs.js';

const app = createApp();

// Plain http server so Socket.IO can attach to it in Phase 2.
const server = createServer(app);

let analyticsJobs = null;

// Scheduled analytics jobs live here, never in createApp, so tests and scripts never start
// timers. Any failure is logged and the API keeps serving.
async function startJobs() {
  if (!env.analyticsJobsEnabled) {
    logger.info('Analytics jobs are switched off (ANALYTICS_JOBS_ENABLED=false)');
    return;
  }
  if (!pool) {
    logger.warn('No database configured, so the analytics jobs were not started');
    return;
  }
  try {
    const { default: cron } = await import('node-cron');
    analyticsJobs = startAnalyticsJobs({
      service: app.locals.analyticsService,
      schedule: (...args) => cron.schedule(...args),
      logger,
    });
    logger.info('Analytics jobs scheduled: nightly at 00:10 IST, plus a catch-up after start');
  } catch (err) {
    logger.error({ err }, 'Analytics jobs could not be started');
  }
}

server.listen(env.PORT, '0.0.0.0', () => {
  logger.info(`CounterFlow API listening on port ${env.PORT} (${env.NODE_ENV})`);
  startJobs();
});

function shutdown(signal) {
  logger.info({ signal }, 'Shutting down');
  analyticsJobs?.stop();
  server.close(async () => {
    await closeDb();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('unhandledRejection', (reason) => logger.error({ reason }, 'Unhandled rejection'));
