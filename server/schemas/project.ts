import { z } from 'zod';

export const STEP_IDS = [
  'inputs',
  'audio',
  'scenes',
  'motion',
  'sfx',
  'export',
] as const;

export type StepId = (typeof STEP_IDS)[number];

export const StepIdSchema = z.enum(STEP_IDS);

export const StepStatusSchema = z.enum([
  'locked',
  'current',
  'done',
  'warning',
  'needs-review',
]);

export type StepStatus = z.infer<typeof StepStatusSchema>;

export const StepRecordSchema = z.object({
  id: StepIdSchema,
  status: StepStatusSchema,
  approved: z.boolean(),
  approvedAt: z.string().nullable(),
  updatedAt: z.string(),
  warningMessage: z.string().nullable().optional(),
  needsRegeneration: z.boolean().default(false),
});

export type StepRecord = z.infer<typeof StepRecordSchema>;

export const ProjectInputsSchema = z.object({
  ideaSource: z.enum(['suggestions', 'title', 'script']).default('title'),
  niche: z.string().default(''),
  title: z.string().default(''),
  language: z.string().default('ar-SA'),
  targetDurationSec: z.number().int().min(15).max(3600).default(180),
  tone: z.string().default('سرد قصصي مشوق'),
  rawScript: z.string().default(''),
  cleanScript: z.string().default(''),
  cleanScriptApproved: z.boolean().default(false),
});

export const ProjectSummaryStatsSchema = z.object({
  sceneCount: z.number().int().min(0).default(0),
  durationSec: z.number().min(0).default(0),
  exportedReady: z.boolean().default(false),
});

export const ProjectSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(120),
  isDemo: z.boolean().default(false),
  createdAt: z.string(),
  updatedAt: z.string(),
  currentStep: StepIdSchema.default('inputs'),
  thumbnailSvg: z.string().optional(),
  stats: ProjectSummaryStatsSchema,
  steps: z.record(StepIdSchema, StepRecordSchema),
  inputs: ProjectInputsSchema,
  audioSummary: z
    .object({
      filename: z.string().nullable().default(null),
      durationSec: z.number().default(0),
      transcriptFormat: z.enum(['none', 'json', 'srt', 'vtt']).default('none'),
      transcriptFilename: z.string().nullable().default(null),
      wordCount: z.number().int().default(0),
    })
    .default({
      filename: null,
      durationSec: 0,
      transcriptFormat: 'none',
      transcriptFilename: null,
      wordCount: 0,
    }),
  sfxConfig: z
    .object({
      globalLevelPct: z.number().min(0).max(100).default(25),
      maxCeilingPct: z.number().min(5).max(45).default(39),
      autoDucking: z.boolean().default(true),
      sfxCount: z.number().int().default(0),
    })
    .default({
      globalLevelPct: 25,
      maxCeilingPct: 39,
      autoDucking: true,
      sfxCount: 0,
    }),
  exportConfig: z
    .object({
      resolution: z.enum(['1080p', '1440p', '4k']).default('1080p'),
      fps: z.union([z.literal(30), z.literal(60)]).default(30),
      crf: z.number().int().min(14).max(32).default(18),
      lastExportedAt: z.string().nullable().default(null),
      lastOutputPath: z.string().nullable().default(null),
    })
    .default({
      resolution: '1080p',
      fps: 30,
      crf: 18,
      lastExportedAt: null,
      lastOutputPath: null,
    }),
});

export type Project = z.infer<typeof ProjectSchema>;

export const ThemeIdSchema = z.enum(['blue-night', 'calm-forest', 'day']);
export type ThemeId = z.infer<typeof ThemeIdSchema>;

export const SettingsSchema = z.object({
  theme: ThemeIdSchema.default('blue-night'),
  defaultLanguage: z.string().default('ar-SA'),
  defaultResolution: z.enum(['1080p', '1440p', '4k']).default('1080p'),
  defaultFps: z.union([z.literal(30), z.literal(60)]).default(30),
  projectsFolder: z.string().default('projects'),
  githubRepoUrl: z.string().default('https://github.com/videoshow-studio/videoshow-studio'),
  narratorProtection: z.object({
    globalSfxPct: z.number().min(0).max(100).default(25),
    ceilingPct: z.number().min(5).max(45).default(45),
    targetLufs: z.number().min(-24).max(-10).default(-14),
    autoDucking: z.boolean().default(true),
  }),
  ai: z.object({
    provider: z.enum(['gemini', 'claude', 'openai-compatible']).default('gemini'),
    baseUrl: z.string().default(''),
    textModel: z.string().default('gemini-4-hydrogen'),
    visionModel: z.string().default('gemini-4-hydrogen'),
    imageModel: z.string().default('gemini-3.1-flash-lite-image'),
    hasApiKey: z.boolean().default(false),
    apiKey: z.string().default(''),
  }),
});

export type AppSettings = z.infer<typeof SettingsSchema>;

export const LogLevelSchema = z.enum(['info', 'warn', 'error', 'debug']);
export type LogLevel = z.infer<typeof LogLevelSchema>;

export const LogEntrySchema = z.object({
  id: z.string(),
  timestamp: z.string(),
  level: LogLevelSchema,
  module: z.string(),
  message: z.string(),
  projectId: z.string().optional(),
  details: z.record(z.string(), z.unknown()).optional(),
});

export type LogEntry = z.infer<typeof LogEntrySchema>;

export const ToolPlatformInstallSchema = z.object({
  command: z.string().min(1),
  source: z.string().min(1),
  requiresAdmin: z.boolean().optional(),
  requiresRestart: z.boolean().optional(),
  manualHint: z.string().min(1),
});

export const ToolDefinitionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  purpose: z.string().min(1),
  required: z.boolean(),
  detectCommand: z.string().min(1),
  fallbackDetectCommands: z.array(z.string()).optional(),
  minVersion: z.string().min(1),
  useVenv: z.boolean().optional(),
  install: z.object({
    win32: ToolPlatformInstallSchema,
    darwin: ToolPlatformInstallSchema,
    linux: ToolPlatformInstallSchema,
  }),
});

export const ToolsRegistrySchema = z.object({
  tools: z.array(ToolDefinitionSchema),
});

export type ToolDefinition = z.infer<typeof ToolDefinitionSchema>;
