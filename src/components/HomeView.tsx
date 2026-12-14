import React, { useMemo, useState } from 'react';
import {
  FlaskConical,
  Search,
  Trash2,
  FolderOpen,
  CheckCircle2,
  AlertTriangle,
  Wrench,
  Film,
} from 'lucide-react';
import { DoctorReport, Project } from '../types/studio';
import { formatDateAr, formatDurationAr, getStepLabel } from '../utils/formatters';

interface HomeViewProps {
  projects: Project[];
  loading: boolean;
  doctorReport: DoctorReport | null;
  onOpenNewProject: () => void;
  onCreateDemoProject: () => Promise<void>;
  onOpenProject: (project: Project) => void;
  onDeleteProject: (projectId: string) => Promise<void>;
  onOpenDoctorSettings: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  projects,
  loading,
  doctorReport,
  onOpenNewProject,
  onCreateDemoProject,
  onOpenProject,
  onDeleteProject,
  onOpenDoctorSettings,
}) => {
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'updated' | 'name' | 'oldest'>('updated');
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? projects.filter((p) => p.name.toLowerCase().includes(q))
      : [...projects];

    if (sortBy === 'name') {
      list.sort((a, b) => a.name.localeCompare(b.name, 'ar'));
    } else if (sortBy === 'oldest') {
      list.sort((a, b) => new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime());
    } else {
      list.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    }
    return list;
  }, [projects, search, sortBy]);

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await onDeleteProject(deleteTarget.id);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const missingTools = doctorReport
    ? doctorReport.tools.filter((t) => t.required && t.status !== 'found')
    : [];

  return (
    <main className="max-w-[1400px] mx-auto px-4 lg:px-8 py-6 space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">مشاريعي</h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
            أنشئ مشاريع فيديو متحرك 16:9 بالكامل بالبرمجة عبر خط إنتاج مرحلي محلي ومُراقَب بشرياً.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenNewProject}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap transition-colors"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-contrast)',
            }}
          >
            <span>+ مشروع جديد</span>
          </button>
          <button
            type="button"
            onClick={onCreateDemoProject}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-semibold whitespace-nowrap transition-colors hover:opacity-90"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            <FlaskConical className="w-4 h-4" />
            <span>مشروع تجريبي</span>
          </button>
        </div>
      </div>

      {/* Doctor Required Gate Banner */}
      {doctorReport && !doctorReport.requiredHealthy && (
        <div
          role="alert"
          className="rounded-2xl border p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
          style={{
            backgroundColor: 'var(--warn-bg)',
            borderColor: 'var(--warn-border)',
          }}
        >
          <div className="flex items-start gap-3">
            <AlertTriangle
              className="w-5 h-5 shrink-0 mt-0.5"
              style={{ color: 'var(--warn-text)' }}
            />
            <div className="space-y-1 text-sm">
              <p className="font-bold" style={{ color: 'var(--warn-text)' }}>
                يوجد أدوات مطلوبة غير مكتملة:{' '}
                <bdi dir="ltr">{missingTools.map((t) => t.name).join(', ')}</bdi>
              </p>
              <p style={{ color: 'var(--text-secondary)' }}>
                الدخول إلى خط الإنتاج مقفل مؤقتاً حتى تكتمل الأدوات الأساسية (<bdi dir="ltr">Node, Python, FFmpeg, FFprobe, HyperFrames</bdi>). الأدوات الاختيارية مثل <bdi dir="ltr">Manim, Auto-Editor</bdi> لا تمنع العمل.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenDoctorSettings}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold shrink-0"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-contrast)',
            }}
          >
            <Wrench className="w-4 h-4" />
            <span>فحص وتثبيت الأدوات</span>
          </button>
        </div>
      )}

      {/* Search & Sort Controls */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search
            className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            style={{ color: 'var(--text-muted)' }}
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث في المشاريع..."
            aria-label="ابحث في المشاريع"
            className="w-full rounded-xl border pr-10 pl-3.5 py-2 text-sm outline-none"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          />
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="sort-projects" className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            الترتيب:
          </label>
          <select
            id="sort-projects"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'updated' | 'name' | 'oldest')}
            className="rounded-xl border px-3 py-2 text-xs font-medium outline-none"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <option value="updated">الأحدث تعديلاً</option>
            <option value="oldest">الأقدم</option>
            <option value="name">حسب الاسم</option>
          </select>
        </div>
      </div>

      {/* Projects Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="rounded-2xl border overflow-hidden animate-pulse"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div className="aspect-video" style={{ backgroundColor: 'var(--bg-elevated)' }} />
              <div className="p-4 space-y-3">
                <div className="h-4 w-2/3 rounded" style={{ backgroundColor: 'var(--bg-elevated)' }} />
                <div className="h-3 w-full rounded" style={{ backgroundColor: 'var(--bg-elevated)' }} />
                <div className="h-9 w-full rounded-xl" style={{ backgroundColor: 'var(--bg-elevated)' }} />
              </div>
            </div>
          ))}
        </div>
      ) : filteredProjects.length === 0 ? (
        <div
          className="rounded-2xl border p-10 text-center space-y-4"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div
            className="w-14 h-14 mx-auto rounded-2xl flex items-center justify-center border"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--accent-primary)',
            }}
          >
            <Film className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-bold">
              {search.trim() ? 'لا توجد مشاريع مطابقة لبحثك' : 'لا توجد مشاريع بعد'}
            </h2>
            <p className="text-sm max-w-md mx-auto" style={{ color: 'var(--text-muted)' }}>
              ابدأ بإنشاء مشروع جديد أو جرّب "مشروع تجريبي" المرفق بنص وتفريغ جاهز لاختبار خط الإنتاج فوراً.
            </p>
          </div>
          <div className="flex items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={onOpenNewProject}
              className="px-4 py-2 rounded-xl text-sm font-semibold"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-contrast)',
              }}
            >
              + مشروع جديد
            </button>
            <button
              type="button"
              onClick={onCreateDemoProject}
              className="px-4 py-2 rounded-xl border text-sm font-semibold"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            >
              تشغيل مشروع تجريبي
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" data-testid="projects-grid">
          {filteredProjects.map((project) => (
            <article
              key={project.id}
              className="rounded-2xl border overflow-hidden flex flex-col transition-colors"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div className="aspect-video w-full overflow-hidden relative" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                {project.thumbnailSvg ? (
                  <img
                    src={project.thumbnailSvg}
                    alt={`معاينة ${project.name}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <Film className="w-10 h-10 opacity-40" />
                  </div>
                )}
              </div>

              <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                <div className="space-y-1.5">
                  <h2 className="font-bold text-base truncate" title={project.name}>
                    {project.name}
                  </h2>

                  <div
                    className="text-xs flex flex-wrap items-center gap-1.5 tabular-nums"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <span>{getStepLabel(project.currentStep)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{project.stats.sceneCount} مشهد</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatDurationAr(project.stats.durationSec)}</span>
                  </div>

                  <div
                    className="text-xs flex flex-wrap items-center gap-2 tabular-nums"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <span>آخر تحديث: {formatDateAr(project.updatedAt)}</span>
                    {project.stats.exportedReady && (
                      <span
                        className="inline-flex items-center gap-1 font-semibold"
                        style={{ color: 'var(--success-text)' }}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>✓ فيديو جاهز</span>
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onOpenProject(project)}
                    aria-label={`فتح المشروع ${project.name}`}
                    className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors"
                    style={{
                      backgroundColor: 'var(--accent-primary)',
                      color: 'var(--accent-contrast)',
                    }}
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    <span>فتح المشروع</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(project)}
                    aria-label={`حذف ${project.name}`}
                    className="px-3 py-2 rounded-xl text-xs font-medium transition-colors hover:opacity-80"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <span className="flex items-center gap-1">
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>حذف</span>
                    </span>
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-confirm-title"
        >
          <div
            className="w-full max-w-md rounded-2xl border p-6 space-y-4 shadow-2xl"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-strong)',
            }}
          >
            <h2 id="delete-confirm-title" className="text-lg font-bold">
              تأكيد حذف المشروع
            </h2>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              هل أنت متأكد من حذف مشروع <span className="font-bold">«{deleteTarget.name}»</span> وجميع ملفاته المحلية؟ لا يمكن التراجع عن هذا الإجراء.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="px-4 py-2 rounded-xl border text-sm font-medium"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={deleting}
                className="px-4 py-2 rounded-xl text-sm font-semibold"
                style={{
                  backgroundColor: 'var(--danger-text)',
                  color: '#ffffff',
                }}
              >
                {deleting ? 'جارٍ الحذف...' : 'نعم، احذف المشروع'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
