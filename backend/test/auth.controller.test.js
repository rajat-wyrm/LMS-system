const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { prisma } = require('../src/config/db');
const authController = require('../src/controllers/auth.controller');

const createMockResponse = () => ({
  statusCode: 200,
  payload: undefined,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(payload) {
    this.payload = payload;
  },
});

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

  try {
    const response = createMockResponse();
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
    assert.ok(response.payload.token);
  } finally {
    prisma.user.findUnique = originalFindUnique;
  }
});

test('login rejects existing user with incorrect password', async () => {
  const originalFindUnique = prisma.user.findUnique;
  const hashedPassword = await bcrypt.hash('correct-password', 10);

  prisma.user.findUnique = async () => ({
    id: 'user-1',
    name: 'Test User',
    email: 'user@lms.com',
    role: 'user',
    status: 'approved',
    password: hashedPassword,
  });

  try {
    const response = createMockResponse();
    await authController.login(
      { body: { email: 'user@lms.com', password: 'wrong-password' } },
      response,
      (err) => {
        throw err;
      }
    );

    assert.equal(response.statusCode, 401);
    assert.equal(response.payload.success, false);
    assert.equal(response.payload.error, 'Invalid credentials');
  } finally {
    prisma.user.findUnique = originalFindUnique;
  }
});

test('login rejects invalid or removed demo credentials', async () => {
  const originalFindUnique = prisma.user.findUnique;
  prisma.user.findUnique = async () => null;

  try {
    const response = createMockResponse();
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
  } finally {
    prisma.user.findUnique = originalFindUnique;
  }
});

test('login blocks pending, rejected, and suspended accounts', async () => {
  const originalFindUnique = prisma.user.findUnique;
  const hashedPassword = await bcrypt.hash('secret123', 10);

  const cases = [
    {
      status: 'pending',
      expectedError:
        'Your account is pending admin approval. Please wait for an admin to approve your account.',
    },
    {
      status: 'rejected',
      expectedError: 'Your account has been rejected. Please contact support.',
    },
    {
      status: 'suspended',
      expectedError: 'Your account has been suspended. Please contact support.',
    },
  ];

  try {
    for (const { status, expectedError } of cases) {
      prisma.user.findUnique = async () => ({
        id: `user-${status}`,
        name: 'Status User',
        email: `${status}@lms.com`,
        role: 'user',
        status,
        password: hashedPassword,
      });

      const response = createMockResponse();
      await authController.login(
        { body: { email: `${status}@lms.com`, password: 'secret123' } },
        response,
        (err) => {
          throw err;
        }
      );

      assert.equal(response.statusCode, 403);
      assert.equal(response.payload.success, false);
      assert.equal(response.payload.error, expectedError);
    }
  } finally {
    prisma.user.findUnique = originalFindUnique;
  }
});

test('register does not bypass normal flow for removed demo credentials', async () => {
  const originalFindUnique = prisma.user.findUnique;
  const originalCreate = prisma.user.create;

  let findUniqueCalled = false;
  let createCalled = false;
  let createdData = null;

  prisma.user.findUnique = async ({ where }) => {
    findUniqueCalled = true;
    assert.equal(where.email, 'admin.amit@lms.com');
    return null;
  };

  prisma.user.create = async ({ data }) => {
    createCalled = true;
    createdData = data;
    return {
      id: 'new-db-user-1',
      name: data.name,
      email: data.email,
      role: data.role,
      status: data.status,
      password: data.password,
    };
  };

  try {
    const response = createMockResponse();
    await authController.register(
      {
        body: {
          name: 'Amit Sharma',
          email: 'admin.amit@lms.com',
          password: 'password123',
        },
      },
      response,
      (err) => {
        throw err;
      }
    );

    assert.equal(findUniqueCalled, true);
    assert.equal(createCalled, true);
    assert.equal(response.statusCode, 201);
    assert.equal(response.payload.success, true);
    assert.equal(response.payload.user.id, 'new-db-user-1');
    assert.equal(response.payload.user.role, 'user');
    assert.equal(response.payload.user.password, undefined);
    assert.notEqual(createdData.password, 'password123');
  } finally {
    prisma.user.findUnique = originalFindUnique;
    prisma.user.create = originalCreate;
  }
});

test('login forwards database errors instead of falling back to demo credentials', async () => {
  const originalFindUnique = prisma.user.findUnique;
  prisma.user.findUnique = async () => {
    const error = new Error('connect ECONNREFUSED');
    error.code = 'ECONNREFUSED';
    throw error;
  };

  try {
    let capturedError = null;
    const response = createMockResponse();

    await authController.login(
      { body: { email: 'admin.amit@lms.com', password: 'password123' } },
      response,
      (err) => {
        capturedError = err;
      }
    );

    assert.ok(capturedError);
    assert.equal(capturedError.code, 'ECONNREFUSED');
  } finally {
    prisma.user.findUnique = originalFindUnique;
  }
});

test('getMe returns user profile including bio and avatar without selecting password', async () => {
  const originalFindUnique = prisma.user.findUnique;
  let capturedSelect = null;

  prisma.user.findUnique = async ({ where, select }) => {
    assert.equal(where.id, 'user-1');
    capturedSelect = select;
    return {
      id: 'user-1',
      name: 'Test User',
      email: 'user@lms.com',
      role: 'user',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      bio: 'Full-stack learner',
      avatar: 'https://example.com/avatar.png',
    };
  };

  try {
    const response = createMockResponse();
    await authController.getMe(
      { user: { id: 'user-1' } },
      response,
      (err) => {
        throw err;
      }
    );

    assert.equal(response.statusCode, 200);
    assert.equal(response.payload.success, true);
    assert.equal(response.payload.data.bio, 'Full-stack learner');
    assert.equal(response.payload.data.avatar, 'https://example.com/avatar.png');
    assert.equal(capturedSelect.password, undefined);
    assert.equal(response.payload.data.password, undefined);
  } finally {
    prisma.user.findUnique = originalFindUnique;
  }
});

test('getMe handles nullable bio and avatar fields', async () => {
  const originalFindUnique = prisma.user.findUnique;

  prisma.user.findUnique = async () => ({
    id: 'user-2',
    name: 'No Profile User',
    email: 'noprofile@lms.com',
    role: 'user',
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    bio: null,
    avatar: null,
  });

  try {
    const response = createMockResponse();
    await authController.getMe(
      { user: { id: 'user-2' } },
      response,
      (err) => {
        throw err;
      }
    );

    assert.equal(response.statusCode, 200);
    assert.equal(response.payload.success, true);
    assert.equal(response.payload.data.bio, null);
    assert.equal(response.payload.data.avatar, null);
  } finally {
    prisma.user.findUnique = originalFindUnique;
  }
});

test('getMe returns 404 when user is not found', async () => {
  const originalFindUnique = prisma.user.findUnique;
  prisma.user.findUnique = async () => null;

  try {
    const response = createMockResponse();
    await authController.getMe(
      { user: { id: 'missing-user' } },
      response,
      (err) => {
        throw err;
      }
    );

    assert.equal(response.statusCode, 404);
    assert.equal(response.payload.success, false);
    assert.equal(response.payload.error, 'User not found');
  } finally {
    prisma.user.findUnique = originalFindUnique;
  }
});

test('getMe forwards unexpected database errors to next', async () => {
  const originalFindUnique = prisma.user.findUnique;
  prisma.user.findUnique = async () => {
    const error = new Error('DB failure');
    error.code = 'ECONNRESET';
    throw error;
  };

  try {
    let capturedError = null;
    const response = createMockResponse();

    await authController.getMe(
      { user: { id: 'user-1' } },
      response,
      (err) => {
        capturedError = err;
      }
    );

    assert.ok(capturedError);
    assert.equal(capturedError.code, 'ECONNRESET');
  } finally {
    prisma.user.findUnique = originalFindUnique;
  }
});