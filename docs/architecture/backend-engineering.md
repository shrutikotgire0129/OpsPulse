# Backend Engineering Architecture

## Overview

OpsPulse uses a modular Express API backed by PostgreSQL and Prisma ORM.

## Backend Structure

- `src/config` — environment configuration and validation.
- `src/lib` — shared infrastructure, Prisma client, and HTTP utilities.
- `src/middleware` — request context, authentication, authorization, validation, organization context, and error handling.
- `src/modules` — domain-specific routes, controllers, schemas, services, and types.
- `src/services` — shared application services.
- `src/utils` — reusable utilities.
- `src/app.ts` — Express application and middleware registration.
- `src/server.ts` — HTTP server startup and shutdown lifecycle.

Business modules should keep HTTP concerns in controllers and routes, input contracts in schemas, and domain operations in services.

## Environment Configuration

Environment variables are validated centrally in `src/config/env.ts`.

- `DATABASE_URL` — PostgreSQL connection URL.
- `PORT` — API listening port.
- `FRONTEND_URL` — allowed frontend origin.
- `NODE_ENV` — development, test, or production.

Use `backend/.env.example` as the configuration reference. Do not commit secrets or place credentials in source code.

## Startup, Health, and Shutdown

The server starts from `src/server.ts`.

Health endpoints:

- `GET /api/v1/health` — process-level health response.
- `GET /api/v1/health/ready` — readiness check that verifies database connectivity.

Readiness returns HTTP 200 when the database responds and HTTP 503 when the service is not ready.

The server handles SIGINT and SIGTERM with a bounded graceful-shutdown period. It stops accepting new connections, closes idle connections, force-closes remaining connections after the timeout, and disconnects Prisma.

## Middleware and Request Lifecycle

The application registers middleware in this order:

1. Disable the `X-Powered-By` response header.
2. Attach a request ID and register request logging.
3. Apply Helmet security headers.
4. Configure CORS for the frontend origin with credentials.
5. Parse JSON request bodies with a 1 MB limit.
6. Register health and authentication routes.
7. Validate request origins for protected business routes.
8. Authenticate the session.
9. Resolve the active organization context.
10. Apply module-level authorization.
11. Handle unmatched routes.
12. Handle errors centrally.

State-changing browser requests must provide an Origin matching the configured frontend origin. Safe methods and CORS preflight requests are handled separately.

## Authentication and Authorization

Sessions use cryptographically random tokens. The raw token is stored in the browser cookie; the database stores its SHA-256 hash.

The session cookie is HttpOnly, uses the root path, and has environment-appropriate Secure and SameSite settings.

Authorization is role- and permission-based. Supported roles are OWNER, ADMIN, MANAGER, ANALYST, and MEMBER. Organization context is resolved from the authenticated membership and selected organization header. Clients must not supply trusted organization ownership through request bodies.

## API Contracts and Validation

Successful API responses use a consistent envelope:

- `success`
- `data`
- `meta`, including the request ID when available.

Request schemas use Zod. Body, query, and route parameters are validated before controller logic runs. Validated query and parameter values are made available through `res.locals.validatedRequest`.

The central error handler normalizes application errors, Zod validation errors, malformed JSON, oversized JSON bodies, and unexpected errors.

Unexpected errors return a generic HTTP 500 response. Internal stack traces and exception details are not included in client responses.

## Database and Prisma

The application uses one shared Prisma Client instance configured with the PostgreSQL driver adapter.

- `prisma/schema.prisma` — database models, enums, relations, indexes, and constraints.
- `prisma.config.ts` — Prisma CLI and migration configuration.
- `prisma/migrations` — versioned database migrations.

Database access should remain organization-scoped for tenant-owned records. Use database constraints and indexes to enforce integrity and support common query patterns.

Use Prisma transactions when multiple database operations must succeed or fail together. Critical inventory, payment, and refund balance operations use row-level locks to serialize competing updates.

Use Prisma Decimal for monetary and precision-sensitive quantity calculations. Do not use JavaScript floating-point arithmetic for financial totals.

## Logging and Operational Safety

Request logs are structured JSON and include the request ID, HTTP method, path, status code, and duration. They do not log request bodies, cookies, or authorization headers.

Production error logs omit raw exception messages and stack traces. Development and test environments retain diagnostic detail.

Avoid logging credentials, session tokens, personal data, or payment-sensitive information.

## Testing and Validation

Run commands from the repository root:

```powershell
# Backend unit tests
corepack pnpm --dir .\backend test

# Backend integration tests
Push-Location .\backend
try {
    corepack pnpm test:integration
}
finally {
    Pop-Location
}

# Backend typecheck and production build
corepack pnpm --dir .\backend typecheck
corepack pnpm --dir .\backend build

# Frontend validation
corepack pnpm lint
corepack pnpm typecheck
corepack pnpm build
```

Integration tests require the dedicated `opspulse_test` database. Never point integration tests at a production database.
