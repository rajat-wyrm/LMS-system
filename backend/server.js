require('dotenv').config();
const http = require('http');
const app = require('./src/app');
// Initialize workers and queues
const { startEmailWorker, closeEmailWorker } = require('./src/workers/email.worker');
const { closeEmailQueue } = require('./src/queues/email.queue');
const { connectDB, prisma } = require('./src/config/db');
const { initSocket, closeSocket } = require('./src/socket.service');

const logger = require('./src/utils/logger');
const { sanitizeErrorMessage } = require('./src/services/email.service');
const redisClient = require('./src/services/redis.service');

const PORT = process.env.PORT || 5000;
let server;

connectDB()
  .then(async () => {
    try {
      await startEmailWorker();
    } catch (workerErr) {
      logger.error(
        { code: workerErr?.code, message: sanitizeErrorMessage(workerErr?.message) },
        'Failed to start email worker'
      );
    }

    const httpServer = http.createServer(app);
    initSocket(httpServer);

    server = httpServer.listen(PORT, () => {
      logger.info(`Server is running on port ${PORT}`);
      logger.info('Socket.IO real-time notifications enabled');
    });
  })
  .catch((err) => {
    logger.error({ err }, 'Failed to connect to database. Server not started.');
  });

// Graceful Shutdown Handler
const gracefulShutdown = async (signal) => {
  logger.info(`Received ${signal}, shutting down gracefully...`);

  if (server) {
    server.close(async () => {
      logger.info('HTTP server closed.');
      try {
        await closeSocket();
        await closeEmailWorker();
        await closeEmailQueue();
        await prisma.$disconnect();
        logger.info('Prisma disconnected.');
        await redisClient.quit();
        logger.info('Redis disconnected.');
        process.exit(0);
      } catch (err) {
        logger.error({ err }, 'Error during disconnect');
        process.exit(1);
      }
    });
  } else {
    try {
      await closeEmailWorker();
      await closeEmailQueue();
    } catch (err) {
      logger.error({ err }, 'Error closing email worker/queue');
    }
    process.exit(0);
  }
};

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
