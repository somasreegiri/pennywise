import 'dotenv/config';
import express from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

import { connectDatabase } from './server/db/database.ts';
import { seedBankingCatalog } from './server/db/seedBanking.ts';
import { apiRateLimiter, csrfProtection } from './server/middleware/auth.ts';
import authRoutes from './server/routes/authRoutes.ts';
import financeRoutes from './server/routes/financeRoutes.ts';
import bankingRoutes from './server/routes/bankingRoutes.ts';
import adminRoutes from './server/routes/adminRoutes.ts';
import aiRoutes from './server/routes/aiRoutes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  // Connect to MongoDB, create indexes and seed the (idempotent) verified banking catalog
  await connectDatabase();
  await seedBankingCatalog();

  const app = express();
  app.set('trust proxy', 1);

  // Defence-in-depth HTTP security headers (iframe-compatible for preview)
  app.use(
    helmet({
      frameguard: false,
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
    })
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '256kb' }));

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'PennyWise API', timestamp: new Date().toISOString() });
  });

  // Rate limiting and CSRF protection for all API endpoints
  app.use('/api', apiRateLimiter);
  app.use('/api', csrfProtection);

  // API modules
  app.use('/api/auth', authRoutes);
  app.use('/api/finance', financeRoutes);
  app.use('/api/banks', bankingRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/ai', aiRoutes);

  // Safe JSON 404 for unknown API routes
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Global safe error handler (never leaks stack traces to clients)
  app.use(
    (
      err: Error,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      console.error('[PennyWise Error]', err.message);
      res.status(500).json({ error: 'An unexpected server error occurred.' });
    }
  );

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT || 3000);
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PennyWise full-stack server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start PennyWise server:', err);
  process.exit(1);
});
