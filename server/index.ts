import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { doctorRouter } from './routes/doctor.js';
import { projectsRouter } from './routes/projects.js';
import { settingsRouter } from './routes/settings.js';
import { aiRouter } from './routes/ai.js';
import { appendLog } from './services/logs.js';
import { loadSettings } from './services/settingsStorage.js';
import { findFreePort } from './bootstrap.js';

function openBrowserUrl(url: string): void {
  try {
    if (process.platform === 'win32') {
      spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref();
    } else if (process.platform === 'darwin') {
      spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
    } else {
      spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
    }
  } catch {
    // User can open the URL manually from terminal output
  }
}

export async function startServer(): Promise<void> {
  loadSettings();

  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'videoshow-studio' });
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

  const preferredPort = Number(process.env.PORT || 3000);
  const host = process.env.HOST || '127.0.0.1';
  const port =
    process.env.AUTO_PORT === '1'
      ? await findFreePort(host, preferredPort, 30)
      : preferredPort;

  app.listen(port, host, () => {
    const url = `http://${host}:${port}`;
    appendLog({
      level: 'info',
      module: 'server',
      message: `تم تشغيل خادم VideoShow Studio على ${url}`,
    });
    console.log(`VideoShow Studio server running at ${url}`);
    if (process.env.AUTO_OPEN_BROWSER === '1') {
      openBrowserUrl(url);
    }
  });
}
