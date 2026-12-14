import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  applyStepEditInvalidation,
  approveStep,
  createDemoProject,
  createProject,
  deleteProject,
  getProject,
  listProjects,
} from './projectStorage';

function withTempProjectsDir(fn: (dir: string) => void): void {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'autocut-test-'));
  try {
    fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('create, list, get, and delete project lifecycle', () => {
  withTempProjectsDir((root) => {
    const created = createProject({ name: 'مشروع اختبار' }, root);
    assert.equal(created.name, 'مشروع اختبار');
    assert.equal(created.currentStep, 'inputs');
    assert.equal(created.steps.inputs.status, 'current');
    assert.equal(created.steps.audio.status, 'locked');

    const listed = listProjects(root);
    assert.equal(listed.length, 1);
    assert.equal(listed[0].id, created.id);

    const loaded = getProject(created.id, root);
    assert.ok(loaded);
    assert.equal(loaded.name, 'مشروع اختبار');

    assert.equal(deleteProject(created.id, root), true);
    assert.equal(listProjects(root).length, 0);
  });
});

test('gated step approval and dependent step invalidation preserve work', () => {
  withTempProjectsDir((root) => {
    let project = createProject({ name: 'اختبار البوابات' }, root);

    assert.throws(() => approveStep(project, 'audio'));

    project = approveStep(project, 'inputs');
    assert.equal(project.steps.inputs.approved, true);
    assert.equal(project.steps.inputs.status, 'done');
    assert.equal(project.steps.audio.status, 'current');
    assert.equal(project.currentStep, 'audio');

    project = approveStep(project, 'audio');
    assert.equal(project.steps.audio.status, 'done');
    assert.equal(project.steps.scenes.status, 'current');

    project = applyStepEditInvalidation(project, 'inputs');
    assert.equal(project.steps.inputs.approved, false);
    assert.equal(project.steps.inputs.status, 'current');
    assert.equal(project.steps.audio.status, 'needs-review');
    assert.equal(project.steps.audio.needsRegeneration, true);
    assert.equal(project.steps.scenes.status, 'needs-review');
    assert.equal(project.steps.motion.status, 'locked');
  });
});

test('createDemoProject creates bundled offline demo project', () => {
  withTempProjectsDir((root) => {
    const demo = createDemoProject(root);
    assert.equal(demo.isDemo, true);
    assert.ok(demo.inputs.rawScript.length > 20);
    assert.equal(demo.audioSummary.transcriptFormat, 'json');
    assert.equal(fs.existsSync(path.join(root, demo.id, 'inputs', 'script.txt')), true);
  });
});
