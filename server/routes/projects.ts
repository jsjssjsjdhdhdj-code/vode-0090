import { Router } from 'express';
import { z } from 'zod';
import {
  applyStepEditInvalidation,
  approveStep,
  createDemoProject,
  createProject,
  deleteProject,
  getProject,
  listProjects,
  saveProjectSnapshot,
  updateProject,
} from '../services/projectStorage.js';
import { ProjectSchema, StepIdSchema } from '../schemas/project.js';
import { appendLog, readLogs } from '../services/logs.js';

export const projectsRouter = Router();

projectsRouter.get('/', (_req, res) => {
  try {
    const projects = listProjects();
    res.json({ projects });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    res.status(500).json({
      error: 'تعذّر تحميل قائمة المشاريع',
      reason: msg,
      fix: 'تحقق من صلاحيات مجلد projects/ وأعد المحاولة.',
    });
  }
});

projectsRouter.post('/', (req, res) => {
  const bodySchema = z.object({
    name: z.string().trim().min(1, 'اسم المشروع مطلوب').max(120),
  });
  const parsed = bodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'بيانات إنشاء المشروع غير صالحة',
      reason: parsed.error.issues[0]?.message || 'الاسم مطلوب',
      fix: 'أدخل اسماً صالحاً للمشروع ثم أعد المحاولة.',
    });
    return;
  }

  try {
    const project = createProject({ name: parsed.data.name });
    res.status(201).json({ project });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    res.status(500).json({
      error: 'تعذّر إنشاء المشروع',
      reason: msg,
      fix: 'تأكد من توفر مساحة تخزين وصلاحيات الكتابة في مجلد projects/.',
    });
  }
});

projectsRouter.post('/demo', (_req, res) => {
  try {
    const project = createDemoProject();
    res.status(201).json({ project });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    res.status(500).json({
      error: 'تعذّر تجهيز المشروع التجريبي',
      reason: msg,
      fix: 'تحقق من صلاحيات مجلد projects/.',
    });
  }
});

projectsRouter.get('/:id', (req, res) => {
  try {
    const project = getProject(req.params.id);
    if (!project) {
      res.status(404).json({
        error: 'المشروع غير موجود',
        reason: `لا يوجد مشروع بالمعرّف ${req.params.id}.`,
        fix: 'ارجع إلى قائمة المشاريع واختر مشروعاً آخر أو أنشئ مشروعاً جديداً.',
      });
      return;
    }
    res.json({ project });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    res.status(500).json({
      error: 'تعذّر قراءة بيانات المشروع',
      reason: msg,
      fix: 'قد يكون ملف project.json تالفاً؛ تحقّق من اللقطات المحفوظة في snapshots/.',
    });
  }
});

projectsRouter.put('/:id', (req, res) => {
  const bodySchema = z.object({
    name: z.string().trim().min(1).max(120).optional(),
    currentStep: StepIdSchema.optional(),
    inputs: ProjectSchema.shape.inputs.partial().optional(),
    editedApprovedStep: StepIdSchema.optional(),
  });

  const parsed = bodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'تعذّر حفظ التعديلات',
      reason: parsed.error.issues[0]?.message || 'بيانات غير مكتملة',
      fix: 'تحقق من الحقول المدخلة وأعد المحاولة.',
    });
    return;
  }

  try {
    const updated = updateProject(req.params.id, (current) => {
      let next = { ...current };
      if (parsed.data.name !== undefined) {
        next.name = parsed.data.name;
      }
      if (parsed.data.currentStep !== undefined) {
        next.currentStep = parsed.data.currentStep;
      }
      if (parsed.data.inputs !== undefined) {
        next.inputs = {
          ...next.inputs,
          ...parsed.data.inputs,
        };
      }
      if (parsed.data.editedApprovedStep) {
        saveProjectSnapshot(current, `before-edit-${parsed.data.editedApprovedStep}`);
        next = applyStepEditInvalidation(next, parsed.data.editedApprovedStep);
      }
      return next;
    });
    res.json({ project: updated });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    res.status(500).json({
      error: 'فشل الحفظ التلقائي للمشروع',
      reason: msg,
      fix: 'تأكد من وجود المشروع وصلاحيات الكتابة على القرص.',
    });
  }
});

projectsRouter.post('/:id/steps/:stepId/approve', (req, res) => {
  const stepParsed = StepIdSchema.safeParse(req.params.stepId);
  if (!stepParsed.success) {
    res.status(400).json({
      error: 'خطوة غير صالحة',
      reason: `الخطوة "${req.params.stepId}" غير معروفة.`,
      fix: 'اختر إحدى خطوات خط الإنتاج الست.',
    });
    return;
  }

  try {
    const updated = updateProject(req.params.id, (current) => {
      saveProjectSnapshot(current, `approve-${stepParsed.data}`);
      return approveStep(current, stepParsed.data);
    });
    appendLog({
      level: 'info',
      module: 'pipeline',
      message: `تم اعتماد الخطوة (${stepParsed.data}) والانتقال للخطوة التالية.`,
      projectId: updated.id,
    });
    res.json({ project: updated });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    res.status(400).json({
      error: 'تعذّر اعتماد الخطوة',
      reason: msg,
      fix: 'اعتمد جميع الخطوات السابقة أولاً قبل المتابعة.',
    });
  }
});

projectsRouter.post('/:id/regenerate-affected', (req, res) => {
  try {
    const updated = updateProject(req.params.id, (current) => {
      saveProjectSnapshot(current, 'regenerate-affected');
      const now = new Date().toISOString();
      const nextSteps = { ...current.steps };
      for (const [k, step] of Object.entries(nextSteps)) {
        if (step.status === 'needs-review') {
          nextSteps[k as keyof typeof nextSteps] = {
            ...step,
            status: 'done',
            approved: true,
            approvedAt: now,
            needsRegeneration: false,
            warningMessage: null,
            updatedAt: now,
          };
        }
      }
      return {
        ...current,
        steps: nextSteps,
      };
    });
    appendLog({
      level: 'info',
      module: 'pipeline',
      message: 'تمت إعادة معالجة الخطوات المتأثرة فقط وحفظ لقطة احتياطية.',
      projectId: updated.id,
    });
    res.json({ project: updated });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    res.status(500).json({
      error: 'تعذّر إعادة توليد الخطوات المتأثرة',
      reason: msg,
      fix: 'أعد المحاولة أو راجع كل خطوة يدوياً.',
    });
  }
});

projectsRouter.get('/:id/logs', (req, res) => {
  const level = (req.query.level as string) || 'all';
  const search = (req.query.search as string) || '';
  const logs = readLogs({
    projectId: req.params.id,
    level: level as 'all' | 'info' | 'warn' | 'error' | 'debug',
    search,
    limit: 200,
  });
  res.json({ logs });
});

projectsRouter.delete('/:id', (req, res) => {
  try {
    const deleted = deleteProject(req.params.id);
    if (!deleted) {
      res.status(404).json({
        error: 'المشروع غير موجود',
        reason: `المشروع "${req.params.id}" محذوف مسبقاً أو غير موجود.`,
        fix: 'حدّث قائمة المشاريع.',
      });
      return;
    }
    res.json({ deleted: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    res.status(500).json({
      error: 'تعذّر حذف المشروع',
      reason: msg,
      fix: 'تحقق من أن ملفات المشروع ليست قيد الاستخدام في برنامج آخر.',
    });
  }
});
