import { Router } from 'express';
import {
  cancelInstallJob,
  runDoctorCheck,
  streamToolInstall,
  unbindTool,
} from '../services/doctor.js';

export const doctorRouter = Router();

doctorRouter.get('/', async (req, res) => {
  try {
    const forceScan = req.query.scan === '1' || req.query.scan === 'true';
    const report = await runDoctorCheck({ forceScan });
    res.json(report);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    res.status(500).json({
      error: 'تعذّر فحص أدوات النظام',
      reason: msg,
      fix: 'تأكد من وجود ملف server/config/tools.json وصلاحيات القراءة.',
    });
  }
});

doctorRouter.post('/scan', async (_req, res) => {
  try {
    const report = await runDoctorCheck({ forceScan: true });
    res.json(report);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    res.status(500).json({
      error: 'تعذّر الفحص والربط التلقائي للأدوات',
      reason: msg,
      fix: 'تأكد من صلاحيات القراءة والكتابة في مجلد data/.',
    });
  }
});

doctorRouter.delete('/binding/:toolId', async (req, res) => {
  const removed = unbindTool(req.params.toolId);
  const report = await runDoctorCheck({ forceScan: false });
  res.json({ removed, report });
});

doctorRouter.get('/install/:toolId', async (req, res) => {
  const { toolId } = req.params;

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const sendEvent = (event: string, data: unknown) => {
    if (res.writableEnded || res.destroyed) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  try {
    await streamToolInstall(toolId, {
      onJobStart: (jobId, command) => sendEvent('job', { jobId, command }),
      onOutput: (chunk, stream) => sendEvent('output', { chunk, stream }),
      onDone: (result) => {
        sendEvent('done', result);
        if (!res.writableEnded) res.end();
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    sendEvent('done', {
      ok: false,
      exitCode: 1,
      error: msg,
    });
    if (!res.writableEnded) res.end();
  }
});

doctorRouter.post('/cancel/:jobId', (req, res) => {
  const cancelled = cancelInstallJob(req.params.jobId);
  res.json({ cancelled });
});
