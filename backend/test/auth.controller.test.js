const test = require('node:test');
const assert = require('node:assert/strict');
const { prisma } = require('../src/config/db');
const authController = require('../src/controllers/auth.controller');

test('login falls back to seeded demo credentials when Prisma cannot connect', async () => {
  const originalFindUnique = prisma.user.findUnique;
  prisma.user.findUnique = async () => {
    const error = new Error('connect ECONNREFUSED');
    error.code = 'ECONNREFUSED';
    throw error;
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

  prisma.user.findUnique = originalFindUnique;
});

// ---------------------------------------------------------------------------
// GET /auth/me (getMe) tests
// ---------------------------------------------------------------------------

const createResponse = () => ({
  statusCode: 200,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(payload) {
    this.payload = payload;
  },
});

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