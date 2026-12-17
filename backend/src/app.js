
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

const { initScheduledCoursePublisher } = require("./jobs/coursePublisher");

// Swagger setup: use only if the actual module exists.
// Route imports
const authRoutes = require("./routes/v1/auth.routes");
const coursesRoutes = require("./routes/v1/courses.routes");
const enrollmentRoutes = require("./routes/v1/enrollment.routes");
const usersRoutes = require("./routes/v1/users.routes");
const adminRoutes = require("./routes/v1/admin.routes");
const profileRoutes = require("./routes/v1/profile.routes");
const uploadRoutes = require("./routes/v1/upload.routes");
const wishlistRoutes = require("./routes/v1/wishlist.routes");
const categoriesRoutes = require("./routes/v1/categories.routes");
const reviewRoutes = require("./routes/v1/review.routes");
const analyticsRoutes = require("./analytics/analytics.routes");
const auditRoutes = require("./routes/v1/audit.routes");
const tutorRoutes = require("./routes/v1/tutor.routes");
const notificationRoutes = require("./notification.routes");

const app = express();

// Do not start scheduled jobs during tests.
if (process.env.NODE_ENV !== "test") {
  initScheduledCoursePublisher();
}

// CORS configuration
// Preserve the original main-branch CORS behavior.
const allowedOrigins = [
  "http://localhost:3000",
  "http://localhost:3001",
  "http://localhost:8080",
  "http://localhost:8081",
  "http://localhost:8082",
  "http://localhost:5173",
  "http://localhost:5174",
  process.env.CLIENT_URL,
].filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      return callback(null, true);
    },
    credentials: true,
  })
);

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

// Version 1 API routes
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/courses", coursesRoutes);
app.use("/api/v1/enrollments", enrollmentRoutes);
app.use("/api/v1/users", usersRoutes);
app.use("/api/v1/admin", adminRoutes);
app.use("/api/v1/profile", profileRoutes);
app.use("/api/v1/upload", uploadRoutes);
app.use("/api/v1/wishlist", wishlistRoutes);
app.use("/api/v1/categories", categoriesRoutes);
app.use("/api/v1/reviews", reviewRoutes);
app.use("/api/v1/analytics", analyticsRoutes);
app.use("/api/v1/audit", auditRoutes);
app.use("/api/v1/tutor", tutorRoutes);
app.use("/api/v1/notifications", notificationRoutes);

// Backward-compatible API routes
app.use("/api/auth", authRoutes);
app.use("/api/courses", coursesRoutes);
app.use("/api/enrollments", enrollmentRoutes);
app.use("/api/users", usersRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/upload", uploadRoutes);
app.use("/api/wishlist", wishlistRoutes);
app.use("/api/categories", categoriesRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/analytics", analyticsRoutes);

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

// Root endpoint
app.get("/", (req, res) => {
  res.status(200).json({
    message: "LMS API is running",
  });
});

// Not found handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
  });
});

// Global error handler
app.use(errorHandler);

module.exports = app;

