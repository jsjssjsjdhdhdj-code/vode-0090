import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { z } from 'zod';
import {
  AiProvider,
  fetchOpenAiCompatibleModels,
  generateValidatedJson,
  inferProviderFromConfig,
  testAiConnection,
} from './aiBrain';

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

test('fetchOpenAiCompatibleModels and testAiConnection fall back across discovered models on 503', async () => {
  const server = http.createServer((req, res) => {
    if (req.method === 'GET' && req.url === '/v1/models') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          data: [{ id: 'text-embedding-3-small' }, { id: 'gpt-4o-mini' }, { id: 'deepseek-chat' }],
        })
      );
      return;
    }
    if (req.method === 'POST' && req.url === '/v1/chat/completions') {
      let body = '';
      req.on('data', (chunk) => (body += chunk));
      req.on('end', () => {
        const parsed = JSON.parse(body) as { model?: string };
        if (parsed.model === 'gpt-4o-mini') {
          res.writeHead(503, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              error: {
                message: 'No candidate model has a configured, usable provider key.',
                code: 'no_providers_configured',
              },
            })
          );
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            choices: [{ message: { content: 'تم الاتصال بنجاح عبر deepseek-chat' } }],
          })
        );
      });
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as { port: number };
  const rootUrl = `http://127.0.0.1:${address.port}`;

  try {
    const discovered = await fetchOpenAiCompatibleModels(rootUrl, 'test-key');
    assert.equal(discovered.resolvedBaseUrl, `${rootUrl}/v1`);
    assert.deepEqual(discovered.models, ['gpt-4o-mini', 'deepseek-chat']);

    const testResult = await testAiConnection({
      apiKey: 'test-key',
      baseUrl: rootUrl,
    });
    assert.equal(testResult.ok, true);
    assert.equal(testResult.provider, 'openai-compatible');
    assert.equal(testResult.model, 'deepseek-chat');
    assert.match(testResult.reply, /تم الاتصال بنجاح/);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('testAiConnection reports clear Arabic message when all models return 503 no_providers', async () => {
  const server = http.createServer((req, res) => {
    if (req.method === 'GET' && req.url === '/v1/models') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ data: [{ id: 'gpt-4o-mini' }] }));
      return;
    }
    if (req.method === 'POST' && req.url === '/v1/chat/completions') {
      res.writeHead(503, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: { code: 'no_providers_configured' } }));
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${address.port}/v1`;

  try {
    await assert.rejects(
      () => testAiConnection({ apiKey: 'test-key', baseUrl }),
      /لا يوجد مفتاح مزود فعّال/
    );
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
