const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const compression = require("compression");
const pinoHttp = require("pino-http");
const path = require("path");

const logger = require("./utils/logger");
const { errorHandler } = require("./middlewares/error.middleware");
const setupSwagger = require("./docs/swagger");
const redisClient = require("./services/redis.service");
const { prisma } = require("./config/db");
const requestLogger = require("./middlewares/requestLogger");

// Background Cron Jobs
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

app.use("/api", limiter);

// ============================================================
// CORS  (BUG-10 fix: strict allow-list, shared with Socket.IO)
// ============================================================

// Single source of truth: CORS_ALLOWED_ORIGINS (comma-separated).
// CLIENT_URL is kept for backwards compatibility.
const allowedOrigins = [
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

// ============================================================
// Body Parsers
// ============================================================

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ============================================================
// Request Logger
// ============================================================

app.use(requestLogger);

// ============================================================
// Static Uploads
// ============================================================

app.use(
  "/uploads",
  express.static(path.join(__dirname, "../uploads"))
);

// ============================================================
// API V1 ROUTES
// ============================================================

const authRoutesV1 = require("./routes/v1/auth.routes");
const courseRoutesV1 = require("./routes/v1/courses.routes");
const enrollmentRoutesV1 = require("./routes/v1/enrollment.routes");
const userRoutesV1 = require("./routes/v1/users.routes");
const adminRoutesV1 = require("./routes/v1/admin.routes");
const profileRoutesV1 = require("./routes/v1/profile.routes");
const uploadRoutesV1 = require("./routes/v1/upload.routes");
const wishlistRoutesV1 = require("./routes/v1/wishlist.routes");
const categoryRoutesV1 = require("./routes/v1/categories.routes");
const reviewRoutesV1 = require("./routes/v1/review.routes");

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

// ============================================================
// Default Route
// ============================================================

app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Welcome to LMS Backend API",
  });
});

// ============================================================
// Health Check
// ============================================================

app.get("/health", async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;

    const redisStatus = await redisClient.ping();

    res.status(200).json({
      status: "ok",
      db: "ok",
      redis: redisStatus === "PONG" ? "ok" : redisStatus,
    });
  } catch (error) {
    logger.error({ err: error }, "Health check failed");

    res.status(503).json({
      status: "error",
      details: error.message,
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

// ============================================================
// GLOBAL ERROR HANDLER
// ============================================================

app.use(errorHandler);


module.exports = app;


