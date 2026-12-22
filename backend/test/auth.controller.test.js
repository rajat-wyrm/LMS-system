const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { prisma } = require('../src/config/db');
const authController = require('../src/controllers/auth.controller');

test('login succeeds for valid registered user without exposing password', async () => {
  const originalFindUnique = prisma.user.findUnique;
  const hashedPassword = await bcrypt.hash('secret123', 10);

  prisma.user.findUnique = async ({ where }) => {
    if (where.email === 'user@lms.com') {
      return {
        id: 'user-1',
        name: 'Test User',
        email: 'user@lms.com',
        role: 'user',
        status: 'approved',
        password: hashedPassword,
      };
    }
    return null;
  };

  const response = {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.payload = payload;
    },
  };

  await authController.login(
    { body: { email: 'user@lms.com', password: 'secret123' } },
    response,
    (err) => {
      throw err;
    }
  );

  assert.equal(response.statusCode, 200);
  assert.equal(response.payload.success, true);
  assert.equal(response.payload.user.email, 'user@lms.com');
  assert.equal(response.payload.user.password, undefined);

  prisma.user.findUnique = originalFindUnique;
});

test('login rejects invalid or removed demo credentials', async () => {
  const originalFindUnique = prisma.user.findUnique;
  prisma.user.findUnique = async () => null;

  const response = {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.payload = payload;
    },
  };

  await authController.login(
    { body: { email: 'admin.amit@lms.com', password: 'password123' } },
    response,
    (err) => {
      throw err;
    }
  );

  assert.equal(response.statusCode, 401);
  assert.equal(response.payload.success, false);
  assert.equal(response.payload.error, 'Invalid credentials');

  prisma.user.findUnique = originalFindUnique;
});

test('login forwards database errors instead of falling back to demo credentials', async () => {
  const originalFindUnique = prisma.user.findUnique;
  prisma.user.findUnique = async () => {
    const error = new Error('connect ECONNREFUSED');
    error.code = 'ECONNREFUSED';
    throw error;
  };

  let capturedError = null;
  const response = {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.payload = payload;
    },
  };

  await authController.login(
    { body: { email: 'admin.amit@lms.com', password: 'password123' } },
    response,
    (err) => {
      capturedError = err;
    }
  );

  assert.ok(capturedError);
  assert.equal(capturedError.code, 'ECONNREFUSED');

  prisma.user.findUnique = originalFindUnique;
});