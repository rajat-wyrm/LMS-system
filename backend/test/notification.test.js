process.env.NODE_ENV = process.env.NODE_ENV || 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const request = require('supertest');
const jwt = require('jsonwebtoken');

const app = require('../src/app');
const { prisma } = require('../src/config/db');
const { initSocket } = require('../src/socket.service');
const notificationService = require('../src/notification.service');

const signToken = (id, role) => jwt.sign({ id, role }, process.env.JWT_SECRET, { expiresIn: '1h' });

// Minimal Engine.IO v4 / Socket.IO v4 polling client using Node's built-in fetch
const connectSocketViaPolling = async (baseUrl, authPayload) => {
  const openRes = await fetch(`${baseUrl}/socket.io/?EIO=4&transport=polling`);
  assert.equal(openRes.status, 200);
  const openBody = await openRes.text();
  const { sid } = JSON.parse(openBody.slice(1));

  const connectPacket = authPayload ? `40${JSON.stringify(authPayload)}` : '40';
  const postRes = await fetch(`${baseUrl}/socket.io/?EIO=4&transport=polling&sid=${sid}`, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
    body: connectPacket,
  });
  assert.equal(postRes.status, 200);

  const pollEvents = async () => {
    const res = await fetch(`${baseUrl}/socket.io/?EIO=4&transport=polling&sid=${sid}`);
    assert.equal(res.status, 200);
    const text = await res.text();
    // Engine.IO batches multiple packets with \x1e (record separator)
    return text.split('\x1e').filter(Boolean);
  };

  const handshakePackets = await pollEvents();
  return { sid, handshakePackets, pollEvents };
};

const parseSocketEvents = (packets) =>
  packets
    .filter((p) => p.startsWith('42'))
    .map((p) => {
      const [event, data] = JSON.parse(p.slice(2));
      return { event, data };
    });

test('Notification endpoints against real app, ownership, unread counts, broadcast, and Socket.IO', async (t) => {
  const users = [
    { id: 'user-1', name: 'Learner One', email: 'u1@example.com', role: 'user' },
    { id: 'user-2', name: 'Learner Two', email: 'u2@example.com', role: 'user' },
    { id: 'inst-1', name: 'Instructor One', email: 'i1@example.com', role: 'instructor' },
    { id: 'admin-1', name: 'Admin One', email: 'a1@example.com', role: 'admin' },
  ];

  let notifications = [
    {
      id: 'notif-1',
      userId: 'user-1',
      title: 'Welcome',
      message: 'First notification',
      category: 'SYSTEM',
      isRead: false,
      isBroadcast: false,
      link: '/dashboard',
      createdAt: new Date('2026-01-01T10:00:00Z'),
      updatedAt: new Date('2026-01-01T10:00:00Z'),
    },
    {
      id: 'notif-2',
      userId: 'user-1',
      title: 'New Course',
      message: 'Second notification',
      category: 'COURSE',
      isRead: false,
      isBroadcast: false,
      link: '/courses/c1',
      createdAt: new Date('2026-01-02T10:00:00Z'),
      updatedAt: new Date('2026-01-02T10:00:00Z'),
    },
    {
      id: 'notif-3',
      userId: 'user-2',
      title: 'Private User 2',
      message: 'Secret for user 2',
      category: 'MESSAGE',
      isRead: false,
      isBroadcast: false,
      link: null,
      createdAt: new Date('2026-01-03T10:00:00Z'),
      updatedAt: new Date('2026-01-03T10:00:00Z'),
    },
  ];

  const origUserFindUnique = prisma.user.findUnique;
  const origUserFindMany = prisma.user.findMany;
  const origNotifFindMany = prisma.notification.findMany;
  const origNotifCount = prisma.notification.count;
  const origNotifFindUnique = prisma.notification.findUnique;
  const origNotifCreate = prisma.notification.create;
  const origNotifUpdate = prisma.notification.update;
  const origNotifUpdateMany = prisma.notification.updateMany;
  const origNotifCreateMany = prisma.notification.createMany;
  const origNotifGroupBy = prisma.notification.groupBy;

  prisma.user.findUnique = async ({ where }) => users.find((u) => u.id === where.id) || null;
  prisma.user.findMany = async ({ where } = {}) => {
    if (where?.role?.in) {
      return users.filter((u) => where.role.in.includes(u.role));
    }
    return users;
  };
  prisma.notification.findMany = async ({ where, orderBy, skip = 0, take = 20 } = {}) => {
    let rows = notifications.filter((n) => (!where?.userId ? true : n.userId === where.userId));
    if (orderBy?.createdAt === 'desc') {
      rows = [...rows].sort((a, b) => b.createdAt - a.createdAt);
    }
    return rows.slice(skip, skip + take);
  };
  prisma.notification.count = async ({ where } = {}) =>
    notifications.filter((n) => {
      if (where?.userId && n.userId !== where.userId) return false;
      if (typeof where?.isRead === 'boolean' && n.isRead !== where.isRead) return false;
      return true;
    }).length;
  prisma.notification.findUnique = async ({ where }) =>
    notifications.find((n) => n.id === where.id) || null;
  prisma.notification.create = async ({ data }) => {
    const item = {
      id: `notif-created-${notifications.length + 1}`,
      ...data,
      isRead: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    notifications.push(item);
    return item;
  };
  prisma.notification.update = async ({ where, data }) => {
    const idx = notifications.findIndex((n) => n.id === where.id);
    if (idx === -1) return null;
    notifications[idx] = { ...notifications[idx], ...data, updatedAt: new Date() };
    return notifications[idx];
  };
  prisma.notification.updateMany = async ({ where, data }) => {
    let count = 0;
    notifications = notifications.map((n) => {
      const matchesUser = !where?.userId || n.userId === where.userId;
      const matchesRead = typeof where?.isRead !== 'boolean' || n.isRead === where.isRead;
      if (matchesUser && matchesRead) {
        count += 1;
        return { ...n, ...data, updatedAt: new Date() };
      }
      return n;
    });
    return { count };
  };
  prisma.notification.createMany = async ({ data }) => {
    const created = data.map((item, idx) => ({
      id: `notif-created-${notifications.length + idx + 1}`,
      ...item,
      isRead: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    }));
    notifications.push(...created);
    return { count: created.length };
  };
  prisma.notification.groupBy = async ({ where }) => {
    const map = new Map();
    for (const n of notifications) {
      if (where?.userId?.in && !where.userId.in.includes(n.userId)) continue;
      if (typeof where?.isRead === 'boolean' && n.isRead !== where.isRead) continue;
      map.set(n.userId, (map.get(n.userId) || 0) + 1);
    }
    return [...map.entries()].map(([userId, count]) => ({ userId, _count: { _all: count } }));
  };

  t.after(() => {
    prisma.user.findUnique = origUserFindUnique;
    prisma.user.findMany = origUserFindMany;
    prisma.notification.findMany = origNotifFindMany;
    prisma.notification.count = origNotifCount;
    prisma.notification.findUnique = origNotifFindUnique;
    prisma.notification.create = origNotifCreate;
    prisma.notification.update = origNotifUpdate;
    prisma.notification.updateMany = origNotifUpdateMany;
    prisma.notification.createMany = origNotifCreateMany;
    prisma.notification.groupBy = origNotifGroupBy;
    app.locals.coursePublisherTask?.stop?.();
  });

  const user1Token = signToken('user-1', 'user');
  const instToken = signToken('inst-1', 'instructor');
  const adminToken = signToken('admin-1', 'admin');

  await t.test('mounts health and notification routes on the real app and rejects unauthenticated requests', async () => {
    const rootRes = await request(app).get('/');
    assert.equal(rootRes.status, 200);
    assert.equal(rootRes.body.success, true);

    const checks = [
      request(app).get('/api/v1/notifications'),
      request(app).get('/api/v1/notifications/unread-count'),
      request(app).patch('/api/v1/notifications/read-all'),
      request(app).patch('/api/v1/notifications/notif-1/read'),
      request(app).get('/api/notifications'),
      request(app).get('/api/notifications/unread-count'),
      request(app).patch('/api/notifications/read-all'),
      request(app).patch('/api/notifications/notif-1/read'),
      request(app).post('/api/v1/admin/notifications/broadcast').send({ title: 'Hi', message: 'All' }),
      request(app).post('/api/admin/notifications/broadcast').send({ title: 'Hi', message: 'All' }),
    ];
    const responses = await Promise.all(checks);
    for (const res of responses) {
      assert.equal(res.status, 401);
    }
  });

  await t.test('does not expose duplicate broadcast routes on /api/v1/notifications/broadcast or /api/notifications/broadcast', async () => {
    const v1Dup = await request(app)
      .post('/api/v1/notifications/broadcast')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'Hi', message: 'All' });
    assert.equal(v1Dup.status, 404);

    const legacyDup = await request(app)
      .post('/api/notifications/broadcast')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'Hi', message: 'All' });
    assert.equal(legacyDup.status, 404);
  });

  await t.test('lists only authenticated user notifications sorted newest first on both /api/v1 and /api', async () => {
    const res = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${user1Token}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.unreadCount, 2);
    assert.deepEqual(
      res.body.data.map((n) => n.id),
      ['notif-2', 'notif-1']
    );
    assert.ok(res.body.data.every((n) => n.userId === 'user-1'));

    const legacyRes = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${user1Token}`);
    assert.equal(legacyRes.status, 200);
    assert.equal(legacyRes.body.unreadCount, 2);
  });

  await t.test('returns empty list and zero unread count for user with no notifications', async () => {
    const res = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${instToken}`);

    assert.equal(res.status, 200);
    assert.deepEqual(res.body.data, []);
    assert.equal(res.body.unreadCount, 0);

    const countRes = await request(app)
      .get('/api/v1/notifications/unread-count')
      .set('Authorization', `Bearer ${instToken}`);
    assert.equal(countRes.status, 200);
    assert.equal(countRes.body.data.unreadCount, 0);
  });

  await t.test('prevents marking another user notification as read and validates IDs', async () => {
    const invalidRes = await request(app)
      .patch('/api/v1/notifications/bad%20id!/read')
      .set('Authorization', `Bearer ${user1Token}`);
    assert.equal(invalidRes.status, 400);

    const missingRes = await request(app)
      .patch('/api/v1/notifications/nonexistent-99/read')
      .set('Authorization', `Bearer ${user1Token}`);
    assert.equal(missingRes.status, 404);

    const crossUserRes = await request(app)
      .patch('/api/v1/notifications/notif-3/read')
      .set('Authorization', `Bearer ${user1Token}`);
    assert.equal(crossUserRes.status, 404);
    assert.equal(notifications.find((n) => n.id === 'notif-3').isRead, false);
  });

  await t.test('marks single notification as read and updates unread count', async () => {
    const res = await request(app)
      .patch('/api/v1/notifications/notif-1/read')
      .set('Authorization', `Bearer ${user1Token}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.data.isRead, true);

    const countRes = await request(app)
      .get('/api/v1/notifications/unread-count')
      .set('Authorization', `Bearer ${user1Token}`);
    assert.equal(countRes.status, 200);
    assert.equal(countRes.body.data.unreadCount, 1);
  });

  await t.test('mark-all-as-read updates only current user notifications', async () => {
    const res = await request(app)
      .patch('/api/v1/notifications/read-all')
      .set('Authorization', `Bearer ${user1Token}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.data.unreadCount, 0);

    assert.equal(notifications.find((n) => n.id === 'notif-2').isRead, true);
    assert.equal(notifications.find((n) => n.id === 'notif-3').isRead, false);

    // Calling again with 0 unread succeeds cleanly
    const secondRes = await request(app)
      .patch('/api/v1/notifications/read-all')
      .set('Authorization', `Bearer ${user1Token}`);
    assert.equal(secondRes.status, 200);
    assert.equal(secondRes.body.data.unreadCount, 0);
  });

  await t.test('broadcast requires admin role and validates payload on /api/v1/admin/notifications/broadcast', async () => {
    const learnerRes = await request(app)
      .post('/api/v1/admin/notifications/broadcast')
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ title: 'Test', message: 'Body' });
    assert.equal(learnerRes.status, 403);

    const instructorRes = await request(app)
      .post('/api/admin/notifications/broadcast')
      .set('Authorization', `Bearer ${instToken}`)
      .send({ title: 'Test', message: 'Body' });
    assert.equal(instructorRes.status, 403);

    const badPayloadRes = await request(app)
      .post('/api/v1/admin/notifications/broadcast')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: '', message: 'Body' });
    assert.equal(badPayloadRes.status, 400);

    const badCategoryRes = await request(app)
      .post('/api/v1/admin/notifications/broadcast')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'Notice', message: 'Body', category: 'INVALID' });
    assert.equal(badCategoryRes.status, 400);

    const badLinkRes = await request(app)
      .post('/api/v1/admin/notifications/broadcast')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'Notice', message: 'Body', link: 'javascript:alert(1)' });
    assert.equal(badLinkRes.status, 400);

    const okRes = await request(app)
      .post('/api/v1/admin/notifications/broadcast')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Maintenance',
        message: 'Downtime tonight',
        category: 'ANNOUNCEMENT',
        roles: ['user'],
      });
    assert.equal(okRes.status, 201);
    assert.equal(okRes.body.success, true);
    assert.equal(okRes.body.data.count, 2);

    const countRes = await request(app)
      .get('/api/v1/notifications/unread-count')
      .set('Authorization', `Bearer ${user1Token}`);
    assert.equal(countRes.body.data.unreadCount, 1);
  });

  await t.test('Socket.IO authenticates JWT connections and emits real-time notification events', async (st) => {
    const httpServer = http.createServer(app);
    const io = initSocket(httpServer);

    await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
    const { port } = httpServer.address();
    const baseUrl = `http://127.0.0.1:${port}`;

    st.after(async () => {
      await new Promise((resolve) => io.close(() => resolve()));
      if (httpServer.listening) {
        await new Promise((resolve) => httpServer.close(() => resolve()));
      }
    });

    // Unauthenticated socket handshake is rejected
    const unauth = await connectSocketViaPolling(baseUrl, null);
    assert.ok(unauth.handshakePackets.some((p) => p.startsWith('44')));

    // Authenticated user-1 and user-2 sockets connect cleanly
    const user1Socket = await connectSocketViaPolling(baseUrl, { token: user1Token });
    assert.ok(user1Socket.handshakePackets.some((p) => p.startsWith('40')));

    const user2Token = signToken('user-2', 'user');
    const user2Socket = await connectSocketViaPolling(baseUrl, { token: user2Token });
    assert.ok(user2Socket.handshakePackets.some((p) => p.startsWith('40')));

    // 1) createNotification emits notification:new + notification:count only to target user room
    const created = await notificationService.createNotification({
      userId: 'user-1',
      title: 'Socket Direct',
      message: 'Real-time notification',
      category: 'COURSE',
      link: '/courses/c1',
    });

    const newEvents = parseSocketEvents(await user1Socket.pollEvents());
    assert.equal(newEvents[0].event, 'notification:new');
    assert.equal(newEvents[0].data.id, created.id);
    assert.equal(newEvents[1].event, 'notification:count');
    assert.equal(newEvents[1].data.unreadCount, 2);

    // Emit a follow-up to user-2 and verify user-2 only received its own notification (not user-1's)
    const user2Notif = await notificationService.createNotification({
      userId: 'user-2',
      title: 'For User 2 Only',
      message: 'Room isolation check',
      category: 'SYSTEM',
    });
    const user2Events = parseSocketEvents(await user2Socket.pollEvents());
    assert.equal(user2Events.length, 2);
    assert.equal(user2Events[0].event, 'notification:new');
    assert.equal(user2Events[0].data.id, user2Notif.id);
    assert.equal(user2Events[1].event, 'notification:count');
    // user-2 already had notif-3 (unread) + earlier broadcast (unread) + user2Notif = 3
    assert.equal(user2Events[1].data.unreadCount, 3);

    // 2) Admin broadcast emits notification:broadcast + updated unread count
    const broadcastRes = await request(app)
      .post('/api/admin/notifications/broadcast')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Live Broadcast',
        message: 'Check updates',
        category: 'SYSTEM',
        roles: ['user'],
      });
    assert.equal(broadcastRes.status, 201);

    const broadcastEvents = parseSocketEvents(await user1Socket.pollEvents());
    assert.equal(broadcastEvents[0].event, 'notification:broadcast');
    assert.equal(broadcastEvents[0].data.title, 'Live Broadcast');
    assert.equal(broadcastEvents[1].event, 'notification:count');
    assert.equal(broadcastEvents[1].data.unreadCount, 3);

    const user2BroadcastEvents = parseSocketEvents(await user2Socket.pollEvents());
    assert.equal(user2BroadcastEvents[0].event, 'notification:broadcast');
    assert.equal(user2BroadcastEvents[0].data.title, 'Live Broadcast');
    assert.equal(user2BroadcastEvents[1].event, 'notification:count');
    assert.equal(user2BroadcastEvents[1].data.unreadCount, 4);

    // 3) Marking read emits notification:read + decremented count
    const markReadRes = await request(app)
      .patch(`/api/notifications/${created.id}/read`)
      .set('Authorization', `Bearer ${user1Token}`);
    assert.equal(markReadRes.status, 200);

    const readEvents = parseSocketEvents(await user1Socket.pollEvents());
    assert.equal(readEvents[0].event, 'notification:read');
    assert.equal(readEvents[0].data.id, created.id);
    assert.equal(readEvents[1].event, 'notification:count');
    assert.equal(readEvents[1].data.unreadCount, 2);

    // 4) Mark all read emits notification:read-all + 0 count
    const markAllRes = await request(app)
      .patch('/api/notifications/read-all')
      .set('Authorization', `Bearer ${user1Token}`);
    assert.equal(markAllRes.status, 200);

    const readAllEvents = parseSocketEvents(await user1Socket.pollEvents());
    assert.equal(readAllEvents[0].event, 'notification:read-all');
    assert.equal(readAllEvents[1].event, 'notification:count');
    assert.equal(readAllEvents[1].data.unreadCount, 0);
  });
});
