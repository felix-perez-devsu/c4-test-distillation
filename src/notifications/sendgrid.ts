/**
 * SendGrid Notification Service
 *
 * Sends email notifications via the SendGrid API, an **external system**.
 * Used to notify users when tasks are assigned to them or when tasks
 * are completed.
 *
 * The **API Consumer** and **Admin User** trigger notifications indirectly
 * through task operations. Notifications are dispatched either synchronously
 * from the API Server or asynchronously via the Background Worker.
 *
 * @module notifications
 * @externalSystem SendGrid Email Service
 */

import sgMail from '@sendgrid/mail';
import { config } from '../config';
import { logger } from '../logging/datadog';

// Initialize SendGrid SDK with API key from configuration
sgMail.setApiKey(config.sendgrid.apiKey);

export interface EmailNotification {
  to: string;
  subject: string;
  templateId?: string;
  dynamicData?: Record<string, unknown>;
  text?: string;
}

/**
 * Sends an email notification through the SendGrid external service.
 * This creates an HTTP request to the SendGrid API at https://api.sendgrid.com/v3/mail/send
 *
 * @param notification - Email notification details
 */
export async function sendEmail(notification: EmailNotification): Promise<void> {
  try {
    const msg: sgMail.MailDataRequired = {
      to: notification.to,
      from: config.sendgrid.fromEmail,
      subject: notification.subject,
      ...(notification.templateId
        ? {
            templateId: notification.templateId,
            dynamicTemplateData: notification.dynamicData,
          }
        : {
            text: notification.text || '',
          }),
    };

    await sgMail.send(msg);

    logger.info('Email sent via SendGrid', {
      to: notification.to,
      subject: notification.subject,
      templateId: notification.templateId,
    });
  } catch (error) {
    logger.error('Failed to send email via SendGrid', {
      error: (error as Error).message,
      to: notification.to,
    });
    throw error;
  }
}

/**
 * Sends a task assignment notification email.
 * Triggered when an **Admin User** assigns a task to someone.
 *
 * @param assigneeEmail - Email of the person the task was assigned to
 * @param taskTitle - Title of the assigned task
 * @param taskId - ID of the assigned task
 */
export async function sendTaskAssignedNotification(
  assigneeEmail: string,
  taskTitle: string,
  taskId: string
): Promise<void> {
  await sendEmail({
    to: assigneeEmail,
    subject: `Task Assigned: ${taskTitle}`,
    templateId: config.sendgrid.templates.taskAssigned,
    dynamicData: {
      taskTitle,
      taskId,
      assigneeEmail,
    },
  });
}

/**
 * Sends a task completion notification email.
 * Triggered when a task is marked as completed by an **API Consumer**.
 *
 * @param ownerEmail - Email of the task owner
 * @param taskTitle - Title of the completed task
 * @param taskId - ID of the completed task
 */
export async function sendTaskCompletedNotification(
  ownerEmail: string,
  taskTitle: string,
  taskId: string
): Promise<void> {
  await sendEmail({
    to: ownerEmail,
    subject: `Task Completed: ${taskTitle}`,
    templateId: config.sendgrid.templates.taskCompleted,
    dynamicData: {
      taskTitle,
      taskId,
      ownerEmail,
    },
  });
}

export const notificationService = {
  sendEmail,
  sendTaskAssignedNotification,
  sendTaskCompletedNotification,
};
