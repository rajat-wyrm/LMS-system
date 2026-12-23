// Hides the password reset token before a URL is logged
module.exports = (url = '') =>
  url.replace(/(reset-password\/[^/?#]+\/)[^/?#]+/i, '$1[REDACTED]');
