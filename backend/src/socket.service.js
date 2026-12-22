const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const { prisma } = require('./config/db');
const logger = require('./utils/logger');

let io = null;

// Mirrors the CORS allow-list used by the REST API in src/app.js (BUG-10).
const allowedOrigins = [
  "http://localhost:3000",
  "http://localhost:3001",
  "http://localhost:8080",
  "http://localhost:8081",
  "http://localhost:8082",
  "http://localhost:5173",
  "http://localhost:5174",
  ...(process.env.CORS_ALLOWED_ORIGINS || "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean),
  ...(process.env.CLIENT_URL ? [process.env.CLIENT_URL.trim()] : []),
].filter((origin, index, arr) => arr.indexOf(origin) === index);

const corsOriginValidator = (origin, callback) => {
  if (!origin) {
    return callback(null, false);
  }
  if (allowedOrigins.includes(origin)) {
    return callback(null, true);
  }
  return callback(new Error('Not allowed by CORS'));
};

const userRoom = (userId) => `user:${userId}`;
const roleRoom = (role) => `role:${role}`;

const initSocket = (httpServer) => {
  io = new Server(httpServer, {
    cors: {
      origin: corsOriginValidator,
      credentials: true,
      methods: ['GET', 'POST'],
    },
  });

  io.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        socket.handshake.headers?.authorization?.split(' ')[1];

      if (!token) {
        return next(new Error('Authentication required'));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      const user = await prisma.user.findUnique({
        where: { id: decoded.id },
        select: { id: true, role: true, name: true },
      });

      if (!user) {
        return next(new Error('User not found'));
      }

      socket.user = user;
      next();
    } catch (err) {
      next(new Error('Invalid or expired token'));
    }
  });

  io.on('connection', (socket) => {
    const { id: userId, role } = socket.user;

    socket.join(userRoom(userId));
    if (role) socket.join(roleRoom(role));

    logger.info(`[socket] user ${userId} connected (${socket.id})`);

    socket.on('disconnect', (reason) => {
      logger.info(`[socket] user ${userId} disconnected (${reason})`);
    });
  });

  return io;
};

const getIO = () => {
  if (!io) {
    throw new Error('Socket.IO has not been initialized. Call initSocket(httpServer) first.');
  }
  return io;
};

const emitToUser = (userId, event, payload) => {
  if (!io || !userId) return;
  io.to(userRoom(userId)).emit(event, payload);
};

const emitToUsers = (userIds, event, payload) => {
  if (!io || !userIds?.length) return;
  io.to(userIds.map(userRoom)).emit(event, payload);
};

const emitToRole = (role, event, payload) => {
  if (!io || !role) return;
  io.to(roleRoom(role)).emit(event, payload);
};

const emitToAll = (event, payload) => {
  if (!io) return;
  io.emit(event, payload);
};

module.exports = {
  initSocket,
  getIO,
  emitToUser,
  emitToUsers,
  emitToRole,
  emitToAll,
};
