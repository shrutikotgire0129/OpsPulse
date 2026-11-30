# Frontend Engineering Architecture

## Overview

OpsPulse uses Next.js App Router, React, TypeScript, Tailwind CSS, TanStack Query, and Recharts.

This document describes the frontend engineering patterns established during Phase 6.

## 1. Application and State Architecture

- Next.js App Router organizes application routes.
- React manages local component state and interactive UI.
- TanStack Query manages server state, caching, background refetching, and mutations.
- Shared providers initialize application-wide query infrastructure.
- Authentication context manages session and organization state.

### Query Client Configuration

- staleTime: 30 seconds
- gcTime: 5 minutes
- retry: 1
- Refetch on window focus: enabled
- Mutation retries: disabled

Query keys include relevant organization and filter parameters. Queries support cancellation through AbortSignal.

## 2. API Communication and Error Handling

API communication is centralized in `frontend/src/lib/api.ts`.

The shared API layer provides:
- Consistent request handling and JSON response processing.
- AbortSignal support.
- Structured API errors.
- HTTP status and application error codes.
- Error details and request IDs where available.
- Network and invalid-response error handling.

### Authentication Failure Handling

When a protected API request returns HTTP 401:
- Cached server state is cleared.
- Authentication state is invalidated.
- The user is redirected to the login page.

Logout also clears the query cache.

## 3. Shared Data Management

Reusable components are located in `frontend/src/components/shared/`.

### DataFetchState

Provides consistent loading, error, empty, and retry states with presentation variants.

### DataPagination

Provides reusable pagination controls and accessible navigation semantics.

### useDataFilters

Located in `frontend/src/hooks/use-data-filters.ts`.

Centralizes reusable filtering behavior. Products, Customers, and Inventory use shared filter patterns. Orders retains page-specific filtering where its interaction requirements differ.

## 4. Server-State Hooks

Data access and mutations are organized into dedicated hooks:

- `use-categories.ts`
- `use-customers.ts`
- `use-dashboard-analytics.ts`
- `use-inventory.ts`
- `use-orders.ts`
- `use-products.ts`

These hooks encapsulate query keys, API requests, mutations, cache updates, and invalidation behavior.

## 5. Performance Engineering

Targeted optimizations include:
- TanStack Query caching.
- Query cancellation.
- Dynamic loading for dashboard chart rendering.
- Next.js Cache Components and Partial Prefetching.
- Stable application-level query infrastructure.

These are architectural optimizations; no specific bundle-size or runtime improvement is claimed without measurement.

## 6. Accessibility and Interaction Quality

Dialog accessibility behavior is centralized in `frontend/src/hooks/use-dialog-accessibility.ts`.

The hook supports:
- Initial focus management.
- Keyboard focus containment.
- Escape-key handling where closing is permitted.
- Focus restoration when dialogs close.
- Submission-aware close restrictions.

The pattern is integrated into relevant product, customer, order, inventory, and navigation dialogs.

Additional improvements include:
- Loading and error announcements.
- Accessible pagination navigation.
- Semantic progress indicators.
- Screen-reader labels for interactive controls.
- Form labels and validation feedback.
- Keyboard-accessible reporting controls.

## 7. Frontend Directory Structure

```text
frontend/src/
├── app/
├── components/
│   ├── inventory/
│   ├── layout/
│   ├── orders/
│   └── shared/
├── hooks/
└── lib/
    ├── api.ts
    └── auth-context.tsx
