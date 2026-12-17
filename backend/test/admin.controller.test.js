const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const dbModulePath = path.resolve(__dirname, '../src/config/db.js');
const controllerModulePath = path.resolve(__dirname, '../src/controllers/admin.controller.js');

const loadControllerWithMockPrisma = (prisma) => {
  const originalDbModule = require.cache[dbModulePath];
  require.cache[dbModulePath] = {
    id: dbModulePath,
    filename: dbModulePath,
    loaded: true,
    exports: { prisma },
  };
  delete require.cache[controllerModulePath];

  const controller = require('../src/controllers/admin.controller.js');

  const cleanup = () => {
    if (originalDbModule) {
      require.cache[dbModulePath] = originalDbModule;
    } else {
      delete require.cache[dbModulePath];
    }
    delete require.cache[controllerModulePath];
  };

  return { controller, cleanup };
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
    return this;
  },
});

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

  const { controller, cleanup } = loadControllerWithMockPrisma(prisma);
  try {
    const req = { query: {} };
    const res = createMockRes();

    let nextError;
    await controller.getDashboardStats(req, res, (error) => {
      nextError = error;
    });

    assert.equal(nextError, undefined);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.revenueTrend, '0%');
    assert.equal(res.body.data.revenueTrendUp, true);
  } finally {
    cleanup();
  }
});

test('getDashboardStats validates date filters and rejects invalid ranges', async () => {
  const prisma = {
    user: { count: async () => 0, findMany: async () => [] },
    course: { count: async () => 0 },
    enrollment: { count: async () => 0, findMany: async () => [] },
  };

  const { controller, cleanup } = loadControllerWithMockPrisma(prisma);
  try {
    const resInvalid = createMockRes();
    await controller.getDashboardStats(
      { query: { startDate: 'not-a-date', endDate: '2026-10-10' } },
      resInvalid,
      () => {},
    );
    assert.equal(resInvalid.statusCode, 400);
    assert.equal(resInvalid.body.success, false);

    const resReversed = createMockRes();
    await controller.getDashboardStats(
      { query: { startDate: '2026-10-20', endDate: '2026-10-10' } },
      resReversed,
      () => {},
    );
    assert.equal(resReversed.statusCode, 400);
    assert.equal(resReversed.body.success, false);
  } finally {
    cleanup();
  }
});

test('getAnalytics computes cohortRetention, engagementData avgDuration, engagementOverview, and satisfactionData', async () => {
  const now = new Date();
  const weekMs = 7 * 24 * 60 * 60 * 1000;
  // Two cohorts: 2 weeks ago and 1 week ago (Monday-aligned UTC)
  const day = now.getUTCDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const currentWeekStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + diffToMonday),
  );
  const twoWeeksAgoStart = new Date(currentWeekStart.getTime() - 2 * weekMs);
  const oneWeekAgoStart = new Date(currentWeekStart.getTime() - 1 * weekMs);
  const activeNow = new Date(Math.max(currentWeekStart.getTime(), now.getTime() - 1000));

  const students = [
    { id: 's1', createdAt: new Date(twoWeeksAgoStart.getTime() + 60_000) },
    { id: 's2', createdAt: new Date(twoWeeksAgoStart.getTime() + 120_000) },
    { id: 's3', createdAt: new Date(oneWeekAgoStart.getTime() + 60_000) },
  ];

  const enrollments = [
    {
      userId: 's1',
      status: 'completed',
      progress: 100,
      createdAt: new Date(twoWeeksAgoStart.getTime() + 3600_000),
      updatedAt: activeNow,
      lastWatchedAt: new Date(oneWeekAgoStart.getTime() + 3600_000), // active in W1 for s1
      playbackPositions: { l1: 600, l2: 600 }, // 20 mins
      completedLessons: [{ id: 'l1' }, { id: 'l2' }],
      course: { price: 500 },
    },
    {
      userId: 's2',
      status: 'active',
      progress: 0,
      createdAt: new Date(twoWeeksAgoStart.getTime() + 3600_000),
      updatedAt: new Date(twoWeeksAgoStart.getTime() + 3600_000),
      lastWatchedAt: null, // never returned in W1 or W2
      playbackPositions: {},
      completedLessons: [],
      course: { price: 500 },
    },
    {
      userId: 's3',
      status: 'active',
      progress: 50,
      createdAt: activeNow, // active in past 7 days + in W1 for oneWeekAgo cohort
      updatedAt: activeNow,
      lastWatchedAt: activeNow,
      playbackPositions: { l1: 900 }, // 15 mins
      completedLessons: [{ id: 'l1' }],
      course: { price: 1000 },
    },
  ];

  const reviews = [
    { userId: 's1', rating: 5, createdAt: activeNow },
    { userId: 's3', rating: 4, createdAt: activeNow },
  ];

  const prisma = {
    user: {
      count: async ({ where } = {}) => {
        if (where?.role === 'user') return students.length;
        if (where?.status === 'approved') return 3;
        return 4;
      },
      findMany: async () => students,
    },
    course: {
      findMany: async () => [{ category: 'Programming' }, { category: 'Design' }],
    },
    enrollment: {
      count: async ({ where } = {}) => {
        if (where?.status === 'completed') return 1;
        return enrollments.length;
      },
      findMany: async ({ where } = {}) => {
        if (where?.createdAt?.gte && where?.createdAt?.lt) {
          return enrollments.filter(
            (e) => e.createdAt >= where.createdAt.gte && e.createdAt < where.createdAt.lt,
          );
        }
        return enrollments;
      },
    },
    review: {
      findMany: async () => reviews,
    },
  };

  const { controller, cleanup } = loadControllerWithMockPrisma(prisma);
  try {
    const res = createMockRes();
    let nextError;
    await controller.getAnalytics({ query: {} }, res, (err) => {
      nextError = err;
    });

    assert.equal(nextError, undefined);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);

    const { data } = res.body;

    // cohortRetention checks
    assert.deepEqual(data.cohortRetention.weeks, ['W0', 'W1', 'W2', 'W3', 'W4', 'W5']);
    assert.equal(data.cohortRetention.cohorts.length, 2);

    const olderCohort = data.cohortRetention.cohorts[0];
    assert.equal(olderCohort.values[0], 100); // W0
    assert.equal(olderCohort.values[1], 50);  // W1: s1 retained, s2 not retained -> 50%
    assert.equal(olderCohort.values[3], null); // W3 is in the future

    const newerCohort = data.cohortRetention.cohorts[1];
    assert.equal(newerCohort.values[0], 100); // W0
    assert.equal(newerCohort.values[1], 100); // W1: s3 active in current week -> 100%
    assert.equal(newerCohort.values[2], null); // W2 is in the future

    // engagementData checks (sessions & non-zero avgDuration for activeNow)
    const activeDayName = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][activeNow.getDay()];
    const activeDayEntry = data.engagementData.find((d) => d.name === activeDayName);
    assert.ok(activeDayEntry);
    assert.ok(activeDayEntry.sessions >= 1);
    assert.ok(activeDayEntry.avgDuration > 0);

    // engagementOverview checks
    assert.equal(data.engagementOverview.length, 4);
    assert.equal(data.engagementOverview[1].label, 'Lessons Completed');
    assert.equal(data.engagementOverview[1].value, '3');

    // satisfactionData checks
    assert.ok(data.satisfactionData.monthly.length > 0);
    assert.equal(data.satisfactionData.monthly[0].rating, 4.5);
    assert.equal(data.satisfactionData.monthly[0].positiveSentiment, 100);
    assert.equal(data.satisfactionData.monthly[0].nps, 50); // 1 promoter (5), 0 detractors (<=3) out of 2 -> 50

    // kpiSummary.activeUsers reflects approved users (3), not active enrollments
    assert.equal(data.kpiSummary.activeUsers.raw, 3);
  } finally {
    cleanup();
  }
});

test('getAnalytics returns empty cohortRetention and satisfactionData when no data exists, and rejects invalid dates', async () => {
  const prisma = {
    user: { count: async () => 0, findMany: async () => [] },
    course: { findMany: async () => [] },
    enrollment: { count: async () => 0, findMany: async () => [] },
    review: { findMany: async () => [] },
  };

  const { controller, cleanup } = loadControllerWithMockPrisma(prisma);
  try {
    const res = createMockRes();
    await controller.getAnalytics({ query: {} }, res, () => {});
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body.data.cohortRetention.cohorts, []);
    assert.deepEqual(res.body.data.engagementOverview, []);
    assert.deepEqual(res.body.data.satisfactionData, {
      daily: [],
      weekly: [],
      monthly: [],
      quarterly: [],
    });

    const badRes = createMockRes();
    await controller.getAnalytics({ query: { startDate: 'bad-date' } }, badRes, () => {});
    assert.equal(badRes.statusCode, 400);
    assert.equal(badRes.body.success, false);
  } finally {
    cleanup();
  }
});

test('getDashboardStats filters metrics when startDate and endDate are provided', async () => {
  const capturedWhere = [];
  const prisma = {
    user: {
      count: async ({ where } = {}) => {
        if (where?.createdAt) capturedWhere.push({ model: 'user', createdAt: where.createdAt });
        return where?.createdAt?.gte ? 5 : 20;
      },
      findMany: async () => [],
    },
    course: {
      count: async ({ where } = {}) => {
        if (where?.createdAt) capturedWhere.push({ model: 'course', createdAt: where.createdAt });
        return 3;
      },
    },
    enrollment: {
      count: async () => 10,
      findMany: async ({ where } = {}) => {
        if (where?.createdAt?.gte && where?.createdAt?.lte) {
          return [{ course: { price: 250 } }, { course: { price: 750 } }];
        }
        return [];
      },
    },
  };

  const { controller, cleanup } = loadControllerWithMockPrisma(prisma);
  try {
    const startDate = '2026-10-01T00:00:00.000Z';
    const endDate = '2026-10-31T23:59:59.999Z';
    const res = createMockRes();
    await controller.getDashboardStats({ query: { startDate, endDate } }, res, () => {});

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.data.isFiltered, true);
    assert.equal(res.body.data.revenueCount, 1000);
    assert.ok(
      capturedWhere.some(
        (q) =>
          q.model === 'user' &&
          q.createdAt.gte?.toISOString() === startDate &&
          q.createdAt.lte?.toISOString() === endDate,
      ),
    );
  } finally {
    cleanup();
  }
});

test('getAnalytics applies date filtering and restricts funnelStages to one signup cohort with distinct users', async () => {
  const startDate = '2026-10-01T00:00:00.000Z';
  const endDate = '2026-10-31T23:59:59.999Z';

  // Only 2 students signed up inside the filtered period
  const periodStudents = [
    { id: 'period-u1', createdAt: new Date('2026-10-05T10:00:00.000Z') },
    { id: 'period-u2', createdAt: new Date('2026-10-12T10:00:00.000Z') },
  ];

  // Enrollments in the period include:
  // - 2 enrollments for period-u1 (should count once in Enrolled, once in Completed)
  // - 1 enrollment for older-u99 who signed up before October (must NOT inflate Enrolled/Completed)
  const periodEnrollments = [
    {
      userId: 'period-u1',
      status: 'completed',
      progress: 100,
      createdAt: new Date('2026-10-06T00:00:00.000Z'),
      updatedAt: new Date('2026-10-10T00:00:00.000Z'),
      lastWatchedAt: new Date('2026-10-10T00:00:00.000Z'),
      playbackPositions: { l1: 600 },
      completedLessons: [{ id: 'l1' }],
      course: { price: 500 },
    },
    {
      userId: 'period-u1',
      status: 'active',
      progress: 20,
      createdAt: new Date('2026-10-08T00:00:00.000Z'),
      updatedAt: new Date('2026-10-08T00:00:00.000Z'),
      lastWatchedAt: null,
      playbackPositions: {},
      completedLessons: [],
      course: { price: 300 },
    },
    {
      userId: 'older-u99',
      status: 'completed',
      progress: 100,
      createdAt: new Date('2026-10-09T00:00:00.000Z'),
      updatedAt: new Date('2026-10-11T00:00:00.000Z'),
      lastWatchedAt: new Date('2026-10-11T00:00:00.000Z'),
      playbackPositions: { l1: 300 },
      completedLessons: [{ id: 'l1' }],
      course: { price: 200 },
    },
  ];

  const seenDateFilters = [];
  const prisma = {
    user: {
      count: async ({ where } = {}) => {
        if (where?.createdAt) seenDateFilters.push({ op: 'user.count', where });
        return periodStudents.length;
      },
      findMany: async ({ where } = {}) => {
        if (where?.createdAt) seenDateFilters.push({ op: 'user.findMany', where });
        return periodStudents;
      },
    },
    course: {
      findMany: async ({ where } = {}) => {
        if (where?.createdAt) seenDateFilters.push({ op: 'course.findMany', where });
        return [{ category: 'Tech' }];
      },
    },
    enrollment: {
      count: async ({ where } = {}) => {
        if (where?.createdAt) seenDateFilters.push({ op: 'enrollment.count', where });
        if (where?.status === 'completed') {
          return periodEnrollments.filter((e) => e.status === 'completed').length;
        }
        return periodEnrollments.length;
      },
      findMany: async ({ where } = {}) => {
        if (where?.createdAt?.gte && where?.createdAt?.lte) {
          seenDateFilters.push({ op: 'enrollment.findMany', where });
          return periodEnrollments;
        }
        return [];
      },
    },
    review: {
      findMany: async ({ where } = {}) => {
        if (where?.createdAt) seenDateFilters.push({ op: 'review.findMany', where });
        return [];
      },
    },
  };

  const { controller, cleanup } = loadControllerWithMockPrisma(prisma);
  try {
    const res = createMockRes();
    let nextError;
    await controller.getAnalytics({ query: { startDate, endDate } }, res, (err) => {
      nextError = err;
    });

    assert.equal(nextError, undefined);
    assert.equal(res.statusCode, 200);

    // Date range applied to queries
    assert.ok(
      seenDateFilters.some(
        (entry) =>
          entry.op === 'enrollment.findMany' &&
          entry.where.createdAt.gte.toISOString() === startDate &&
          entry.where.createdAt.lte.toISOString() === endDate,
      ),
    );
    assert.ok(
      seenDateFilters.some(
        (entry) =>
          entry.op === 'user.findMany' &&
          entry.where.createdAt.gte.toISOString() === startDate &&
          entry.where.createdAt.lte.toISOString() === endDate,
      ),
    );

    // Funnel uses the single signup cohort (2 users) and distinct user counts:
    // period-u1 enrolled (2 enrollments -> 1 distinct user) and completed (1 distinct user);
    // older-u99 is excluded because they are outside the signup cohort.
    const { funnelStages } = res.body.data;
    assert.deepEqual(
      funnelStages.map(({ stage, count, pct }) => ({ stage, count, pct })),
      [
        { stage: 'Signups', count: 2, pct: 100 },
        { stage: 'Enrolled', count: 1, pct: 50 },
        { stage: 'Completed', count: 1, pct: 50 },
      ],
    );
  } finally {
    cleanup();
  }
});
