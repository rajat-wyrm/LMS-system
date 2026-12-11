const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const { prisma } = require('./config/db');
const logger = require('./utils/logger');

let io = null;
let socketClosePromise = null;

// Mirrors the CORS allow-list used by the REST API in src/app.js
const allowedOrigins = [
  'http://localhost:3000',
  'http://localhost:3001',
  'http://localhost:8080',
  'http://localhost:8081',
  'http://localhost:8082',
  'http://localhost:5173',
  'http://localhost:5174',
  process.env.CLIENT_URL,
].filter(Boolean);

const userRoom = (userId) => `user:${userId}`;
const roleRoom = (role) => `role:${role}`;

/**
 * Attach Socket.IO to the existing HTTP server. Call this once from server.js
 * before the server starts listening.
 */
const initSocket = (httpServer) => {
  if (!httpServer || typeof httpServer.on !== 'function') {
    throw new TypeError('A valid HTTP server is required to initialize Socket.IO.');
  }
  if (io || socketClosePromise) {
    throw new Error('Socket.IO is already initialized or closing.');
  }

  io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        callback(new Error('Origin not allowed by Socket.IO CORS policy.'));
      },
      credentials: true,
    },
  });

  // Authenticate every socket connection with the same JWT issued by /auth/login
  io.use(async (socket, next) => {
    const authorization = socket.handshake.headers?.authorization;
    const bearerToken = typeof authorization === 'string'
      ? authorization.match(/^Bearer\s+(.+)$/i)?.[1]
      : undefined;
    try {
      const token = socket.handshake.auth?.token || bearerToken;

      if (typeof token !== 'string' || !token.trim()) {
        return next(new Error('Authentication required'));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      if (!decoded || typeof decoded !== 'object' || decoded.id == null) {
        return next(new Error('Invalid or expired token'));
      }

      let user;
      try {
        user = await prisma.user.findUnique({
          where: { id: decoded.id },
          select: { id: true, role: true, name: true },
        });
      } catch (err) {
        logger.error({ err }, 'Socket.IO authentication lookup failed.');
        return next(new Error('Authentication service unavailable'));
      }

      if (!user) return next(new Error('User not found'));

      socket.user = user;
    } catch (err) {
      return next(new Error('Invalid or expired token'));
    }

    return next();
  });

  io.on('connection', (socket) => {
    const { id: userId, role } = socket.user;

    // Every notification for this user is delivered to their private room only
    socket.join(userRoom(userId));
    if (role) socket.join(roleRoom(role));

    logger.info(`[socket] user ${userId} connected (${socket.id})`);

    socket.on('disconnect', (reason) => {
      logger.info(`[socket] user ${userId} disconnected (${reason})`);
    });
  });

  return io;
};

const closeSocket = () => {
  if (socketClosePromise) return socketClosePromise;
  if (!io) return Promise.resolve();

  const socketServer = io;
  io = null;
  socketClosePromise = new Promise((resolve, reject) => {
    try {
      socketServer.close((err) => {
        if (err && err.code !== 'ERR_SERVER_NOT_RUNNING') {
          reject(err);
          return;
        }
        resolve();
      });
    } catch (err) {
      reject(err);
    }
  }).finally(() => {
    socketClosePromise = null;
  });

  return socketClosePromise;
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
  closeSocket,
  getIO,
  emitToUser,
  emitToUsers,
  emitToRole,
  emitToAll,
};
