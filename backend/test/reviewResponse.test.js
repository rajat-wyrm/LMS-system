const test = require("node:test");
const assert = require("node:assert");
const express = require("express");

// Fake database, so the test needs no Prisma
let status = "approved";
const db = {
  review: {
      findUnique: async () => ({ status, course: { instructorId: "owner" } }),
          update: async () => ({}),
            },
            };
            db.prisma = db;
            const dbPath = require.resolve("../src/config/db");
            require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: db };

            const router = require("../src/routes/v1/review.routes");
            const controller = require("../src/controllers/review.controller");
            const { authorize } = require("../src/middlewares/auth.middleware");

            async function call(fn, id, response = "Thanks") {
              let code;
                const req = { params: { reviewId: "1" }, body: { response }, user: { id, role: "instructor" } };
                  const res = { status: (c) => ((code = c), res), json: () => res };
                    await fn(req, res, (e) => (code = e.statusCode || e.message));
                      return code;
                      }

                      for (const method of ["POST", "DELETE"]) {
                        test(`${method} rejects logged-out users`, async () => {
                            const app = express();
                                app.use("/reviews", router);
                                    app.use((err, req, res, next) => res.status(err.statusCode || 500).end());
                                        const server = app.listen(0);
                                            try {
                                                  const url = `http://127.0.0.1:${server.address().port}/reviews/1/response`;
                                                        assert.strictEqual((await fetch(url, { method })).status, 401);
                                                            } finally {
                                                                  server.close();
                                                                      }
                                                                        });
                                                                        }

                                                                        test("students are rejected", () => {
                                                                          let error;
                                                                            authorize("instructor", "admin")({ user: { role: "student" } }, {}, (e) => (error = e));
                                                                              assert.strictEqual(error.statusCode, 403);
                                                                              });

                                                                              test("only the course owner can respond or delete", async () => {
                                                                                for (const fn of [controller.respondToReview, controller.deleteReviewResponse]) {
                                                                                    assert.strictEqual(await call(fn, "other"), 403);
                                                                                        assert.strictEqual(await call(fn, "owner"), 200);
                                                                                          }
                                                                                          });

                                                                                          test("invalid responses are rejected", async () => {
                                                                                            assert.strictEqual(await call(controller.respondToReview, "owner", "   "), 400);
                                                                                              status = "pending";
                                                                                                assert.strictEqual(await call(controller.respondToReview, "owner"), 400);
                                                                                                });