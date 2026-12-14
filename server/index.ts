import fs from 'fs';
import path from 'path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { doctorRouter } from './routes/doctor.js';
import { projectsRouter } from './routes/projects.js';
import { settingsRouter } from './routes/settings.js';
import { aiRouter } from './routes/ai.js';
import { appendLog } from './services/logs.js';
import { loadSettings } from './services/settingsStorage.js';

export async function startServer(): Promise<void> {
  loadSettings();

  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'autocut-studio' });
  });

  app.use('/api/doctor', doctorRouter);
  app.use('/api/projects', projectsRouter);
  app.use('/api/settings', settingsRouter);
  app.use('/api/ai', aiRouter);

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');

  if (isProd && fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || '127.0.0.1';

  app.listen(port, host, () => {
    appendLog({
      level: 'info',
      module: 'server',
      message: `تم تشغيل خادم AutoCut Studio على http://${host}:${port}`,
    });
    console.log(`AutoCut Studio server running at http://${host}:${port}`);
  });
}
