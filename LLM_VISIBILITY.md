# LLM visibility

Implementation branch: `codex/llm-visibility`, based on `0b0587b`.
Published on December 1, 2026 as `13ad4ee`, PR #15. Both `main` and
`premium-web-payments` were fast-forwarded to the same commit; Cloudflare
Workers Builds completed successfully. See tasks/llm-visibility-acceptance-2026-12-01.md
for release evidence and the remaining account-level checks.

## Representation contract

The compiled article bodies remain the source of English and pilot Markdown.
Legacy translations serialize the existing TopicPage fields and the same
localized default scenario/diagnostic data used by SeoArticlePage. Home,
guides, about and support serialize existing i18n copy. Public privacy and
terms share their section builders with HTML; terms retain the regional
web-sales predicate. No dates or article source files are regenerated.

`/index.md` represents `/`; locale roots use `/<locale>/index.md`.
Other twins append `.md` to the final segment. Missing twins return Markdown
404. Legacy merged article slugs use the same 301 target with `.md` appended.
HTML remains canonical and sitemap files contain only HTML URLs.

Explicit `Accept: text/markdown` selects Markdown when its effective quality
is at least HTML's. Specific ranges override wildcard qualities. Unsupported
document types return 406; default browser Accept and `*/*` return HTML.
Internal RSC requests bypass document negotiation. Documents remain no-store.
This includes vinext's `?_rsc` normalization redirect, which may remove the
original RSC header before middleware runs.
The internal `text/x-component` MIME also bypasses HTML/Markdown negotiation
because vinext can consume both routing signals before invoking middleware.

The custom Worker delegates to vinext and appends the Markdown alternate to
the final HTML Link header, preserving image preloads. This is necessary
because vinext beta.5 replaces Link when merging middleware headers. Vary
tokens are merged; CSP and sales routing remain in proxy.ts.

## Scope decisions

Campaign `/start` pages are thin multi-step acquisition shells, absent from
the sitemap. They are excluded from this initial content-document resolver.
Gift redemption, gated storefront/offer/payment pages, API routes and static
assets are excluded. Public terms and privacy are included.
`llms-full.txt` is optional and intentionally omitted. `/llms.txt` is a short
curated index of existing compiled guides, with Markdown links.

## Verification

Run `pnpm check`, then `pnpm build`. Start the built Worker with
`NODE_OPTIONS=--dns-result-order=ipv4first pnpm start --port 3000`, then run
`python3 -B scripts/check-llm-visibility.py --base http://localhost:3000`.
Stop the server after verification. The HTTP checker covers all sitemap twins,
representative negotiation cases, HEAD, Markdown 404, links and index targets.

Verified locally on December 1, 2026 against the built production Worker:
all 671 sitemap twins return Markdown; compiled EN and pilot bodies match
exactly; negotiation, 406, HEAD, missing Markdown 404, curated index links,
canonical links, additive Vary and RSC responses pass. `pnpm check` and
`pnpm build` pass. Ten representative HTML documents have one H1 and one
main; legacy article samples now have one article element, without FAQPage.
The legacy Markdown 301, root alias 308 and US storefront 302 were checked.
New modules pass Oxlint; proxy.ts retains its pre-existing unused localizedPath
import. Existing CSS import-order warnings remain in the build.

## Operations and outstanding owner checks

`Content-Signal` prepares search=yes, ai-input=yes and ai-train=yes. The last
choice was explicitly confirmed by the owner on December 1, 2026.
This preference is not an enforcement mechanism.

Logs are structured console events named `document-access`, with path,
status, MIME, bounded User-Agent, referring origin, classification and format.
Query strings, IPs, cookies and referrer paths are not recorded. They distinguish
AI crawlers from on-demand fetchers and classify unknown traffic by exclusion.
User-Agent does not determine representation and does not authenticate a bot.
No paid Logpush, D1 or R2 is added. In Cloudflare, enable/check Workers Logs in
Observability and filter `document-access`; retention depends on the account.
Live `wrangler tail` is an alternative when authorized access is available.

Provider references checked December 1, 2026:
- https://developers.openai.com/api/docs/bots
- https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler
- https://docs.perplexity.ai/guides/bots

Cloudflare managed robots, AI Crawl Control and cache rules require account
access and cannot be established from repository settings alone. Verify these
at release. Do not claim the repository directive overrides managed robots.

The vinext inline RSC stream is required by its navigation bootstrap. It is
not removed or rewritten by this change; external CSS stays external.
Record measured HTML/script sizes in the verification report.

Initial local production measurement (December 1, 2026), English
`/4-month-old-sleep-schedule`: 185,307 UTF-8 bytes, 143 script elements,
124,038 inline-script characters and exactly one H1. The Markdown alternate
is present in the head; HTTP Link preserves the image preload. The script
stream remains a platform limitation, not a claimed payload reduction.

The deployed site passed the HTTP checker for all 671 sitemap twins.
Accept Markdown returned 100/100 on the homepage and EN/DE article samples;
Is It Agent Ready passed all six in-scope visibility checks. Their wider
MCP, x402 and Web Bot Auth checks are outside scope. Search Console and Bing
AI reports, where available, complement rather than replace Worker logs.
