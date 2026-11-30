import assert from 'node:assert/strict';
import test from 'node:test';
import { representation, appendVary } from '../app/llm-visibility/accept.ts';
import { classifyAgent } from '../app/llm-visibility/logging.ts';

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
