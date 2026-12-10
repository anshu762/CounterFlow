export const NIGHTLY_CRON = '10 0 * * *';
export const JOBS_TIMEZONE = 'Asia/Kolkata';

// `schedule` is node-cron's schedule(); it is passed in so tests need no real timers.
// Every job is wrapped: a failed run is logged and never takes the API down.
export function startAnalyticsJobs({ service, schedule, logger, bootDelayMs = 5000 }) {
  const run = async (name, fn) => {
    try {
      const result = await fn();
      logger.info({ job: name, result }, 'analytics job finished');
    } catch (err) {
      logger.error({ err, job: name }, 'analytics job failed');
    }
  };

  let task = null;
  try {
    task = schedule(NIGHTLY_CRON, () => run('nightly', () => service.nightly()), {
      timezone: JOBS_TIMEZONE,
    });
  } catch (err) {
    logger.error({ err }, 'could not schedule the nightly analytics job');
  }

  const timer = setTimeout(() => run('catch-up', () => service.catchUp()), bootDelayMs);
  timer.unref?.();

  return {
    stop() {
      clearTimeout(timer);
      task?.stop?.();
    },
  };
}
