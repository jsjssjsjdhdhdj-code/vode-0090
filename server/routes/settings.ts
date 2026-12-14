import fs from 'fs';
import path from 'path';
import { Router } from 'express';
import { z } from 'zod';
import { getRedactedSettings, saveSettings } from '../services/settingsStorage.js';
import { readLogs } from '../services/logs.js';
import { runDoctorCheck, getOsLabel, getPlatformKey } from '../services/doctor.js';
import { getProject } from '../services/projectStorage.js';
import { SettingsSchema } from '../schemas/project.js';

export const settingsRouter = Router();

function getAppVersion(): string {
  const vPath = path.resolve(process.cwd(), 'VERSION');
  if (fs.existsSync(vPath)) {
    return fs.readFileSync(vPath, 'utf8').trim();
  }
  return '1.0.0';
}

settingsRouter.get('/', (_req, res) => {
  res.json({ settings: getRedactedSettings() });
});

settingsRouter.put('/', (req, res) => {
  const parsed = SettingsSchema.partial().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'تعذّر حفظ الإعدادات',
      reason: parsed.error.issues[0]?.message || 'صيغة الإعدادات غير صالحة',
      fix: 'راجع القيم المدخلة في نافذة الإعدادات.',
    });
    return;
  }

  try {
    saveSettings(parsed.data);
    res.json({ settings: getRedactedSettings() });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    res.status(500).json({
      error: 'فشل حفظ ملف الإعدادات',
      reason: msg,
      fix: 'تأكد من صلاحيات الكتابة في مجلد data/.',
    });
  }
});

settingsRouter.get('/info', (_req, res) => {
  const platform = getPlatformKey();
  res.json({
    name: 'VideoShow Studio',
    version: getAppVersion(),
    platform,
    osLabel: getOsLabel(platform),
    nodeVersion: process.version,
  });
});

settingsRouter.get('/logs', (req, res) => {
  const level = (req.query.level as string) || 'all';
  const search = (req.query.search as string) || '';
  const projectId = (req.query.projectId as string) || undefined;
  const logs = readLogs({
    projectId,
    level: level as 'all' | 'info' | 'warn' | 'error' | 'debug',
    search,
    limit: 200,
  });
  res.json({ logs });
});

settingsRouter.post('/issue-report', async (req, res) => {
  const bodySchema = z.object({
    projectId: z.string().optional(),
    userDescription: z.string().default(''),
    errorDetails: z.string().default(''),
  });
  const parsed = bodySchema.safeParse(req.body || {});
  const data = parsed.success
    ? parsed.data
    : { projectId: undefined, userDescription: '', errorDetails: '' };

  const doctor = await runDoctorCheck();
  const project = data.projectId ? getProject(data.projectId) : null;
  const logs = readLogs({ projectId: data.projectId, limit: 200 });
  const safeSettings = getRedactedSettings();

  const lines = [
    '=== VideoShow Studio Issue Report ===',
    `App Version: ${getAppVersion()}`,
    `OS: ${doctor.osLabel}`,
    `Timestamp: ${new Date().toISOString()}`,
    `Current Project: ${project ? `${project.name} (${project.id})` : 'None'}`,
    `Current Step: ${project ? project.currentStep : 'Home'}`,
    '',
    '--- User Description ---',
    data.userDescription.trim() || '(لم يضف المستخدم وصفاً)',
    '',
    '--- Error Details ---',
    data.errorDetails.trim() || '(لا توجد تفاصيل خطأ محددة)',
    '',
    '--- Doctor Tool Versions ---',
    ...doctor.tools.map(
      (t) =>
        `- ${t.id} (${t.required ? 'required' : 'optional'}): ${t.status} | version=${t.version ?? 'n/a'} | path=${t.path ?? 'n/a'}`
    ),
    '',
    '--- Project / App Config (Secrets Redacted) ---',
    JSON.stringify(
      {
        settings: safeSettings,
        projectStats: project?.stats ?? null,
        projectSteps: project?.steps ?? null,
      },
      null,
      2
    ),
    '',
    `--- Last ${logs.length} Log Lines ---`,
    ...logs.map((l) => `[${l.timestamp}] [${l.level.toUpperCase()}] [${l.module}] ${l.message}`),
  ];

  res.json({ reportText: lines.join('\n') });
});
