const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter, once } = require('node:events');
const http = require('node:http');
const net = require('node:net');
const cron = require('node-cron');
const { Server } = require('socket.io');

process.env.LOG_LEVEL = 'silent';
process.env.CLIENT_URL = 'https://school.example/';
const { runServer } = require('../server');
const { prisma, getPrisma, isDatabaseUnavailable } = require('../src/config/db');
const publisher = require('../src/jobs/coursePublisher');
const logger = require('../src/utils/logger');
const redis = require('../src/services/redis.service');
const sockets = require('../src/socket.service');

// Prisma methods are created by a proxy, so mock.method cannot find them.
function stubPrisma(t, client, name, implementation) {
  const original = client[name];
  t.after(() => { client[name] = original; });
  client[name] = t.mock.fn(implementation);
  return client[name];
}

function setup(t) {
  const runtime = new EventEmitter();
  const connect = stubPrisma(t, prisma, '$connect', async () => {});
  const query = stubPrisma(t, prisma, '$queryRaw', async () => []);
  const disconnect = stubPrisma(t, prisma, '$disconnect', async () => {});
  stubPrisma(t, prisma.course, 'updateMany', async () => ({ count: 0 }));
  const quit = t.mock.method(redis, 'quit', async () => 'OK');
  const errors = t.mock.method(logger, 'error', () => {});
  const schedule = t.mock.method(cron, 'schedule');
  const stopPublisher = t.mock.method(publisher, 'stopScheduledCoursePublisher');

  // Exercise the real Express app, HTTP listener, Socket.IO and cron task.
  const initSocket = sockets.initSocket;
  let server;
  let io;
  const ready = new Promise((resolve) => {
    t.mock.method(sockets, 'initSocket', (httpServer) => {
      server = httpServer;
      t.mock.method(server, 'close');
      server.once('listening', () => resolve(server));
      io = initSocket(server);
      t.mock.method(io, 'close');
      return io;
    });
  });

  function start(options = { port: 0 }) {
    const done = runServer({ ...options, runtime });
    t.after(async () => {
      runtime.emit('SIGTERM', 'SIGTERM');
      await done;
    });
    return done;
  }

  function assertClosed(exitCode) {
    assert.equal(runtime.exitCode, exitCode);
    assert.equal(runtime.listenerCount('SIGINT'), 0);
    assert.equal(runtime.listenerCount('SIGTERM'), 0);
    assert.equal(cron.getTasks().size, 0);
    assert.throws(() => sockets.getIO(), /not been initialized/);
    if (io) {
      assert.equal(io.close.mock.callCount(), 1);
      assert.equal(server.close.mock.callCount(), 1);
      assert.equal(server.listening, false);
    }
    assert.equal(quit.mock.callCount(), 1);
    assert.equal(disconnect.mock.callCount(), 1);
  }

  return { runtime, start, ready, connect, query, disconnect, quit, schedule, stopPublisher, errors, assertClosed };
}

test('the server can load its configuration and shared database helpers', () => {
  assert.doesNotThrow(() => require('../src/config/env'));
  assert.equal(getPrisma(), prisma);
  assert.equal(isDatabaseUnavailable({ code: 'ECONNREFUSED' }), true);
  assert.equal(isDatabaseUnavailable({ code: 'P1001' }), true);
  assert.equal(isDatabaseUnavailable({ code: 'EADDRINUSE' }), false);
});

test('loading the app starts no jobs and socket shutdown is safe before startup', async () => {
  require('../src/app');
  assert.equal(cron.getTasks().size, 0);
  await sockets.closeSocket();
  await sockets.closeSocket();
  assert.throws(() => sockets.getIO(), /not been initialized/);
});

for (const [configured, expected] of [[undefined, 5000], ['5001', 5001], ['6123', 6123]]) {
  test(`PORT ${configured ?? 'unset'} selects port ${expected}`, async (t) => {
    const previous = process.env.PORT;
    t.after(() => {
      if (previous === undefined) delete process.env.PORT;
      else process.env.PORT = previous;
    });
    if (configured === undefined) delete process.env.PORT;
    else process.env.PORT = configured;

    // Verify what reaches listen() without requiring a particular port to be free.
    const listen = http.Server.prototype.listen;
    const spy = t.mock.method(http.Server.prototype, 'listen', function () {
      return listen.call(this, 0);
    });
    const app = setup(t);
    const done = app.start({});
    await app.ready;
    assert.equal(spy.mock.calls[0].arguments[0], expected);
    app.runtime.emit('SIGINT', 'SIGINT');
    await done;
    app.assertClosed(0);
  });
}

test('serves HTTP and Socket.IO, then closes once on repeated signals', async (t) => {
  const app = setup(t);
  const done = app.start();
  const server = await app.ready;
  const io = sockets.getIO();
  assert.equal(app.connect.mock.callCount(), 1);
  assert.equal(app.query.mock.callCount(), 1);
  assert.deepEqual([...app.query.mock.calls[0].arguments[0]], ['SELECT 1']);
  assert.equal(app.schedule.mock.callCount(), 1);
  assert.equal(cron.getTasks().size, 1);
  const url = `http://127.0.0.1:${server.address().port}`;
  const response = await fetch(`${url}/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'OK', message: 'Server is healthy' });
  const handshake = await fetch(`${url}/socket.io/?EIO=4&transport=polling`);
  assert.match(await handshake.text(), /^0\{"sid":/);
  assert.equal(io.engine.clientsCount, 1);

  for (const signal of ['SIGTERM', 'SIGTERM', 'SIGINT', 'SIGINT']) {
    assert.equal(app.runtime.emit(signal, signal), true);
  }
  await done;
  assert.equal(io.engine.clientsCount, 0);
  assert.equal(app.stopPublisher.mock.callCount(), 1);
  assert.equal(app.errors.mock.callCount(), 0);
  app.assertClosed(0);
});

test('HTTP and Socket.IO enforce the same origins, including preflight and handshake', async (t) => {
  const app = setup(t);
  const done = app.start();
  const server = await app.ready;
  const url = `http://127.0.0.1:${server.address().port}`;
  const polling = '/socket.io/?EIO=4&transport=polling';
  const requests = [['/health', 'GET'], ['/api/auth/login', 'OPTIONS'], [polling, 'GET']];
  for (const origin of ['http://localhost:5173', 'https://school.example']) {
    for (const [path, method] of requests) {
      const response = await fetch(url + path, { method, headers: { origin } });
      assert.equal(response.status, method === 'OPTIONS' ? 204 : 200);
      assert.equal(response.headers.get('access-control-allow-origin'), origin);
      assert.equal(response.headers.get('access-control-allow-credentials'), 'true');
      await response.text();
    }
  }

  for (const origin of ['https://school.example.evil.test', 'null', 'http://localhost:51730']) {
    for (const [path, method] of requests) {
      const response = await fetch(url + path, { method, headers: { origin } });
      assert.equal(response.status, 403);
      assert.equal(response.headers.has('access-control-allow-origin'), false);
      assert.equal(response.headers.has('access-control-allow-credentials'), false);
      await response.text();
    }
  }
  assert.equal(sockets.getIO().engine.clientsCount, 2);
  app.runtime.emit('SIGTERM', 'SIGTERM');
  await done;
  app.assertClosed(0);
});

test('legacy and v1 routes still require authentication and health failures stay generic', async (t) => {
  const app = setup(t);
  const done = app.start();
  const server = await app.ready;
  const url = `http://127.0.0.1:${server.address().port}`;
  for (const prefix of ['/api', '/api/v1']) {
    for (const route of ['/auth/me', '/notifications']) {
      const response = await fetch(url + prefix + route);
      assert.equal(response.status, 401);
      assert.equal((await response.json()).errorCode, 'AUTHENTICATION_ERROR');
    }
  }
  app.query.mock.mockImplementation(async () => { throw new Error('internal DB details'); });
  const response = await fetch(`${url}/health`);
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { status: 'ERROR', message: 'Service unavailable' });
  app.runtime.emit('SIGTERM', 'SIGTERM');
  await done;
  app.assertClosed(0);
});

test('shutdown drains an in-flight HTTP request before closing Redis and Prisma', async (t) => {
  const app = setup(t);
  const done = app.start();
  const server = await app.ready;
  let finishQuery;
  const started = new Promise((resolve) => {
    app.query.mock.mockImplementation(() => new Promise((finish) => {
      finishQuery = finish;
      resolve();
    }));
  });
  const response = fetch(`http://127.0.0.1:${server.address().port}/health`, {
    headers: { connection: 'close' },
  });
  await started;
  app.runtime.emit('SIGTERM', 'SIGTERM');
  await new Promise(setImmediate);
  try {
    assert.equal(server.listening, false);
    assert.equal(app.quit.mock.callCount(), 0);
    assert.equal(app.disconnect.mock.callCount(), 0);
  } finally {
    finishQuery([]);
  }
  assert.equal((await response).status, 200);
  await done;
  app.assertClosed(0);
});

test('SIGINT stops a ready server and releases its port for another listener', async (t) => {
  const app = setup(t);
  const done = app.start();
  const server = await app.ready;
  const { port } = server.address();
  app.runtime.emit('SIGINT', 'SIGINT');
  await done;
  app.assertClosed(0);

  const replacement = net.createServer();
  t.after(() => replacement.close());
  replacement.listen(port);
  await once(replacement, 'listening');
});

test('signals during connection wait for it to settle and skip listening', async (t) => {
  const app = setup(t);
  let connected;
  app.connect.mock.mockImplementation(() => new Promise(resolve => { connected = resolve; }));
  const done = app.start();
  app.runtime.emit('SIGINT', 'SIGINT');
  app.runtime.emit('SIGINT', 'SIGINT');
  assert.equal(app.disconnect.mock.callCount(), 0);
  assert.equal(app.quit.mock.callCount(), 0);
  connected();
  await done;
  assert.equal(sockets.initSocket.mock.callCount(), 0);
  assert.equal(app.schedule.mock.callCount(), 0);
  app.assertClosed(0);
});

for (const [step, code] of [['connect', 'ECONNREFUSED'], ['query', 'P1001']]) {
  test(`database ${step} failure disconnects both clients without starting traffic`, async (t) => {
    const app = setup(t);
    const exit = t.mock.method(process, 'exit', () => { throw new Error('Unexpected process.exit'); });
    app[step].mock.mockImplementation(async () => {
      throw Object.assign(new Error('Database unavailable'), { code });
    });
    await app.start();
    assert.equal(exit.mock.callCount(), 0);
    assert.equal(sockets.initSocket.mock.callCount(), 0);
    assert.equal(app.schedule.mock.callCount(), 0);
    assert.equal(app.stopPublisher.mock.callCount(), 0);
    assert.equal(app.errors.mock.callCount(), 1);
    assert.equal(app.errors.mock.calls[0].arguments[0].code, code);
    app.assertClosed(1);
  });
}

test('publisher startup failure closes the attached socket before listen', async (t) => {
  const app = setup(t);
  app.schedule.mock.mockImplementation(() => { throw new Error('Cannot schedule'); });
  await app.start();
  assert.equal(sockets.initSocket.mock.callCount(), 1);
  assert.equal(app.schedule.mock.callCount(), 1);
  assert.equal(app.errors.mock.callCount(), 1);
  app.assertClosed(1);
});

test('startup rollback stops a publisher that scheduled work before throwing', async (t) => {
  const app = setup(t);
  const initialize = publisher.initScheduledCoursePublisher;
  t.mock.method(publisher, 'initScheduledCoursePublisher', () => {
    initialize();
    throw new Error('Publisher failed after scheduling');
  });
  await app.start();
  assert.equal(app.schedule.mock.callCount(), 1);
  assert.equal(app.stopPublisher.mock.callCount(), 1);
  assert.equal(app.schedule.mock.calls[0].result.getStatus(), 'destroyed');
  app.assertClosed(1);
});

test('a failure during socket setup closes the partially initialized instance', async (t) => {
  const app = setup(t);
  const close = t.mock.method(Server.prototype, 'close');
  t.mock.method(Server.prototype, 'use', () => { throw new Error('Socket setup failed'); });
  await app.start();
  assert.equal(close.mock.callCount(), 1);
  assert.equal(app.schedule.mock.callCount(), 0);
  assert.equal(app.errors.mock.callCount(), 1);
  app.assertClosed(1);
});

test('a busy port rolls back every resource and preserves the startup error', async (t) => {
  const blocker = net.createServer().listen(0);
  t.after(() => blocker.close());
  await once(blocker, 'listening');
  const app = setup(t);
  await app.start({ port: blocker.address().port });
  assert.equal(app.schedule.mock.callCount(), 1);
  assert.equal(app.errors.mock.callCount(), 1);
  assert.equal(app.errors.mock.calls[0].arguments[0].err.code, 'EADDRINUSE');
  app.assertClosed(1);
});

test('shutdown waits for a running publish operation before disconnecting Prisma', async (t) => {
  const app = setup(t);
  const done = app.start();
  await app.ready;
  let finish;
  prisma.course.updateMany.mock.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const publish = app.schedule.mock.calls[0].arguments[1];
  const running = publish();
  app.runtime.emit('SIGTERM', 'SIGTERM');
  await new Promise(setImmediate);
  assert.equal(cron.getTasks().size, 0);
  assert.equal(app.disconnect.mock.callCount(), 0);
  assert.equal(app.runtime.emit('SIGTERM', 'SIGTERM'), true);
  // A queued timer callback must not start new work after the task was stopped.
  publish();
  assert.equal(prisma.course.updateMany.mock.callCount(), 1);
  finish({ count: 1 });
  await running;
  await done;
  app.assertClosed(0);
});

test('a socket close failure falls back to HTTP close and still disconnects both clients', async (t) => {
  const app = setup(t);
  const done = app.start();
  await app.ready;
  sockets.getIO().close.mock.mockImplementation(async () => { throw new Error('Socket failed'); });
  app.runtime.emit('SIGINT', 'SIGINT');
  await done;
  assert.equal(app.errors.mock.callCount(), 1);
  app.assertClosed(1);
});

test('Redis quit failure during startup rollback still disconnects Redis and Prisma', async (t) => {
  const app = setup(t);
  const disconnect = t.mock.method(redis, 'disconnect', () => {});
  app.quit.mock.mockImplementation(async () => { throw new Error('Redis quit failed'); });
  await app.start({ port: -1 });
  assert.equal(disconnect.mock.callCount(), 1);
  assert.equal(app.errors.mock.callCount(), 2);
  assert.equal(app.errors.mock.calls[0].arguments[0].err.code, 'ERR_SOCKET_BAD_PORT');
  app.assertClosed(1);
});
