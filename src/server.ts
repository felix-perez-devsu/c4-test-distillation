/**
 * API Server
 *
 * The main HTTP server for the Task Manager Platform. This is a **container**
 * (deployable unit) that exposes the REST API consumed by external users.
 *
 * This container hosts the following components:
 * - **TaskController** - Handles task CRUD endpoints
 * - **HealthCheckController** - Handles health/readiness probes
 * - **AuthMiddleware** - Handles JWT authentication and role authorization
 * - **TaskValidator** - Validates incoming request data
 * - **TaskService** - Orchestrates business logic
 * - **TaskRepository** - Manages data persistence
 *
 * Users (personas) who interact with this container:
 * - **API Consumer** - External applications that call the REST API
 * - **Admin User** - Administrators who manage tasks via admin endpoints
 * - **Monitoring System** - Infrastructure tools that call health endpoints
 *
 * External systems this container communicates with:
 * - **PostgreSQL Database** - Primary data store (via TaskRepository)
 * - **Redis Cache** - Caching layer (via TaskRepository)
 * - **RabbitMQ Message Broker** - Async job queue (via QueuePublisher)
 * - **Datadog Monitoring** - Logging and metrics (via logger)
 *
 * @module server
 * @container API Server
 * @containerType service
 */

import express from 'express';
import { taskController } from './tasks/controller';
import { healthController } from './health/controller';
import { logger } from './logging/datadog';
import { config } from './config';

const app = express();

// Parse JSON request bodies from API Consumer and Admin User requests
app.use(express.json());

// Request logging middleware - sends access logs to Datadog
app.use((req, _res, next) => {
  logger.info('Incoming request', {
    method: req.method,
    path: req.path,
    ip: req.ip,
    userAgent: req.headers['user-agent'],
  });
  next();
});

/**
 * Health check routes - consumed by Monitoring System (no auth required)
 * GET /health - Liveness probe
 * GET /health/ready - Readiness probe (checks PostgreSQL, Redis)
 */
app.use('/health', healthController);

/**
 * Task API routes - consumed by API Consumer and Admin User (auth required)
 * POST   /api/tasks     - Create task
 * GET    /api/tasks     - List tasks
 * GET    /api/tasks/:id - Get task
 * PATCH  /api/tasks/:id - Update task
 * DELETE /api/tasks/:id - Delete task (admin only)
 */
app.use('/api/tasks', taskController);

/**
 * Starts the Express HTTP server.
 * The API Server listens on the configured PORT.
 */
export function startServer(): void {
  app.listen(config.port, () => {
    logger.info(`API Server started`, {
      port: config.port,
      environment: config.nodeEnv,
    });
  });
}

export { app };
