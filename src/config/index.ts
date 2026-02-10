/**
 * Application Configuration Module
 *
 * Centralizes all environment variables and configuration for the
 * Task Manager Platform. This module is used by all containers
 * (API Server, Background Worker) to access external service credentials.
 *
 * @module config
 */

export interface DatabaseConfig {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
  connectionString: string;
}

export interface RedisConfig {
  host: string;
  port: number;
  password: string;
  url: string;
}

export interface SendGridConfig {
  apiKey: string;
  fromEmail: string;
  templates: {
    taskAssigned: string;
    taskCompleted: string;
  };
}

export interface RabbitMQConfig {
  url: string;
  queues: {
    taskProcessing: string;
    notifications: string;
  };
}

export interface DatadogConfig {
  apiKey: string;
  appKey: string;
  agentHost: string;
  traceEnabled: boolean;
  serviceName: string;
}

export interface JWTConfig {
  secret: string;
  expiration: string;
}

export interface AppConfig {
  port: number;
  nodeEnv: string;
  database: DatabaseConfig;
  redis: RedisConfig;
  sendgrid: SendGridConfig;
  rabbitmq: RabbitMQConfig;
  datadog: DatadogConfig;
  jwt: JWTConfig;
}

/**
 * Loads and validates all configuration from environment variables.
 * References external systems: PostgreSQL, Redis, SendGrid, RabbitMQ, Datadog.
 */
export function loadConfig(): AppConfig {
  return {
    port: parseInt(process.env.PORT || '3000', 10),
    nodeEnv: process.env.NODE_ENV || 'development',

    database: {
      host: process.env.DATABASE_HOST || 'localhost',
      port: parseInt(process.env.DATABASE_PORT || '5432', 10),
      database: process.env.DATABASE_NAME || 'task_manager',
      user: process.env.DATABASE_USER || 'postgres',
      password: process.env.DATABASE_PASSWORD || 'secret',
      connectionString: process.env.DATABASE_URL || 'postgresql://postgres:secret@localhost:5432/task_manager',
    },

    redis: {
      host: process.env.REDIS_HOST || 'localhost',
      port: parseInt(process.env.REDIS_PORT || '6379', 10),
      password: process.env.REDIS_PASSWORD || '',
      url: process.env.REDIS_URL || 'redis://localhost:6379',
    },

    sendgrid: {
      apiKey: process.env.SENDGRID_API_KEY || '',
      fromEmail: process.env.SENDGRID_FROM_EMAIL || 'noreply@taskmanager.com',
      templates: {
        taskAssigned: process.env.SENDGRID_TEMPLATE_TASK_ASSIGNED || '',
        taskCompleted: process.env.SENDGRID_TEMPLATE_TASK_COMPLETED || '',
      },
    },

    rabbitmq: {
      url: process.env.RABBITMQ_URL || 'amqp://guest:guest@localhost:5672',
      queues: {
        taskProcessing: process.env.RABBITMQ_TASK_QUEUE || 'task_processing',
        notifications: process.env.RABBITMQ_NOTIFICATION_QUEUE || 'notifications',
      },
    },

    datadog: {
      apiKey: process.env.DD_API_KEY || '',
      appKey: process.env.DD_APP_KEY || '',
      agentHost: process.env.DD_AGENT_HOST || 'localhost',
      traceEnabled: process.env.DD_TRACE_ENABLED === 'true',
      serviceName: process.env.DD_SERVICE_NAME || 'task-manager-platform',
    },

    jwt: {
      secret: process.env.JWT_SECRET || 'default-secret',
      expiration: process.env.JWT_EXPIRATION || '24h',
    },
  };
}

export const config = loadConfig();
