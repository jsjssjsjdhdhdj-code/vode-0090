import React from 'react';
import { X, Download, CheckCircle2 } from 'lucide-react';

interface UpdatesModalProps {
  open: boolean;
  version: string;
  repoUrl: string;
  onClose: () => void;
  onOpenSettings: () => void;
}

export const UpdatesModal: React.FC<UpdatesModalProps> = ({
  open,
  version,
  repoUrl,
  onClose,
  onOpenSettings,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65"
      role="dialog"
      aria-modal="true"
      aria-labelledby="updates-modal-title"
    >
      <div
        className="w-full max-w-lg rounded-2xl border p-6 space-y-4 shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
        }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Download className="w-5 h-5" style={{ color: 'var(--accent-primary)' }} />
            <h2 id="updates-modal-title" className="text-lg font-bold">
              التحديثات التفاضلية (Delta Updates)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة التحديثات"
            className="p-1.5 rounded-lg"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div
          className="rounded-xl border p-4 space-y-2 text-sm"
          style={{
            backgroundColor: 'var(--bg-input)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center justify-between">
            <span style={{ color: 'var(--text-muted)' }}>الإصدار الحالي:</span>
            <span className="font-mono-code font-semibold">v{version}</span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span style={{ color: 'var(--text-muted)' }}>مستودع التحديث:</span>
            <span className="font-mono-code text-xs truncate" dir="ltr">
              {repoUrl}
            </span>
          </div>
          <div className="flex items-center gap-2 pt-2 text-xs" style={{ color: 'var(--success-text)' }}>
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>التحديثات تحافظ تلقائياً على مجلدات المشاريع والإعدادات ومفاتيح API.</span>
          </div>
        </div>

        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
          ملاحظة المرحلة 1: سيتم تفعيل الفحص التلقائي لملف manifest.json الموقّع من GitHub مع التراجع الفوري (Rollback) في المرحلة 8.
        </p>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenSettings();
            }}
            className="px-4 py-2 rounded-xl border text-xs font-semibold"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            تعديل رابط المستودع
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-contrast)',
            }}
          >
            حسناً
          </button>
        </div>
      </div>
    </div>
  );
};
