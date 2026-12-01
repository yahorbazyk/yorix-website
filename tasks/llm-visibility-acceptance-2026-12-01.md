# LLM visibility acceptance — December 1, 2026

Published commit: `13ad4eef8d73725df38b659d1b0bb372f4970d29`.
PR: https://github.com/yahorbazyk/yorix-website/pull/15 (merged).
Cloudflare Workers Builds: success. Working and production branches matched.

## Independent edge scans

Accept Markdown (`https://acceptmarkdown.com/api/readiness`, its public form endpoint):

| URL | Result |
| --- | --- |
| https://yorix-app.com/ | 100/100 |
| https://yorix-app.com/4-month-old-sleep-schedule | 100/100 |
| https://yorix-app.com/de/4-month-old-sleep-schedule | 100/100 |

All six scored checks passed for each URL: explicit Markdown, Vary Accept,
unsupported media 406, q-values, equal-quality Markdown and the advertised
Markdown twin. Results came from the scanner's own edge, not our client.

Is It Agent Ready (`https://isitagentready.com/api/scan`, public form endpoint)
scanned https://yorix-app.com/ at `2026-12-01T07:19:38.208Z`:

| In-scope check | Result |
| --- | --- |
| robots.txt | pass |
| sitemap | pass |
| Link headers | pass |
| Markdown negotiation | pass |
| AI crawler access rules | pass: wildcard rules permit access |
| Content Signals | pass |

This is not a claim that unrelated MCP, commerce, DNS-AID, search API or
authentication checks were implemented. They are outside this specification.

## Production and local verification

The production HTTP checker passed all 671 sitemap twins, compiled EN/pilot
body equality, negotiation, MIME, canonical links, Vary, HEAD, Markdown 404,
curated index links and RSC. A transparent `Yorix-Visibility-Check/1.0` user
agent was needed: the default Python user agent received 403 from the edge.
Curl and both independent scanners received successful responses. This does
not authenticate provider bots or establish that every provider IP is allowed.

The checker now sends that explicit verification identifier by default and
also verifies the deployed robots Content-Signal and single sitemap directive.
Run `python3 -B scripts/check-llm-visibility.py --base https://yorix-app.com`.
The updated checker passed again on the production domain without an opener
override. The expanded `pnpm check` passed 12 JavaScript tests, TypeScript,
Unicode hygiene and all 14 article-library tests. This acceptance follow-up
changes tests and documentation only; production application code is unchanged.

Local production checks passed legacy Markdown 301, root alias 308, and US
storefront 302. Ten sampled HTML pages retained one H1 and one main. EN and
pilot samples retained one article; legacy translation samples now have one
article rather than nested challenge articles. No FAQPage was added.

`pnpm check` and production build passed. Existing CSS import-order warnings
and the old unused proxy import remain. The local server was stopped.

## Platform limitation

EN `/4-month-old-sleep-schedule`: 185,307 HTML bytes, 143 script elements and
124,038 inline-script characters. The RSC stream remains because it supports
the pinned vinext navigation runtime. CSS remains external. Markdown removes
that stream from the representation for clients explicitly requesting it.

## Remaining account-level verification

The live robots.txt contains the owner-confirmed `ai-train=yes`, with search
and ai-input also yes. This confirms the public result at scan time, but the
underlying Cloudflare managed-robots toggle, AI Crawl Control, bot protection,
cache rules and Workers Logs retention have not been inspected in the owner
account. No Cloudflare account connector is available for that account.

Structured console events were observed locally for HTML and Markdown. They
record path, status, MIME, bounded User-Agent, referring origin, format and
crawler/fetcher classification. Unit tests cover payload fields and exclusion
of query strings/cookies/private referrer paths. To verify durable production
history, open Workers > yorix-website > Observability > Logs and filter
`document-access`; confirm logging is enabled and inspect its retention.
No paid Logpush, D1 or R2 resource was created.

After search data has accumulated, inspect Google Search Console's available
AI search reporting and Bing Webmaster Tools AI Performance where offered.
Availability was not verified inside those accounts. Neither report covers
every coding-agent fetch, so it cannot replace server logs.
