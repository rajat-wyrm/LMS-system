const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const request = require('supertest');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret';

const { prisma } = require('../src/config/db');
const { errorHandler } = require('../src/middlewares/error.middleware');
const notificationRoutes = require('../src/notification.routes');
const adminRoutes = require('../src/routes/v1/admin.routes');

const buildTestApp = () => {
  const app = express();
  app.use(express.json());
  app.use('/api/v1/notifications', notificationRoutes);
  app.use('/api/v1/admin', adminRoutes);
  app.use(errorHandler);
  return app;
};

const signToken = (id, role) => jwt.sign({ id, role }, process.env.JWT_SECRET, { expiresIn: '1h' });

test('Notification endpoints security, ownership, unread counts, and broadcast authorization', async (t) => {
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
    prisma.notification.update = origNotifUpdate;
    prisma.notification.updateMany = origNotifUpdateMany;
    prisma.notification.createMany = origNotifCreateMany;
    prisma.notification.groupBy = origNotifGroupBy;
  });

  const app = buildTestApp();
  const user1Token = signToken('user-1', 'user');
  const instToken = signToken('inst-1', 'instructor');
  const adminToken = signToken('admin-1', 'admin');

  await t.test('rejects unauthenticated requests across all notification endpoints', async () => {
    const checks = [
      request(app).get('/api/v1/notifications'),
      request(app).get('/api/v1/notifications/unread-count'),
      request(app).patch('/api/v1/notifications/read-all'),
      request(app).patch('/api/v1/notifications/notif-1/read'),
      request(app).post('/api/v1/notifications/broadcast').send({ title: 'Hi', message: 'All' }),
      request(app).post('/api/v1/admin/notifications/broadcast').send({ title: 'Hi', message: 'All' }),
    ];
    const responses = await Promise.all(checks);
    for (const res of responses) {
      assert.equal(res.status, 401);
    }
  });

  await t.test('lists only authenticated user notifications sorted newest first', async () => {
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

  await t.test('broadcast requires admin role and validates payload', async () => {
    const learnerRes = await request(app)
      .post('/api/v1/admin/notifications/broadcast')
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ title: 'Test', message: 'Body' });
    assert.equal(learnerRes.status, 403);

    const instructorRes = await request(app)
      .post('/api/v1/notifications/broadcast')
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
});
