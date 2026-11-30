import handler from 'vinext/server/fetch-handler';
import { markdownDocument } from './app/llm-visibility/documents';
import { appendVary } from './app/llm-visibility/accept';
import { logDocument } from './app/llm-visibility/logging';
import { siteUrl } from './app/content';
import { isLocale } from './app/locales';

const worker = {
  async fetch(...args: Parameters<typeof handler.fetch>) {
    const [request] = args;
    const response = await handler.fetch(...args);
    const path = new URL(request.url).pathname;
    if (response.headers.get('Content-Type')?.includes('text/html') && response.status === 200 && markdownDocument(path) !== null) {
      const headers = new Headers(response.headers);
      const md = path === '/' ? '/index.md' : isLocale(path.slice(1)) ? `${path}/index.md` : `${path}.md`;
      // Final-response hook: vinext has already contributed image preloads here.
      headers.append('Link', `<${siteUrl}${md}>; rel="alternate"; type="text/markdown"`);
      appendVary(headers, 'Accept');
      const result = new Response(response.body, { status: response.status, headers });
      logDocument(request, result, 'html');
      return result;
    }
    return response;
  },
};
export default worker;
