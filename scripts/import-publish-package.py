"""Import a localized article publishing package and check it before and after deploy.

A package (the zip the content author hands over, e.g. yorix-publish-2026-12-02.zip)
holds combined-manifest.csv, hreflang-clusters.csv, live-pages-to-update.csv,
<lang>/wave<N>/*.md and public/images/<lang>/<route>/*.svg.

  python3 -B scripts/import-publish-package.py import PACKAGE   # zip or extracted folder
  python3 -B scripts/import-publish-package.py check PACKAGE    # sitemap vs package clusters
  python3 -B scripts/import-publish-package.py live PACKAGE [--site URL]

import copies the Markdown verbatim into content/pilots/<lang>/, appends manifest
rows (phase wave<N>), copies the diagrams, rebuilds each wave with its own dates,
regenerates the sitemaps and then runs check. Rows already imported are skipped,
so a second run changes nothing. live checks the deployed site the way the
package's verify_publish.py does, with a user agent Cloudflare lets through.
No file from the package is executed.
"""
import argparse, csv, json, re, shutil, subprocess, sys, tempfile, urllib.error, urllib.request, zipfile
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SITE = 'https://yorix-app.com'
NS = {'s': 'http://www.sitemaps.org/schemas/sitemap/0.9', 'x': 'http://www.w3.org/1999/xhtml'}
DOCUMENT_LANG = {'pt': 'pt-BR'}


def open_package(path):
    path = Path(path).expanduser().resolve()
    if path.is_file():
        target = Path(tempfile.mkdtemp(prefix='yorix-package-'))
        with zipfile.ZipFile(path) as archive:
            for member in archive.namelist():
                if member.startswith('/') or '..' in Path(member).parts:
                    sys.exit(f'unsafe path in archive: {member}')
            archive.extractall(target)
        path = target
    manifests = list(path.rglob('combined-manifest.csv'))
    if len(manifests) != 1:
        sys.exit(f'expected one combined-manifest.csv under {path}, found {len(manifests)}')
    return manifests[0].parent


def rows(package, name):
    with (package / name).open(encoding='utf-8') as handle:
        return list(csv.DictReader(handle))


def slug_of(row):
    return row['route'].split('/', 2)[2]


def append_rows(manifest, new_rows):
    raw = manifest.read_bytes()
    newline = '\r\n' if b'\r\n' in raw else '\n'
    with manifest.open('a', encoding='utf-8', newline='') as handle:
        writer = csv.writer(handle, lineterminator=newline)
        for row in new_rows:
            writer.writerow(row)


def run(*command):
    print('$', ' '.join(command))
    subprocess.run(command, cwd=ROOT, check=True)


def do_import(package, publish_date):
    items = rows(package, 'combined-manifest.csv')
    waves = {}
    for lang in sorted({row['lang'] for row in items}):
        manifest = ROOT / f'content/pilots/{lang}/manifest.csv'
        with manifest.open(encoding='utf-8', newline='') as handle:
            known = {r['slug'] for r in csv.DictReader(handle)}
        fresh = []
        for row in items:
            if row['lang'] != lang or slug_of(row) in known:
                continue
            source = package / row['file']
            target = ROOT / f'content/pilots/{lang}/{source.name}'
            if target.exists():
                sys.exit(f'{target.relative_to(ROOT)} exists but its slug is not in the manifest')
            text = source.read_text(encoding='utf-8')
            if f'canonical: "{row["url"]}"' not in text:
                sys.exit(f'{row["file"]}: canonical does not match {row["url"]}')
            shutil.copyfile(source, target)
            fresh.append([lang, slug_of(row), row['type'], row['url'], row['h1'], source.name, f'wave{row["wave"]}'])
            waves.setdefault(lang, set()).add(f'wave{row["wave"]}')
        if fresh:
            append_rows(manifest, fresh)
        print(f'{lang}: {len(fresh)} new articles, {sum(r["lang"] == lang for r in items) - len(fresh)} already imported')
    images = package / 'public/images'
    copied = 0
    for svg in images.rglob('*.svg') if images.exists() else []:
        target = ROOT / 'public/images' / svg.relative_to(images)
        if not target.exists():
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(svg, target)
            copied += 1
    print(f'diagrams: {copied} copied')
    for lang, phases in waves.items():
        for phase in sorted(phases, key=lambda value: int(value[4:])):
            run(sys.executable, '-B', 'scripts/prepare-localized-batch.py', '--lang', lang, '--phase', phase)
    if waves:
        run(sys.executable, '-B', 'scripts/prepare-english-articles.py', '--date', publish_date)


def cluster(row):
    expected = {'x-default': row['x-default']}
    for part in filter(None, (p.strip() for p in row['locale_tags(final cluster, in order)'].split(';'))):
        key, value = part.split('=', 1)
        expected[key.strip()] = value.strip()
    return expected


def check(package):
    root = ET.parse(ROOT / 'public/sitemap.xml').getroot()
    sitemap = {u.find('s:loc', NS).text: {l.get('hreflang'): l.get('href') for l in u.findall('x:link', NS)} for u in root}
    pilots = {p['canonical']: p for p in json.loads((ROOT / 'app/article/pilot-articles.generated.json').read_text())}
    problems = []
    for row in rows(package, 'hreflang-clusters.csv'):
        url = SITE + row['route']
        expected = cluster(row)
        if url not in pilots:
            problems.append(f'{url}: not compiled')
        if sitemap.get(url) != expected:
            problems.append(f'{url}: sitemap alternates {sitemap.get(url)} != {expected}')
        for href in expected.values():
            if sitemap.get(href, {}).get(row['lang']) != url:
                problems.append(f'{href}: no reciprocal {row["lang"]} alternate')
    for row in rows(package, 'live-pages-to-update.csv'):
        for lang in row['add_hreflang_alternates_for'].split(','):
            if lang not in sitemap.get(row['live_url'], {}):
                problems.append(f'{row["live_url"]}: missing {lang} alternate')
    for row in rows(package, 'combined-manifest.csv'):
        page = pilots.get(row['url'])
        if page and 'FAQPage' in json.dumps(page['schema']):
            problems.append(f'{row["url"]}: FAQPage schema')
    for problem in problems[:40]:
        print('FAIL', problem)
    print(f'{len(problems)} problems; {len(sitemap)} sitemap URLs')
    return not problems


def get(url):
    request = urllib.request.Request(url, headers={'User-Agent': 'yorix-site-check/1.0'})
    try:
        with urllib.request.urlopen(request, timeout=45) as response:
            return response.status, response.read().decode('utf-8', 'replace')
    except urllib.error.HTTPError as error:
        return error.code, ''


def live(package, site):
    status, xml = get(site + '/sitemap.xml')
    listed = set(re.findall(r'<loc>([^<]+)</loc>', xml)) if status == 200 else set()
    clusters = {row['route']: row for row in rows(package, 'hreflang-clusters.csv')}
    items = rows(package, 'combined-manifest.csv')

    def verify(row):
        url = row['url']
        status, html = get(site + row['route'])
        if status != 200:
            return url, [f'HTTP {status}']
        errors = []
        if f'<link rel="canonical" href="{url}"' not in html:
            errors.append('canonical is not self')
        lang = DOCUMENT_LANG.get(row['lang'], row['lang'])
        if f'<html lang="{lang}"' not in html:
            errors.append(f'html lang is not {lang}')
        if 'FAQPage' in html:
            errors.append('FAQPage schema')
        tags = {}
        for tag in re.findall(r'<link rel="alternate"[^>]*>', html):
            language = re.search(r'hreflang="([^"]+)"', tag)
            if language:
                tags[language[1]] = re.search(r' href="([^"]+)"', tag)[1]
        if tags != cluster(clusters[row['route']]):
            errors.append(f'hreflang {tags}')
        if url not in listed:
            errors.append('not in sitemap')
        return url, errors

    with ThreadPoolExecutor(6) as pool:
        failed = [(url, errors) for url, errors in pool.map(verify, items) if errors]
    for url, errors in failed:
        print('FAIL', url, '|', '; '.join(errors))
    print(f'{len(items) - len(failed)} ok, {len(failed)} failed; sitemap {status}, {len(listed)} URLs')
    return not failed


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('action', choices=['import', 'check', 'live'])
    parser.add_argument('package')
    parser.add_argument('--date', help='deploy date for the sitemap generator (default: today)')
    parser.add_argument('--site', default=SITE)
    args = parser.parse_args()
    package = open_package(args.package)
    if args.action == 'import':
        from datetime import date
        do_import(package, args.date or date.today().isoformat())
        sys.exit(0 if check(package) else 1)
    sys.exit(0 if (check(package) if args.action == 'check' else live(package, args.site)) else 1)
