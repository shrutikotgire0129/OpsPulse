# Frontend Engineering Architecture

## Overview

OpsPulse uses Next.js App Router, React, TypeScript, Tailwind CSS, TanStack Query, and Recharts.

The frontend architecture separates application routing, local UI state, server state, authentication, API communication, and real-time updates into reusable components and hooks.

This document describes the frontend engineering patterns established across the project's frontend development phases.

## 1. Application and State Architecture

- Next.js App Router organizes application routes and layouts.
- React manages local component state and interactive UI.
- TanStack Query manages server state, caching, background refetching, and mutations.
- Shared providers initialize application-wide query infrastructure.
- Authentication context manages session and organization state.
- Socket.IO provides organization-scoped real-time event handling.

### Provider Hierarchy

The application initializes its shared providers in the following order:

1. `QueryClientProvider`
2. `AuthProvider`
3. `RealtimeConnection`

The provider implementation is located in `frontend/src/components/providers.tsx`.

A single QueryClient instance is created and retained through React state.

### Query Client Configuration

| Option | Configuration |
|---|---|
| staleTime | 30 seconds |
| gcTime | 5 minutes |
| Query retry | 1 |
| Refetch on window focus | Enabled |
| Mutation retry | Disabled |

Query keys include relevant organization and filter parameters where applicable. Query functions support cancellation through `AbortSignal`.

## 2. API Communication and Error Handling

API communication is centralized in `frontend/src/lib/api.ts`.

The shared API layer provides:

- Consistent request handling and JSON response processing.
- `AbortSignal` support through `apiRequest`.
- Structured `ApiError` instances.
- HTTP status and application error codes.
- Error details and request IDs where available.
- Network and invalid-response error handling.
- Cookie-based session requests using `credentials: "include"`.
- Organization context through the `X-Organization-Id` request header.

The API base URL uses `NEXT_PUBLIC_API_URL` when configured. In development, it falls back to `http://localhost:4000`; in production, it supports same-origin requests.

### Authentication Failure Handling

When a protected API request returns HTTP 401:

- The unauthorized handler is invoked.
- The TanStack Query cache is cleared.
- Authentication state is cleared.
- The application transitions to an unauthenticated state.

Authentication endpoints under `/api/v1/auth/` are excluded from the shared unauthorized handler.

Logout clears cached server state and local authentication state.

### Report Downloads

The API layer also provides `apiDownload()` for downloading generated reports.

It supports organization headers, credentials, response blobs, and filename extraction from the `Content-Disposition` header.

Unlike `apiRequest()`, `apiDownload()` does not currently expose an `AbortSignal` option.

## 3. Authentication and Organization Context

Authentication state is managed by `frontend/src/lib/auth-context.tsx`.

The authentication provider manages:

- Current user information.
- Available organizations.
- Selected organization.
- Authentication status.
- Authentication errors.
- Login and registration operations.
- Logout.
- Session restoration and refresh.
- Organization selection.

The application restores the existing session through `/api/v1/auth/session`.

The selected organization is included in API requests through `X-Organization-Id` and supplied to the Socket.IO connection during initialization.

Organization selection is restricted to organizations returned in the authenticated session.

## 4. Shared Data Management

Reusable components are located in `frontend/src/components/shared/`.

### DataFetchState

Provides consistent loading, error, empty, and retry states with presentation variants.

### DataPagination

Provides reusable pagination controls and accessible navigation semantics.

### useDataFilters

Located in `frontend/src/hooks/use-data-filters.ts`.

Centralizes reusable filtering behavior. Products, Customers, and Inventory use shared filter patterns. Orders retains page-specific filtering where its interaction requirements differ.

## 5. Server-State Hooks

Data access and mutations are organized into dedicated hooks:

- `use-categories.ts`
- `use-customers.ts`
- `use-dashboard-analytics.ts`
- `use-inventory.ts`
- `use-orders.ts`
- `use-products.ts`
- `use-reports.ts`

These hooks encapsulate data queries, API requests, mutations, and relevant cache management.

The frontend also includes tests for selected hooks and API behavior.

## 6. Real-Time Frontend Integration

Real-time connection management is implemented in `frontend/src/components/realtime-connection.tsx`.

The connection is established when:

- Authentication status is `authenticated`.
- A selected organization is available.

The Socket.IO client uses:

- Cookie credentials.
- The selected organization ID in handshake authentication.
- Automatic reconnection.

### Supported Events

| Event | Frontend cache invalidation |
|---|---|
| `order:created` | Orders and dashboard analytics |
| `order:updated` | Orders and dashboard analytics |
| `inventory:adjusted` | Inventory and dashboard analytics |

The frontend invalidates the relevant TanStack Query keys when these events arrive. This causes affected server data to be refreshed through the normal query lifecycle.

Socket event listeners and connections are cleaned up when the component unmounts or the selected organization or authentication state changes.

## 7. Performance Engineering

The frontend uses the following architectural optimizations:

- TanStack Query caching and background refetching.
- Query cancellation through `AbortSignal` where supported.
- Dynamic loading for dashboard chart rendering.
- Next.js Cache Components.
- Next.js Partial Prefetching.
- A stable application-level QueryClient instance.

Next.js configuration enables:

- `cacheComponents: true`
- `partialPrefetching: true`

These are implementation-level optimizations. No specific bundle-size, latency, or runtime improvement is claimed without measurement.

## 8. Accessibility and Interaction Quality

Dialog accessibility behavior is centralized in `frontend/src/hooks/use-dialog-accessibility.ts`.

The hook supports:

- Initial focus management.
- Keyboard focus containment using Tab and Shift+Tab.
- Escape-key handling when closing is permitted.
- Focus restoration when the dialog closes.
- Submission-aware close restrictions through `canClose`.

The pattern is integrated into relevant product, customer, order, inventory, and navigation dialogs.

Additional frontend interaction improvements include:

- Loading and error announcements.
- Accessible pagination navigation.
- Semantic progress indicators.
- Screen-reader labels for interactive controls.
- Form labels and validation feedback.
- Keyboard-accessible reporting controls.

## 9. Frontend Directory Structure

```text
frontend/src/
├── app/
├── components/
│   ├── dashboard/
│   ├── inventory/
│   ├── layout/
│   ├── orders/
│   ├── shared/
│   ├── providers.tsx
│   └── realtime-connection.tsx
├── hooks/
│   ├── use-categories.ts
│   ├── use-customers.ts
│   ├── use-dashboard-analytics.ts
│   ├── use-data-filters.ts
│   ├── use-dialog-accessibility.ts
│   ├── use-inventory.ts
│   ├── use-orders.ts
│   ├── use-products.ts
│   └── use-reports.ts
├── lib/
│   ├── api.ts
│   ├── auth-context.tsx
│   └── dashboard-data.ts
└── test/
```

The structure above highlights the main frontend application areas and shared engineering modules. Test files are also colocated with selected hooks and libraries.

## 10. Frontend Quality Assurance

Frontend quality checks include:

- TypeScript validation.
- ESLint.
- Next.js production builds.
- Tests for API behavior.
- Tests for reusable filtering behavior.
- Tests for reporting hooks.

The frontend test suite is maintained alongside the application code and in the dedicated test directory.

Before submitting frontend changes, run the applicable typecheck, lint, test, and production build commands from the repository root or the frontend package directory.
