/**
 * Authentication & Authorization Middleware
 *
 * Handles JWT-based authentication and role-based authorization.
 * This component distinguishes between different types of users
 * (personas) who interact with the Task Manager Platform:
 *
 * - **API Consumer**: External applications that consume the REST API
 *   to create, read, update, and delete tasks programmatically.
 *   They authenticate via JWT tokens with role "consumer".
 *
 * - **Admin User**: Internal administrators who manage the platform
 *   via the admin endpoints. They can manage all tasks, view all users,
 *   and access administrative functions. They authenticate with role "admin".
 *
 * @module auth
 * @component AuthMiddleware
 */

import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { logger } from '../logging/datadog';

/**
 * User roles supported by the platform.
 * Each role maps to a different C4 "person" (user persona).
 */
export enum UserRole {
  /** External API consumers - applications and services that use the REST API */
  CONSUMER = 'consumer',
  /** Platform administrators - manage tasks, users, and system configuration */
  ADMIN = 'admin',
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: UserRole;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
}

/**
 * JWT authentication middleware.
 * Validates the Bearer token from the Authorization header.
 * Both **API Consumer** and **Admin User** personas must provide valid tokens.
 *
 * @param req - Express request (expects Authorization: Bearer <token>)
 * @param res - Express response
 * @param next - Express next function
 */
export function authenticate(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    logger.warn('Authentication failed: missing or invalid Authorization header', {
      path: req.path,
      ip: req.ip,
    });
    res.status(401).json({ error: 'Authentication required. Provide a valid Bearer token.' });
    return;
  }

  const token = authHeader.substring(7);

  try {
    const decoded = jwt.verify(token, config.jwt.secret) as AuthenticatedUser;
    req.user = decoded;

    logger.debug('User authenticated', {
      userId: decoded.id,
      role: decoded.role,
      path: req.path,
    });

    next();
  } catch (error) {
    logger.warn('Authentication failed: invalid token', {
      error: (error as Error).message,
      path: req.path,
    });
    res.status(401).json({ error: 'Invalid or expired token.' });
  }
}

/**
 * Role-based authorization middleware factory.
 * Restricts endpoint access to specific user roles.
 *
 * Example usage:
 * - Admin-only endpoints use `authorize(UserRole.ADMIN)`
 * - Consumer endpoints use `authorize(UserRole.CONSUMER)`
 * - Shared endpoints use `authorize(UserRole.ADMIN, UserRole.CONSUMER)`
 *
 * @param roles - Allowed roles for this endpoint
 * @returns Express middleware
 */
export function authorize(...roles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    if (!roles.includes(req.user.role)) {
      logger.warn('Authorization failed: insufficient role', {
        userId: req.user.id,
        userRole: req.user.role,
        requiredRoles: roles,
        path: req.path,
      });
      res.status(403).json({
        error: 'Insufficient permissions.',
        requiredRoles: roles,
      });
      return;
    }

    next();
  };
}

/**
 * Generates a JWT token for a user.
 * Used during login/registration.
 *
 * @param user - User to generate token for
 * @returns Signed JWT token string
 */
export function generateToken(user: AuthenticatedUser): string {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role },
    config.jwt.secret,
    { expiresIn: config.jwt.expiration }
  );
}
