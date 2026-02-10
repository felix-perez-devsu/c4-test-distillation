/**
 * Task Service
 *
 * Business logic layer for task operations. This **component** orchestrates
 * interactions between the TaskRepository, NotificationService, and QueuePublisher.
 *
 * Interactions:
 * - Calls **TaskRepository** to persist data in PostgreSQL
 * - Calls **NotificationService** to send emails via SendGrid
 * - Publishes messages to **RabbitMQ** for async processing by the Background Worker
 * - Logs operations to **Datadog** for monitoring
 *
 * @module tasks/service
 * @component TaskService
 */

import { taskRepository } from './repository';
import { notificationService } from '../notifications/sendgrid';
import { queuePublisher } from '../queue/publisher';
import { logger } from '../logging/datadog';
import { Task, CreateTaskInput, UpdateTaskInput, TaskStatus } from './model';

/**
 * Creates a new task and triggers side effects.
 * If an assignee is specified, publishes a notification job to RabbitMQ
 * so the Background Worker can send the email asynchronously.
 *
 * Called by: **API Consumer** (via REST API) or **Admin User** (via admin endpoints)
 *
 * @param input - Task creation data
 * @param createdBy - ID of the authenticated user
 * @returns The created task
 */
export async function createTask(input: CreateTaskInput, createdBy: string): Promise<Task> {
  const task = await taskRepository.create(input, createdBy);

  logger.trackMetric('task.created', 1, [`priority:${task.priority}`]);

  // If task is assigned, queue a notification for async delivery via RabbitMQ
  if (task.assigneeEmail) {
    await queuePublisher.publishNotification({
      type: 'task-assigned',
      taskId: task.id,
      taskTitle: task.title,
      recipientEmail: task.assigneeEmail,
    });
  }

  return task;
}

/**
 * Retrieves a task by ID.
 * Used by both **API Consumer** and **Admin User** personas.
 *
 * @param id - Task UUID
 * @returns Task or null if not found
 */
export async function getTask(id: string): Promise<Task | null> {
  return taskRepository.findById(id);
}

/**
 * Lists tasks with optional filtering.
 * **Admin User** can see all tasks; **API Consumer** sees only their own.
 *
 * @param filters - Optional filters
 * @returns Array of tasks
 */
export async function listTasks(filters?: {
  status?: TaskStatus;
  assigneeEmail?: string;
  createdBy?: string;
}): Promise<Task[]> {
  return taskRepository.findAll(filters);
}

/**
 * Updates a task and handles status change side effects.
 * When a task is completed, sends a completion notification via RabbitMQ -> SendGrid.
 *
 * @param id - Task UUID
 * @param input - Update data from the **API Consumer** or **Admin User**
 * @returns Updated task or null if not found
 */
export async function updateTask(id: string, input: UpdateTaskInput): Promise<Task | null> {
  const existingTask = await taskRepository.findById(id);
  if (!existingTask) return null;

  const updatedTask = await taskRepository.update(id, input);
  if (!updatedTask) return null;

  // Track status changes in Datadog
  if (input.status && input.status !== existingTask.status) {
    logger.trackMetric('task.status_changed', 1, [
      `from:${existingTask.status}`,
      `to:${input.status}`,
    ]);
  }

  // If task was just completed, queue a completion notification
  if (input.status === TaskStatus.COMPLETED && existingTask.status !== TaskStatus.COMPLETED) {
    logger.trackMetric('task.completed', 1);

    if (updatedTask.assigneeEmail) {
      await queuePublisher.publishNotification({
        type: 'task-completed',
        taskId: updatedTask.id,
        taskTitle: updatedTask.title,
        recipientEmail: updatedTask.assigneeEmail,
      });
    }
  }

  // If assignee changed, notify the new assignee
  if (input.assigneeEmail && input.assigneeEmail !== existingTask.assigneeEmail) {
    await queuePublisher.publishNotification({
      type: 'task-assigned',
      taskId: updatedTask.id,
      taskTitle: updatedTask.title,
      recipientEmail: input.assigneeEmail,
    });
  }

  return updatedTask;
}

/**
 * Deletes a task.
 * Only **Admin User** can delete tasks.
 *
 * @param id - Task UUID
 * @returns True if the task was deleted
 */
export async function deleteTask(id: string): Promise<boolean> {
  const deleted = await taskRepository.remove(id);
  if (deleted) {
    logger.trackMetric('task.deleted', 1);
  }
  return deleted;
}

export const taskService = { createTask, getTask, listTasks, updateTask, deleteTask };
