const test = require('node:test');
const assert = require('node:assert/strict');
const { mkdtemp, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { PrismaClient } = require('@prisma/client');
const request = require('supertest');

process.env.LOG_LEVEL = 'silent';
process.env.JWT_SECRET = 'test-only';
const { openLocalDatabase } = require('../src/config/localDatabase');
const { getPrisma, connectDB } = require('../src/config/db');

test('local development supports registration, login and persistence across restarts', async (t) => {
  const prefix = path.resolve(tmpdir(), 'lms-dev-test-');
  const directory = await mkdtemp(prefix);
  t.after(async () => {
    assert.equal(path.dirname(directory), path.dirname(prefix));
    assert.ok(directory.startsWith(prefix));
    await rm(directory, { recursive: true, force: true });
  });

  const local = await openLocalDatabase(directory);
  const prisma = getPrisma(local.adapter);
  const email = 'student@example.org';
  const password = 'test-password';
  try {
    await connectDB();
    await assert.rejects(openLocalDatabase(directory), /already in use/);
    const app = require('../src/app');
    const health = await request(app).get('/health').expect(200);
    assert.equal(health.body.db, 'ok');
    await request(app).post('/api/auth/register').send({ name: 'Student', email, password }).expect(201);
    const login = await request(app).post('/api/auth/login').send({ email, password }).expect(200);
    assert.ok(login.body.token);
    assert.equal(login.body.user.role, 'user');
  } finally {
    await prisma.$disconnect();
    await local.close();
  }

  const reopened = await openLocalDatabase(directory);
  const client = new PrismaClient({ adapter: reopened.adapter });
  try {
    const user = await client.user.findUnique({ where: { email } });
    assert.equal(user.name, 'Student');
  } finally {
    await client.$disconnect();
    await reopened.close();
  }
});
