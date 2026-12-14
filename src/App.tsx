import { useCallback, useEffect, useState } from 'react';
import {
  AppInfo,
  AppSettings,
  BottomNotification,
  DoctorReport,
  Project,
  StepId,
  StructuredAppError,
  ThemeId,
} from './types/studio';
import { StudioApiError, studioApi } from './utils/api';
import { TopBar } from './components/TopBar';
import { HomeView } from './components/HomeView';
import { ProjectWorkspace } from './components/ProjectWorkspace';
import { NewProjectModal } from './components/NewProjectModal';
import { SettingsModal } from './components/SettingsModal';
import { LogsModal } from './components/LogsModal';
import { IssueReportModal } from './components/IssueReportModal';
import { UpdatesModal } from './components/UpdatesModal';
import { ErrorAlert } from './components/ErrorAlert';
import { BottomNotifications } from './components/BottomNotifications';

export default function App() {
  const [appInfo, setAppInfo] = useState<AppInfo>({
    name: 'VideoShow Studio',
    version: '1.0.0',
    platform: 'linux',
    osLabel: '',
    nodeVersion: '',
  });
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [theme, setTheme] = useState<ThemeId>(() => {
    const saved = (localStorage.getItem('videoshow_theme') ||
      localStorage.getItem('autocut_theme')) as ThemeId | null;
    return saved || 'blue-night';
  });

  const [doctorReport, setDoctorReport] = useState<DoctorReport | null>(null);
  const [doctorLoading, setDoctorLoading] = useState(false);

  const [projects, setProjects] = useState<Project[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(true);
  const [activeProject, setActiveProject] = useState<Project | null>(null);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [errorBanner, setErrorBanner] = useState<StructuredAppError | null>(null);
  const [bottomNotifications, setBottomNotifications] = useState<BottomNotification[]>([]);

  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [creatingProject, setCreatingProject] = useState(false);
  const [settingsModal, setSettingsModal] = useState<{
    open: boolean;
    tab: 'general' | 'tools' | 'ai';
  }>({ open: false, tab: 'ai' });
  const [logsOpen, setLogsOpen] = useState(false);
  const [issueReportOpen, setIssueReportOpen] = useState(false);
  const [updatesOpen, setUpdatesOpen] = useState(false);

  const pushBottomNotification = useCallback(
    (item: Omit<BottomNotification, 'id' | 'timestamp'>) => {
      const next: BottomNotification = {
        ...item,
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: new Date().toISOString(),
      };
      setBottomNotifications((prev) => {
        const deduped = prev.filter((p) => p.title !== item.title);
        return [next, ...deduped].slice(0, 6);
      });
    },
    []
  );

  const applyDoctorReport = useCallback(
    (report: DoctorReport, announceSuccess = false) => {
      setDoctorReport(report);
      if (report.notifications && report.notifications.length > 0) {
        for (const n of report.notifications) {
          pushBottomNotification({
            severity: n.severity,
            title: n.title,
            reason: n.reason,
            fix: n.fix,
            diagnosedByAi: n.diagnosedByAi,
          });
        }
      } else if (announceSuccess) {
        pushBottomNotification({
          severity: 'success',
          title: 'تم فحص وربط جميع الأدوات المطلوبة بأحدث الإصدارات المتوفرة بنجاح',
        });
      }
    },
    [pushBottomNotification]
  );

  const applyTheme = useCallback((nextTheme: ThemeId) => {
    setTheme(nextTheme);
    localStorage.setItem('videoshow_theme', nextTheme);
    document.documentElement.setAttribute('data-theme', nextTheme);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const toStructuredError = (err: unknown): StructuredAppError => {
    if (err instanceof StudioApiError) {
      return err.details;
    }
    return {
      error: 'حدث خطأ غير متوقع',
      reason: err instanceof Error ? err.message : String(err),
      fix: 'أعد المحاولة، وإذا استمرت المشكلة انسخ تقرير المشكلة من الشريط العلوي.',
    };
  };

  const reportError = useCallback(
    (err: unknown) => {
      const details = toStructuredError(err);
      setErrorBanner(details);
      pushBottomNotification({
        severity: 'error',
        title: details.error,
        reason: details.reason,
        fix: details.fix,
      });
    },
    [pushBottomNotification]
  );

  const reloadSettings = useCallback(async () => {
    const settingsRes = await studioApi.getSettings();
    setSettings(settingsRes.settings);
    applyTheme(settingsRes.settings.theme);
  }, [applyTheme]);

  const refreshDoctor = useCallback(async () => {
    setDoctorLoading(true);
    try {
      const report = await studioApi.runDoctor(false);
      applyDoctorReport(report, false);
    } catch (err) {
      reportError(err);
    } finally {
      setDoctorLoading(false);
    }
  }, [applyDoctorReport, reportError]);

  const scanAndBindTools = useCallback(async () => {
    setDoctorLoading(true);
    try {
      const report = await studioApi.scanAndBindTools();
      applyDoctorReport(report, true);
    } catch (err) {
      reportError(err);
    } finally {
      setDoctorLoading(false);
    }
  }, [applyDoctorReport, reportError]);

  const refreshProjects = useCallback(async () => {
    setProjectsLoading(true);
    try {
      const res = await studioApi.listProjects();
      setProjects(res.projects);
    } catch (err) {
      reportError(err);
    } finally {
      setProjectsLoading(false);
    }
  }, [reportError]);

  useEffect(() => {
    (async () => {
      try {
        const [infoRes, settingsRes] = await Promise.all([
          studioApi.getAppInfo(),
          studioApi.getSettings(),
        ]);
        setAppInfo(infoRes);
        setSettings(settingsRes.settings);
        applyTheme(settingsRes.settings.theme);
      } catch (err) {
        reportError(err);
      }
      refreshDoctor();
      refreshProjects();
    })();
  }, [applyTheme, refreshDoctor, refreshProjects, reportError]);

  const handleChangeTheme = async (nextTheme: ThemeId) => {
    applyTheme(nextTheme);
    try {
      const res = await studioApi.updateSettings({ theme: nextTheme });
      setSettings(res.settings);
    } catch (err) {
      reportError(err);
    }
  };

  const handleSaveSettings = async (partial: Record<string, unknown>) => {
    try {
      const res = await studioApi.updateSettings(partial);
      setSettings(res.settings);
      if (res.settings.theme) {
        applyTheme(res.settings.theme);
      }
    } catch (err) {
      reportError(err);
      throw err;
    }
  };

  const ensureToolsHealthyOrWarn = (): boolean => {
    if (doctorReport && !doctorReport.requiredHealthy) {
      const errDetails: StructuredAppError = {
        error: 'تعذّر الدخول إلى خط الإنتاج لأن بعض الأدوات المطلوبة مفقودة أو قديمة',
        reason: `الأدوات غير المكتملة: ${doctorReport.missingRequiredIds.join('، ')}`,
        fix: 'افتح الإعدادات ← الأدوات (Doctor) واضغط «فحص وربط الأدوات تلقائياً» أو ثبّت الأدوات الناقصة.',
      };
      setErrorBanner(errDetails);
      pushBottomNotification({
        severity: 'error',
        title: errDetails.error,
        reason: errDetails.reason,
        fix: errDetails.fix,
      });
      setSettingsModal({ open: true, tab: 'tools' });
      return false;
    }
    return true;
  };

  const handleOpenProject = (project: Project) => {
    if (!ensureToolsHealthyOrWarn()) return;
    setErrorBanner(null);
    setActiveProject(project);
    setSaveState('saved');
  };

  const handleCreateProject = async (name: string) => {
    setCreatingProject(true);
    try {
      const res = await studioApi.createProject(name);
      setProjects((prev) => [res.project, ...prev]);
      setNewProjectOpen(false);
      if (!doctorReport || doctorReport.requiredHealthy) {
        setActiveProject(res.project);
        setSaveState('saved');
      } else {
        ensureToolsHealthyOrWarn();
      }
    } catch (err) {
      reportError(err);
    } finally {
      setCreatingProject(false);
    }
  };

  const handleCreateDemo = async () => {
    try {
      const res = await studioApi.createDemoProject();
      setProjects((prev) => {
        const filtered = prev.filter((p) => p.id !== res.project.id);
        return [res.project, ...filtered];
      });
      if (!doctorReport || doctorReport.requiredHealthy) {
        setActiveProject(res.project);
        setSaveState('saved');
      } else {
        ensureToolsHealthyOrWarn();
      }
    } catch (err) {
      reportError(err);
    }
  };

  const handleDeleteProject = async (projectId: string) => {
    try {
      await studioApi.deleteProject(projectId);
      setProjects((prev) => prev.filter((p) => p.id !== projectId));
      if (activeProject?.id === projectId) {
        setActiveProject(null);
      }
    } catch (err) {
      reportError(err);
    }
  };

  const handleUpdateActiveProject = async (payload: {
    name?: string;
    currentStep?: StepId;
    inputs?: Partial<Project['inputs']>;
    editedApprovedStep?: StepId;
  }) => {
    if (!activeProject) return;
    setSaveState('saving');
    try {
      const res = await studioApi.updateProject(activeProject.id, payload);
      setActiveProject(res.project);
      setProjects((prev) =>
        prev.map((p) => (p.id === res.project.id ? res.project : p))
      );
      setSaveState('saved');
    } catch (err) {
      setSaveState('error');
      reportError(err);
    }
  };

  const handleApproveStep = async (stepId: StepId) => {
    if (!activeProject) return;
    setSaveState('saving');
    try {
      const res = await studioApi.approveStep(activeProject.id, stepId);
      setActiveProject(res.project);
      setProjects((prev) =>
        prev.map((p) => (p.id === res.project.id ? res.project : p))
      );
      setSaveState('saved');
    } catch (err) {
      setSaveState('error');
      reportError(err);
    }
  };

  const handleRegenerateAffected = async () => {
    if (!activeProject) return;
    setSaveState('saving');
    try {
      const res = await studioApi.regenerateAffected(activeProject.id);
      setActiveProject(res.project);
      setProjects((prev) =>
        prev.map((p) => (p.id === res.project.id ? res.project : p))
      );
      setSaveState('saved');
    } catch (err) {
      setSaveState('error');
      reportError(err);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <TopBar
        version={appInfo.version}
        currentProjectName={activeProject?.name}
        saveState={saveState}
        theme={theme}
        missingRequiredToolsCount={doctorReport?.missingRequiredIds.length ?? 0}
        onChangeTheme={handleChangeTheme}
        onGoHome={() => {
          setActiveProject(null);
          refreshProjects();
        }}
        onOpenUpdates={() => setUpdatesOpen(true)}
        onOpenIssueReport={() => setIssueReportOpen(true)}
        onOpenLogs={() => setLogsOpen(true)}
        onOpenSettings={(tab = 'general') =>
          setSettingsModal({ open: true, tab: tab === 'tools' ? 'tools' : 'ai' })
        }
      />

      {errorBanner && (
        <div className="max-w-[1400px] w-full mx-auto px-4 lg:px-8 pt-4">
          <ErrorAlert error={errorBanner} onDismiss={() => setErrorBanner(null)} />
        </div>
      )}

      {activeProject ? (
        <ProjectWorkspace
          project={activeProject}
          onUpdateProject={handleUpdateActiveProject}
          onApproveStep={handleApproveStep}
          onRegenerateAffected={handleRegenerateAffected}
          onBackHome={() => {
            setActiveProject(null);
            refreshProjects();
          }}
          onNotify={pushBottomNotification}
          onOpenAiSettings={() => setSettingsModal({ open: true, tab: 'ai' })}
        />
      ) : (
        <HomeView
          projects={projects}
          loading={projectsLoading}
          doctorReport={doctorReport}
          onOpenNewProject={() => setNewProjectOpen(true)}
          onCreateDemoProject={handleCreateDemo}
          onOpenProject={handleOpenProject}
          onDeleteProject={handleDeleteProject}
          onOpenDoctorSettings={() => setSettingsModal({ open: true, tab: 'tools' })}
        />
      )}

      <BottomNotifications
        notifications={bottomNotifications}
        onDismiss={(id) =>
          setBottomNotifications((prev) => prev.filter((item) => item.id !== id))
        }
        onDismissAll={() => setBottomNotifications([])}
      />

      <NewProjectModal
        open={newProjectOpen}
        busy={creatingProject}
        onClose={() => setNewProjectOpen(false)}
        onCreate={handleCreateProject}
      />

      <SettingsModal
        open={settingsModal.open}
        initialTab={settingsModal.tab}
        settings={settings}
        doctorReport={doctorReport}
        doctorLoading={doctorLoading}
        onClose={() => setSettingsModal((s) => ({ ...s, open: false }))}
        onSaveSettings={handleSaveSettings}
        onSettingsReload={reloadSettings}
        onRefreshDoctor={refreshDoctor}
        onScanAndBindTools={scanAndBindTools}
        onDoctorReportUpdated={(report) => applyDoctorReport(report, false)}
      />

      <LogsModal
        open={logsOpen}
        projectId={activeProject?.id}
        onClose={() => setLogsOpen(false)}
      />

      <IssueReportModal
        open={issueReportOpen}
        projectId={activeProject?.id}
        onClose={() => setIssueReportOpen(false)}
      />

      <UpdatesModal
        open={updatesOpen}
        version={appInfo.version}
        repoUrl={settings?.githubRepoUrl || 'https://github.com/videoshow-studio/videoshow-studio'}
        onClose={() => setUpdatesOpen(false)}
        onOpenSettings={() => setSettingsModal({ open: true, tab: 'general' })}
      />
    </div>
  );
}
