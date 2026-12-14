import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { AiProvider, generateValidatedJson, inferProviderFromConfig } from './aiBrain';

test('generateValidatedJson retries invalid output and succeeds on valid JSON', async () => {
  let calls = 0;
  const mockProvider: AiProvider = {
    kind: 'openai-compatible',
    async generateText() {
      calls++;
      if (calls === 1) {
        return 'not json at all';
      }
      return '```json\n{"title":"نجاح"}\n```';
    },
  };

  const result = await generateValidatedJson({
    providerOverride: mockProvider,
    model: 'test-model',
    systemInstruction: 'test',
    prompt: 'hello',
    schema: z.object({ title: z.string() }),
    useCache: false,
  });

  assert.equal(calls, 2);
  assert.equal(result.title, 'نجاح');
});

test('generateValidatedJson throws after 3 invalid attempts', async () => {
  let calls = 0;
  const mockProvider: AiProvider = {
    kind: 'gemini',
    async generateText() {
      calls++;
      return '{"wrongField": 123}';
    },
  };

  await assert.rejects(
    () =>
      generateValidatedJson({
        providerOverride: mockProvider,
        model: 'test-model',
        systemInstruction: 'test',
        prompt: 'hello',
        schema: z.object({ title: z.string() }),
        useCache: false,
      }),
    /3 محاولات/
  );
  assert.equal(calls, 3);
});

test('inferProviderFromConfig detects Gemini, OpenAI, and custom OpenAI Base URL', () => {
  assert.deepEqual(inferProviderFromConfig('AIzaSyExample', ''), {
    provider: 'gemini',
    baseUrl: '',
    textModel: 'gemini-4-hydrogen',
  });
  assert.deepEqual(inferProviderFromConfig('sk-proj-abc', ''), {
    provider: 'openai-compatible',
    baseUrl: 'https://api.openai.com/v1',
    textModel: 'gpt-4o-mini',
  });
  assert.deepEqual(inferProviderFromConfig('my-key', 'https://openrouter.ai/api/v1'), {
    provider: 'openai-compatible',
    baseUrl: 'https://openrouter.ai/api/v1',
    textModel: 'gpt-4o-mini',
  });
});
