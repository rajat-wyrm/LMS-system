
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
    assert.match(sentEmails[0].text, /reset-password/);
    assert.match(sentEmails[0].text, /15 minutes/);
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

// ---------------------------------------------------------------------------
// GET /auth/me (getMe) tests
// ---------------------------------------------------------------------------

test('getMe returns saved bio and avatar for the authenticated user', async () => {
  const originalFindUnique = prisma.user.findUnique;
  prisma.user.findUnique = async () => ({
    id: 'user-1',
    name: 'Test User',
    email: 'test@lms.com',
    role: 'user',
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    bio: 'Hello, I love learning.',
    avatar: '/uploads/avatars/test.png',
  });

  try {
    const res = createResponse();
    await authController.getMe({ user: { id: 'user-1' } }, res, (err) => {
      throw err;
    });

    assert.equal(res.statusCode, 200);
    assert.equal(res.payload.success, true);
    assert.equal(res.payload.data.bio, 'Hello, I love learning.');
    assert.equal(res.payload.data.avatar, '/uploads/avatars/test.png');
  } finally {
    prisma.user.findUnique = originalFindUnique;
  }
});

test('getMe handles nullable bio and avatar without failing', async () => {
  const originalFindUnique = prisma.user.findUnique;
  prisma.user.findUnique = async () => ({
    id: 'user-2',
    name: 'New User',
    email: 'new@lms.com',
    role: 'user',
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    bio: null,
    avatar: null,
  });

  try {
    const res = createResponse();
    await authController.getMe({ user: { id: 'user-2' } }, res, (err) => {
      throw err;
    });

    assert.equal(res.statusCode, 200);
    assert.equal(res.payload.success, true);
    assert.equal(res.payload.data.bio, null);
    assert.equal(res.payload.data.avatar, null);
  } finally {
    prisma.user.findUnique = originalFindUnique;
  }
});

test('getMe returns 404 when the user does not exist', async () => {
  const originalFindUnique = prisma.user.findUnique;
  prisma.user.findUnique = async () => null;

  try {
    const res = createResponse();
    await authController.getMe({ user: { id: 'missing-user' } }, res, (err) => {
      throw err;
    });

    assert.equal(res.statusCode, 404);
    assert.equal(res.payload.success, false);
    assert.equal(res.payload.error, 'User not found');
  } finally {
    prisma.user.findUnique = originalFindUnique;
  }
});

test('getMe only selects safe fields and never selects password', async () => {
  const originalFindUnique = prisma.user.findUnique;
  let capturedArgs;
  prisma.user.findUnique = async (args) => {
    capturedArgs = args;
    return {
      id: 'user-3',
      name: 'Safe User',
      email: 'safe@lms.com',
      role: 'user',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      bio: null,
      avatar: null,
    };
  };

  try {
    const res = createResponse();
    await authController.getMe({ user: { id: 'user-3' } }, res, (err) => {
      throw err;
    });

    assert.equal(capturedArgs.where.id, 'user-3');
    // Only this exact whitelist of fields may be selected
    assert.deepEqual(Object.keys(capturedArgs.select).sort(), [
      'avatar',
      'bio',
      'createdAt',
      'email',
      'id',
      'name',
      'role',
    ]);
    assert.equal(capturedArgs.select.password, undefined);
    assert.equal('password' in res.payload.data, false);
  } finally {
    prisma.user.findUnique = originalFindUnique;
  }
});

test('getMe forwards unexpected errors to next()', async () => {
  const originalFindUnique = prisma.user.findUnique;
  const dbError = new Error('database exploded');
  prisma.user.findUnique = async () => {
    throw dbError;
  };

  try {
    const res = createResponse();
    let forwardedError;
    await authController.getMe({ user: { id: 'user-4' } }, res, (err) => {
      forwardedError = err;
    });
    

    assert.equal(forwardedError, dbError);
  } finally {
    prisma.user.findUnique = originalFindUnique;
  }
});
test('login falls back to seeded demo credentials when Prisma cannot connect', async () => {
  const originalFindUnique = prisma.user.findUnique;

  try {
    prisma.user.findUnique = async () => {
      const error = new Error('connect ECONNREFUSED');
      error.code = 'ECONNREFUSED';
      throw error;
    };

    const response = createResponse();

    await authController.login(
      { body: { email: 'admin.amit@lms.com', password: 'password123' } },
      response,
      (err) => {
        throw err;
      }
    );

    assert.equal(response.statusCode, 200);
    assert.equal(response.payload.success, true);
    assert.equal(response.payload.user.email, 'admin.amit@lms.com');
    assert.equal(response.payload.user.role, 'admin');
  } finally {
    prisma.user.findUnique = originalFindUnique;
  }
});
