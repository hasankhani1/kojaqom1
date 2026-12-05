import cookieParser from 'cookie-parser';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { startPhase5BackgroundWorkers } from './server/automation.ts';
import { db, runMaintenanceSweep } from './server/db.ts';
import { logger, requestLogger } from './server/logger.ts';
import { getHealthStatus } from './server/maintenance.ts';
import { attachOptionalAuth, noStoreCache, securityHeaders } from './server/middleware.ts';
import { runPaymentRecoveryCycle } from './server/payments.ts';
import { adminRouter } from './server/routes/admin.ts';
import { authRouter } from './server/routes/auth.ts';
import { publicCityLifeRouter, stewardSuggestionsRouter } from './server/routes/cityLife.ts';
import { paymentCallbackRouter } from './server/routes/crmPhase3.ts';
import { attachmentDownloadRouter } from './server/routes/crmPhase4.ts';
import { publicFieldRegistryRouter, stewardRouter } from './server/routes/fieldRegistry.ts';
import { publicKnowledgeRouter } from './server/routes/knowledge.ts';
import { portalRouter } from './server/routes/portal.ts';
import { publicRouter } from './server/routes/public.ts';
import { seoRouter } from './server/routes/seo.ts';
import { seedIfEmpty } from './server/seed.ts';

async function startServer() {
  seedIfEmpty();
  try {
    db.pragma('wal_checkpoint(TRUNCATE)');
  } catch {
    // ignore for :memory:
  }

  if (process.env.NODE_ENV !== 'test') {
    const recoveryTimer = setInterval(() => {
      runMaintenanceSweep();
      void runPaymentRecoveryCycle();
    }, 5 * 60 * 1000);
    recoveryTimer.unref();
    startPhase5BackgroundWorkers();
  }

  const app = express();
  const PORT = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';

  app.set('trust proxy', 1);
  app.use(securityHeaders);
  app.use(requestLogger);
  app.use(cookieParser());
  app.use(express.json({ limit: '12mb' }));
  app.use(express.urlencoded({ extended: false, limit: '256kb' }));
  app.use(attachOptionalAuth);

  // Health probe (no secrets exposed)
  app.get('/healthz', noStoreCache, (_req, res) => {
    const status = getHealthStatus();
    res.status(status.ok ? 200 : 503).json(status);
  });

  // Machine-readable OpenAPI 3.1 spec
  app.get('/api/openapi.json', (_req, res) => {
    const specPath = path.resolve(process.cwd(), 'docs/openapi.json');
    if (fs.existsSync(specPath)) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.sendFile(specPath);
    } else {
      res.status(404).json({ error: 'فایل OpenAPI یافت نشد.' });
    }
  });

  // Serve self-hosted fonts, Qom images, Leaflet vendor assets & uploaded images
  const publicDir = path.resolve(process.cwd(), 'public');
  app.use('/assets', express.static(path.join(publicDir, 'assets'), { maxAge: '7d' }));
  app.use('/uploads', express.static(path.join(publicDir, 'uploads'), { maxAge: '1d' }));

  // Serve SEO XML Sitemap & robots.txt
  app.use(seoRouter);

  // Standalone REST APIs
  app.use('/api/auth', authRouter);
  app.use('/api/payments', paymentCallbackRouter);
  app.use('/api/attachments', attachmentDownloadRouter);
  app.use('/api/portal', portalRouter);
  app.use('/api/steward', stewardRouter);
  app.use('/api/steward', stewardSuggestionsRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api', publicFieldRegistryRouter);
  app.use('/api', publicKnowledgeRouter);
  app.use('/api', publicCityLifeRouter);
  app.use('/api', publicRouter);

  // Return JSON 404 for unknown API routes
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'مسیر API مورد نظر یافت نشد.' });
  });

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if (req.method !== 'GET') return next();
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(503).send('Build not found. Run npm run build first.');
      }
    });
  }

  const httpServer = app.listen(PORT, '0.0.0.0', () => {
    logger.info('server_started', { port: PORT, env: isProd ? 'production' : 'development', version: '3.0.0' });
  });

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info('server_shutting_down', { signal });
    httpServer.close(() => {
      try {
        db.pragma('wal_checkpoint(TRUNCATE)');
        db.close();
      } catch {
        // ignore
      }
      process.exit(0);
    });
    setTimeout(() => {
      try {
        db.pragma('wal_checkpoint(TRUNCATE)');
        db.close();
      } catch {
        // ignore
      }
      process.exit(0);
    }, 3000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  logger.error('server_start_failed', { error: err instanceof Error ? err.message : String(err) });
  process.exit(1);
});
