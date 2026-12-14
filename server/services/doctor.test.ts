import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  compareVersions,
  loadToolBindings,
  loadToolsRegistry,
  parseVersion,
  runDoctorCheck,
  saveToolBindings,
  selectNewestCandidate,
} from './doctor';

test('parseVersion parses Node, Python, and FFmpeg version outputs', () => {
  assert.deepEqual(parseVersion('v22.14.0\n'), {
    major: 22,
    minor: 14,
    patch: 0,
    raw: '22.14.0',
  });
  assert.deepEqual(parseVersion('Python 3.12.4'), {
    major: 3,
    minor: 12,
    patch: 4,
    raw: '3.12.4',
  });
  assert.deepEqual(parseVersion('ffmpeg version 6.1.1-3ubuntu5'), {
    major: 6,
    minor: 1,
    patch: 1,
    raw: '6.1.1',
  });
  assert.deepEqual(parseVersion('Manim Community v0.18.1'), {
    major: 0,
    minor: 18,
    patch: 1,
    raw: '0.18.1',
  });
  assert.equal(parseVersion('not installed'), null);
});

test('compareVersions compares semver tuples accurately', () => {
  assert.equal(compareVersions('22.14.0', '22.0.0'), 1);
  assert.equal(compareVersions('6.0.0', '6.0.0'), 0);
  assert.equal(compareVersions('3.9.18', '3.10.0'), -1);
  assert.equal(compareVersions('0.17.3', '0.18.0'), -1);
  assert.equal(compareVersions('0.18.0', '0.18.0'), 0);
});

test('selectNewestCandidate picks highest version across multiple installations', () => {
  const best = selectNewestCandidate([
    { path: '/usr/bin/python3.10', version: '3.10.12' },
    { path: '/opt/python3.12/bin/python3', version: '3.12.4' },
    { path: '/usr/local/bin/python3.11', version: '3.11.8' },
  ]);
  assert.deepEqual(best, {
    path: '/opt/python3.12/bin/python3',
    version: '3.12.4',
  });
  assert.equal(selectNewestCandidate([]), null);
});

test('loadToolsRegistry loads and validates all expected tools', () => {
  const tools = loadToolsRegistry();
  const ids = tools.map((t) => t.id);
  assert.deepEqual(ids, [
    'node',
    'python',
    'ffmpeg',
    'ffprobe',
    'hyperframes',
    'manim',
    'auto-editor',
  ]);
});

test('runDoctorCheck detects removed tool when previously bound path disappears', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'autocut-bindings-'));
  const bindingsFile = path.join(tmpDir, 'tool-bindings.json');
  try {
    saveToolBindings(
      {
        manim: {
          id: 'manim',
          boundPath: path.join(tmpDir, 'deleted-manim-binary'),
          boundVersion: '0.18.1',
          boundAt: new Date().toISOString(),
          discoveredVersions: [],
        },
      },
      bindingsFile
    );

    const report = await runDoctorCheck({ forceScan: false, bindingsFile });
    const manimResult = report.tools.find((t) => t.id === 'manim');
    assert.ok(manimResult);
    assert.equal(manimResult.status, 'removed');
    assert.equal(manimResult.wasRemoved, true);
    assert.ok(
      report.notifications.some(
        (n) => n.toolId === 'manim' && n.title.includes('تم حذف')
      )
    );

    const savedAfter = loadToolBindings(bindingsFile);
    assert.equal(savedAfter.manim, undefined);
    assert.ok(savedAfter.node?.boundPath);

    const nodeResult = report.tools.find((t) => t.id === 'node');
    assert.ok(nodeResult);
    assert.equal(nodeResult.status, 'found');
    assert.ok(nodeResult.probeCommand?.includes('--version'));
    assert.ok(nodeResult.probeOutput?.includes(nodeResult.version || ''));
    assert.ok(report.hostSummary.length > 0);
    assert.equal(typeof report.isCloudPreview, 'boolean');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
