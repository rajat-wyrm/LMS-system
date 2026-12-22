
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const compression = require("compression");
const pinoHttp = require("pino-http");
const path = require("path");

const logger = require("./utils/logger");
const { errorHandler } = require("./middlewares/error.middleware");
const redisClient = require("./services/redis.service");
const { prisma } = require("./config/db");
const requestLogger = require("./middlewares/requestLogger");

const { initScheduledCoursePublisher } = require("./jobs/coursePublisher");

const app = express();

// Initialize Cron Job
if (process.env.NODE_ENV !== "test") {
  app.locals.coursePublisherTask = initScheduledCoursePublisher();
}

// ============================================================
// Swagger Documentation
// ============================================================

setupSwagger(app);

// ============================================================
// Compression
// ============================================================

app.use(compression());

// ============================================================
// HTTP Request Logging
// ============================================================

app.use(pinoHttp({ logger }));

// ============================================================
// Security
// ============================================================

app.use(helmet());

app.use(
  helmet.crossOriginResourcePolicy({
    policy: "cross-origin",
  })
);

// ============================================================
// Rate Limiting
// ============================================================

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: {
    success: false,
    error: "Too many requests from this IP, please try again after 15 minutes",
  },
  standardHeaders: true,
  legacyHeaders: false,
  passOnStoreError: true,
});

const app = express();

// ============================================================
// CORS  (BUG-10 fix: strict allow-list, shared with Socket.IO)
// ============================================================

// Single source of truth: CORS_ALLOWED_ORIGINS (comma-separated).
// CLIENT_URL is kept for backwards compatibility.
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
  // No Origin header (curl, server-to-server, same-origin): no CORS headers
  // are emitted, but the request is not blocked here.
  if (!origin) {
    return callback(null, false);
  }
  if (allowedOrigins.includes(origin)) {
    return callback(null, true);
  }
  return callback(new Error("Not allowed by CORS"));
};

const corsOptions = {
  origin: corsOriginValidator,
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  maxAge: 600,
};

app.use(cors(corsOptions));
// Use regex /.*/ instead of "*" to support Express v5
app.options(/.*/, cors(corsOptions));

app.use(compression());
app.use(pinoHttp({ logger }));

app.use(
  helmet({
    crossOriginResourcePolicy: {
      policy: "cross-origin",
    },
  })
);

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
});

app.use("/api", limiter);

app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

app.use(require("./middlewares/requestLogger"));

app.use("/uploads", express.static(path.join(__dirname, "../uploads")));

const analyticsRoutes = require("./analytics/analytics.routes");
const auditRoutes = require("./routes/v1/audit.routes");
const tutorRoutesV1 = require("./routes/v1/tutor.routes");
const notificationRoutesV1 = require("./notification.routes");

// ============================================================
// V1 API Routes
// ============================================================

app.use("/api/v1/auth", authRoutesV1);
app.use("/api/v1/courses", courseRoutesV1);
app.use("/api/v1/enrollments", enrollmentRoutesV1);
app.use("/api/v1/users", userRoutesV1);
app.use("/api/v1/admin", adminRoutesV1);
app.use("/api/v1/profile", profileRoutesV1);
app.use("/api/v1/upload", uploadRoutesV1);
app.use("/api/v1/wishlist", wishlistRoutesV1);
app.use("/api/v1/categories", categoryRoutesV1);
app.use("/api/v1/reviews", reviewRoutesV1);
app.use("/api/v1/analytics", analyticsRoutes);
app.use("/api/v1/audit-logs", auditRoutes);
app.use("/api/v1/tutor", tutorRoutesV1);
app.use("/api/v1/notifications", notificationRoutesV1);

// ============================================================
// BACKWARD COMPATIBILITY ROUTES
// ============================================================

app.use("/api/auth", authRoutesV1);
app.use("/api/courses", courseRoutesV1);
app.use("/api/enrollments", enrollmentRoutesV1);
app.use("/api/users", userRoutesV1);
app.use("/api/admin", adminRoutesV1);
app.use("/api/profile", profileRoutesV1);
app.use("/api/upload", uploadRoutesV1);
app.use("/api/wishlist", wishlistRoutesV1);
app.use("/api/categories", categoryRoutesV1);
app.use("/api/reviews", reviewRoutesV1);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/notifications", notificationRoutesV1);

// Legacy notifications endpoint: register exactly once.
app.use("/api/notifications", notificationRoutes);

// Health check
app.get("/health", async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    await redisClient.ping();

    return res.status(200).json({
      status: "OK",
      message: "Server is healthy",
    });
  } catch (error) {
    logger.error(error);

    return res.status(503).json({
      status: "ERROR",
      message: "Service unavailable",
    });
  }
});

// ============================================================
// 404 HANDLER
// ============================================================

app.use((req, res, next) => {
  const AppError = require("./utils/AppError");

  next(
    new AppError(
      `Not Found - ${req.originalUrl}`,
      404,
      "RESOURCE_NOT_FOUND"
    )
  );
});

// Not found handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
  });
});


module.exports = app;


