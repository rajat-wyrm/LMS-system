const cron = require('node-cron');
const { prisma } = require('../config/db');
const logger = require('../utils/logger');

let scheduledTask;

const initScheduledCoursePublisher = () => {
  if (scheduledTask && !['stopped', 'destroyed'].includes(scheduledTask.getStatus())) {
    return scheduledTask;
  }

  scheduledTask = cron.schedule('* * * * *', async () => {
    try {
      const result = await prisma.course.updateMany({
        where: {
          status: 'pending',
          publishAt: {
            lte: new Date(),
          },
        },
        data: {
          status: 'approved',
        },
      });

      if (result.count > 0) {
        logger.info({ count: result.count }, 'Published scheduled courses.');
      }
    } catch (error) {
      logger.error({ err: error }, 'Scheduled course publishing failed.');
    }
  }, {
    name: 'scheduled-course-publisher',
    noOverlap: true,
  });

  return scheduledTask;
};

module.exports = { initScheduledCoursePublisher };