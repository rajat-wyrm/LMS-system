const { ensurePostgres } = require('./ensure-db');
const { execSync } = require('child_process');
const path = require('path');

(async () => {
  try {
    await ensurePostgres();
    console.log('[Prisma] Pushing schema to database...');
    const prismaCli = path.resolve(__dirname, '../backend/node_modules/prisma/build/index.js');
    const schema = path.resolve(__dirname, '../backend/prisma/schema.prisma');
    execSync(`node "${prismaCli}" db push --accept-data-loss`, {
      stdio: 'inherit',
      cwd: path.resolve(__dirname, '../backend'),
      env: {
        ...process.env,
        DATABASE_URL: 'postgresql://postgres@127.0.0.1:5432/lms_db?schema=public'
      }
    });
    console.log('[Prisma] Database push completed successfully!');
  } catch (err) {
    console.error('[Prisma] Failed to push schema:', err.message);
    process.exit(1);
  }
})();
