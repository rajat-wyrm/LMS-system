const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const express = require('express');
const pino = require('pino');
const pinoHttp = require('pino-http');
const jwt = require('jsonwebtoken');

const src = path.join(__dirname, '../src');

// Fake database, email queue and logger, so no real services are needed
function fake(file, exports) {
  const id = require.resolve(path.join(src, file));
  require.cache[id] = { id, filename: id, loaded: true, exports };
}

const user = { id: 'u1', email: 'test@example.com', password: 'old-hash' };
const mails = [];
let emailFails = false;

fake('config/db', { prisma: { user: {
  findUnique: async ({ where }) =>
    (where.email === user.email || where.id === user.id ? { ...user } : null),
  updateMany: async ({ where, data }) => {
    if (where.password !== user.password) return { count: 0 };
    user.password = data.password;
    return { count: 1 };
  },
} } });
fake('queues/email.queue', { addEmailJob: async (mail) => {
  if (emailFails) throw new Error('queue down');
  mails.push(mail);
} });
fake('utils/logger', { info() {}, error() {} });

process.env.JWT_SECRET = 'test-secret';
const auth = require(path.join(src, 'controllers/auth.controller'));
const { redactRequest } = require(path.join(src, 'utils/redactUrl'));

async function call(handler, req) {
  const out = {};
  const res = { status(s) { out.status = s; return this; }, json(b) { out.body = b; } };
  await handler(req, res, (e) => { throw e; });
  return out;
}
const forgot = (email) => call(auth.forgotPassword, { body: { email } });
const reset = (token) =>
  call(auth.resetPassword, { params: { id: 'u1', token }, body: { password: 'NewPass123' } });
const newToken = async () => {
  await forgot(user.email);
  return mails.at(-1).body.match(/reset-password\/u1\/(\S+)/)[1];
};

test('generic response, with no reset link or token', async () => {
  const known = await forgot(user.email);
  assert.deepStrictEqual(known, await forgot('nobody@example.com'));
  assert.ok(!JSON.stringify(known).includes('reset-password'));
  emailFails = true;
  assert.deepStrictEqual(await forgot(user.email), known);
  emailFails = false;
});

test('successful password reset', async () => {
  const before = user.password;
  assert.strictEqual((await reset(await newToken())).status, 200);
  assert.notStrictEqual(user.password, before);
});

test('reset link works only once', async () => {
  const token = await newToken();
  assert.strictEqual((await reset(token)).status, 200);
  assert.strictEqual((await reset(token)).status, 400);
});

test('expired token is rejected', async () => {
  const token = jwt.sign({ id: 'u1' }, 'test-secret' + user.password, { expiresIn: -1 });
  assert.strictEqual((await reset(token)).status, 400);
});

test('log is redacted and route handling is not affected', async () => {
  let logs = '';
  let seen;
  const app = express();
  app.use(pinoHttp({
    logger: pino({}, { write: (line) => { logs += line; } }),
    serializers: { req: redactRequest },
  }));
  app.put('/api/auth/reset-password/:id/:token', (req, res) => {
    seen = { url: req.url, token: req.params.token };
    res.json({});
  });
  const server = app.listen(0);
  try {
    const url = '/api/auth/reset-password/u1/SECRETTOKEN';
    await fetch('http://127.0.0.1:' + server.address().port + url, {
      method: 'PUT',
      headers: { referer: 'http://localhost/reset-password/u1/SECRETTOKEN' },
    });
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.deepStrictEqual(seen, { url, token: 'SECRETTOKEN' });
    assert.ok(logs.includes('[REDACTED]'));
    assert.ok(!logs.includes('SECRETTOKEN'));
  } finally {
    server.close();
  }
});
