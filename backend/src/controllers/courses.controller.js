const { prisma } = require("../config/db");
const { clearCache } = require("../middlewares/cache.middleware");
const { logAdminAction } = require("../utils/auditLogger");

// @desc    Get all courses (Enhanced with Unified Search, Multi-Filter & Sorting - Issue #130)
// @route   GET /api/courses
// @access  Public
exports.getCourses = async (req, res, next) => {
  try {
    const {
      page = 1,
      limit = 10,
      sortBy = 'createdAt',
      sortOrder = 'desc',
      search,
      category,
      level,
      status,
      instructorId
    } = req.query;

    const pageNumber = parseInt(page, 10);
    const limitNumber = parseInt(limit, 10);
    const skip = (pageNumber - 1) * limitNumber;

    // Base Filter Condition
    const where = {};

    // Dynamic Status Filter (Default to 'approved' if not specified)
    if (status && status !== 'All') {
      where.status = status;
    } else if (!status) {
      where.status = 'approved';
    }

    // Category and Level Filters
    if (category && category !== 'All') where.category = category;
    if (level && level !== 'All') where.level = level;
    if (instructorId) where.instructorId = instructorId;

    // Full-Text / Multi-Field Search
    if (search) {
      where.OR = [
        { title: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
        { celebrityTeacher: { contains: search, mode: 'insensitive' } },
        { category: { contains: search, mode: 'insensitive' } },
        { instructor: { name: { contains: search, mode: 'insensitive' } } }
      ];
    }

    // Advanced Sorting Logic
    let orderBy = {};
    if (sortBy === 'popular') {
      orderBy = { enrollments: { _count: 'desc' } };
    } else if (sortBy === 'alphabetical') {
      orderBy = { title: 'asc' };
    } else if (sortBy) {
      orderBy[sortBy] = sortOrder === 'asc' ? 'asc' : 'desc';
    } else {
      orderBy = { createdAt: 'desc' };
    }

    const [courses, total] = await Promise.all([
      prisma.course.findMany({
        where,
        include: {
          instructor: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
          lessons: true,
          _count: {
            select: {
              enrollments: true,
            },
          },
        },
        skip,
        take: limitNumber,
        orderBy,
      }),

      prisma.course.count({
        where,
      }),
    ]);

    res.status(200).json({
      success: true,
      count: courses.length,
      data: courses,
      meta: {
        total,
        page: pageNumber,
        limit: limitNumber,
        totalPages: Math.ceil(total / limitNumber),
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get trending courses by enrollment count
// @route   GET /api/courses/trending
// @access  Public
exports.getTrendingCourses = async (req, res, next) => {
  try {
    const courses = await prisma.course.findMany({
      where: {
        status: "approved",
        isDeleted: false,
      },
      include: {
        instructor: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        lessons: true,
        _count: {
          select: {
            enrollments: true,
          },
        },
      },
      orderBy: [
        {
          enrollments: {
            _count: "desc",
          },
        },
        {
          createdAt: "desc",
        },
      ],
      take: 3,
    });

    res.status(200).json({
      success: true,
      count: courses.length,
      data: courses,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single course
// @route   GET /api/courses/:id
// @access  Public
exports.getCourse = async (req, res, next) => {
  try {
    const course = await prisma.course.findFirst({
      where: {
        id: req.params.id,
        isDeleted: false,
      },
      include: {
        instructor: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        lessons: {
          orderBy: {
            order: "asc",
          },
        },
        _count: {
          select: {
            enrollments: true,
          },
        },
      },
    });

    if (!course) {
      return res.status(404).json({
        success: false,
        error: "Course not found",
      });
    }

    if (course.status !== "approved") {
      const isOwner = req.user && course.instructorId === req.user.id;
      const isAdmin = req.user && req.user.role === "admin";

      if (!isOwner && !isAdmin) {
        return res.status(404).json({
          success: false,
          error: "Course not found",
        });
      }
    }

    res.status(200).json({
      success: true,
      data: course,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create new course
// @route   POST /api/courses
// @access  Private (Admin/Instructor)
exports.createCourse = async (req, res, next) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({
        success: false,
        error: "Only admins can create and generate courses",
      });
    }

    const {
      title,
      description,
      category,
      level,
      thumbnail,
      celebrityTeacher,
      price,
      duration,
      rating,
      outcomes,
      xp,
      gradient,
      icon,
      status,
      generateAI,
    } = req.body;

    // Check for duplicate course title (case-insensitive).
    // Deleted/archived courses are ignored.
    const existingCourse = await prisma.course.findFirst({
      where: {
        title: {
          equals: title,
          mode: "insensitive",
        },
        isDeleted: false,
      },
    });

    if (existingCourse) {
      return res.status(409).json({
        success: false,
        error: "A course with this title already exists.",
      });
    }

    const categoryRecord = category
      ? await prisma.category.findUnique({
          where: { name: category },
        })
      : null;

    if (category && !categoryRecord) {
      return res.status(400).json({
        success: false,
        error: "Select a category created through the admin panel.",
      });
    }

    const allowedStatuses = ["pending", "approved", "rejected"];

    if (status && !allowedStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        error:
          "Invalid status. Allowed values are: pending, approved, rejected.",
      });
    }

    const course = await prisma.course.create({
      data: {
        title,
        description,
        category,
        categoryId: categoryRecord?.id || null,
        level,
        thumbnail,
        celebrityTeacher,
        price: price ? parseFloat(price) : 0,
        duration: duration || "Self-paced",
        rating: rating ? parseFloat(rating) : 4.5,
        outcomes: outcomes || [],
        xp: xp || "1000 XP",
        gradient: gradient || "from-blue-600 via-blue-500 to-cyan-400",
        icon: icon || "≡ƒñû",
        status: status || "approved",
        instructorId: req.user.id,
      },
    });

    await prisma.courseActivity.create({
      data: {
        courseId: course.id,
        action: "created",
        details: "Course created and initialized.",
        userId: req.user.id,
        userName: req.user.name,
      },
    });

    await logAdminAction({
      adminId: req.user.id,
      action: "created",
      resource: "course",
      resourceId: course.id,
      details: `Created course: ${course.title}`,
    });

    if (generateAI) {
      const { generateLessonsForCourse } = require("../utils/aiGenerator");

      const lessonsData = await generateLessonsForCourse(
        title,
        category,
        level,
      );

      for (const lesson of lessonsData) {
        await prisma.lesson.create({
          data: {
            title: lesson.title,
            content: lesson.content,
            videoUrl: lesson.videoUrl,
            order: lesson.order,
            courseId: course.id,
          },
        });
      }

      await prisma.course.update({
        where: { id: course.id },
        data: {
          duration: `${lessonsData.length * 20} Mins`,
        },
      });
    }

    await clearCache("cache:/api/courses");

    res.status(201).json({
      success: true,
      data: course,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update course
// @route   PUT /api/courses/:id
// @access  Private (Admin/Instructor)
exports.updateCourse = async (req, res, next) => {
  try {
    const course = await prisma.course.findUnique({
      where: { id: req.params.id },
    });

    if (!course) {
      return res.status(404).json({
        success: false,
        error: "Course not found",
      });
    }

    if (req.user.role !== "admin") {
      return res.status(403).json({
        success: false,
        error: "Not authorized to update this course. Admin only.",
      });
    }

    const dataToUpdate = { ...req.body };

    if (dataToUpdate.category !== undefined) {
      const categoryRecord = await prisma.category.findUnique({
        where: { name: dataToUpdate.category },
      });

      if (!categoryRecord) {
        return res.status(400).json({
          success: false,
          error: "Selected category was not found.",
        });
      }

      dataToUpdate.categoryId = categoryRecord.id;
    }

    if (dataToUpdate.price !== undefined) {
      dataToUpdate.price = parseFloat(dataToUpdate.price) || 0;
    }

    if (dataToUpdate.rating !== undefined) {
      dataToUpdate.rating = parseFloat(dataToUpdate.rating) || 4.5;
    }

    const updated = await prisma.course.update({
      where: { id: req.params.id },
      data: dataToUpdate,
    });

    const changedFields = [];

    if (
      dataToUpdate.title !== undefined &&
      dataToUpdate.title !== course.title
    ) {
      changedFields.push("title");
    }

    if (
      dataToUpdate.description !== undefined &&
      dataToUpdate.description !== course.description
    ) {
      changedFields.push("description");
    }

    if (
      dataToUpdate.category !== undefined &&
      dataToUpdate.category !== course.category
    ) {
      changedFields.push("category");
    }

    if (
      dataToUpdate.level !== undefined &&
      dataToUpdate.level !== course.level
    ) {
      changedFields.push("level");
    }

    if (
      dataToUpdate.price !== undefined &&
      dataToUpdate.price !== course.price
    ) {
      changedFields.push("price");
    }

    if (
      dataToUpdate.celebrityTeacher !== undefined &&
      dataToUpdate.celebrityTeacher !== course.celebrityTeacher
    ) {
      changedFields.push("instructor");
    }

    if (
      dataToUpdate.instructorId !== undefined &&
      dataToUpdate.instructorId !== course.instructorId
    ) {
      changedFields.push("instructorId");
    }

    if (
      dataToUpdate.status !== undefined &&
      dataToUpdate.status !== course.status
    ) {
      changedFields.push("status");
    }

    if (changedFields.length > 0) {
      let action = "edited";
      let details = `Updated course details: ${changedFields.join(", ")}.`;

      if (changedFields.includes("status") && updated.status === "approved") {
        action = "published";
        details = "Course approved and published.";
      } else if (
        changedFields.includes("instructor") ||
        changedFields.includes("instructorId")
      ) {
        action = "instructor_changed";
        details = `Lead instructor changed to ${
          updated.celebrityTeacher || "none"
        }.`;
      }

      await prisma.courseActivity.create({
        data: {
          courseId: course.id,
          action,
          details,
          userId: req.user.id,
          userName: req.user.name,
        },
      });

      await logAdminAction({
        adminId: req.user.id,
        action,
        resource: "course",
        resourceId: course.id,
        details,
      });
    }

    await clearCache("cache:/api/courses");
    await clearCache(`cache:/api/courses/${req.params.id}`);

    res.status(200).json({
      success: true,
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Soft delete course
// @route   DELETE /api/courses/:id
// @access  Private (Admin)
exports.deleteCourse = async (req, res, next) => {
  try {
    const course = await prisma.course.findUnique({
      where: { id: req.params.id },
    });

    if (!course) {
      return res.status(404).json({
        success: false,
        error: "Course not found",
      });
    }

    if (req.user.role !== "admin") {
      return res.status(403).json({
        success: false,
        error: "Admin only",
      });
    }

    const deletedCourse = await prisma.course.update({
      where: { id: req.params.id },
      data: {
        isDeleted: true,
        deletedAt: new Date(),
      },
    });

    await logAdminAction({
      adminId: req.user.id,
      action: "deleted",
      resource: "course",
      resourceId: course.id,
      details: `Deleted course: ${course.title}`,
    });

    await clearCache("cache:/api/courses");
    await clearCache(`cache:/api/courses/${req.params.id}`);

    res.status(200).json({
      success: true,
      message: "Course soft deleted successfully",
      data: deletedCourse,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Restore deleted course
// @route   PATCH /api/courses/:id/restore
// @access  Private (Admin)
exports.restoreCourse = async (req, res, next) => {
  try {
    const course = await prisma.course.findUnique({
      where: { id: req.params.id },
    });

    if (!course) {
      return res.status(404).json({
        success: false,
        error: "Course not found",
      });
    }

    if (req.user.role !== "admin") {
      return res.status(403).json({
        success: false,
        error: "Admin only",
      });
    }

    const restoredCourse = await prisma.course.update({
      where: { id: req.params.id },
      data: {
        isDeleted: false,
        deletedAt: null,
      },
    });

    await clearCache("cache:/api/courses");

    res.status(200).json({
      success: true,
      message: "Course restored successfully",
      data: restoredCourse,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Add lesson to course
// @route   POST /api/courses/:courseId/lessons
// @access  Private (Admin)
exports.addLesson = async (req, res, next) => {
  try {
    const course = await prisma.course.findUnique({
      where: { id: req.params.courseId },
    });

    if (!course) {
      return res.status(404).json({
        success: false,
        error: "Course not found",
      });
    }

    if (req.user.role !== "admin") {
      return res.status(403).json({
        success: false,
        error: "Admin only",
      });
    }

    const { title, content, videoUrl, order } = req.body;

    const lesson = await prisma.lesson.create({
      data: {
        title,
        content,
        videoUrl,
        order: Number(order),
        courseId: req.params.courseId,
      },
    });

    await clearCache("cache:/api/courses");

    res.status(201).json({
      success: true,
      data: lesson,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete lesson from course
// @route   DELETE /api/courses/:courseId/lessons/:lessonId
// @access  Private (Admin)
exports.deleteLesson = async (req, res, next) => {
  try {
    const course = await prisma.course.findUnique({
      where: { id: req.params.courseId },
    });

    if (!course) {
      return res.status(404).json({
        success: false,
        error: "Course not found",
      });
    }

    if (req.user.role !== "admin") {
      return res.status(403).json({
        success: false,
        error: "Admin only",
      });
    }

    const lesson = await prisma.lesson.findUnique({
      where: { id: req.params.lessonId },
    });

    if (!lesson || lesson.courseId !== req.params.courseId) {
      return res.status(404).json({
        success: false,
        error: "Lesson not found",
      });
    }

    await prisma.lesson.delete({
      where: { id: req.params.lessonId },
    });

    await clearCache("cache:/api/courses");

    res.status(200).json({
      success: true,
      message: "Lesson deleted successfully",
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get instructor statistics
// @route   GET /api/courses/instructor/stats
// @access  Private
exports.getInstructorStats = async (req, res, next) => {
  try {
    const instructorId = req.user.id;

    const courses = await prisma.course.findMany({
      where: {
        instructorId,
        isDeleted: false,
      },
      select: {
        id: true,
        price: true,
      },
    });

    const courseIds = courses.map((c) => c.id);

    const enrollments = await prisma.enrollment.findMany({
      where: {
        courseId: {
          in: courseIds,
        },
      },
      include: {
        course: {
          select: {
            price: true,
          },
        },
      },
    });

    const totalStudents = enrollments.length;
    const totalCourses = courses.length;

    const totalRevenue = enrollments.reduce(
      (sum, enr) => sum + (enr.course?.price || 0),
      0,
    );

    res.status(200).json({
      success: true,
      data: {
        totalStudents,
        totalCourses,
        totalRevenue,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all learning paths
// @route   GET /api/courses/learning-paths
// @access  Public
exports.getLearningPaths = async (req, res, next) => {
  try {
    const paths = await prisma.learningPath.findMany({
      include: {
        courses: {
          where: {
            isDeleted: false,
          },
          select: {
            id: true,
            title: true,
            duration: true,
            thumbnail: true,
          },
        },
      },
    });

    res.status(200).json({
      success: true,
      data: paths,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Generate course lessons with AI
// @route   POST /api/courses/:courseId/generate-lessons
// @access  Private (Admin)
exports.generateLessonsAI = async (req, res, next) => {
  try {
    const courseId = req.params.courseId;

    const course = await prisma.course.findUnique({
      where: {
        id: courseId,
      },
      include: {
        lessons: true,
      },
    });

    if (!course) {
      return res.status(404).json({
        success: false,
        error: "Course not found",
      });
    }

    if (req.user.role !== "admin") {
      return res.status(403).json({
        success: false,
        error: "Admin only",
      });
    }

    await prisma.lesson.deleteMany({
      where: {
        courseId,
      },
    });

    const { generateLessonsForCourse } = require("../utils/aiGenerator");

    const lessonsData = await generateLessonsForCourse(
      course.title,
      course.category,
      course.level,
    );

    const createdLessons = [];

    for (const lesson of lessonsData) {
      const created = await prisma.lesson.create({
        data: {
          title: lesson.title,
          content: lesson.content,
          videoUrl: lesson.videoUrl,
          order: lesson.order,
          courseId,
        },
      });

      createdLessons.push(created);
    }

    await prisma.course.update({
      where: {
        id: courseId,
      },
      data: {
        duration: `${lessonsData.length * 20} Mins`,
      },
    });

    await clearCache("cache:/api/courses");

    res.status(200).json({
      success: true,
      data: createdLessons,
    });
  } catch (error) {
    next(error);
  }
};

exports.completeLesson = async (req, res, next) => {
  try {
    // Read from params or body depending on where data comes from
    const courseId = req.params.courseId || req.body.courseId;
    const lessonId = req.params.lessonId || req.body.lessonId;
    const userId = req.user.id;

    // 1. Enrollment check
    const enrollment = await prisma.enrollment.findFirst({
      where: { userId, courseId },
    });
    if (!enrollment) {
      return res
        .status(403)
        .json({ success: false, error: "Not enrolled in this course." });
    }

    // 2. Fetch the lesson
    const lesson = await prisma.lesson.findUnique({
      where: { id: lessonId },
    });
    if (!lesson) {
      return res.status(404).json({ success: false, error: "Lesson not found." });
    }

    // 3. MAIN CHECK: Match lesson's courseId with requested courseId
    if (lesson.courseId !== courseId) {
      return res.status(400).json({
        success: false,
        error: "This lesson does not belong to the enrolled course!",
      });
    }

    // 4. Mark lesson as completed (connect is idempotent) and recalc progress
    const updatedEnrollment = await prisma.enrollment.update({
      where: { userId_courseId: { userId, courseId } },
      data: {
        completedLessons: {
          connect: { id: lessonId },
        },
      },
      include: {
        completedLessons: true,
        course: { include: { lessons: { select: { id: true } } } },
      },
    });

    const totalLessons = updatedEnrollment.course.lessons.length;
    const newProgress =
      totalLessons > 0
        ? Math.min(
            100,
            Math.round(
              (updatedEnrollment.completedLessons.length / totalLessons) * 100
            )
          )
        : 0;

    const result = await prisma.enrollment.update({
      where: { userId_courseId: { userId, courseId } },
      data: {
        progress: newProgress,
        status: newProgress === 100 ? "completed" : "active",
      },
      include: { completedLessons: true },
    });

    return res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};


// @desc    Get course activity timeline
// @route   GET /api/courses/:id/timeline
// @access  Private (Instructor - own courses, Admin - all courses)
exports.getCourseTimeline = async (req, res, next) => {
  try {
    const { id } = req.params;
    const isAdmin = req.user.role.toLowerCase() === "admin";

    // Verify course exists and instructor owns it.
    const course = await prisma.course.findFirst({
      where: {
        id,
        isDeleted: false,
        ...(isAdmin ? {} : { instructorId: req.user.id }),
      },
      select: { id: true },
    });

    if (!course) {
      return res.status(404).json({
        success: false,
        error: "Course not found or you are not authorized to access it.",
      });
    }

    const activities = await prisma.courseActivity.findMany({
      where: { courseId: id },
      orderBy: { createdAt: "desc" },
    });

    return res.status(200).json({
      success: true,
      data: activities,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get course analytics
// @route   GET /api/courses/instructor/course-analytics
// @access  Private (Instructor - own courses, Admin - all courses)
exports.getInstructorCourseAnalytics = async (req, res, next) => {
  try {
    const isAdmin = req.user.role.toLowerCase() === "admin";

    const courses = await prisma.course.findMany({
      where: {
        isDeleted: false,
        ...(isAdmin ? {} : { instructorId: req.user.id }),
      },
      include: {
        enrollments: {
          select: {
            progress: true,
          },
        },
        reviews: {
          select: {
            rating: true,
          },
        },
      },
    });

    const analytics = courses.map((course) => {
      const enrollments = course.enrollments;
      const reviews = course.reviews;

      const completionRate =
        enrollments.length > 0
          ? Math.round(
              enrollments.reduce(
                (sum, enrollment) => sum + enrollment.progress,
                0
              ) / enrollments.length
            )
          : 0;

      const averageRating =
        reviews.length > 0
          ? Number(
              (
                reviews.reduce(
                  (sum, review) => sum + review.rating,
                  0
                ) / reviews.length
              ).toFixed(1)
            )
          : 0;

      return {
        courseId: course.id,
        courseTitle: course.title,
        enrollments: enrollments.length,
        completionRate,
        averageRating,
        revenue: enrollments.length * course.price,
      };
    });

    return res.status(200).json({
      success: true,
      data: analytics,
    });
  } catch (error) {
    next(error);
  }
};
