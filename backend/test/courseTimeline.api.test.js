const test = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const jwt = require("jsonwebtoken");

// Prevent app.js from starting background cron jobs during tests.
process.env.NODE_ENV = "test";

const app = require("../src/app");
const { prisma } = require("../src/config/db");

const users = {
  "instructor-1": {
    id: "instructor-1",
    name: "Instructor One",
    email: "instructor1@example.com",
    role: "instructor",
  },
  "admin-1": {
    id: "admin-1",
    name: "Admin",
    email: "admin@example.com",
    role: "admin",
  },
  "learner-1": {
    id: "learner-1",
    name: "Learner",
    email: "learner@example.com",
    role: "user",
  },
};

function tokenFor(userId) {
  return jwt.sign({ id: userId }, process.env.JWT_SECRET, {
    expiresIn: "5m",
  });
}

test("Course timeline and analytics HTTP API authorization", async (t) => {
  assert.ok(process.env.JWT_SECRET, "JWT_SECRET must be configured for tests");

  const originalUserFindUnique = prisma.user.findUnique;
  const originalCourseFindFirst = prisma.course.findFirst;
  const originalCourseFindMany = prisma.course.findMany;
  const originalActivityFindMany = prisma.courseActivity.findMany;

  let timelineQuery;
  let activityQueryCalled;
  let analyticsQuery;

  try {
    prisma.user.findUnique = async ({ where }) => users[where.id] ?? null;

    const courseOwners = {
      "course-1": "instructor-1",
      "course-2": "instructor-2",
    };

    prisma.course.findFirst = async (query) => {
      timelineQuery = query;

      const courseOwner = courseOwners[query.where.id];

      if (!courseOwner) {
        return null;
      }

      if (
        query.where.instructorId &&
        query.where.instructorId !== courseOwner
      ) {
        return null;
      }

      return { id: query.where.id };
    };

    prisma.courseActivity.findMany = async (query) => {
      activityQueryCalled = true;
      return [];
    };

    prisma.course.findMany = async (query) => {
      analyticsQuery = query;
      return [];
    };

    await t.test("instructor can access their own timeline over HTTP", async () => {
      timelineQuery = null;
      activityQueryCalled = false;

      const response = await request(app)
        .get("/api/v1/courses/course-1/timeline")
        .set("Authorization", `Bearer ${tokenFor("instructor-1")}`);

      assert.equal(response.status, 200);
      assert.equal(response.body.success, true);
      assert.equal(timelineQuery.where.instructorId, "instructor-1");
      assert.equal(activityQueryCalled, true);
    });

    await t.test("instructor cannot access another instructor's timeline", async () => {
      timelineQuery = null;
      activityQueryCalled = false;

      const response = await request(app)
        .get("/api/v1/courses/course-2/timeline")
        .set("Authorization", `Bearer ${tokenFor("instructor-1")}`);

      assert.equal(response.status, 404);
      assert.equal(response.body.success, false);
      assert.equal(timelineQuery.where.instructorId, "instructor-1");
      assert.equal(activityQueryCalled, false);
    });

    await t.test("admin can access any course timeline", async () => {
      timelineQuery = null;
      activityQueryCalled = false;

      const response = await request(app)
        .get("/api/v1/courses/course-2/timeline")
        .set("Authorization", `Bearer ${tokenFor("admin-1")}`);

      assert.equal(response.status, 200);
      assert.equal(response.body.success, true);
      assert.equal(
        Object.hasOwn(timelineQuery.where, "instructorId"),
        false
      );
      assert.equal(activityQueryCalled, true);
    });

    await t.test("learner is rejected from the timeline endpoint", async () => {
      timelineQuery = null;

      const response = await request(app)
        .get("/api/v1/courses/course-1/timeline")
        .set("Authorization", `Bearer ${tokenFor("learner-1")}`);

      assert.equal(response.status, 403);
      assert.equal(response.body.success, false);
      assert.equal(timelineQuery, null);
    });

    await t.test("unauthenticated request is rejected", async () => {
      const response = await request(app)
        .get("/api/v1/courses/course-1/timeline");

      assert.equal(response.status, 401);
      assert.equal(response.body.success, false);
    });

    await t.test("instructor analytics are limited to their own courses", async () => {
      analyticsQuery = null;

      const response = await request(app)
        .get("/api/v1/courses/instructor/course-analytics")
        .set("Authorization", `Bearer ${tokenFor("instructor-1")}`);

      assert.equal(response.status, 200);
      assert.equal(response.body.success, true);
      assert.equal(analyticsQuery.where.instructorId, "instructor-1");
    });

    await t.test("admin analytics are not restricted by instructor ownership", async () => {
      analyticsQuery = null;

      const response = await request(app)
        .get("/api/v1/courses/instructor/course-analytics")
        .set("Authorization", `Bearer ${tokenFor("admin-1")}`);

      assert.equal(response.status, 200);
      assert.equal(response.body.success, true);
      assert.equal(
        Object.hasOwn(analyticsQuery.where, "instructorId"),
        false
      );
    });
  } finally {
    prisma.user.findUnique = originalUserFindUnique;
    prisma.course.findFirst = originalCourseFindFirst;
    prisma.course.findMany = originalCourseFindMany;
    prisma.courseActivity.findMany = originalActivityFindMany;
  }
});
