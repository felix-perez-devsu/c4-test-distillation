/**
 * Task Input Validator
 *
 * Validates incoming task data before it reaches the service layer.
 * This is a distinct **component** within the API Server container,
 * responsible for input sanitization and business rule validation.
 *
 * @module tasks/validator
 * @component TaskValidator
 */

import { CreateTaskInput, UpdateTaskInput, TaskStatus, TaskPriority } from './model';

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

const VALID_STATUSES = Object.values(TaskStatus);
const VALID_PRIORITIES = Object.values(TaskPriority);

/**
 * Validates input for creating a new task.
 * Called by the TaskController before passing data to TaskService.
 *
 * @param input - Raw input from the **API Consumer** or **Admin User** request
 * @returns Validation result with any errors found
 */
export function validateCreateTask(input: Partial<CreateTaskInput>): ValidationResult {
  const errors: string[] = [];

  if (!input.title || input.title.trim().length === 0) {
    errors.push('Title is required and cannot be empty.');
  } else if (input.title.length > 200) {
    errors.push('Title must be 200 characters or less.');
  }

  if (!input.description || input.description.trim().length === 0) {
    errors.push('Description is required and cannot be empty.');
  }

  if (!input.priority) {
    errors.push('Priority is required.');
  } else if (!VALID_PRIORITIES.includes(input.priority)) {
    errors.push(`Priority must be one of: ${VALID_PRIORITIES.join(', ')}`);
  }

  if (input.assigneeEmail && !isValidEmail(input.assigneeEmail)) {
    errors.push('Assignee email must be a valid email address.');
  }

  if (input.dueDate && isNaN(Date.parse(input.dueDate))) {
    errors.push('Due date must be a valid ISO date string.');
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Validates input for updating an existing task.
 *
 * @param input - Partial update from the **API Consumer** or **Admin User**
 * @returns Validation result with any errors found
 */
export function validateUpdateTask(input: Partial<UpdateTaskInput>): ValidationResult {
  const errors: string[] = [];

  if (input.title !== undefined && input.title.trim().length === 0) {
    errors.push('Title cannot be empty.');
  }

  if (input.status && !VALID_STATUSES.includes(input.status)) {
    errors.push(`Status must be one of: ${VALID_STATUSES.join(', ')}`);
  }

  if (input.priority && !VALID_PRIORITIES.includes(input.priority)) {
    errors.push(`Priority must be one of: ${VALID_PRIORITIES.join(', ')}`);
  }

  if (input.assigneeEmail && !isValidEmail(input.assigneeEmail)) {
    errors.push('Assignee email must be a valid email address.');
  }

  if (input.dueDate && isNaN(Date.parse(input.dueDate))) {
    errors.push('Due date must be a valid ISO date string.');
  }

  return { valid: errors.length === 0, errors };
}

function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

export const taskValidator = { validateCreateTask, validateUpdateTask };
