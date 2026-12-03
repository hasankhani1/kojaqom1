import cookieParser from 'cookie-parser';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { startPhase5BackgroundWorkers } from './server/automation.ts';
import { runMaintenanceSweep } from './server/db.ts';
import { attachOptionalAuth, securityHeaders } from './server/middleware.ts';
import { runPaymentRecoveryCycle } from './server/payments.ts';
import { adminRouter } from './server/routes/admin.ts';
import { authRouter } from './server/routes/auth.ts';
import { paymentCallbackRouter } from './server/routes/crmPhase3.ts';
import { attachmentDownloadRouter } from './server/routes/crmPhase4.ts';
import { portalRouter } from './server/routes/portal.ts';
import { publicRouter } from './server/routes/public.ts';
import { seedIfEmpty } from './server/seed.ts';

async function startServer() {
  seedIfEmpty();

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
  app.use(cookieParser());
  app.use(express.json({ limit: '12mb' }));
  app.use(express.urlencoded({ extended: false, limit: '256kb' }));
  app.use(attachOptionalAuth);

  // Serve self-hosted fonts, Qom images, Leaflet vendor assets & uploaded images
  const publicDir = path.resolve(process.cwd(), 'public');
  app.use('/assets', express.static(path.join(publicDir, 'assets'), { maxAge: '7d' }));
  app.use('/uploads', express.static(path.join(publicDir, 'uploads'), { maxAge: '1d' }));

  // Standalone REST APIs
  app.use('/api/auth', authRouter);
  app.use('/api/payments', paymentCallbackRouter);
  app.use('/api/attachments', attachmentDownloadRouter);
  app.use('/api/portal', portalRouter);
  app.use('/api/admin', adminRouter);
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KojaQom Standalone Server v3.0.0 listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start KojaQom server:', err);
  process.exit(1);
});
