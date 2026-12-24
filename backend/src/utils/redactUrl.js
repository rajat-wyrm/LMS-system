// Hides the password reset token before a URL is logged
const redactUrl = (url = '') =>
  url.replace(/(reset-password\/[^/?#]+\/)[^/?#]+/i, '$1[REDACTED]');

// Returns a redacted copy for the log. The request used for routing is not changed.
const redactRequest = (req) => {
  const copy = { ...req, url: redactUrl(req.url), params: undefined };
  if (req.headers?.referer) {
    copy.headers = { ...req.headers, referer: redactUrl(req.headers.referer) };
  }
  return copy;
};

module.exports = redactUrl;
module.exports.redactRequest = redactRequest;
