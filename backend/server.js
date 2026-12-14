const http = require('http');

const registerShutdownHandlers = (lifecycle, logger, processRef = process) => {
  const handleSignal = async (signal) => {
    try {
      await lifecycle.shutdown(signal);
    } catch (err) {
      logger.error({ err }, 'Unexpected error during shutdown.');
      processRef.exitCode = 1;
    }
  };

  const onSigint = () => handleSignal('SIGINT');
  const onSigterm = () => handleSignal('SIGTERM');
  processRef.on('SIGINT', onSigint);
  processRef.on('SIGTERM', onSigterm);

  return () => {
    processRef.removeListener('SIGINT', onSigint);
    processRef.removeListener('SIGTERM', onSigterm);
  };
};

const createServerLifecycle = ({
  app,
  connectDB,
  prisma,
  initSocket,
  closeSocket,
  initScheduledCoursePublisher,
  redisClient,
  logger,
  port = 5000,
}) => {
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new RangeError('PORT must be an integer between 0 and 65535.');
  }

  let server;
  let socketInitialized = false;
  let coursePublisherTask;
  let startupPromise;
  let shutdownPromise;
  let shuttingDown = false;

  const closeHttpServer = () => new Promise((resolve, reject) => {
    if (!server || !server.listening) {
      resolve();
      return;
    }

    server.close((err) => {
      if (err && err.code !== 'ERR_SERVER_NOT_RUNNING') reject(err);
      else resolve();
    });
  });

  const start = () => {
    if (startupPromise) return startupPromise;

    startupPromise = (async () => {
      await connectDB();
      if (shuttingDown) return;

      server = http.createServer(app);
      server.on('error', (err) => {
        logger.error({ err }, 'HTTP server error.');
      });

      initSocket(server);
      socketInitialized = true;
      coursePublisherTask = initScheduledCoursePublisher();

      await new Promise((resolve, reject) => {
        const onListening = () => {
          server.removeListener('error', onListenError);
          resolve();
        };
        const onListenError = (err) => {
          server.removeListener('listening', onListening);
          reject(err);
        };

        server.once('listening', onListening);
        server.once('error', onListenError);
        server.listen(port);
      });

      logger.info(`Server is running on port ${port}`);
      logger.info('Socket.IO real-time notifications enabled');
    })();

    return startupPromise;
  };

  const shutdown = (signal) => {
    if (shutdownPromise) return shutdownPromise;

    shuttingDown = true;
    shutdownPromise = (async () => {
      logger.info(`Received ${signal}, shutting down gracefully...`);

      if (startupPromise) {
        try {
          await startupPromise;
        } catch (err) {
          logger.error({ err }, 'Startup did not complete before shutdown.');
        }
      }

      const errors = [];
      const attempt = async (label, action) => {
        try {
          await action();
          logger.info(`${label} closed.`);
        } catch (err) {
          errors.push(err);
          logger.error({ err }, `Failed to close ${label.toLowerCase()}.`);
        }
      };

      if (coursePublisherTask) {
        await attempt('Scheduled course publisher', () => coursePublisherTask.stop());
      }
      if (socketInitialized) {
        await attempt('Socket.IO', closeSocket);
      }
      await attempt('HTTP server', closeHttpServer);
      await attempt('Redis', () => redisClient.quit());
      await attempt('Prisma', () => prisma.$disconnect());

      if (errors.length > 0) process.exitCode = 1;
    })();

    return shutdownPromise;
  };

  return { start, shutdown, getServer: () => server };
};

if (require.main === module) {
  require('dotenv').config();
  const app = require('./src/app');
  const { connectDB, prisma } = require('./src/config/db');
  const { initSocket, closeSocket } = require('./src/socket.service');
  const { initScheduledCoursePublisher } = require('./src/jobs/coursePublisher');
  const logger = require('./src/utils/logger');
  const redisClient = require('./src/services/redis.service');
  const port = process.env.PORT ? Number(process.env.PORT) : 5000;

  const lifecycle = createServerLifecycle({
    app,
    connectDB,
    prisma,
    initSocket,
    closeSocket,
    initScheduledCoursePublisher,
    redisClient,
    logger,
    port,
  });

  registerShutdownHandlers(lifecycle, logger);

  lifecycle.start().catch((err) => {
    logger.error({ err }, 'Server startup failed.');
    process.exitCode = 1;
    lifecycle.shutdown('STARTUP_FAILURE').catch((shutdownError) => {
      logger.error({ err: shutdownError }, 'Unexpected error during startup cleanup.');
      process.exitCode = 1;
    });
  });
}

module.exports = { createServerLifecycle, registerShutdownHandlers };
