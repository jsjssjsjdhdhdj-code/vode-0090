import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { findFreePort, runFirstLaunchSetup } from './bootstrap';

test('runFirstLaunchSetup creates workspace directories cleanly', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'videoshow-bootstrap-'));
  try {
    const summary = await runFirstLaunchSetup({
      workDir: tmpDir,
      autoInstallHyperframes: false,
      setupPythonVenv: false,
      runToolDiscovery: false,
      silent: true,
    });
    assert.deepEqual(summary.createdDirs.sort(), ['data', 'logs', 'projects']);
    assert.equal(fs.existsSync(path.join(tmpDir, 'data')), true);
    assert.equal(fs.existsSync(path.join(tmpDir, 'projects')), true);
    assert.equal(fs.existsSync(path.join(tmpDir, 'logs')), true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('findFreePort returns a valid usable TCP port', async () => {
  const port = await findFreePort('127.0.0.1', 49200, 20);
  assert.ok(port >= 49200 && port <= 49220);
});
