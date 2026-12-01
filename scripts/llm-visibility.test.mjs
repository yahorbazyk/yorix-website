import assert from 'node:assert/strict';
import test from 'node:test';
import { representation, appendVary } from '../app/llm-visibility/accept.ts';
import { classifyAgent, logDocument } from '../app/llm-visibility/logging.ts';

test('negotiation respects explicit types, q-values and wildcard specificity', () => {
  for (const [accept, expected] of [
    [null, 'html'], ['*/*', 'html'], ['text/markdown', 'markdown'],
    ['text/html, text/markdown;q=0.5', 'html'],
    ['text/markdown, text/html;q=0.9', 'markdown'],
    ['application/xml', 'unacceptable'],
    ['text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8', 'html'],
    ['text/html;q=0,text/markdown;q=0,*/*;q=1', 'unacceptable'],
    ['text/markdown;q=0,text/*;q=1', 'html'],
  ]) assert.equal(representation(accept), expected, accept);
});

test('Vary preserves existing runtime tokens', () => {
  const headers = new Headers({ Vary: 'RSC, X-Vinext-Rsc-Render-Mode' });
  appendVary(headers, 'Accept'); appendVary(headers, 'accept');
  assert.equal(headers.get('Vary'), 'RSC, X-Vinext-Rsc-Render-Mode, Accept');
});

test('crawler and on-demand fetcher remain separate, unknown agents survive exclusion', () => {
  assert.equal(classifyAgent('GPTBot/1.0'), 'ai-crawler');
  assert.equal(classifyAgent('ChatGPT-User/1.0'), 'ai-fetcher');
  assert.equal(classifyAgent('ClaudeBot/1.0'), 'ai-crawler');
  assert.equal(classifyAgent('Claude-User/1.0'), 'ai-fetcher');
  assert.equal(classifyAgent('new-agent/1.0'), 'other-agent');
});

test('server events retain diagnostics without query strings, cookies or referrer paths', (t) => {
  const output = t.mock.method(console, 'log', () => {});
  const request = new Request('https://yorix-app.com/guide.md?private=excluded', { headers: {
    'User-Agent': 'ChatGPT-User/1.0',
    Referer: 'https://chatgpt.com/c/private-chat?private=excluded',
    Cookie: 'private=excluded',
  } });
  logDocument(request, new Response('# Guide', { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } }), 'markdown-path');
  const serialized = output.mock.calls[0].arguments[0];
  const event = JSON.parse(serialized);
  assert.equal(event.event, 'document-access');
  assert.equal(event.path, '/guide.md');
  assert.equal(event.status, 200);
  assert.equal(event.contentType, 'text/markdown; charset=utf-8');
  assert.equal(event.referer, 'https://chatgpt.com');
  assert.equal(event.agent, 'ai-fetcher');
  assert.equal(event.format, 'markdown-path');
  assert.ok(!serialized.includes('excluded'));
});

test('untrusted long user agents are bounded in structured logs', (t) => {
  const output = t.mock.method(console, 'log', () => {});
  logDocument(new Request('https://yorix-app.com/llms.txt', { headers: { 'User-Agent': 'a'.repeat(2000) } }), new Response('# Yorix'), 'llms-index');
  const event = JSON.parse(output.mock.calls[0].arguments[0]);
  assert.equal(event.userAgent.length, 512);
  assert.equal(event.agent, 'other-agent');
});
