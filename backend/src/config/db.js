require('./env');
const { PrismaClient } = require('@prisma/client');
const { PrismaPg } = require('@prisma/adapter-pg');
const logger = require('../utils/logger');

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  log: ['query', 'info', 'warn', 'error'],
});

const getPrisma = () => prisma;

function isDatabaseUnavailable(error) {
  return ['ECONNREFUSED', 'P1001', 'ENOTFOUND', 'ETIMEDOUT'].includes(error.code) ||
    error.meta?.driverAdapterError?.cause?.kind === 'DatabaseNotReachable';
}

async function connectDB() {
  await prisma.$connect();
  // The pg adapter opens connections lazily. Verify the database before listening.
  await prisma.$queryRaw`SELECT 1`;
  logger.info('Database ready.');
}

module.exports = { prisma, getPrisma, connectDB, isDatabaseUnavailable };
