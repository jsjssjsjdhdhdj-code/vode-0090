import fs from 'fs';
import path from 'path';
import os from 'os';
import crypto from 'crypto';
import { execFile, spawn, ChildProcess } from 'child_process';
import { promisify } from 'util';
import { ToolDefinition, ToolsRegistrySchema } from '../schemas/project.js';
import { appendLog } from './logs.js';
import { atomicWriteJson } from './settingsStorage.js';
import { diagnoseToolOrPipelineError } from './aiBrain.js';

const execFileAsync = promisify(execFile);

export type SupportedPlatform = 'win32' | 'darwin' | 'linux';
export type ToolCheckState = 'found' | 'missing' | 'outdated' | 'removed';

export interface DiscoveredCandidate {
  path: string;
  version: string;
  probeCommand?: string;
  rawOutput?: string;
}

export interface ToolBindingRecord {
  id: string;
  boundPath: string;
  boundVersion: string;
  boundAt: string;
  discoveredVersions: DiscoveredCandidate[];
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
  status: ToolCheckState;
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
  platform: SupportedPlatform;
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

export interface SemverTuple {
  major: number;
  minor: number;
  patch: number;
  raw: string;
}

const BINDINGS_FILE = path.resolve(process.cwd(), 'data', 'tool-bindings.json');

export function getPlatformKey(platform: NodeJS.Platform = process.platform): SupportedPlatform {
  if (platform === 'win32') return 'win32';
  if (platform === 'darwin') return 'darwin';
  return 'linux';
}

export function getOsLabel(platform: SupportedPlatform): string {
  switch (platform) {
    case 'win32':
      return `Windows (${os.release()})`;
    case 'darwin':
      return `macOS (${os.release()})`;
    case 'linux':
      return `Linux (${os.release()})`;
  }
}

export function parseVersion(output: string): SemverTuple | null {
  const cleaned = output.trim();
  if (!cleaned) return null;
  const match = cleaned.match(/v?(\d+)\.(\d+)(?:\.(\d+))?/i);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3] ?? 0),
    raw: `${match[1]}.${match[2]}.${match[3] ?? 0}`,
  };
}

export function compareVersions(found: string, minRequired: string): number {
  const a = parseVersion(found);
  const b = parseVersion(minRequired);
  if (!a || !b) return -1;
  if (a.major !== b.major) return a.major > b.major ? 1 : -1;
  if (a.minor !== b.minor) return a.minor > b.minor ? 1 : -1;
  if (a.patch !== b.patch) return a.patch > b.patch ? 1 : -1;
  return 0;
}

export function selectNewestCandidate(
  candidates: DiscoveredCandidate[]
): DiscoveredCandidate | null {
  if (candidates.length === 0) return null;
  const sorted = [...candidates].sort((a, b) => compareVersions(b.version, a.version));
  return sorted[0];
}

export function loadToolBindings(bindingsFile = BINDINGS_FILE): Record<string, ToolBindingRecord> {
  if (!fs.existsSync(bindingsFile)) return {};
  try {
    return JSON.parse(fs.readFileSync(bindingsFile, 'utf8')) as Record<string, ToolBindingRecord>;
  } catch {
    return {};
  }
}

export function saveToolBindings(
  bindings: Record<string, ToolBindingRecord>,
  bindingsFile = BINDINGS_FILE
): void {
  atomicWriteJson(bindingsFile, bindings);
}

export function unbindTool(toolId: string, bindingsFile = BINDINGS_FILE): boolean {
  const bindings = loadToolBindings(bindingsFile);
  if (!bindings[toolId]) return false;
  delete bindings[toolId];
  saveToolBindings(bindings, bindingsFile);
  return true;
}

export function loadToolsRegistry(): ToolDefinition[] {
  const registryPath = path.resolve(process.cwd(), 'server', 'config', 'tools.json');
  const raw = JSON.parse(fs.readFileSync(registryPath, 'utf8'));
  const parsed = ToolsRegistrySchema.parse(raw);
  return parsed.tools;
}

export function getVenvDir(): string {
  return path.resolve(process.cwd(), '.venv');
}

export function getVenvBinDir(platform: SupportedPlatform = getPlatformKey()): string {
  return path.join(getVenvDir(), platform === 'win32' ? 'Scripts' : 'bin');
}

function getAugmentedEnv(platform: SupportedPlatform): NodeJS.ProcessEnv {
  const env = { ...process.env };
  const sep = platform === 'win32' ? ';' : ':';
  const extraDirs: string[] = [getVenvBinDir(platform)];

  if (platform === 'win32') {
    const localApp = env.LOCALAPPDATA || '';
    const programFiles = env.ProgramFiles || 'C:\\Program Files';
    extraDirs.push(
      path.join(programFiles, 'nodejs'),
      path.join(localApp, 'Programs', 'Python', 'Python312'),
      path.join(localApp, 'Programs', 'Python', 'Python312', 'Scripts'),
      path.join(localApp, 'Programs', 'Python', 'Python313'),
      path.join(localApp, 'Programs', 'Python', 'Python311'),
      path.join(localApp, 'Microsoft', 'WinGet', 'Links'),
      'C:\\ffmpeg\\bin'
    );
  } else if (platform === 'darwin') {
    extraDirs.push('/opt/homebrew/bin', '/usr/local/bin', '/usr/bin');
  } else {
    extraDirs.push('/usr/local/bin', '/usr/bin', path.join(os.homedir(), '.local', 'bin'));
  }

  const currentPath = env.PATH || '';
  env.PATH = [...extraDirs.filter(Boolean), currentPath].join(sep);
  return env;
}

interface ProbeResult {
  version: string;
  rawOutput: string;
  command: string;
}

function shouldUseShell(binaryPath: string): boolean {
  return process.platform === 'win32' && /\.(cmd|bat)$/i.test(binaryPath);
}

function isWindowsStoreAliasStub(binPath: string, output: string): boolean {
  if (/windowsapps/i.test(binPath)) return true;
  if (/python was not found|microsoft store/i.test(output)) return true;
  return false;
}

async function runBinaryVersion(
  binaryPath: string,
  args: string[],
  env: NodeJS.ProcessEnv
): Promise<ProbeResult | null> {
  const command = `${binaryPath} ${args.join(' ')}`.trim();
  try {
    const { stdout, stderr } = await execFileAsync(binaryPath, args, {
      env,
      cwd: process.cwd(),
      timeout: 5000,
      shell: shouldUseShell(binaryPath),
    });
    const combined = `${stdout}\n${stderr}`.trim();
    if (!combined || isWindowsStoreAliasStub(binaryPath, combined)) {
      return null;
    }
    const parsed = parseVersion(combined);
    if (!parsed) {
      return null;
    }
    const firstLine = combined.split(/\r?\n/)[0]?.trim().slice(0, 140) || parsed.raw;
    return {
      version: parsed.raw,
      rawOutput: firstLine,
      command,
    };
  } catch {
    return null;
  }
}

function resolveCanonicalPath(filePath: string): string {
  try {
    return fs.realpathSync(filePath);
  } catch {
    return path.resolve(filePath);
  }
}

async function findAllPathsOnSystem(
  binaryNames: string[],
  platform: SupportedPlatform,
  env: NodeJS.ProcessEnv
): Promise<string[]> {
  const seenCanonical = new Set<string>();
  const uniquePaths: string[] = [];
  const venvBin = getVenvBinDir(platform);

  const addCandidate = (p: string) => {
    if (!p || !fs.existsSync(p)) return;
    if (platform === 'win32' && /windowsapps/i.test(p)) return;
    const canon = resolveCanonicalPath(p);
    if (!seenCanonical.has(canon)) {
      seenCanonical.add(canon);
      uniquePaths.push(canon);
    }
  };

  for (const name of binaryNames) {
    addCandidate(path.join(venvBin, platform === 'win32' ? `${name}.exe` : name));

    const finder = platform === 'win32' ? 'where' : 'which';
    const finderArgs = platform === 'win32' ? [name] : ['-a', name];
    try {
      const { stdout } = await execFileAsync(finder, finderArgs, { env, timeout: 4000 });
      for (const line of stdout.split(/\r?\n/)) {
        addCandidate(line.trim());
      }
    } catch {
      // Binary not found under this name
    }
  }

  // Check NVM Node versions on POSIX
  if (platform !== 'win32' && binaryNames.includes('node')) {
    const nvmDir = path.join(os.homedir(), '.nvm', 'versions', 'node');
    if (fs.existsSync(nvmDir)) {
      for (const entry of fs.readdirSync(nvmDir)) {
        addCandidate(path.join(nvmDir, entry, 'bin', 'node'));
      }
    }
  }

  return uniquePaths;
}

function getCandidateBinaryConfig(
  tool: ToolDefinition,
  platform: SupportedPlatform
): { names: string[]; versionArgs: string[] } {
  switch (tool.id) {
    case 'node':
      return { names: ['node'], versionArgs: ['--version'] };
    case 'python':
      return {
        names:
          platform === 'win32'
            ? ['python', 'python3']
            : ['python3.13', 'python3.12', 'python3.11', 'python3.10', 'python3', 'python'],
        versionArgs: ['--version'],
      };
    case 'ffmpeg':
      return { names: ['ffmpeg'], versionArgs: ['-version'] };
    case 'ffprobe':
      return { names: ['ffprobe'], versionArgs: ['-version'] };
    case 'manim':
      return {
        names: platform === 'win32' ? ['python', 'manim'] : ['python3', 'python', 'manim'],
        versionArgs: ['-m', 'manim', '--version'],
      };
    case 'auto-editor':
      return { names: ['auto-editor'], versionArgs: ['--version'] };
    default:
      return { names: [tool.id], versionArgs: ['--version'] };
  }
}

async function discoverCandidates(
  tool: ToolDefinition,
  platform: SupportedPlatform,
  env: NodeJS.ProcessEnv
): Promise<DiscoveredCandidate[]> {
  if (tool.id === 'hyperframes') {
    const localPkgPath = path.resolve(process.cwd(), 'node_modules', 'hyperframes', 'package.json');
    const localBinPath = path.resolve(
      process.cwd(),
      'node_modules',
      '.bin',
      platform === 'win32' ? 'hyperframes.cmd' : 'hyperframes'
    );
    if (fs.existsSync(localPkgPath) && fs.existsSync(localBinPath)) {
      const probe = await runBinaryVersion(localBinPath, ['--version'], env);
      try {
        const pkg = JSON.parse(fs.readFileSync(localPkgPath, 'utf8')) as { version?: string };
        const ver = probe?.version || pkg.version || '';
        if (ver) {
          return [
            {
              path: localBinPath,
              version: ver,
              probeCommand: `${localBinPath} --version`,
              rawOutput: probe?.rawOutput || `hyperframes ${ver} (package.json)`,
            },
          ];
        }
      } catch {
        // continue
      }
    }
    return [];
  }

  const { names, versionArgs } = getCandidateBinaryConfig(tool, platform);
  const paths = await findAllPathsOnSystem(names, platform, env);
  const candidates: DiscoveredCandidate[] = [];

  for (const binPath of paths) {
    const args =
      tool.id === 'manim' && path.basename(binPath).startsWith('manim')
        ? ['--version']
        : versionArgs;
    const probe = await runBinaryVersion(binPath, args, env);
    if (probe) {
      candidates.push({
        path: binPath,
        version: probe.version,
        probeCommand: probe.command,
        rawOutput: probe.rawOutput,
      });
    }
  }

  return candidates;
}

async function verifyBoundBinary(
  tool: ToolDefinition,
  boundPath: string,
  env: NodeJS.ProcessEnv
): Promise<ProbeResult | null> {
  if (tool.id === 'hyperframes') {
    const localPkgPath = path.resolve(process.cwd(), 'node_modules', 'hyperframes', 'package.json');
    if (!fs.existsSync(localPkgPath) || !fs.existsSync(boundPath)) return null;
    const probe = await runBinaryVersion(boundPath, ['--version'], env);
    try {
      const pkg = JSON.parse(fs.readFileSync(localPkgPath, 'utf8')) as { version?: string };
      const ver = probe?.version || pkg.version || '';
      if (!ver) return null;
      return {
        version: ver,
        rawOutput: probe?.rawOutput || `hyperframes ${ver} (package.json)`,
        command: `${boundPath} --version`,
      };
    } catch {
      return null;
    }
  }

  if (!fs.existsSync(boundPath)) {
    return null;
  }

  const versionArgs =
    tool.id === 'manim' && !path.basename(boundPath).startsWith('manim')
      ? ['-m', 'manim', '--version']
      : tool.id === 'ffmpeg' || tool.id === 'ffprobe'
        ? ['-version']
        : ['--version'];

  return runBinaryVersion(boundPath, versionArgs, env);
}

export async function runDoctorCheck(options?: {
  forceScan?: boolean;
  bindingsFile?: string;
}): Promise<DoctorReport> {
  const platform = getPlatformKey();
  const env = getAugmentedEnv(platform);
  const registry = loadToolsRegistry();
  const bindingsFile = options?.bindingsFile || BINDINGS_FILE;
  const bindings = loadToolBindings(bindingsFile);
  let bindingsDirty = false;
  const notifications: DoctorAlertNotification[] = [];

  const results: ToolCheckResult[] = [];

  for (const tool of registry) {
    const installMeta = tool.install[platform];
    const base = {
      id: tool.id,
      name: tool.name,
      purpose: tool.purpose,
      required: tool.required,
      minVersion: tool.minVersion,
      installCommand: installMeta.command,
      installSource: installMeta.source,
      requiresAdmin: Boolean(installMeta.requiresAdmin),
      requiresRestart: Boolean(installMeta.requiresRestart),
      manualHint: installMeta.manualHint,
      useVenv: Boolean(tool.useVenv),
    };

    const existingBinding = bindings[tool.id];

    // Fast path: if already bound and not forcing full re-scan, verify existing binding directly
    if (existingBinding && !options?.forceScan) {
      const verified = await verifyBoundBinary(tool, existingBinding.boundPath, env);
      if (verified) {
        const isOk = compareVersions(verified.version, tool.minVersion) >= 0;
        results.push({
          ...base,
          status: isOk ? 'found' : 'outdated',
          version: verified.version,
          path: existingBinding.boundPath,
          probeCommand: verified.command,
          probeOutput: verified.rawOutput,
          bound: true,
          boundAt: existingBinding.boundAt,
          discoveredVersions: existingBinding.discoveredVersions || [
            { path: existingBinding.boundPath, version: verified.version },
          ],
          wasRemoved: false,
          previousBoundPath: null,
          errorDetail: isOk
            ? null
            : `الإصدار المربوط (${verified.version}) أقدم من الحد الأدنى المطلوب (${tool.minVersion}).`,
        });
        continue;
      }
    }

    // Either not bound yet, forced scan, or previously bound path disappeared!
    const candidates = await discoverCandidates(tool, platform, env);
    const newest = selectNewestCandidate(candidates);

    if (newest) {
      const isOk = compareVersions(newest.version, tool.minVersion) >= 0;
      const now = new Date().toISOString();
      bindings[tool.id] = {
        id: tool.id,
        boundPath: newest.path,
        boundVersion: newest.version,
        boundAt: now,
        discoveredVersions: candidates,
      };
      bindingsDirty = true;

      if (!existingBinding || existingBinding.boundPath !== newest.path) {
        appendLog({
          level: 'info',
          module: 'doctor',
          message: `تم ربط الأداة ${tool.name} تلقائياً بأحدث إصدار (${newest.version}) في ${newest.path}`,
        });
      }

      if (!isOk) {
        const diag = await diagnoseToolOrPipelineError({
          context: `الأداة ${tool.name} موجودة بإصدار قديم (${newest.version}) والحد الأدنى المطلوب هو ${tool.minVersion}`,
          rawError: `Outdated ${tool.id}: found ${newest.version} < ${tool.minVersion}`,
          fallbackTitle: `إصدار ${tool.name} قديم (${newest.version})`,
          fallbackReason: `الحد الأدنى المطلوب هو ${tool.minVersion} لضمان استقرار التصيير والمعالجة.`,
          fallbackFix: installMeta.manualHint,
        });
        notifications.push({
          id: crypto.randomUUID(),
          toolId: tool.id,
          severity: 'warn',
          title: diag.title,
          reason: diag.reason,
          fix: diag.fix,
          diagnosedByAi: diag.diagnosedByAi,
          timestamp: now,
        });
      }

      results.push({
        ...base,
        status: isOk ? 'found' : 'outdated',
        version: newest.version,
        path: newest.path,
        probeCommand: newest.probeCommand || `${newest.path} --version`,
        probeOutput: newest.rawOutput || newest.version,
        bound: true,
        boundAt: now,
        discoveredVersions: candidates,
        wasRemoved: false,
        previousBoundPath: null,
        errorDetail: isOk
          ? null
          : `الإصدار الحالي (${newest.version}) أقدم من الحد الأدنى المطلوب (${tool.minVersion}).`,
      });
      continue;
    }

    // Tool not found! Check if it WAS previously bound -> means user/system removed it!
    const wasRemoved = Boolean(existingBinding);
    const previousBoundPath = existingBinding?.boundPath || null;

    if (wasRemoved && existingBinding) {
      delete bindings[tool.id];
      bindingsDirty = true;

      const diag = await diagnoseToolOrPipelineError({
        context: `تم حذف الأداة ${tool.name} التي كانت مربوطة سابقاً في المسار ${existingBinding.boundPath}`,
        rawError: `Previously bound tool ${tool.id} disappeared from ${existingBinding.boundPath}`,
        fallbackTitle: `تم حذف الأداة (${tool.name}) من الجهاز`,
        fallbackReason: `كانت الأداة مربوطة سابقاً في المسار (${existingBinding.boundPath}) لكنها لم تعد موجودة.`,
        fallbackFix: `اضغط زر التثبيت في الإعدادات ← الأدوات أو نفّذ: ${installMeta.command}`,
      });

      appendLog({
        level: 'error',
        module: 'doctor',
        message: `تم اكتشاف حذف الأداة المربوطة ${tool.name} من ${existingBinding.boundPath}`,
      });

      notifications.push({
        id: crypto.randomUUID(),
        toolId: tool.id,
        severity: 'error',
        title: diag.title,
        reason: diag.reason,
        fix: diag.fix,
        diagnosedByAi: diag.diagnosedByAi,
        timestamp: new Date().toISOString(),
      });
    } else if (tool.required) {
      notifications.push({
        id: crypto.randomUUID(),
        toolId: tool.id,
        severity: 'warn',
        title: `الأداة المطلوبة (${tool.name}) غير مثبتة`,
        reason: `يحتاج VideoShow Studio إلى ${tool.name} (${tool.purpose}).`,
        fix: `افتح الإعدادات ← الأدوات واضغط «تثبيت» لتشغيل: ${installMeta.command}`,
        diagnosedByAi: false,
        timestamp: new Date().toISOString(),
      });
    }

    results.push({
      ...base,
      status: wasRemoved ? 'removed' : 'missing',
      version: null,
      path: null,
      probeCommand: null,
      probeOutput: null,
      bound: false,
      boundAt: null,
      discoveredVersions: [],
      wasRemoved,
      previousBoundPath,
      errorDetail: wasRemoved
        ? `تم حذف الأداة من المسار المربوط سابقاً (${previousBoundPath}).`
        : `لم يتم العثور على ${tool.name} على الجهاز.`,
    });
  }

  if (bindingsDirty) {
    saveToolBindings(bindings, bindingsFile);
  }

  const missingRequiredIds = results
    .filter((t) => t.required && t.status !== 'found')
    .map((t) => t.id);

  const isCloudPreview = Boolean(
    process.env.K_SERVICE ||
      os.release().toLowerCase().includes('gvisor') ||
      process.env.APP_URL?.includes('.run.app')
  );
  const hostName = os.hostname();
  const hostSummary = isCloudPreview
    ? `خادم معاينة سحابي (${process.env.K_SERVICE || (hostName === 'localhost' ? 'Linux Container' : hostName)})`
    : `الجهاز المحلي (${hostName})`;

  return {
    checkedAt: new Date().toISOString(),
    platform,
    osLabel: getOsLabel(platform),
    isCloudPreview,
    hostSummary,
    venvPath: getVenvDir(),
    venvExists: fs.existsSync(getVenvDir()),
    requiredHealthy: missingRequiredIds.length === 0,
    missingRequiredIds,
    notifications,
    tools: results,
  };
}

const activeInstallJobs = new Map<string, ChildProcess>();

export function cancelInstallJob(jobId: string): boolean {
  const proc = activeInstallJobs.get(jobId);
  if (!proc) return false;
  proc.kill('SIGTERM');
  activeInstallJobs.delete(jobId);
  return true;
}

async function findSystemPython(
  platform: SupportedPlatform,
  env: NodeJS.ProcessEnv
): Promise<{ bin: string; prefixArgs: string[] } | null> {
  const candidates = platform === 'win32' ? ['python', 'py -3'] : ['python3', 'python'];
  for (const cand of candidates) {
    const parts = cand.split(' ');
    const bin = parts[0];
    const prefixArgs = parts.slice(1);
    const probe = await runBinaryVersion(bin, [...prefixArgs, '--version'], env);
    if (probe?.version) return { bin, prefixArgs };
  }
  return null;
}

export async function streamToolInstall(
  toolId: string,
  callbacks: {
    onJobStart: (jobId: string, command: string) => void;
    onOutput: (chunk: string, stream: 'stdout' | 'stderr') => void;
    onDone: (result: { ok: boolean; exitCode: number | null; report: DoctorReport; error?: string }) => void;
  }
): Promise<void> {
  const platform = getPlatformKey();
  const registry = loadToolsRegistry();
  const tool = registry.find((t) => t.id === toolId);

  if (!tool) {
    throw new Error(`الأداة "${toolId}" غير مسجلة في قائمة الأدوات المسموح بها.`);
  }

  const installSpec = tool.install[platform];
  const env = getAugmentedEnv(platform);
  const jobId = crypto.randomUUID();
  let effectiveCommand = installSpec.command;

  if (installSpec.requiresAdmin && platform === 'linux') {
    callbacks.onJobStart(jobId, effectiveCommand);
    callbacks.onOutput(
      `يتطلب هذا التثبيت صلاحيات مدير النظام (sudo)، ولن ينفذ التطبيق أوامر بصلاحيات مرتفعة تلقائياً.\nنفّذ الأمر التالي يدوياً في الطرفية:\n${effectiveCommand}\n`,
      'stderr'
    );
    const report = await runDoctorCheck({ forceScan: true });
    callbacks.onDone({
      ok: false,
      exitCode: 1,
      report,
      error: 'يتطلب الأمر صلاحيات مدير النظام؛ يُرجى تنفيذه يدوياً في الطرفية ثم إعادة الفحص.',
    });
    return;
  }

  if (tool.useVenv) {
    const venvDir = getVenvDir();
    const venvPy = path.join(
      getVenvBinDir(platform),
      platform === 'win32' ? 'python.exe' : 'python'
    );
    if (!fs.existsSync(venvPy)) {
      const sysPy = await findSystemPython(platform, env);
      if (!sysPy) {
        callbacks.onJobStart(jobId, effectiveCommand);
        callbacks.onOutput(
          'تعذّر إنشاء البيئة الافتراضية (.venv) لأن Python غير مثبت بعد. ثبّت Python أولاً.\n',
          'stderr'
        );
        const report = await runDoctorCheck({ forceScan: true });
        callbacks.onDone({
          ok: false,
          exitCode: 1,
          report,
          error: 'يجب تثبيت Python 3.10+ قبل تثبيت حزم Python في البيئة الافتراضية.',
        });
        return;
      }
      callbacks.onOutput(`[venv] إنشاء بيئة Python افتراضية معزولة داخل ${venvDir} ...\n`, 'stdout');
      try {
        await execFileAsync(sysPy.bin, [...sysPy.prefixArgs, '-m', 'venv', venvDir], {
          env,
          timeout: 20000,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        callbacks.onOutput(`[خطأ] فشل إنشاء .venv: ${msg}\n`, 'stderr');
        const report = await runDoctorCheck({ forceScan: true });
        callbacks.onDone({ ok: false, exitCode: 1, report, error: msg });
        return;
      }
    }

    if (tool.id === 'manim') {
      effectiveCommand = `"${venvPy}" -m pip install manim`;
    } else if (tool.id === 'auto-editor') {
      effectiveCommand = `"${venvPy}" -m pip install auto-editor`;
    }
  }

  callbacks.onJobStart(jobId, effectiveCommand);
  appendLog({
    level: 'info',
    module: 'doctor',
    message: `بدء تثبيت الأداة ${tool.name} عبر الأمر المسموح: ${effectiveCommand}`,
  });

  const child = spawn(effectiveCommand, {
    cwd: process.cwd(),
    env,
    shell: true,
  });
  activeInstallJobs.set(jobId, child);

  child.stdout?.on('data', (buf: Buffer) => {
    callbacks.onOutput(buf.toString('utf8'), 'stdout');
  });
  child.stderr?.on('data', (buf: Buffer) => {
    callbacks.onOutput(buf.toString('utf8'), 'stderr');
  });

  child.on('error', async (err) => {
    activeInstallJobs.delete(jobId);
    const report = await runDoctorCheck({ forceScan: true });
    appendLog({
      level: 'error',
      module: 'doctor',
      message: `فشل تشغيل مثبت ${tool.name}: ${err.message}`,
    });
    callbacks.onDone({
      ok: false,
      exitCode: null,
      report,
      error: err.message,
    });
  });

  child.on('close', async (code) => {
    activeInstallJobs.delete(jobId);
    const report = await runDoctorCheck({ forceScan: true });
    const updatedTool = report.tools.find((t) => t.id === tool.id);
    const ok = code === 0 && updatedTool?.status === 'found';
    appendLog({
      level: ok ? 'info' : 'warn',
      module: 'doctor',
      message: ok
        ? `تم تثبيت ${tool.name} وربطه تلقائياً بنجاح.`
        : `انتهت عملية تثبيت ${tool.name} برمز خروج (${code ?? 'ملغاة'}).`,
    });
    callbacks.onDone({
      ok,
      exitCode: code,
      report,
      error: ok
        ? undefined
        : updatedTool?.requiresRestart
          ? 'اكتمل التثبيت ولكن لم يُحدّث مسار PATH في الجلسة الحالية؛ أعد تشغيل التطبيق أو ثبّت يدوياً.'
          : installSpec.manualHint,
    });
  });
}
