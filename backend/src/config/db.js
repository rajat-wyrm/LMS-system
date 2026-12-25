require('./env');
const { PrismaClient } = require('@prisma/client');
const { PrismaPg } = require('@prisma/adapter-pg');
const logger = require('../utils/logger');

let client;

// The server selects the adapter before loading controllers and scheduled jobs.
// Standalone scripts can still import the shared Prisma client directly.
function getPrisma(adapter) {
  if (adapter && client) throw new Error('The database client is already initialized.');
  if (!client) {
    client = new PrismaClient({
      adapter: adapter ?? new PrismaPg({ connectionString: process.env.DATABASE_URL }),
      log: ['warn'],
    });
  }
  return client;
}

function isDatabaseUnavailable(error) {
  return ['ECONNREFUSED', 'P1001', 'ENOTFOUND', 'ETIMEDOUT'].includes(error.code) ||
    error.meta?.driverAdapterError?.cause?.kind === 'DatabaseNotReachable';
}

async function connectDB() {
  const prisma = getPrisma();
  await prisma.$connect();
  // The pg adapter opens connections lazily. Verify the database before listening.
  await prisma.$queryRaw`SELECT 1`;
  logger.info('Database ready.');
}

module.exports = {
  getPrisma,
  connectDB,
  isDatabaseUnavailable,
  get prisma() { return getPrisma(); },
};
