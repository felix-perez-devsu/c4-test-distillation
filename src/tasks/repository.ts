/**
 * Task Repository
 *
 * Data access layer for Task entities. This **component** is responsible
 * for all direct interactions with the PostgreSQL database (external system).
 * It implements the Repository pattern, abstracting SQL queries from the
 * service layer.
 *
 * Interactions:
 * - Queries data from **PostgreSQL Database** (external system)
 * - Uses **Redis Cache** (external system) for read-through caching
 *
 * @module tasks/repository
 * @component TaskRepository
 */

import { v4 as uuidv4 } from 'uuid';
import { db } from '../database/client';
import { cache } from '../cache/redis';
import { logger } from '../logging/datadog';
import { Task, CreateTaskInput, UpdateTaskInput, TaskStatus } from './model';

const CACHE_PREFIX = 'task:';
const CACHE_TTL = 300; // 5 minutes

/**
 * Retrieves a task by ID, checking Redis cache first, then PostgreSQL.
 *
 * @param id - Task UUID
 * @returns Task or null if not found
 */
export async function findById(id: string): Promise<Task | null> {
  // Try Redis cache first
  const cached = await cache.get<Task>(`${CACHE_PREFIX}${id}`);
  if (cached) {
    logger.debug('Task cache hit', { taskId: id });
    return cached;
  }

  // Query PostgreSQL database
  const result = await db.query<Task>(
    'SELECT * FROM tasks WHERE id = $1',
    [id]
  );

  const task = result.rows[0] || null;

  // Store in Redis cache for future reads
  if (task) {
    await cache.set(`${CACHE_PREFIX}${id}`, task, CACHE_TTL);
  }

  return task;
}

/**
 * Retrieves all tasks with optional filtering.
 * Results are fetched from PostgreSQL and not cached (list queries change frequently).
 *
 * @param filters - Optional status and assignee filters
 * @returns Array of tasks
 */
export async function findAll(filters?: {
  status?: TaskStatus;
  assigneeEmail?: string;
  createdBy?: string;
}): Promise<Task[]> {
  let query = 'SELECT * FROM tasks WHERE 1=1';
  const params: unknown[] = [];
  let paramIndex = 1;

  if (filters?.status) {
    query += ` AND status = $${paramIndex++}`;
    params.push(filters.status);
  }

  if (filters?.assigneeEmail) {
    query += ` AND assignee_email = $${paramIndex++}`;
    params.push(filters.assigneeEmail);
  }

  if (filters?.createdBy) {
    query += ` AND created_by = $${paramIndex++}`;
    params.push(filters.createdBy);
  }

  query += ' ORDER BY created_at DESC';

  const result = await db.query<Task>(query, params);
  return result.rows;
}

/**
 * Creates a new task in the PostgreSQL database.
 *
 * @param input - Task creation data from the API consumer
 * @param createdBy - ID of the user creating the task
 * @returns The newly created task
 */
export async function create(input: CreateTaskInput, createdBy: string): Promise<Task> {
  const id = uuidv4();
  const now = new Date();

  const result = await db.query<Task>(
    `INSERT INTO tasks (id, title, description, status, priority, assignee_email, created_by, created_at, updated_at, due_date)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING *`,
    [
      id,
      input.title,
      input.description,
      TaskStatus.PENDING,
      input.priority,
      input.assigneeEmail || null,
      createdBy,
      now,
      now,
      input.dueDate ? new Date(input.dueDate) : null,
    ]
  );

  const task = result.rows[0];

  // Cache the newly created task in Redis
  await cache.set(`${CACHE_PREFIX}${id}`, task, CACHE_TTL);

  logger.info('Task created in PostgreSQL', { taskId: id, createdBy });

  return task;
}

/**
 * Updates an existing task in PostgreSQL and invalidates its Redis cache.
 *
 * @param id - Task UUID
 * @param input - Partial update data
 * @returns Updated task or null if not found
 */
export async function update(id: string, input: UpdateTaskInput): Promise<Task | null> {
  const setClauses: string[] = [];
  const params: unknown[] = [];
  let paramIndex = 1;

  if (input.title !== undefined) {
    setClauses.push(`title = $${paramIndex++}`);
    params.push(input.title);
  }
  if (input.description !== undefined) {
    setClauses.push(`description = $${paramIndex++}`);
    params.push(input.description);
  }
  if (input.status !== undefined) {
    setClauses.push(`status = $${paramIndex++}`);
    params.push(input.status);
  }
  if (input.priority !== undefined) {
    setClauses.push(`priority = $${paramIndex++}`);
    params.push(input.priority);
  }
  if (input.assigneeEmail !== undefined) {
    setClauses.push(`assignee_email = $${paramIndex++}`);
    params.push(input.assigneeEmail);
  }
  if (input.dueDate !== undefined) {
    setClauses.push(`due_date = $${paramIndex++}`);
    params.push(new Date(input.dueDate));
  }

  if (setClauses.length === 0) return findById(id);

  setClauses.push(`updated_at = $${paramIndex++}`);
  params.push(new Date());
  params.push(id);

  const result = await db.query<Task>(
    `UPDATE tasks SET ${setClauses.join(', ')} WHERE id = $${paramIndex} RETURNING *`,
    params
  );

  const task = result.rows[0] || null;

  // Invalidate Redis cache for this task
  await cache.invalidate(`${CACHE_PREFIX}${id}`);

  if (task) {
    logger.info('Task updated in PostgreSQL', { taskId: id });
  }

  return task;
}

/**
 * Deletes a task from PostgreSQL and removes it from Redis cache.
 *
 * @param id - Task UUID
 * @returns True if the task was deleted
 */
export async function remove(id: string): Promise<boolean> {
  const result = await db.query('DELETE FROM tasks WHERE id = $1', [id]);
  await cache.invalidate(`${CACHE_PREFIX}${id}`);

  const deleted = (result.rowCount ?? 0) > 0;
  if (deleted) {
    logger.info('Task deleted from PostgreSQL', { taskId: id });
  }

  return deleted;
}

export const taskRepository = { findById, findAll, create, update, remove };
