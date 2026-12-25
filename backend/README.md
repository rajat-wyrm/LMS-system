# LMS backend

Run these commands from the `backend` directory with Node.js 22.12 or newer in the Node 22 series.

```sh
npm ci
npm run dev
```

Open [the health check](http://localhost:5000/health) to check the database and Redis. API documentation is available at [Swagger UI](http://localhost:5000/api-docs/). Press Ctrl+C to stop the server.

## Local development

When `DATABASE_URL`, `PGHOST` and `PGDATABASE` are unset, `npm run dev` starts PGlite on this machine. The database starts empty, uses the Prisma schema on first launch and stores data in `backend/.local/postgres`. Only one process can use that directory at a time. The API listens on the loopback address. The project uses an in-memory Redis mock.

Use `backend/.env.example` as a reference for `backend/.env`. Set a private `JWT_SECRET` to keep sessions valid across restarts. Without one, development mode generates a new signing key each time.

## Existing PostgreSQL

Set `DATABASE_URL` in `backend/.env` to use your PostgreSQL database. The database must already have the LMS schema. Startup checks connectivity and leaves the existing schema and data intact. An unreachable database causes startup to fail.

`npm start` and production mode require PostgreSQL. Configure `JWT_SECRET` before using authentication.

## Tests

Run `npm test` for all backend tests, or `npm run test:lifecycle` for startup and shutdown tests. Database integration tests use isolated PGlite databases.
