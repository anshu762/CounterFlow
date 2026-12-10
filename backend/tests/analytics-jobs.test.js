import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  JOBS_TIMEZONE,
  NIGHTLY_CRON,
  startAnalyticsJobs,
} from '../src/modules/analytics/analytics.jobs.js';

afterEach(() => vi.useRealTimers());

const makeLogger = () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() });

describe('startAnalyticsJobs', () => {
  it('schedules the nightly run at 00:10 India time and catches up shortly after boot', async () => {
    vi.useFakeTimers();
    const task = { stop: vi.fn() };
    const schedule = vi.fn(() => task);
    const service = {
      nightly: vi.fn().mockResolvedValue({ status: 'done' }),
      catchUp: vi.fn().mockResolvedValue({ status: 'done' }),
    };
    startAnalyticsJobs({ service, schedule, logger: makeLogger(), bootDelayMs: 1000 });
    expect(NIGHTLY_CRON).toBe('10 0 * * *');
    expect(schedule).toHaveBeenCalledWith(NIGHTLY_CRON, expect.any(Function), {
      timezone: JOBS_TIMEZONE,
    });
    expect(JOBS_TIMEZONE).toBe('Asia/Kolkata');
    expect(service.catchUp).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1000);
    expect(service.catchUp).toHaveBeenCalledTimes(1);
    await schedule.mock.calls[0][1]();
    expect(service.nightly).toHaveBeenCalledTimes(1);
  });

  it('logs a failing job instead of throwing', async () => {
    vi.useFakeTimers();
    const logger = makeLogger();
    const schedule = vi.fn(() => ({ stop: vi.fn() }));
    const service = {
      nightly: vi.fn().mockRejectedValue(new Error('boom')),
      catchUp: vi.fn().mockRejectedValue(new Error('boom')),
    };
    startAnalyticsJobs({ service, schedule, logger, bootDelayMs: 10 });
    await vi.advanceTimersByTimeAsync(10);
    await expect(schedule.mock.calls[0][1]()).resolves.toBeUndefined();
    expect(logger.error).toHaveBeenCalledTimes(2);
  });

  it('still runs the boot catch-up when scheduling fails', async () => {
    vi.useFakeTimers();
    const logger = makeLogger();
    const schedule = vi.fn(() => {
      throw new Error('bad cron');
    });
    const service = { nightly: vi.fn(), catchUp: vi.fn().mockResolvedValue({}) };
    expect(() => startAnalyticsJobs({ service, schedule, logger, bootDelayMs: 10 })).not.toThrow();
    await vi.advanceTimersByTimeAsync(10);
    expect(service.catchUp).toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalled();
  });

  it('stops both the timer and the schedule', async () => {
    vi.useFakeTimers();
    const task = { stop: vi.fn() };
    const service = { nightly: vi.fn(), catchUp: vi.fn() };
    const jobs = startAnalyticsJobs({
      service,
      schedule: () => task,
      logger: makeLogger(),
      bootDelayMs: 1000,
    });
    jobs.stop();
    await vi.advanceTimersByTimeAsync(2000);
    expect(task.stop).toHaveBeenCalled();
    expect(service.catchUp).not.toHaveBeenCalled();
  });
});
