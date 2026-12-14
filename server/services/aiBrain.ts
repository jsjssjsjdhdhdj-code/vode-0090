import crypto from 'crypto';
import { GoogleGenAI } from '@google/genai';
import { z, ZodType } from 'zod';
import { loadSettings } from './settingsStorage.js';
import { appendLog } from './logs.js';

export type AiProviderKind = 'gemini' | 'claude' | 'openai-compatible';

export interface AiGenerateOptions {
  model: string;
  systemInstruction: string;
  prompt: string;
  jsonMode?: boolean;
  timeoutMs?: number;
}

export interface AiProviderConfig {
  provider: AiProviderKind;
  apiKey: string;
  baseUrl?: string;
}

export interface AiProvider {
  readonly kind: AiProviderKind;
  generateText(opts: AiGenerateOptions): Promise<string>;
}

const responseCache = new Map<string, string>();

function makeCacheKey(provider: string, opts: AiGenerateOptions): string {
  const hash = crypto
    .createHash('sha256')
    .update(JSON.stringify({ provider, model: opts.model, sys: opts.systemInstruction, p: opts.prompt }))
    .digest('hex');
  return hash;
}

function stripMarkdownJsonFence(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1].trim() : trimmed;
}

class GeminiProvider implements AiProvider {
  public readonly kind: AiProviderKind = 'gemini';
  private readonly client: GoogleGenAI;

  constructor(apiKey: string) {
    this.client = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }

  async generateText(opts: AiGenerateOptions): Promise<string> {
    const timeoutMs = opts.timeoutMs ?? 30000;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const callPromise = this.client.models.generateContent({
        model: opts.model || 'gemini-4-hydrogen',
        contents: opts.prompt,
        config: {
          systemInstruction: opts.systemInstruction,
          ...(opts.jsonMode ? { responseMimeType: 'application/json' } : {}),
          abortSignal: controller.signal,
        },
      });
      const timeoutPromise = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new Error(`انتهت مهلة الاتصال بمزود Gemini (${Math.round(timeoutMs / 1000)} ثوانٍ)`));
        }, timeoutMs);
      });
      const response = await Promise.race([callPromise, timeoutPromise]);
      return response.text ?? '';
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
}

class OpenAiCompatibleProvider implements AiProvider {
  public readonly kind: AiProviderKind = 'openai-compatible';
  private readonly apiKey: string;
  private readonly baseUrl: string;

  constructor(apiKey: string, baseUrl: string) {
    this.apiKey = apiKey;
    const clean = (baseUrl || 'https://api.openai.com/v1').trim().replace(/\/+$/, '');
    this.baseUrl = clean;
  }

  async generateText(opts: AiGenerateOptions): Promise<string> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 30000);
    try {
      const res = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          ...(this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : {}),
        },
        body: JSON.stringify({
          model: opts.model || 'gpt-4o-mini',
          messages: [
            { role: 'system', content: opts.systemInstruction },
            { role: 'user', content: opts.prompt },
          ],
          ...(opts.jsonMode ? { response_format: { type: 'json_object' } } : {}),
        }),
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`OpenAI-Compatible HTTP ${res.status}: ${errText.slice(0, 300)}`);
      }

      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      return data.choices?.[0]?.message?.content ?? '';
    } finally {
      clearTimeout(timer);
    }
  }
}

class ClaudeProvider implements AiProvider {
  public readonly kind: AiProviderKind = 'claude';
  private readonly apiKey: string;
  private readonly baseUrl: string;

  constructor(apiKey: string, baseUrl?: string) {
    this.apiKey = apiKey;
    this.baseUrl = (baseUrl || 'https://api.anthropic.com').trim().replace(/\/+$/, '');
  }

  async generateText(opts: AiGenerateOptions): Promise<string> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 30000);
    try {
      const res = await fetch(`${this.baseUrl}/v1/messages`, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': this.apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: opts.model || 'claude-sonnet-4-20250514',
          max_tokens: 4096,
          system: opts.systemInstruction,
          messages: [{ role: 'user', content: opts.prompt }],
        }),
      });

      if (!res.ok) {
        const errText = await res.text();
        throw new Error(`Claude HTTP ${res.status}: ${errText.slice(0, 300)}`);
      }

      const data = (await res.json()) as {
        content?: Array<{ type?: string; text?: string }>;
      };
      return data.content?.find((c) => c.type === 'text')?.text ?? '';
    } finally {
      clearTimeout(timer);
    }
  }
}

export function createAiProvider(config: AiProviderConfig): AiProvider {
  if (config.provider === 'openai-compatible') {
    return new OpenAiCompatibleProvider(config.apiKey, config.baseUrl || 'https://api.openai.com/v1');
  }
  if (config.provider === 'claude') {
    return new ClaudeProvider(config.apiKey, config.baseUrl);
  }
  return new GeminiProvider(config.apiKey);
}

export function inferProviderFromConfig(
  apiKey: string,
  baseUrl: string
): { provider: AiProviderKind; baseUrl: string; textModel: string } {
  const cleanUrl = (baseUrl || '').trim();
  const cleanKey = (apiKey || '').trim();

  if (cleanUrl) {
    if (cleanUrl.includes('anthropic.com')) {
      return { provider: 'claude', baseUrl: cleanUrl, textModel: 'claude-sonnet-4-20250514' };
    }
    if (cleanUrl.includes('generativelanguage.googleapis.com')) {
      return {
        provider: 'openai-compatible',
        baseUrl: cleanUrl,
        textModel: 'gemini-4-hydrogen',
      };
    }
    return { provider: 'openai-compatible', baseUrl: cleanUrl, textModel: 'gpt-4o-mini' };
  }

  if (cleanKey.startsWith('sk-ant-')) {
    return { provider: 'claude', baseUrl: '', textModel: 'claude-sonnet-4-20250514' };
  }
  if (cleanKey.startsWith('sk-')) {
    return {
      provider: 'openai-compatible',
      baseUrl: 'https://api.openai.com/v1',
      textModel: 'gpt-4o-mini',
    };
  }
  return { provider: 'gemini', baseUrl: '', textModel: 'gemini-4-hydrogen' };
}

export function resolveActiveAiConfig(override?: Partial<AiProviderConfig> & { textModel?: string }): {
  provider: AiProviderKind;
  apiKey: string;
  baseUrl: string;
  textModel: string;
  userConfigured: boolean;
} {
  const settings = loadSettings();
  const savedKey = settings.ai.apiKey?.trim() || '';
  const baseUrlInput = override?.baseUrl !== undefined ? override.baseUrl : settings.ai.baseUrl;
  const effectiveKeyCandidate = override?.apiKey?.trim() || savedKey;
  const inferred = inferProviderFromConfig(effectiveKeyCandidate, baseUrlInput);

  const provider = override?.provider ?? inferred.provider;
  const rawEnvKey = provider === 'gemini' ? process.env.GEMINI_API_KEY?.trim() || '' : '';
  const envKey = rawEnvKey && rawEnvKey !== 'MY_GEMINI_API_KEY' ? rawEnvKey : '';
  const apiKey = effectiveKeyCandidate || envKey;
  const baseUrl = inferred.baseUrl;
  const textModel = override?.textModel || inferred.textModel;
  const userConfigured = Boolean(savedKey || (baseUrl && baseUrl.trim().length > 0));

  return { provider, apiKey, baseUrl, textModel, userConfigured };
}

export async function generateValidatedJson<T>(params: {
  providerOverride?: AiProvider;
  model?: string;
  systemInstruction: string;
  prompt: string;
  schema: ZodType<T>;
  useCache?: boolean;
  maxAttempts?: number;
  timeoutMs?: number;
}): Promise<T> {
  const cfg = resolveActiveAiConfig();
  if (!params.providerOverride && !cfg.apiKey && cfg.provider !== 'openai-compatible') {
    throw new Error(
      'لم يتم ضبط مفتاح API للذكاء الاصطناعي. افتح الإعدادات ← ربط الذكاء الاصطناعي وأدخل المفتاح أو استخدم OpenAI Base URL.'
    );
  }

  const provider = params.providerOverride ?? createAiProvider(cfg);
  const model = params.model || cfg.textModel;
  const cacheKey = makeCacheKey(provider.kind, {
    model,
    systemInstruction: params.systemInstruction,
    prompt: params.prompt,
  });

  if (params.useCache !== false && responseCache.has(cacheKey)) {
    const cached = responseCache.get(cacheKey)!;
    return params.schema.parse(JSON.parse(cached));
  }

  let lastError = 'استجابة غير صالحة';
  let currentPrompt = params.prompt;
  const attempts = Math.max(1, params.maxAttempts ?? 3);
  const timeoutMs = params.timeoutMs ?? 35000;

  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const raw = await provider.generateText({
        model,
        systemInstruction: `${params.systemInstruction}\nأرجع JSON صالحاً فقط دون أي شرح إضافي أو علامات Markdown.`,
        prompt: currentPrompt,
        jsonMode: true,
        timeoutMs,
      });

      const cleaned = stripMarkdownJsonFence(raw);
      const parsedJson = JSON.parse(cleaned);
      const validated = params.schema.parse(parsedJson);

      if (params.useCache !== false) {
        responseCache.set(cacheKey, JSON.stringify(validated));
      }
      return validated;
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      currentPrompt = `${params.prompt}\n\nتنبيه: فشلت المحاولة السابقة بسبب خطأ التحقق التالي، أصلحه وأرجع JSON مطابقاً للمخطط فقط:\n${lastError}`;
      if (attempt < attempts) {
        await new Promise((r) => setTimeout(r, 400 * Math.pow(2, attempt - 1)));
      }
    }
  }

  throw new Error(`فشل الذكاء الاصطناعي في إخراج JSON مطابق بعد ${attempts} محاولات: ${lastError}`);
}

export async function testAiConnection(override?: {
  provider?: AiProviderKind;
  apiKey?: string;
  baseUrl?: string;
  textModel?: string;
}): Promise<{ ok: boolean; provider: AiProviderKind; model: string; reply: string; latencyMs: number }> {
  const cfg = resolveActiveAiConfig(override);
  if (!cfg.apiKey && cfg.provider !== 'openai-compatible') {
    throw new Error('مفتاح API غير موجود. أدخل المفتاح أولاً ثم اختبر الاتصال.');
  }

  const started = Date.now();
  const provider = createAiProvider(cfg);
  const PingSchema = z.object({
    status: z.string(),
    message: z.string(),
  });

  const result = await generateValidatedJson({
    providerOverride: provider,
    model: cfg.textModel,
    systemInstruction: 'أجب بكائن JSON يحتوي على status="ok" و message="تم الاتصال بنجاح".',
    prompt: 'اختبار اتصال سريع من VideoShow Studio. أعد JSON فقط.',
    schema: PingSchema,
    useCache: false,
    maxAttempts: 1,
    timeoutMs: 9000,
  });

  const latencyMs = Date.now() - started;
  appendLog({
    level: 'info',
    module: 'aiBrain',
    message: `نجح اختبار الاتصال بمزود ${cfg.provider} (${cfg.textModel}) خلال ${latencyMs}ms`,
  });

  return {
    ok: true,
    provider: cfg.provider,
    model: cfg.textModel,
    reply: result.message || 'تم الاتصال بنجاح',
    latencyMs,
  };
}

export const DiagnosisSchema = z.object({
  title: z.string(),
  reason: z.string(),
  fix: z.string(),
});

export async function diagnoseToolOrPipelineError(params: {
  context: string;
  rawError: string;
  fallbackTitle: string;
  fallbackReason: string;
  fallbackFix: string;
}): Promise<{ title: string; reason: string; fix: string; diagnosedByAi: boolean }> {
  const cfg = resolveActiveAiConfig();
  if (!cfg.userConfigured || (!cfg.apiKey && !cfg.baseUrl)) {
    return {
      title: params.fallbackTitle,
      reason: params.fallbackReason,
      fix: params.fallbackFix,
      diagnosedByAi: false,
    };
  }

  try {
    const aiDiagnosis = await generateValidatedJson({
      systemInstruction:
        'أنت خبير تشخيص أخطاء تطبيق إنتاج الفيديو VideoShow Studio. اشرح المشكلة للمستخدم بالعربية البسيطة في JSON من ثلاثة حقول: title (ماذا حدث)، reason (لماذا حدث)، fix (الخطوة الدقيقة للحل).',
      prompt: `السياق: ${params.context}\nالخطأ التقني: ${params.rawError}\nأرجع JSON فقط.`,
      schema: DiagnosisSchema,
      maxAttempts: 1,
      timeoutMs: 3500,
    });
    return { ...aiDiagnosis, diagnosedByAi: true };
  } catch {
    return {
      title: params.fallbackTitle,
      reason: params.fallbackReason,
      fix: params.fallbackFix,
      diagnosedByAi: false,
    };
  }
}

export const IdeaSuggestionsSchema = z.object({
  candidates: z
    .array(
      z.object({
        title: z.string(),
        angle: z.string(),
        rationale: z.string(),
      })
    )
    .min(1),
});

export async function generateIdeaSuggestions(params: {
  niche: string;
  language: string;
  tone: string;
}) {
  return generateValidatedJson({
    systemInstruction:
      'أنت كاتب محتوى فيديو محترف. اقترح 10 عناوين جذابة ومناسبة لفيديوهات 16:9 القصصية/التوضيحية مع الزاوية والمبرر في JSON.',
    prompt: `المجال: ${params.niche}\nاللغة/اللهجة: ${params.language}\nالنبرة: ${params.tone}\nأرجع JSON يحتوي على مصفوفة candidates (كل عنصر فيه title و angle و rationale).`,
    schema: IdeaSuggestionsSchema,
  });
}

export const ScriptGenerationSchema = z.object({
  title: z.string(),
  script: z.string(),
  estimatedWordCount: z.number().int().optional(),
});

export async function generateScriptWithAi(params: {
  title: string;
  language: string;
  targetDurationSec: number;
  tone: string;
}) {
  const targetWords = Math.max(40, Math.round((params.targetDurationSec / 60) * 135));
  return generateValidatedJson({
    systemInstruction:
      'أنت كاتب سكربتات صوتية عربية محترف. اكتب نصاً متصلاً سلساً مناسباً للإلقاء الصوتي الخارجي (بدون عناوين فرعية أو أرقام مشاهد أو إشارات إخراجية أو أقواس). أرجع JSON بالحقول title و script و estimatedWordCount.',
    prompt: `العنوان: ${params.title}\nاللغة/اللهجة: ${params.language}\nالنبرة: ${params.tone}\nالمدة المستهدفة: ${params.targetDurationSec} ثانية (تقريباً ${targetWords} كلمة).\nاكتب السكربت الآن في JSON فقط.`,
    schema: ScriptGenerationSchema,
  });
}

export const RewriteParagraphSchema = z.object({
  rewrittenParagraph: z.string(),
});

export async function rewriteParagraphWithAi(params: {
  paragraph: string;
  tone: string;
  language: string;
}) {
  return generateValidatedJson({
    systemInstruction:
      'أعد صياغة الفقرة التالية لتكون أكثر تشويقاً وسلاسة في الإلقاء الصوتي دون تغيير المعنى الأساسي. أرجع JSON بالحقل rewrittenParagraph فقط.',
    prompt: `النبرة: ${params.tone}\nاللغة: ${params.language}\nالفقرة:\n${params.paragraph}`,
    schema: RewriteParagraphSchema,
  });
}
