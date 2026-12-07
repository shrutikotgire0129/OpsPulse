# OpsPulse — Technical Case Study

## 1. Project Overview

OpsPulse is a full-stack e-commerce operations platform that brings business analytics, product management, inventory tracking, order processing, customer management, and reporting into one application.

The project was designed to demonstrate production-oriented full-stack engineering, with particular attention to authentication, organization-level data isolation, transactional consistency, real-time communication, automated testing, and deployment.

**Live application:** https://opspulse-0nzr.onrender.com

**Repository:** https://github.com/shrutikotgire0129/OpsPulse

## 2. Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | Next.js 16, React 19, TypeScript |
| Styling | Tailwind CSS 4 |
| Data fetching | TanStack Query |
| Backend | Node.js, Express 5, TypeScript |
| Database | PostgreSQL |
| ORM | Prisma |
| Validation | Zod |
| Real-time communication | Socket.IO |
| Testing | Node.js test runner, frontend test tooling |
| Deployment | Render, Docker, Nginx, Supervisor |
| Database hosting | Neon PostgreSQL |

The frontend and backend are maintained as separate applications within a single repository.

## 3. System Architecture

OpsPulse follows a client-server architecture.

The Next.js frontend communicates with the Express API for application data and authentication. Express uses Prisma to access PostgreSQL. Socket.IO provides authenticated real-time communication.

In production, Nginx acts as a reverse proxy:

- Application routes are forwarded to the Next.js server.
- `/api/*` requests are forwarded to Express.
- `/socket.io/*` requests are forwarded to the Socket.IO server.

Supervisor manages the backend, frontend, and Nginx processes within the deployed container.

The deployment startup script applies production database migrations before starting the application processes.

## 4. Engineering Challenge: Organization-Level Data Isolation

### Problem

A multi-organization application must prevent users from accessing records belonging to organizations where they do not have active membership.

Checking only whether a user is authenticated is insufficient. Every protected resource must also be scoped to the selected organization.

### Solution

OpsPulse implements organization-context middleware that:

1. Reads the selected organization from the `X-Organization-Id` request header.
2. Verifies the authenticated user's membership.
3. Checks that the organization and membership are active.
4. Makes the validated organization context available to downstream controllers.

Resource queries are scoped to the organization context rather than trusting organization identifiers supplied in request bodies.

Role-based permissions further restrict operations according to the user's membership role.

Supported roles:

- OWNER
- ADMIN
- MANAGER
- ANALYST
- MEMBER

This separates authentication, organization membership, and authorization into distinct security responsibilities.

## 5. Engineering Challenge: Reliable Inventory Adjustments

### Problem

Concurrent inventory adjustments can produce incorrect stock balances if multiple operations read and update the same inventory record simultaneously.

A simple read-modify-write operation is not sufficient to protect stock consistency.

### Solution

Inventory adjustments use PostgreSQL transactions and row-level locking.

The adjustment workflow:

1. Validates the product and organization relationship.
2. Starts a database transaction.
3. Locks the relevant inventory record.
4. Reads the current stock balance after acquiring the lock.
5. Calculates the new stock quantity.
6. Rejects adjustments that would produce negative stock.
7. Rejects adjustments that would reduce stock below reserved quantities.
8. Updates inventory and creates a stock movement record within the transaction.

This ensures that the stock balance and its movement history remain consistent.

### Result

Inventory changes are protected against conflicting concurrent updates, and each successful adjustment has an associated movement record.

## 6. Engineering Challenge: Trusted Order Calculations

### Problem

Accepting product prices and calculated order totals directly from the frontend would allow manipulated client data to affect financial records.

### Solution

The order creation service uses trusted product and customer records from PostgreSQL.

The frontend supplies product identifiers, quantities, discounts, tax amounts, and shipping information. The backend retrieves the corresponding product data and calculates the financial totals.

The service validates:

- Product ownership and active status.
- Customer ownership and active status.
- Currency consistency with the organization.
- Discount amounts against gross line amounts.
- Monetary precision and valid decimal values.

Order records and their line items are created inside a database transaction.

### Important implementation boundary

Order creation does not automatically reserve inventory. Inventory adjustment and order creation are separate workflows in the current implementation.

## 7. Engineering Challenge: Idempotent Payment and Refund Requests

### Problem

Payment and refund requests may be retried because of network failures or repeated client submissions. Without idempotency, retries can create duplicate records or reserve more balance than intended.

### Solution

OpsPulse implements organization-scoped idempotency keys and request fingerprints.

Payment creation:

- Locks the relevant order row.
- Calculates captured amounts and active payment reservations.
- Checks the remaining payable balance.
- Creates a pending payment reservation with a 15-minute expiry.
- Rechecks idempotency within the transaction.

Refund creation:

- Locks the payment row.
- Calculates confirmed refunds and active refund reservations.
- Validates the remaining refundable balance.
- Creates a pending refund request.
- Rechecks idempotency within the transaction.

Reusing an idempotency key with different request data produces a conflict response.

### Current implementation boundary

The current API creates pending payment and refund records. It does not expose a payment-provider webhook endpoint or provider-signature verification flow. Provider-confirmed success and refund processing are not presented as completed functionality.

Razorpay is the currently supported provider identifier.

## 8. Engineering Challenge: Authenticated Real-Time Updates

### Problem

Traditional request-response communication requires users to refresh or refetch data to see changes made by other users.

A multi-organization operations dashboard needs updates without compromising session security or organization isolation.

### Solution

OpsPulse uses Socket.IO with authenticated session validation.

During the handshake, the server:

1. Reads the `opspulse_session` cookie.
2. Resolves the persisted session.
3. Validates the user and session state.
4. Checks organization membership and organization status.
5. Associates the socket with organization and session rooms.

Supported events:

- `order:created`
- `order:updated`
- `inventory:adjusted`

The server publishes events to the relevant organization room.

The frontend listens for these events and invalidates the corresponding TanStack Query cache entries.

Session and membership state are revalidated periodically, with a 60-second revalidation interval. Logout also disconnects sockets associated with the revoked session.

### Result

Authorized users receive organization-scoped updates while session revocation and membership changes are enforced by the server.

## 9. Frontend Data Architecture

### Problem

Managing server data independently across multiple pages can lead to duplicated requests, inconsistent views, and difficult cache invalidation.

### Solution

OpsPulse uses TanStack Query to centralize server-state management.

Dedicated hooks encapsulate API operations for:

- Products
- Customers
- Categories
- Inventory
- Orders
- Dashboard analytics
- Reports

The API client provides shared handling for:

- Credentials and session cookies.
- Organization headers.
- Structured API errors.
- Unauthorized responses.
- JSON requests and file downloads.

Query cache invalidation keeps affected views synchronized after mutations and real-time events.

Global search uses debounced input and searches supported business record categories, directing users to the relevant management pages.

## 10. Authentication and Security

Security is implemented across the API, database access, and real-time connection layers.

Key controls include:

- Argon2 password hashing.
- HTTP-only session cookies.
- Persisted sessions with expiration and revocation.
- Organization membership validation.
- Role-based permissions.
- Zod request validation.
- Request-origin validation.
- Credentialed CORS configuration.
- Helmet security headers.
- Request body size limits.
- Organization-scoped Socket.IO authorization.

The backend remains responsible for authorization and validation; frontend controls are not treated as security boundaries.

## 11. Testing and Quality Assurance

Testing was incorporated throughout backend and frontend development.

The project includes:

- Backend unit and integration tests.
- PostgreSQL-backed integration tests.
- Authentication and authorization tests.
- Organization-isolation tests.
- Inventory and order workflow tests.
- Real-time connection and event-isolation tests.
- Frontend API and hook tests.
- Linting, TypeScript checks, and production builds.

Integration tests use a dedicated `opspulse_test` database. A database-name safety guard helps prevent accidental execution against development or production databases.

The real-time integration suite verifies authenticated connections, membership restrictions, organization isolation, logout disconnection, and rejection of revoked sessions.

## 12. Deployment Engineering

### Challenge

The application contains separate frontend, backend, and real-time services. Production deployment needs to route requests correctly while maintaining a manageable deployment configuration.

### Solution

OpsPulse uses a single-origin deployment on Render.

The container includes:

- Next.js frontend.
- Express and Socket.IO backend.
- Nginx reverse proxy.
- Supervisor process management.

Nginx routes requests to the appropriate internal service. Supervisor manages process startup and restart behavior.

The startup script:

1. Sets production environment defaults.
2. Validates required environment variables.
3. Applies Prisma production migrations.
4. Generates the Nginx configuration.
5. Starts the supervised processes.

Post-deployment verification included frontend availability, API readiness, database connectivity, session persistence, and real-time updates across separate browser sessions.

## 13. Engineering Decisions and Trade-offs

| Decision | Reason |
|---|---|
| PostgreSQL transactions and row locks | Protect concurrent inventory, order, and payment operations |
| Organization-context middleware | Centralize organization membership validation |
| TanStack Query | Standardize server-state fetching and cache invalidation |
| Socket.IO | Support authenticated real-time updates |
| HTTP-only session cookies | Keep session credentials outside frontend JavaScript access |
| Nginx reverse proxy | Serve frontend and API through one production origin |
| Dedicated integration database | Reduce the risk of test data affecting other environments |
| Zod schemas | Validate request data at API boundaries |

These decisions prioritize data integrity, security, maintainability, and predictable application behavior.

## 14. Current Limitations and Future Improvements

The current implementation establishes the core operational workflows, but several areas can be extended.

Potential improvements include:

- Complete payment-provider webhook handling and signature verification.
- Automated inventory reservation and release tied to order lifecycle transitions.
- More advanced order status transition rules.
- Expanded reporting and analytics.
- Additional end-to-end browser tests.
- Monitoring, structured production metrics, and alerting.
- Further performance optimization as data volume increases.

These are future improvements, not claims about functionality already implemented.

## 15. Conclusion

OpsPulse demonstrates the engineering of a multi-organization e-commerce operations platform, extending beyond basic CRUD functionality.

The project brings together transactional database operations, secure session management, role-based authorization, real-time event delivery, structured frontend data management, automated testing, and cloud deployment.

The most significant engineering focus was ensuring that business operations remain secure and consistent across organizations, concurrent requests, and real-time application sessions.

**Live Demo:** https://opspulse-0nzr.onrender.com

**Source Code:** https://github.com/shrutikotgire0129/OpsPulse
