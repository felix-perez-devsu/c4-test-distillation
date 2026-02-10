/**
 * Health Check Controller
 *
 * Exposes health and readiness endpoints for the API Server container.
 * These endpoints are consumed by the **Monitoring System** user (operations
 * team, load balancers, Kubernetes probes, Datadog synthetic checks).
 *
 * The health check verifies connectivity to all external systems:
 * - PostgreSQL Database
 * - Redis Cache
 *
 * No authentication is required for health checks, as they are typically
 * called by infrastructure monitoring tools.
 *
 * @module health
 * @component HealthCheckController
 * @user Monitoring System - Operations team and infrastructure tools that
 *       monitor the platform's health and availability
 */

import { Router, Request, Response } from 'express';
import { db } from '../database/client';
import { cache } from '../cache/redis';
import { logger } from '../logging/datadog';

const router = Router();

interface HealthStatus {
  status: 'healthy' | 'degraded' | 'unhealthy';
  timestamp: string;
  uptime: number;
  checks: {
    database: boolean;
    cache: boolean;
  };
}

/**
 * GET /health
 *
 * Basic liveness probe. Returns 200 if the API Server process is running.
 * Used by load balancers and Kubernetes liveness probes.
 *
 * Consumer: **Monitoring System** (infrastructure monitoring tools)
 */
router.get('/', (_req: Request, res: Response): void => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

/**
 * GET /health/ready
 *
 * Readiness probe. Checks connectivity to all external systems.
 * Returns 200 if all dependencies are reachable, 503 if any are down.
 *
 * Used by:
 * - **Monitoring System** (Datadog synthetic monitoring, PagerDuty)
 * - Kubernetes readiness probes
 * - Load balancers to decide whether to route traffic to this instance
 */
router.get('/ready', async (_req: Request, res: Response): Promise<void> => {
  const [databaseHealthy, cacheHealthy] = await Promise.all([
    db.checkHealth(),
    cache.checkHealth(),
  ]);

  const allHealthy = databaseHealthy && cacheHealthy;

  const healthStatus: HealthStatus = {
    status: allHealthy ? 'healthy' : databaseHealthy ? 'degraded' : 'unhealthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    checks: {
      database: databaseHealthy,
      cache: cacheHealthy,
    },
  };

  logger.info('Health check performed', {
    status: healthStatus.status,
    database: databaseHealthy,
    cache: cacheHealthy,
  });

  // Track health check metric in Datadog
  logger.trackMetric('health.check', allHealthy ? 1 : 0);

  res.status(allHealthy ? 200 : 503).json(healthStatus);
});

export const healthController = router;
