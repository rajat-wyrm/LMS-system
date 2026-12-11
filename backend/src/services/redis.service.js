require('dotenv').config();
const Redis = process.env.NODE_ENV === 'test'
  ? require('ioredis-mock')
  : require('ioredis');
const logger = require('../utils/logger');
const isTest = process.env.NODE_ENV === 'test';

const redisOptions = {
  lazyConnect: !isTest,
  enableOfflineQueue: isTest,
  maxRetriesPerRequest: null, // Required by BullMQ
  retryStrategy: (attempt) => Math.min(attempt * 100, 2000),
};

let redis;

if (process.env.REDIS_URL) {
  redis = new Redis(process.env.REDIS_URL, redisOptions);
} else {
  const port = Number(process.env.REDIS_PORT || 6379);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new RangeError('REDIS_PORT must be an integer between 1 and 65535.');
  }

  redis = new Redis({
    host: process.env.REDIS_HOST || '127.0.0.1',
    port,
    username: process.env.REDIS_USERNAME || undefined,
    password: process.env.REDIS_PASSWORD || undefined,
    ...redisOptions,
  });
}

redis.on('ready', () => {
  logger.info('Successfully connected to Redis');
});

redis.on('error', (err) => {
  logger.error({ err }, 'Redis connection error');
});

redis.on('reconnecting', (delay) => {
  logger.warn({ delay }, 'Redis reconnecting.');
});

module.exports = redis;
