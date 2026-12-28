const test = require("node:test");
const assert = require("node:assert/strict");

const { getCourseTimeline } = require("../src/controllers/courses.controller");
const { authorize } = require("../src/middlewares/auth.middleware");
const { prisma } = require("../src/config/db");

function createResponse() {
  return {
    statusCode: null,
    body: null,

    status(code) {
      this.statusCode = code;
      return this;
    },

    json(data) {
      this.body = data;
      return this;
    },
  };
}

test("Course timeline authorization", async (t) => {
  const originalFindFirst = prisma.course.findFirst;
  const originalFindMany = prisma.courseActivity.findMany;

  try {
    await t.test("instructor can access their own course timeline", async () => {
      let receivedQuery;

      prisma.course.findFirst = async (query) => {
        receivedQuery = query;
        return { id: "course-1" };
      };

      prisma.courseActivity.findMany = async () => [];

      const req = {
        params: { id: "course-1" },
        user: { id: "instructor-1", role: "instructor" },
      };

      const res = createResponse();

      await getCourseTimeline(req, res, assert.fail);

      assert.equal(res.statusCode, 200);
      assert.equal(res.body.success, true);
      assert.equal(receivedQuery.where.instructorId, "instructor-1");
    });

    await t.test(
      "instructor cannot access another instructor's course timeline",
      async () => {
        let receivedQuery;

        prisma.course.findFirst = async (query) => {
          receivedQuery = query;
          return null;
        };

        let activityQueryCalled = false;
        prisma.courseActivity.findMany = async () => {
          activityQueryCalled = true;
          return [];
        };

        const req = {
          params: { id: "course-2" },
          user: { id: "instructor-1", role: "instructor" },
        };

        const res = createResponse();

        await getCourseTimeline(req, res, assert.fail);

        assert.equal(res.statusCode, 404);
        assert.equal(res.body.success, false);
        assert.equal(receivedQuery.where.instructorId, "instructor-1");
        assert.equal(activityQueryCalled, false);
      }
    );

    await t.test("admin can access any course timeline", async () => {
      let receivedQuery;

      prisma.course.findFirst = async (query) => {
        receivedQuery = query;
        return { id: "course-2" };
      };

      prisma.courseActivity.findMany = async () => [];

      const req = {
        params: { id: "course-2" },
        user: { id: "admin-1", role: "admin" },
      };

      const res = createResponse();

      await getCourseTimeline(req, res, assert.fail);

      assert.equal(res.statusCode, 200);
      assert.equal(res.body.success, true);
      assert.equal(
        Object.hasOwn(receivedQuery.where, "instructorId"),
        false
      );
    });

    await t.test("learner is denied access with 403", async () => {
      const req = {
        user: { id: "learner-1", role: "user" },
      };

      let nextError = null;
      let nextCalled = false;

      const next = (error) => {
        nextCalled = true;
        nextError = error;
      };

      const middleware = authorize("instructor", "admin");

      middleware(req, createResponse(), next);

      assert.equal(nextCalled, true);
      assert.equal(nextError.statusCode, 403);
      assert.equal(nextError.errorCode, "AUTHORIZATION_ERROR");
    });
  } finally {
    prisma.course.findFirst = originalFindFirst;
    prisma.courseActivity.findMany = originalFindMany;
  }
});
