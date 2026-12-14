import React, { useEffect, useState } from 'react';
import { X, Search, RefreshCw } from 'lucide-react';
import { LogEntry } from '../types/studio';
import { studioApi } from '../utils/api';

interface LogsModalProps {
  open: boolean;
  projectId?: string;
  onClose: () => void;
}

export const LogsModal: React.FC<LogsModalProps> = ({ open, projectId, onClose }) => {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [level, setLevel] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await studioApi.getLogs({ projectId, level, search });
      setLogs(res.logs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر تحميل السجل من الخادم المحلي.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => {
      void load();
    }, search ? 200 : 0);
    return () => clearTimeout(timer);
  }, [open, level, projectId, search]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65"
      role="dialog"
      aria-modal="true"
      aria-labelledby="logs-modal-title"
    >
      <div
        className="w-full max-w-4xl max-h-[85vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
        }}
      >
        <div
          className="px-6 py-4 border-b flex items-center justify-between"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <h2 id="logs-modal-title" className="text-lg font-bold">
            السجل المنظّم {projectId ? '(للمشروع الحالي)' : '(النظام العام)'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق السجل"
            className="p-1.5 rounded-lg"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 border-b flex flex-wrap items-center gap-3" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="relative flex-1 min-w-[200px]">
            <Search
              className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && load()}
              placeholder="بحث في الرسائل أو الوحدات..."
              className="w-full rounded-xl border pr-9 pl-3 py-1.5 text-xs outline-none"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            />
          </div>

          <select
            value={level}
            onChange={(e) => setLevel(e.target.value)}
            aria-label="تصفية حسب المستوى"
            className="rounded-xl border px-3 py-1.5 text-xs"
            style={{
              backgroundColor: 'var(--bg-input)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <option value="all">جميع المستويات</option>
            <option value="info">معلومات (Info)</option>
            <option value="warn">تحذير (Warn)</option>
            <option value="error">خطأ (Error)</option>
          </select>

          <button
            type="button"
            onClick={load}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>تحديث</span>
          </button>
        </div>

        <div className="p-4 overflow-y-auto flex-1 space-y-2">
          {error && (
            <div
              role="alert"
              className="rounded-xl border p-3 text-xs"
              style={{
                backgroundColor: 'var(--danger-bg)',
                borderColor: 'var(--danger-border)',
                color: 'var(--danger-text)',
              }}
            >
              {error}
            </div>
          )}
          {logs.length === 0 ? (
            <p className="text-center text-sm py-8" style={{ color: 'var(--text-muted)' }}>
              لا توجد سجلات مطابقة للفلتر الحالي.
            </p>
          ) : (
            logs.map((entry) => (
              <div
                key={entry.id}
                className="rounded-xl border p-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span
                      className="font-mono-code font-semibold uppercase"
                      style={{
                        color:
                          entry.level === 'error'
                            ? 'var(--danger-text)'
                            : entry.level === 'warn'
                              ? 'var(--warn-text)'
                              : 'var(--accent-primary)',
                      }}
                    >
                      [{entry.level}]
                    </span>
                    <span className="font-mono-code" style={{ color: 'var(--text-muted)' }}>
                      {entry.module}
                    </span>
                  </div>
                  <p style={{ color: 'var(--text-primary)' }}>{entry.message}</p>
                </div>
                <span className="font-mono-code text-[11px] shrink-0" style={{ color: 'var(--text-muted)' }}>
                  {new Date(entry.timestamp).toLocaleString('ar-SA')}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
