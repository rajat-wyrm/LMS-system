const logger = require('../utils/logger');
const redactUrl = require('../utils/redactUrl');

/**
 * Middleware to capture and log structured information for all incoming requests.
 * Ensures we do not log sensitive information (tokens, passwords, secrets, JWTs).
 */
const requestLogger = (req, res, next) => {
  const start = Date.now();

  res.on('finish', () => {
    const duration = Date.now() - start;
    const responseTime = `${duration}ms`;

    // Extract user ID safely, falling back to 'Anonymous'
    const userId = req.user ? (req.user.id || req.user.userId || 'Anonymous') : 'Anonymous';

    const url = redactUrl(req.originalUrl || req.url);

    // Construct structured log object (never include headers, body, or tokens here to prevent leaks)
    const logInfo = {
      timestamp: new Date().toISOString(),
      method: req.method,
      endpoint: url,
      userId,
      statusCode: res.statusCode,
      responseTime
    };

    logger.info(logInfo, `Request: ${req.method} ${url} - ${res.statusCode} (${responseTime})`);
  });

  next();
};

module.exports = requestLogger;
