const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const dbModulePath = path.resolve(__dirname, '../src/config/db.js');
const serviceModulePath = path.resolve(__dirname, '../src/analytics/analytics.service.js');

const withMockedService = async (prisma, run) => {
  const originalDbModule = require.cache[dbModulePath];
  require.cache[dbModulePath] = {
    id: dbModulePath,
    filename: dbModulePath,
    loaded: true,
    exports: { prisma },
  };
  delete require.cache[serviceModulePath];

  try {
    const service = require('../src/analytics/analytics.service.js');
    await run(service);
  } finally {
    if (originalDbModule) {
      require.cache[dbModulePath] = originalDbModule;
    } else {
      delete require.cache[dbModulePath];
    }
    delete require.cache[serviceModulePath];
  }
};

test('analytics.service pure calculation helpers handle normal and empty inputs', async () => {
  await withMockedService({}, async (service) => {
    assert.equal(service.calculateCompletionPercentage(3, 4), 75);
    assert.equal(service.calculateCompletionPercentage(1, 0), 0);
    assert.equal(service.calculateCompletionRate(1, 3), 33.33);
    assert.equal(service.calculateAverageProgress([{ progress: 20 }, { progress: 80 }]), 50);
    assert.equal(service.calculateAverageProgress([]), 0);
    assert.equal(service.calculateAverageLearningTime(), 0);
    assert.equal(
      service.calculateActiveUsers([
        { status: 'approved' },
        { status: 'pending' },
        { status: 'approved' },
      ]),
      2,
    );
  });
});

test('getDashboardSummary aggregates counts and maps recent records', async () => {
  const createdAt = new Date('2026-12-01T00:00:00.000Z');
  const prisma = {
    user: {
      count: async (args) => (args?.where?.status === 'approved' ? 4 : 10),
      findMany: async () => [
        { id: 'u1', name: 'Alice', email: 'alice@example.com', createdAt },
      ],
    },
    course: {
      count: async (args) => (args?.where?.status === 'approved' ? 3 : 5),
      findMany: async () => [
        { id: 'c1', title: 'Node Basics', status: 'approved', createdAt },
      ],
    },
    lesson: { count: async () => 12 },
    enrollment: {
      count: async (args) => (args?.where?.status === 'completed' ? 2 : 8),
    },
  };

  await withMockedService(prisma, async (service) => {
    const summary = await service.getDashboardSummary();
    assert.equal(summary.totalUsers, 10);
    assert.equal(summary.activeUsers, 4);
    assert.equal(summary.totalCourses, 5);
    assert.equal(summary.publishedCourses, 3);
    assert.equal(summary.draftCourses, 2);
    assert.equal(summary.totalLessons, 12);
    assert.equal(summary.totalEnrollments, 8);
    assert.equal(summary.completedCourses, 2);
    assert.equal(summary.completionPercentage, 25);
    assert.equal(summary.recentlyAddedCourses[0].name, 'Node Basics');
    assert.equal(summary.recentlyRegisteredUsers[0].registeredAt, createdAt);
  });
});

test('getCourseAnalytics and getUserAnalytics return null when missing and compute metrics when present', async () => {
  const prisma = {
    course: {
      findUnique: async ({ where }) => {
        if (where.id === 'missing') return null;
        return {
          id: 'c1',
          title: 'React Mastery',
          lessons: [
            { id: 'l1', title: 'Hooks' },
            { id: 'l2', title: 'Context' },
          ],
          enrollments: [
            { status: 'completed', progress: 100, createdAt: '2026-11-10T00:00:00.000Z', completedLessons: [{ id: 'l1' }, { id: 'l2' }] },
            { status: 'active', progress: 50, createdAt: '2026-12-05T00:00:00.000Z', completedLessons: [{ id: 'l1' }] },
            { status: 'active', progress: 50, createdAt: '2026-12-20T00:00:00.000Z', completedLessons: [] },
          ],
        };
      },
    },
    user: {
      findUnique: async ({ where }) => {
        if (where.id === 'missing') return null;
        return {
          id: 'u1',
          enrollments: [
            { status: 'completed', completedLessons: [{ id: 'l1' }, { id: 'l2' }] },
            { status: 'active', completedLessons: [{ id: 'l1' }] },
          ],
        };
      },
    },
  };

  await withMockedService(prisma, async (service) => {
    assert.equal(await service.getCourseAnalytics('missing'), null);
    assert.equal(await service.getUserAnalytics('missing'), null);

    const course = await service.getCourseAnalytics('c1');
    assert.equal(course.courseName, 'React Mastery');
    assert.equal(course.totalStudents, 3);
    assert.equal(course.completedStudents, 1);
    assert.equal(course.completionPercentage, 33.33);
    assert.equal(course.averageProgress, 66.67);
    assert.equal(course.mostViewedLesson, 'Hooks');
    assert.equal(course.leastViewedLesson, 'Context');
    assert.deepEqual(course.enrollmentTrend, [
      { period: '2026-11', count: 1 },
      { period: '2026-12', count: 2 },
    ]);

    const user = await service.getUserAnalytics('u1');
    assert.equal(user.coursesEnrolled, 2);
    assert.equal(user.coursesCompleted, 1);
    assert.equal(user.completionRate, 50);
    assert.equal(user.lessonsCompleted, 3);
    assert.equal(user.currentActiveCourses, 1);
  });
});
