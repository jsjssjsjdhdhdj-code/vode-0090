import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanScriptForTts } from './scriptCleaner';

test('cleanScriptForTts strips markdown, scene numbers, brackets, and blank lines', () => {
  const raw = `# عنوان فرعي
مشهد 1:
[موسيقى حماسية]
دخل فيصل الغرفة (وهو متوتر)...

ثم فتح التطبيق، وسأل: هل تغير الرصيد؟`;

  const report = cleanScriptForTts(raw);
  assert.equal(report.cleanText.includes('\n'), false);
  assert.equal(report.cleanText.includes('#'), false);
  assert.equal(report.cleanText.includes('['), false);
  assert.equal(report.cleanText.includes('('), false);
  assert.ok(report.cleanText.includes('دخل فيصل الغرفة'));
  assert.ok(report.cleanText.includes('؟'));
});

test('cleanScriptForTts flags numerals and sentences longer than 30 words', () => {
  const longWords = Array.from({ length: 34 }, (_, i) => `كلمة${i}`).join(' ');
  const raw = `رصيده 100 دولار. ${longWords}.`;
  const report = cleanScriptForTts(raw);

  assert.ok(report.warnings.some((w) => w.type === 'numeral-or-symbol' && w.original === '100'));
  assert.ok(report.warnings.some((w) => w.type === 'long-sentence'));
});
