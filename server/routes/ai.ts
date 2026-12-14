import { Router } from 'express';
import { z } from 'zod';
import {
  clearAiResponseCache,
  diagnoseToolOrPipelineError,
  fetchOpenAiCompatibleModels,
  generateIdeaSuggestions,
  generateScriptWithAi,
  inferProviderFromConfig,
  rewriteParagraphWithAi,
  testAiConnection,
} from '../services/aiBrain.js';
import { cleanScriptForTts } from '../services/scriptCleaner.js';
import { saveSettings } from '../services/settingsStorage.js';
import { appendLog } from '../services/logs.js';

export const aiRouter = Router();

aiRouter.post('/test', async (req, res) => {
  const bodySchema = z.object({
    provider: z.enum(['gemini', 'claude', 'openai-compatible']).optional(),
    apiKey: z.string().optional(),
    baseUrl: z.string().optional(),
    textModel: z.string().optional(),
  });
  const parsed = bodySchema.safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({
      error: 'بيانات اختبار الاتصال غير صالحة',
      reason: parsed.error.issues[0]?.message || 'بيانات ناقصة',
      fix: 'تحقق من مفتاح الـ API ورابط OpenAI Base URL ثم أعد المحاولة.',
    });
    return;
  }

  try {
    const result = await testAiConnection(parsed.data);
    res.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    appendLog({
      level: 'error',
      module: 'aiBrain',
      message: `فشل اختبار اتصال الـ API: ${msg}`,
    });
    res.status(400).json({
      error: 'فشل الاتصال بمزود الذكاء الاصطناعي',
      reason: msg,
      fix: 'تأكد من صحة مفتاح الـ API ورابط OpenAI Base URL (وتوفر مفتاح مزوّد نشط في لوحة البروكسي)، ثم أعد المحاولة.',
    });
  }
});

aiRouter.put('/config', async (req, res) => {
  const bodySchema = z.object({
    provider: z.enum(['gemini', 'claude', 'openai-compatible']).optional(),
    apiKey: z.string().optional(),
    clearApiKey: z.boolean().optional(),
    baseUrl: z.string().default(''),
    textModel: z.string().optional(),
    visionModel: z.string().optional(),
    imageModel: z.string().optional(),
  });
  const parsed = bodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'بيانات ربط API غير صالحة',
      reason: parsed.error.issues[0]?.message || 'تحقق من الحقول',
      fix: 'أدخل مفتاح الـ API أو رابط OpenAI Base URL بشكل صحيح.',
    });
    return;
  }

  try {
    const currentSettings = saveSettings({});
    const nextKey = parsed.data.clearApiKey
      ? ''
      : parsed.data.apiKey && parsed.data.apiKey.trim().length > 0
        ? parsed.data.apiKey.trim()
        : currentSettings.ai.apiKey;

    let cleanBaseUrl = parsed.data.baseUrl.trim();
    const inferred = inferProviderFromConfig(nextKey, cleanBaseUrl);
    const provider = parsed.data.provider ?? inferred.provider;
    let textModel = parsed.data.textModel?.trim() || inferred.textModel;

    if (provider === 'openai-compatible' && (cleanBaseUrl || nextKey)) {
      try {
        const discovered = await fetchOpenAiCompatibleModels(
          cleanBaseUrl || inferred.baseUrl,
          nextKey
        );
        if (discovered.resolvedBaseUrl && cleanBaseUrl) {
          cleanBaseUrl = discovered.resolvedBaseUrl;
        }
        if (!parsed.data.textModel && discovered.models.length > 0) {
          textModel = discovered.models[0];
        }
      } catch {
        // Keep inferred defaults if /models probe is unavailable
      }
    }

    const visionModel = parsed.data.visionModel?.trim() || textModel;
    const imageModel =
      parsed.data.imageModel?.trim() ||
      (provider === 'gemini' ? 'gemini-3.1-flash-lite-image' : 'gpt-image-1');

    const updated = saveSettings({
      ai: {
        provider,
        baseUrl: cleanBaseUrl,
        textModel,
        visionModel,
        imageModel,
        apiKey: nextKey,
        hasApiKey: nextKey.length > 0,
      },
    });
    clearAiResponseCache();
    appendLog({
      level: 'info',
      module: 'aiBrain',
      message: `تم حفظ إعدادات ربط API (${updated.ai.provider} / ${updated.ai.textModel})`,
    });
    res.json({
      ok: true,
      hasApiKey: updated.ai.hasApiKey,
      provider: updated.ai.provider,
      baseUrl: updated.ai.baseUrl,
      textModel: updated.ai.textModel,
      visionModel: updated.ai.visionModel,
      imageModel: updated.ai.imageModel,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    res.status(500).json({
      error: 'تعذّر حفظ إعدادات API',
      reason: msg,
      fix: 'تحقق من صلاحيات الكتابة في مجلد data/.',
    });
  }
});

aiRouter.post('/ideas', async (req, res) => {
  const schema = z.object({
    niche: z.string().trim().min(2, 'أدخل المجال أو الفكرة أولاً'),
    language: z.string().default('ar-SA'),
    tone: z.string().default('سرد قصصي مشوق'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'تعذّر اقتراح الأفكار',
      reason: parsed.error.issues[0]?.message || 'حقل المجال مطلوب',
      fix: 'اكتب مجال الفيديو ثم اضغط اقتراح الأفكار.',
    });
    return;
  }

  try {
    const result = await generateIdeaSuggestions(parsed.data);
    res.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    res.status(500).json({
      error: 'فشل توليد اقتراحات الأفكار عبر AI',
      reason: msg,
      fix: 'تحقق من ربط مفتاح API في الإعدادات ← ربط الذكاء الاصطناعي واختبر الاتصال.',
    });
  }
});

aiRouter.post('/script', async (req, res) => {
  const schema = z.object({
    title: z.string().trim().min(2, 'عنوان الفيديو مطلوب لتوليد السكربت'),
    language: z.string().default('ar-SA'),
    targetDurationSec: z.number().int().min(15).max(3600).default(180),
    tone: z.string().default('سرد قصصي مشوق'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'تعذّر توليد السكربت',
      reason: parsed.error.issues[0]?.message || 'بيانات ناقصة',
      fix: 'أدخل عنواناً صالحاً للفيديو ثم أعد المحاولة.',
    });
    return;
  }

  try {
    const result = await generateScriptWithAi(parsed.data);
    res.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    res.status(500).json({
      error: 'فشل توليد السكربت بالذكاء الاصطناعي',
      reason: msg,
      fix: 'تأكد من إعداد مفتاح API صالح أو OpenAI Base URL في الإعدادات.',
    });
  }
});

aiRouter.post('/rewrite-paragraph', async (req, res) => {
  const schema = z.object({
    paragraph: z.string().trim().min(5, 'حدّد أو اكتب فقرة لإعادة صياغتها'),
    tone: z.string().default('سرد قصصي مشوق'),
    language: z.string().default('ar-SA'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'تعذّر إعادة صياغة الفقرة',
      reason: parsed.error.issues[0]?.message || 'النص قصير جداً',
      fix: 'حدّد فقرة واضحة من السكربت ثم أعد المحاولة.',
    });
    return;
  }

  try {
    const result = await rewriteParagraphWithAi(parsed.data);
    res.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    res.status(500).json({
      error: 'فشل إعادة صياغة الفقرة',
      reason: msg,
      fix: 'تحقق من إعدادات اتصال الذكاء الاصطناعي.',
    });
  }
});

aiRouter.post('/clean-script', (req, res) => {
  const schema = z.object({
    rawScript: z.string(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'تعذّر تنظيف السكربت',
      reason: 'لم يتم تمرير نص السكربت',
      fix: 'أدخل نص السكربت أولاً.',
    });
    return;
  }

  const report = cleanScriptForTts(parsed.data.rawScript);
  res.json({ report });
});

aiRouter.post('/diagnose', async (req, res) => {
  const schema = z.object({
    context: z.string().default('تشغيل أداة أو خطوة في خط الإنتاج'),
    rawError: z.string().min(1),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'تعذّر تشخيص الخطأ',
      reason: 'تفاصيل الخطأ غير مرفقة',
      fix: 'أرسل نص الخطأ ليتم تحليله.',
    });
    return;
  }

  const diagnosis = await diagnoseToolOrPipelineError({
    context: parsed.data.context,
    rawError: parsed.data.rawError,
    fallbackTitle: 'حدث خطأ في إحدى الأدوات أو المراحل',
    fallbackReason: parsed.data.rawError,
    fallbackFix: 'راجع قسم الأدوات في الإعدادات وتأكد من توفر الأداة المطلوبة.',
  });
  res.json({ diagnosis });
});
