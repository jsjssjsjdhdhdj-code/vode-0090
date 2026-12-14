import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { AppSettings, SettingsSchema } from '../schemas/project.js';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');

export function atomicWriteJson(filePath: string, data: unknown): void {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpPath = `${filePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

export function getDefaultSettings(): AppSettings {
  return SettingsSchema.parse({
    theme: 'blue-night',
    defaultLanguage: 'ar-SA',
    defaultResolution: '1080p',
    defaultFps: 30,
    projectsFolder: 'projects',
    githubRepoUrl: 'https://github.com/videoshow-studio/videoshow-studio',
    narratorProtection: {
      globalSfxPct: 25,
      ceilingPct: 45,
      targetLufs: -14,
      autoDucking: true,
    },
    ai: {
      provider: 'gemini',
      baseUrl: '',
      textModel: 'gemini-4-hydrogen',
      visionModel: 'gemini-4-hydrogen',
      imageModel: 'gemini-3.1-flash-lite-image',
      hasApiKey: false,
      apiKey: '',
    },
  });
}

export function loadSettings(): AppSettings {
  if (!fs.existsSync(SETTINGS_FILE)) {
    const defaults = getDefaultSettings();
    atomicWriteJson(SETTINGS_FILE, defaults);
    return defaults;
  }
  try {
    const raw = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8'));
    const parsed = SettingsSchema.parse(raw);
    let migrated = false;
    if (parsed.ai.textModel === 'gemini-2.5-flash') {
      parsed.ai.textModel = 'gemini-4-hydrogen';
      migrated = true;
    }
    if (parsed.ai.visionModel === 'gemini-2.5-flash') {
      parsed.ai.visionModel = 'gemini-4-hydrogen';
      migrated = true;
    }
    if (parsed.ai.imageModel === 'gemini-2.5-flash-image') {
      parsed.ai.imageModel = 'gemini-3.1-flash-lite-image';
      migrated = true;
    }
    if (migrated) {
      atomicWriteJson(SETTINGS_FILE, parsed);
    }
    return parsed;
  } catch {
    const defaults = getDefaultSettings();
    atomicWriteJson(SETTINGS_FILE, defaults);
    return defaults;
  }
}

export function saveSettings(partial: Partial<AppSettings>): AppSettings {
  const current = loadSettings();
  const merged = SettingsSchema.parse({
    ...current,
    ...partial,
    narratorProtection: {
      ...current.narratorProtection,
      ...(partial.narratorProtection || {}),
    },
    ai: {
      ...current.ai,
      ...(partial.ai || {}),
      hasApiKey:
        partial.ai?.apiKey !== undefined
          ? partial.ai.apiKey.trim().length > 0
          : current.ai.apiKey.trim().length > 0,
    },
  });
  atomicWriteJson(SETTINGS_FILE, merged);
  return merged;
}

export function getRedactedSettings(): Omit<AppSettings, 'ai'> & {
  ai: Omit<AppSettings['ai'], 'apiKey'>;
} {
  const s = loadSettings();
  const { apiKey: _secret, ...safeAi } = s.ai;
  return {
    ...s,
    ai: {
      ...safeAi,
      hasApiKey: s.ai.apiKey.trim().length > 0,
    },
  };
}
