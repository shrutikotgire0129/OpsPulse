# Backend Engineering Architecture

## Overview

OpsPulse uses a modular Express 5 API backed by PostgreSQL and Prisma ORM.

The backend is responsible for:

- Authentication and session lifecycle management.
- Organization context and tenant-scoped data access.
- Role-based authorization.
- Business operations and data validation.
- Database transactions and integrity.
- Real-time event publishing through Socket.IO.
- Health monitoring and graceful shutdown.

The application is written in TypeScript and uses Zod for runtime input and environment validation.

## Backend Structure

The backend follows a modular architecture.

| Path | Responsibility |
|---|---|
| `src/config` | Environment configuration and validation |
| `src/lib` | Shared infrastructure, Prisma client, and HTTP utilities |
| `src/middleware` | Authentication, authorization, request context, validation, and error handling |
| `src/modules` | Domain-specific routes, controllers, schemas, services, and types |
| `src/services` | Shared application services |
| `src/sockets` | Socket.IO initialization, authentication, and event publishing |
| `src/utils` | Reusable utilities |
| `src/app.ts` | Express application and middleware registration |
| `src/server.ts` | HTTP server startup and shutdown lifecycle |

Business modules separate HTTP concerns from application logic:

- Routes define endpoint registration and middleware composition.
- Controllers handle HTTP requests and responses.
- Schemas define and validate input contracts.
- Services implement business operations.
- Types define application-level contracts.

## Environment Configuration

Environment variables are validated centrally in `src/config/env.ts` using Zod.

| Variable | Purpose | Default |
|---|---|---|
| `DATABASE_URL` | PostgreSQL connection URL | Required |
| `API_PORT` | Backend HTTP listening port | `4000` |
| `FRONTEND_URL` | Allowed frontend origin | `http://localhost:3000` |
| `NODE_ENV` | Application environment | `development` |

`DATABASE_URL` must use a PostgreSQL connection URL.

Invalid environment configuration is reported during startup, and the application fails rather than starting with invalid configuration.

Use `backend/.env.example` as the configuration reference. Do not commit secrets or place credentials in source code.

## Startup, Health, and Shutdown

The HTTP server starts from `src/server.ts`.

The application creates a Node.js HTTP server using the Express application and attaches the Socket.IO server to that HTTP server.

The backend listens on `API_PORT`, which defaults to `4000`.

### Health Endpoints

| Endpoint | Purpose |
|---|---|
| `GET /api/v1/health` | Process-level health response |
| `GET /api/v1/health/ready` | Readiness check that verifies database connectivity |

The readiness endpoint returns HTTP 200 when the database is available and HTTP 503 when the service is not ready.

### Graceful Shutdown

The backend handles SIGINT and SIGTERM signals.

The shutdown lifecycle:

1. Prevents duplicate shutdown execution.
2. Starts a 10-second force-close timeout for the HTTP server.
3. Closes the Socket.IO server and associated connections.
4. Disconnects the Prisma Client.
5. Sets a non-zero process exit code if shutdown encounters an error.

The force-close timeout protects HTTP server shutdown from remaining open indefinitely. It should not be interpreted as a timeout covering the entire Prisma disconnection process.

## Middleware and Request Lifecycle

The Express application registers middleware and routes in a deliberate order:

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

Origin validation helps protect cookie-authenticated state-changing requests against cross-origin request forgery.

## Authentication and Session Management

OpsPulse uses cookie-based session authentication.

### Session Creation

- Login verifies user credentials.
- Passwords are handled using Argon2.
- A cryptographically random session token is generated.
- The raw token is returned through an HttpOnly browser cookie.
- The database stores the SHA-256 hash of the session token rather than the raw token.

### Session Cookie

The session cookie is named `opspulse_session`.

Its configuration includes:

- `HttpOnly` to prevent direct JavaScript access.
- Root path `/`.
- `Secure` in production.
- `SameSite=None` in production and `SameSite=Lax` outside production.
- An expiration matching the session expiration time.

### Session Validation and Logout

Authenticated requests are validated against persisted session data.

Logout revokes the session, disconnects sockets associated with that session, and clears the browser cookie.

This ensures that logout affects both HTTP authentication and active real-time connections.

## Organization Context and Authorization

OpsPulse supports organization-scoped access to business data.

The authenticated user selects an organization through the `X-Organization-Id` request header.

The backend resolves the requested organization against the user's membership rather than trusting organization ownership information supplied in request bodies.

Supported roles:

- `OWNER`
- `ADMIN`
- `MANAGER`
- `ANALYST`
- `MEMBER`

Authorization is enforced on the backend using role- and permission-based checks.

The frontend may hide controls based on permissions, but backend authorization remains the security boundary.

Tenant-owned database operations must be scoped to the resolved organization context to prevent cross-organization data access.

## API Contracts and Validation

Successful API responses use a consistent response envelope containing:

- `success`
- `data`
- `meta`, including the request ID when available.

Zod schemas validate request bodies, query parameters, and route parameters before controller logic runs.

Validated query and parameter values are made available through `res.locals.validatedRequest`.

The inspected request schemas use strict object validation to reject unknown fields. They also enforce field constraints, bounded pagination, and domain-specific validation rules.

Monetary and precision-sensitive quantity inputs are generally represented as decimal strings to avoid JavaScript floating-point precision issues.

The central error handler normalizes:

- Application errors.
- Zod validation errors.
- Malformed JSON.
- Oversized JSON request bodies.
- Unexpected server errors.

Validation failures return HTTP 400 with structured issue details. Malformed JSON returns HTTP 400, and oversized request bodies return HTTP 413.

Unexpected errors return a generic HTTP 500 response. Internal stack traces and exception details are not exposed in production responses.

## Database and Prisma

OpsPulse uses PostgreSQL with Prisma ORM.

The application uses a shared Prisma Client instance configured with the PostgreSQL driver adapter.

| Path | Responsibility |
|---|---|
| `prisma/schema.prisma` | Database models, enums, relations, indexes, and constraints |
| `prisma.config.ts` | Prisma CLI and migration configuration |
| `prisma/migrations` | Version-controlled database migrations |

### Data Integrity

Database access must remain organization-scoped for tenant-owned records.

Use database constraints, indexes, and appropriate relations to maintain data integrity and support common query patterns.

### Transactions and Concurrency

Use Prisma transactions when multiple database operations must succeed or fail together.

Critical inventory, payment, and refund balance operations use row-level locks to serialize competing updates and protect against conflicting writes.

### Financial Precision

Use Prisma Decimal for monetary and precision-sensitive calculations.

Avoid JavaScript floating-point arithmetic for financial totals.

## Real-Time Architecture

OpsPulse uses Socket.IO attached to the backend's Node.js HTTP server.

The real-time layer supports organization-scoped operational updates without requiring users to refresh the application manually.

### Connection Authentication

Socket.IO connections use the existing session cookie.

During the handshake, the server:

1. Validates the request origin against the configured frontend origin.
2. Reads the requested organization ID from the Socket.IO authentication payload.
3. Extracts the session token from the browser cookie.
4. Hashes the token and looks up the corresponding database session.
5. Rejects revoked, expired, or inactive-user sessions.
6. Verifies the user's membership in the requested organization.
7. Rejects connections to inactive organizations.
8. Stores the authenticated socket identity.

Unauthenticated or unauthorized connections are rejected.

### Organization and Session Rooms

After successful authentication, each socket joins two server-managed rooms:

- `organization:<organizationId>` — receives events scoped to the selected organization.
- `session:<sessionId>` — supports disconnecting every socket associated with a session.

Clients cannot select arbitrary room membership through client-emitted events.

### Supported Events

| Event | Trigger |
|---|---|
| `order:created` | An order is created |
| `order:updated` | An order is updated |
| `inventory:adjusted` | An inventory adjustment is recorded |

The backend publishes these events to the corresponding organization room.

The frontend listens for supported events and invalidates relevant TanStack Query caches so affected data can refresh.

### Connection Revalidation

Socket identities are revalidated against persisted session and organization membership data every 60 seconds by default.

During revalidation, the backend verifies that:

- The original session still exists and has not been revoked.
- The session has not expired.
- The associated user remains active.
- The user still has membership in the selected organization.
- The organization remains active.

If validation fails or the database check encounters an error, the socket is forcibly disconnected.

A separate expiration timer disconnects the socket when its original session expires, even if the next periodic revalidation has not yet occurred.

Both timers are cleared when the socket disconnects.

### Session-Based Disconnection

The backend maintains a session room for each authenticated session.

When a user logs out, `disconnectSessionSockets` disconnects all sockets associated with that session. This prevents an existing real-time connection from remaining active after logout.

### Server Lifecycle

The Socket.IO server is initialized once and attached to the backend HTTP server.

During application shutdown, the Socket.IO server is closed before the Prisma Client is disconnected.

This keeps the real-time connection lifecycle integrated with the backend server lifecycle.
