import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  Project,
  ProjectSchema,
  STEP_IDS,
  StepId,
  StepRecord,
} from '../schemas/project.js';
import { atomicWriteJson } from './settingsStorage.js';
import { appendLog } from './logs.js';

export function getDefaultProjectsRoot(): string {
  return path.resolve(process.cwd(), 'projects');
}

function buildInitialSteps(now: string): Record<StepId, StepRecord> {
  const steps = {} as Record<StepId, StepRecord>;
  for (const id of STEP_IDS) {
    steps[id] = {
      id,
      status: id === 'inputs' ? 'current' : 'locked',
      approved: false,
      approvedAt: null,
      updatedAt: now,
      warningMessage: null,
      needsRegeneration: false,
    };
  }
  return steps;
}

function slugifyId(name: string): string {
  const ascii = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  const short = crypto.randomBytes(3).toString('hex');
  return ascii ? `${ascii}-${short}` : `proj-${short}`;
}

export function generateSceneThumbnailDataUri(accentHex: string, title: string): string {
  const safeTitle = title
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="#1e293b"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="45%" r="55%">
      <stop offset="0%" stop-color="${accentHex}" stop-opacity="0.32"/>
      <stop offset="100%" stop-color="${accentHex}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="640" height="360" fill="url(#bg)"/>
  <rect width="640" height="360" fill="url(#glow)"/>
  <rect x="34" y="28" width="572" height="304" rx="14" fill="none" stroke="#334155" stroke-width="1.5" stroke-dasharray="6 6"/>
  <circle cx="556" cy="68" r="24" fill="#1e293b" stroke="${accentHex}" stroke-width="2.5"/>
  <circle cx="556" cy="64" r="8" fill="#f8fafc"/>
  <path d="M542 82c4-8 24-8 28 0" fill="#f8fafc"/>
  <rect x="86" y="106" width="160" height="142" rx="14" fill="#172554" stroke="#3b82f6" stroke-width="2"/>
  <circle cx="166" cy="154" r="26" fill="#fde68a" stroke="#0f172a" stroke-width="3"/>
  <circle cx="158" cy="150" r="3" fill="#0f172a"/>
  <circle cx="174" cy="150" r="3" fill="#0f172a"/>
  <path d="M158 164q8 6 16 0" fill="none" stroke="#0f172a" stroke-width="2.5" stroke-linecap="round"/>
  <rect x="284" y="114" width="248" height="22" rx="6" fill="#334155"/>
  <rect x="284" y="150" width="192" height="16" rx="5" fill="#475569"/>
  <rect x="284" y="182" width="218" height="16" rx="5" fill="#334155"/>
  <rect x="120" y="274" width="400" height="36" rx="10" fill="#020617" fill-opacity="0.82"/>
  <text x="320" y="298" text-anchor="middle" fill="#f8fafc" font-family="sans-serif" font-size="16" font-weight="600">${safeTitle}</text>
</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function ensureProjectDirs(projectDir: string): void {
  const subdirs = [
    '',
    'inputs',
    'audio',
    'scenes',
    'assets',
    'renders',
    'logs',
    'snapshots',
  ];
  for (const sub of subdirs) {
    const target = sub ? path.join(projectDir, sub) : projectDir;
    if (!fs.existsSync(target)) {
      fs.mkdirSync(target, { recursive: true });
    }
  }
}

export function createProject(
  params: { name: string; isDemo?: boolean },
  projectsRoot = getDefaultProjectsRoot()
): Project {
  const now = new Date().toISOString();
  const id = params.isDemo ? `demo-${crypto.randomBytes(2).toString('hex')}` : slugifyId(params.name);
  const projectDir = path.join(projectsRoot, id);
  ensureProjectDirs(projectDir);

  const project: Project = ProjectSchema.parse({
    id,
    name: params.name.trim(),
    isDemo: Boolean(params.isDemo),
    createdAt: now,
    updatedAt: now,
    currentStep: 'inputs',
    thumbnailSvg: generateSceneThumbnailDataUri('#608aff', params.name.trim()),
    stats: {
      sceneCount: 0,
      durationSec: 0,
      exportedReady: false,
    },
    steps: buildInitialSteps(now),
    inputs: {
      ideaSource: 'title',
      niche: '',
      title: params.name.trim(),
      language: 'ar-SA',
      targetDurationSec: 180,
      tone: 'سرد قصصي مشوق',
      rawScript: '',
      cleanScript: '',
      cleanScriptApproved: false,
    },
  });

  atomicWriteJson(path.join(projectDir, 'project.json'), project);
  appendLog({
    level: 'info',
    module: 'projects',
    message: `تم إنشاء مشروع جديد: ${project.name}`,
    projectId: project.id,
    projectsRoot,
  });

  return project;
}

export function createDemoProject(projectsRoot = getDefaultProjectsRoot()): Project {
  const now = new Date().toISOString();
  const demoId = 'demo-millionaires-ar';
  const projectDir = path.join(projectsRoot, demoId);
  ensureProjectDirs(projectDir);

  const sampleScript =
    'الناس كلها صارت مليونيرات في عشر دقائق، إلا شخص واحد وهو فيصل. رصيده ظل واقف على مئة دولار بس، والكل ضحك عليه وقالوا إنه أغبى إنسان على وجه الأرض. في دقائق انقلبت المدينة كلها احتفال، مديره رمى أوراق الشركة، وراعي البقالة قفل محله، وأخته نورة دخلت المول تشتري أحدث هاتف.';

  const project: Project = ProjectSchema.parse({
    id: demoId,
    name: 'مشروع تجريبي — فيصل والمليونيرات',
    isDemo: true,
    createdAt: now,
    updatedAt: now,
    currentStep: 'inputs',
    thumbnailSvg: generateSceneThumbnailDataUri('#34d399', 'قصة فيصل — مشروع تجريبي'),
    stats: {
      sceneCount: 6,
      durationSec: 45,
      exportedReady: false,
    },
    steps: {
      inputs: {
        id: 'inputs',
        status: 'current',
        approved: false,
        approvedAt: null,
        updatedAt: now,
        warningMessage: null,
        needsRegeneration: false,
      },
      audio: {
        id: 'audio',
        status: 'locked',
        approved: false,
        approvedAt: null,
        updatedAt: now,
        warningMessage: null,
        needsRegeneration: false,
      },
      scenes: {
        id: 'scenes',
        status: 'locked',
        approved: false,
        approvedAt: null,
        updatedAt: now,
        warningMessage: null,
        needsRegeneration: false,
      },
      motion: {
        id: 'motion',
        status: 'locked',
        approved: false,
        approvedAt: null,
        updatedAt: now,
        warningMessage: null,
        needsRegeneration: false,
      },
      sfx: {
        id: 'sfx',
        status: 'locked',
        approved: false,
        approvedAt: null,
        updatedAt: now,
        warningMessage: null,
        needsRegeneration: false,
      },
      export: {
        id: 'export',
        status: 'locked',
        approved: false,
        approvedAt: null,
        updatedAt: now,
        warningMessage: null,
        needsRegeneration: false,
      },
    },
    inputs: {
      ideaSource: 'script',
      niche: 'قصص قصيرة خيالية مشوّقة',
      title: 'الناس كلها صارت مليونيرات إلا شخص واحد!',
      language: 'ar-SA',
      targetDurationSec: 45,
      tone: 'سرد قصصي مشوق وساخر',
      rawScript: sampleScript,
      cleanScript: sampleScript,
      cleanScriptApproved: false,
    },
    audioSummary: {
      filename: 'demo-narration.wav',
      durationSec: 45,
      transcriptFormat: 'json',
      transcriptFilename: 'demo-transcript.json',
      wordCount: 52,
    },
  });

  atomicWriteJson(path.join(projectDir, 'project.json'), project);
  fs.writeFileSync(path.join(projectDir, 'inputs', 'script.txt'), sampleScript, 'utf8');
  atomicWriteJson(path.join(projectDir, 'inputs', 'demo-transcript.json'), {
    language: 'ar',
    durationSec: 45,
    words: sampleScript.split(/\s+/).map((word, idx) => ({
      word,
      startMs: idx * 840,
      endMs: (idx + 1) * 840 - 40,
    })),
  });

  appendLog({
    level: 'info',
    module: 'projects',
    message: 'تم تجهيز المشروع التجريبي دون الحاجة لمفتاح API',
    projectId: project.id,
    projectsRoot,
  });

  return project;
}

export function listProjects(projectsRoot = getDefaultProjectsRoot()): Project[] {
  if (!fs.existsSync(projectsRoot)) {
    fs.mkdirSync(projectsRoot, { recursive: true });
    return [];
  }

  const dirs = fs.readdirSync(projectsRoot, { withFileTypes: true });
  const projects: Project[] = [];

  for (const dirent of dirs) {
    if (!dirent.isDirectory()) continue;
    const jsonPath = path.join(projectsRoot, dirent.name, 'project.json');
    if (!fs.existsSync(jsonPath)) continue;
    try {
      const parsed = ProjectSchema.parse(JSON.parse(fs.readFileSync(jsonPath, 'utf8')));
      projects.push(parsed);
    } catch {
      // Ignore corrupt directories rather than crashing home list
    }
  }

  return projects.sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
}

export function getProject(
  projectId: string,
  projectsRoot = getDefaultProjectsRoot()
): Project | null {
  const safeId = path.basename(projectId);
  const jsonPath = path.join(projectsRoot, safeId, 'project.json');
  if (!fs.existsSync(jsonPath)) return null;
  const raw = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  return ProjectSchema.parse(raw);
}

export function saveProjectSnapshot(
  project: Project,
  reason: string,
  projectsRoot = getDefaultProjectsRoot()
): string {
  const safeId = path.basename(project.id);
  const snapshotsDir = path.join(projectsRoot, safeId, 'snapshots');
  if (!fs.existsSync(snapshotsDir)) {
    fs.mkdirSync(snapshotsDir, { recursive: true });
  }
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `${stamp}-${reason.replace(/[^a-zA-Z0-9_-]/g, '_')}.json`;
  const target = path.join(snapshotsDir, filename);
  atomicWriteJson(target, project);
  return filename;
}

export function applyStepEditInvalidation(project: Project, editedStep: StepId): Project {
  const now = new Date().toISOString();
  const editedIdx = STEP_IDS.indexOf(editedStep);
  const nextSteps: Record<StepId, StepRecord> = { ...project.steps };

  const currentStepState = nextSteps[editedStep];
  if (currentStepState.approved) {
    nextSteps[editedStep] = {
      ...currentStepState,
      status: 'current',
      approved: false,
      approvedAt: null,
      updatedAt: now,
    };
  }

  for (let i = editedIdx + 1; i < STEP_IDS.length; i++) {
    const depId = STEP_IDS[i];
    const dep = nextSteps[depId];
    if (dep.status !== 'locked') {
      nextSteps[depId] = {
        ...dep,
        status: 'needs-review',
        approved: false,
        needsRegeneration: true,
        updatedAt: now,
        warningMessage: 'تم تعديل خطوة سابقة؛ يُرجى مراجعة هذه الخطوة أو إعادة توليد المتأثر فقط.',
      };
    }
  }

  return {
    ...project,
    updatedAt: now,
    currentStep: editedStep,
    steps: nextSteps,
  };
}

export function approveStep(project: Project, stepId: StepId): Project {
  const now = new Date().toISOString();
  const idx = STEP_IDS.indexOf(stepId);

  for (let i = 0; i < idx; i++) {
    const prev = project.steps[STEP_IDS[i]];
    if (!prev.approved) {
      throw new Error(`لا يمكن اعتماد خطوة "${stepId}" قبل اعتماد الخطوات السابقة.`);
    }
  }

  const nextSteps: Record<StepId, StepRecord> = { ...project.steps };
  nextSteps[stepId] = {
    ...nextSteps[stepId],
    status: 'done',
    approved: true,
    approvedAt: now,
    updatedAt: now,
    needsRegeneration: false,
    warningMessage: null,
  };

  let nextCurrent: StepId = stepId;
  if (idx + 1 < STEP_IDS.length) {
    const nextId = STEP_IDS[idx + 1];
    nextCurrent = nextId;
    if (nextSteps[nextId].status === 'locked') {
      nextSteps[nextId] = {
        ...nextSteps[nextId],
        status: 'current',
        updatedAt: now,
      };
    }
  }

  return {
    ...project,
    updatedAt: now,
    currentStep: nextCurrent,
    steps: nextSteps,
  };
}

export function updateProject(
  projectId: string,
  updater: (current: Project) => Project,
  projectsRoot = getDefaultProjectsRoot()
): Project {
  const current = getProject(projectId, projectsRoot);
  if (!current) {
    throw new Error(`المشروع غير موجود: ${projectId}`);
  }
  const updated = ProjectSchema.parse({
    ...updater(current),
    id: current.id,
    updatedAt: new Date().toISOString(),
  });
  atomicWriteJson(path.join(projectsRoot, current.id, 'project.json'), updated);
  return updated;
}

export function deleteProject(
  projectId: string,
  projectsRoot = getDefaultProjectsRoot()
): boolean {
  const safeId = path.basename(projectId);
  const targetDir = path.join(projectsRoot, safeId);
  if (!fs.existsSync(targetDir)) return false;
  fs.rmSync(targetDir, { recursive: true, force: true });
  appendLog({
    level: 'info',
    module: 'projects',
    message: `تم حذف المشروع (${safeId})`,
    projectsRoot,
  });
  return true;
}
