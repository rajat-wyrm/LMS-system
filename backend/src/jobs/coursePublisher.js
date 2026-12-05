const cron = require('node-cron');
const { prisma } = require('../config/db');

let scheduledTask = null;
const activeRuns = new Set();

const initScheduledCoursePublisher = () => {
  // Avoid accidentally registering duplicate schedules.
  if (scheduledTask) {
    return stopScheduledCoursePublisher;
  }

  scheduledTask = cron.schedule('* * * * *', () => {
    const run = (async () => {
      try {
        const now = new Date();

        const result = await prisma.course.updateMany({
          where: {
            status: 'pending',
            publishAt: {
              lte: now,
            },
          },
          data: {
            status: 'approved',
          },
        });

        if (result.count > 0) {
          console.log(`[Cron Job] Successfully published ${result.count} scheduled course(s).`);
        }
      } catch (error) {
        console.error('[Cron Job Error] Scheduled course publishing failed:', error);
      }
    })();

    activeRuns.add(run);
    run.finally(() => activeRuns.delete(run));
  });

  return stopScheduledCoursePublisher;
};

const stopScheduledCoursePublisher = async () => {
  if (scheduledTask) {
    scheduledTask.stop();

    // destroy() is available in newer node-cron versions; stop() is the
    // required fallback for versions that do not expose destroy().
    if (typeof scheduledTask.destroy === 'function') {
      scheduledTask.destroy();
    }

    scheduledTask = null;
  }

  // Let any already-running publish operation finish before Prisma disconnects.
  await Promise.allSettled([...activeRuns]);
};

module.exports = {
  initScheduledCoursePublisher,
  stopScheduledCoursePublisher,
};
