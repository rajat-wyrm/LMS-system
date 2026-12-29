const pino = require('pino');

/**
 * Redacts sensitive reset tokens from request URLs before logging.
 * Matches /reset-password/:id/:token across relative and full URLs.
 */
const redactSensitiveUrl = (url) => {
  if (typeof url !== 'string') {
    return url;
  }
  return url.replace(/(\/reset-password\/[^/?#]+\/)[^/?#]+/gi, '$1[REDACTED]');
};

/**
 * Creates pino-http options that preserve standard request serialization
 * while redacting reset tokens from req.url and req.params.token.
 */
const createPinoHttpOptions = (logger) => ({
  logger,
  serializers: {
    req(req) {
      const serialized = pino.stdSerializers.req(req);
      if (serialized && typeof serialized.url === 'string') {
        serialized.url = redactSensitiveUrl(serialized.url);
      }
      if (serialized && serialized.params && serialized.params.token) {
        serialized.params = { ...serialized.params, token: '[REDACTED]' };
      }
      // The reset page URL can arrive in the Referer header
      if (serialized && serialized.headers && serialized.headers.referer) {
        serialized.headers = {
          ...serialized.headers,
          referer: redactSensitiveUrl(serialized.headers.referer),
        };
      }
      return serialized;
    },
  },
});

module.exports = {
  redactSensitiveUrl,
  createPinoHttpOptions,
};
