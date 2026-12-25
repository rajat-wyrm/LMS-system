const { execFile } = require('node:child_process');
const { mkdir } = require('node:fs/promises');
const path = require('node:path');
const { promisify } = require('node:util');
const { PGlite } = require('@electric-sql/pglite');
const { PrismaPGlite } = require('pglite-prisma-adapter');
const lockfile = require('proper-lockfile');

async function initializeSchema(db) {
  const { rows } = await db.query(`SELECT to_regclass('public."User"') AS users`);
  if (rows[0].users) return;

  // Build a fresh database from the same schema as the generated client.
  // Never run a migration or reset against a configured PostgreSQL server.
  const prisma = path.join(path.dirname(require.resolve('prisma/package.json')), 'build/index.js');
  const { stdout } = await promisify(execFile)(process.execPath, [
    prisma, 'migrate', 'diff', '--from-empty', '--to-schema', 'prisma/schema.prisma', '--script',
  ], {
    cwd: path.resolve(__dirname, '../..'),
    windowsHide: true,
    env: { ...process.env, DOTENV_CONFIG_QUIET: 'true' },
  });
  await db.transaction(tx => tx.exec(stdout));
}

// Omit the directory for an isolated, in-memory test database.
async function openLocalDatabase(directory) {
  let release;
  let db;
  const close = async () => {
    try {
      await db?.close();
    } finally {
      await release?.();
    }
  };

  try {
    if (directory) {
      await mkdir(directory, { recursive: true });
      // Only one PGlite instance may write to a data directory at a time.
      release = await lockfile.lock(directory);
    }
    db = await PGlite.create(directory);
    await initializeSchema(db);
    return { adapter: new PrismaPGlite(db), close };
  } catch (error) {
    await close();
    if (error.code === 'ELOCKED') {
      throw new Error('The development database is already in use. Stop the other dev server first.');
    }
    throw error;
  }
}

module.exports = { openLocalDatabase };
