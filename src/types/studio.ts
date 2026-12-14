export type StepId = 'inputs' | 'audio' | 'scenes' | 'motion' | 'sfx' | 'export';

export type StepStatus = 'locked' | 'current' | 'done' | 'warning' | 'needs-review';

export type ThemeId = 'blue-night' | 'calm-forest' | 'day';

export type AiProviderKind = 'gemini' | 'claude' | 'openai-compatible';

export interface StepRecord {
  id: StepId;
  status: StepStatus;
  approved: boolean;
  approvedAt: string | null;
  updatedAt: string;
  warningMessage?: string | null;
  needsRegeneration: boolean;
}

export interface ProjectInputs {
  ideaSource: 'suggestions' | 'title' | 'script';
  niche: string;
  title: string;
  language: string;
  targetDurationSec: number;
  tone: string;
  rawScript: string;
  cleanScript: string;
  cleanScriptApproved: boolean;
}

export interface Project {
  id: string;
  name: string;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
  currentStep: StepId;
  thumbnailSvg?: string;
  stats: {
    sceneCount: number;
    durationSec: number;
    exportedReady: boolean;
  };
  steps: Record<StepId, StepRecord>;
  inputs: ProjectInputs;
  audioSummary: {
    filename: string | null;
    durationSec: number;
    transcriptFormat: 'none' | 'json' | 'srt' | 'vtt';
    transcriptFilename: string | null;
    wordCount: number;
  };
  sfxConfig: {
    globalLevelPct: number;
    maxCeilingPct: number;
    autoDucking: boolean;
    sfxCount: number;
  };
  exportConfig: {
    resolution: '1080p' | '1440p' | '4k';
    fps: 30 | 60;
    crf: number;
    lastExportedAt: string | null;
    lastOutputPath: string | null;
  };
}

export interface DiscoveredCandidate {
  path: string;
  version: string;
  probeCommand?: string;
  rawOutput?: string;
}

export interface DoctorAlertNotification {
  id: string;
  toolId: string;
  severity: 'error' | 'warn' | 'info';
  title: string;
  reason: string;
  fix: string;
  diagnosedByAi: boolean;
  timestamp: string;
}

export interface ToolCheckResult {
  id: string;
  name: string;
  purpose: string;
  required: boolean;
  status: 'found' | 'missing' | 'outdated' | 'removed';
  version: string | null;
  minVersion: string;
  path: string | null;
  probeCommand: string | null;
  probeOutput: string | null;
  bound: boolean;
  boundAt: string | null;
  discoveredVersions: DiscoveredCandidate[];
  wasRemoved: boolean;
  previousBoundPath: string | null;
  installCommand: string;
  installSource: string;
  requiresAdmin: boolean;
  requiresRestart: boolean;
  manualHint: string;
  useVenv: boolean;
  errorDetail: string | null;
}

export interface DoctorReport {
  checkedAt: string;
  platform: 'win32' | 'darwin' | 'linux';
  osLabel: string;
  isCloudPreview: boolean;
  hostSummary: string;
  venvPath: string;
  venvExists: boolean;
  requiredHealthy: boolean;
  missingRequiredIds: string[];
  notifications: DoctorAlertNotification[];
  tools: ToolCheckResult[];
}

export interface AppSettings {
  theme: ThemeId;
  defaultLanguage: string;
  defaultResolution: '1080p' | '1440p' | '4k';
  defaultFps: 30 | 60;
  projectsFolder: string;
  githubRepoUrl: string;
  narratorProtection: {
    globalSfxPct: number;
    ceilingPct: number;
    targetLufs: number;
    autoDucking: boolean;
  };
  ai: {
    provider: AiProviderKind;
    baseUrl: string;
    textModel: string;
    visionModel: string;
    imageModel: string;
    hasApiKey: boolean;
    apiKey?: string;
  };
}

export interface LogEntry {
  id: string;
  timestamp: string;
  level: 'info' | 'warn' | 'error' | 'debug';
  module: string;
  message: string;
  projectId?: string;
}

export interface AppInfo {
  name: string;
  version: string;
  platform: string;
  osLabel: string;
  nodeVersion: string;
}

export interface StructuredAppError {
  error: string;
  reason: string;
  fix: string;
}

export interface BottomNotification {
  id: string;
  severity: 'error' | 'warn' | 'info' | 'success';
  title: string;
  reason?: string;
  fix?: string;
  diagnosedByAi?: boolean;
  timestamp: string;
}

export interface IdeaCandidate {
  title: string;
  angle: string;
  rationale: string;
}

export interface CleanScriptReport {
  originalText: string;
  cleanText: string;
  wordCount: number;
  changedCount: number;
  warnings: Array<{
    type: 'long-sentence' | 'numeral-or-symbol';
    original: string;
    suggestion: string;
    message: string;
  }>;
  diffSummary: string[];
}
