const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const dbModulePath = path.resolve(__dirname, '../src/config/db.js');
const controllerModulePath = path.resolve(__dirname, '../src/controllers/admin.controller.js');

test('getDashboardStats returns a revenue trend without crashing', async () => {
  const prisma = {
    user: {
      count: async () => 0,
      findMany: async () => [],
    },
    course: {
      count: async () => 0,
    },
    enrollment: {
      count: async () => 0,
      findMany: async () => [],
    },
  };

  const originalDbModule = require.cache[dbModulePath];
  require.cache[dbModulePath] = {
    id: dbModulePath,
    filename: dbModulePath,
    loaded: true,
    exports: { prisma },
  };
  delete require.cache[controllerModulePath];

  const controller = require('../src/controllers/admin.controller.js');
  const req = { query: {} };
  const res = {
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
    },
  };

  let nextError;
  await controller.getDashboardStats(req, res, (error) => {
    nextError = error;
  });

  assert.equal(nextError, undefined);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.revenueTrend, '0%');
  assert.equal(res.body.data.revenueTrendUp, true);

  if (originalDbModule) {
    require.cache[dbModulePath] = originalDbModule;
  } else {
    delete require.cache[dbModulePath];
  }
  delete require.cache[controllerModulePath];
});

const withMockedController = async (prisma, run) => {
  const originalDbModule = require.cache[dbModulePath];
  require.cache[dbModulePath] = {
    id: dbModulePath,
    filename: dbModulePath,
    loaded: true,
    exports: { prisma },
  };
  delete require.cache[controllerModulePath];

  try {
    const controller = require('../src/controllers/admin.controller.js');
    await run(controller);
  } finally {
    if (originalDbModule) {
      require.cache[dbModulePath] = originalDbModule;
    } else {
      delete require.cache[controllerModulePath];
    }
    delete require.cache[controllerModulePath];
  }
};

const createMockRes = () => ({
  statusCode: null,
  body: null,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(payload) {
    this.body = payload;
  },
});

test('getAnalytics filters by date range, uses a single distinct-user cohort funnel, and marks cohortRetention unavailable', async () => {
  const userCountQueries = [];
  const enrollmentCountQueries = [];
  const prisma = {
    user: {
      count: async (args) => {
        userCountQueries.push(args);
        if (args?.where?.enrollments?.some?.status === 'completed') return 2;
        if (args?.where?.enrollments?.some) return 5;
        return 10;
      },
    },
    course: {
      count: async () => 4,
      findMany: async () => [{ category: 'Programming' }],
    },
    enrollment: {
      count: async (args) => {
        enrollmentCountQueries.push(args);
        if (args?.where?.status === 'completed') return 3;
        if (args?.where?.status === 'active') return 6;
        return 9;
      },
      findMany: async () => [
        { course: { price: 1000, category: 'Programming' }, createdAt: new Date() },
        { course: { price: 500, category: 'Programming' }, createdAt: new Date() },
        { course: { price: 500, category: 'Design' }, createdAt: new Date() },
      ],
    },
  };

  await withMockedController(prisma, async (controller) => {
    const req = { query: { range: 'Last 7 Days' } };
    const res = createMockRes();
    let nextError;

    await controller.getAnalytics(req, res, (error) => {
      nextError = error;
    });

    assert.equal(nextError, undefined);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.dateRange, 'Last 7 Days');

    // Funnel uses the same role=user cohort and distinct-user relations (some)
    const funnelSignupQuery = userCountQueries.find(
      (q) => q?.where?.role === 'user' && q.where.createdAt?.gte instanceof Date && !q.where.enrollments,
    );
    const funnelEnrolledQuery = userCountQueries.find(
      (q) => q?.where?.role === 'user' && q.where.createdAt?.gte instanceof Date && q.where.enrollments?.some && !q.where.enrollments.some.status,
    );
    const funnelCompletedQuery = userCountQueries.find(
      (q) => q?.where?.role === 'user' && q.where.createdAt?.gte instanceof Date && q.where.enrollments?.some?.status === 'completed',
    );
    assert.ok(funnelSignupQuery, 'Expected cohort signup query with createdAt.gte');
    assert.ok(funnelEnrolledQuery, 'Expected distinct enrolled cohort query with enrollments.some');
    assert.ok(funnelCompletedQuery, 'Expected distinct completed cohort query with enrollments.some.status=completed');

    assert.deepEqual(
      res.body.data.funnelStages.map((s) => ({ stage: s.stage, count: s.count, pct: s.pct })),
      [
        { stage: 'Signups', count: 10, pct: 100 },
        { stage: 'Enrolled', count: 5, pct: 50 },
        { stage: 'Completed', count: 2, pct: 20 },
      ],
    );

    assert.equal(res.body.data.cohortRetention.available, false);
    assert.match(res.body.data.cohortRetention.reason, /unavailable/i);
    assert.deepEqual(res.body.data.cohortRetention.weeks, []);
    assert.deepEqual(res.body.data.cohortRetention.cohorts, []);
    assert.deepEqual(
      res.body.data.courseDistribution.map((c) => ({ name: c.name, value: c.value })),
      [
        { name: 'Programming', value: 67 },
        { name: 'Design', value: 33 },
      ],
    );
    assert.ok(enrollmentCountQueries.every((q) => q?.where?.createdAt?.gte instanceof Date));
  });
});

test('getAnalytics supports All Time without createdAt filter and returns 0% funnel for empty cohort', async () => {
  const userCountQueries = [];
  const enrollmentCountQueries = [];
  const prisma = {
    user: {
      count: async (args) => {
        userCountQueries.push(args);
        return 0;
      },
    },
    course: {
      count: async () => 0,
      findMany: async () => [],
    },
    enrollment: {
      count: async (args) => {
        enrollmentCountQueries.push(args);
        return 0;
      },
      findMany: async () => [],
    },
  };

  await withMockedController(prisma, async (controller) => {
    const req = { query: { range: 'All Time' } };
    const res = createMockRes();
    let nextError;

    await controller.getAnalytics(req, res, (error) => {
      nextError = error;
    });

    assert.equal(nextError, undefined);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.data.dateRange, 'All Time');
    assert.equal(res.body.data.monthlyStats.length, 12);
    assert.deepEqual(
      res.body.data.funnelStages.map((s) => s.pct),
      [0, 0, 0],
    );
    assert.deepEqual(res.body.data.courseDistribution, []);
    assert.ok(enrollmentCountQueries.every((q) => !q?.where?.createdAt));
    const cohortQueries = userCountQueries.filter((q) => q?.where?.enrollments);
    assert.equal(cohortQueries.length, 2);
    assert.ok(cohortQueries.every((q) => !q?.where?.createdAt));
  });
});
