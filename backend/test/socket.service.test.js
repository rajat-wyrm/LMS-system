const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const {
  initSocket,
  closeSocket,
  getIO,
  corsOriginValidator,
} = require('../src/socket.service');

test('corsOriginValidator allows allowlisted and same-origin requests and rejects unknown origins', () => {
  corsOriginValidator(undefined, (err, allowed) => {
    assert.equal(err, null);
    assert.equal(allowed, true);
  });

  corsOriginValidator('http://localhost:3000', (err, allowed) => {
    assert.equal(err, null);
    assert.equal(allowed, true);
  });

  corsOriginValidator('https://evil-untrusted-origin.example', (err, allowed) => {
    assert.ok(err instanceof Error);
    assert.match(err.message, /Not allowed by CORS/);
    assert.equal(allowed, undefined);
  });
});

test('initSocket and closeSocket manage Socket.IO server lifecycle cleanly', async () => {
  const server = http.createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  const ioInstance = initSocket(server);
  assert.ok(ioInstance);
  assert.equal(getIO(), ioInstance);

  await closeSocket();
  assert.throws(() => getIO(), /Socket\.IO has not been initialized/);

  if (server.listening) {
    await new Promise((resolve) => server.close(resolve));
  }
});
