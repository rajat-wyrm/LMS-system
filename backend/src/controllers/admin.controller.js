
exports.getApprovedCertificates = async (req, res, next) => {
  try {
    const enrollments = await prisma.enrollment.findMany({
      where: { progress: 100, certificateApproved: true },
      include: {
        user: { select: { id: true, name: true, email: true } },
        course: { select: { id: true, title: true } },
      },
      orderBy: { updatedAt: "desc" },
    });
    res.status(200).json({ success: true, data: enrollments });
  } catch (error) {
    next(error);
  }
};

// =====================================================
// PERSISTENT ADMIN SETTINGS
// =====================================================

// @desc    Get persistent admin settings
// @route   GET /api/v1/admin/settings
// @access  Private/Admin
exports.getAdminSettings = async (req, res, next) => {
  try {
    const record = await prisma.adminSetting.findUnique({
      where: { id: "global" },
    });

    return res.status(200).json({
      success: true,
      settings: record ? record.settings : null,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update persistent admin settings
// @route   PUT /api/v1/admin/settings
// @access  Private/Admin
exports.updateAdminSettings = async (req, res, next) => {
  try {
    const settings = req.body?.settings;

    const allowedSections = [
      "profile",
      "quickPrefs",
      "notifPrefs",
      "platform",
      "billing",
      "security",
      "appearancePrefs",
    ];

    if (
      !settings ||
      typeof settings !== "object" ||
      Array.isArray(settings)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid settings data",
      });
    }

    const invalidSections = Object.keys(settings).filter(
      (key) => !allowedSections.includes(key)
    );

    if (invalidSections.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid settings sections",
        invalidSections,
      });
    }

    const forbiddenKeys = [
      "password",
      "token",
      "accessToken",
      "refreshToken",
      "secret",
      "apiKey",
      "clientSecret",
    ];

    for (const [sectionName, sectionData] of Object.entries(settings)) {
      if (
        typeof sectionData !== "object" ||
        sectionData === null ||
        Array.isArray(sectionData)
      ) {
        return res.status(400).json({
          success: false,
          message: `Invalid ${sectionName} settings`,
        });
      }

      for (const key of Object.keys(sectionData)) {
        if (forbiddenKeys.includes(key)) {
          return res.status(400).json({
            success: false,
            message:
              "Credentials and secret fields cannot be stored in admin settings",
          });
        }
      }
    }

    const saved = await prisma.adminSetting.upsert({
      where: { id: "global" },
      create: {
        id: "global",
        settings,
        updatedById: req.user.id,
      },
      update: {
        settings,
        updatedById: req.user.id,
      },
    });

    return res.status(200).json({
      success: true,
      message: "Admin settings saved successfully",
      settings: saved.settings,
    });
  } catch (error) {
    next(error);
  }
};
