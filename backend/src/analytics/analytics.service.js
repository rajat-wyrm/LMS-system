const { prisma } = require('../config/db');

const ACTIVE_USER_WINDOW_DAYS = 30;

const getActiveUserCutoff = (days = ACTIVE_USER_WINDOW_DAYS) => {
  const cutoff = new Date();
  cutoff.setUTCHours(0, 0, 0, 0);
  cutoff.setUTCDate(cutoff.getUTCDate() - (days - 1));
  return cutoff;
};

const pct = (value, total) => (total ? Number(((value / total) * 100).toFixed(2)) : 0);

const calculateActiveUsers = (users, windowDays = ACTIVE_USER_WINDOW_DAYS) => {
  const cutoff = getActiveUserCutoff(windowDays);
  return (users || []).filter((user) => {
    if (!user || (user.role && user.role !== 'user')) return false;
    if (!Array.isArray(user.learningActivities)) return false;
    return user.learningActivities.some((entry) => {
      const date = new Date(entry?.activityDate ?? entry);
      return !Number.isNaN(date.getTime()) && date >= cutoff;
    });
  }).length;
};

const COURSE_ANALYTICS_SELECT = {
  id: true,
  title: true,
  status: true,
  lessons: {
    select: { id: true, title: true },
  },
  enrollments: {
    select: {
      status: true,
      progress: true,
      completedLessons: {
        select: { id: true },
      },
    },
  },
};

const USER_ANALYTICS_SELECT = {
  id: true,
  name: true,
  email: true,
  status: true,
  enrollments: {
    where: { course: { isDeleted: false } },
    select: {
      status: true,
      completedLessons: {
        select: { id: true },
      },
    },
  },
};

const buildCourseAnalytics = (course) => {
  const totalStudents = course.enrollments.length;
  const completedStudents = course.enrollments.filter((row) => row.status === 'completed').length;
  const completions = new Map(course.lessons.map((lesson) => [lesson.id, 0]));

  for (const row of course.enrollments) {
    for (const lesson of row.completedLessons) {
      if (completions.has(lesson.id)) {
        completions.set(lesson.id, completions.get(lesson.id) + 1);
      }
    }
  }

  const lessons = course.lessons
    .map((lesson) => ({ title: lesson.title, views: completions.get(lesson.id) || 0 }))
    .sort((a, b) => b.views - a.views);

  return {
    courseName: course.title,
    totalStudents,
    completedStudents,
    completionPercentage: pct(completedStudents, totalStudents),
    averageLearningTime: 0,
    averageProgress: totalStudents
      ? Number((course.enrollments.reduce((sum, row) => sum + row.progress, 0) / totalStudents).toFixed(2))
      : 0,
    mostViewedLesson: lessons[0]?.title || null,
    leastViewedLesson: lessons.at(-1)?.title || null,
    mostSkippedLesson: null,
    enrollmentTrend: [],
  };
};

const buildUserAnalytics = (user) => {
  const coursesCompleted = user.enrollments.filter((row) => row.status === 'completed').length;
  return {
    coursesEnrolled: user.enrollments.length,
    coursesCompleted,
    completionRate: pct(coursesCompleted, user.enrollments.length),
    learningHours: 0,
    lessonsCompleted: user.enrollments.reduce((sum, row) => sum + row.completedLessons.length, 0),
    currentActiveCourses: user.enrollments.filter((row) => row.status === 'active').length,
    lastLogin: null,
    averageDailyLearningTime: 0,
  };
};

const getDashboardSummary = async () => {
  const activeCutoff = getActiveUserCutoff(ACTIVE_USER_WINDOW_DAYS);

  const [
    totalUsers,
    activeUsers,
    totalCourses,
    publishedCourses,
    draftCourses,
    totalLessons,
    totalEnrollments,
    completedCourses,
    courses,
    users,
  ] = await Promise.all([
    prisma.user.count({ where: { role: 'user' } }),
    prisma.user.count({
      where: {
        role: 'user',
        learningActivities: {
          some: { activityDate: { gte: activeCutoff } },
        },
      },
    }),
    prisma.course.count({ where: { isDeleted: false } }),
    prisma.course.count({ where: { isDeleted: false, status: 'approved' } }),
    prisma.course.count({ where: { isDeleted: false, status: 'pending' } }),
    prisma.lesson.count({ where: { course: { isDeleted: false } } }),
    prisma.enrollment.count({ where: { course: { isDeleted: false } } }),
    prisma.enrollment.count({ where: { course: { isDeleted: false }, status: 'completed' } }),
    prisma.course.findMany({
      where: { isDeleted: false },
      take: 3,
      orderBy: { createdAt: 'desc' },
      select: { id: true, title: true, status: true, createdAt: true },
    }),
    prisma.user.findMany({
      where: { role: 'user' },
      take: 3,
      orderBy: { createdAt: 'desc' },
      select: { id: true, name: true, email: true, createdAt: true },
    }),
  ]);

  return {
    totalUsers,
    activeUsers,
    totalCourses,
    publishedCourses,
    draftCourses,
    totalLessons,
    totalEnrollments,
    completedCourses,
    completionPercentage: pct(completedCourses, totalEnrollments),
    recentlyAddedCourses: courses.map(({ title, ...row }) => ({ ...row, name: title })),
    recentlyRegisteredUsers: users.map(({ createdAt, ...row }) => ({
      ...row,
      registeredAt: createdAt,
    })),
  };
};

const getCourseAnalytics = async (courseId) => {
  const course = await prisma.course.findFirst({
    where: { id: courseId, isDeleted: false },
    select: COURSE_ANALYTICS_SELECT,
  });
  if (!course) return null;
  return buildCourseAnalytics(course);
};

const getUserAnalytics = async (userId) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: USER_ANALYTICS_SELECT,
  });
  if (!user) return null;
  return buildUserAnalytics(user);
};

const getAllCoursesReportData = async () => {
  const courses = await prisma.course.findMany({
    where: { isDeleted: false },
    select: COURSE_ANALYTICS_SELECT,
  });

  return courses.map((course) => ({
    id: course.id,
    name: course.title,
    status: course.status,
    ...buildCourseAnalytics(course),
  }));
};

const getAllUsersReportData = async () => {
  const users = await prisma.user.findMany({
    where: { role: 'user' },
    select: USER_ANALYTICS_SELECT,
  });

  return users.map((user) => ({
    id: user.id,
    name: user.name,
    email: user.email,
    status: user.status,
    ...buildUserAnalytics(user),
  }));
};

const getAllEnrollmentsReportData = async () => {
  const enrollments = await prisma.enrollment.findMany({
    where: { course: { isDeleted: false } },
    select: {
      id: true,
      progress: true,
      status: true,
      createdAt: true,
      user: { select: { name: true } },
      course: { select: { title: true } },
    },
  });

  return enrollments.map((row) => ({
    id: row.id,
    userName: row.user.name,
    courseName: row.course.title,
    progress: row.progress,
    status: row.status,
    learningTime: 0,
    enrolledAt: row.createdAt,
  }));
};

const getAllProgressReportData = async () => {
  const enrollments = await prisma.enrollment.findMany({
    where: { course: { isDeleted: false } },
    select: {
      createdAt: true,
      user: { select: { name: true } },
      course: {
        select: {
          title: true,
          lessons: { select: { id: true, title: true } },
        },
      },
      completedLessons: { select: { id: true } },
    },
  });

  return enrollments.flatMap((row) => {
    const completedIds = new Set(row.completedLessons.map((done) => done.id));
    return row.course.lessons.map((lesson) => ({
      userName: row.user.name,
      courseName: row.course.title,
      lessonId: lesson.id,
      lessonTitle: lesson.title,
      completed: completedIds.has(lesson.id) ? 'Yes' : 'No',
      enrolledAt: row.createdAt,
    }));
  });
};

module.exports = {
  calculateCompletionPercentage: pct,
  calculateCompletionRate: pct,
  calculateAverageProgress: (items) =>
    items?.length ? items.reduce((sum, item) => sum + item.progress, 0) / items.length : 0,
  calculateAverageLearningTime: () => 0,
  calculateActiveUsers,
  getDashboardSummary,
  getCourseAnalytics,
  getUserAnalytics,
  getAllCoursesReportData,
  getAllUsersReportData,
  getAllEnrollmentsReportData,
  getAllProgressReportData,
};
