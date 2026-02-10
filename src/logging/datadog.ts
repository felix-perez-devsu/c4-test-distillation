/**
 * Datadog Logging & Monitoring Service
 *
 * Integrates with Datadog, an **external system**, for centralized logging,
 * APM tracing, and metrics collection. All containers (API Server, Background
 * Worker) send telemetry data to the Datadog agent.
 *
 * The **Monitoring System** user (operations team) uses Datadog dashboards
 * to monitor the health and performance of the Task Manager Platform.
 *
 * @module logging
 * @externalSystem Datadog Monitoring Service
 */

import tracer from 'dd-trace';
import { config } from '../config';

// Initialize Datadog APM tracer - sends traces to the Datadog agent
if (config.datadog.traceEnabled) {
  tracer.init({
    hostname: config.datadog.agentHost,
    service: config.datadog.serviceName,
    env: config.nodeEnv,
  });
}

export type LogLevel = 'info' | 'warn' | 'error' | 'debug';

interface LogEntry {
  level: LogLevel;
  message: string;
  timestamp: string;
  service: string;
  metadata?: Record<string, unknown>;
}

/**
 * Formats and sends a log entry to stdout in a format that the
 * Datadog agent can ingest and forward to the Datadog platform.
 *
 * @param level - Log severity level
 * @param message - Log message
 * @param metadata - Additional structured data
 */
function log(level: LogLevel, message: string, metadata?: Record<string, unknown>): void {
  const entry: LogEntry = {
    level,
    message,
    timestamp: new Date().toISOString(),
    service: config.datadog.serviceName,
    metadata,
  };

  // Datadog agent picks up structured JSON logs from stdout
  const output = JSON.stringify(entry);

  switch (level) {
    case 'error':
      console.error(output);
      break;
    case 'warn':
      console.warn(output);
      break;
    case 'debug':
      console.debug(output);
      break;
    default:
      console.log(output);
  }
}

/**
 * Sends a custom metric to Datadog via the dd-trace SDK.
 * Used to track business metrics like tasks created, completed, etc.
 *
 * @param name - Metric name (e.g., "task.created", "task.completed")
 * @param value - Metric value
 * @param tags - Additional tags for the metric
 */
function trackMetric(name: string, value: number, tags?: string[]): void {
  // Datadog dogstatsd integration for custom metrics
  tracer.dogstatsd.gauge(name, value, tags);
}

export const logger = {
  info: (message: string, metadata?: Record<string, unknown>) => log('info', message, metadata),
  warn: (message: string, metadata?: Record<string, unknown>) => log('warn', message, metadata),
  error: (message: string, metadata?: Record<string, unknown>) => log('error', message, metadata),
  debug: (message: string, metadata?: Record<string, unknown>) => log('debug', message, metadata),
  trackMetric,
};
