# Task Manager Platform

A task management system with REST API and background workers. Designed as a test project that satisfies all C4 distillation criteria.

## Architecture

### Containers (Deployable Units)
- **API Server** (`src/server.ts`, `src/index.ts`) - Express HTTP server exposing REST API
- **Background Worker** (`src/worker.ts`) - RabbitMQ consumer for async job processing

### Users (Personas)
- **API Consumer** - External applications that consume the REST API (role: `consumer`)
- **Admin User** - Administrators with full platform access (role: `admin`)
- **Monitoring System** - Infrastructure tools querying health endpoints

### External Systems
- **PostgreSQL Database** - Primary data store (`src/database/client.ts`)
- **Redis Cache** - Caching layer (`src/cache/redis.ts`)
- **SendGrid Email Service** - Email notifications (`src/notifications/sendgrid.ts`)
- **RabbitMQ Message Broker** - Async job queue (`src/queue/`)
- **Datadog Monitoring** - Logging, APM, metrics (`src/logging/datadog.ts`)

### Components
- `AuthMiddleware` - JWT auth + role-based authorization (`src/auth/middleware.ts`)
- `TaskController` - HTTP request handlers (`src/tasks/controller.ts`)
- `TaskService` - Business logic orchestration (`src/tasks/service.ts`)
- `TaskRepository` - Data access / PostgreSQL queries (`src/tasks/repository.ts`)
- `TaskValidator` - Input validation (`src/tasks/validator.ts`)
- `HealthCheckController` - Liveness/readiness probes (`src/health/controller.ts`)
- `QueuePublisher` - RabbitMQ message publisher (`src/queue/publisher.ts`)
- `QueueConsumer` - RabbitMQ message consumer (`src/queue/consumer.ts`)

## Project Structure

```
src/
  config/index.ts          # Environment configuration
  auth/middleware.ts        # JWT authentication & authorization
  database/client.ts       # PostgreSQL connection pool
  cache/redis.ts           # Redis cache client
  notifications/sendgrid.ts # SendGrid email integration
  logging/datadog.ts       # Datadog APM & logging
  queue/publisher.ts       # RabbitMQ publisher (API Server side)
  queue/consumer.ts        # RabbitMQ consumer (Worker side)
  tasks/model.ts           # Task domain model
  tasks/validator.ts       # Input validation
  tasks/repository.ts      # Data access layer
  tasks/service.ts         # Business logic
  tasks/controller.ts      # HTTP endpoints
  health/controller.ts     # Health check endpoints
  server.ts                # Express app setup (API Server container)
  worker.ts                # Worker entry point (Background Worker container)
  index.ts                 # API Server entry point
```
