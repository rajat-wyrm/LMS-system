require('./src/config/env');

const http = require('node:http');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const { once } = require('node:events');
const logger = require('./src/utils/logger');
const { connectDB, getPrisma, isDatabaseUnavailable } = require('./src/config/db');

const closeHttpServer = async (server) => {
  // Socket.IO normally closes the listener itself.
  if (!server.listening) return;
  await new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
    server.closeIdleConnections?.();
  });
};

const closeRedis = async (redis) => {
  if (redis.status === 'end') return;
  try {
    await redis.quit();
  } catch (error) {
    redis.disconnect();
    throw error;
  }
};

// Resolve only after startup has settled and every cleanup has been attempted.
async function runServer({ port = Number(process.env.PORT) || 5000, runtime = process, dev = false } = {}) {
  const cleanup = [];
  let exitCode = 0;
  let shutdownRequested = false;
  let handleSignal;
  const shutdown = new Promise((resolve) => {
    handleSignal = (signal) => {
      if (shutdownRequested) return;
      shutdownRequested = true;
      logger.info(`Received ${signal}, shutting down gracefully...`);
      resolve();
    };
  });

  // Keep both handlers installed through cleanup, even for repeated signals.
  runtime.on('SIGINT', handleSignal);
  runtime.on('SIGTERM', handleSignal);

  try {
    let local;
    if (dev && process.env.NODE_ENV !== 'production') {
      process.env.JWT_SECRET ||= randomBytes(32).toString('hex');
      if (!process.env.DATABASE_URL && !process.env.PGHOST && !process.env.PGDATABASE) {
        const { openLocalDatabase } = require('./src/config/localDatabase');
        logger.info('No DATABASE_URL configured. Opening the development database in backend/.local/postgres.');
        local = await openLocalDatabase(path.join(__dirname, '.local', 'postgres'));
        cleanup.push(['Development database', local.close]);
      }
    }

    // Register cleanup before connecting or loading the app, since either can fail.
    const prisma = getPrisma(local?.adapter);
    cleanup.push(['Prisma', () => prisma.$disconnect()]);
    const redis = require('./src/services/redis.service');
    cleanup.push(['Redis', () => closeRedis(redis)]);

    if (shutdownRequested) return;
    await connectDB();
    if (shutdownRequested) return;

    const app = require('./src/app');
    const { initSocket, closeSocket } = require('./src/socket.service');
    const { initScheduledCoursePublisher, stopScheduledCoursePublisher } = require('./src/jobs/coursePublisher');

    const server = http.createServer(app);
    cleanup.push(['HTTP server', () => closeHttpServer(server)]);
    // Register each stop function first so partial initialization also rolls back.
    cleanup.push(['Socket.IO', closeSocket]);
    initSocket(server);
    cleanup.push(['Scheduled course publisher', stopScheduledCoursePublisher]);
    initScheduledCoursePublisher();

    server.listen(port, local ? '127.0.0.1' : undefined);
    await once(server, 'listening');
    logger.info(`Server is running on port ${server.address().port}`);
    await shutdown;
  } catch (error) {
    exitCode = 1;
    if (isDatabaseUnavailable(error)) {
      const hint = dev && process.env.NODE_ENV !== 'production'
        ? ' To use the local database, unset DATABASE_URL, PGHOST and PGDATABASE.'
        : '';
      logger.error({ code: error.code }, `Cannot reach PostgreSQL. Check backend/.env and the database service.${hint}`);
    } else {
      logger.error({ err: error }, 'Failed to start backend server.');
    }
  } finally {
    // Stop the publisher and traffic before disconnecting their dependencies.
    for (const [name, close] of cleanup.reverse()) {
      try {
        await close();
        logger.info(`${name} closed.`);
      } catch (error) {
        exitCode = 1;
        logger.error({ err: error }, `Failed to close ${name}.`);
      }
    }
    runtime.off('SIGINT', handleSignal);
    runtime.off('SIGTERM', handleSignal);
    runtime.exitCode = exitCode;
  }
}

if (require.main === module) void runServer({ dev: process.argv.includes('--dev') });

module.exports = { runServer };
