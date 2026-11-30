// User agents are observations, not authentication. Never select content by UA.
export function classifyAgent(ua: string) {
  if (/ChatGPT-User|Claude-User|Perplexity-User/i.test(ua)) return 'ai-fetcher';
  if (/GPTBot|OAI-SearchBot|ClaudeBot|Claude-SearchBot|PerplexityBot/i.test(ua)) return 'ai-crawler';
  if (/Googlebot|bingbot|YandexBot|Baiduspider|DuckDuckBot/i.test(ua)) return 'search-crawler';
  if (/sqlmap|nikto|nmap|zgrab/i.test(ua)) return 'scanner';
  if (/Mozilla\/.*(?:Chrome|Firefox|Safari|Edg)\//i.test(ua)) return 'browser';
  // Classify by exclusion: unknown agents remain visible as their own group.
  return 'other-agent';
}

export function logDocument(request: Request, response: Response, format: string) {
  const ua = (request.headers.get('user-agent') || '').slice(0, 512);
  let referer = '';
  try { const url = new URL(request.headers.get('referer') || ''); referer = url.origin; } catch { /* No valid referrer. */ }
  console.log(JSON.stringify({ event: 'document-access', path: new URL(request.url).pathname, status: response.status, contentType: response.headers.get('content-type'), userAgent: ua, referer, agent: classifyAgent(ua), format }));
}
