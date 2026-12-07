# OpsPulse

### Real-Time Business Analytics & Operations Platform

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Visit%20OpsPulse-7955C8)](https://opspulse-0nzr.onrender.com)
[![Next.js](https://img.shields.io/badge/Next.js-16-black)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-149ECA)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6)](https://www.typescriptlang.org/)
[![PostgreSQL](https://img.shields.io/badge/Database-PostgreSQL-4169E1)](https://www.postgresql.org/)

OpsPulse is a full-stack, multi-organization business analytics and operations platform designed for e-commerce and retail businesses.

It brings business performance monitoring, operational workflows, inventory management, customer records, order processing, and reporting into one workspace. Organization-scoped access control and real-time updates help teams work with consistent operational data.

**Live application:** https://opspulse-0nzr.onrender.com

---

## Table of Contents

- [Overview](#overview)
- [Project Showcase](#project-showcase)
- [Features](#features)
- [Technology Stack](#technology-stack)
- [Architecture](#architecture)
- [Repository Structure](#repository-structure)
- [Getting Started](#getting-started)
- [Environment Configuration](#environment-configuration)
- [Database Setup](#database-setup)
- [Development Commands](#development-commands)
- [Testing and Quality](#testing-and-quality)
- [Deployment](#deployment)
- [Engineering Highlights](#engineering-highlights)
- [Known Demo Limitations](#known-demo-limitations)
- [Documentation](#documentation)

## Overview

OpsPulse provides a centralized workspace for managing and analyzing important business operations.

The application is organized around these operational areas:

- **Dashboard and Analytics:** Monitor business performance and operational metrics.
- **Products and Categories:** Manage product information and product categorization.
- **Customers:** Maintain customer records and customer-related information.
- **Orders:** Manage order workflows and order status changes.
- **Inventory:** Track inventory and record stock adjustments.
- **Payments:** Support payment records and refund-related workflows.
- **Reports:** Generate business reports and export operational data.
- **Real-Time Updates:** Synchronize supported operational changes across connected sessions.

## Project Showcase

**OpsPulse — Real-Time Business Analytics & Operations Platform**

A full-stack e-commerce operations platform built to bring analytics and day-to-day business workflows into one centralized application.

**Project links**

- **Live Demo:** https://opspulse-0nzr.onrender.com
- **Source Code:** https://github.com/shrutikotgire0129/OpsPulse
- **Feature Walkthrough:** [View screenshots and application walkthrough](docs/feature-walkthrough.md)
- **Technical Case Study:** [Explore engineering decisions and implementation](docs/technical-case-study.md)
- **API Reference:** [Explore the REST API](docs/api-reference.md)

**Application preview**

![OpsPulse Analytics Dashboard](docs/screenshots/dashboard.png)

**Key engineering achievements**

- Implemented multi-organization data isolation and backend-enforced role-based access control.
- Built transactional inventory adjustments with PostgreSQL row-level locking.
- Implemented trusted order calculations using database product data.
- Developed idempotent payment and refund request workflows.
- Integrated authenticated, organization-scoped Socket.IO events.
- Deployed the application using Docker, Nginx, Supervisor, Render, and Neon PostgreSQL.

**Development focus:** Full-stack engineering, API design, database transactions, authentication, authorization, real-time systems, automated testing, and deployment.

## Features

### Business Analytics

- Dashboard with business performance indicators.
- Revenue, order, customer, and conversion metrics.
- Analytics endpoints and date-based reporting.
- Reporting and export capabilities.

### Operational Management

- Product and category management.
- Customer management.
- Order creation and status management.
- Inventory tracking and stock adjustments.
- Payment and refund workflows.

### Authentication and Multi-Tenancy

- User registration and login.
- Secure session-based authentication.
- Organization-scoped data access.
- Role-based authorization.
- Organization membership validation.

Supported organization roles:

| Role | Description |
|---|---|
| OWNER | Organization ownership |
| ADMIN | Administrative access |
| MANAGER | Operational management with permission restrictions |
| ANALYST | Analytics-oriented access |
| MEMBER | Standard organization membership |

Authorization is enforced by the backend rather than relying only on frontend visibility.

### Real-Time System

Socket.IO provides organization-scoped operational events.

Supported event categories include:

- Order creation.
- Order updates.
- Inventory adjustments.

The frontend uses real-time events to invalidate relevant cached queries and refresh affected data.

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | Next.js 16, React 19, TypeScript |
| Styling | Tailwind CSS 4, shadcn/ui |
| Data Management | TanStack Query, TanStack Table |
| Visualization | Recharts |
| Backend | Node.js, Express 5, TypeScript |
| Database | PostgreSQL |
| ORM | Prisma 7 |
| Validation | Zod |
| Authentication | Secure cookie-based sessions, Argon2 |
| Real-Time Communication | Socket.IO |
| Testing | Node.js Test Runner, Vitest, Testing Library |
| Deployment | Docker, Render, Nginx, Supervisor |
| Database Hosting | Neon PostgreSQL |

## Architecture

OpsPulse is structured as two main applications:

1. **Frontend:** Next.js application responsible for the user interface, navigation, data presentation, and client-side interactions.
2. **Backend:** Express API responsible for authentication, authorization, business logic, validation, database operations, and real-time event publishing.

PostgreSQL stores application data. Prisma provides database access and migration management.

### Deployment Architecture

The deployed application uses a single-origin Docker service:

- Nginx acts as the reverse proxy.
- `/api/*` requests are forwarded to the Express backend.
- `/socket.io/*` requests are forwarded to the Socket.IO server.
- Other application requests are forwarded to Next.js.
- Supervisor manages the application processes.
- Database migrations are applied during container startup.

This architecture keeps the frontend, API, and real-time connection under the same public application origin.

## Repository Structure

```text
ops_pulse/
├── backend/
│   ├── prisma/
│   │   ├── migrations/
│   │   └── schema.prisma
│   ├── src/
│   │   ├── config/
│   │   ├── lib/
│   │   ├── middleware/
│   │   ├── modules/
│   │   ├── services/
│   │   └── sockets/
│   ├── tests/
│   └── .env.example
│
├── frontend/
│   └── src/
│       ├── app/
│       ├── components/
│       ├── hooks/
│       └── lib/
│
├── deployment/
│   ├── nginx.conf.template
│   ├── start-container.sh
│   └── supervisord.conf
│
├── docs/
│   └── architecture/
│       ├── backend-engineering.md
│       └── frontend-engineering.md
│
├── Dockerfile
├── render.yaml
├── package.json
├── pnpm-lock.yaml
└── README.md
```

## Getting Started

### Prerequisites

Install the following:

- Node.js 24
- Corepack
- pnpm 12.21.0
- PostgreSQL

### 1. Clone the repository

```bash
git clone https://github.com/shrutikotgire0129/OpsPulse.git
cd OpsPulse
```

### 2. Enable the package manager

```bash
corepack enable
corepack pnpm install
```

### 3. Configure backend environment variables

Create a local environment file:

```powershell
Copy-Item .\backend\.env.example .\backend\.env
```

Update `backend/.env` with your local PostgreSQL connection details.

### 4. Generate the Prisma Client

```bash
corepack pnpm --dir .\backend db:generate
```

### 5. Apply database migrations

For a local development database:

```bash
corepack pnpm --dir .\backend db:migrate
```

### 6. Start the applications

Open two PowerShell terminals from the repository root.

Terminal 1 — Backend:

```powershell
corepack pnpm dev:backend
```

Terminal 2 — Frontend:

```powershell
corepack pnpm dev:frontend
```

Open:

- Frontend: http://localhost:3000
- Backend health: http://localhost:4000/api/v1/health
- Backend readiness: http://localhost:4000/api/v1/health/ready

## Environment Configuration

The backend uses centralized environment validation.

| Variable | Purpose | Local Example |
|---|---|---|
| `DATABASE_URL` | PostgreSQL connection | `postgresql://...` |
| `API_PORT` | Backend HTTP port | `4000` |
| `FRONTEND_URL` | Allowed frontend origin | `http://localhost:3000` |
| `NODE_ENV` | Application environment | `development` |

Use `backend/.env.example` as the configuration reference.

Do not commit `.env` files, database credentials, session tokens, or other secrets.

In production, configure the environment variables through the hosting provider.

## Database Setup

OpsPulse uses PostgreSQL with Prisma migrations.

For local development, configure `DATABASE_URL` in `backend/.env`, then run:

```powershell
corepack pnpm --dir .\backend db:generate
corepack pnpm --dir .\backend db:migrate
```

To apply existing migrations in a deployment environment:

```powershell
corepack pnpm --dir .\backend db:deploy
```

Never use a production database for integration tests.

## Development Commands

Run these commands from the repository root.

| Task | Command |
|---|---|
| Start frontend | `corepack pnpm dev:frontend` |
| Start backend | `corepack pnpm dev:backend` |
| Build all packages | `corepack pnpm build` |
| Type-check all packages | `corepack pnpm typecheck` |
| Lint all packages | `corepack pnpm lint` |

## Testing and Quality

OpsPulse includes backend unit tests, PostgreSQL integration tests, and frontend tests.

### Backend Unit Tests

```powershell
corepack pnpm --dir .\backend test
```

### Frontend Tests

```powershell
corepack pnpm --dir .\frontend test
```

### Backend Integration Tests

Integration tests require a dedicated PostgreSQL test database named `opspulse_test`.

From the repository root:

```powershell
Push-Location .\backend
corepack pnpm test:integration
Pop-Location
```

Never point integration tests at your development or production database.

Before submitting changes, run the relevant type-check, lint, build, and test commands.

## Deployment

The production deployment configuration is included in the repository:

- `Dockerfile` — builds the application container.
- `render.yaml` — Render service configuration.
- `deployment/nginx.conf.template` — Nginx reverse-proxy configuration.
- `deployment/supervisord.conf` — process management.
- `deployment/start-container.sh` — startup and migration process.

The production application is hosted on Render, with Neon PostgreSQL providing the database.

**Live application:** https://opspulse-0nzr.onrender.com

Production environment variables must be configured through the hosting provider. Never commit production credentials or secrets.

## Engineering Highlights

- Multi-organization data isolation and membership-aware authorization.
- Backend-enforced role-based access control.
- Secure cookie-based sessions with hashed session tokens stored in the database.
- Validated API inputs and centralized error handling.
- Transactional database operations for important business workflows.
- Organization-scoped Socket.IO events.
- Real-time frontend query invalidation.
- Health and readiness endpoints for deployment monitoring.
- Automated unit, integration, and frontend tests.
- Single-origin deployment using Nginx as a reverse proxy.

## Known Demo Limitations

OpsPulse is deployed using the Render free web-service tier. The service may spin down after inactivity, resulting in a cold start when the next request arrives.

The free-tier environment also has limited compute resources. The application may therefore respond more slowly during startup or under heavier workloads.

The application database is hosted separately on Neon PostgreSQL. The web service's local filesystem should not be treated as persistent storage.

## Documentation

Additional engineering documentation:

- [Backend Engineering](docs/architecture/backend-engineering.md)
- [Frontend Engineering](docs/architecture/frontend-engineering.md)
