import React from 'react';
import { AlertTriangle, CheckCircle2, Info, Sparkles, X, XCircle } from 'lucide-react';
import { BottomNotification } from '../types/studio';

interface BottomNotificationsProps {
  notifications: BottomNotification[];
  onDismiss: (id: string) => void;
  onDismissAll: () => void;
}

export const BottomNotifications: React.FC<BottomNotificationsProps> = ({
  notifications,
  onDismiss,
  onDismissAll,
}) => {
  if (notifications.length === 0) return null;

  return (
    <aside
      aria-label="إشعارات النظام والأدوات"
      className="fixed bottom-4 left-4 right-4 z-40 max-w-4xl mx-auto space-y-2 pointer-events-none"
    >
      {notifications.length > 1 && (
        <div className="flex justify-end pointer-events-auto">
          <button
            type="button"
            onClick={onDismissAll}
            className="px-3 py-1 rounded-lg border text-xs font-semibold shadow-lg"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-secondary)',
            }}
          >
            مسح كل الإشعارات ({notifications.length})
          </button>
        </div>
      )}

      {notifications.slice(0, 3).map((item) => {
        const isError = item.severity === 'error';
        const isWarn = item.severity === 'warn';
        const isSuccess = item.severity === 'success';

        const palette = isError
          ? {
              bg: 'var(--bg-surface)',
              border: 'var(--danger-border)',
              accent: 'var(--danger-text)',
              Icon: XCircle,
            }
          : isWarn
            ? {
                bg: 'var(--bg-surface)',
                border: 'var(--warn-border)',
                accent: 'var(--warn-text)',
                Icon: AlertTriangle,
              }
            : isSuccess
              ? {
                  bg: 'var(--bg-surface)',
                  border: 'var(--success-border)',
                  accent: 'var(--success-text)',
                  Icon: CheckCircle2,
                }
              : {
                  bg: 'var(--bg-surface)',
                  border: 'var(--border-strong)',
                  accent: 'var(--accent-primary)',
                  Icon: Info,
                };

        const Icon = palette.Icon;

        return (
          <div
            key={item.id}
            role={isError || isWarn ? 'alert' : 'status'}
            className="pointer-events-auto rounded-2xl border p-4 shadow-2xl flex items-start justify-between gap-3"
            style={{
              backgroundColor: palette.bg,
              borderColor: palette.border,
            }}
          >
            <div className="flex items-start gap-3 min-w-0">
              <Icon className="w-5 h-5 shrink-0 mt-0.5" style={{ color: palette.accent }} />
              <div className="space-y-1 text-xs min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-bold text-sm" style={{ color: palette.accent }}>
                    {item.title}
                  </p>
                  {item.diagnosedByAi && (
                    <span
                      className="inline-flex items-center gap-1 text-[11px] font-semibold"
                      style={{ color: 'var(--accent-primary)' }}
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>تشخيص تلقائي عبر AI</span>
                    </span>
                  )}
                </div>
                {item.reason && (
                  <p style={{ color: 'var(--text-secondary)' }}>
                    <strong style={{ color: 'var(--text-primary)' }}>السبب: </strong>
                    {item.reason}
                  </p>
                )}
                {item.fix && (
                  <p style={{ color: 'var(--text-primary)' }}>
                    <strong>الحل: </strong>
                    {item.fix}
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => onDismiss(item.id)}
              aria-label={`إغلاق إشعار: ${item.title}`}
              className="p-1.5 rounded-lg shrink-0 hover:opacity-80"
              style={{ color: 'var(--text-muted)' }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </aside>
  );
};
