const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const compression = require("compression");
const pinoHttp = require("pino-http");
const path = require("path");

const logger = require("./utils/logger");
const { createPinoHttpOptions } = require("./utils/redactUrl");
const { errorHandler } = require("./middlewares/error.middleware");
const redisClient = require("./services/redis.service");
const { prisma } = require("./config/db");
const { corsOriginValidator } = require("./socket.service");
const requestLogger = require("./middlewares/requestLogger");
const setupSwagger = require("./docs/swagger");

const { initScheduledCoursePublisher } = require("./jobs/coursePublisher");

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
const avatarRoutesV1 = require("./routes/v1/avatarRouter");
const notificationRoutesV1 = require("./notification.routes");

const app = express();

// Initialize Cron Job (skip during tests)
if (process.env.NODE_ENV !== "test") {
  app.locals.coursePublisherTask = initScheduledCoursePublisher();
}

// Swagger Documentation
setupSwagger(app);

// CORS configuration
app.use(
  cors({
    origin: corsOriginValidator,
    credentials: true,
  })
);

// Compression
app.use(compression());

// HTTP Request Logging
app.use(pinoHttp(createPinoHttpOptions(logger)));

// Security
app.use(
  helmet({
    crossOriginResourcePolicy: {
      policy: "cross-origin",
    },
  })
);

// Rate Limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max:
    process.env.NODE_ENV === "production"
      ? parseInt(process.env.RATE_LIMIT_MAX || "300", 10)
      : 5000,
  message: {
    success: false,
    error: "Too many requests from this IP, please try again after 15 minutes",
  },
  standardHeaders: true,
  legacyHeaders: false,
  passOnStoreError: true,
});

app.use("/api", limiter);

// Body parsing
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

app.use(requestLogger);

// Static files
app.use("/uploads", express.static(path.join(__dirname, "../uploads")));

// V1 API Routes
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
app.use("/api/v1/avatar", avatarRoutesV1);
app.use("/api/v1/notifications", notificationRoutesV1);

// Backward Compatibility Routes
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
app.use("/api/avatar", avatarRoutesV1);
app.use("/api/notifications", notificationRoutesV1);

// Root health route
app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "LMS API is running",
  });
});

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

// 404 Handler
app.use((req, res, next) => {
  const AppError = require("./utils/AppError");
  next(new AppError(`Not Found - ${req.originalUrl}`, 404, "RESOURCE_NOT_FOUND"));
});

// Global Error Handler
app.use(errorHandler);

module.exports = app;
