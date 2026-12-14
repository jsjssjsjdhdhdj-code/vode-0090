import fs from 'fs';
import net from 'net';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { fileURLToPath } from 'url';
import { loadSettings } from './services/settingsStorage.js';
import { appendLog } from './services/logs.js';
import {
  DoctorReport,
  getPlatformKey,
  getVenvDir,
  runDoctorCheck,
} from './services/doctor.js';

const execFileAsync = promisify(execFile);

export interface BootstrapOptions {
  workDir?: string;
  autoInstallHyperframes?: boolean;
  setupPythonVenv?: boolean;
  runToolDiscovery?: boolean;
  silent?: boolean;
}

export interface BootstrapSummary {
  createdDirs: string[];
  hyperframesInstalled: boolean;
  venvReady: boolean;
  doctorReport: DoctorReport | null;
}

export async function isPortFree(host: string, port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const tester = net.createServer();
    tester.once('error', () => resolve(false));
    tester.once('listening', () => {
      tester.close(() => resolve(true));
    });
    tester.listen(port, host);
  });
}

export async function findFreePort(
  host: string,
  preferredPort: number,
  maxScan = 30
): Promise<number> {
  for (let offset = 0; offset <= maxScan; offset++) {
    const candidate = preferredPort + offset;
    if (await isPortFree(host, candidate)) {
      return candidate;
    }
  }
  return preferredPort;
}

export async function runFirstLaunchSetup(
  options: BootstrapOptions = {}
): Promise<BootstrapSummary> {
  const workDir = options.workDir || process.cwd();
  const log = (msg: string) => {
    if (!options.silent) console.log(msg);
  };

  // 1. Ensure workspace directories exist
  const createdDirs: string[] = [];
  for (const dirName of ['data', 'projects', 'logs']) {
    const full = path.join(workDir, dirName);
    if (!fs.existsSync(full)) {
      fs.mkdirSync(full, { recursive: true });
      createdDirs.push(dirName);
    }
  }

  // 2. Initialize settings if running on main workDir
  if (workDir === process.cwd()) {
    loadSettings();
  }

  // 3. Auto-install local HyperFrames if missing on first launch
  let hyperframesInstalled = fs.existsSync(
    path.join(workDir, 'node_modules', 'hyperframes', 'package.json')
  );
  if (!hyperframesInstalled && options.autoInstallHyperframes !== false) {
    log('[التهيئة] جارٍ تثبيت محرك التصيير الأساسي HyperFrames محلياً...');
    try {
      const npmBin = getPlatformKey() === 'win32' ? 'npm.cmd' : 'npm';
      await execFileAsync(npmBin, ['install', 'hyperframes', '--no-audit', '--no-fund'], {
        cwd: workDir,
        timeout: 180_000,
        shell: process.platform === 'win32',
      });
      hyperframesInstalled = fs.existsSync(
        path.join(workDir, 'node_modules', 'hyperframes', 'package.json')
      );
      if (hyperframesInstalled) {
        log('[التهيئة] ✓ تم تثبيت HyperFrames محلياً بنجاح.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      log(`[تنبيه] تعذّر تثبيت HyperFrames تلقائياً الآن (${msg}). يمكنك تثبيته لاحقاً من الإعدادات ← الأدوات.`);
    }
  }

  // 4. Create isolated Python .venv if Python exists and .venv is missing
  const venvDir = workDir === process.cwd() ? getVenvDir() : path.join(workDir, '.venv');
  let venvReady = fs.existsSync(venvDir);
  if (!venvReady && options.setupPythonVenv !== false) {
    const pythonCandidates =
      getPlatformKey() === 'win32' ? ['python', 'python3'] : ['python3', 'python'];
    for (const py of pythonCandidates) {
      try {
        await execFileAsync(py, ['-m', 'venv', venvDir], {
          cwd: workDir,
          timeout: 60_000,
          shell: process.platform === 'win32',
        });
        venvReady = fs.existsSync(venvDir);
        if (venvReady) {
          log('[التهيئة] ✓ تم تجهيز بيئة Python المعزولة (.venv).');
          break;
        }
      } catch {
        // try next Python alias
      }
    }
  }

  // 5. Discover tools on device and persist bindings in data/tool-bindings.json
  let doctorReport: DoctorReport | null = null;
  if (options.runToolDiscovery !== false) {
    log('[الفحص] جارٍ التعرف على أدوات الجهاز وربط أحدث الإصدارات تلقائياً...');
    doctorReport = await runDoctorCheck({ forceScan: false });
    const boundCount = doctorReport.tools.filter((t) => t.bound).length;
    log(`[الفحص] ✓ تم ربط ${boundCount} من أصل ${doctorReport.tools.length} أدوات تلقائياً.`);
    if (doctorReport.missingRequiredIds.length > 0) {
      log(
        `[تنبيه] أدوات مطلوبة تحتاج متابعة من داخل التطبيق (${doctorReport.missingRequiredIds.join(', ')}) — سيظهر لك شرح وحل فوري في الواجهة.`
      );
    }
    appendLog({
      level: 'info',
      module: 'bootstrap',
      message: `اكتملت التهيئة التلقائية على الجهاز (أدوات مربوطة: ${boundCount}/${doctorReport.tools.length})`,
    });
  }

  return {
    createdDirs,
    hyperframesInstalled,
    venvReady,
    doctorReport,
  };
}

const isDirectEntry =
  typeof process.argv[1] === 'string' &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectEntry) {
  runFirstLaunchSetup({
    autoInstallHyperframes: process.env.BOOTSTRAP_INSTALL_HYPERFRAMES !== '0',
    setupPythonVenv: true,
    runToolDiscovery: true,
  })
    .then(() => {
      process.exit(0);
    })
    .catch((err) => {
      console.error('[خطأ في التهيئة الأولية]', err);
      process.exit(1);
    });
}
