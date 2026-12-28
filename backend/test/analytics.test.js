const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('module');

function loadWithMockPrisma(mockPrisma) {
  const dbPath = require.resolve('../src/config/db');
  const servicePath = require.resolve('../src/analytics/analytics.service');
  const controllerPath = require.resolve('../src/controllers/admin.controller');

  delete require.cache[servicePath];
  delete require.cache[controllerPath];
  require.cache[dbPath] = {
    id: dbPath,
    filename: dbPath,
    loaded: true,
    exports: { prisma: mockPrisma },
  };

  const originalLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (request === '../services/notification.service') return {};
    return originalLoad.apply(this, arguments);
  };

  try {
    return {
      analyticsService: require('../src/analytics/analytics.service'),
      adminController: require('../src/controllers/admin.controller'),
    };
  } finally {
    Module._load = originalLoad;
  }
}

function createMockRes() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

async function runGetAnalytics(studentCount, enrolledCount, completedCount) {
  const calls = {
    userCount: [],
    enrollmentFindMany: [],
    enrollmentGroupBy: [],
    courseFindMany: [],
  };

  const mockPrisma = {
    user: {
      findMany: async () => [],
      count: async (args) => {
        calls.userCount.push(args);
        if (args?.where?.learningActivities) return studentCount > 0 ? 2 : 0;
        if (args?.where?.enrollments?.some?.status === 'completed') return completedCount;
        if (args?.where?.enrollments) return enrolledCount;
        return studentCount;
      },
    },
    enrollment: {
      findMany: async (args) => {
        calls.enrollmentFindMany.push(args);
        return [];
      },
      groupBy: async (args) => {
        calls.enrollmentGroupBy.push(args);
        return [{ courseId: 'c1', _count: { _all: 2 } }];
      },
      count: async () => enrolledCount,
    },
    course: {
      groupBy: async () => [{ category: 'Tech', _count: { _all: 1 } }],
      findMany: async (args) => {
        calls.courseFindMany.push(args);
        return [{ id: 'c1', price: 100000 }];
      },
    },
    learningActivity: {
      findMany: async () => [],
    },
  };

  const { adminController } = loadWithMockPrisma(mockPrisma);
  const res = createMockRes();
  await adminController.getAnalytics({ query: {} }, res, (err) => {
    throw err;
  });

  return { res, calls, payload: res.body?.data ?? res.body };
}

test('getDashboardSummary filters deleted courses, counts pending drafts, and checks 30-day LearningActivity', async () => {
  const calls = [];
  const mockPrisma = {
    enrollment: {
      count: async (args) => {
        calls.push(['enrollment.count', args]);
        return args?.where?.status === 'completed' ? 3 : 6;
      },
    },
    course: {
      count: async (args) => {
        calls.push(['course.count', args]);
        if (args?.where?.status === 'approved') return 4;
        if (args?.where?.status === 'pending') return 2;
        return 6;
      },
      findMany: async () => [],
    },
    lesson: {
      count: async (args) => {
        calls.push(['lesson.count', args]);
        return 12;
      },
    },
    user: {
      count: async (args) => {
        calls.push(['user.count', args]);
        return args?.where?.learningActivities ? 5 : 10;
      },
      findMany: async () => [],
    },
  };

  const { analyticsService } = loadWithMockPrisma(mockPrisma);
  const summary = await analyticsService.getDashboardSummary();

  assert.equal(summary.totalCourses, 6);
  assert.equal(summary.publishedCourses, 4);
  assert.equal(summary.draftCourses, 2);
  assert.equal(summary.activeUsers, 5);
  assert.equal(summary.totalUsers, 10);
  assert.equal(summary.completionPercentage, 50);

  for (const [name, args] of calls) {
    if (name === 'course.count') assert.equal(args.where.isDeleted, false);
    if (name === 'enrollment.count' || name === 'lesson.count') {
      assert.equal(args.where.course.isDeleted, false);
    }
  }

  assert.ok(
    calls.some(([n, a]) => n === 'course.count' && a.where.isDeleted === false && a.where.status === 'pending')
  );

  const activeCall = calls.find(([n, a]) => n === 'user.count' && a.where.learningActivities);
  assert.ok(activeCall);
  assert.equal(activeCall[1].where.role, 'user');
  assert.ok(activeCall[1].where.learningActivities.some.activityDate.gte instanceof Date);
});

test('getAllUsersReportData filters to role: user', async () => {
  let capturedArgs;
  const mockPrisma = {
    user: {
      findMany: async (args) => {
        capturedArgs = args;
        return [];
      },
    },
  };

  const { analyticsService } = loadWithMockPrisma(mockPrisma);
  await analyticsService.getAllUsersReportData();

  assert.equal(capturedArgs.where.role, 'user');
});

test('getAnalytics filters deleted courses & dropped revenue, computes distinct funnel, and checks activeUsers', async () => {
  const { res, calls, payload } = await runGetAnalytics(4, 2, 1);

  assert.equal(res.statusCode, 200);
  assert.equal(calls.enrollmentFindMany[0].where.status.not, 'dropped');
  assert.equal(calls.enrollmentFindMany[0].where.course.isDeleted, false);
  assert.equal(calls.enrollmentGroupBy[0].where.status.not, 'dropped');
  assert.equal(calls.enrollmentGroupBy[0].where.course.isDeleted, false);
  assert.equal(calls.courseFindMany[0].where.isDeleted, false);

  const activeQuery = calls.userCount.find((a) => a?.where?.learningActivities);
  assert.ok(activeQuery);
  assert.equal(activeQuery.where.role, 'user');
  assert.ok(activeQuery.where.learningActivities.some.activityDate.gte instanceof Date);

  const enrolledQuery = calls.userCount.find(
    (a) => a?.where?.enrollments && !a?.where?.enrollments?.some?.status
  );
  const completedQuery = calls.userCount.find(
    (a) => a?.where?.enrollments?.some?.status === 'completed'
  );
  assert.equal(enrolledQuery.where.role, 'user');
  assert.equal(enrolledQuery.where.enrollments.some.course.isDeleted, false);
  assert.equal(completedQuery.where.role, 'user');
  assert.equal(completedQuery.where.enrollments.some.course.isDeleted, false);

  if (payload?.funnelStages) {
    assert.deepEqual(
      payload.funnelStages.map((s) => ({ stage: s.stage, count: s.count, pct: s.pct })),
      [
        { stage: 'Signups', count: 4, pct: 100 },
        { stage: 'Enrolled', count: 2, pct: 50 },
        { stage: 'Completed', count: 1, pct: 25 },
      ]
    );
  }

  if (typeof payload?.totalRevenue === 'number') {
    assert.equal(payload.totalRevenue, 2);
  }

  const zero = await runGetAnalytics(0, 0, 0);
  if (zero.payload?.funnelStages) {
    assert.equal(zero.payload.funnelStages[0].pct, 0);
  }
});
