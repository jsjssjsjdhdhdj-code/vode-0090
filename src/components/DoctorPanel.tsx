import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RefreshCw,
  Download,
  Copy,
  Terminal,
  Square,
  Check,
  Link2,
  ScanSearch,
  Unlink,
  Server,
} from 'lucide-react';
import { DoctorReport, ToolCheckResult } from '../types/studio';
import { studioApi } from '../utils/api';

interface DoctorPanelProps {
  report: DoctorReport | null;
  loading: boolean;
  onRefresh: () => Promise<void>;
  onScanAndBind: () => Promise<void>;
  onReportUpdated: (report: DoctorReport) => void;
}

export const DoctorPanel: React.FC<DoctorPanelProps> = ({
  report,
  loading,
  onRefresh,
  onScanAndBind,
  onReportUpdated,
}) => {
  const [confirmTool, setConfirmTool] = useState<ToolCheckResult | null>(null);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [unbindingId, setUnbindingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [installingTool, setInstallingTool] = useState<ToolCheckResult | null>(null);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [terminalLines, setTerminalLines] = useState<string[]>([]);
  const [installFinished, setInstallFinished] = useState<{
    ok: boolean;
    error?: string;
  } | null>(null);

  const eventSourceRef = useRef<EventSource | null>(null);
  const terminalEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    terminalEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [terminalLines]);

  useEffect(() => {
    return () => {
      eventSourceRef.current?.close();
    };
  }, []);

  const handleCopyCommand = async (cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const handleUnbind = async (toolId: string) => {
    setUnbindingId(toolId);
    setActionError(null);
    try {
      const res = await studioApi.unbindTool(toolId);
      onReportUpdated(res.report);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'تعذّر فك ربط الأداة وإعادة فحصها.'
      );
    } finally {
      setUnbindingId(null);
    }
  };

  const startInstallStream = (tool: ToolCheckResult) => {
    setConfirmTool(null);
    setInstallingTool(tool);
    setInstallFinished(null);
    setActiveJobId(null);
    setTerminalLines([`$ ${tool.installCommand}\n`]);

    eventSourceRef.current?.close();
    const es = new EventSource(`/api/doctor/install/${encodeURIComponent(tool.id)}`);
    eventSourceRef.current = es;

    es.addEventListener('job', (ev) => {
      const payload = JSON.parse((ev as MessageEvent).data) as {
        jobId: string;
        command: string;
      };
      setActiveJobId(payload.jobId);
      setTerminalLines((prev) => [...prev, `[عملية التثبيت] تنفيذ: ${payload.command}\n`]);
    });

    es.addEventListener('output', (ev) => {
      const payload = JSON.parse((ev as MessageEvent).data) as {
        chunk: string;
        stream: 'stdout' | 'stderr';
      };
      setTerminalLines((prev) => [...prev, payload.chunk]);
    });

    es.addEventListener('done', (ev) => {
      const payload = JSON.parse((ev as MessageEvent).data) as {
        ok: boolean;
        exitCode: number | null;
        report?: DoctorReport;
        error?: string;
      };
      if (payload.report) {
        onReportUpdated(payload.report);
      }
      setInstallFinished({ ok: payload.ok, error: payload.error });
      setActiveJobId(null);
      es.close();
    });

    es.onerror = () => {
      setInstallFinished({
        ok: false,
        error: 'انقطع الاتصال ببث التثبيت من الخادم المحلي.',
      });
      setActiveJobId(null);
      es.close();
    };
  };

  const handleCancelInstall = async () => {
    if (activeJobId) {
      await studioApi.cancelDoctorJob(activeJobId);
      setTerminalLines((prev) => [...prev, '\n[تم الإلغاء بواسطة المستخدم]\n']);
    }
    eventSourceRef.current?.close();
    setActiveJobId(null);
    setInstallFinished({ ok: false, error: 'تم إلغاء التثبيت بناءً على طلبك.' });
  };

  const renderStatus = (tool: ToolCheckResult) => {
    if (tool.status === 'found') {
      return (
        <div className="space-y-0.5">
          <span
            className="inline-flex items-center gap-1.5 text-xs font-semibold"
            style={{ color: 'var(--success-text)' }}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>موجود</span>
          </span>
          {tool.bound && (
            <div
              className="flex items-center gap-1 text-[11px]"
              style={{ color: 'var(--accent-primary)' }}
            >
              <Link2 className="w-3 h-3 shrink-0" />
              <span>مربوط تلقائياً</span>
            </div>
          )}
        </div>
      );
    }
    if (tool.status === 'outdated') {
      return (
        <div className="space-y-0.5">
          <span
            className="inline-flex items-center gap-1.5 text-xs font-semibold"
            style={{ color: 'var(--warn-text)' }}
          >
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>قديم</span>
          </span>
          {tool.bound && (
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              مربوط بإصدار أقدم
            </div>
          )}
        </div>
      );
    }
    if (tool.status === 'removed') {
      return (
        <span
          className="inline-flex items-center gap-1.5 text-xs font-semibold"
          style={{ color: 'var(--danger-text)' }}
        >
          <XCircle className="w-4 h-4 shrink-0" />
          <span>تم حذفها</span>
        </span>
      );
    }
    return (
      <span
        className="inline-flex items-center gap-1.5 text-xs font-semibold"
        style={{ color: 'var(--danger-text)' }}
      >
        <XCircle className="w-4 h-4 shrink-0" />
        <span>مفقود</span>
      </span>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h3 className="text-base font-bold">فاحص ورابط الأدوات الحقيقي (Doctor)</h3>
          {report && (
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              بيئة الخادم: {report.hostSummary} · النظام: {report.osLabel} · بيئة Python المعزولة (.venv):{' '}
              {report.venvExists ? 'مُنشأة وجاهزة' : 'تُنشأ تلقائياً عند التثبيت'}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onScanAndBind}
            disabled={loading}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-contrast)',
            }}
          >
            <ScanSearch className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'جارٍ الفحص الفعلي...' : 'فحص وربط الأدوات تلقائياً'}</span>
          </button>

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>تحقق سريع</span>
          </button>
        </div>
      </div>

      {report?.isCloudPreview && (
        <div
          role="note"
          className="rounded-xl border p-3.5 text-xs leading-relaxed flex items-start gap-2.5"
          style={{
            backgroundColor: 'var(--warn-bg)',
            borderColor: 'var(--warn-border)',
            color: 'var(--text-primary)',
          }}
        >
          <Server className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--warn-text)' }} />
          <div>
            <p className="font-bold" style={{ color: 'var(--warn-text)' }}>
              تنبيه مهم: أنت تشاهد الآن المعاينة السحابية وليست بيئة جهازك المحلي
            </p>
            <p className="mt-1" style={{ color: 'var(--text-secondary)' }}>
              المتصفح لا يستطيع فحص برامج جهازك مباشرة؛ الفحص بالأسفل يفحص فعلياً خادم Linux السحابي للمعاينة ({report.osLabel}). لفحص وربط الأدوات المثبتة على جهازك أنت (Windows/Mac/Linux)، شغّل المشروع محلياً عبر <bdi dir="ltr" className="font-mono-code font-semibold">Run.bat</bdi> أو <bdi dir="ltr" className="font-mono-code font-semibold">run.sh</bdi>.
            </p>
          </div>
        </div>
      )}

      <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
        ينفذ VideoShow Studio أمر التحقق الفعلي لكل أداة على نظام الخادم ويختار أحدث إصدار ثم يحفظ الربط في <span className="font-mono-code">data/tool-bindings.json</span>. إذا حُذفت أداة مربوطة لاحقاً سيظهر لك إشعار فوري بالعربية أسفل الشاشة.
      </p>

      {actionError && (
        <div
          role="alert"
          className="rounded-xl border p-3 text-xs"
          style={{
            backgroundColor: 'var(--danger-bg)',
            borderColor: 'var(--danger-border)',
            color: 'var(--danger-text)',
          }}
        >
          {actionError}
        </div>
      )}

      {/* Tools Table */}
      <div
        className="rounded-xl border overflow-x-auto"
        style={{
          backgroundColor: 'var(--bg-input)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <table className="w-full text-right border-collapse text-xs">
          <thead>
            <tr
              className="border-b"
              style={{
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-muted)',
              }}
            >
              <th className="py-3 px-3 font-semibold">الأداة</th>
              <th className="py-3 px-3 font-semibold">الحالة والربط</th>
              <th className="py-3 px-3 font-semibold">الإصدار</th>
              <th className="py-3 px-3 font-semibold">المسار ونتيجة الفحص الفعلي</th>
              <th className="py-3 px-3 font-semibold">الإجراء</th>
            </tr>
          </thead>
          <tbody>
            {(report?.tools || []).map((tool) => (
              <tr
                key={tool.id}
                className="border-b last:border-b-0"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <td className="py-3 px-3 align-top">
                  <div className="font-bold text-sm flex items-center gap-2">
                    <span>{tool.name}</span>
                    <span
                      className="text-[11px] font-medium"
                      style={{ color: tool.required ? 'var(--warn-text)' : 'var(--text-muted)' }}
                    >
                      ({tool.required ? 'مطلوبة' : 'اختيارية'})
                    </span>
                  </div>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    {tool.purpose}
                  </p>
                </td>
                <td className="py-3 px-3 align-top whitespace-nowrap">{renderStatus(tool)}</td>
                <td className="py-3 px-3 align-top whitespace-nowrap font-mono-code">
                  <div>{tool.version || '—'}</div>
                  <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    الحد الأدنى: {tool.minVersion}
                  </div>
                  {tool.discoveredVersions.length > 1 && (
                    <div className="text-[11px]" style={{ color: 'var(--accent-primary)' }}>
                      الأحدث من {tool.discoveredVersions.length} نسخ
                    </div>
                  )}
                </td>
                <td className="py-3 px-3 align-top min-w-[200px] max-w-[290px]">
                  {tool.path ? (
                    <div className="space-y-1">
                      <span
                        dir="ltr"
                        className="block text-left font-mono-code text-[11px] break-all"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {tool.path}
                      </span>
                      {tool.probeCommand && tool.probeOutput && (
                        <div
                          dir="ltr"
                          className="text-left font-mono-code text-[10px] rounded-md px-2 py-1 border break-all"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-muted)',
                          }}
                        >
                          <div>$ {tool.probeCommand}</div>
                          <div style={{ color: 'var(--success-text)' }}>→ {tool.probeOutput}</div>
                        </div>
                      )}
                    </div>
                  ) : tool.wasRemoved && tool.previousBoundPath ? (
                    <span className="text-[11px]" style={{ color: 'var(--danger-text)' }}>
                      حُذف من: <bdi dir="ltr">{tool.previousBoundPath}</bdi>
                    </span>
                  ) : (
                    <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      لم يُعثر على ملف تنفيذي على الخادم الحالي
                    </span>
                  )}
                </td>
                <td className="py-3 px-3 align-top whitespace-nowrap">
                  {tool.status === 'found' ? (
                    <div className="flex flex-col items-start gap-1.5">
                      <span className="text-xs font-semibold" style={{ color: 'var(--success-text)' }}>
                        مربوط ✓
                      </span>
                      {tool.bound && (
                        <button
                          type="button"
                          onClick={() => handleUnbind(tool.id)}
                          disabled={unbindingId === tool.id}
                          aria-label={`فك ربط ${tool.name}`}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px]"
                          style={{
                            backgroundColor: 'var(--bg-elevated)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-muted)',
                          }}
                        >
                          <Unlink className="w-3 h-3" />
                          <span>{unbindingId === tool.id ? '...' : 'فك الربط'}</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmTool(tool)}
                      aria-label={`تثبيت ${tool.name}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold"
                      style={{
                        backgroundColor: 'var(--accent-primary)',
                        color: 'var(--accent-contrast)',
                      }}
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{tool.status === 'outdated' ? 'تحديث' : 'تثبيت'}</span>
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Live Terminal Panel during/after Install */}
      {installingTool && (
        <div
          className="rounded-xl border p-4 space-y-3"
          style={{
            backgroundColor: '#070a10',
            borderColor: 'var(--border-strong)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
              <Terminal className="w-4 h-4 text-blue-400" />
              <span>طرفية التثبيت المباشرة — {installingTool.name}</span>
            </div>
            <div className="flex items-center gap-2">
              {activeJobId && (
                <button
                  type="button"
                  onClick={handleCancelInstall}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-red-600 text-white"
                >
                  <Square className="w-3 h-3" />
                  <span>إلغاء</span>
                </button>
              )}
              {installFinished && (
                <button
                  type="button"
                  onClick={() => setInstallingTool(null)}
                  className="px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-800 text-slate-200"
                >
                  إغلاق الطرفية
                </button>
              )}
            </div>
          </div>

          <pre
            dir="ltr"
            className="font-mono-code text-xs leading-relaxed max-h-56 overflow-y-auto p-3 rounded-lg bg-black/70 text-slate-200 whitespace-pre-wrap"
          >
            {terminalLines.join('')}
            <div ref={terminalEndRef} />
          </pre>

          {installFinished && (
            <div
              className="rounded-lg p-3 text-xs border"
              style={
                installFinished.ok
                  ? {
                      backgroundColor: 'var(--success-bg)',
                      borderColor: 'var(--success-border)',
                      color: 'var(--success-text)',
                    }
                  : {
                      backgroundColor: 'var(--danger-bg)',
                      borderColor: 'var(--danger-border)',
                      color: 'var(--text-primary)',
                    }
              }
            >
              {installFinished.ok ? (
                <p className="font-semibold">
                  ✓ تم تثبيت {installingTool.name} وربطه تلقائياً بنجاح.
                </p>
              ) : (
                <div className="space-y-1">
                  <p className="font-bold" style={{ color: 'var(--danger-text)' }}>
                    تعذّر إكمال التثبيت التلقائي: {installFinished.error}
                  </p>
                  <p style={{ color: 'var(--text-secondary)' }}>
                    التثبيت اليدوي: {installingTool.manualHint}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Install Confirmation Dialog */}
      {confirmTool && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/70"
          role="dialog"
          aria-modal="true"
          aria-labelledby="install-confirm-title"
        >
          <div
            className="w-full max-w-lg rounded-2xl border p-6 space-y-4 shadow-2xl"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-strong)',
            }}
          >
            <h4 id="install-confirm-title" className="text-base font-bold">
              تأكيد تثبيت {confirmTool.name}
            </h4>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              سيقوم الخادم المحلي بتنفيذ الأمر الموثوق التالي من سجل الأدوات المسموح بها:
            </p>

            <div
              className="rounded-xl border p-3 space-y-2"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                  المصدر: {confirmTool.installSource}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopyCommand(confirmTool.installCommand)}
                  className="flex items-center gap-1 px-2 py-1 rounded-md text-xs border"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {copiedCmd ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedCmd ? 'تم النسخ' : 'نسخ الأمر'}</span>
                </button>
              </div>
              <input
                type="text"
                readOnly
                dir="ltr"
                value={confirmTool.installCommand}
                aria-label="أمر التثبيت الدقيق"
                className="w-full font-mono-code text-xs p-2 rounded-lg border outline-none"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>

            {confirmTool.requiresAdmin && (
              <p className="text-xs" style={{ color: 'var(--warn-text)' }}>
                ملاحظة: قد يتطلب هذا الأمر صلاحيات مدير النظام (sudo). لن يطلب التطبيق صلاحيات عليا بصمت؛ إذا لزم الأمر سيظهر لك الأمر اليدوي.
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmTool(null)}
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
                onClick={() => startInstallStream(confirmTool)}
                className="px-4 py-2 rounded-xl text-sm font-semibold"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-contrast)',
                }}
              >
                تأكيد وتشغيل التثبيت
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
