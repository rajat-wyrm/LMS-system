require('dotenv').config();

const http = require('http');
const app = require('./src/app');
const { connectDB, prisma } = require('./src/config/db');
const { initSocket, closeSocket } = require('./src/socket.service');
const { initScheduledCoursePublisher } = require('./src/jobs/coursePublisher');
const logger = require('./src/utils/logger');
const redisClient = require('./src/services/redis.service');

const PORT = Number(process.env.PORT) || 5000;

let server = null;
let stopCoursePublisher = null;
let shutdownPromise = null;
let shutdownRequested = false;
let startupComplete = false;

const closeHttpServer = (httpServer) => new Promise((resolve, reject) => {
  if (!httpServer || !httpServer.listening) {
    resolve();
    return;
  }

  httpServer.close((error) => {
    if (error) reject(error);
    else resolve();
  });

  // Stop idle keep-alive connections where supported.
  if (typeof httpServer.closeIdleConnections === 'function') {
    httpServer.closeIdleConnections();
  }
});

const closeRedis = async () => {
  if (!redisClient || typeof redisClient.quit !== 'function') return;
  // ioredis returns "OK" when quit succeeds. Avoid disconnecting twice.
  if (redisClient.status === 'end') return;
  await redisClient.quit();
};

const gracefulShutdown = (signal) => {
  if (shutdownPromise) return shutdownPromise;

  shutdownRequested = true;
  logger.info(`Received ${signal}, shutting down gracefully...`);

  shutdownPromise = (async () => {
    let hasError = false;

    // Stop accepting scheduled work before closing its database dependency.
    if (stopCoursePublisher) {
      try {
        await stopCoursePublisher();
        logger.info('Scheduled course publisher stopped.');
      } catch (error) {
        hasError = true;
        logger.error({ err: error }, 'Failed to stop scheduled course publisher.');
      }
      stopCoursePublisher = null;
    }

    // Socket.IO's close() disconnects clients and closes its attached HTTP
    // server. If Socket.IO was never initialized, close the HTTP server here.
    try {
      await closeSocket();
      logger.info('Socket.IO closed.');
    } catch (error) {
      hasError = true;
      logger.error({ err: error }, 'Error closing Socket.IO.');
    }

    try {
      await closeHttpServer(server);
      logger.info('HTTP server closed.');
    } catch (error) {
      hasError = true;
      logger.error({ err: error }, 'Error closing HTTP server.');
    }

    try {
      await closeRedis();
      logger.info('Redis disconnected.');
    } catch (error) {
      hasError = true;
      logger.error({ err: error }, 'Error disconnecting Redis.');
    }

    try {
      await prisma.$disconnect();
      logger.info('Prisma disconnected.');
    } catch (error) {
      hasError = true;
      logger.error({ err: error }, 'Error disconnecting Prisma.');
    }

    process.exitCode = hasError ? 1 : 0;
  })();

  return shutdownPromise;
};

const handleShutdownSignal = (signal) => {
  shutdownRequested = true;

  // Do not disconnect dependencies while connectDB() is still in progress.
  if (startupComplete) {
    void gracefulShutdown(signal);
  } else {
    logger.info(`Received ${signal}; shutdown will begin after startup settles.`);
  }
};

const startServer = async () => {
  try {
    await connectDB();

    if (shutdownRequested) {
      await gracefulShutdown('shutdown requested during startup');
      return;
    }

    const httpServer = http.createServer(app);
    initSocket(httpServer);
    stopCoursePublisher = initScheduledCoursePublisher();

    server = httpServer;

    await new Promise((resolve, reject) => {
      httpServer.once('error', reject);
      httpServer.listen(PORT, () => {
        httpServer.removeListener('error', reject);
        resolve();
      });
    });

    logger.info(`Server is running on port ${PORT}`);
    logger.info('Socket.IO real-time notifications enabled');
    startupComplete = true;

    if (shutdownRequested) {
      await gracefulShutdown('shutdown requested during startup');
    }
  } catch (error) {
    logger.error({ err: error }, 'Failed to start backend server.');
    startupComplete = true;
    process.exitCode = 1;

    // Clean up anything initialized before startup failed.
    await gracefulShutdown('startup failure');
  }
};

process.once('SIGINT', () => handleShutdownSignal('SIGINT'));
process.once('SIGTERM', () => handleShutdownSignal('SIGTERM'));

void startServer();
