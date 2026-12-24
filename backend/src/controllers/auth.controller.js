const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { prisma } = require('../config/db');
const { generateToken } = require('../utils/jwt.util');
const { addEmailJob } = require('../queues/email.queue');
const { hasActiveTransport, sanitizeErrorMessage } = require('../services/email.service');
const logger = require('../utils/logger');

const RESET_TOKEN_TTL = process.env.RESET_PASSWORD_EXPIRES_IN || '15m';

const EXPIRY_UNIT_LABELS = {
  s: ['second', 'seconds'],
  sec: ['second', 'seconds'],
  secs: ['second', 'seconds'],
  second: ['second', 'seconds'],
  seconds: ['second', 'seconds'],
  m: ['minute', 'minutes'],
  min: ['minute', 'minutes'],
  mins: ['minute', 'minutes'],
  minute: ['minute', 'minutes'],
  minutes: ['minute', 'minutes'],
  h: ['hour', 'hours'],
  hr: ['hour', 'hours'],
  hrs: ['hour', 'hours'],
  hour: ['hour', 'hours'],
  hours: ['hour', 'hours'],
  d: ['day', 'days'],
  day: ['day', 'days'],
  days: ['day', 'days'],
};

const formatExpiryDuration = (ttl) => {
  if (typeof ttl === 'number') {
    const seconds = ttl;
    if (seconds > 0 && seconds % 3600 === 0) {
      const hours = seconds / 3600;
      return `${hours} ${hours === 1 ? 'hour' : 'hours'}`;
    }
    if (seconds > 0 && seconds % 60 === 0) {
      const minutes = seconds / 60;
      return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
    }
    return `${seconds} ${seconds === 1 ? 'second' : 'seconds'}`;
  }

  if (typeof ttl === 'string') {
    const trimmed = ttl.trim();
    if (/^\d+$/.test(trimmed)) {
      const ms = Number(trimmed);
      if (ms > 0 && ms % 60000 === 0) {
        const minutes = ms / 60000;
        return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
      }
      if (ms > 0 && ms % 1000 === 0) {
        const seconds = ms / 1000;
        return `${seconds} ${seconds === 1 ? 'second' : 'seconds'}`;
      }
      return `${ms} ms`;
    }

    const match = trimmed.match(/^(\d+)\s*([a-zA-Z]+)$/);
    if (match) {
      const amount = Number(match[1]);
      const unitPair = EXPIRY_UNIT_LABELS[match[2].toLowerCase()];
      if (unitPair) {
        return `${amount} ${amount === 1 ? unitPair[0] : unitPair[1]}`;
      }
    }
  }

  return String(ttl);
};

const DEMO_USERS = {
  'admin.amit@lms.com': {
    id: 'demo-admin',
    name: 'Amit Sharma',
    email: 'admin.amit@lms.com',
    role: 'admin',
    password: 'password123',
    status: 'approved',
  },
  'aarav.patel@example.com': {
    id: 'demo-student-1',
    name: 'Aarav Patel',
    email: 'aarav.patel@example.com',
    role: 'user',
    password: 'password123',
    status: 'approved',
  },
  'ananya.iyer@example.com': {
    id: 'demo-student-2',
    name: 'Ananya Iyer',
    email: 'ananya.iyer@example.com',
    role: 'user',
    password: 'password123',
    status: 'approved',
  },
};

const getDemoUser = (email) => DEMO_USERS[email?.toLowerCase?.()];

const buildAuthResponse = (user) => ({
  success: true,
  token: generateToken(user.id, user.role),
  user: {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  },
});

// @desc    Register user
// @route   POST /api/auth/register
// @access  Public
exports.register = async (req, res, next) => {
  try {
    const { name, email, password, role } = req.body;
    const normalizedEmail = email?.toLowerCase();
    const demoUser = getDemoUser(normalizedEmail);

    if (demoUser) {
      if (password !== demoUser.password) {
        return res.status(401).json({ success: false, error: 'Invalid credentials' });
      }
      return res.status(201).json(buildAuthResponse(demoUser));
    }

    // Check if user already exists
    const userExists = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (userExists) {
      return res.status(400).json({ success: false, error: 'User already exists' });
    }

    // Hash password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const userRole = 'user';
    const userStatus = 'approved';

    const user = await prisma.user.create({
      data: {
        name,
        email: normalizedEmail,
        password: hashedPassword,
        role: userRole,
        status: userStatus
      }
    });

    return res.status(201).json(buildAuthResponse(user));
  } catch (error) {
    next(error);
  }
};

// @desc    Login user
// @route   POST /api/auth/login
// @access  Public
exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ success: false, error: 'Please provide an email and password' });
    }

    // const normalizedEmail = email.toLowerCase();
    // const demoUser = getDemoUser(normalizedEmail);

    // if (demoUser) {
    //   if (password !== demoUser.password) {
    //     return res.status(401).json({ success: false, error: 'Invalid credentials' });
    //   }
    //   return res.status(200).json(buildAuthResponse(demoUser));
    // }

    const normalizedEmail = email.toLowerCase();

    const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });

    if (!user) {
      return res.status(401).json({ success: false, error: 'Invalid credentials' });
    }

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      return res.status(401).json({ success: false, error: 'Invalid credentials' });
    }

    if (user.status === 'pending') {
      return res.status(403).json({ success: false, error: 'Your account is pending admin approval. Please wait for an admin to approve your account.' });
    }
    if (user.status === 'rejected') {
      return res.status(403).json({ success: false, error: 'Your account has been rejected. Please contact support.' });
    }
    if (user.status === 'suspended') {
      return res.status(403).json({ success: false, error: 'Your account has been suspended. Please contact support.' });
    }

    return res.status(200).json(buildAuthResponse(user));
  } catch (error) {
    next(error);
  }
};

// @desc    Logout user
// @route   POST /api/auth/logout
// @access  Private
exports.logout = async (req, res, next) => {
  try {
    // JWT logout is handled client-side by discarding the token
    res.status(200).json({ success: true, data: {} });
  } catch (error) {
    next(error);
  }
};

// @desc    Get current logged in user
// @route   GET /api/auth/me
// @access  Private

exports.getMe = async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
        bio: true,
        avatar: true,
      },
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        error: 'User not found',
      });
    }

    res.status(200).json({
      success: true,
      data: user,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Forgot password
// @route   POST /api/auth/forgot-password
// @access  Public
exports.forgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body || {};
    if (!email || typeof email !== 'string' || !email.trim()) {
      return res.status(400).json({ success: false, error: 'Please provide an email' });
    }

    if (!hasActiveTransport()) {
      logger.error('[Auth] Password reset requested while email transport is not configured');
      return res.status(503).json({
        success: false,
        error: 'Email service is not configured. Please try again later.',
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (!user) {
      // Return 200 even if user not found to prevent email enumeration
      return res.status(200).json({
        success: true,
        message: 'If that email is registered, a password reset email has been queued for delivery.',
      });
    }

    if (!process.env.JWT_SECRET) {
      throw new Error('JWT_SECRET is not configured');
    }

    // Generate short-lived, single-use token signed with user's current password hash
    const resetTokenTtl = process.env.RESET_PASSWORD_EXPIRES_IN || RESET_TOKEN_TTL;
    const expiryLabel = formatExpiryDuration(resetTokenTtl);
    const secret = `${process.env.JWT_SECRET}${user.password}`;
    const token = jwt.sign(
      {
        email: user.email,
        id: user.id,
        purpose: 'password-reset',
        jti: crypto.randomUUID(),
      },
      secret,
      { expiresIn: resetTokenTtl }
    );

    const clientUrl = (process.env.CLIENT_URL || 'http://localhost:3000').replace(/\/+$/, '');
    const resetLink = `${clientUrl}/reset-password/${user.id}/${token}`;

    try {
      await addEmailJob({
        type: 'password-reset',
        to: user.email,
        subject: 'Password Reset Request - LMS',
        text: `You requested a password reset. Click the link below to reset it:\n\n${resetLink}\n\nThis link is valid for ${expiryLabel}. If you did not request this, please ignore this email.`,
        html: `<p>You requested a password reset.</p><p>Click the link below to reset your password:</p><p><a href="${resetLink}">Reset Password</a></p><p>This link is valid for ${expiryLabel}. If you did not request this, please ignore this email.</p>`,
      });
    } catch (emailErr) {
      logger.error(
        {
          code: emailErr?.code,
          responseCode: emailErr?.responseCode,
          message: sanitizeErrorMessage(emailErr?.message),
        },
        '[Auth] Failed to send password reset email'
      );
      return res.status(503).json({
        success: false,
        error: 'Unable to send password reset email at this time. Please try again later.',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'If that email is registered, a password reset email has been queued for delivery.',
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Reset password
// @route   PUT /api/auth/reset-password/:id/:token
// @access  Public
exports.resetPassword = async (req, res, next) => {
  try {
    const { id, token } = req.params || {};
    const { password } = req.body || {};

    if (!id || !token) {
      return res.status(400).json({ success: false, error: 'Invalid or expired token' });
    }

    if (!password || typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({ success: false, error: 'Password must be at least 6 characters long' });
    }

    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) {
      return res.status(400).json({ success: false, error: 'Invalid or expired token' });
    }

    if (!process.env.JWT_SECRET) {
      throw new Error('JWT_SECRET is not configured');
    }

    const secret = `${process.env.JWT_SECRET}${user.password}`;
    let decoded;
    try {
      decoded = jwt.verify(token, secret);
    } catch (err) {
      return res.status(400).json({ success: false, error: 'Invalid or expired token' });
    }

    if (
      !decoded ||
      decoded.id !== user.id ||
      decoded.email !== user.email ||
      decoded.purpose !== 'password-reset'
    ) {
      return res.status(400).json({ success: false, error: 'Invalid or expired token' });
    }

    // Hash new password and atomically update only if password hash has not changed
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const updateResult = await prisma.user.updateMany({
      where: {
        id: user.id,
        password: user.password,
      },
      data: { password: hashedPassword },
    });

    if (!updateResult || updateResult.count === 0) {
      return res.status(400).json({ success: false, error: 'Invalid or expired token' });
    }

    return res.status(200).json({ success: true, message: 'Password has been reset successfully' });
  } catch (error) {
    next(error);
  }
};
