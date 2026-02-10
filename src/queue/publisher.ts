/**
 * RabbitMQ Queue Publisher
 *
 * Publishes messages to RabbitMQ queues. RabbitMQ is an **external system**
 * that acts as a message broker between the **API Server** container and
 * the **Background Worker** container.
 *
 * This publisher is used by the API Server to dispatch async jobs:
 * - Task processing jobs → consumed by the Background Worker
 * - Notification jobs → consumed by the Background Worker, which then
 *   sends emails via the SendGrid external system
 *
 * Interactions:
 * - Publishes messages to **RabbitMQ Message Broker** (external system)
 * - Called by **TaskService** component
 *
 * @module queue/publisher
 * @component QueuePublisher
 * @externalSystem RabbitMQ Message Broker
 */

import amqplib, { Connection, Channel } from 'amqplib';
import { config } from '../config';
import { logger } from '../logging/datadog';

let connection: Connection | null = null;
let channel: Channel | null = null;

export interface NotificationMessage {
  type: 'task-assigned' | 'task-completed';
  taskId: string;
  taskTitle: string;
  recipientEmail: string;
}

export interface TaskProcessingMessage {
  type: 'process-task';
  taskId: string;
  action: string;
}

/**
 * Establishes connection to the RabbitMQ message broker.
 * Connection URL is configured via RABBITMQ_URL environment variable.
 */
async function connect(): Promise<void> {
  if (connection) return;

  connection = await amqplib.connect(config.rabbitmq.url);
  channel = await connection.createChannel();

  // Ensure queues exist
  await channel.assertQueue(config.rabbitmq.queues.taskProcessing, { durable: true });
  await channel.assertQueue(config.rabbitmq.queues.notifications, { durable: true });

  logger.info('Connected to RabbitMQ message broker', {
    url: config.rabbitmq.url.replace(/\/\/.*@/, '//***@'), // mask credentials
  });

  connection.on('error', (err: Error) => {
    logger.error('RabbitMQ connection error', { error: err.message });
    connection = null;
    channel = null;
  });
}

/**
 * Publishes a notification message to the notifications queue in RabbitMQ.
 * The **Background Worker** container consumes these messages and sends
 * emails via the SendGrid external system.
 *
 * @param message - Notification payload
 */
async function publishNotification(message: NotificationMessage): Promise<void> {
  await connect();
  if (!channel) throw new Error('RabbitMQ channel not available');

  const payload = Buffer.from(JSON.stringify(message));
  channel.sendToQueue(config.rabbitmq.queues.notifications, payload, {
    persistent: true,
    contentType: 'application/json',
  });

  logger.info('Notification message published to RabbitMQ', {
    type: message.type,
    taskId: message.taskId,
    queue: config.rabbitmq.queues.notifications,
  });
}

/**
 * Publishes a task processing message to the task processing queue.
 * The **Background Worker** container consumes and processes these jobs.
 *
 * @param message - Task processing payload
 */
async function publishTaskProcessing(message: TaskProcessingMessage): Promise<void> {
  await connect();
  if (!channel) throw new Error('RabbitMQ channel not available');

  const payload = Buffer.from(JSON.stringify(message));
  channel.sendToQueue(config.rabbitmq.queues.taskProcessing, payload, {
    persistent: true,
    contentType: 'application/json',
  });

  logger.info('Task processing message published to RabbitMQ', {
    type: message.type,
    taskId: message.taskId,
    queue: config.rabbitmq.queues.taskProcessing,
  });
}

/**
 * Gracefully disconnects from RabbitMQ.
 */
async function disconnect(): Promise<void> {
  if (channel) await channel.close();
  if (connection) await connection.close();
  channel = null;
  connection = null;
  logger.info('Disconnected from RabbitMQ');
}

export const queuePublisher = { connect, publishNotification, publishTaskProcessing, disconnect };
