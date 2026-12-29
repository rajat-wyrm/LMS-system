const { execSync } = require('child_process');
const net = require('net');
const path = require('path');
const fs = require('fs');

const pgBin = 'c:\\Users\\ASUS\\pgsql\\pgsql\\bin';
const pgData = 'c:\\Users\\ASUS\\pgsql\\data';
const pgLog = 'c:\\Users\\ASUS\\pgsql\\pgsql.log';

function checkPort(port, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const s = net.createConnection({ port, host }, () => {
      s.destroy();
      resolve(true);
    });
    s.on('error', () => resolve(false));
  });
}

async function ensurePostgres() {
  let isRunning = await checkPort(5432);
  if (isRunning) {
    console.log('[PostgreSQL] Already running on port 5432.');
  } else {
    console.log('[PostgreSQL] Starting local PostgreSQL on port 5432...');
    const pgCtl = path.join(pgBin, 'pg_ctl.exe');
    if (!fs.existsSync(pgCtl)) {
      console.warn('[PostgreSQL] pg_ctl not found at', pgCtl);
      return;
    }
    try {
      execSync(`"${pgCtl}" -D "${pgData}" -l "${pgLog}" start`, { stdio: 'inherit' });
    } catch (err) {
      console.error('[PostgreSQL] Failed to start:', err.message);
    }

    // Wait up to 10 seconds
    for (let i = 0; i < 20; i++) {
      await new Promise((r) => setTimeout(r, 500));
      isRunning = await checkPort(5432);
      if (isRunning) break;
    }
  }

  if (isRunning) {
    console.log('[PostgreSQL] Verified running on port 5432.');

    // Ensure role ASUS exists
    const createuser = path.join(pgBin, 'createuser.exe');
    if (fs.existsSync(createuser)) {
      try {
        execSync(`"${createuser}" -U postgres -h 127.0.0.1 -p 5432 -s ASUS`, { stdio: 'ignore' });
        console.log('[PostgreSQL] Role ASUS created.');
      } catch (e) {
        // already exists
      }
    }

    // Check/create database lms_db
    const createdb = path.join(pgBin, 'createdb.exe');
    if (fs.existsSync(createdb)) {
      try {
        execSync(`"${createdb}" -U postgres -h 127.0.0.1 -p 5432 lms_db`, { stdio: 'ignore' });
        console.log('[PostgreSQL] Database lms_db created or already exists.');
      } catch (e) {
        // usually fails if database already exists, which is fine
        console.log('[PostgreSQL] Database lms_db is ready.');
      }
    }
  } else {
    console.error('[PostgreSQL] Could not establish connection on port 5432.');
  }
}

if (require.main === module) {
  ensurePostgres();
}

module.exports = { ensurePostgres, checkPort };
