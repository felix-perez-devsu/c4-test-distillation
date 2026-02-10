/**
 * Background Worker
 *
 * A separate **container** (deployable unit) that processes async jobs
 * from RabbitMQ queues. This worker runs independently from the API Server
 * and can be scaled horizontally.
 *
 * The Background Worker consumes messages published by the API Server and:
 * - Sends email notifications via **SendGrid** (external system)
 * - Performs async task processing operations on **PostgreSQL** (external system)
 * - Reports metrics to **Datadog** (external system)
 *
 * Components hosted in this container:
 * - **QueueConsumer** - Subscribes to RabbitMQ queues and dispatches messages
 *
 * External systems this container communicates with:
 * - **RabbitMQ Message Broker** - Message source (subscribes to queues)
 * - **SendGrid Email Service** - Sends notification emails
 * - **PostgreSQL Database** - Reads/writes task data
 * - **Datadog Monitoring** - Logging and metrics
 *
 * @module worker
 * @container Background Worker
 * @containerType service
 */

import { queueConsumer } from './queue/consumer';
import { logger } from './logging/datadog';
import { db } from './database/client';
import { cache } from './cache/redis';

/**
 * Starts the Background Worker process.
 * Connects to RabbitMQ and begins consuming messages.
 */
async function main(): Promise<void> {
  logger.info('Background Worker starting...');

  try {
    await queueConsumer.startConsumer();
    logger.info('Background Worker is running and consuming messages');
  } catch (error) {
    logger.error('Failed to start Background Worker', {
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
  logger.info(`Background Worker received ${signal}, shutting down gracefully...`);

  await queueConsumer.stopConsumer();
  await cache.disconnect();
  await db.disconnect();

  logger.info('Background Worker shutdown complete');
  process.exit(0);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

main();
