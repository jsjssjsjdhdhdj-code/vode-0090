import { Project, StepId, StepStatus } from '../types/studio';

export const STEP_META: Array<{
  id: StepId;
  number: number;
  label: string;
  shortDesc: string;
}> = [
  {
    id: 'inputs',
    number: 1,
    label: 'المدخلات',
    shortDesc: 'الفكرة، إعدادات السكربت، والتنظيف الإلزامي للنص الصوتي',
  },
  {
    id: 'audio',
    number: 2,
    label: 'التفريغ وقص الصوت',
    shortDesc: 'رفع ملف الصوت والتفريغ ومواءمة الكلمات مع الجدول الزمني',
  },
  {
    id: 'scenes',
    number: 3,
    label: 'المشاهد',
    shortDesc: 'تقطيع السكربت، الشخصيات، قواعد الإطار الآمن، والتحقق البصري',
  },
  {
    id: 'motion',
    number: 4,
    label: 'الحركات',
    shortDesc: 'خطط الحركة، الكابشن الديناميكي، ومحرر المسارات الزمنية',
  },
  {
    id: 'sfx',
    number: 5,
    label: 'المؤثرات الصوتية',
    shortDesc: 'حماية صوت الراوي، سقف المؤثرات، والخفض التلقائي',
  },
  {
    id: 'export',
    number: 6,
    label: 'التصدير',
    shortDesc: 'قائمة الفحص النهائي، التصيير الحتمي، والتحقق عبر ffprobe',
  },
];

export function formatDurationAr(totalSec: number): string {
  const safe = Math.max(0, Math.round(totalSec));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins} د ${secs} ث`;
}

export function formatDateAr(isoString: string): string {
  try {
    return new Intl.DateTimeFormat('ar-SA', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date(isoString));
  } catch {
    return isoString.slice(0, 10);
  }
}

export function getStepLabel(stepId: StepId): string {
  return STEP_META.find((s) => s.id === stepId)?.label || stepId;
}

export function getStepStatusLabelAr(status: StepStatus): string {
  switch (status) {
    case 'locked':
      return 'مقفل';
    case 'current':
      return 'قيد العمل';
    case 'done':
      return 'معتمد';
    case 'warning':
      return 'تحذير';
    case 'needs-review':
      return 'بحاجة لمراجعة';
  }
}

export function isStepEnterable(project: Project, targetStep: StepId): boolean {
  const targetIndex = STEP_META.findIndex((s) => s.id === targetStep);
  if (targetIndex <= 0) return true;
  if (project.steps[targetStep].status !== 'locked') return true;
  for (let i = 0; i < targetIndex; i++) {
    if (!project.steps[STEP_META[i].id].approved) {
      return false;
    }
  }
  return true;
}
