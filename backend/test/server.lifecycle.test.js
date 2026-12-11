const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { EventEmitter } = require('node:events');
const { createServerLifecycle, registerShutdownHandlers } = require('../server');
const { initSocket, closeSocket, getIO } = require('../src/socket.service');

const createLogger = () => ({
  info() {},
  error() {},
});

test('Express app imports without startup syntax errors', (t) => {
  const app = require('../src/app');
  const redisClient = require('../src/services/redis.service');

  t.after(() => redisClient.disconnect());
  assert.equal(typeof app, 'function');
});

test('server starts after dependencies connect and shuts all services down once', async () => {
  const calls = [];
  const lifecycle = createServerLifecycle({
    app: (_req, res) => res.end('ready'),
    connectDB: async () => calls.push('database.connect'),
    prisma: {
      async $disconnect() {
        calls.push('database.disconnect');
      },
    },
    initSocket: () => {
      calls.push('socket.init');
      return {};
    },
    closeSocket: async () => calls.push('socket.close'),
    initScheduledCoursePublisher: () => {
      calls.push('publisher.start');
      return {
        async stop() {
          calls.push('publisher.stop');
        },
      };
    },
    redisClient: {
      async quit() {
        calls.push('redis.quit');
      },
    },
    logger: createLogger(),
    port: 0,
  });

  const startup = lifecycle.start();
  assert.equal(lifecycle.start(), startup);
  await startup;

  const server = lifecycle.getServer();
  assert.equal(server.listening, true);
  const address = server.address();
  const response = await fetch(`http://127.0.0.1:${address.port}/`);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'ready');

  const shutdown = lifecycle.shutdown('SIGTERM');
  assert.equal(lifecycle.shutdown('SIGINT'), shutdown);
  await shutdown;

  assert.equal(server.listening, false);
  assert.deepEqual(calls, [
    'database.connect',
    'socket.init',
    'publisher.start',
    'publisher.stop',
    'socket.close',
    'redis.quit',
    'database.disconnect',
  ]);
});

test('shutdown cleans dependencies after database startup fails', async () => {
  const calls = [];
  const lifecycle = createServerLifecycle({
    app: http.createServer(),
    connectDB: async () => {
      throw new Error('database unavailable');
    },
    prisma: {
      async $disconnect() {
        calls.push('database.disconnect');
      },
    },
    initSocket: () => {
      throw new Error('Socket.IO should not initialize');
    },
    closeSocket: async () => calls.push('socket.close'),
    initScheduledCoursePublisher: () => {
      throw new Error('Publisher should not initialize');
    },
    redisClient: {
      async quit() {
        calls.push('redis.quit');
      },
    },
    logger: createLogger(),
    port: 0,
  });

  await assert.rejects(lifecycle.start(), /database unavailable/);
  await lifecycle.shutdown('STARTUP_FAILURE');
  assert.deepEqual(calls, ['redis.quit', 'database.disconnect']);
});

test('closeSocket closes the attached HTTP server and is safe to repeat', async () => {
  const server = http.createServer((_req, res) => res.end('socket service'));
  initSocket(server);

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  assert.doesNotThrow(getIO);

  const closing = closeSocket();
  assert.equal(closeSocket(), closing);
  await closing;

  assert.equal(server.listening, false);
  assert.throws(getIO, /Socket.IO has not been initialized/);

  initSocket(server);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  await closeSocket();
  assert.equal(server.listening, false);
});

test('SIGINT and SIGTERM invoke graceful shutdown handlers safely', async () => {
  const processRef = new EventEmitter();
  const signals = [];
  const unregister = registerShutdownHandlers({
    async shutdown(signal) {
      signals.push(signal);
    },
  }, createLogger(), processRef);

  processRef.emit('SIGINT');
  processRef.emit('SIGTERM');
  await new Promise((resolve) => setImmediate(resolve));

  assert.deepEqual(signals, ['SIGINT', 'SIGTERM']);
  assert.equal(processRef.exitCode, undefined);
  unregister();
  assert.equal(processRef.listenerCount('SIGINT'), 0);
  assert.equal(processRef.listenerCount('SIGTERM'), 0);
});
