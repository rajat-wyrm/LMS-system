const { Worker, UnrecoverableError } = require('bullmq');
const IORedis = require('ioredis');
const logger = require('../utils/logger');
const { sendEmail, isEmailConfigured, sanitizeErrorMessage } = require('../services/email.service');
const { EMAIL_QUEUE_NAME } = require('../queues/email.queue');

let emailWorkerInstance = null;
let workerConnection = null;
let recoveryTimer = null;
let isShuttingDown = false;
let startupInProgress = null;

const getWorkerRetryIntervalMs = (options = {}) =>
  options.retryIntervalMs ?? (Number(process.env.EMAIL_WORKER_RETRY_MS) || 10000);

const clearRecoveryTimer = () => {
  if (recoveryTimer) {
    clearTimeout(recoveryTimer);
    recoveryTimer = null;
  }
};

const scheduleWorkerRecovery = (retryIntervalMs) => {
  if (isShuttingDown || emailWorkerInstance || recoveryTimer) {
    return;
  }

  recoveryTimer = setTimeout(() => {
    recoveryTimer = null;
    if (isShuttingDown || emailWorkerInstance) {
      return;
    }

    startEmailWorker({ retryIntervalMs }).catch((err) => {
      logger.error(
        { code: err?.code, message: sanitizeErrorMessage(err?.message) },
        '[EmailWorker] Scheduled worker recovery attempt failed'
      );
    });
  }, retryIntervalMs);

  if (typeof recoveryTimer.unref === 'function') {
    recoveryTimer.unref();
  }
};

const getWorkerRedisOptions = () => {
  if (process.env.REDIS_URL) {
    return {
      url: process.env.REDIS_URL,
      maxRetriesPerRequest: null,
    };
  }

  return {
    host: process.env.REDIS_HOST || '127.0.0.1',
    port: Number(process.env.REDIS_PORT) || 6379,
    password: process.env.REDIS_PASSWORD || undefined,
    maxRetriesPerRequest: null,
  };
};

const isRedisReachable = async () => {
  const opts = getWorkerRedisOptions();
  const probeOpts = {
    ...opts,
    lazyConnect: true,
    enableOfflineQueue: false,
    connectTimeout: 2000,
    retryStrategy: () => null,
  };
  const probe = opts.url ? new IORedis(opts.url, probeOpts) : new IORedis(probeOpts);
  probe.on('error', () => {});

  try {
    await probe.connect();
    await probe.ping();
    await probe.quit();
    return true;
  } catch {
    probe.disconnect();
    return false;
  }
};

/**
 * BullMQ job processor for sending queued emails.
 * Never logs email bodies, reset links, tokens, or SMTP credentials.
 */
const processEmailJob = async (job) => {
  const { to, subject, text, html, body } = job.data || {};

  logger.info(
    { jobId: job.id, attempt: (job.attemptsMade || 0) + 1, to },
    '[EmailWorker] Processing email job'
  );

  if (!to || !subject || (!text && !html && !body)) {
    throw new UnrecoverableError('Invalid email job payload: missing required fields.');
  }

  return sendEmail({ to, subject, text, html, body });
};

const startEmailWorker = async (options = {}) => {
  isShuttingDown = false;

  if (emailWorkerInstance) {
    clearRecoveryTimer();
    return emailWorkerInstance;
  }

  if (startupInProgress) {
    return startupInProgress;
  }

  const retryIntervalMs = getWorkerRetryIntervalMs(options);

  startupInProgress = (async () => {
    if (!isEmailConfigured()) {
      logger.warn(
        '[EmailWorker] SMTP environment variables are not configured; email delivery will fail until configured.'
      );
    }

    const reachable = await isRedisReachable();
    if (!reachable || isShuttingDown) {
      if (!isShuttingDown) {
        logger.warn(
          { retryIntervalMs },
          '[EmailWorker] Redis is unavailable; background email worker not started. Scheduling recovery check.'
        );
        scheduleWorkerRecovery(retryIntervalMs);
      }
      return null;
    }

    clearRecoveryTimer();

    const workerOpts = getWorkerRedisOptions();
    const connection = workerOpts.url
      ? new IORedis(workerOpts.url, { maxRetriesPerRequest: null })
      : new IORedis(workerOpts);

    connection.on('error', (err) => {
      logger.error(
        { code: err?.code, message: sanitizeErrorMessage(err?.message) },
        '[EmailWorker] Redis connection error'
      );
    });

    const worker = new Worker(EMAIL_QUEUE_NAME, processEmailJob, {
      connection,
      concurrency: Number(process.env.EMAIL_WORKER_CONCURRENCY) || 5,
    });

    worker.on('completed', (job) => {
      logger.info(
        { jobId: job.id, to: job.data?.to },
        '[EmailWorker] Job completed successfully'
      );
    });

    worker.on('failed', (job, err) => {
      logger.error(
        {
          jobId: job?.id,
          to: job?.data?.to,
          attemptsMade: job?.attemptsMade,
          maxAttempts: job?.opts?.attempts,
          code: err?.code,
          responseCode: err?.responseCode,
          message: sanitizeErrorMessage(err?.message),
        },
        '[EmailWorker] Job failed'
      );
    });

    worker.on('error', (err) => {
      logger.error(
        { code: err?.code, message: sanitizeErrorMessage(err?.message) },
        '[EmailWorker] Worker error'
      );
    });

    workerConnection = connection;
    emailWorkerInstance = worker;
    logger.info('[EmailWorker] Background email worker started');
    return emailWorkerInstance;
  })().finally(() => {
    startupInProgress = null;
  });

  return startupInProgress;
};

const getEmailWorker = () => emailWorkerInstance;

const closeEmailWorker = async () => {
  isShuttingDown = true;
  clearRecoveryTimer();

  if (startupInProgress) {
    try {
      await startupInProgress;
    } catch {
      // Ignore startup errors during shutdown
    }
  }

  const workerToClose = emailWorkerInstance;
  const connToClose = workerConnection;
  emailWorkerInstance = null;
  workerConnection = null;

  if (workerToClose) {
    try {
      await workerToClose.close();
      logger.info('[EmailWorker] Background email worker closed');
    } catch (err) {
      logger.error(
        { message: sanitizeErrorMessage(err?.message) },
        '[EmailWorker] Error closing email worker'
      );
    }
  }

  if (connToClose) {
    try {
      await connToClose.quit();
    } catch {
      connToClose.disconnect();
    }
  }
};

module.exports = {
  processEmailJob,
  startEmailWorker,
  getEmailWorker,
  closeEmailWorker,
};
