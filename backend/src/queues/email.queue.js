const { Queue } = require('bullmq');
const IORedis = require('ioredis');
const logger = require('../utils/logger');
const { sendEmailWithRetry, sanitizeErrorMessage } = require('../services/email.service');

const EMAIL_QUEUE_NAME = 'email-queue';

const getRedisConnectionOptions = () => {
  if (process.env.REDIS_URL) {
    return {
      url: process.env.REDIS_URL,
      maxRetriesPerRequest: null,
      enableOfflineQueue: false,
      lazyConnect: true,
      connectTimeout: 2000,
      retryStrategy: () => null,
    };
  }

  return {
    host: process.env.REDIS_HOST || '127.0.0.1',
    port: Number(process.env.REDIS_PORT) || 6379,
    password: process.env.REDIS_PASSWORD || undefined,
    maxRetriesPerRequest: null,
    enableOfflineQueue: false,
    lazyConnect: true,
    connectTimeout: 2000,
    retryStrategy: () => null,
  };
};

const createQueueConnection = () => {
  const opts = getRedisConnectionOptions();
  const client = opts.url ? new IORedis(opts.url, opts) : new IORedis(opts);
  client.on('error', (err) => {
    logger.warn(
      { code: err?.code, message: sanitizeErrorMessage(err?.message) },
      '[EmailQueue] Redis connection error'
    );
  });
  client.on('end', () => {
    // Allow future addEmailJob calls to reconnect cleanly if Redis restarts
    if (queueConnection === client) {
      queueConnection = null;
      emailQueueInstance = null;
    }
  });
  return client;
};

let queueConnection = null;
let emailQueueInstance = null;
let customEmailQueue = null;

const getDefaultJobOptions = () => ({
  attempts: Number(process.env.EMAIL_JOB_ATTEMPTS) || 3,
  backoff: {
    type: 'exponential',
    delay: Number(process.env.EMAIL_JOB_BACKOFF_MS) || 2000,
  },
  removeOnComplete: true,
  removeOnFail: 100,
});

const ensureEmailQueue = async () => {
  if (customEmailQueue) {
    return customEmailQueue;
  }

  if (emailQueueInstance && queueConnection && queueConnection.status === 'ready') {
    return emailQueueInstance;
  }

  if (emailQueueInstance) {
    await closeEmailQueue();
  }

  const conn = createQueueConnection();
  try {
    await conn.connect();
  } catch (err) {
    conn.disconnect();
    throw err;
  }

  queueConnection = conn;
  emailQueueInstance = new Queue(EMAIL_QUEUE_NAME, {
    connection: queueConnection,
    defaultJobOptions: getDefaultJobOptions(),
  });
  emailQueueInstance.on('error', (err) => {
    logger.warn(
      { code: err?.code, message: sanitizeErrorMessage(err?.message) },
      '[EmailQueue] Queue error'
    );
  });

  return emailQueueInstance;
};

// Test helper for injecting a mock BullMQ queue without a live Redis server
const setEmailQueue = (queue) => {
  customEmailQueue = queue;
};

const resetEmailQueue = () => {
  customEmailQueue = null;
};

const isRedisUnavailableError = (err) => {
  const code = err?.code;
  const msg = err?.message || '';
  return (
    code === 'ECONNREFUSED' ||
    code === 'ENOTFOUND' ||
    code === 'ETIMEDOUT' ||
    msg.includes('Connection is closed') ||
    msg.includes("Stream isn't writeable") ||
    msg.includes('ECONNREFUSED') ||
    msg.includes('connect ECONNREFUSED')
  );
};

// Backward-compatible named export
const emailQueue = {
  add: async (...args) => {
    const queue = await ensureEmailQueue();
    return queue.add(...args);
  },
  close: () => closeEmailQueue(),
};

/**
 * Enqueue an email job into BullMQ with retry/backoff, falling back to direct
 * SMTP delivery with retries if Redis is unavailable.
 * Never logs email bodies, reset links, tokens, or credentials.
 */
const addEmailJob = async (emailData, jobOptions = {}) => {
  const jobName = emailData?.type || 'send-email';
  const mergedOptions = {
    ...getDefaultJobOptions(),
    ...jobOptions,
  };

  try {
    const queue = await ensureEmailQueue();
    const job = await queue.add(jobName, emailData, mergedOptions);

    logger.info(
      { jobId: job.id, to: emailData?.to, type: jobName },
      '[EmailQueue] Email job enqueued'
    );

    return job;
  } catch (err) {
    if (!isRedisUnavailableError(err)) {
      logger.error(
        { to: emailData?.to, code: err?.code, message: sanitizeErrorMessage(err?.message) },
        '[EmailQueue] Failed to enqueue email job'
      );
      throw err;
    }

    logger.warn(
      { to: emailData?.to, code: err?.code, message: sanitizeErrorMessage(err?.message) },
      '[EmailQueue] Redis unavailable; falling back to direct email delivery'
    );

    const result = await sendEmailWithRetry(emailData, {
      attempts: Number(process.env.EMAIL_JOB_ATTEMPTS) || 3,
      baseDelayMs: Number(process.env.EMAIL_JOB_BACKOFF_MS) || 1000,
    });

    return {
      id: `direct-${Date.now()}`,
      direct: true,
      result,
    };
  }
};

const closeEmailQueue = async () => {
  customEmailQueue = null;

  if (emailQueueInstance) {
    try {
      await emailQueueInstance.close();
    } catch (err) {
      logger.warn({ message: sanitizeErrorMessage(err?.message) }, '[EmailQueue] Error closing queue');
    }
    emailQueueInstance = null;
  }

  if (queueConnection) {
    try {
      await queueConnection.quit();
    } catch {
      queueConnection.disconnect();
    }
    queueConnection = null;
  }
};

module.exports = {
  EMAIL_QUEUE_NAME,
  emailQueue,
  ensureEmailQueue,
  setEmailQueue,
  resetEmailQueue,
  addEmailJob,
  closeEmailQueue,
  getDefaultJobOptions,
  getRedisConnectionOptions,
};
