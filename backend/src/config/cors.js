const allowedOrigins = new Set([
  'http://localhost:3000',
  'http://localhost:3001',
  'http://localhost:8080',
  'http://localhost:8081',
  'http://localhost:8082',
  'http://localhost:5173',
  'http://localhost:5174',
]);

if (process.env.CLIENT_URL) {
  allowedOrigins.add(process.env.CLIENT_URL.replace(/\/$/, ''));
}

// Requests without an Origin header include health probes and native clients.
const isAllowedOrigin = (origin) => origin === undefined || allowedOrigins.has(origin);

module.exports = { isAllowedOrigin };
