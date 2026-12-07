# OpsPulse API Reference

This document describes the currently implemented OpsPulse HTTP API, its authentication and organization-context requirements, authorization rules, request validation, pagination, and real-time events.

**Base URL:** `https://opspulse-0nzr.onrender.com`

**API prefix:** `/api/v1`

The API uses JSON for request and response bodies unless an endpoint returns a file export.

---

## Table of Contents

1. [API Conventions](#api-conventions)
2. [Authentication and Session Management](#authentication-and-session-management)
3. [Organization Context](#organization-context)
4. [Authorization and Roles](#authorization-and-roles)
5. [Response Format](#response-format)
6. [Pagination](#pagination)
7. [Endpoints](#endpoints)
   - [Health](#health)
   - [Authentication](#authentication)
   - [Analytics](#analytics)
   - [Categories](#categories)
   - [Customers](#customers)
   - [Inventory](#inventory)
   - [Orders](#orders)
   - [Payments and Refunds](#payments-and-refunds)
   - [Products](#products)
   - [Reports](#reports)
8. [Real-Time Events](#real-time-events)
9. [Error Handling](#error-handling)
10. [Request Validation](#request-validation)
11. [Security Notes](#security-notes)

---

## API Conventions

- API routes are prefixed with `/api/v1`.
- JSON is the standard request and response format.
- Authenticated requests use the `opspulse_session` HTTP-only cookie.
- Business endpoints require an organization context through `X-Organization-Id`.
- Business resources are scoped to the selected organization.
- Request validation is performed using Zod schemas.
- Unknown request properties are rejected by strict request schemas where applicable.
- The server includes a request ID in response metadata when available.

### Content type

For JSON request bodies, send:

`Content-Type: application/json`

### Cross-origin requests

The API is configured to accept requests from the configured frontend origin and supports credentialed requests. Browser clients must include credentials when calling authenticated endpoints.

---

## Authentication and Session Management

OpsPulse uses cookie-based session authentication.

### Session cookie

| Attribute | Behavior |
|---|---|
| Name | `opspulse_session` |
| HttpOnly | Enabled |
| Secure | Enabled in production |
| SameSite | `None` in production; `Lax` otherwise |
| Path | `/` |
| Expiration | Seven-day session lifetime |

The browser should retain and send the cookie automatically. Frontend requests use credentials.

Do not store the session token in application-managed local storage.

### Authentication endpoints

Registration and login are public endpoints. Session retrieval and logout require an authenticated session.

#### Register

`POST /api/v1/auth/register`

Creates a user account and its initial organization.

Request body:

| Field | Type | Validation |
|---|---|---|
| `name` | string | Trimmed; 2–100 characters |
| `email` | string | Valid email; maximum 320 characters; normalized to lowercase |
| `password` | string | 12–128 characters |
| `organizationName` | string | Trimmed; 2–120 characters |

All fields are required. Unknown properties are rejected.

#### Login

`POST /api/v1/auth/login`

Authenticates a user and establishes a session.

Request body:

| Field | Type | Validation |
|---|---|---|
| `email` | string | Valid email; maximum 320 characters; normalized to lowercase |
| `password` | string | 1–128 characters |

Both fields are required.

#### Get current session

`GET /api/v1/auth/session`

Returns the current authenticated session and user context.

Requires a valid session cookie.

#### Logout

`POST /api/v1/auth/logout`

Revokes the current session, disconnects its associated real-time sockets, and clears the session cookie.

Requires authentication.

---

## Organization Context

Business endpoints require the organization selected by the authenticated user.

Send the organization ID in this header:

`X-Organization-Id: <organization-id>`

The backend verifies that:

1. The organization ID is present and valid.
2. The authenticated user has an active membership in that organization.
3. The organization is active.

Relevant errors:

| Condition | HTTP status | Error code |
|---|---:|---|
| Missing organization context | 401 | `ORGANIZATION_CONTEXT_REQUIRED` |
| Invalid organization header | 400 | `INVALID_ORGANIZATION_CONTEXT` |
| User has no membership | 403 | `ORGANIZATION_ACCESS_DENIED` |
| Organization is inactive | 403 | `ORGANIZATION_UNAVAILABLE` |

Organization context is not a substitute for authentication. Both the session and organization membership are validated.

---

## Authorization and Roles

Business endpoints use permission-based authorization.

The following table describes the implemented role permissions.

| Permission area | OWNER | ADMIN | MANAGER | ANALYST | MEMBER |
|---|---|---|---|---|---|
| Categories read/write | Yes | Yes | Yes | Read | Read |
| Products read/write | Yes | Yes | Yes | Read | Read |
| Customers read/write | Yes | Yes | Yes | Read | Read |
| Orders read/write | Yes | Yes | Yes | Read | Read |
| Inventory read/write | Yes | Yes | Yes | Read | Read |
| Analytics read | Yes | Yes | Yes | Yes | No |
| Reports read | Yes | Yes | Yes | Yes | No |
| Payments read | Yes | Yes | Yes | Yes | No |
| Payments manage | Yes | Yes | No | No | No |
| Refunds read | Yes | Yes | Yes | Yes | No |
| Refunds create | Yes | Yes | No | No | No |

`OWNER` and `ADMIN` have all defined permissions.

The permission system also defines `organization:manage` and `members:manage`. These permissions do not imply that organization-management or member-management HTTP endpoints are currently exposed by this API.

---

## Response Format

### Successful response

Successful operations use this structure:

```json
{
  "success": true,
  "data": {},
  "meta": {
    "requestId": "request-id"
  }
}
```

- `success` indicates the operation succeeded.
- `data` contains the endpoint result.
- `meta.requestId` is included when a request ID is available.

The actual contents of `data` depend on the endpoint.

### Error response

Errors use this structure:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed.",
    "details": []
  },
  "meta": {
    "requestId": "request-id"
  }
}
```

`details` is optional and is included when the error provides additional information.

---

## Pagination

Paginated list endpoints use page-based pagination.

Common query parameters:

| Parameter | Type | Default | Constraints |
|---|---|---:|---|
| `page` | integer | `1` | Minimum 1 |
| `limit` | integer | `20` | 1–100 |

Paginated responses include:

```json
{
  "page": 1,
  "limit": 20,
  "total": 125,
  "totalPages": 7,
  "hasNextPage": true,
  "hasPreviousPage": false
}
```

The pagination object is returned as part of the endpoint's `data`.

Individual endpoints may support additional filtering and sorting parameters.

---

# Endpoints

## Health

Health endpoints are public and do not require authentication or organization context.

### Check application health

`GET /api/v1/health`

Provides the application health endpoint.

### Check readiness

`GET /api/v1/health/ready`

Provides the readiness endpoint, including the application's readiness checks.

---

## Authentication

| Method | Endpoint | Authentication |
|---|---|---|
| POST | `/api/v1/auth/register` | Public |
| POST | `/api/v1/auth/login` | Public |
| POST | `/api/v1/auth/logout` | Required |
| GET | `/api/v1/auth/session` | Required |

See [Authentication and Session Management](#authentication-and-session-management) for request fields and session behavior.

---

## Analytics

### Get dashboard analytics

`GET /api/v1/analytics/dashboard`

**Permission:** `analytics:read`

Query parameters:

| Parameter | Type | Default | Allowed values |
|---|---|---|---|
| `range` | string | `30d` | `7d`, `30d`, `90d`, `12m` |
| `startDate` | string | — | Valid `YYYY-MM-DD` date |
| `endDate` | string | — | Valid `YYYY-MM-DD` date |

Custom date ranges must include both `startDate` and `endDate`.

The start date cannot be later than the end date. Dates must be valid calendar dates, not merely strings matching the date format.

---

## Categories

All category endpoints require authentication, organization context, and the permission shown below.

| Method | Endpoint | Permission |
|---|---|---|
| GET | `/api/v1/categories` | `categories:read` |
| GET | `/api/v1/categories/:categoryId` | `categories:read` |
| POST | `/api/v1/categories` | `categories:write` |
| PATCH | `/api/v1/categories/:categoryId` | `categories:write` |
| DELETE | `/api/v1/categories/:categoryId` | `categories:write` |

### List categories

`GET /api/v1/categories`

Query parameters:

| Parameter | Type | Default | Constraints |
|---|---|---|---|
| `page` | integer | `1` | Minimum 1 |
| `limit` | integer | `20` | 1–100 |
| `search` | string | — | 1–120 characters |
| `parentId` | string | — | 1–30 characters |

### Get category

`GET /api/v1/categories/:categoryId`

Path parameter:

- `categoryId`: trimmed string, 1–30 characters.

### Create category

`POST /api/v1/categories`

Request body:

| Field | Type | Required | Constraints |
|---|---|---|---|
| `name` | string | Yes | Trimmed; 2–120 characters |
| `description` | string | No | Trimmed; 1–1,000 characters |
| `parentId` | string | No | 1–30 characters |

### Update category

`PATCH /api/v1/categories/:categoryId`

Accepts one or more of:

- `name`: 2–120 characters after trimming.
- `description`: nullable; when a string, 1–1,000 characters after trimming.
- `parentId`: nullable; when a string, 1–30 characters.

At least one update field is required.

### Delete category

`DELETE /api/v1/categories/:categoryId`

Deletes the specified category, subject to the backend's resource and relationship constraints.

---

## Customers

All customer endpoints require authentication, organization context, and the permission shown below.

| Method | Endpoint | Permission |
|---|---|---|
| GET | `/api/v1/customers` | `customers:read` |
| GET | `/api/v1/customers/:customerId` | `customers:read` |
| POST | `/api/v1/customers` | `customers:write` |
| PATCH | `/api/v1/customers/:customerId` | `customers:write` |
| DELETE | `/api/v1/customers/:customerId` | `customers:write` |

### List customers

`GET /api/v1/customers`

Query parameters:

| Parameter | Type | Default | Constraints |
|---|---|---|---|
| `page` | integer | `1` | Minimum 1 |
| `limit` | integer | `20` | 1–100 |
| `search` | string | — | 1–320 characters |
| `status` | string | — | `ACTIVE`, `ARCHIVED` |
| `sortBy` | string | `createdAt` | `firstName`, `lastName`, `company`, `createdAt`, `updatedAt` |
| `sortOrder` | string | `desc` | `asc`, `desc` |

### Get customer

`GET /api/v1/customers/:customerId`

Path parameter:

- `customerId`: trimmed string, 1–30 characters.

### Create customer

`POST /api/v1/customers`

Request body:

| Field | Type | Required | Constraints |
|---|---|---|---|
| `firstName` | string | Yes | Trimmed; 1–100 characters |
| `lastName` | string | Yes | Trimmed; 1–100 characters |
| `company` | string | No | Trimmed; 1–160 characters |
| `email` | string | No | Valid email; maximum 320 characters; normalized to lowercase |
| `phone` | string | No | Trimmed; 1–30 characters |
| `notes` | string | No | Trimmed; 1–5,000 characters |
| `status` | string | No | `ACTIVE`, `ARCHIVED` |

### Update customer

`PATCH /api/v1/customers/:customerId`

Accepts one or more customer fields from the create request.

`company`, `email`, `phone`, and `notes` can be set to `null` to clear their values. At least one update field is required.

### Delete customer

`DELETE /api/v1/customers/:customerId`

Deletes the specified customer, subject to backend resource and relationship constraints.

---

## Inventory

All inventory endpoints require authentication, organization context, and the permission shown below.

| Method | Endpoint | Permission |
|---|---|---|
| GET | `/api/v1/inventory` | `inventory:read` |
| GET | `/api/v1/inventory/:productId/movements` | `inventory:read` |
| GET | `/api/v1/inventory/:productId` | `inventory:read` |
| POST | `/api/v1/inventory/adjustments` | `inventory:write` |

### List inventory

`GET /api/v1/inventory`

Query parameters:

| Parameter | Type | Default | Constraints |
|---|---|---|---|
| `page` | integer | `1` | Minimum 1 |
| `limit` | integer | `20` | 1–100 |
| `search` | string | — | Maximum 160 characters |
| `stockStatus` | string | — | `IN_STOCK`, `LOW_STOCK`, `OUT_OF_STOCK` |
| `sortBy` | string | `updatedAt` | `name`, `sku`, `onHand`, `available`, `reorderLevel`, `updatedAt` |
| `sortOrder` | string | `desc` | `asc`, `desc` |

### Get inventory item

`GET /api/v1/inventory/:productId`

Path parameter:

- `productId`: trimmed string, 1–30 characters.

### List inventory movements

`GET /api/v1/inventory/:productId/movements`

Path parameter:

- `productId`: trimmed string, 1–30 characters.

Query parameters:

| Parameter | Type | Default | Constraints |
|---|---|---|---|
| `page` | integer | `1` | Minimum 1 |
| `limit` | integer | `20` | 1–100 |
| `type` | string | — | `IN`, `OUT`, `ADJUSTMENT` |
| `sortOrder` | string | `desc` | `asc`, `desc` |

### Create inventory adjustment

`POST /api/v1/inventory/adjustments`

Request body:

| Field | Type | Required | Constraints |
|---|---|---|---|
| `productId` | string | Yes | 1–30 characters |
| `type` | string | Yes | `IN`, `OUT`, `ADJUSTMENT` |
| `quantity` | string | Conditional | Decimal quantity; validation depends on adjustment type |
| `reason` | string | Yes | Trimmed; 2–150 characters |
| `referenceType` | string | No | 1–50 characters |
| `referenceId` | string | No | 1–100 characters |
| `notes` | string | No | Trimmed; 1–5,000 characters |

Decimal quantities support up to four fractional digits. The adjustment delta must be non-zero.

---

## Orders

All order endpoints require authentication, organization context, and `orders:read` or `orders:write`, as applicable.

| Method | Endpoint | Permission |
|---|---|---|
| GET | `/api/v1/orders` | `orders:read` |
| GET | `/api/v1/orders/:orderId` | `orders:read` |
| POST | `/api/v1/orders` | `orders:write` |
| PATCH | `/api/v1/orders/:orderId/status` | `orders:write` |

### List orders

`GET /api/v1/orders`

Query parameters:

| Parameter | Type | Default | Constraints |
|---|---|---|---|
| `page` | integer | `1` | Minimum 1 |
| `limit` | integer | `20` | 1–100 |
| `search` | string | — | Maximum 100 characters |
| `customerId` | string | — | 1–30 characters |
| `status` | string | — | Order status |
| `sortBy` | string | `createdAt` | `orderNumber`, `status`, `grandTotal`, `createdAt`, `updatedAt`, `placedAt` |
| `sortOrder` | string | `desc` | `asc`, `desc` |

### Get order

`GET /api/v1/orders/:orderId`

Path parameter:

- `orderId`: trimmed string, 1–30 characters.

### Create order

`POST /api/v1/orders`

Request body:

| Field | Type | Required | Constraints |
|---|---|---|---|
| `customerId` | string | No | 1–30 characters |
| `items` | array | Yes | 1–100 items; unique product IDs |
| `shippingTotal` | string | No | Non-negative decimal; defaults to `0.0000` |
| `billingAddress` | object | No | Validated address |
| `shippingAddress` | object | No | Validated address |
| `channel` | string | No | 1–100 characters |
| `notes` | string | No | 1–5,000 characters |

Each item contains:

| Field | Type | Required | Constraints |
|---|---|---|---|
| `productId` | string | Yes | 1–30 characters |
| `quantity` | string | Yes | Positive decimal quantity |
| `discountAmount` | string | No | Non-negative decimal; defaults to `0.0000` |
| `taxAmount` | string | No | Non-negative decimal; defaults to `0.0000` |

Money and quantity values are decimal strings supporting up to four fractional digits.

Address objects accept:

- `recipientName`: optional, 1–160 characters.
- `phone`: optional, 1–30 characters.
- `line1`: required, 1–255 characters.
- `line2`: optional, 1–255 characters.
- `city`: required, 1–120 characters.
- `region`: optional, 1–120 characters.
- `postalCode`: required, 1–30 characters.
- `countryCode`: optional, two uppercase letters.

The backend uses trusted product data when calculating order financial totals.

### Update order status

`PATCH /api/v1/orders/:orderId/status`

Request body:

```json
{
  "status": "PROCESSING"
}
```

Allowed status values:

- `DRAFT`
- `PENDING`
- `CONFIRMED`
- `PROCESSING`
- `SHIPPED`
- `DELIVERED`
- `CANCELLED`
- `REFUNDED`

---

## Payments and Refunds

Payment endpoints require authentication, organization context, and the relevant payment or refund permission.

| Method | Endpoint | Permission |
|---|---|---|
| GET | `/api/v1/payments` | `payments:read` |
| POST | `/api/v1/payments` | `payments:manage` |
| GET | `/api/v1/payments/:paymentId` | `payments:read` |
| POST | `/api/v1/payments/:paymentId/refunds` | `refunds:create` |
| GET | `/api/v1/payments/:paymentId/refunds/:refundId` | `refunds:read` |

### Payment and refund lifecycle

- Creating a payment creates a `PENDING` payment and reserves the requested portion of the order balance for 15 minutes.
- Payment creation does not mark a payment as successful. A verified provider event is required to confirm payment success.
- Creating a refund creates a `PENDING` refund request. It does not execute a provider refund or mark the refund as successful.
- Pending and processing refunds reserve part of the remaining refundable balance. Only confirmed refunds update the payment's refunded amount.
- Payment and refund creation support idempotency keys. Reusing a key with different request data returns a conflict.
- The current API does not expose a payment-provider webhook endpoint.

### List payments

`GET /api/v1/payments`

Query parameters:

| Parameter | Type | Default | Constraints |
|---|---|---|---|
| `page` | integer | `1` | Minimum 1 |
| `limit` | integer | `20` | 1–100 |
| `orderId` | string | — | 1–30 characters |
| `status` | string | — | Payment status |
| `method` | string | — | `CARD`, `BANK_TRANSFER`, `UPI`, `NET_BANKING`, `CASH`, `WALLET`, `OTHER` |
| `provider` | string | — | Provider filter |
| `sortBy` | string | `createdAt` | `amount`, `status`, `createdAt`, `updatedAt`, `paidAt` |
| `sortOrder` | string | `desc` | `asc`, `desc` |

Allowed payment status filters:

- `PENDING`
- `PROCESSING`
- `SUCCEEDED`
- `FAILED`
- `CANCELLED`
- `PARTIALLY_REFUNDED`
- `REFUNDED`

### Get payment

`GET /api/v1/payments/:paymentId`

Path parameter:

- `paymentId`: trimmed string, 1–30 characters.

### Create payment

`POST /api/v1/payments`

Requires `payments:manage`.

Request body:

| Field | Type | Required | Constraints |
|---|---|---|---|
| `orderId` | string | Yes | 1–30 characters |
| `amount` | string | Yes | Positive decimal amount |
| `method` | string | Yes | `CARD`, `BANK_TRANSFER`, `UPI`, `NET_BANKING`, `WALLET` |
| `provider` | string | Yes | 2–100 characters; lowercase provider identifier format |
| `idempotencyKey` | string | Yes | 8–255 characters; letters, numbers, `.`, `_`, `:`, `-` |

The creation schema deliberately does not accept `CASH` or `OTHER` as payment methods.

### Create refund

`POST /api/v1/payments/:paymentId/refunds`

Requires `refunds:create`.

Request body:

| Field | Type | Required | Constraints |
|---|---|---|---|
| `amount` | string | Yes | Positive decimal amount |
| `idempotencyKey` | string | Yes | 8–255 characters |
| `reason` | string | No | 1–1,000 characters |

Provider, status, provider reference, and organization ID are not accepted as client-supplied refund fields.

### Get refund

`GET /api/v1/payments/:paymentId/refunds/:refundId`

Requires `refunds:read`.

Path parameters:

- `paymentId`: trimmed string, 1–30 characters.
- `refundId`: trimmed string, 1–30 characters.

---

## Products

All product endpoints require authentication, organization context, and the permission shown below.

| Method | Endpoint | Permission |
|---|---|---|
| GET | `/api/v1/products` | `products:read` |
| GET | `/api/v1/products/:productId` | `products:read` |
| POST | `/api/v1/products` | `products:write` |
| PATCH | `/api/v1/products/:productId` | `products:write` |
| DELETE | `/api/v1/products/:productId` | `products:write` |

### List products

`GET /api/v1/products`

Query parameters:

| Parameter | Type | Default | Constraints |
|---|---|---|---|
| `page` | integer | `1` | Minimum 1 |
| `limit` | integer | `20` | 1–100 |
| `search` | string | — | 1–160 characters |
| `categoryId` | string | — | 1–30 characters |
| `status` | string | — | `DRAFT`, `ACTIVE`, `ARCHIVED` |
| `sortBy` | string | `createdAt` | `name`, `price`, `createdAt`, `updatedAt` |
| `sortOrder` | string | `desc` | `asc`, `desc` |

### Get product

`GET /api/v1/products/:productId`

Path parameter:

- `productId`: trimmed string, 1–30 characters.

### Create product

`POST /api/v1/products`

Request body:

| Field | Type | Required | Constraints |
|---|---|---|---|
| `name` | string | Yes | Trimmed; 2–160 characters |
| `description` | string | No | Trimmed; 1–5,000 characters |
| `sku` | string | No | Trimmed; 1–100 characters |
| `barcode` | string | No | Trimmed; 1–100 characters |
| `price` | string | Yes | Non-negative decimal |
| `cost` | string | No | Non-negative decimal |
| `currencyCode` | string | No | Three uppercase letters |
| `status` | string | No | `DRAFT`, `ACTIVE`, `ARCHIVED` |
| `categoryId` | string | No | 1–30 characters |

Decimal amounts support up to four fractional digits.

### Update product

`PATCH /api/v1/products/:productId`

Accepts one or more fields from the create request.

The following fields are nullable during updates:

- `description`
- `sku`
- `barcode`
- `cost`
- `categoryId`

At least one update field is required.

### Delete product

`DELETE /api/v1/products/:productId`

Deletes the specified product within the current organization.

- Products referenced by existing order history cannot be deleted. The API returns `409 PRODUCT_HAS_ORDER_HISTORY`; archive the product instead.
- Other database relationship conflicts return `409 PRODUCT_RELATION_CONFLICT`.

## Reports

All report endpoints require authentication, organization context, and `reports:read`.

| Method | Endpoint | Permission |
|---|---|---|
| GET | `/api/v1/reports/sales` | `reports:read` |
| GET | `/api/v1/reports/products` | `reports:read` |
| GET | `/api/v1/reports/customers` | `reports:read` |
| GET | `/api/v1/reports/:reportType/export` | `reports:read` |

### Reporting query parameters

The sales, products, and customers report endpoints share the analytics date-range query schema.

| Parameter | Type | Default | Constraints |
|---|---|---|---|
| `range` | string | `30d` | `7d`, `30d`, `90d`, `12m` |
| `startDate` | string | — | Valid `YYYY-MM-DD` date |
| `endDate` | string | — | Valid `YYYY-MM-DD` date |

Custom date ranges require both dates. `startDate` cannot be after `endDate`.

### Export report

`GET /api/v1/reports/:reportType/export`

Path parameter:

| Parameter | Allowed values |
|---|---|
| `reportType` | `sales`, `products`, `customers` |

Query parameters:

| Parameter | Type | Default | Allowed values |
|---|---|---|---|
| `format` | string | `csv` | `csv`, `pdf` |
| `range` | string | `30d` | `7d`, `30d`, `90d`, `12m` |
| `startDate` | string | — | Valid `YYYY-MM-DD` date |
| `endDate` | string | — | Valid `YYYY-MM-DD` date |

The export endpoint returns a downloadable report rather than the standard JSON success envelope.

---

## Real-Time Events

OpsPulse uses Socket.IO for organization-scoped real-time updates.

### Connection

The Socket.IO server is available through the same deployment origin.

The client must:

1. Have a valid authenticated session cookie.
2. Send the selected organization ID in the Socket.IO handshake authentication object.
3. Connect from the configured frontend origin.

Example client configuration:

```ts
const socket = io(API_URL, {
  withCredentials: true,
  reconnection: true,
  auth: {
    organizationId,
  },
});
```

The session cookie is validated against persisted session data. The organization membership and organization status are also checked before the socket joins its rooms.

### Handshake authentication

The handshake requires:

| Field | Type | Constraints |
|---|---|---|
| `organizationId` | string | Non-empty; maximum 128 characters |

The session cookie must contain exactly one valid `opspulse_session` value. The server validates the persisted session, including its revocation and expiration state.

### Organization-scoped rooms

Authenticated sockets join:

- `organization:<organizationId>`
- `session:<sessionId>`

Organization events are emitted to the relevant organization's room. Session rooms support disconnecting all sockets associated with a revoked session.

### Events

| Event | Purpose |
|---|---|
| `order:created` | An order was created |
| `order:updated` | An order was updated |
| `inventory:adjusted` | An inventory adjustment occurred |

Clients can use these events to invalidate or refresh the corresponding cached data.

The frontend currently invalidates:

| Event | Query data invalidated |
|---|---|
| `order:created` | Orders and dashboard analytics |
| `order:updated` | Orders and dashboard analytics |
| `inventory:adjusted` | Inventory and dashboard analytics |

### Session revalidation

The server revalidates socket identities every 60 seconds by default.

Revalidation checks:

- Session existence and revocation state.
- Session expiration.
- User active status.
- Organization membership.
- Organization active status.

Invalid sessions or memberships cause disconnection. Database errors during revalidation also result in disconnection.

A separate expiration timer disconnects sockets when the session expires. These timers are cleared when the socket disconnects.

Logging out revokes the session and disconnects all sockets associated with that session.

---

## Error Handling

The API uses consistent error codes and HTTP status codes.

| HTTP status | Error code | Meaning |
|---:|---|---|
| 400 | `VALIDATION_ERROR` | Request validation failed |
| 400 | `INVALID_JSON` | Request body contains invalid JSON |
| 400 | `INVALID_ORGANIZATION_CONTEXT` | Organization header is invalid |
| 401 | `ORGANIZATION_CONTEXT_REQUIRED` | Organization context is missing |
| 403 | `ORGANIZATION_ACCESS_DENIED` | User lacks organization membership |
| 403 | `ORGANIZATION_UNAVAILABLE` | Organization is inactive |
| 404 | `ROUTE_NOT_FOUND` | No matching route exists |
| 413 | `PAYLOAD_TOO_LARGE` | Request body exceeds the configured limit |
| 500 | `INTERNAL_SERVER_ERROR` | Unexpected server error |

Other application-specific errors may be returned by individual services.

### Validation error details

Zod validation failures return HTTP `400` with code `VALIDATION_ERROR`.

Each issue contains:

| Field | Description |
|---|---|
| `path` | Dot-separated field path |
| `message` | Human-readable validation message |
| `code` | Zod issue code |

Example:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed.",
    "details": [
      {
        "path": "name",
        "message": "Product name must contain at least 2 characters.",
        "code": "too_small"
      }
    ]
  },
  "meta": {
    "requestId": "request-id"
  }
}
```

### Unexpected errors

Unexpected server errors return a generic HTTP `500` response. Internal stack traces are not exposed to production clients.

---

## Request Validation

OpsPulse uses Zod schemas to validate request bodies, query parameters, and path parameters.

Important validation conventions:

- String fields are trimmed where defined by their schemas.
- Email addresses are normalized to lowercase.
- Pagination values are coerced to integers and bounded.
- Monetary values are represented as decimal strings with up to four fractional digits.
- Strict schemas reject unknown properties.
- Update schemas generally require at least one supplied field.
- Nullable update fields can be explicitly cleared where supported.
- Date ranges are validated as real calendar dates and checked for chronological order.

A request must satisfy the endpoint's schema before reaching its business operation.

---

## Security Notes

- Session tokens are delivered through HTTP-only cookies.
- Passwords are handled using Argon2 hashing.
- Authenticated requests are protected by session authentication middleware.
- Business endpoints require organization membership validation.
- Permission middleware enforces role-based access.
- Organization-scoped resources are isolated by organization context.
- Request-origin validation and credentialed CORS are configured at the API boundary.
- Security headers are provided through Helmet.
- JSON request bodies are limited to 1 MB.
- Socket connections are authenticated and periodically revalidated.
- Logout revokes the session and disconnects associated real-time connections.

---

## Related Documentation

- [Backend Engineering Architecture](./architecture/backend-engineering.md)
- [Frontend Engineering Architecture](./architecture/frontend-engineering.md)
- [Project README](../README.md)

---

*This reference documents the currently implemented API surface. Endpoint behavior and request validation should be kept synchronized with the backend route registrations, schemas, controllers, and services as the project evolves.*
