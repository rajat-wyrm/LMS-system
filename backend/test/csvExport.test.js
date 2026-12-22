const test = require('node:test');
const assert = require('node:assert/strict');

const {
  generateDashboardReport,
  generateCourseReport,
  generateUserReport,
  generateEnrollmentReport,
  generateProgressReport,
} = require('../src/utils/csvExporter');

test('generateDashboardReport formats metrics and completion percentage', () => {
  const csv = generateDashboardReport({
    totalUsers: 10,
    activeUsers: 7,
    totalCourses: 5,
    publishedCourses: 3,
    draftCourses: 2,
    totalLessons: 20,
    totalEnrollments: 12,
    completedCourses: 6,
    completionPercentage: 50,
  });

  const lines = csv.trim().split('\n');
  assert.equal(lines[0], 'Metric,Value');
  assert.ok(lines.includes('Total Users,10'));
  assert.ok(lines.includes('Draft Courses,2'));
  assert.ok(lines.includes('Completion Percentage,50%'));
});

test('generateCourseReport escapes commas, quotes, and newlines', () => {
  const csv = generateCourseReport([
    {
      id: 'c-1',
      name: 'Node, "Express" & More',
      status: 'approved',
      totalStudents: 4,
      completedStudents: 2,
      completionPercentage: 50,
      averageLearningTime: 0,
      averageProgress: 75,
    },
  ]);

  const lines = csv.trim().split('\n');
  assert.equal(lines[1], 'c-1,"Node, ""Express"" & More",approved,4,2,50%,0,75%');
});

test('generateUserReport, generateEnrollmentReport, and generateProgressReport handle null values', () => {
  const userCsv = generateUserReport([
    {
      id: 'u-1',
      name: 'Alice',
      email: 'alice@example.com',
      status: 'approved',
      coursesEnrolled: 2,
      coursesCompleted: 1,
      completionRate: 50,
      learningHours: 0,
      lessonsCompleted: 3,
      lastLogin: null,
    },
  ]);
  assert.ok(userCsv.includes('u-1,Alice,alice@example.com,approved,2,1,50%,0,3,\n'));

  const enrollmentCsv = generateEnrollmentReport([
    {
      id: 'e-1',
      userName: 'Alice',
      courseName: 'SQL 101',
      progress: 80,
      status: 'active',
      learningTime: 0,
      enrolledAt: '2026-12-01T00:00:00.000Z',
    },
  ]);
  assert.ok(enrollmentCsv.includes('e-1,Alice,SQL 101,80%,active,0,2026-12-01T00:00:00.000Z\n'));

  const progressCsv = generateProgressReport([
    {
      userName: 'Alice',
      courseName: 'SQL 101',
      lessonId: 'l-1',
      lessonTitle: 'Joins, Part 1',
      completed: 'Yes',
      enrolledAt: '2026-12-01T00:00:00.000Z',
    },
  ]);
  assert.ok(progressCsv.includes('Alice,SQL 101,l-1,"Joins, Part 1",Yes,2026-12-01T00:00:00.000Z\n'));
});
