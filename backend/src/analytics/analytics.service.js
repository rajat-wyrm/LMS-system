const { prisma } = require('../config/db');

const pct = (value, total) => (total ? Number(((value / total) * 100).toFixed(2)) : 0);

const sumPlaybackSeconds = (playbackPositions) => {
  if (!playbackPositions || typeof playbackPositions !== 'object' || Array.isArray(playbackPositions)) {
    return 0;
  }
  return Object.values(playbackPositions).reduce((sum, val) => {
    const n = Number(val);
    return Number.isFinite(n) && n > 0 ? sum + n : sum;
  }, 0);
};

const calculateAverageProgress = (items) =>
  items?.length ? items.reduce((sum, item) => sum + item.progress, 0) / items.length : 0;

const calculateAverageLearningTime = (enrollments) => {
  if (!enrollments || enrollments.length === 0) return 0;
  const totalMinutes = enrollments.reduce(
    (sum, row) => sum + sumPlaybackSeconds(row.playbackPositions) / 60,
    0,
  );
  return Number((totalMinutes / enrollments.length).toFixed(2));
};

const calculateActiveUsers = (users) =>
  (users || []).filter((user) => user.status === 'approved').length;

const computeMostSkippedLesson = (lessons, enrollments) => {
  if (!lessons?.length || !enrollments?.length) return null;

  const sortedLessons = [...lessons].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const lessonOrderMap = new Map(sortedLessons.map((lesson) => [lesson.id, lesson.order ?? 0]));

  let bestTitle = null;
  let maxSkipped = 0;

  for (const lesson of sortedLessons) {
    const lessonOrder = lesson.order ?? 0;
    let skippedCount = 0;

    for (const enrollment of enrollments) {
      const completedIds = new Set((enrollment.completedLessons || []).map((l) => l.id));
      if (completedIds.has(lesson.id)) continue;

      const completedLaterLesson = [...completedIds].some(
        (id) => (lessonOrderMap.get(id) ?? -1) > lessonOrder,
      );
      if (completedLaterLesson) {
        skippedCount += 1;
      }
    }

    if (skippedCount > maxSkipped) {
      maxSkipped = skippedCount;
      bestTitle = lesson.title;
    }
  }

  if (bestTitle) return bestTitle;

  const viewCounts = sortedLessons.map((lesson) => ({
    title: lesson.title,
    views: enrollments.filter((e) => (e.completedLessons || []).some((l) => l.id === lesson.id)).length,
  }));
  const maxViews = Math.max(...viewCounts.map((v) => v.views));
  const minViews = Math.min(...viewCounts.map((v) => v.views));
  if (maxViews > minViews) {
    return viewCounts.find((v) => v.views === minViews)?.title || null;
  }

  return null;
};

const buildEnrollmentTrend = (enrollments) => {
  if (!enrollments?.length) return [];

  const monthBuckets = new Map();
  const sorted = [...enrollments]
    .filter((e) => e.createdAt)
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));

  for (const enrollment of sorted) {
    const d = new Date(enrollment.createdAt);
    if (Number.isNaN(d.getTime())) continue;
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    if (!monthBuckets.has(key)) {
      monthBuckets.set(key, {
        month: d.toLocaleString('en-US', { month: 'long', timeZone: 'UTC' }),
        enrollments: 0,
      });
    }
    monthBuckets.get(key).enrollments += 1;
  }

  return Array.from(monthBuckets.values());
};

const computeCourseAnalytics = (course) => {
  const enrollments = course.enrollments || [];
  const courseLessons = course.lessons || [];
  const totalStudents = enrollments.length;
  const completedStudents = enrollments.filter((row) => row.status === 'completed').length;

  const completions = new Map(courseLessons.map((lesson) => [lesson.id, 0]));
  enrollments.forEach((row) =>
    (row.completedLessons || []).forEach((lesson) =>
      completions.set(lesson.id, (completions.get(lesson.id) || 0) + 1),
    ),
  );

  const lessons = courseLessons
    .map((lesson) => ({ title: lesson.title, views: completions.get(lesson.id) || 0 }))
    .sort((a, b) => b.views - a.views);

  return {
    courseName: course.title,
    totalStudents,
    completedStudents,
    completionPercentage: pct(completedStudents, totalStudents),
    averageLearningTime: calculateAverageLearningTime(enrollments),
    averageProgress: totalStudents
      ? Number((enrollments.reduce((sum, row) => sum + row.progress, 0) / totalStudents).toFixed(2))
      : 0,
    mostViewedLesson: lessons[0]?.title || null,
    leastViewedLesson: lessons.at(-1)?.title || null,
    mostSkippedLesson: computeMostSkippedLesson(courseLessons, enrollments),
    enrollmentTrend: buildEnrollmentTrend(enrollments),
  };
};

const computeUserAnalytics = (user) => {
  const enrollments = user.enrollments || [];
  const coursesCompleted = enrollments.filter((row) => row.status === 'completed').length;

  const totalPlaybackSeconds = enrollments.reduce(
    (sum, row) => sum + sumPlaybackSeconds(row.playbackPositions),
    0,
  );
  const learningHours = Number((totalPlaybackSeconds / 3600).toFixed(2));

  const activityTimestamps = [user.updatedAt, user.createdAt]
    .concat(
      enrollments.flatMap((row) => [row.lastWatchedAt, row.updatedAt, row.createdAt]),
    )
    .filter(Boolean)
    .map((d) => new Date(d).getTime())
    .filter((ts) => !Number.isNaN(ts));

  const lastLogin =
    activityTimestamps.length > 0
      ? new Date(Math.max(...activityTimestamps)).toISOString()
      : null;

  const enrollmentStartTimestamps = enrollments
    .map((row) => (row.createdAt ? new Date(row.createdAt).getTime() : NaN))
    .filter((ts) => !Number.isNaN(ts));

  let averageDailyLearningTime = 0;
  if (totalPlaybackSeconds > 0 && enrollmentStartTimestamps.length > 0) {
    const earliestMs = Math.min(...enrollmentStartTimestamps);
    const activeDays = Math.max(1, Math.ceil((Date.now() - earliestMs) / (24 * 60 * 60 * 1000)));
    averageDailyLearningTime = Number((totalPlaybackSeconds / 60 / activeDays).toFixed(2));
  }

  return {
    coursesEnrolled: enrollments.length,
    coursesCompleted,
    completionRate: pct(coursesCompleted, enrollments.length),
    learningHours,
    lessonsCompleted: enrollments.reduce(
      (sum, row) => sum + (row.completedLessons?.length || 0),
      0,
    ),
    currentActiveCourses: enrollments.filter((row) => row.status === 'active').length,
    lastLogin,
    averageDailyLearningTime,
  };
};

const getDashboardSummary = async () => {
  const [
    totalUsers,
    activeUsers,
    totalCourses,
    publishedCourses,
    totalLessons,
    totalEnrollments,
    completedCourses,
    courses,
    users,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { status: 'approved' } }),
    prisma.course.count(),
    prisma.course.count({ where: { status: 'approved' } }),
    prisma.lesson.count(),
    prisma.enrollment.count(),
    prisma.enrollment.count({ where: { status: 'completed' } }),
    prisma.course.findMany({
      take: 3,
      orderBy: { createdAt: 'desc' },
      select: { id: true, title: true, status: true, createdAt: true },
    }),
    prisma.user.findMany({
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
    draftCourses: totalCourses - publishedCourses,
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
  const course = await prisma.course.findUnique({
    where: { id: courseId },
    include: { lessons: true, enrollments: { include: { completedLessons: true } } },
  });
  if (!course) return null;
  return computeCourseAnalytics(course);
};

const getUserAnalytics = async (userId) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { enrollments: { include: { completedLessons: true } } },
  });
  if (!user) return null;
  return computeUserAnalytics(user);
};

const getAllCoursesReportData = async () => {
  const courses = await prisma.course.findMany({
    include: { lessons: true, enrollments: { include: { completedLessons: true } } },
  });
  return courses.map((course) => ({
    id: course.id,
    name: course.title,
    status: course.status,
    ...computeCourseAnalytics(course),
  }));
};

const getAllUsersReportData = async () => {
  const users = await prisma.user.findMany({
    include: { enrollments: { include: { completedLessons: true } } },
  });
  return users.map((user) => ({
    id: user.id,
    name: user.name,
    email: user.email,
    status: user.status,
    ...computeUserAnalytics(user),
  }));
};

const getAllEnrollmentsReportData = async () => {
  const enrollments = await prisma.enrollment.findMany({
    include: { user: { select: { name: true } }, course: { select: { title: true } } },
  });
  return enrollments.map((row) => ({
    id: row.id,
    userName: row.user.name,
    courseName: row.course.title,
    progress: row.progress,
    status: row.status,
    learningTime: Number((sumPlaybackSeconds(row.playbackPositions) / 60).toFixed(2)),
    enrolledAt: row.createdAt,
  }));
};

const getAllProgressReportData = async () => {
  const enrollments = await prisma.enrollment.findMany({
    include: {
      user: { select: { name: true } },
      course: { include: { lessons: true } },
      completedLessons: true,
    },
  });
  return enrollments.flatMap((row) =>
    row.course.lessons.map((lesson) => ({
      userName: row.user.name,
      courseName: row.course.title,
      lessonId: lesson.id,
      lessonTitle: lesson.title,
      completed: row.completedLessons.some((done) => done.id === lesson.id) ? 'Yes' : 'No',
      enrolledAt: row.createdAt,
    })),
  );
};

module.exports = {
  calculateCompletionPercentage: pct,
  calculateCompletionRate: pct,
  calculateAverageProgress,
  calculateAverageLearningTime,
  calculateActiveUsers,
  getDashboardSummary,
  getCourseAnalytics,
  getUserAnalytics,
  getAllCoursesReportData,
  getAllUsersReportData,
  getAllEnrollmentsReportData,
  getAllProgressReportData,
};
