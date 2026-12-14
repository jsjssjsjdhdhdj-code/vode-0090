import React, { useEffect, useState } from 'react';
import { X, Copy, Check, Download } from 'lucide-react';
import { studioApi } from '../utils/api';

interface IssueReportModalProps {
  open: boolean;
  projectId?: string;
  onClose: () => void;
}

export const IssueReportModal: React.FC<IssueReportModalProps> = ({
  open,
  projectId,
  onClose,
}) => {
  const [userDescription, setUserDescription] = useState('');
  const [reportText, setReportText] = useState('');
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const buildReport = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await studioApi.generateIssueReport({
        projectId,
        userDescription,
      });
      setReportText(res.reportText);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر إنشاء تقرير المشكلة.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      void buildReport();
    }
  }, [open, projectId]);

  if (!open) return null;

  const handleCopy = async () => {
    if (!reportText) return;
    try {
      await navigator.clipboard.writeText(reportText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('تعذّر النسخ التلقائي — حدّد النص يدوياً واضغط Ctrl+C.');
    }
  };

  const handleSaveFile = () => {
    const blob = new Blob([reportText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `videoshow-issue-report-${new Date().toISOString().slice(0, 10)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65"
      role="dialog"
      aria-modal="true"
      aria-labelledby="issue-report-title"
    >
      <div
        className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
        }}
      >
        <div
          className="px-6 py-4 border-b flex items-center justify-between"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <h2 id="issue-report-title" className="text-lg font-bold">
            تقرير المشكلة (جاهز للنسخ دون أسرار)
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق تقرير المشكلة"
            className="p-1.5 rounded-lg"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-4 flex-1">
          <div>
            <label htmlFor="issue-user-desc" className="block text-xs font-semibold mb-1.5">
              صف المشكلة التي واجهتك (يُدمج في التقرير)
            </label>
            <div className="flex gap-2">
              <input
                id="issue-user-desc"
                type="text"
                value={userDescription}
                onChange={(e) => setUserDescription(e.target.value)}
                placeholder="مثال: توقف التصيير عند الخطوة 3..."
                className="flex-1 rounded-xl border px-3 py-2 text-sm outline-none"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
              <button
                type="button"
                onClick={buildReport}
                className="px-4 py-2 rounded-xl border text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                تحديث التقرير
              </button>
            </div>
          </div>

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

          <textarea
            readOnly
            dir="ltr"
            value={loading ? 'جارٍ تجميع التقرير...' : reportText}
            rows={14}
            aria-label="نص تقرير المشكلة"
            className="w-full rounded-xl border p-3 font-mono-code text-xs leading-relaxed outline-none"
            style={{
              backgroundColor: 'var(--bg-input)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          />
        </div>

        <div
          className="px-6 py-3.5 border-t flex items-center justify-end gap-2"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <button
            type="button"
            onClick={handleSaveFile}
            disabled={!reportText}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl border text-xs font-semibold"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <Download className="w-3.5 h-3.5" />
            <span>حفظ كملف</span>
          </button>
          <button
            type="button"
            onClick={handleCopy}
            disabled={!reportText}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-contrast)',
            }}
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'تم نسخ التقرير' : 'نسخ التقرير كاملاً'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
