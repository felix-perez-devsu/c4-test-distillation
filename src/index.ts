/**
 * Task Manager Platform - Main Entry Point
 *
 * This is the entry point for the **API Server** container.
 * It initializes all connections to external systems and starts
 * the Express HTTP server.
 *
 * Architecture overview:
 * - This process runs the API Server container
 * - The Background Worker runs as a separate process (worker.ts)
 * - Both containers share the same codebase but have different entry points
 *
 * @module index
 */

import { startServer } from './server';
import { queuePublisher } from './queue/publisher';
import { logger } from './logging/datadog';
import { db } from './database/client';
import { cache } from './cache/redis';

/**
 * Bootstraps the API Server.
 * Establishes connections to all external systems before starting HTTP server.
 */
async function main(): Promise<void> {
  logger.info('Task Manager Platform - API Server starting...');

  try {
    // Verify PostgreSQL database connectivity
    const dbHealthy = await db.checkHealth();
    if (!dbHealthy) {
      logger.warn('PostgreSQL database is not reachable, starting anyway...');
    }

    // Verify Redis cache connectivity
    const cacheHealthy = await cache.checkHealth();
    if (!cacheHealthy) {
      logger.warn('Redis cache is not reachable, starting anyway...');
    }

    // Connect to RabbitMQ for publishing async jobs
    await queuePublisher.connect();

    // Start the Express HTTP server
    startServer();

    logger.info('API Server started successfully');
  } catch (error) {
    logger.error('Failed to start API Server', {
      error: (error as Error).message,
    });
    process.exit(1);
  }
}

/**
 * Graceful shutdown handler.
 * Disconnects from all external systems when the process receives SIGTERM/SIGINT.
 */
async function shutdown(signal: string): Promise<void> {
  logger.info(`API Server received ${signal}, shutting down gracefully...`);

  await queuePublisher.disconnect();
  await cache.disconnect();
  await db.disconnect();

  logger.info('API Server shutdown complete');
  process.exit(0);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

main();
