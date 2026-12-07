"""Tell IndexNow engines (Bing, Yandex, Seznam, Naver) which sitemap URLs changed.

Usage: python3 scripts/indexnow.py --since YYYY-MM-DD [--dry-run]
       python3 scripts/indexnow.py --url /es/colic --url /es/short-naps
Use --url for pages whose body changed without a new sitemap date (e.g. added links).
Run it after the deploy is live: engines fetch the key file and the URLs.
The key is public by design; it lives at /<key>.txt in public/.
"""
import argparse, json, re, urllib.request, xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HOST = 'yorix-app.com'
parser = argparse.ArgumentParser(description=__doc__)
group = parser.add_mutually_exclusive_group(required=True)
group.add_argument('--since')
group.add_argument('--url', action='append', help='path or full URL; repeatable')
parser.add_argument('--dry-run', action='store_true')
args = parser.parse_args()
keys = [p for p in (ROOT / 'public').glob('*.txt') if re.fullmatch(r'[0-9a-f]{32}', p.stem)]
assert len(keys) == 1, 'expected exactly one IndexNow key file in public/'
key = keys[0].stem
if args.url:
    urls = [u if u.startswith('https://') else f'https://{HOST}{u}' for u in args.url]
    print(f'{len(urls)} URLs given')
else:
    urls = [u.find('{*}loc').text for u in ET.parse(ROOT / 'public/sitemap.xml').getroot()
            if (u.findtext('{*}lastmod') or '') >= args.since]
    print(f'{len(urls)} URLs changed since {args.since}')
if args.dry_run or not urls:
    raise SystemExit
for start in range(0, len(urls), 10000):
    payload = {'host': HOST, 'key': key, 'keyLocation': f'https://{HOST}/{key}.txt', 'urlList': urls[start:start + 10000]}
    request = urllib.request.Request('https://api.indexnow.org/indexnow', data=json.dumps(payload).encode(),
                                     headers={'Content-Type': 'application/json; charset=utf-8', 'User-Agent': 'yorix-indexnow/1.0'})
    with urllib.request.urlopen(request, timeout=60) as response:
        print('IndexNow', response.status)
