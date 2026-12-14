import React, { useState } from 'react';
import {
  X,
  Wrench,
  Sliders,
  ShieldAlert,
  Cpu,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertTriangle,
  PlugZap,
  Save,
} from 'lucide-react';
import { AppSettings, DoctorReport, ThemeId } from '../types/studio';
import { DoctorPanel } from './DoctorPanel';
import { StudioApiError, studioApi } from '../utils/api';

interface SettingsModalProps {
  open: boolean;
  initialTab: 'general' | 'tools' | 'ai';
  settings: AppSettings | null;
  doctorReport: DoctorReport | null;
  doctorLoading: boolean;
  onClose: () => void;
  onSaveSettings: (partial: Record<string, unknown>) => Promise<void>;
  onSettingsReload: () => Promise<void>;
  onRefreshDoctor: () => Promise<void>;
  onScanAndBindTools: () => Promise<void>;
  onDoctorReportUpdated: (report: DoctorReport) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  initialTab,
  settings,
  doctorReport,
  doctorLoading,
  onClose,
  onSaveSettings,
  onSettingsReload,
  onRefreshDoctor,
  onScanAndBindTools,
  onDoctorReportUpdated,
}) => {
  const [tab, setTab] = useState<'general' | 'ai' | 'narrator' | 'tools'>(initialTab);
  const [saving, setSaving] = useState(false);

  const [theme, setTheme] = useState<ThemeId>(settings?.theme || 'blue-night');
  const [defaultLanguage, setDefaultLanguage] = useState(settings?.defaultLanguage || 'ar-SA');
  const [defaultResolution, setDefaultResolution] = useState<'1080p' | '1440p' | '4k'>(
    settings?.defaultResolution || '1080p'
  );
  const [defaultFps, setDefaultFps] = useState<30 | 60>(settings?.defaultFps || 30);
  const [githubRepoUrl, setGithubRepoUrl] = useState(settings?.githubRepoUrl || '');
  const [globalSfxPct, setGlobalSfxPct] = useState(settings?.narratorProtection.globalSfxPct ?? 25);
  const [ceilingPct, setCeilingPct] = useState(settings?.narratorProtection.ceilingPct ?? 45);
  const [targetLufs, setTargetLufs] = useState(settings?.narratorProtection.targetLufs ?? -14);
  const [autoDucking, setAutoDucking] = useState(settings?.narratorProtection.autoDucking ?? true);

  // AI Integration fields (strictly API Key + OpenAI Base URL only)
  const [aiKey, setAiKey] = useState('');
  const [showAiKey, setShowAiKey] = useState(false);
  const [aiBaseUrl, setAiBaseUrl] = useState(settings?.ai.baseUrl || '');
  const [testingAi, setTestingAi] = useState(false);
  const [savingAi, setSavingAi] = useState(false);
  const [aiFeedback, setAiFeedback] = useState<{
    ok: boolean;
    title: string;
    detail?: string;
  } | null>(null);

  React.useEffect(() => {
    setTab(initialTab);
  }, [initialTab, open]);

  React.useEffect(() => {
    if (!settings) return;
    setTheme(settings.theme);
    setDefaultLanguage(settings.defaultLanguage);
    setDefaultResolution(settings.defaultResolution);
    setDefaultFps(settings.defaultFps);
    setGithubRepoUrl(settings.githubRepoUrl);
    setGlobalSfxPct(settings.narratorProtection.globalSfxPct);
    setCeilingPct(settings.narratorProtection.ceilingPct);
    setTargetLufs(settings.narratorProtection.targetLufs);
    setAutoDucking(settings.narratorProtection.autoDucking);
    setAiBaseUrl(settings.ai.baseUrl);
  }, [settings]);

  if (!open) return null;

  const handleTestAi = async () => {
    setTestingAi(true);
    setAiFeedback(null);
    try {
      const res = await studioApi.testAiConnection({
        apiKey: aiKey.trim() || undefined,
        baseUrl: aiBaseUrl.trim(),
      });
      await onSettingsReload();
      setAiFeedback({
        ok: true,
        title: `نجح الاتصال بنجاح (${res.model})`,
        detail: `الرد: "${res.reply}" · زمن الاستجابة: ${res.latencyMs}ms`,
      });
    } catch (err) {
      if (err instanceof StudioApiError) {
        setAiFeedback({
          ok: false,
          title: err.details.error,
          detail: `${err.details.reason} — ${err.details.fix}`,
        });
      } else {
        setAiFeedback({
          ok: false,
          title: 'تعذّر اختبار الاتصال',
          detail: err instanceof Error ? err.message : String(err),
        });
      }
    } finally {
      setTestingAi(false);
    }
  };

  const handleSaveAi = async () => {
    setSavingAi(true);
    setAiFeedback(null);
    try {
      const res = await studioApi.saveAiConfig({
        apiKey: aiKey.trim() || undefined,
        baseUrl: aiBaseUrl.trim(),
      });
      setAiKey('');
      await onSettingsReload();
      setAiFeedback({
        ok: true,
        title: 'تم حفظ إعدادات الـ API بنجاح',
        detail: res.hasApiKey
          ? `تم حفظ المفتاح والرابط محلياً (الموديل المعتمد: ${res.textModel}).`
          : `تم حفظ رابط OpenAI Base URL محلياً (الموديل المعتمد: ${res.textModel}).`,
      });
    } catch (err) {
      setAiFeedback({
        ok: false,
        title: 'فشل حفظ إعدادات الـ API',
        detail: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setSavingAi(false);
    }
  };

  const handleClearKey = async () => {
    setSavingAi(true);
    try {
      await studioApi.saveAiConfig({
        clearApiKey: true,
        baseUrl: aiBaseUrl.trim(),
      });
      setAiKey('');
      await onSettingsReload();
      setAiFeedback({
        ok: true,
        title: 'تم مسح مفتاح الـ API المحفوظ',
      });
    } finally {
      setSavingAi(false);
    }
  };

  const handleSaveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveSettings({
        theme,
        defaultLanguage,
        defaultResolution,
        defaultFps,
        githubRepoUrl,
        narratorProtection: {
          globalSfxPct,
          ceilingPct: Math.min(45, Math.max(5, ceilingPct)),
          targetLufs,
          autoDucking,
        },
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
        }}
      >
        <div
          className="px-6 py-4 border-b flex items-center justify-between gap-4"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <h2 id="settings-modal-title" className="text-lg font-bold">
            إعدادات VideoShow Studio
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق الإعدادات"
            className="p-1.5 rounded-lg hover:opacity-80"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div
          className="px-6 pt-3 border-b flex flex-wrap items-center gap-2"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <button
            type="button"
            onClick={() => setTab('ai')}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors"
            style={
              tab === 'ai'
                ? { borderColor: 'var(--accent-primary)', color: 'var(--accent-primary)' }
                : { borderColor: 'transparent', color: 'var(--text-muted)' }
            }
          >
            <Cpu className="w-3.5 h-3.5" />
            <span>ربط الـ API والذكاء الاصطناعي</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('tools')}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors"
            style={
              tab === 'tools'
                ? { borderColor: 'var(--accent-primary)', color: 'var(--accent-primary)' }
                : { borderColor: 'transparent', color: 'var(--text-muted)' }
            }
          >
            <Wrench className="w-3.5 h-3.5" />
            <span>الأدوات (Doctor)</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('general')}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors"
            style={
              tab === 'general'
                ? { borderColor: 'var(--accent-primary)', color: 'var(--accent-primary)' }
                : { borderColor: 'transparent', color: 'var(--text-muted)' }
            }
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>الإعدادات العامة</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('narrator')}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors"
            style={
              tab === 'narrator'
                ? { borderColor: 'var(--accent-primary)', color: 'var(--accent-primary)' }
                : { borderColor: 'transparent', color: 'var(--text-muted)' }
            }
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>حماية صوت الراوي</span>
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1">
          {tab === 'tools' ? (
            <DoctorPanel
              report={doctorReport}
              loading={doctorLoading}
              onRefresh={onRefreshDoctor}
              onScanAndBind={onScanAndBindTools}
              onReportUpdated={onDoctorReportUpdated}
            />
          ) : tab === 'ai' ? (
            <div className="space-y-5">
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                يتحكم محرك الذكاء الاصطناعي (<bdi dir="ltr">AiBrain</bdi>) في توليد الأفكار والسكربتات، تخطيط المشاهد والحركة، وتشخيص مشاكل الأدوات بالعربية. يُحفظ المفتاح محلياً على الخادم فقط ولا يُرسل للمتصفح أو في التقارير.
              </p>

              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="ai-api-key" className="text-xs font-semibold">
                      مفتاح الـ API
                    </label>
                    {settings?.ai.hasApiKey && (
                      <span className="text-[11px] font-semibold" style={{ color: 'var(--success-text)' }}>
                        ✓ يوجد مفتاح محفوظ محلياً
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="relative flex-1">
                      <input
                        id="ai-api-key"
                        type={showAiKey ? 'text' : 'password'}
                        dir="ltr"
                        value={aiKey}
                        onChange={(e) => setAiKey(e.target.value)}
                        placeholder={
                          settings?.ai.hasApiKey ? '••••••••••••••••••••' : 'AIza... / sk-...'
                        }
                        className="w-full rounded-xl border pl-9 pr-3 py-2 text-sm font-mono-code outline-none"
                        style={{
                          backgroundColor: 'var(--bg-input)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-primary)',
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => setShowAiKey((v) => !v)}
                        aria-label={showAiKey ? 'إخفاء المفتاح' : 'إظهار المفتاح'}
                        className="absolute left-2.5 top-1/2 -translate-y-1/2"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {showAiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {settings?.ai.hasApiKey && (
                      <button
                        type="button"
                        onClick={handleClearKey}
                        className="px-2.5 py-2 rounded-xl border text-xs"
                        style={{
                          backgroundColor: 'var(--bg-elevated)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--danger-text)',
                        }}
                      >
                        مسح
                      </button>
                    )}
                  </div>
                  {settings?.ai.hasApiKey && (
                    <p className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
                      اترك الخانة فارغة للإبقاء على المفتاح المحفوظ حالياً.
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="ai-base-url" className="block text-xs font-semibold mb-1.5">
                    <bdi dir="ltr">OpenAI Base URL</bdi>
                  </label>
                  <input
                    id="ai-base-url"
                    type="url"
                    dir="ltr"
                    value={aiBaseUrl}
                    onChange={(e) => setAiBaseUrl(e.target.value)}
                    placeholder="https://api.openai.com/v1"
                    className="w-full rounded-xl border px-3 py-2 text-sm font-mono-code outline-none"
                    style={{
                      backgroundColor: 'var(--bg-input)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>
              </div>

              {aiFeedback && (
                <div
                  role={aiFeedback.ok ? 'status' : 'alert'}
                  className="rounded-xl border p-3.5 text-xs space-y-1"
                  style={
                    aiFeedback.ok
                      ? {
                          backgroundColor: 'var(--success-bg)',
                          borderColor: 'var(--success-border)',
                          color: 'var(--success-text)',
                        }
                      : {
                          backgroundColor: 'var(--danger-bg)',
                          borderColor: 'var(--danger-border)',
                          color: 'var(--danger-text)',
                        }
                  }
                >
                  <div className="flex items-center gap-2 font-bold text-sm">
                    {aiFeedback.ok ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{aiFeedback.title}</span>
                  </div>
                  {aiFeedback.detail && (
                    <p style={{ color: 'var(--text-primary)' }}>{aiFeedback.detail}</p>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleTestAi}
                  disabled={testingAi || savingAi}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl border text-xs font-semibold"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <PlugZap className="w-3.5 h-3.5" />
                  <span>{testingAi ? 'جارٍ اختبار الاتصال...' : 'اختبار الاتصال'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleSaveAi}
                  disabled={savingAi || testingAi}
                  className="flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-semibold"
                  style={{
                    backgroundColor: 'var(--accent-primary)',
                    color: 'var(--accent-contrast)',
                  }}
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingAi ? 'جارٍ الحفظ...' : 'حفظ'}</span>
                </button>
              </div>
            </div>
          ) : (
            <form id="settings-form" onSubmit={handleSaveGeneral} className="space-y-5">
              {tab === 'general' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="set-theme" className="block text-xs font-semibold mb-1.5">
                      السمة الافتراضية
                    </label>
                    <select
                      id="set-theme"
                      value={theme}
                      onChange={(e) => setTheme(e.target.value as ThemeId)}
                      className="w-full rounded-xl border px-3 py-2 text-sm"
                      style={{
                        backgroundColor: 'var(--bg-input)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <option value="blue-night">ليل أزرق</option>
                      <option value="calm-forest">غابة هادئة</option>
                      <option value="day">نهار</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="set-lang" className="block text-xs font-semibold mb-1.5">
                      اللغة الافتراضية للسكربت
                    </label>
                    <select
                      id="set-lang"
                      value={defaultLanguage}
                      onChange={(e) => setDefaultLanguage(e.target.value)}
                      className="w-full rounded-xl border px-3 py-2 text-sm"
                      style={{
                        backgroundColor: 'var(--bg-input)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <option value="ar-SA">العربية (سعودية / خليجية)</option>
                      <option value="ar-MSA">العربية الفصحى</option>
                      <option value="ar-EG">العربية (مصرية)</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="set-res" className="block text-xs font-semibold mb-1.5">
                      الدقة الافتراضية (16:9)
                    </label>
                    <select
                      id="set-res"
                      value={defaultResolution}
                      onChange={(e) =>
                        setDefaultResolution(e.target.value as '1080p' | '1440p' | '4k')
                      }
                      className="w-full rounded-xl border px-3 py-2 text-sm"
                      style={{
                        backgroundColor: 'var(--bg-input)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <option value="1080p">1080p (1920×1080)</option>
                      <option value="1440p">1440p (2560×1440)</option>
                      <option value="4k">4K (3840×2160)</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="set-fps" className="block text-xs font-semibold mb-1.5">
                      معدل الإطارات الافتراضي
                    </label>
                    <select
                      id="set-fps"
                      value={defaultFps}
                      onChange={(e) => setDefaultFps(Number(e.target.value) as 30 | 60)}
                      className="w-full rounded-xl border px-3 py-2 text-sm"
                      style={{
                        backgroundColor: 'var(--bg-input)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <option value={30}>30 إطار/ثانية (افتراضي)</option>
                      <option value={60}>60 إطار/ثانية</option>
                    </select>
                  </div>

                  <div className="md:col-span-2">
                    <label htmlFor="set-gh" className="block text-xs font-semibold mb-1.5">
                      رابط مستودع التحديثات على GitHub
                    </label>
                    <input
                      id="set-gh"
                      type="url"
                      dir="ltr"
                      value={githubRepoUrl}
                      onChange={(e) => setGithubRepoUrl(e.target.value)}
                      className="w-full rounded-xl border px-3 py-2 text-sm font-mono-code"
                      style={{
                        backgroundColor: 'var(--bg-input)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                      }}
                    />
                  </div>
                </div>
              )}

              {tab === 'narrator' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label htmlFor="set-sfx-global" className="block text-xs font-semibold mb-1.5">
                        مستوى المؤثرات الافتراضي (%)
                      </label>
                      <input
                        id="set-sfx-global"
                        type="number"
                        min={0}
                        max={100}
                        value={globalSfxPct}
                        onChange={(e) => setGlobalSfxPct(Number(e.target.value))}
                        className="w-full rounded-xl border px-3 py-2 text-sm tabular-nums"
                        style={{
                          backgroundColor: 'var(--bg-input)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-primary)',
                        }}
                      />
                    </div>
                    <div>
                      <label htmlFor="set-sfx-ceil" className="block text-xs font-semibold mb-1.5">
                        السقف الأقصى مقارنة بالراوي (حد أقصى 45%)
                      </label>
                      <input
                        id="set-sfx-ceil"
                        type="number"
                        min={5}
                        max={45}
                        value={ceilingPct}
                        onChange={(e) => setCeilingPct(Number(e.target.value))}
                        className="w-full rounded-xl border px-3 py-2 text-sm tabular-nums"
                        style={{
                          backgroundColor: 'var(--bg-input)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-primary)',
                        }}
                      />
                    </div>
                    <div>
                      <label htmlFor="set-lufs" className="block text-xs font-semibold mb-1.5">
                        معيار الجهارة النهائي (LUFS)
                      </label>
                      <input
                        id="set-lufs"
                        type="number"
                        min={-24}
                        max={-10}
                        value={targetLufs}
                        onChange={(e) => setTargetLufs(Number(e.target.value))}
                        className="w-full rounded-xl border px-3 py-2 text-sm tabular-nums"
                        style={{
                          backgroundColor: 'var(--bg-input)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-primary)',
                        }}
                      />
                    </div>
                  </div>
                  <label className="flex items-center gap-2.5 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoDucking}
                      onChange={(e) => setAutoDucking(e.target.checked)}
                    />
                    <span>تفعيل الخفض التلقائي للمؤثرات وقت كلام الراوي (Auto-Ducking) افتراضياً</span>
                  </label>
                </div>
              )}
            </form>
          )}
        </div>

        <div
          className="px-6 py-3.5 border-t flex items-center justify-end gap-2"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border text-xs font-semibold"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            إغلاق
          </button>
          {(tab === 'general' || tab === 'narrator') && (
            <button
              type="submit"
              form="settings-form"
              disabled={saving}
              className="px-5 py-2 rounded-xl text-xs font-semibold"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-contrast)',
              }}
            >
              {saving ? 'جارٍ الحفظ...' : 'حفظ الإعدادات'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
