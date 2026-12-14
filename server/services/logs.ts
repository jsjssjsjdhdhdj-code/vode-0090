import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { LogEntry, LogLevel } from '../schemas/project.js';

const APP_DATA_DIR = path.resolve(process.cwd(), 'data');
const APP_LOG_FILE = path.join(APP_DATA_DIR, 'app.jsonl');

function ensureDir(dirPath: string): void {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

export function appendLog(params: {
  level: LogLevel;
  module: string;
  message: string;
  projectId?: string;
  details?: Record<string, unknown>;
  projectsRoot?: string;
}): LogEntry {
  const entry: LogEntry = {
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    level: params.level,
    module: params.module,
    message: params.message,
    projectId: params.projectId,
    details: params.details,
  };

  const line = JSON.stringify(entry) + '\n';

  ensureDir(APP_DATA_DIR);
  fs.appendFileSync(APP_LOG_FILE, line, 'utf8');

  if (params.projectId) {
    const root = params.projectsRoot || path.resolve(process.cwd(), 'projects');
    const projectLogDir = path.join(root, params.projectId, 'logs');
    if (fs.existsSync(path.join(root, params.projectId))) {
      ensureDir(projectLogDir);
      fs.appendFileSync(path.join(projectLogDir, 'events.jsonl'), line, 'utf8');
    }
  }

  return entry;
}

export function readLogs(options?: {
  projectId?: string;
  level?: LogLevel | 'all';
  search?: string;
  limit?: number;
  projectsRoot?: string;
}): LogEntry[] {
  const limit = options?.limit ?? 200;
  let targetFile = APP_LOG_FILE;

  if (options?.projectId) {
    const root = options.projectsRoot || path.resolve(process.cwd(), 'projects');
    const projectLogFile = path.join(root, options.projectId, 'logs', 'events.jsonl');
    if (fs.existsSync(projectLogFile)) {
      targetFile = projectLogFile;
    }
  }

  if (!fs.existsSync(targetFile)) {
    return [];
  }

  const raw = fs.readFileSync(targetFile, 'utf8');
  const lines = raw
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const parsed: LogEntry[] = [];
  for (const line of lines) {
    try {
      const obj = JSON.parse(line) as LogEntry;
      if (options?.level && options.level !== 'all' && obj.level !== options.level) {
        continue;
      }
      if (options?.search) {
        const q = options.search.toLowerCase();
        const hay = `${obj.module} ${obj.message} ${obj.level}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }
      parsed.push(obj);
    } catch {
      // Skip malformed log line without crashing viewer
    }
  }

  return parsed.slice(-limit).reverse();
}
