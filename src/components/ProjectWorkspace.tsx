import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Lock,
  AlertTriangle,
  RefreshCw,
  MonitorPlay,
  Sparkles,
  Wand2,
  Copy,
  CheckCircle2,
} from 'lucide-react';
import {
  BottomNotification,
  CleanScriptReport,
  DoctorReport,
  IdeaCandidate,
  Project,
  StepId,
} from '../types/studio';
import { StudioApiError, studioApi } from '../utils/api';
import {
  STEP_META,
  formatDurationAr,
  getStepLabel,
  getStepStatusLabelAr,
  isStepEnterable,
} from '../utils/formatters';

interface ProjectWorkspaceProps {
  project: Project;
  doctorReport?: DoctorReport | null;
  onUpdateProject: (payload: {
    name?: string;
    currentStep?: StepId;
    inputs?: Partial<Project['inputs']>;
    editedApprovedStep?: StepId;
  }) => Promise<void>;
  onApproveStep: (stepId: StepId) => Promise<void>;
  onRegenerateAffected: () => Promise<void>;
  onBackHome: () => void;
  onNotify: (item: Omit<BottomNotification, 'id' | 'timestamp'>) => void;
  onOpenAiSettings: () => void;
  onOpenDoctorSettings?: () => void;
}

export const ProjectWorkspace: React.FC<ProjectWorkspaceProps> = ({
  project,
  doctorReport,
  onUpdateProject,
  onApproveStep,
  onRegenerateAffected,
  onBackHome,
  onNotify,
  onOpenAiSettings,
  onOpenDoctorSettings,
}) => {
  const [nameDraft, setNameDraft] = useState(project.name);
  const [ideaSource, setIdeaSource] = useState<'suggestions' | 'title' | 'script'>(
    project.inputs.ideaSource
  );
  const [nicheDraft, setNicheDraft] = useState(project.inputs.niche);
  const [titleDraft, setTitleDraft] = useState(project.inputs.title);
  const [languageDraft, setLanguageDraft] = useState(project.inputs.language);
  const [rawScriptDraft, setRawScriptDraft] = useState(project.inputs.rawScript);
  const [toneDraft, setToneDraft] = useState(project.inputs.tone);
  const [durationDraft, setDurationDraft] = useState(project.inputs.targetDurationSec);
  const [busy, setBusy] = useState(false);

  const [aiBusy, setAiBusy] = useState<'ideas' | 'script' | 'rewrite' | null>(null);
  const [candidates, setCandidates] = useState<IdeaCandidate[]>([]);
  const [cleanReport, setCleanReport] = useState<CleanScriptReport | null>(null);
  const [copiedClean, setCopiedClean] = useState(false);

  const autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingPatchRef = useRef<(Partial<Project['inputs']> & { name?: string }) | null>(null);
  const scriptTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (autosaveTimer.current) {
      clearTimeout(autosaveTimer.current);
      autosaveTimer.current = null;
    }
    pendingPatchRef.current = null;
    setCandidates([]);
    setCleanReport(null);
    setNameDraft(project.name);
    setIdeaSource(project.inputs.ideaSource);
    setNicheDraft(project.inputs.niche);
    setTitleDraft(project.inputs.title);
    setLanguageDraft(project.inputs.language);
    setRawScriptDraft(project.inputs.rawScript);
    setToneDraft(project.inputs.tone);
    setDurationDraft(project.inputs.targetDurationSec);
  }, [project.id]);

  useEffect(() => {
    return () => {
      if (autosaveTimer.current) {
        clearTimeout(autosaveTimer.current);
        autosaveTimer.current = null;
      }
    };
  }, []);

  const activeStep = project.currentStep;
  const activeStepIdx = STEP_META.findIndex((s) => s.id === activeStep);
  const activeStepMeta = STEP_META[activeStepIdx] || STEP_META[0];
  const needsReviewSteps = STEP_META.filter(
    (m) => project.steps[m.id].status === 'needs-review'
  );

  const flushPendingAutosave = async () => {
    if (autosaveTimer.current) {
      clearTimeout(autosaveTimer.current);
      autosaveTimer.current = null;
    }
    const patch = pendingPatchRef.current;
    if (!patch) return;
    pendingPatchRef.current = null;

    const { name, ...inputsPatch } = patch;
    const wasApproved = project.steps.inputs.approved;
    await onUpdateProject({
      name,
      inputs: Object.keys(inputsPatch).length > 0 ? inputsPatch : undefined,
      editedApprovedStep: wasApproved ? 'inputs' : undefined,
    });
  };

  const scheduleInputsAutosave = (
    nextValues: Partial<Project['inputs']> & { name?: string }
  ) => {
    const sanitized = { ...nextValues };
    if (sanitized.targetDurationSec !== undefined) {
      sanitized.targetDurationSec = Math.min(
        3600,
        Math.max(15, Math.round(sanitized.targetDurationSec || 15))
      );
    }
    pendingPatchRef.current = {
      ...(pendingPatchRef.current || {}),
      ...sanitized,
    };
    if (autosaveTimer.current) {
      clearTimeout(autosaveTimer.current);
    }
    autosaveTimer.current = setTimeout(() => {
      void flushPendingAutosave();
    }, 450);
  };

  const notifyAiError = (err: unknown) => {
    if (err instanceof StudioApiError) {
      onNotify({
        severity: 'error',
        title: err.details.error,
        reason: err.details.reason,
        fix: err.details.fix,
      });
    } else {
      onNotify({
        severity: 'error',
        title: 'تعذّر تنفيذ طلب الذكاء الاصطناعي',
        reason: err instanceof Error ? err.message : String(err),
        fix: 'تحقق من ربط الـ API في الإعدادات.',
      });
    }
  };

  const handleSuggestIdeas = async () => {
    setAiBusy('ideas');
    try {
      const res = await studioApi.generateIdeas({
        niche: nicheDraft || titleDraft || nameDraft,
        language: languageDraft,
        tone: toneDraft,
      });
      setCandidates(res.candidates);
      onNotify({
        severity: 'success',
        title: `تم توليد ${res.candidates.length} اقتراحات عناوين عبر الـ API`,
      });
    } catch (err) {
      notifyAiError(err);
    } finally {
      setAiBusy(null);
    }
  };

  const handleGenerateScript = async () => {
    setAiBusy('script');
    try {
      const res = await studioApi.generateScript({
        title: titleDraft || nameDraft,
        language: languageDraft,
        targetDurationSec: durationDraft,
        tone: toneDraft,
      });
      setRawScriptDraft(res.script);
      setCleanReport(null);
      await onUpdateProject({
        inputs: {
          title: res.title || titleDraft,
          rawScript: res.script,
          cleanScriptApproved: false,
        },
        editedApprovedStep: project.steps.inputs.approved ? 'inputs' : undefined,
      });
      onNotify({
        severity: 'success',
        title: 'تم توليد السكربت بنجاح عبر الـ API',
        fix: 'افحص النص عبر منظّف النطق الصوتي ثم اعتمده للمتابعة.',
      });
    } catch (err) {
      notifyAiError(err);
    } finally {
      setAiBusy(null);
    }
  };

  const handleRewriteSelection = async () => {
    const el = scriptTextareaRef.current;
    const start = el?.selectionStart ?? 0;
    const end = el?.selectionEnd ?? 0;
    const selected =
      end > start ? rawScriptDraft.slice(start, end) : rawScriptDraft.trim();

    if (!selected) {
      onNotify({
        severity: 'warn',
        title: 'لا يوجد نص لإعادة الصياغة',
        reason: 'حدّد فقرة داخل السكربت أو اكتب نصاً أولاً.',
      });
      return;
    }

    setAiBusy('rewrite');
    try {
      const res = await studioApi.rewriteParagraph({
        paragraph: selected,
        tone: toneDraft,
        language: languageDraft,
      });
      const updatedText =
        end > start
          ? rawScriptDraft.slice(0, start) +
            res.rewrittenParagraph +
            rawScriptDraft.slice(end)
          : res.rewrittenParagraph;
      setRawScriptDraft(updatedText);
      setCleanReport(null);
      await onUpdateProject({
        inputs: { rawScript: updatedText, cleanScriptApproved: false },
      });
      onNotify({
        severity: 'success',
        title: 'تمت إعادة صياغة الفقرة بنجاح عبر الـ API',
      });
    } catch (err) {
      notifyAiError(err);
    } finally {
      setAiBusy(null);
    }
  };

  const handleRunCleaner = async () => {
    try {
      await flushPendingAutosave();
      const res = await studioApi.cleanScript(rawScriptDraft);
      setCleanReport(res.report);
      await onUpdateProject({
        inputs: {
          cleanScript: res.report.cleanText,
          cleanScriptApproved: false,
        },
      });
    } catch (err) {
      notifyAiError(err);
    }
  };

  const handleApproveCleanScript = async () => {
    const cleanText = cleanReport?.cleanText || rawScriptDraft.trim();
    if (!cleanText) return;
    try {
      await flushPendingAutosave();
      await onUpdateProject({
        inputs: {
          cleanScript: cleanText,
          cleanScriptApproved: true,
        },
      });
      onNotify({
        severity: 'success',
        title: 'تم اعتماد النص الصوتي النظيف بنجاح',
      });
    } catch (err) {
      notifyAiError(err);
    }
  };

  const handleCopyClean = async () => {
    const text = cleanReport?.cleanText || project.inputs.cleanScript;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedClean(true);
      setTimeout(() => setCopiedClean(false), 1800);
    } catch {
      onNotify({
        severity: 'warn',
        title: 'تعذّر النسخ التلقائي إلى الحافظة',
        reason: 'المتصفح قيّد صلاحية الحافظة التلقائية.',
        fix: 'حدّد النص النظيف واضغط Ctrl+C للنسخ.',
      });
    }
  };

  const handleSelectStep = async (targetStep: StepId) => {
    if (!isStepEnterable(project, targetStep)) return;
    await flushPendingAutosave();
    await onUpdateProject({ currentStep: targetStep });
  };

  const handleContinue = async () => {
    await flushPendingAutosave();
    if (activeStep === 'inputs' && !project.inputs.cleanScriptApproved) {
      onNotify({
        severity: 'warn',
        title: 'يجب تنظيف واعتماد النص الصوتي قبل المتابعة',
        reason: 'المسار يتطلب تنظيف السكربت من الأسطر الفارغة والرموز لضمان نطق خارجي سليم.',
        fix: 'اضغط «تنظيف وفحص النطق الصوتي» ثم «اعتماد النص النظيف» قبل المتابعة.',
      });
      return;
    }
    if (activeStep === 'export' && doctorReport && !doctorReport.requiredHealthy) {
      onNotify({
        severity: 'error',
        title: 'أدوات التصيير والتصدير غير مكتملة',
        reason: `يتطلب التصدير النهائي اكتمال: ${doctorReport.missingRequiredIds.join('، ')}`,
        fix: 'افتح الإعدادات ← الأدوات (Doctor) لاستكمال التثبيت ثم أعد المحاولة.',
      });
      onOpenDoctorSettings?.();
      return;
    }
    setBusy(true);
    try {
      await onApproveStep(activeStep);
    } finally {
      setBusy(false);
    }
  };

  const handleBack = async () => {
    await flushPendingAutosave();
    if (activeStepIdx <= 0) {
      onBackHome();
      return;
    }
    const prevStep = STEP_META[activeStepIdx - 1].id;
    await onUpdateProject({ currentStep: prevStep });
  };

  const targetWordsEstimate = Math.max(30, Math.round((durationDraft / 60) * 135));

  return (
    <main className="max-w-[1400px] mx-auto px-4 lg:px-8 py-5 space-y-5 pb-24">
      {/* Horizontal 6-Step RTL Stepper */}
      <nav
        aria-label="مراحل خط إنتاج الفيديو"
        className="rounded-2xl border p-2.5 overflow-x-auto"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <ol className="flex items-center justify-between gap-1.5 min-w-[780px]">
          {STEP_META.map((step, index) => {
            const state = project.steps[step.id];
            const isCurrent = project.currentStep === step.id;
            const enterable = isStepEnterable(project, step.id);

            let badgeStyle: React.CSSProperties = {
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-muted)',
            };
            if (isCurrent) {
              badgeStyle = {
                backgroundColor: 'var(--accent-soft)',
                borderColor: 'var(--accent-primary)',
                color: 'var(--text-primary)',
              };
            } else if (state.status === 'done') {
              badgeStyle = {
                backgroundColor: 'var(--success-bg)',
                borderColor: 'var(--success-border)',
                color: 'var(--success-text)',
              };
            } else if (state.status === 'needs-review' || state.status === 'warning') {
              badgeStyle = {
                backgroundColor: 'var(--warn-bg)',
                borderColor: 'var(--warn-border)',
                color: 'var(--warn-text)',
              };
            }

            return (
              <React.Fragment key={step.id}>
                <li className="flex-1 min-w-0">
                  <button
                    type="button"
                    disabled={!enterable}
                    onClick={() => handleSelectStep(step.id)}
                    aria-current={isCurrent ? 'step' : undefined}
                    className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                    style={badgeStyle}
                  >
                    <span
                      className="w-5 h-5 rounded-md flex items-center justify-center text-[11px] font-mono-code border shrink-0"
                      style={{ borderColor: 'currentColor' }}
                    >
                      {state.status === 'done' ? (
                        <Check className="w-3 h-3" />
                      ) : state.status === 'locked' ? (
                        <Lock className="w-3 h-3" />
                      ) : (
                        step.number
                      )}
                    </span>
                    <span className="truncate">{step.label}</span>
                    {state.status === 'needs-review' && (
                      <span className="text-[10px] font-bold">(مراجعة)</span>
                    )}
                  </button>
                </li>
                {index < STEP_META.length - 1 && (
                  <li aria-hidden="true" className="px-1 shrink-0" style={{ color: 'var(--text-muted)' }}>
                    ←
                  </li>
                )}
              </React.Fragment>
            );
          })}
        </ol>
      </nav>

      {/* Dependent steps warning banner */}
      {needsReviewSteps.length > 0 && (
        <div
          role="alert"
          className="rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          style={{
            backgroundColor: 'var(--warn-bg)',
            borderColor: 'var(--warn-border)',
          }}
        >
          <div className="flex items-start gap-2.5 text-sm">
            <AlertTriangle
              className="w-5 h-5 shrink-0 mt-0.5"
              style={{ color: 'var(--warn-text)' }}
            />
            <div>
              <p className="font-bold" style={{ color: 'var(--warn-text)' }}>
                توجد خطوات لاحقة بحاجة إلى مراجعة ({needsReviewSteps.map((s) => s.label).join('، ')})
              </p>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                لأنك عدّلت خطوة معتمدة سابقة، تم تعليم الخطوات التابعة فقط دون حذف أي عمل سابق.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRegenerateAffected}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold shrink-0"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-contrast)',
            }}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>إعادة توليد المتأثر فقط</span>
          </button>
        </div>
      )}

      {/* Step Action Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold">
            {activeStepMeta.number}. {activeStepMeta.label}
          </h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--text-muted)' }}>
            {activeStepMeta.shortDesc} · الحالة: {getStepStatusLabelAr(project.steps[activeStep].status)}
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleBack}
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl border text-sm font-semibold whitespace-nowrap"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            <ArrowRight className="w-4 h-4" />
            <span>{activeStepIdx === 0 ? 'رجوع للمشاريع' : 'رجوع'}</span>
          </button>

          <button
            type="button"
            onClick={handleContinue}
            disabled={busy}
            className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap disabled:opacity-60"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-contrast)',
            }}
          >
            <span>
              {activeStep === 'export' ? 'اعتماد التصدير النهائي' : 'المتابعة'}
            </span>
            <ArrowLeft className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Workspace Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section
          className="lg:col-span-7 rounded-2xl border p-5 space-y-4"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {activeStep === 'inputs' ? (
            <>
              <div className="flex items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  يتحكم محرك الذكاء الاصطناعي (<bdi dir="ltr">AiBrain</bdi>) في اقتراح الأفكار وكتابة السكربت وتجهيز المراحل التالية.
                </span>
                <button
                  type="button"
                  onClick={onOpenAiSettings}
                  className="text-xs font-semibold underline shrink-0"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  إعدادات ربط API
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="proj-name-input" className="block text-xs font-semibold mb-1.5">
                    اسم المشروع
                  </label>
                  <input
                    id="proj-name-input"
                    type="text"
                    value={nameDraft}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNameDraft(val);
                      if (val.trim()) scheduleInputsAutosave({ name: val.trim() });
                    }}
                    className="w-full rounded-xl border px-3.5 py-2 text-sm outline-none"
                    style={{
                      backgroundColor: 'var(--bg-input)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>

                <div>
                  <label htmlFor="proj-source-select" className="block text-xs font-semibold mb-1.5">
                    مصدر الفكرة
                  </label>
                  <select
                    id="proj-source-select"
                    value={ideaSource}
                    onChange={(e) => {
                      const val = e.target.value as 'suggestions' | 'title' | 'script';
                      setIdeaSource(val);
                      scheduleInputsAutosave({ ideaSource: val });
                    }}
                    className="w-full rounded-xl border px-3 py-2 text-sm outline-none"
                    style={{
                      backgroundColor: 'var(--bg-input)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <option value="suggestions">اقتراحات ذكية حسب المجال</option>
                    <option value="title">عنوان جاهز</option>
                    <option value="script">سكربت جاهز</option>
                  </select>
                </div>

                {ideaSource === 'suggestions' && (
                  <div className="sm:col-span-2 flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={nicheDraft}
                      onChange={(e) => {
                        setNicheDraft(e.target.value);
                        scheduleInputsAutosave({ niche: e.target.value });
                      }}
                      placeholder="اكتب المجال (مثال: قصص نجاح وغرائب المال)"
                      aria-label="المجال لاقتراح الأفكار"
                      className="flex-1 rounded-xl border px-3.5 py-2 text-sm outline-none"
                      style={{
                        backgroundColor: 'var(--bg-input)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                      }}
                    />
                    <button
                      type="button"
                      onClick={handleSuggestIdeas}
                      disabled={aiBusy !== null}
                      className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold shrink-0"
                      style={{
                        backgroundColor: 'var(--accent-primary)',
                        color: 'var(--accent-contrast)',
                      }}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>{aiBusy === 'ideas' ? 'جارٍ الاقتراح...' : 'اقترح 10 أفكار بالـ API'}</span>
                    </button>
                  </div>
                )}

                {candidates.length > 0 && (
                  <div className="sm:col-span-2 space-y-2 max-h-48 overflow-y-auto rounded-xl border p-3" style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}>
                    <p className="text-xs font-bold">اختر عنواناً من اقتراحات الذكاء الاصطناعي:</p>
                    {candidates.map((c, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setTitleDraft(c.title);
                          scheduleInputsAutosave({ title: c.title });
                        }}
                        className="w-full text-right p-2 rounded-lg border text-xs transition-colors hover:opacity-90"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: titleDraft === c.title ? 'var(--accent-primary)' : 'var(--border-subtle)',
                        }}
                      >
                        <div className="font-bold">{c.title}</div>
                        <div style={{ color: 'var(--text-muted)' }}>
                          {c.angle} · {c.rationale}
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                <div>
                  <label htmlFor="proj-title-input" className="block text-xs font-semibold mb-1.5">
                    عنوان الفيديو
                  </label>
                  <input
                    id="proj-title-input"
                    type="text"
                    value={titleDraft}
                    onChange={(e) => {
                      const val = e.target.value;
                      setTitleDraft(val);
                      scheduleInputsAutosave({ title: val });
                    }}
                    placeholder="اكتب عنوان الفيديو..."
                    className="w-full rounded-xl border px-3.5 py-2 text-sm outline-none"
                    style={{
                      backgroundColor: 'var(--bg-input)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>

                <div>
                  <label htmlFor="proj-lang-input" className="block text-xs font-semibold mb-1.5">
                    اللغة واللهجة
                  </label>
                  <select
                    id="proj-lang-input"
                    value={languageDraft}
                    onChange={(e) => {
                      setLanguageDraft(e.target.value);
                      scheduleInputsAutosave({ language: e.target.value });
                    }}
                    className="w-full rounded-xl border px-3 py-2 text-sm outline-none"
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
                  <label htmlFor="proj-duration-input" className="block text-xs font-semibold mb-1.5">
                    المدة المستهدفة بالثواني (~{targetWordsEstimate} كلمة)
                  </label>
                  <input
                    id="proj-duration-input"
                    type="number"
                    min={15}
                    max={3600}
                    value={durationDraft}
                    onChange={(e) => {
                      const val = Number(e.target.value) || 60;
                      setDurationDraft(val);
                      scheduleInputsAutosave({ targetDurationSec: val });
                    }}
                    className="w-full rounded-xl border px-3.5 py-2 text-sm tabular-nums outline-none"
                    style={{
                      backgroundColor: 'var(--bg-input)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>

                <div>
                  <label htmlFor="proj-tone-input" className="block text-xs font-semibold mb-1.5">
                    أسلوب السرد والنبرة
                  </label>
                  <input
                    id="proj-tone-input"
                    type="text"
                    value={toneDraft}
                    onChange={(e) => {
                      const val = e.target.value;
                      setToneDraft(val);
                      scheduleInputsAutosave({ tone: val });
                    }}
                    className="w-full rounded-xl border px-3.5 py-2 text-sm outline-none"
                    style={{
                      backgroundColor: 'var(--bg-input)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="proj-script-input" className="text-xs font-semibold">
                    نص السكربت ({rawScriptDraft.trim() ? rawScriptDraft.trim().split(/\s+/).length : 0} كلمة)
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleGenerateScript}
                      disabled={aiBusy !== null}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold"
                      style={{
                        backgroundColor: 'var(--accent-primary)',
                        color: 'var(--accent-contrast)',
                      }}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>{aiBusy === 'script' ? 'جارٍ التوليد...' : 'توليد السكربت بالـ API'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleRewriteSelection}
                      disabled={aiBusy !== null}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        borderColor: 'var(--border-strong)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      <span>{aiBusy === 'rewrite' ? 'جارٍ الصياغة...' : 'إعادة صياغة المحدد'}</span>
                    </button>
                  </div>
                </div>

                <textarea
                  ref={scriptTextareaRef}
                  id="proj-script-input"
                  rows={7}
                  value={rawScriptDraft}
                  onChange={(e) => {
                    const val = e.target.value;
                    setRawScriptDraft(val);
                    setCleanReport(null);
                    scheduleInputsAutosave({ rawScript: val, cleanScriptApproved: false });
                  }}
                  placeholder="أدخل نص السكربت أو ولّده مباشرة بالذكاء الاصطناعي..."
                  className="w-full rounded-xl border p-3.5 text-sm leading-relaxed outline-none"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>

              {/* Mandatory TTS-safe cleaner */}
              <div
                className="rounded-xl border p-4 space-y-3"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  borderColor: project.inputs.cleanScriptApproved
                    ? 'var(--success-border)'
                    : 'var(--border-strong)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold">منظّف النطق الصوتي الإلزامي (TTS-Safe Cleaner)</h3>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      يزيل الأسطر الفارغة والعناوين والأقواس وينبّه على الأرقام والجمل الطويلة قبل المتابعة.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleRunCleaner}
                    disabled={!rawScriptDraft.trim()}
                    className="px-3.5 py-2 rounded-xl border text-xs font-semibold disabled:opacity-50"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    تنظيف وفحص النطق الصوتي
                  </button>
                </div>

                {cleanReport && (
                  <div className="space-y-3 pt-2 border-t text-xs" style={{ borderColor: 'var(--border-subtle)' }}>
                    {cleanReport.diffSummary.length > 0 && (
                      <ul className="list-disc pr-5 space-y-0.5" style={{ color: 'var(--text-secondary)' }}>
                        {cleanReport.diffSummary.map((d, i) => (
                          <li key={i}>{d}</li>
                        ))}
                      </ul>
                    )}

                    {cleanReport.warnings.length > 0 && (
                      <div className="space-y-1">
                        {cleanReport.warnings.map((w, i) => (
                          <p key={i} style={{ color: 'var(--warn-text)' }}>
                            ⚠ {w.message}
                          </p>
                        ))}
                      </div>
                    )}

                    <div className="p-3 rounded-lg border leading-relaxed" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
                      {cleanReport.cleanText}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={handleCopyClean}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold"
                        style={{
                          backgroundColor: 'var(--bg-elevated)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        {copiedClean ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedClean ? 'تم نسخ النص النظيف' : 'نسخ النص النظيف'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleApproveCleanScript}
                        className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold"
                        style={{
                          backgroundColor: 'var(--success-text)',
                          color: '#052016',
                        }}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>اعتماد النص النظيف</span>
                      </button>
                    </div>
                  </div>
                )}

                {project.inputs.cleanScriptApproved && (
                  <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--success-text)' }}>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>✓ النص الصوتي النظيف معتمد — يمكنك المتابعة للخطوة التالية.</span>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="space-y-4 py-4">
              <h2 className="text-base font-bold">
                مساحة عمل: {getStepLabel(activeStep)}
              </h2>
              <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                تم فتح هذه الخطوة بعد اعتماد جميع الخطوات السابقة. سيتم ربط محررات وأدوات «{getStepLabel(activeStep)}» الكاملة في المراحل التالية، مع تحكم محرك <bdi dir="ltr">AiBrain</bdi> في تنفيذ الخطوات.
              </p>

              <div
                className="rounded-xl border p-4 grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs tabular-nums"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div>
                  <span className="block" style={{ color: 'var(--text-muted)' }}>
                    المشاهد المسجلة
                  </span>
                  <span className="font-bold text-sm">{project.stats.sceneCount}</span>
                </div>
                <div>
                  <span className="block" style={{ color: 'var(--text-muted)' }}>
                    المدة
                  </span>
                  <span className="font-bold text-sm">
                    {formatDurationAr(project.stats.durationSec || project.inputs.targetDurationSec)}
                  </span>
                </div>
                <div>
                  <span className="block" style={{ color: 'var(--text-muted)' }}>
                    التفريغ
                  </span>
                  <span className="font-bold text-sm">
                    {project.audioSummary.transcriptFilename || 'غير مرفق بعد'}
                  </span>
                </div>
              </div>

              {activeStep === 'export' && doctorReport && !doctorReport.requiredHealthy && (
                <div
                  role="alert"
                  className="rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                  style={{
                    backgroundColor: 'var(--warn-bg)',
                    borderColor: 'var(--warn-border)',
                  }}
                >
                  <p style={{ color: 'var(--warn-text)' }}>
                    يتطلب التصدير النهائي اكتمال: <bdi dir="ltr">{doctorReport.missingRequiredIds.join(', ')}</bdi>
                  </p>
                  {onOpenDoctorSettings && (
                    <button
                      type="button"
                      onClick={onOpenDoctorSettings}
                      className="px-3 py-1.5 rounded-lg font-semibold"
                      style={{
                        backgroundColor: 'var(--accent-primary)',
                        color: 'var(--accent-contrast)',
                      }}
                    >
                      فتح الأدوات (Doctor)
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </section>

        {/* 16:9 Preview Panel */}
        <aside
          className="lg:col-span-5 rounded-2xl border p-5 space-y-3"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold">
              <MonitorPlay className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
              <span>معاينة الإطار 16:9</span>
            </div>
            <span className="font-mono-code text-xs" style={{ color: 'var(--text-muted)' }}>
              1920×1080 · 30fps
            </span>
          </div>

          <div
            className="aspect-video w-full rounded-xl border overflow-hidden relative flex items-center justify-center"
            style={{
              backgroundColor: '#070a10',
              borderColor: 'var(--border-strong)',
            }}
          >
            {project.thumbnailSvg && (
              <img
                src={project.thumbnailSvg}
                alt={`معاينة ${project.name}`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            )}
          </div>

          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            الخطوة الحالية: <strong style={{ color: 'var(--text-primary)' }}>{activeStepMeta.label}</strong>. عند تعديل أي خطوة معتمدة مسبقاً، تُعلَّم الخطوات اللاحقة تلقائياً كـ «بحاجة لمراجعة» دون حذف أي بيانات.
          </p>
        </aside>
      </div>
    </main>
  );
};
