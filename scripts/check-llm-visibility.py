"""Check a running production Worker: python3 scripts/check-llm-visibility.py --base http://localhost:3000."""
import argparse,concurrent.futures,json,re,urllib.request,urllib.error,xml.etree.ElementTree as ET
from pathlib import Path
parser=argparse.ArgumentParser();parser.add_argument('--base',default='http://localhost:3000');parser.add_argument('--user-agent',default='Yorix-Visibility-Check/1.0');args=parser.parse_args()
root=Path(__file__).resolve().parents[1]
def get(path,accept='*/*',method='GET',headers=None):
 request=urllib.request.Request(args.base+path,method=method,headers={'Accept':accept,'User-Agent':args.user_agent,**(headers or {})})
 try:response=urllib.request.urlopen(request,timeout=60)
 except urllib.error.HTTPError as error:response=error
 return response.status,response.headers,response.read().decode()
for path in ['/','/4-month-old-sleep-schedule','/sleep-regression/4-months','/de/4-month-old-sleep-schedule','/ru/4-month-old-sleep-schedule','/guides','/support','/subscription/privacy']:
 md=path+'.md' if path!='/' else '/index.md'
 status,headers,body=get(md);assert status==200,(md,status)
 assert headers.get_content_type()=='text/markdown' and body.startswith('# '),md
 status,headers,negotiated=get(path,'text/markdown');assert status==200 and body==negotiated,path
 assert 'Accept' in headers['Vary'] and 'rel="canonical"' in headers['Link'],path
 status,headers,html=get(path,'text/html, text/markdown;q=0.5');assert status==200 and headers.get_content_type()=='text/html',path
 assert 'text/markdown' in headers['Link'] and 'type="text/markdown"' in html,path
 assert 'RSC' in headers['Vary'] and 'Accept' in headers['Vary'],path
 status,headers,_=get(path,'application/xml');assert status==406 and headers.get_content_type()=='text/plain',path
 assert get(md,method='HEAD')[2]=='',md
assert get('/missing-page-xyz.md')[0:1]==(404,)
assert get('/missing-page-xyz.md')[1].get_content_type()=='text/markdown'
status,headers,robots=get('/robots.txt')
assert status==200 and headers.get_content_type()=='text/plain'
assert 'Content-Signal: search=yes, ai-input=yes, ai-train=yes' in robots
assert robots.count('Sitemap:')==1
status,headers,_=get('/4-month-old-sleep-schedule?_rsc','text/x-component',headers={'RSC':'1'})
assert status==200 and headers.get_content_type()=='text/x-component',(status,headers)
status,headers,body=get('/llms.txt');assert status==200 and body.startswith('# Yorix')
links=re.findall(r'\]\(https://yorix-app.com([^)]*)\)',body)
assert all(link.endswith('.md') for link in links)
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
 for path,result in zip(links,pool.map(get,links)):assert result[0]==200,(path,result[0])
urls=[node.find('{*}loc').text.removeprefix('https://yorix-app.com') for node in ET.parse(root/'public/sitemap.xml').getroot()]
compiled={f"/{article['slug']}":article['body']+'\n' for article in json.loads((root/'app/article/english-articles.generated.json').read_text())}
compiled.update({f"/{article['locale']}/{article['slug']}":article['body']+'\n' for article in json.loads((root/'app/article/pilot-articles.generated.json').read_text())})
def twin(path):
 md='/index.md' if path=='/' else path+'/index.md' if path.strip('/') in 'tr fr de ru nl it pt es th sv id ja pl cs no ar da he uk vi ms hi'.split() else path+'.md'
 status,headers,body=get(md)
 assert status==200 and headers.get_content_type()=='text/markdown',(md,status)
 assert body.startswith('# ') and '```json' not in body,md
 if path in compiled:assert body==compiled[path],f'Compiled body differs: {md}'
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:list(pool.map(twin,urls))
print(f'PASS: negotiation, MIME, canonical links, Vary, HEAD, Markdown 404, curated index and {len(urls)} sitemap twins')
