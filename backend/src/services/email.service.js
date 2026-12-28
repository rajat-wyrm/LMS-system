const nodemailer = require('nodemailer');
const logger = require('../utils/logger');

let cachedTransporter = null;
let cachedConfigKey = null;
let customTransporter = null;

const parseBoolean = (value, fallback) => {
  if (value === undefined || value === null || value === '') return fallback;
  return String(value).trim().toLowerCase() === 'true';
};

const getEmailConfig = () => {
  const host = (process.env.SMTP_HOST || process.env.EMAIL_HOST || '').trim() || undefined;
  const service = (process.env.SMTP_SERVICE || process.env.EMAIL_SERVICE || '').trim() || undefined;
  const port = Number(process.env.SMTP_PORT || process.env.EMAIL_PORT || 587);
  const secure = parseBoolean(
    process.env.SMTP_SECURE ?? process.env.EMAIL_SECURE,
    port === 465
  );
  const user = (process.env.SMTP_USER || process.env.EMAIL_USER || '').trim() || undefined;
  const pass = process.env.SMTP_PASS ?? process.env.EMAIL_PASS;
  const from = (process.env.EMAIL_FROM || process.env.SMTP_FROM || user || '').trim();

  return { host, service, port, secure, user, pass, from };
};

const getConfigValidationError = (config = getEmailConfig()) => {
  const { host, service, port, user, pass, from } = config;

  if (!host && !service) {
    return 'Email provider is not configured. Set SMTP_HOST or SMTP_SERVICE.';
  }

  if ((user && !pass) || (!user && pass)) {
    return 'Incomplete SMTP credentials. Both SMTP_USER and SMTP_PASS must be set.';
  }

  const isLocalRelay = host === 'localhost' || host === '127.0.0.1';
  if (!isLocalRelay && (!user || !pass)) {
    return 'SMTP_USER and SMTP_PASS environment variables are required.';
  }

  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    return 'Invalid SMTP_PORT configuration.';
  }

  if (!from) {
    return 'EMAIL_FROM (or SMTP_USER) environment variable is required.';
  }

  return null;
};

const isEmailConfigured = () => getConfigValidationError() === null;

const buildTransportOptions = () => {
  const config = getEmailConfig();
  const validationError = getConfigValidationError(config);
  if (validationError) {
    throw new Error(validationError);
  }

  const { host, service, port, secure, user, pass } = config;
  const options = service
    ? { service }
    : { host, port, secure };

  if (user && pass) {
    options.auth = { user, pass };
  }

  return options;
};

const getTransporter = () => {
  if (customTransporter) {
    return customTransporter;
  }

  const config = getEmailConfig();
  const configKey = JSON.stringify({
    host: config.host,
    service: config.service,
    port: config.port,
    secure: config.secure,
    user: config.user,
    hasPass: Boolean(config.pass),
  });

  if (!cachedTransporter || cachedConfigKey !== configKey) {
    cachedTransporter = nodemailer.createTransport(buildTransportOptions());
    cachedConfigKey = configKey;
  }

  return cachedTransporter;
};

// Test helper for injecting a mock transporter without hitting an SMTP server
const setTransporter = (transporter) => {
  customTransporter = transporter;
};

const resetTransporter = () => {
  customTransporter = null;
  cachedTransporter = null;
  cachedConfigKey = null;
};

const hasActiveTransport = () => Boolean(customTransporter) || isEmailConfigured();

const isConfigurationError = (err) => {
  const msg = err?.message || '';
  return (
    msg.includes('Email provider is not configured') ||
    msg.includes('Incomplete SMTP credentials') ||
    msg.includes('SMTP_USER and SMTP_PASS') ||
    msg.includes('EMAIL_FROM') ||
    msg.includes('Invalid SMTP_PORT') ||
    msg.includes('Missing recipient') ||
    msg.includes('Missing email subject') ||
    msg.includes('Missing email content')
  );
};

const sanitizeErrorMessage = (message) => {
  let sanitized = String(message || 'Unknown email error');

  const rawSecrets = [
    process.env.SMTP_PASS,
    process.env.EMAIL_PASS,
    process.env.SMTP_USER,
    process.env.EMAIL_USER,
    process.env.REDIS_PASSWORD,
    process.env.JWT_SECRET,
  ].filter((val) => typeof val === 'string' && val.length > 0);

  const encodedSecrets = [];
  for (const secret of rawSecrets) {
    encodedSecrets.push(Buffer.from(secret, 'utf8').toString('base64'));
  }

  const smtpUser = process.env.SMTP_USER || process.env.EMAIL_USER;
  const smtpPass = process.env.SMTP_PASS ?? process.env.EMAIL_PASS;
  if (smtpUser && smtpPass) {
    encodedSecrets.push(
      Buffer.from(`\0${smtpUser}\0${smtpPass}`, 'utf8').toString('base64')
    );
  }

  for (const secret of [...rawSecrets, ...encodedSecrets]) {
    if (secret) {
      sanitized = sanitized.split(secret).join('[REDACTED]');
    }
  }

  // Redact credentialed URLs (e.g. smtp://user:pass@host or redis://:pass@host) and AUTH payloads
  sanitized = sanitized.replace(/:\/\/[^:@/\s]*:[^@/\s]+@/g, '://[REDACTED]@');
  sanitized = sanitized.replace(/\b(AUTH\s+(?:PLAIN|LOGIN))\s+[A-Za-z0-9+/=]+/gi, '$1 [REDACTED]');

  return sanitized;
};

/**
 * Send an email through the configured Nodemailer SMTP transport.
 * Never logs credentials, email body, reset links, or tokens.
 */
const sendEmail = async ({ to, subject, text, html, body }) => {
  if (!to || typeof to !== 'string' || !to.trim()) {
    throw new Error('Missing recipient email address.');
  }
  if (!subject || typeof subject !== 'string' || !subject.trim()) {
    throw new Error('Missing email subject.');
  }

  const textContent = text ?? body;
  if (!textContent && !html) {
    throw new Error('Missing email content.');
  }

  const transporter = getTransporter();

  const { from } = getEmailConfig();
  if (!from) {
    throw new Error('EMAIL_FROM (or SMTP_USER) environment variable is required.');
  }

  try {
    const info = await transporter.sendMail({
      from,
      to: to.trim(),
      subject: subject.trim(),
      text: textContent,
      html,
    });

    if (Array.isArray(info?.rejected) && info.rejected.length > 0) {
      const rejectionErr = new Error(
        `Email delivery rejected for recipient(s): ${info.rejected.join(', ')}`
      );
      rejectionErr.code = 'ERECIPIENTREJECTED';
      rejectionErr.rejected = info.rejected;
      rejectionErr.accepted = info?.accepted || [];
      throw rejectionErr;
    }

    logger.info(
      { messageId: info?.messageId, to: to.trim() },
      '[EmailService] Email sent successfully'
    );

    return {
      delivered: true,
      messageId: info?.messageId || null,
      accepted: info?.accepted || [],
      rejected: info?.rejected || [],
    };
  } catch (err) {
    logger.error(
      {
        to: to.trim(),
        code: err?.code,
        responseCode: err?.responseCode,
        message: sanitizeErrorMessage(err?.message),
      },
      '[EmailService] Email delivery failed'
    );
    throw err;
  }
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Direct delivery with exponential backoff, used only as a fallback when Redis/BullMQ is unavailable.
 */
const sendEmailWithRetry = async (
  emailData,
  { attempts = 3, baseDelayMs = 1000 } = {}
) => {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await sendEmail(emailData);
    } catch (err) {
      lastError = err;
      if (isConfigurationError(err) || attempt === attempts) {
        throw err;
      }
      const delayMs = baseDelayMs * 2 ** (attempt - 1);
      logger.warn(
        { attempt, maxAttempts: attempts, delayMs, to: emailData?.to },
        '[EmailService] Retrying direct email delivery after failure'
      );
      await sleep(delayMs);
    }
  }
  throw lastError;
};

module.exports = {
  getEmailConfig,
  isEmailConfigured,
  hasActiveTransport,
  isConfigurationError,
  sanitizeErrorMessage,
  getTransporter,
  setTransporter,
  resetTransporter,
  sendEmail,
  sendEmailWithRetry,
};
