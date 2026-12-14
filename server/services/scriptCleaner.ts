export interface CleanerWarning {
  type: 'long-sentence' | 'numeral-or-symbol';
  original: string;
  suggestion: string;
  message: string;
}

export interface CleanScriptReport {
  originalText: string;
  cleanText: string;
  wordCount: number;
  changedCount: number;
  warnings: CleanerWarning[];
  diffSummary: string[];
}

const ARABIC_ONES = [
  'صفر',
  'واحد',
  'اثنان',
  'ثلاثة',
  'أربعة',
  'خمسة',
  'ستة',
  'سبعة',
  'ثمانية',
  'تسعة',
];

function spellSimpleNumber(token: string): string {
  const n = Number(token);
  if (!Number.isFinite(n)) return token;
  if (n >= 0 && n <= 9 && Number.isInteger(n)) {
    return ARABIC_ONES[n];
  }
  if (n === 10) return 'عشرة';
  if (n === 100) return 'مئة';
  if (n === 1000) return 'ألف';
  return token;
}

export function cleanScriptForTts(rawText: string): CleanScriptReport {
  const diffSummary: string[] = [];
  const warnings: CleanerWarning[] = [];

  let text = rawText || '';

  // Strip markdown formatting, headings, scene labels, and brackets
  const beforeMd = text;
  text = text
    .replace(/^#{1,6}\s+.*$/gm, '')
    .replace(/^(?:مشهد|المشهد|Scene)\s*\d*[:\-–.]?\s*/gim, '')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[*_`~>]/g, '');
  if (text !== beforeMd) {
    diffSummary.push('إزالة العناوين، أرقام المشاهد، علامات Markdown، والأقواس الإخراجية');
  }

  // Normalize Arabic punctuation
  const beforePunct = text;
  text = text
    .replace(/,/g, '،')
    .replace(/;/g, '؛')
    .replace(/\?/g, '؟')
    .replace(/\.{2,}/g, '.')
    .replace(/[«»"“”]/g, '');
  if (text !== beforePunct) {
    diffSummary.push('توحيد علامات الترقيم العربية (، ؛ ؟)');
  }

  // Remove ALL blank lines and redundant whitespace -> continuous text
  const beforeSpace = text;
  text = text
    .replace(/\r?\n+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  if (text !== beforeSpace) {
    diffSummary.push('إزالة جميع الأسطر الفارغة والمسافات الزائدة وتحويل النص إلى تدفق متصل');
  }

  // Flag numerals / symbols / abbreviations likely to be mis-read by TTS
  const numeralMatches = text.match(/(?:\d+(?:\.\d+)?%?|\$\d+|\b(?:USD|CEO|VIP|AI)\b)/gi) || [];
  for (const m of Array.from(new Set(numeralMatches))) {
    let suggestion = m;
    if (m.endsWith('%')) {
      suggestion = `${spellSimpleNumber(m.slice(0, -1))} بالمئة`;
    } else if (m.startsWith('$')) {
      suggestion = `${spellSimpleNumber(m.slice(1))} دولار`;
    } else if (/^\d+$/.test(m)) {
      suggestion = spellSimpleNumber(m);
    } else if (m.toUpperCase() === 'AI') {
      suggestion = 'الذكاء الاصطناعي';
    } else if (m.toUpperCase() === 'VIP') {
      suggestion = 'شخصية مهمة';
    } else if (m.toUpperCase() === 'USD') {
      suggestion = 'دولار أمريكي';
    }
    warnings.push({
      type: 'numeral-or-symbol',
      original: m,
      suggestion,
      message: `الرمز أو الرقم "${m}" قد يُقرأ بشكل غير طبيعي في التوليد الصوتي؛ يُقترح استبداله بـ "${suggestion}".`,
    });
  }

  // Warn on sentences over 30 words
  const sentences = text
    .split(/(?<=[.؟!])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  for (const s of sentences) {
    const words = s.split(/\s+/).filter(Boolean);
    if (words.length > 30) {
      const mid = Math.floor(words.length / 2);
      const splitSuggestion = `${words.slice(0, mid).join(' ')}. ${words.slice(mid).join(' ')}`;
      warnings.push({
        type: 'long-sentence',
        original: s.slice(0, 60) + (s.length > 60 ? '...' : ''),
        suggestion: splitSuggestion,
        message: `جملة طويلة (${words.length} كلمة — أكثر من 30 كلمة)؛ يُنصح بتقسيمها إلى جملتين لتحسين نفس الراوي.`,
      });
    }
  }

  const wordCount = text ? text.split(/\s+/).filter(Boolean).length : 0;

  return {
    originalText: rawText,
    cleanText: text,
    wordCount,
    changedCount: diffSummary.length,
    warnings,
    diffSummary,
  };
}
