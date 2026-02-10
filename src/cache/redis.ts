/**
 * Redis Cache Service
 *
 * Provides caching capabilities using Redis as an **external system**.
 * Redis is used to cache frequently accessed task data and reduce
 * load on the PostgreSQL database.
 *
 * @module cache
 * @externalSystem Redis Cache Service
 */

import Redis from 'ioredis';
import { config } from '../config';
import { logger } from '../logging/datadog';

/**
 * Redis client instance connected to the external Redis service.
 * Connection is configured via REDIS_URL environment variable.
 */
const redisClient = new Redis(config.redis.url, {
  maxRetriesPerRequest: 3,
  retryStrategy(times: number): number {
    const delay = Math.min(times * 50, 2000);
    return delay;
  },
});

redisClient.on('connect', () => {
  logger.info('Connected to Redis cache service');
});

redisClient.on('error', (err: Error) => {
  logger.error('Redis connection error', { error: err.message });
});

/**
 * Retrieves a cached value from Redis.
 *
 * @param key - Cache key
 * @returns Parsed cached value or null if not found
 */
export async function get<T>(key: string): Promise<T | null> {
  const cached = await redisClient.get(key);
  if (!cached) return null;

  try {
    return JSON.parse(cached) as T;
  } catch {
    return null;
  }
}

/**
 * Stores a value in Redis with an optional TTL.
 *
 * @param key - Cache key
 * @param value - Value to cache (will be JSON serialized)
 * @param ttlSeconds - Time to live in seconds (default: 300)
 */
export async function set(key: string, value: unknown, ttlSeconds: number = 300): Promise<void> {
  const serialized = JSON.stringify(value);
  await redisClient.set(key, serialized, 'EX', ttlSeconds);
}

/**
 * Removes a cached value from Redis.
 *
 * @param key - Cache key to invalidate
 */
export async function invalidate(key: string): Promise<void> {
  await redisClient.del(key);
}

/**
 * Removes all cached values matching a pattern.
 * Used when bulk task updates occur.
 *
 * @param pattern - Glob pattern for keys to invalidate
 */
export async function invalidatePattern(pattern: string): Promise<void> {
  const keys = await redisClient.keys(pattern);
  if (keys.length > 0) {
    await redisClient.del(...keys);
  }
}

/**
 * Checks if Redis is reachable.
 * Used by the health check endpoint that the **Monitoring System** user queries.
 */
export async function checkHealth(): Promise<boolean> {
  try {
    const result = await redisClient.ping();
    return result === 'PONG';
  } catch {
    return false;
  }
}

/**
 * Gracefully disconnects from Redis.
 */
export async function disconnect(): Promise<void> {
  await redisClient.quit();
  logger.info('Redis connection closed');
}

export const cache = { get, set, invalidate, invalidatePattern, checkHealth, disconnect };
