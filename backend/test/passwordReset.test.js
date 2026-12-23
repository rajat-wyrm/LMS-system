const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const express = require('express');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const nodemailer = require('nodemailer');
const { UnrecoverableError } = require('bullmq');

const logger = require('../src/utils/logger');
const { prisma } = require('../src/config/db');
const emailService = require('../src/services/email.service');
const emailQueueModule = require('../src/queues/email.queue');
const emailWorkerModule = require('../src/workers/email.worker');
const authController = require('../src/controllers/auth.controller');
const authRoutes = require('../src/routes/v1/auth.routes');

const createMockRes = () => ({
  statusCode: 200,
  payload: null,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(data) {
    this.payload = data;
    return this;
  },
});

test('emailService rejects missing SMTP configuration', async () => {
  const prevEnv = {
    SMTP_HOST: process.env.SMTP_HOST,
    SMTP_SERVICE: process.env.SMTP_SERVICE,
    SMTP_USER: process.env.SMTP_USER,
    SMTP_PASS: process.env.SMTP_PASS,
    EMAIL_FROM: process.env.EMAIL_FROM,
  };

  delete process.env.SMTP_HOST;
  delete process.env.SMTP_SERVICE;
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASS;
  delete process.env.EMAIL_FROM;
  emailService.resetTransporter();

  try {
    await assert.rejects(
      () =>
        emailService.sendEmail({
          to: 'user@example.com',
          subject: 'Test',
          text: 'Hello',
        }),
      /Email provider is not configured/
    );
  } finally {
    Object.entries(prevEnv).forEach(([k, v]) => {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    });
    emailService.resetTransporter();
  }
});

test('emailService sends email via Nodemailer and never logs body, tokens, or credentials', async () => {
  const prevFrom = process.env.EMAIL_FROM;
  const prevUser = process.env.SMTP_USER;
  const prevPass = process.env.SMTP_PASS;
  process.env.EMAIL_FROM = 'LMS <no-reply@example.com>';
  process.env.SMTP_USER = 'smtp-secret-user';
  process.env.SMTP_PASS = 'super-secret-smtp-pass';

  const jsonTransport = nodemailer.createTransport({ jsonTransport: true });
  emailService.setTransporter(jsonTransport);

  const originalInfo = logger.info;
  const loggedEntries = [];
  logger.info = (...args) => {
    loggedEntries.push(JSON.stringify(args));
  };

  try {
    const secretToken = 'secret-reset-token-12345';
    const result = await emailService.sendEmail({
      to: 'student@example.com',
      subject: 'Password Reset Request - LMS',
      text: `Reset link: http://localhost:3000/reset-password/u1/${secretToken}`,
    });

    assert.equal(result.delivered, true);
    assert.ok(result.messageId);

    const allLogs = loggedEntries.join('\n');
    assert.equal(allLogs.includes(secretToken), false);
    assert.equal(allLogs.includes('super-secret-smtp-pass'), false);
    assert.equal(allLogs.includes('smtp-secret-user'), false);
  } finally {
    logger.info = originalInfo;
    emailService.resetTransporter();
    if (prevFrom === undefined) delete process.env.EMAIL_FROM;
    else process.env.EMAIL_FROM = prevFrom;
    if (prevUser === undefined) delete process.env.SMTP_USER;
    else process.env.SMTP_USER = prevUser;
    if (prevPass === undefined) delete process.env.SMTP_PASS;
    else process.env.SMTP_PASS = prevPass;
  }
});

test('emailService.sendEmailWithRetry retries transient failures and succeeds', async () => {
  const prevFrom = process.env.EMAIL_FROM;
  process.env.EMAIL_FROM = 'LMS <no-reply@example.com>';

  let attempts = 0;
  emailService.setTransporter({
    sendMail: async () => {
      attempts += 1;
      if (attempts < 2) {
        const err = new Error('Temporary SMTP failure');
        err.code = 'ETIMEDOUT';
        throw err;
      }
      return { messageId: 'msg-retry-ok', accepted: ['user@example.com'], rejected: [] };
    },
  });

  try {
    const result = await emailService.sendEmailWithRetry(
      { to: 'user@example.com', subject: 'Reset', text: 'Body' },
      { attempts: 3, baseDelayMs: 10 }
    );
    assert.equal(attempts, 2);
    assert.equal(result.delivered, true);
    assert.equal(result.messageId, 'msg-retry-ok');
  } finally {
    emailService.resetTransporter();
    if (prevFrom === undefined) delete process.env.EMAIL_FROM;
    else process.env.EMAIL_FROM = prevFrom;
  }
});

test('emailWorker.processEmailJob sends email and rejects malformed payloads', async () => {
  const prevFrom = process.env.EMAIL_FROM;
  process.env.EMAIL_FROM = 'LMS <no-reply@example.com>';
  emailService.setTransporter(nodemailer.createTransport({ jsonTransport: true }));

  try {
    const res = await emailWorkerModule.processEmailJob({
      id: 'job-1',
      attemptsMade: 0,
      data: {
        to: 'user@example.com',
        subject: 'Password Reset',
        text: 'Reset your password',
      },
    });
    assert.equal(res.delivered, true);

    await assert.rejects(
      () =>
        emailWorkerModule.processEmailJob({
          id: 'job-2',
          attemptsMade: 0,
          data: { to: 'user@example.com' },
        }),
      (err) => err instanceof UnrecoverableError
    );
  } finally {
    emailService.resetTransporter();
    if (prevFrom === undefined) delete process.env.EMAIL_FROM;
    else process.env.EMAIL_FROM = prevFrom;
  }
});

test('forgotPassword sends reset email without exposing resetLink or token in API response or logs', async () => {
  const prevSecret = process.env.JWT_SECRET;
  const prevClientUrl = process.env.CLIENT_URL;
  const prevFrom = process.env.EMAIL_FROM;
  process.env.JWT_SECRET = 'test-jwt-secret-key';
  process.env.CLIENT_URL = 'https://lms.example.com/';
  process.env.EMAIL_FROM = 'LMS <no-reply@example.com>';

  const userRecord = {
    id: 'user-123',
    email: 'alice@example.com',
    password: 'hashed-password-v1',
  };

  const originalFindUnique = prisma.user.findUnique;
  const originalInfo = logger.info;
  const originalWarn = logger.warn;
  const capturedEmails = [];
  const capturedLogs = [];

  prisma.user.findUnique = async ({ where }) => {
    assert.equal(where.email, 'alice@example.com');
    return userRecord;
  };

  emailService.setTransporter({
    sendMail: async (mail) => {
      capturedEmails.push(mail);
      return { messageId: 'msg-1', accepted: [mail.to], rejected: [] };
    },
  });

  logger.info = (...args) => capturedLogs.push(JSON.stringify(args));
  logger.warn = (...args) => capturedLogs.push(JSON.stringify(args));

  try {
    const res = createMockRes();
    await authController.forgotPassword(
      { body: { email: '  Alice@Example.com  ' } },
      res,
      (err) => {
        throw err;
      }
    );

    assert.equal(res.statusCode, 200);
    assert.equal(res.payload.success, true);
    assert.equal(res.payload.resetLink, undefined);
    assert.equal(res.payload.token, undefined);

    assert.equal(capturedEmails.length, 1);
    const sentMail = capturedEmails[0];
    assert.equal(sentMail.to, 'alice@example.com');
    assert.match(sentMail.text, /https:\/\/lms\.example\.com\/reset-password\/user-123\/[^\s]+/);

    const match = sentMail.text.match(/\/reset-password\/user-123\/([^\s]+)/);
    assert.ok(match);
    const token = match[1];
    const decoded = jwt.verify(token, `${process.env.JWT_SECRET}${userRecord.password}`);
    assert.equal(decoded.id, 'user-123');
    assert.equal(decoded.purpose, 'password-reset');

    const logsText = capturedLogs.join('\n');
    assert.equal(logsText.includes(token), false);
    assert.equal(logsText.includes('reset-password/user-123'), false);
  } finally {
    prisma.user.findUnique = originalFindUnique;
    logger.info = originalInfo;
    logger.warn = originalWarn;
    emailService.resetTransporter();
    await emailQueueModule.closeEmailQueue();
    if (prevSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevSecret;
    if (prevClientUrl === undefined) delete process.env.CLIENT_URL;
    else process.env.CLIENT_URL = prevClientUrl;
    if (prevFrom === undefined) delete process.env.EMAIL_FROM;
    else process.env.EMAIL_FROM = prevFrom;
  }
});

test('forgotPassword handles email delivery failures safely without leaking tokens', async () => {
  const prevSecret = process.env.JWT_SECRET;
  const prevHost = process.env.SMTP_HOST;
  const prevFrom = process.env.EMAIL_FROM;
  process.env.JWT_SECRET = 'test-jwt-secret-key';
  delete process.env.SMTP_HOST;
  delete process.env.EMAIL_FROM;
  emailService.resetTransporter();

  const originalFindUnique = prisma.user.findUnique;
  const originalError = logger.error;
  const loggedErrors = [];
  logger.error = (...args) => loggedErrors.push(JSON.stringify(args));

  prisma.user.findUnique = async () => ({
    id: 'user-999',
    email: 'fail@example.com',
    password: 'hashed-password-v1',
  });

  try {
    const res = createMockRes();
    await authController.forgotPassword(
      { body: { email: 'fail@example.com' } },
      res,
      (err) => {
        throw err;
      }
    );

    assert.equal(res.statusCode, 503);
    assert.equal(res.payload.success, false);
    assert.equal(res.payload.resetLink, undefined);
    assert.equal(res.payload.token, undefined);

    const errorLogs = loggedErrors.join('\n');
    assert.equal(errorLogs.includes('reset-password/user-999'), false);
  } finally {
    prisma.user.findUnique = originalFindUnique;
    logger.error = originalError;
    await emailQueueModule.closeEmailQueue();
    if (prevSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevSecret;
    if (prevHost === undefined) delete process.env.SMTP_HOST;
    else process.env.SMTP_HOST = prevHost;
    if (prevFrom === undefined) delete process.env.EMAIL_FROM;
    else process.env.EMAIL_FROM = prevFrom;
  }
});

test('resetPassword updates password once, enforces expiration, and blocks token reuse', async () => {
  const prevSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'test-jwt-secret-key';

  const userState = {
    id: 'user-456',
    email: 'bob@example.com',
    password: 'initial-password-hash',
  };

  const originalFindUnique = prisma.user.findUnique;
  const originalUpdateMany = prisma.user.updateMany;

  prisma.user.findUnique = async ({ where }) => {
    return where.id === userState.id ? { ...userState } : null;
  };
  prisma.user.updateMany = async ({ where, data }) => {
    if (where.id === userState.id && where.password === userState.password) {
      userState.password = data.password;
      return { count: 1 };
    }
    return { count: 0 };
  };

  try {
    const validToken = jwt.sign(
      {
        id: userState.id,
        email: userState.email,
        purpose: 'password-reset',
        jti: 'unique-jti-1',
      },
      `${process.env.JWT_SECRET}${userState.password}`,
      { expiresIn: '15m' }
    );

    // First use succeeds
    const res1 = createMockRes();
    await authController.resetPassword(
      { params: { id: userState.id, token: validToken }, body: { password: 'NewSecurePassword1!' } },
      res1,
      (err) => {
        throw err;
      }
    );
    assert.equal(res1.statusCode, 200);
    assert.equal(res1.payload.success, true);
    assert.equal(await bcrypt.compare('NewSecurePassword1!', userState.password), true);

    // Second use of the same token is rejected
    const res2 = createMockRes();
    await authController.resetPassword(
      { params: { id: userState.id, token: validToken }, body: { password: 'AnotherPassword2!' } },
      res2,
      (err) => {
        throw err;
      }
    );
    assert.equal(res2.statusCode, 400);
    assert.equal(res2.payload.success, false);

    // Expired token is rejected
    const expiredToken = jwt.sign(
      {
        id: userState.id,
        email: userState.email,
        purpose: 'password-reset',
        jti: 'unique-jti-expired',
      },
      `${process.env.JWT_SECRET}${userState.password}`,
      { expiresIn: '-10s' }
    );
    const res3 = createMockRes();
    await authController.resetPassword(
      { params: { id: userState.id, token: expiredToken }, body: { password: 'AnotherPassword3!' } },
      res3,
      (err) => {
        throw err;
      }
    );
    assert.equal(res3.statusCode, 400);
    assert.equal(res3.payload.success, false);
  } finally {
    prisma.user.findUnique = originalFindUnique;
    prisma.user.updateMany = originalUpdateMany;
    if (prevSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevSecret;
  }
});

test('emailQueue.addEmailJob enqueues BullMQ job with retry/backoff options', async () => {
  let capturedName = null;
  let capturedData = null;
  let capturedOpts = null;

  emailQueueModule.setEmailQueue({
    add: async (name, data, opts) => {
      capturedName = name;
      capturedData = data;
      capturedOpts = opts;
      return { id: 'bull-job-42' };
    },
  });

  try {
    const job = await emailQueueModule.addEmailJob({
      type: 'password-reset',
      to: 'student@example.com',
      subject: 'Password Reset Request - LMS',
      text: 'Reset link here',
    });

    assert.equal(job.id, 'bull-job-42');
    assert.equal(capturedName, 'password-reset');
    assert.equal(capturedData.to, 'student@example.com');
    assert.equal(capturedOpts.attempts, 3);
    assert.deepEqual(capturedOpts.backoff, { type: 'exponential', delay: 2000 });
  } finally {
    emailQueueModule.resetEmailQueue();
    await emailQueueModule.closeEmailQueue();
  }
});

test('emailWorker startEmailWorker and closeEmailWorker handle unavailable Redis gracefully', async () => {
  const worker = await emailWorkerModule.startEmailWorker();
  assert.equal(worker, null);
  await emailWorkerModule.closeEmailWorker();
  assert.equal(emailWorkerModule.getEmailWorker(), null);
});

test('forgotPassword returns 200 without sending email when user does not exist', async () => {
  const originalFindUnique = prisma.user.findUnique;
  prisma.user.findUnique = async () => null;

  let sendCalled = false;
  emailService.setTransporter({
    sendMail: async () => {
      sendCalled = true;
      return { messageId: 'unexpected' };
    },
  });

  try {
    const res = createMockRes();
    await authController.forgotPassword(
      { body: { email: 'nonexistent@example.com' } },
      res,
      (err) => {
        throw err;
      }
    );

    assert.equal(res.statusCode, 200);
    assert.equal(res.payload.success, true);
    assert.equal(res.payload.resetLink, undefined);
    assert.equal(sendCalled, false);
  } finally {
    prisma.user.findUnique = originalFindUnique;
    emailService.resetTransporter();
  }
});

test('forgotPassword returns 503 immediately when SMTP is not configured even if queue is active', async () => {
  const prevHost = process.env.SMTP_HOST;
  const prevService = process.env.SMTP_SERVICE;
  const prevUser = process.env.SMTP_USER;
  const prevPass = process.env.SMTP_PASS;
  const prevFrom = process.env.EMAIL_FROM;
  delete process.env.SMTP_HOST;
  delete process.env.SMTP_SERVICE;
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASS;
  delete process.env.EMAIL_FROM;
  emailService.resetTransporter();

  let queueCalled = false;
  emailQueueModule.setEmailQueue({
    add: async () => {
      queueCalled = true;
      return { id: 'should-not-enqueue' };
    },
  });

  try {
    const res = createMockRes();
    await authController.forgotPassword(
      { body: { email: 'user@example.com' } },
      res,
      (err) => {
        throw err;
      }
    );

    assert.equal(res.statusCode, 503);
    assert.equal(res.payload.success, false);
    assert.equal(queueCalled, false);
  } finally {
    emailQueueModule.resetEmailQueue();
    await emailQueueModule.closeEmailQueue();
    if (prevHost === undefined) delete process.env.SMTP_HOST;
    else process.env.SMTP_HOST = prevHost;
    if (prevService === undefined) delete process.env.SMTP_SERVICE;
    else process.env.SMTP_SERVICE = prevService;
    if (prevUser === undefined) delete process.env.SMTP_USER;
    else process.env.SMTP_USER = prevUser;
    if (prevPass === undefined) delete process.env.SMTP_PASS;
    else process.env.SMTP_PASS = prevPass;
    if (prevFrom === undefined) delete process.env.EMAIL_FROM;
    else process.env.EMAIL_FROM = prevFrom;
  }
});

test('resetPassword requires exact purpose password-reset and enforces atomic single-use across concurrent requests', async () => {
  const prevSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'test-jwt-secret-key';

  const userState = {
    id: 'user-atomic-1',
    email: 'atomic@example.com',
    password: 'initial-password-hash',
  };

  const originalFindUnique = prisma.user.findUnique;
  const originalUpdateMany = prisma.user.updateMany;

  prisma.user.findUnique = async ({ where }) => {
    return where.id === userState.id ? { ...userState } : null;
  };
  prisma.user.updateMany = async ({ where, data }) => {
    if (where.id === userState.id && where.password === userState.password) {
      userState.password = data.password;
      return { count: 1 };
    }
    return { count: 0 };
  };

  try {
    // Token without purpose claim must be rejected
    const missingPurposeToken = jwt.sign(
      { id: userState.id, email: userState.email },
      `${process.env.JWT_SECRET}${userState.password}`,
      { expiresIn: '15m' }
    );
    const resMissing = createMockRes();
    await authController.resetPassword(
      { params: { id: userState.id, token: missingPurposeToken }, body: { password: 'NewPassword123!' } },
      resMissing,
      (err) => {
        throw err;
      }
    );
    assert.equal(resMissing.statusCode, 400);

    // Token with wrong purpose claim must be rejected
    const wrongPurposeToken = jwt.sign(
      { id: userState.id, email: userState.email, purpose: 'access' },
      `${process.env.JWT_SECRET}${userState.password}`,
      { expiresIn: '15m' }
    );
    const resWrong = createMockRes();
    await authController.resetPassword(
      { params: { id: userState.id, token: wrongPurposeToken }, body: { password: 'NewPassword123!' } },
      resWrong,
      (err) => {
        throw err;
      }
    );
    assert.equal(resWrong.statusCode, 400);

    // Concurrent replay with same valid token: only one succeeds atomically
    const validToken = jwt.sign(
      { id: userState.id, email: userState.email, purpose: 'password-reset' },
      `${process.env.JWT_SECRET}${userState.password}`,
      { expiresIn: '15m' }
    );
    const r1 = createMockRes();
    const r2 = createMockRes();
    await Promise.all([
      authController.resetPassword(
        { params: { id: userState.id, token: validToken }, body: { password: 'ConcurrentPass1!' } },
        r1,
        (err) => {
          throw err;
        }
      ),
      authController.resetPassword(
        { params: { id: userState.id, token: validToken }, body: { password: 'ConcurrentPass2!' } },
        r2,
        (err) => {
          throw err;
        }
      ),
    ]);

    const statuses = [r1.statusCode, r2.statusCode].sort();
    assert.deepEqual(statuses, [200, 400]);
  } finally {
    prisma.user.findUnique = originalFindUnique;
    prisma.user.updateMany = originalUpdateMany;
    if (prevSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevSecret;
  }
});

test('emailService redacts SMTP credentials, base64 AUTH, and URLs from error logs', async () => {
  const prevUser = process.env.SMTP_USER;
  const prevPass = process.env.SMTP_PASS;
  const prevFrom = process.env.EMAIL_FROM;
  process.env.SMTP_USER = 'smtp-login-user';
  process.env.SMTP_PASS = 'very-secret-smtp-password';
  process.env.EMAIL_FROM = 'LMS <no-reply@example.com>';

  const authPlain = Buffer.from('\0smtp-login-user\0very-secret-smtp-password', 'utf8').toString('base64');

  emailService.setTransporter({
    sendMail: async () => {
      throw new Error(
        `AUTH PLAIN ${authPlain} failed for smtp://smtp-login-user:very-secret-smtp-password@smtp.example.com:587`
      );
    },
  });

  const originalError = logger.error;
  const loggedErrors = [];
  logger.error = (...args) => loggedErrors.push(JSON.stringify(args));

  try {
    await assert.rejects(() =>
      emailService.sendEmail({
        to: 'user@example.com',
        subject: 'Test',
        text: 'Body',
      })
    );
    const errorLogText = loggedErrors.join('\n');
    assert.equal(errorLogText.includes('very-secret-smtp-password'), false);
    assert.equal(errorLogText.includes('smtp-login-user'), false);
    assert.equal(errorLogText.includes(authPlain), false);
    assert.equal(errorLogText.includes('[REDACTED]'), true);
  } finally {
    logger.error = originalError;
    emailService.resetTransporter();
    if (prevUser === undefined) delete process.env.SMTP_USER;
    else process.env.SMTP_USER = prevUser;
    if (prevPass === undefined) delete process.env.SMTP_PASS;
    else process.env.SMTP_PASS = prevPass;
    if (prevFrom === undefined) delete process.env.EMAIL_FROM;
    else process.env.EMAIL_FROM = prevFrom;
  }
});

test('end-to-end forgot-password and reset-password over Express routes and real SMTP socket', async () => {
  const receivedMessages = [];
  const smtpServer = net.createServer((socket) => {
    let buffer = '';
    let inData = false;
    let currentData = '';

    socket.write('220 localhost ESMTP TestServer\r\n');

    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      while (true) {
        const idx = buffer.indexOf('\r\n');
        if (idx === -1) break;
        const line = buffer.slice(0, idx);
        buffer = buffer.slice(idx + 2);

        if (inData) {
          if (line === '.') {
            inData = false;
            receivedMessages.push(currentData);
            currentData = '';
            socket.write('250 2.0.0 Ok: queued\r\n');
          } else {
            currentData += line + '\r\n';
          }
          continue;
        }

        const upper = line.toUpperCase();
        if (upper.startsWith('EHLO') || upper.startsWith('HELO')) {
          socket.write('250-localhost\r\n250 OK\r\n');
        } else if (upper.startsWith('MAIL FROM') || upper.startsWith('RCPT TO')) {
          socket.write('250 OK\r\n');
        } else if (upper === 'DATA') {
          inData = true;
          socket.write('354 End data with <CR><LF>.<CR><LF>\r\n');
        } else if (upper === 'QUIT') {
          socket.write('221 Bye\r\n');
          socket.end();
        } else {
          socket.write('250 OK\r\n');
        }
      }
    });
  });

  await new Promise((resolve) => smtpServer.listen(0, '127.0.0.1', resolve));
  const { port } = smtpServer.address();

  const prevEnv = {
    SMTP_HOST: process.env.SMTP_HOST,
    SMTP_PORT: process.env.SMTP_PORT,
    SMTP_SECURE: process.env.SMTP_SECURE,
    SMTP_USER: process.env.SMTP_USER,
    SMTP_PASS: process.env.SMTP_PASS,
    EMAIL_FROM: process.env.EMAIL_FROM,
    JWT_SECRET: process.env.JWT_SECRET,
    CLIENT_URL: process.env.CLIENT_URL,
  };

  process.env.SMTP_HOST = '127.0.0.1';
  process.env.SMTP_PORT = String(port);
  process.env.SMTP_SECURE = 'false';
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASS;
  process.env.EMAIL_FROM = 'LMS <no-reply@lms.local>';
  process.env.JWT_SECRET = 'e2e-jwt-secret';
  process.env.CLIENT_URL = 'http://localhost:3000';
  emailService.resetTransporter();

  const userState = {
    id: 'user-e2e-1',
    email: 'e2e@example.com',
    password: 'old-password-hash',
  };

  const originalFindUnique = prisma.user.findUnique;
  const originalUpdateMany = prisma.user.updateMany;

  prisma.user.findUnique = async ({ where }) => {
    if (where.email === userState.email || where.id === userState.id) {
      return { ...userState };
    }
    return null;
  };
  prisma.user.updateMany = async ({ where, data }) => {
    if (where.id === userState.id && where.password === userState.password) {
      userState.password = data.password;
      return { count: 1 };
    }
    return { count: 0 };
  };

  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRoutes);

  try {
    const forgotRes = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'e2e@example.com' });

    assert.equal(forgotRes.status, 200);
    assert.equal(forgotRes.body.success, true);
    assert.equal(forgotRes.body.resetLink, undefined);
    assert.equal(forgotRes.body.token, undefined);

    assert.equal(receivedMessages.length, 1);
    // Unfold quoted-printable/soft-wrapped lines in MIME text before extracting URL
    const unfolded = receivedMessages[0].replace(/=\r\n/g, '');
    const match = unfolded.match(/http:\/\/localhost:3000\/reset-password\/(user-e2e-1)\/([A-Za-z0-9_.-]+)/);
    assert.ok(match, 'Reset link should be present in delivered SMTP email');

    const [, resetUserId, resetToken] = match;

    const resetRes = await request(app)
      .put(`/api/auth/reset-password/${resetUserId}/${resetToken}`)
      .send({ password: 'NewE2EPassword!123' });

    assert.equal(resetRes.status, 200);
    assert.equal(resetRes.body.success, true);
    assert.equal(await bcrypt.compare('NewE2EPassword!123', userState.password), true);

    // Reusing the same reset link must fail
    const replayRes = await request(app)
      .put(`/api/auth/reset-password/${resetUserId}/${resetToken}`)
      .send({ password: 'AnotherPassword!456' });

    assert.equal(replayRes.status, 400);
    assert.equal(replayRes.body.success, false);
  } finally {
    prisma.user.findUnique = originalFindUnique;
    prisma.user.updateMany = originalUpdateMany;
    emailService.resetTransporter();
    await emailQueueModule.closeEmailQueue();
    await new Promise((resolve) => smtpServer.close(resolve));
    Object.entries(prevEnv).forEach(([k, v]) => {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    });
  }
});

test('requestLogger and pino-http redact reset tokens from request URLs', async () => {
  const express = require('express');
  const pino = require('pino');
  const pinoHttp = require('pino-http');
  const { Writable } = require('stream');
  const requestLogger = require('../src/middlewares/requestLogger');
  const { createPinoHttpOptions, redactSensitiveUrl } = require('../src/utils/redactUrl');

  assert.equal(
    redactSensitiveUrl('/api/auth/reset-password/user-1/secret-jwt-token?foo=bar'),
    '/api/auth/reset-password/user-1/[REDACTED]?foo=bar'
  );
  assert.equal(
    redactSensitiveUrl('/api/v1/auth/reset-password/user-2/another-token'),
    '/api/v1/auth/reset-password/user-2/[REDACTED]'
  );

  // Capture pino-http logs
  const pinoLogs = [];
  const stream = new Writable({
    write(chunk, _enc, cb) {
      pinoLogs.push(chunk.toString());
      cb();
    },
  });
  const testPinoLogger = pino(stream);

  const app = express();
  app.use(pinoHttp(createPinoHttpOptions(testPinoLogger)));
  app.use(requestLogger);
  app.put('/api/auth/reset-password/:id/:token', (_req, res) => res.status(200).json({ ok: true }));

  const originalInfo = logger.info;
  const customLogEntries = [];
  logger.info = (...args) => customLogEntries.push(JSON.stringify(args));
  try {
    const res = await request(app)
      .put('/api/auth/reset-password/user-redact-1/super-secret-reset-token')
      .send({});

    assert.equal(res.status, 200);

    const pinoOutput = pinoLogs.join('\n');
    assert.equal(pinoOutput.includes('super-secret-reset-token'), false);
    assert.equal(pinoOutput.includes('/api/auth/reset-password/user-redact-1/[REDACTED]'), true);

    const customLogs = customLogEntries.join('\n');
    assert.equal(customLogs.includes('super-secret-reset-token'), false);
    assert.equal(customLogs.includes('/api/auth/reset-password/user-redact-1/[REDACTED]'), true);
  } finally {
    logger.info = originalInfo;
  }
});

test('forgotPassword email expiry message matches configured RESET_PASSWORD_EXPIRES_IN', async () => {
  const prevEnv = {
    JWT_SECRET: process.env.JWT_SECRET,
    SMTP_HOST: process.env.SMTP_HOST,
    SMTP_PORT: process.env.SMTP_PORT,
    EMAIL_FROM: process.env.EMAIL_FROM,
    RESET_PASSWORD_EXPIRES_IN: process.env.RESET_PASSWORD_EXPIRES_IN,
  };
  process.env.JWT_SECRET = 'test-jwt-secret-expiry';
  process.env.SMTP_HOST = 'smtp.example.com';
  process.env.SMTP_PORT = '587';
  process.env.EMAIL_FROM = 'noreply@example.com';
  process.env.RESET_PASSWORD_EXPIRES_IN = '30m';

  let sentMail = null;
  emailService.setTransporter({
    sendMail: async (mail) => {
      sentMail = mail;
      return { messageId: 'msg-expiry-1', accepted: [mail.to], rejected: [] };
    },
  });

  const originalFindUnique = prisma.user.findUnique;
  prisma.user.findUnique = async () => ({
    id: 'user-expiry-1',
    email: 'expiry@example.com',
    password: '$2a$10$hashedpassword',
  });

  const req = { body: { email: 'expiry@example.com' } };
  const res = createMockRes();

  try {
    await authController.forgotPassword(req, res, (err) => {
      throw err;
    });

    assert.equal(res.statusCode, 200);
    assert.ok(sentMail, 'Expected password reset email to be sent');
    assert.match(sentMail.text, /valid for 30 minutes\./);
    assert.match(sentMail.html, /valid for 30 minutes\./);
  } finally {
    prisma.user.findUnique = originalFindUnique;
    emailService.resetTransporter();
    Object.entries(prevEnv).forEach(([k, v]) => {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    });
  }
});

test('emailService.sendEmail rejects when Nodemailer reports rejected recipients', async () => {
  const prevEnv = {
    SMTP_HOST: process.env.SMTP_HOST,
    SMTP_PORT: process.env.SMTP_PORT,
    EMAIL_FROM: process.env.EMAIL_FROM,
  };
  process.env.SMTP_HOST = 'smtp.example.com';
  process.env.SMTP_PORT = '587';
  process.env.EMAIL_FROM = 'noreply@example.com';

  emailService.setTransporter({
    sendMail: async () => ({
      messageId: 'msg-rejected-1',
      accepted: [],
      rejected: ['bounced@example.com'],
    }),
  });

  const originalInfo = logger.info;
  const originalError = logger.error;
  const infoLogs = [];
  const errorLogs = [];
  logger.info = (...args) => infoLogs.push(JSON.stringify(args));
  logger.error = (...args) => errorLogs.push(JSON.stringify(args));

  try {
    await assert.rejects(
      () =>
        emailService.sendEmail({
          to: 'bounced@example.com',
          subject: 'Password Reset',
          text: 'Reset body',
        }),
      (err) => {
        assert.equal(err.code, 'ERECIPIENTREJECTED');
        assert.deepEqual(err.rejected, ['bounced@example.com']);
        return true;
      }
    );

    assert.match(errorLogs.join('\n'), /Email delivery failed/);
    assert.equal(
      infoLogs.some((entry) => entry.includes('Email sent successfully')),
      false
    );
  } finally {
    logger.info = originalInfo;
    logger.error = originalError;
    emailService.resetTransporter();
    Object.entries(prevEnv).forEach(([k, v]) => {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    });
  }
});

test('server.js sanitizes worker startup error logs with sanitizeErrorMessage', () => {
  const fs = require('fs');
  const path = require('path');
  const serverSource = fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8');

  assert.match(serverSource, /sanitizeErrorMessage\s*\(\s*workerErr\?\.message\s*\)/);
});
