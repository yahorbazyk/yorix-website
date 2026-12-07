# Technical SEO maintenance

## December 7, 2026 Spanish package

120 Spanish articles (LATAM waves 1–6, manifest phases `wave3`–`wave8`; 70
with an English pair, 50 Spanish-only) and 68 diagrams; the maps list 1,091
URLs. 129 links to the new pages were appended to "Sigue leyendo" on 42 live
Spanish pages. Those live pages were rebuilt with their original deploy dates
(`--phase 3 --date 2026-11-24`, `--phase wave2 --date 2026-11-25`): their JSON-LD
dates are older than the dates they shipped with, so a rebuild without `--date`
would move them backwards. `prepare-localized-batch.py` now treats any `*-ONLY`
type (ES-ONLY here) as `LANG-ONLY`; before that, Spanish-only pages announced a
non-existent English alternate. The nested `/es/sleep-regression/4-months` page
gained the four-level breadcrumb through its hub.

Follow-up the same day: 21 in-text links on 20 live Spanish pages (existing
words wrapped, no wording changed) where a paragraph matched the target;
`/es/navidad-y-fiestas-sueno-del-bebe` leads `/es/guides` until 2027-01-15
(`seasonal` in `app/LocalizedGuidesPage.tsx`; the hub is prerendered, so the
pin drops at the first build after that date — remove the entry then).
`indexnow.py --url` submits pages whose body changed while their sitemap date
did not, as with the 42 live pages that gained links.

## December 2, 2026 German and Portuguese package

300 articles (German waves 3–13, Brazilian Portuguese waves 4–7) and 67
diagrams; the maps list 971 URLs. Rebuild a wave with
`python3 -B scripts/prepare-localized-batch.py --lang de --phase wave11`
(without `--date` the article keeps its own dates), then
`python3 -B scripts/prepare-english-articles.py --date YYYY-MM-DD` for the maps.

After a deploy is live, announce changed URLs to IndexNow engines (Bing, which
backs ChatGPT search, and Yandex): `python3 scripts/indexnow.py --since YYYY-MM-DD`.
The key file `public/<key>.txt` must stay published. A 403 right after
the key's first deploy means it is not verified yet; retry a minute later. Google ignores IndexNow;
it rereads the submitted sitemaps.

Cloudflare, checked December 2: the live `robots.txt` is the repository file
byte for byte (no managed robots block, signals `search=yes, ai-input=yes,
ai-train=yes`); AI crawler user agents receive 200; HTML and Markdown are
`no-store` with `Vary: Accept`; Workers Logs persist with sampling 1. The
browser integrity check answers the default `Python-urllib` agent with error
1010, so check scripts send their own user agent.

Stored logs, checked December 4 in the dashboard (Workers & Pages →
yorix-website → Observability, search `document-access`): 12,120 events over
the last three days, going back to December 1, and a test request sent as
ClaudeBot at 11:49 UTC appeared with every field (`agent: ai-crawler`,
`format: markdown-path`, `path`, `status`, `userAgent`). The wrangler OAuth
token cannot read stored logs; use the dashboard.

## November 15, 2026 English package

The owner-approved package publishes 51 English articles (12 replacements and
39 new pages). Two old slugs merge with direct 301s in all 23 languages. The
maps now contain 411 URLs: the 46 retired addresses are removed and 39 English
addresses added. Existing translations retain their original text; new pages
do not acquire invented translations. See `content/en/README.md` for source
fidelity, dates, rendering and verification.

## November 14, 2026 batch

- Render the document language and direction from the URL on the server.
  Middleware overwrites the internal locale header, so a caller cannot change
  the document language independently of its path.
- Use one article metadata builder for English and localized routes. Each
  article publishes its own canonical URL and the same reciprocal language
  alternatives, including English and `x-default`.
- Publish reciprocal alternatives on the English guides index too.
- Keep readers on the corresponding article or guides index when switching
  languages, retaining the existing language-preference cookie behavior.
- Derive social preview metadata from each page's existing localized copy.
- Keep both existing sitemap aliases synchronized. Exclude the six regional
  storefront, offer and payment URLs; include all localized about and support
  pages and the two public terms-of-use pages. Keep existing modification
  dates; do not invent dates for the newly listed URLs.

The resulting maps each list 418 unique canonical URLs: 322 articles, 23 home
pages, 23 guides indexes, 46 about/support pages and four public legal pages.
The two aliases are retained for existing Search Console submissions and links.

Article data, translations, article body markup, prices, legal wording and
regional sales rules are unchanged.

## Verification

Run the type check and production build, then start that build locally:

```sh
./node_modules/.bin/tsc --noEmit
pnpm build
NODE_OPTIONS=--dns-result-order=ipv4first pnpm start --port 3002 --local
```

In another terminal:

```sh
python3 scripts/check-technical-seo.py --base http://localhost:3002
```

The standard-library-only checker validates both XML files and every listed
URL without following redirects. It checks canonical URLs, indexability,
document language/direction, reciprocal language alternatives, contextual
language switches and social metadata. It also checks that region-restricted
purchase pages still redirect outside supported countries, remain accessible
in Belarus, and do not restrict public legal or gift-redemption pages.

Stop the local server after checking. Keep preparation on `premium-web-payments`;
when publication is authorized, fast-forward and push `main`. Cloudflare Workers
Builds now checks and publishes every qualifying push to `main`.

## Search Console

The two XML sitemap submissions were already successful. The separate
`https://yorix-app.com/en/start` submission was removed on November 14 because
it is an HTML page, not a sitemap. This does not remove the page from the site
or request removal from search results.

Sitemap discovery and technically eligible pages do not guarantee indexing.
Recheck the published version after deployment before requesting a recrawl.
