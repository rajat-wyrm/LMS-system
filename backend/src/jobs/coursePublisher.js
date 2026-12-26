const cron = require('node-cron');
const { prisma } = require('../config/db');
const logger = require('../utils/logger');

let scheduledTask = null;
const activeRuns = new Set();

const publishCourses = async () => {
  try {
    const result = await prisma.course.updateMany({
      where: { status: 'pending', publishAt: { lte: new Date() } },
      data: { status: 'approved' },
    });

    if (result.count > 0) {
      logger.info(`Published ${result.count} scheduled course(s).`);
    }
  } catch (error) {
    logger.error({ err: error }, 'Scheduled course publishing failed.');
  }
};

const initScheduledCoursePublisher = () => {
  if (!scheduledTask) {
    scheduledTask = cron.schedule('* * * * *', () => {
      if (!scheduledTask) return;
      const run = publishCourses();
      activeRuns.add(run);
      return run.finally(() => activeRuns.delete(run));
    });
  }
  return stopScheduledCoursePublisher;
};

const stopScheduledCoursePublisher = async () => {
  const task = scheduledTask;
  scheduledTask = null;
  try {
    // node-cron destroy() stops the timer and removes it from the registry.
    if (task?.destroy) await task.destroy();
    else await task?.stop();
  } finally {
    await Promise.allSettled(activeRuns);
  }
};

module.exports = { initScheduledCoursePublisher, stopScheduledCoursePublisher };
