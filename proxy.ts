import { NextResponse, type NextRequest } from 'next/server';
import { legacyHosts, siteUrl } from './app/content';
import { isSiteLang, LANG_COOKIE, localizedPath, preferredLanguage } from './app/language';
import { currencyForVisitor, sellsOnWeb } from './app/subscription/currency';
import { codeFromInput, formatGiftCode } from './app/subscription/gift/code';
import { API_BASE } from './app/subscription/config';
import { visitorCountry } from './app/visitor';
import { DOCUMENT_LOCALE_HEADER, documentLocale } from './app/locales';
import { articleMerges } from './app/article/merges';
import { isLocale } from './app/locales';
import { markdownDocument } from './app/llm-visibility/documents';
import { appendVary, representation } from './app/llm-visibility/accept';
import { logDocument } from './app/llm-visibility/logging';
import { llmsIndex } from './app/llm-visibility/index';

// The storefront's own API address, so the policy can never drift from the calls it allows.
const apiHost = API_BASE;
// Cloudflare Turnstile on the contact form: allowed only while it is configured.
const turnstile = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ? ' https://challenges.cloudflare.com' : '';

// Enforced on every page: scripts run only with this response's nonce (vinext
// puts it on its own tags) or when a trusted script loads them ('strict-dynamic'
// — how Firebase brings in Google's sign-in loader). An injected script cannot
// run, and nothing can phone home to a foreign host or frame the checkout.
function contentPolicy(nonce: string) {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://apis.google.com${turnstile}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://*.google-analytics.com https://*.googletagmanager.com",
    "font-src 'self' data:",
    `connect-src 'self' ${apiHost} https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.googleapis.com https://apis.google.com https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com`,
    `frame-src https://yorix-app.firebaseapp.com https://accounts.google.com https://appleid.apple.com${turnstile}`,
    "form-action 'self' https://payment.webpay.by https://securesandbox.webpay.by https://yoomoney.ru https://yookassa.ru",
    "frame-ancestors 'self'",
    "base-uri 'none'",
    "object-src 'none'",
    'report-uri /csp-report',
    'report-to csp',
  ].join('; ');
}

function newNonce() {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
}

function withSecurityHeaders(response: NextResponse, nonce = newNonce()) {
  response.headers.set('Content-Security-Policy', contentPolicy(nonce));
  response.headers.set('Reporting-Endpoints', 'csp="/csp-report"');
  // Keeps the Firebase sign-in popup able to report back, and cuts every other window's handle on this one.
  response.headers.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  response.headers.set('X-Frame-Options', 'SAMEORIGIN');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), browsing-topics=()');
  response.headers.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  return response;
}

// Crawlers index every language on its own URL (hreflang); they are never
// redirected by what their Accept-Language happens to say.
const CRAWLER = /bot|crawl|spider|slurp|mediapartners|facebookexternalhit|embedly|whatsapp|telegram|vkshare|preview|lighthouse|headless/i;

// Explicit page URLs determine their language. Automatic selection never overrides
// an explicit document URL, including an initial homepage visit.
// The header menu's `?lang=` choice is still saved for future landing visits.
function languageRedirect(request: NextRequest): NextResponse | null {
  if (request.method !== 'GET' && request.method !== 'HEAD') return null;
  const url = request.nextUrl;
  if (url.pathname.includes('.') || url.pathname.startsWith('/_next') || url.pathname === '/csp-report') return null;

  const choice = url.searchParams.get('lang');
  if (isSiteLang(choice)) {
    const clean = url.clone();
    clean.searchParams.delete('lang');
    const response = NextResponse.redirect(clean, 302);
    response.cookies.set(LANG_COOKIE, choice, { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax', secure: url.protocol === 'https:' });
    response.headers.set('Cache-Control', 'private, no-store');
    return response;
  }

  // A document URL determines its language, including the English homepage.
  // Browser preferences, cookies and IP must not redirect an explicit URL.
  return null;
}

// The site sells by card only to Belarus and Russia; for everyone else it is
// the app's showcase with one way on — the App Store button. The storefront,
// the offer, the payment terms and the gift shop send those visitors home.
// What stays reachable is not a sales page: the terms of use and the privacy
// policy, which the App Store requires of the app itself; the acquirer's
// return pages; and the whole redeem path — /gift, /gift/<code>, /g/<code>.
// A gift is bought in Belarus or Russia and opened wherever the family is,
// and every printed card carries that address, so blocking it would kill a
// gift already paid for.
const SALES_PAGE = /^\/(ru\/)?subscription(?:\/(?:offer|payment|gift))?\/?$/;

function salesRedirect(request: NextRequest): NextResponse | null {
  if (request.method !== 'GET' && request.method !== 'HEAD') return null;
  const match = SALES_PAGE.exec(request.nextUrl.pathname);
  if (!match) return null;
  if (sellsOnWeb(currencyForVisitor(visitorCountry(request.headers), request.headers.get('accept-language')))) return null;
  const home = request.nextUrl.clone();
  home.pathname = match[1] ? '/ru' : '/';
  home.search = '';
  const response = NextResponse.redirect(home, 302);
  response.headers.set('Vary', 'Accept-Language, CF-IPCountry');
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}

// Short gift links (yorix-app.com/g/<code>) open the redeem page in the
// visitor's language. Link-preview bots get Russian: gifts are bought in
// Belarus and Russia. Only the code's own characters reach the new path.
const SHORT_GIFT = /^\/g\/([A-Za-z0-9-]{12,20})\/?$/;

function shortGiftRedirect(request: NextRequest): NextResponse | null {
  if (request.method !== 'GET' && request.method !== 'HEAD') return null;
  const match = SHORT_GIFT.exec(request.nextUrl.pathname);
  if (!match) return null;
  const saved = request.cookies.get(LANG_COOKIE)?.value;
  const lang = isSiteLang(saved)
    ? saved
    : CRAWLER.test(request.headers.get('user-agent') ?? '')
      ? 'ru'
      : preferredLanguage(request.headers.get('accept-language'), visitorCountry(request.headers));
  const target = request.nextUrl.clone();
  // The recipient is wherever the buyer sent the link, so the short link opens
  // in their own language — not in the language of the seller's contract.
  const prefix = lang === 'en' ? '' : lang === 'ru' ? '/ru' : `/${lang}`;
  target.pathname = `${prefix}/gift/${formatGiftCode(codeFromInput(match[1]))}`;
  target.search = '';
  const response = NextResponse.redirect(target, 302);
  response.headers.set('Vary', 'Accept-Language, Cookie');
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}

const CANONICAL_HOST = new URL(siteUrl).hostname;
const OLD_HOSTS = new Set<string>([`www.${CANONICAL_HOST}`, ...legacyHosts]);

export function proxy(request: NextRequest) {
  const hostname = request.nextUrl.hostname.toLowerCase();
  const pathname = request.nextUrl.pathname;
  const isYandexVerification = pathname.startsWith('/yandex_') && pathname.endsWith('.html');

  // One canonical host. `www` and any host the site used to live on answer with
  // a permanent redirect to the same path, so links keep working and a search
  // engine moves the page's standing to the new address instead of indexing two
  // copies of it. Yandex's verification file must stay reachable on the host the
  // verification was started from, so it is the one exception.
  if (hostname !== CANONICAL_HOST && !isYandexVerification && OLD_HOSTS.has(hostname)) {
    const url = request.nextUrl.clone();
    url.hostname = CANONICAL_HOST;
    url.protocol = 'https:';
    url.port = '';
    return withSecurityHeaders(NextResponse.redirect(url, 308));
  }

  const segments = pathname.split('/').filter(Boolean);
  const mergedSlug = segments.at(-1) ?? '';
  if (Object.hasOwn(articleMerges, mergedSlug) &&
      (segments.length === 1 || segments.length === 2 && isLocale(segments[0]))) {
    const url = request.nextUrl.clone();
    url.pathname = `${segments.length === 2 ? `/${segments[0]}` : ''}/${articleMerges[mergedSlug]}`;
    return withSecurityHeaders(NextResponse.redirect(url, 301));
  }

  const redirect = shortGiftRedirect(request) ?? salesRedirect(request) ?? languageRedirect(request);
  if (redirect) return withSecurityHeaders(redirect);

  const requestHeaders = new Headers(request.headers);
  if ((request.method === 'GET' || request.method === 'HEAD') && (pathname.endsWith('.md/') || /^\/[a-z]{2}\.md$/.test(pathname) && isLocale(pathname.slice(1, -3)))) {
    const target = request.nextUrl.clone();
    target.pathname = pathname.endsWith('.md/') ? pathname.slice(0, -1) : `${pathname.slice(0, -3)}/index.md`;
    return withSecurityHeaders(NextResponse.redirect(target, 308));
  }
  requestHeaders.delete('x-yorix-markdown-path');
  requestHeaders.delete('x-yorix-document-link');
  if (pathname === '/llms.txt' && (request.method === 'GET' || request.method === 'HEAD')) {
    const response = withSecurityHeaders(new NextResponse(request.method === 'HEAD' ? null : llmsIndex(), { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } }));
    logDocument(request, response, 'llms-index');
    return response;
  }
  if ((request.method === 'GET' || request.method === 'HEAD') && request.headers.get('rsc') !== '1' && !request.nextUrl.searchParams.has('_rsc') && !request.headers.get('accept')?.toLowerCase().includes('text/x-component')) {
    const markdown = pathname.endsWith('.md');
    const documentPath = markdown ? pathname.replace(/\/index\.md$/, '/').replace(/\.md$/, '').replace(/\/$/, '') || '/' : pathname;
    const parts = documentPath.split('/').filter(Boolean);
    const oldSlug = parts.at(-1) || '';
    if (markdown && Object.hasOwn(articleMerges, oldSlug) && (parts.length === 1 || parts.length === 2 && isLocale(parts[0]))) {
      const target = request.nextUrl.clone();
      parts[parts.length - 1] = articleMerges[oldSlug];
      target.pathname = `/${parts.join('/')}.md`;
      return withSecurityHeaders(NextResponse.redirect(target, 301));
    }
    const body = markdownDocument(documentPath, sellsOnWeb(currencyForVisitor(visitorCountry(request.headers), request.headers.get('accept-language'))));
    if (body !== null || markdown) {
      const mdPath = documentPath === '/' ? '/index.md' : isLocale(documentPath.slice(1)) ? `${documentPath}/index.md` : `${documentPath}.md`;
      const selected = markdown ? 'markdown' : representation(request.headers.get('accept'));
      const canonical = `${siteUrl}${documentPath}`;
      const links = `<${siteUrl}${mdPath}>; rel="alternate"; type="text/markdown", <${canonical}>; rel="alternate"; type="text/html", <${canonical}>; rel="canonical"`;
      if (markdown || selected !== 'html') {
        const status = body === null ? 404 : selected === 'unacceptable' ? 406 : 200;
        const response = withSecurityHeaders(new NextResponse(request.method === 'HEAD' ? null : status === 404 ? '# Not found\n' : status === 406 ? 'Supported representations: text/html, text/markdown\n' : body, { status }));
        response.headers.set('Content-Type', status === 406 ? 'text/plain; charset=utf-8' : 'text/markdown; charset=utf-8');
        response.headers.set('Link', links);
        response.headers.set('Cache-Control', 'no-store');
        appendVary(response.headers, 'Accept');
        logDocument(request, response, markdown ? 'markdown-path' : selected);
        return response;
      }
      requestHeaders.set('x-yorix-markdown-path', `${siteUrl}${mdPath}`);
      requestHeaders.set('x-yorix-document-link', links);
    }
  }
  // Overwrite any caller-supplied value before the server renders <html>.
  requestHeaders.set(DOCUMENT_LOCALE_HEADER, documentLocale(pathname));
  const response = withSecurityHeaders(NextResponse.next({ request: { headers: requestHeaders } }));
  if (requestHeaders.has('x-yorix-document-link')) {
    appendVary(response.headers, 'Accept');
  }
  return response;
}

export const config = {
  matcher: '/:path*',
};
