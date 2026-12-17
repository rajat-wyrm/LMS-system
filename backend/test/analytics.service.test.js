const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const dbModulePath = path.resolve(__dirname, '../src/config/db.js');
const serviceModulePath = path.resolve(__dirname, '../src/analytics/analytics.service.js');

const loadServiceWithMockPrisma = (prisma) => {
  const originalDbModule = require.cache[dbModulePath];
  require.cache[dbModulePath] = {
    id: dbModulePath,
    filename: dbModulePath,
    loaded: true,
    exports: { prisma },
  };
  delete require.cache[serviceModulePath];

  const service = require('../src/analytics/analytics.service.js');
  const cleanup = () => {
    if (originalDbModule) {
      require.cache[dbModulePath] = originalDbModule;
    } else {
      delete require.cache[dbModulePath];
    }
    delete require.cache[serviceModulePath];
  };

  return { service, cleanup };
};

test('getCourseAnalytics computes averageLearningTime, mostSkippedLesson, and enrollmentTrend', async () => {
  const prisma = {
    course: {
      findUnique: async () => ({
        id: 'course-1',
        title: 'Distributed Systems',
        lessons: [
          { id: 'l1', title: 'Lesson 1', order: 1 },
          { id: 'l2', title: 'Lesson 2', order: 2 },
          { id: 'l3', title: 'Lesson 3', order: 3 },
        ],
        enrollments: [
          {
            id: 'e1',
            status: 'completed',
            progress: 100,
            createdAt: new Date('2026-08-10T00:00:00.000Z'),
            playbackPositions: { l1: 600, l2: 600, l3: 600 }, // 30 mins
            completedLessons: [{ id: 'l1' }, { id: 'l2' }, { id: 'l3' }],
          },
          {
            id: 'e2',
            status: 'active',
            progress: 67,
            createdAt: new Date('2026-09-05T00:00:00.000Z'),
            playbackPositions: { l1: 300, l3: 300 }, // 10 mins (skipped l2)
            completedLessons: [{ id: 'l1' }, { id: 'l3' }],
          },
        ],
      }),
    },
  };

  const { service, cleanup } = loadServiceWithMockPrisma(prisma);
  try {
    const result = await service.getCourseAnalytics('course-1');
    assert.equal(result.courseName, 'Distributed Systems');
    assert.equal(result.totalStudents, 2);
    assert.equal(result.completedStudents, 1);
    assert.equal(result.completionPercentage, 50);
    assert.equal(result.averageLearningTime, 20); // (30 + 10) / 2
    assert.equal(result.mostSkippedLesson, 'Lesson 2');
    assert.deepEqual(result.enrollmentTrend, [
      { month: 'August', enrollments: 1 },
      { month: 'September', enrollments: 1 },
    ]);
  } finally {
    cleanup();
  }
});

test('getUserAnalytics computes learningHours, lastLogin, and averageDailyLearningTime', async () => {
  const recentWatch = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
  const enrolledAt = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);

  const prisma = {
    user: {
      findUnique: async () => ({
        id: 'user-1',
        createdAt: enrolledAt,
        updatedAt: enrolledAt,
        enrollments: [
          {
            id: 'e1',
            status: 'active',
            createdAt: enrolledAt,
            updatedAt: recentWatch,
            lastWatchedAt: recentWatch,
            playbackPositions: { l1: 1800, l2: 1800 }, // 3600s = 1 hour = 60 mins
            completedLessons: [{ id: 'l1' }],
          },
        ],
      }),
    },
  };

  const { service, cleanup } = loadServiceWithMockPrisma(prisma);
  try {
    const result = await service.getUserAnalytics('user-1');
    assert.equal(result.coursesEnrolled, 1);
    assert.equal(result.lessonsCompleted, 1);
    assert.equal(result.learningHours, 1);
    assert.equal(result.lastLogin, recentWatch.toISOString());
    assert.ok(result.averageDailyLearningTime > 0);
  } finally {
    cleanup();
  }
});

test('getAllEnrollmentsReportData computes learningTime in minutes from playbackPositions', async () => {
  const enrolledAt = new Date('2026-10-01T00:00:00.000Z');
  const prisma = {
    enrollment: {
      findMany: async () => [
        {
          id: 'e1',
          progress: 50,
          status: 'active',
          playbackPositions: { l1: 450, l2: 150 }, // 600s = 10 mins
          createdAt: enrolledAt,
          user: { name: 'Learner' },
          course: { title: 'Testing 101' },
        },
      ],
    },
  };

  const { service, cleanup } = loadServiceWithMockPrisma(prisma);
  try {
    const rows = await service.getAllEnrollmentsReportData();
    assert.equal(rows.length, 1);
    assert.equal(rows[0].learningTime, 10);
    assert.equal(rows[0].enrolledAt, enrolledAt);
  } finally {
    cleanup();
  }
});
