# Backend startup and shutdown

Run commands from `backend/`. Set `DATABASE_URL` for PostgreSQL and a private `JWT_SECRET` in `.env`. The example file uses `PORT=5001`. With no `PORT`, the server and Swagger default to `5000`. Set the frontend API URL to the same port.

`npm start` and `npm run dev` both run `server.js`. The server checks PostgreSQL with `SELECT 1` before listening. It never applies migrations. HTTP and Socket.IO accept the [local development origins](src/config/cors.js), `CLIENT_URL`, and requests without an Origin header.

## BUG-01 verification

These commands work without a running database. The [lifecycle tests](test/server.test.js) use real HTTP, Socket.IO and cron with stubbed database calls. They cover startup failures, repeated signals, in-flight work, port reuse, CORS and cleanup.

```sh
npm ci
npx prisma validate
npm run test:lifecycle
```

For the full suite, point `DATABASE_URL` at a **disposable PostgreSQL database**. Ensure `DIRECT_URL` is unset or points to the same test database. The lesson progress tests create and delete records. Run `npx prisma db push` only on an empty test database to prepare the fixture, then run `npm test`.

### Results on 2026-12-26

Tests ran on Windows with Node.js 22.19.0, npm 10.9.3, Prisma 7.8.0 and PostgreSQL 16.16. Installation used `PUPPETEER_SKIP_DOWNLOAD=true`. Redis used the project's existing `ioredis-mock`.

| Check | Result |
| --- | --- |
| Clean install, Prisma Client generation and schema validation | Passed |
| `npm run test:lifecycle` | 20 passed, 0 failed, 0 skipped |
| `npm test` including lifecycle tests | 78 passed, 0 failed, 0 skipped |
| Real listeners, default and example configuration | Bound to 5000 and 5001 |
| Server processes with repeated SIGINT and SIGTERM events simulated in Node | Exit 0, each resource closed once, no PostgreSQL sessions left |
| Occupied port and unreachable database | Exit 1, initialized resources closed once |
| REST and direct WebSocket checks | Allowed the configured origin and rejected an unlisted origin even with a valid socket token |
| Legacy and v1 API checks | Registration, login, profile, courses, notifications, enrollment and lesson completion passed. Progress persisted across restart. |

### Schema compatibility

The base schema at `9dbacb3` declares three enums twice. The retained definitions include all values, including `removed` and `resolved`. The enrollment selector matches the [existing unique index](prisma/migrations/20260524162003_init/migration.sql#L73). No migration files changed.

A separate test database used the base schema with duplicate declarations removed and the original enrollment index applied. `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code` returned 0 with no differences. Six pre-existing rows, including a completed enrollment, removed review and resolved report, were unchanged after restart.

On fresh databases, **`npx prisma migrate deploy` failed on both the base and the PR** with P3018. Migration `20260803192744_add_audit_logs` attempts to add `Course.duration` again after `20260731063334_add_user_bio_avatar_status`. The full suite used the disposable schema fixture described above.
