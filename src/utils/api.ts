import {
  AiProviderKind,
  AppInfo,
  AppSettings,
  CleanScriptReport,
  DoctorReport,
  IdeaCandidate,
  LogEntry,
  Project,
  StepId,
  StructuredAppError,
} from '../types/studio';

export class StudioApiError extends Error {
  public readonly details: StructuredAppError;

  constructor(details: StructuredAppError) {
    super(details.error);
    this.details = details;
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers || {}),
      },
      ...init,
    });
  } catch (err) {
    throw new StudioApiError({
      error: 'تعذّر الاتصال بخادم VideoShow Studio المحلي',
      reason: err instanceof Error ? err.message : 'الخادم غير مستجيب حالياً',
      fix: 'تأكد من استمرار تشغيل الخادم عبر Run.bat أو run.sh ثم أعد المحاولة.',
    });
  }

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    const errObj = body as Partial<StructuredAppError> | null;
    throw new StudioApiError({
      error: errObj?.error || `فشل الطلب برمز (${response.status})`,
      reason: errObj?.reason || response.statusText || 'حدث خطأ غير متوقع من الخادم.',
      fix: errObj?.fix || 'راجع السجل أو افتح تقرير المشكلة لمعرفة التفاصيل.',
    });
  }

  return body as T;
}

export const studioApi = {
  getAppInfo(): Promise<AppInfo> {
    return requestJson<AppInfo>('/api/settings/info');
  },

  getSettings(): Promise<{ settings: AppSettings }> {
    return requestJson<{ settings: AppSettings }>('/api/settings');
  },

  updateSettings(partial: Record<string, unknown>): Promise<{ settings: AppSettings }> {
    return requestJson<{ settings: AppSettings }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(partial),
    });
  },

  runDoctor(forceScan = false): Promise<DoctorReport> {
    return requestJson<DoctorReport>(forceScan ? '/api/doctor?scan=1' : '/api/doctor');
  },

  scanAndBindTools(): Promise<DoctorReport> {
    return requestJson<DoctorReport>('/api/doctor/scan', { method: 'POST' });
  },

  unbindTool(toolId: string): Promise<{ removed: boolean; report: DoctorReport }> {
    return requestJson<{ removed: boolean; report: DoctorReport }>(
      `/api/doctor/binding/${encodeURIComponent(toolId)}`,
      { method: 'DELETE' }
    );
  },

  cancelDoctorJob(jobId: string): Promise<{ cancelled: boolean }> {
    return requestJson<{ cancelled: boolean }>(`/api/doctor/cancel/${encodeURIComponent(jobId)}`, {
      method: 'POST',
    });
  },

  testAiConnection(payload: {
    provider?: AiProviderKind;
    apiKey?: string;
    baseUrl?: string;
    textModel?: string;
  }): Promise<{ ok: boolean; provider: AiProviderKind; model: string; reply: string; latencyMs: number }> {
    return requestJson('/api/ai/test', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  saveAiConfig(payload: {
    provider?: AiProviderKind;
    apiKey?: string;
    clearApiKey?: boolean;
    baseUrl: string;
    textModel?: string;
    visionModel?: string;
    imageModel?: string;
  }): Promise<{
    ok: boolean;
    hasApiKey: boolean;
    provider: AiProviderKind;
    baseUrl: string;
    textModel: string;
    visionModel: string;
    imageModel: string;
  }> {
    return requestJson('/api/ai/config', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  generateIdeas(payload: {
    niche: string;
    language: string;
    tone: string;
  }): Promise<{ candidates: IdeaCandidate[] }> {
    return requestJson('/api/ai/ideas', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  generateScript(payload: {
    title: string;
    language: string;
    targetDurationSec: number;
    tone: string;
  }): Promise<{ title: string; script: string; estimatedWordCount?: number }> {
    return requestJson('/api/ai/script', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  rewriteParagraph(payload: {
    paragraph: string;
    tone: string;
    language: string;
  }): Promise<{ rewrittenParagraph: string }> {
    return requestJson('/api/ai/rewrite-paragraph', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  cleanScript(rawScript: string): Promise<{ report: CleanScriptReport }> {
    return requestJson('/api/ai/clean-script', {
      method: 'POST',
      body: JSON.stringify({ rawScript }),
    });
  },

  listProjects(): Promise<{ projects: Project[] }> {
    return requestJson<{ projects: Project[] }>('/api/projects');
  },

  createProject(name: string): Promise<{ project: Project }> {
    return requestJson<{ project: Project }>('/api/projects', {
      method: 'POST',
      body: JSON.stringify({ name }),
    });
  },

  createDemoProject(): Promise<{ project: Project }> {
    return requestJson<{ project: Project }>('/api/projects/demo', {
      method: 'POST',
    });
  },

  getProject(id: string): Promise<{ project: Project }> {
    return requestJson<{ project: Project }>(`/api/projects/${encodeURIComponent(id)}`);
  },

  updateProject(
    id: string,
    payload: {
      name?: string;
      currentStep?: StepId;
      inputs?: Partial<Project['inputs']>;
      editedApprovedStep?: StepId;
    }
  ): Promise<{ project: Project }> {
    return requestJson<{ project: Project }>(`/api/projects/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  approveStep(id: string, stepId: StepId): Promise<{ project: Project }> {
    return requestJson<{ project: Project }>(
      `/api/projects/${encodeURIComponent(id)}/steps/${stepId}/approve`,
      { method: 'POST' }
    );
  },

  regenerateAffected(id: string): Promise<{ project: Project }> {
    return requestJson<{ project: Project }>(
      `/api/projects/${encodeURIComponent(id)}/regenerate-affected`,
      { method: 'POST' }
    );
  },

  deleteProject(id: string): Promise<{ deleted: boolean }> {
    return requestJson<{ deleted: boolean }>(`/api/projects/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  getLogs(params?: { projectId?: string; level?: string; search?: string }): Promise<{ logs: LogEntry[] }> {
    const query = new URLSearchParams();
    if (params?.projectId) query.set('projectId', params.projectId);
    if (params?.level) query.set('level', params.level);
    if (params?.search) query.set('search', params.search);
    return requestJson<{ logs: LogEntry[] }>(`/api/settings/logs?${query.toString()}`);
  },

  generateIssueReport(payload: {
    projectId?: string;
    userDescription: string;
    errorDetails?: string;
  }): Promise<{ reportText: string }> {
    return requestJson<{ reportText: string }>('/api/settings/issue-report', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
