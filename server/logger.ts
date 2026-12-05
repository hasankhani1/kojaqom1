import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { maskPhonesInObject, maskPhonesInText } from './crypto.ts';

export type LogLevel = 'info' | 'warn' | 'error';

const SENSITIVE_KEY_RE = /(password|passcode|token|secret|authorization|cookie|api[_-]?key|totp|otp|private|card[_-]?pan)/i;

function sanitizeLogValue(val: unknown, depth = 0): unknown {
  if (depth > 5 || val === null || val === undefined) return val;
  if (typeof val === 'string') {
    return maskPhonesInText(val);
  }
  if (Array.isArray(val)) {
    return val.slice(0, 50).map((item) => sanitizeLogValue(item, depth + 1));
  }
  if (typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (SENSITIVE_KEY_RE.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = sanitizeLogValue(v, depth + 1);
      }
    }
    return maskPhonesInObject(out);
  }
  return val;
}

export function emitStructuredLog(level: LogLevel, event: string, meta?: Record<string, unknown>): void {
  if (process.env.NODE_ENV === 'test' && process.env.LOG_IN_TEST !== 'true') {
    return;
  }
  const entry = {
    ts: new Date().toISOString(),
    level,
    service: 'kojaqom-crm',
    event,
    ...(meta ? (sanitizeLogValue(meta) as Record<string, unknown>) : {}),
  };
  const line = JSON.stringify(entry);
  if (level === 'error') {
    process.stderr.write(`${line}\n`);
  } else {
    process.stdout.write(`${line}\n`);
  }
}

export const logger = {
  info: (event: string, meta?: Record<string, unknown>) => emitStructuredLog('info', event, meta),
  warn: (event: string, meta?: Record<string, unknown>) => emitStructuredLog('warn', event, meta),
  error: (event: string, meta?: Record<string, unknown>) => emitStructuredLog('error', event, meta),
};

export interface RequestWithId extends Request {
  requestId?: string;
}

export function requestLogger(req: RequestWithId, res: Response, next: NextFunction): void {
  const incomingId = typeof req.headers['x-request-id'] === 'string' ? req.headers['x-request-id'].trim() : '';
  const requestId = incomingId && /^[a-zA-Z0-9._-]{8,64}$/.test(incomingId) ? incomingId : crypto.randomUUID();
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  const startedAt = Date.now();
  res.on('finish', () => {
    // Only emit structured JSON access logs for API/health endpoints (skip noisy static assets)
    if (!req.path.startsWith('/api') && req.path !== '/healthz') return;
    const durationMs = Date.now() - startedAt;
    const level: LogLevel = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';
    emitStructuredLog(level, 'http_request', {
      request_id: requestId,
      method: req.method,
      path: req.path,
      status: res.statusCode,
      duration_ms: durationMs,
    });
  });

  next();
}
