
const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { prisma } = require('../src/config/db');
const emailQueue = require('../src/queues/email.queue');

// Mock email delivery before loading the controller.
const originalAddEmailJob = emailQueue.addEmailJob;
const sentEmails = [];

emailQueue.addEmailJob = async (email) => {
  sentEmails.push(email);
  return { id: 'test-email-job' };
};

process.env.JWT_SECRET = 'test-jwt-secret';

const authController = require('../src/controllers/auth.controller');

const createResponse = () => ({
  statusCode: 200,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(payload) {
    this.payload = payload;
    return this;
  },
});

const testUser = {
  id: 'reset-user-1',
  email: 'student@example.com',
  password: 'hashed-password',
};

test('forgotPassword does not expose reset link or token in API response', async () => {
  const originalFindUnique = prisma.user.findUnique;
  prisma.user.findUnique = async () => testUser;

  try {
    sentEmails.length = 0;
    const res = createResponse();

    await authController.forgotPassword(
      { body: { email: testUser.email } },
      res,
      (err) => { throw err; }
    );

    assert.equal(res.statusCode, 200);
    assert.equal(res.payload.success, true);
    assert.equal('resetLink' in res.payload, false);
    assert.equal(JSON.stringify(res.payload).includes('token'), false);
  } finally {
    prisma.user.findUnique = originalFindUnique;
  }
});

test('forgotPassword still triggers reset email delivery', async () => {
  const originalFindUnique = prisma.user.findUnique;
  prisma.user.findUnique = async () => testUser;

  try {
    sentEmails.length = 0;
    const res = createResponse();

    await authController.forgotPassword(
      { body: { email: testUser.email } },
      res,
      (err) => { throw err; }
    );

    assert.equal(sentEmails.length, 1);
    assert.equal(sentEmails[0].to, testUser.email);
    assert.match(sentEmails[0].body, /reset-password/);
    assert.match(sentEmails[0].body, /15 minutes/);
  } finally {
    prisma.user.findUnique = originalFindUnique;
  }
});

test('registered and unregistered emails receive the same generic response', async () => {
  const originalFindUnique = prisma.user.findUnique;

  try {
    prisma.user.findUnique = async () => testUser;
    const registeredResponse = createResponse();

    await authController.forgotPassword(
      { body: { email: testUser.email } },
      registeredResponse,
      (err) => { throw err; }
    );

    prisma.user.findUnique = async () => null;
    const unregisteredResponse = createResponse();

    await authController.forgotPassword(
      { body: { email: 'unknown@example.com' } },
      unregisteredResponse,
      (err) => { throw err; }
    );

    assert.equal(registeredResponse.statusCode, 200);
    assert.equal(unregisteredResponse.statusCode, 200);
    assert.deepEqual(unregisteredResponse.payload, registeredResponse.payload);
  } finally {
    prisma.user.findUnique = originalFindUnique;
  }
});

test('resetPassword rejects invalid tokens', async () => {
  const originalFindUnique = prisma.user.findUnique;
  prisma.user.findUnique = async () => testUser;

  try {
    const res = createResponse();

    await authController.resetPassword(
      {
        params: { id: testUser.id, token: 'invalid-token' },
        body: { password: 'NewPassword123!' },
      },
      res,
      (err) => { throw err; }
    );

    assert.equal(res.statusCode, 400);
    assert.equal(res.payload.error, 'Invalid or expired token');
  } finally {
    prisma.user.findUnique = originalFindUnique;
  }
});

test('resetPassword rejects expired tokens', async () => {
  const originalFindUnique = prisma.user.findUnique;
  prisma.user.findUnique = async () => testUser;

  try {
    const expiredToken = jwt.sign(
      { id: testUser.id, email: testUser.email },
      process.env.JWT_SECRET + testUser.password,
      { expiresIn: -1 }
    );

    const res = createResponse();

    await authController.resetPassword(
      {
        params: { id: testUser.id, token: expiredToken },
        body: { password: 'NewPassword123!' },
      },
      res,
      (err) => { throw err; }
    );

    assert.equal(res.statusCode, 400);
    assert.equal(res.payload.error, 'Invalid or expired token');
  } finally {
    prisma.user.findUnique = originalFindUnique;
  }
});

test.after(() => {
  emailQueue.addEmailJob = originalAddEmailJob;
});
