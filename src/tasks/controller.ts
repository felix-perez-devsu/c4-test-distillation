/**
 * Task Controller
 *
 * HTTP request handler for task-related endpoints. This **component**
 * lives inside the **API Server** container and exposes the REST API
 * that external users interact with.
 *
 * Personas who use these endpoints:
 * - **API Consumer**: Creates, reads, updates tasks via REST API
 * - **Admin User**: Full CRUD access plus delete capabilities
 *
 * Interactions:
 * - Receives HTTP requests from **API Consumer** and **Admin User**
 * - Delegates to **TaskValidator** for input validation
 * - Delegates to **TaskService** for business logic
 *
 * @module tasks/controller
 * @component TaskController
 */

import { Router, Response } from 'express';
import { AuthenticatedRequest, authenticate, authorize, UserRole } from '../auth/middleware';
import { taskValidator } from './validator';
import { taskService } from './service';
import { TaskStatus } from './model';
import { logger } from '../logging/datadog';

const router = Router();

/**
 * POST /api/tasks
 *
 * Creates a new task. Available to both **API Consumer** and **Admin User**.
 * The request body is validated by TaskValidator before processing.
 */
router.post(
  '/',
  authenticate,
  authorize(UserRole.CONSUMER, UserRole.ADMIN),
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const validation = taskValidator.validateCreateTask(req.body);
    if (!validation.valid) {
      res.status(400).json({ errors: validation.errors });
      return;
    }

    try {
      const task = await taskService.createTask(req.body, req.user!.id);
      logger.info('Task created via API', { taskId: task.id, userId: req.user!.id });
      res.status(201).json(task);
    } catch (error) {
      logger.error('Failed to create task', { error: (error as Error).message });
      res.status(500).json({ error: 'Internal server error' });
    }
  }
);

/**
 * GET /api/tasks
 *
 * Lists tasks. **API Consumer** sees only their own tasks.
 * **Admin User** can see all tasks and filter by status/assignee.
 */
router.get(
  '/',
  authenticate,
  authorize(UserRole.CONSUMER, UserRole.ADMIN),
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const filters: { status?: TaskStatus; assigneeEmail?: string; createdBy?: string } = {};

      if (req.query.status) {
        filters.status = req.query.status as TaskStatus;
      }
      if (req.query.assignee) {
        filters.assigneeEmail = req.query.assignee as string;
      }

      // API Consumers can only see their own tasks
      if (req.user!.role === UserRole.CONSUMER) {
        filters.createdBy = req.user!.id;
      }

      const tasks = await taskService.listTasks(filters);
      res.json(tasks);
    } catch (error) {
      logger.error('Failed to list tasks', { error: (error as Error).message });
      res.status(500).json({ error: 'Internal server error' });
    }
  }
);

/**
 * GET /api/tasks/:id
 *
 * Retrieves a single task by ID. Available to **API Consumer** and **Admin User**.
 */
router.get(
  '/:id',
  authenticate,
  authorize(UserRole.CONSUMER, UserRole.ADMIN),
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const task = await taskService.getTask(req.params.id);
      if (!task) {
        res.status(404).json({ error: 'Task not found' });
        return;
      }
      res.json(task);
    } catch (error) {
      logger.error('Failed to get task', { error: (error as Error).message });
      res.status(500).json({ error: 'Internal server error' });
    }
  }
);

/**
 * PATCH /api/tasks/:id
 *
 * Updates a task. Available to **API Consumer** (own tasks) and **Admin User** (all tasks).
 */
router.patch(
  '/:id',
  authenticate,
  authorize(UserRole.CONSUMER, UserRole.ADMIN),
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const validation = taskValidator.validateUpdateTask(req.body);
    if (!validation.valid) {
      res.status(400).json({ errors: validation.errors });
      return;
    }

    try {
      const task = await taskService.updateTask(req.params.id, req.body);
      if (!task) {
        res.status(404).json({ error: 'Task not found' });
        return;
      }
      res.json(task);
    } catch (error) {
      logger.error('Failed to update task', { error: (error as Error).message });
      res.status(500).json({ error: 'Internal server error' });
    }
  }
);

/**
 * DELETE /api/tasks/:id
 *
 * Deletes a task. Only **Admin User** can delete tasks.
 */
router.delete(
  '/:id',
  authenticate,
  authorize(UserRole.ADMIN),
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const deleted = await taskService.deleteTask(req.params.id);
      if (!deleted) {
        res.status(404).json({ error: 'Task not found' });
        return;
      }
      res.status(204).send();
    } catch (error) {
      logger.error('Failed to delete task', { error: (error as Error).message });
      res.status(500).json({ error: 'Internal server error' });
    }
  }
);

export const taskController = router;
