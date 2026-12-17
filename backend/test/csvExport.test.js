const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const csvExporter = require('../src/utils/csvExporter');

const analyticsServicePath = path.resolve(__dirname, '../src/analytics/analytics.service.js');
const analyticsControllerPath = path.resolve(__dirname, '../src/analytics/analytics.controller.js');

const createMockRes = () => {
  const headers = {};
  return {
    statusCode: null,
    body: null,
    headers,
    setHeader(key, value) {
      headers[key] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    send(payload) {
      this.body = payload;
      return this;
    },
  };
};

const loadControllerWithMockService = (mockService) => {
  const originalServiceModule = require.cache[analyticsServicePath];
  require.cache[analyticsServicePath] = {
    id: analyticsServicePath,
    filename: analyticsServicePath,
    loaded: true,
    exports: mockService,
  };
  delete require.cache[analyticsControllerPath];

  const controller = require('../src/analytics/analytics.controller.js');

  const cleanup = () => {
    if (originalServiceModule) {
      require.cache[analyticsServicePath] = originalServiceModule;
    } else {
      delete require.cache[analyticsServicePath];
    }
    delete require.cache[analyticsControllerPath];
  };

  return { controller, cleanup };
};

test('csvExporter.generateDashboardReport formats all summary metrics', () => {
  const csv = csvExporter.generateDashboardReport({
    totalUsers: 25,
    activeUsers: 20,
    totalCourses: 8,
    publishedCourses: 6,
    draftCourses: 2,
    totalLessons: 40,
    totalEnrollments: 50,
    completedCourses: 15,
    completionPercentage: 30,
  });

  const lines = csv.trim().split('\n');
  assert.equal(lines[0], 'Metric,Value');
  assert.ok(lines.includes('Total Users,25'));
  assert.ok(lines.includes('Active Users,20'));
  assert.ok(lines.includes('Published Courses,6'));
  assert.ok(lines.includes('Draft Courses,2'));
  assert.ok(lines.includes('Completion Percentage,30%'));
});

test('csvExporter.generateCourseReport escapes commas, quotes, newlines, and null values', () => {
  const csv = csvExporter.generateCourseReport([
    {
      id: 'c-1',
      name: 'Node.js, "Express" &\nAPIs',
      status: 'approved',
      totalStudents: 12,
      completedStudents: 4,
      completionPercentage: 33.33,
      averageLearningTime: 42.5,
      averageProgress: 65,
    },
    {
      id: 'c-2',
      name: null,
      status: undefined,
      totalStudents: 0,
      completedStudents: 0,
      completionPercentage: 0,
      averageLearningTime: 0,
      averageProgress: 0,
    },
  ]);

  const lines = csv.split('\n');
  assert.equal(
    lines[0],
    'Course ID,Course Name,Status,Total Students,Completed Students,Completion Percentage,Average Learning Time (mins),Average Progress',
  );
  assert.ok(csv.includes('"Node.js, ""Express"" &\nAPIs"'));
  assert.ok(csv.includes('c-2,,,0,0,0%,0,0%'));
});

test('csvExporter.generateUserReport formats user rows and ISO Date values', () => {
  const lastLogin = new Date('2026-10-15T12:30:00.000Z');
  const csv = csvExporter.generateUserReport([
    {
      id: 'u-1',
      name: 'Ada, Lovelace',
      email: 'ada@example.com',
      status: 'approved',
      coursesEnrolled: 3,
      coursesCompleted: 2,
      completionRate: 66.67,
      learningHours: 5.25,
      lessonsCompleted: 14,
      lastLogin,
    },
  ]);

  const lines = csv.trim().split('\n');
  assert.equal(
    lines[0],
    'User ID,User Name,Email,Status,Courses Enrolled,Courses Completed,Completion Rate,Learning Hours,Lessons Completed,Last Login',
  );
  assert.equal(
    lines[1],
    'u-1,"Ada, Lovelace",ada@example.com,approved,3,2,66.67%,5.25,14,2026-10-15T12:30:00.000Z',
  );
});

test('csvExporter.generateEnrollmentReport and generateProgressReport format rows properly', () => {
  const enrolledAt = new Date('2026-09-01T08:00:00.000Z');
  const enrollmentCsv = csvExporter.generateEnrollmentReport([
    {
      id: 'enr-1',
      userName: 'Grace Hopper',
      courseName: 'Compilers 101',
      progress: 80,
      status: 'active',
      learningTime: 35.5,
      enrolledAt,
    },
  ]);
  assert.ok(
    enrollmentCsv.includes(
      'enr-1,Grace Hopper,Compilers 101,80%,active,35.5,2026-09-01T08:00:00.000Z',
    ),
  );

  const progressCsv = csvExporter.generateProgressReport([
    {
      userName: 'Grace Hopper',
      courseName: 'Compilers 101',
      lessonId: 'l-1',
      lessonTitle: 'Lexers, Parsers',
      completed: 'Yes',
      enrolledAt,
    },
  ]);
  assert.ok(
    progressCsv.includes(
      'Grace Hopper,Compilers 101,l-1,"Lexers, Parsers",Yes,2026-09-01T08:00:00.000Z',
    ),
  );
});

test('analyticsController.exportReport validates report type query parameter', async () => {
  const { controller, cleanup } = loadControllerWithMockService({});
  try {
    for (const invalidType of [undefined, '', '   ', ['dashboard'], 'invalid_type']) {
      const req = { query: invalidType === undefined ? {} : { type: invalidType } };
      const res = createMockRes();
      let capturedError = null;

      await controller.exportReport(req, res, (err) => {
        capturedError = err;
      });

      assert.ok(capturedError, `Expected validation error for type=${JSON.stringify(invalidType)}`);
      assert.equal(capturedError.statusCode, 400);
      assert.equal(capturedError.errorCode, 'VALIDATION_ERROR');
      assert.equal(res.statusCode, null);
    }
  } finally {
    cleanup();
  }
});

test('analyticsController.exportReport exports CSV for each supported report type', async () => {
  const enrolledAt = new Date('2026-10-01T00:00:00.000Z');
  const mockService = {
    getDashboardSummary: async () => ({
      totalUsers: 10,
      activeUsers: 8,
      totalCourses: 4,
      publishedCourses: 3,
      draftCourses: 1,
      totalLessons: 20,
      totalEnrollments: 15,
      completedCourses: 5,
      completionPercentage: 33.33,
    }),
    getAllCoursesReportData: async () => [
      {
        id: 'c1',
        name: 'Course One',
        status: 'approved',
        totalStudents: 5,
        completedStudents: 2,
        completionPercentage: 40,
        averageLearningTime: 25,
        averageProgress: 60,
      },
    ],
    getAllUsersReportData: async () => [
      {
        id: 'u1',
        name: 'Student One',
        email: 's1@example.com',
        status: 'approved',
        coursesEnrolled: 2,
        coursesCompleted: 1,
        completionRate: 50,
        learningHours: 1.5,
        lessonsCompleted: 4,
        lastLogin: '2026-10-02T10:00:00.000Z',
      },
    ],
    getAllEnrollmentsReportData: async () => [
      {
        id: 'e1',
        userName: 'Student One',
        courseName: 'Course One',
        progress: 100,
        status: 'completed',
        learningTime: 90,
        enrolledAt,
      },
    ],
    getAllProgressReportData: async () => [
      {
        userName: 'Student One',
        courseName: 'Course One',
        lessonId: 'l1',
        lessonTitle: 'Intro',
        completed: 'Yes',
        enrolledAt,
      },
    ],
  };

  const { controller, cleanup } = loadControllerWithMockService(mockService);

  try {
    const cases = [
      { queryType: 'dashboard', filename: 'dashboard_report.csv', expectedSnippet: 'Total Users,10' },
      { queryType: ' Course ', filename: 'course_report.csv', expectedSnippet: 'c1,Course One,approved,5,2,40%,25,60%' },
      { queryType: 'USER', filename: 'user_report.csv', expectedSnippet: 'u1,Student One,s1@example.com' },
      { queryType: 'enrollment', filename: 'enrollment_report.csv', expectedSnippet: 'e1,Student One,Course One,100%,completed,90' },
      { queryType: 'progress', filename: 'progress_report.csv', expectedSnippet: 'Student One,Course One,l1,Intro,Yes' },
    ];

    for (const { queryType, filename, expectedSnippet } of cases) {
      const req = { query: { type: queryType } };
      const res = createMockRes();
      let nextError;

      await controller.exportReport(req, res, (err) => {
        nextError = err;
      });

      assert.equal(nextError, undefined);
      assert.equal(res.statusCode, 200);
      assert.equal(res.headers['Content-Type'], 'text/csv');
      assert.equal(res.headers['Content-Disposition'], `attachment; filename=${filename}`);
      assert.equal(res.headers['Cache-Control'], 'no-store');
      assert.ok(res.body.includes(expectedSnippet), `Expected CSV body to include "${expectedSnippet}"`);
    }
  } finally {
    cleanup();
  }
});

test('analyticsController.exportReport forwards service errors to next()', async () => {
  const boom = new Error('DB unavailable');
  const { controller, cleanup } = loadControllerWithMockService({
    getDashboardSummary: async () => {
      throw boom;
    },
  });

  try {
    const res = createMockRes();
    let capturedError = null;
    await controller.exportReport({ query: { type: 'dashboard' } }, res, (err) => {
      capturedError = err;
    });
    assert.equal(capturedError, boom);
  } finally {
    cleanup();
  }
});
