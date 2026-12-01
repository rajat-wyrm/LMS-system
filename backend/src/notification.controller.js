const notificationService = require('./notification.service');
const AppError = require('./utils/AppError');

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

// @desc    Get paginated notifications for the logged-in user
// @route   GET /api/v1/notifications
// @access  Private
exports.getNotifications = async (req, res, next) => {
  try {
    const { page, limit } = req.query;
    const data = await notificationService.listNotifications(req.user.id, { page, limit });
    res.status(200).json({
      success: true,
      data: data.notifications,
      unreadCount: data.unreadCount,
      meta: data.meta,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get unread notification count for the logged-in user
// @route   GET /api/v1/notifications/unread-count
// @access  Private
exports.getUnreadCount = async (req, res, next) => {
  try {
    const unreadCount = await notificationService.getUnreadCount(req.user.id);
    res.status(200).json({ success: true, data: { unreadCount } });
  } catch (error) {
    next(error);
  }
};

// @desc    Mark a single notification as read
// @route   PATCH /api/v1/notifications/:id/read
// @access  Private
exports.markRead = async (req, res, next) => {
  try {
    const rawId = req.params?.id;
    const notificationId = typeof rawId === 'string' ? rawId.trim() : '';
    if (!notificationId || notificationId.length > 128 || !VALID_ID_REGEX.test(notificationId)) {
      return next(new AppError('Invalid notification ID', 400, 'VALIDATION_ERROR'));
    }

    const updated = await notificationService.markAsRead(req.user.id, notificationId);
    if (!updated) {
      return next(new AppError('Notification not found', 404, 'RESOURCE_NOT_FOUND'));
    }
    res.status(200).json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
};

// @desc    Mark all notifications as read for the logged-in user
// @route   PATCH /api/v1/notifications/read-all
// @access  Private
exports.markAllRead = async (req, res, next) => {
  try {
    const data = await notificationService.markAllAsRead(req.user.id);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

// @desc    Send a notification to all users, or to specific roles
// @route   POST /api/v1/admin/notifications/broadcast
// @access  Private/Admin
exports.broadcastNotification = async (req, res, next) => {
  try {
    const { title, message, category, link, roles } = req.body || {};

    if (typeof title !== 'string' || !title.trim() || typeof message !== 'string' || !message.trim()) {
      return next(new AppError('Title and message are required', 400, 'VALIDATION_ERROR'));
    }

    const trimmedTitle = title.trim();
    const trimmedMessage = message.trim();

    if (trimmedTitle.length > 200 || trimmedMessage.length > 2000) {
      return next(
        new AppError(
          'Title must be at most 200 characters and message at most 2000 characters',
          400,
          'VALIDATION_ERROR'
        )
      );
    }

    if (category !== undefined && category !== null && category !== '') {
      if (
        typeof category !== 'string' ||
        !notificationService.NOTIFICATION_CATEGORIES.includes(category)
      ) {
        return next(
          new AppError(
            `Invalid category. Allowed values are: ${notificationService.NOTIFICATION_CATEGORIES.join(', ')}`,
            400,
            'VALIDATION_ERROR'
          )
        );
      }
    }

    let normalizedLink;
    if (link !== undefined && link !== null && link !== '') {
      if (typeof link !== 'string') {
        return next(new AppError('Link must be a string', 400, 'VALIDATION_ERROR'));
      }
      const trimmedLink = link.trim();
      if (trimmedLink) {
        const isSafeLink =
          trimmedLink.startsWith('/') ||
          trimmedLink.startsWith('http://') ||
          trimmedLink.startsWith('https://');
        if (!isSafeLink) {
          return next(
            new AppError('Link must be a relative path or an http(s) URL', 400, 'VALIDATION_ERROR')
          );
        }
        normalizedLink = trimmedLink;
      }
    }

    const allowedRoles = ['user', 'instructor', 'admin'];
    if (roles !== undefined) {
      if (
        !Array.isArray(roles) ||
        roles.some((r) => typeof r !== 'string' || !allowedRoles.includes(r))
      ) {
        return next(
          new AppError(
            `Invalid roles. Allowed values are: ${allowedRoles.join(', ')}`,
            400,
            'VALIDATION_ERROR'
          )
        );
      }
    }

    const result = await notificationService.createBroadcast({
      title: trimmedTitle,
      message: trimmedMessage,
      category: category || undefined,
      link: normalizedLink,
      roles,
    });

    res.status(201).json({
      success: true,
      message: `Broadcast sent to ${result.count} user(s)`,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};
