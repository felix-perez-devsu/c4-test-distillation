/**
 * PostgreSQL Database Client
 *
 * Manages the connection pool to the PostgreSQL database.
 * PostgreSQL is an **external system** that stores all task data,
 * user accounts, and audit logs for the Task Manager Platform.
 *
 * @module database
 * @externalSystem PostgreSQL Database
 */

import { Pool, PoolClient, QueryResult } from 'pg';
import { config } from '../config';
import { logger } from '../logging/datadog';

/**
 * Database connection pool connected to the external PostgreSQL instance.
 * Connection is configured via DATABASE_URL environment variable.
 */
const pool = new Pool({
  host: config.database.host,
  port: config.database.port,
  database: config.database.database,
  user: config.database.user,
  password: config.database.password,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

pool.on('error', (err: Error) => {
  logger.error('Unexpected PostgreSQL pool error', { error: err.message });
});

/**
 * Executes a SQL query against the PostgreSQL database.
 * Used by repositories to persist and retrieve task data.
 *
 * @param text - SQL query string
 * @param params - Query parameters
 * @returns Query result from PostgreSQL
 */
export async function query<T extends Record<string, unknown> = Record<string, unknown>>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  const start = Date.now();
  const result = await pool.query<T>(text, params);
  const duration = Date.now() - start;

  logger.info('Executed PostgreSQL query', {
    query: text,
    duration,
    rows: result.rowCount,
  });

  return result;
}

/**
 * Gets a client from the pool for transaction support.
 * Callers must release the client when done.
 */
export async function getClient(): Promise<PoolClient> {
  return pool.connect();
}

/**
 * Checks if the PostgreSQL database is reachable.
 * Used by the health check endpoint that the **Monitoring System** user queries.
 */
export async function checkHealth(): Promise<boolean> {
  try {
    await pool.query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}

/**
 * Gracefully shuts down all PostgreSQL connections.
 */
export async function disconnect(): Promise<void> {
  await pool.end();
  logger.info('PostgreSQL connection pool closed');
}

export const db = { query, getClient, checkHealth, disconnect };
