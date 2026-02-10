/**
 * RabbitMQ Queue Consumer
 *
 * Consumes messages from RabbitMQ queues. This module runs inside the
 * **Background Worker** container, which is a separate deployable unit
 * from the API Server.
 *
 * The consumer processes two types of messages:
 * 1. Notification messages → sends emails via **SendGrid** (external system)
 * 2. Task processing messages → performs async task operations on **PostgreSQL**
 *
 * Interactions:
 * - Subscribes to queues on **RabbitMQ Message Broker** (external system)
 * - Calls **NotificationService** to send emails via SendGrid
 * - Calls **TaskRepository** to update task data in PostgreSQL
 * - Logs all operations to **Datadog** (external system)
 *
 * @module queue/consumer
 * @component QueueConsumer
 * @container Background Worker
 */

import amqplib, { Connection, Channel, ConsumeMessage } from 'amqplib';
import { config } from '../config';
import { logger } from '../logging/datadog';
import { notificationService } from '../notifications/sendgrid';
import { NotificationMessage, TaskProcessingMessage } from './publisher';

let connection: Connection | null = null;
let channel: Channel | null = null;

/**
 * Establishes connection to RabbitMQ and starts consuming messages.
 * This is the main entry point for the Background Worker container.
 */
export async function startConsumer(): Promise<void> {
  connection = await amqplib.connect(config.rabbitmq.url);
  channel = await connection.createChannel();

  // Set prefetch to process one message at a time
  await channel.prefetch(1);

  // Ensure queues exist
  await channel.assertQueue(config.rabbitmq.queues.notifications, { durable: true });
  await channel.assertQueue(config.rabbitmq.queues.taskProcessing, { durable: true });

  logger.info('Background Worker connected to RabbitMQ, starting consumers');

  // Start consuming notification messages
  await channel.consume(
    config.rabbitmq.queues.notifications,
    (msg) => handleNotificationMessage(msg),
    { noAck: false }
  );

  // Start consuming task processing messages
  await channel.consume(
    config.rabbitmq.queues.taskProcessing,
    (msg) => handleTaskProcessingMessage(msg),
    { noAck: false }
  );

  logger.info('Background Worker consumers started', {
    queues: [config.rabbitmq.queues.notifications, config.rabbitmq.queues.taskProcessing],
  });

  connection.on('error', (err: Error) => {
    logger.error('Background Worker RabbitMQ connection error', { error: err.message });
  });
}

/**
 * Handles notification messages from the notifications queue.
 * Sends emails via the SendGrid external system based on the message type.
 *
 * @param msg - Raw AMQP message from RabbitMQ
 */
async function handleNotificationMessage(msg: ConsumeMessage | null): Promise<void> {
  if (!msg || !channel) return;

  try {
    const notification: NotificationMessage = JSON.parse(msg.content.toString());

    logger.info('Processing notification message', {
      type: notification.type,
      taskId: notification.taskId,
    });

    switch (notification.type) {
      case 'task-assigned':
        await notificationService.sendTaskAssignedNotification(
          notification.recipientEmail,
          notification.taskTitle,
          notification.taskId
        );
        break;

      case 'task-completed':
        await notificationService.sendTaskCompletedNotification(
          notification.recipientEmail,
          notification.taskTitle,
          notification.taskId
        );
        break;

      default:
        logger.warn('Unknown notification type', { type: notification.type });
    }

    // Acknowledge the message so RabbitMQ removes it from the queue
    channel.ack(msg);

    logger.trackMetric('worker.notification.processed', 1, [`type:${notification.type}`]);
  } catch (error) {
    logger.error('Failed to process notification message', {
      error: (error as Error).message,
    });
    // Reject and requeue the message for retry
    channel.nack(msg, false, true);

    logger.trackMetric('worker.notification.failed', 1);
  }
}

/**
 * Handles task processing messages from the task processing queue.
 * Performs async task operations like data enrichment, cleanup, etc.
 *
 * @param msg - Raw AMQP message from RabbitMQ
 */
async function handleTaskProcessingMessage(msg: ConsumeMessage | null): Promise<void> {
  if (!msg || !channel) return;

  try {
    const task: TaskProcessingMessage = JSON.parse(msg.content.toString());

    logger.info('Processing task message', {
      type: task.type,
      taskId: task.taskId,
      action: task.action,
    });

    // Process the task (placeholder for actual business logic)
    logger.info('Task processed successfully', { taskId: task.taskId });

    channel.ack(msg);

    logger.trackMetric('worker.task.processed', 1, [`action:${task.action}`]);
  } catch (error) {
    logger.error('Failed to process task message', {
      error: (error as Error).message,
    });
    channel.nack(msg, false, true);

    logger.trackMetric('worker.task.failed', 1);
  }
}

/**
 * Gracefully stops the consumer and disconnects from RabbitMQ.
 */
export async function stopConsumer(): Promise<void> {
  if (channel) await channel.close();
  if (connection) await connection.close();
  channel = null;
  connection = null;
  logger.info('Background Worker disconnected from RabbitMQ');
}

export const queueConsumer = { startConsumer, stopConsumer };
