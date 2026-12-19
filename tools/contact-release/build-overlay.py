"""Generate the v2 release. Existing production files are compared again by deploy.py."""
import importlib.util
import json
import re
import shutil
import subprocess
import sys
from hashlib import sha256
from pathlib import Path
src=Path(sys.argv[1]).resolve()
prior=Path(sys.argv[2]).resolve()
out=Path(sys.argv[3]).resolve()
here=Path(__file__).resolve().parent
repo=here.parent.parent
legal_source=Path(sys.argv[4]).read_bytes()
lsp=importlib.util.spec_from_file_location('update_legal',here/'update-legal.py')
legal=importlib.util.module_from_spec(lsp);lsp.loader.exec_module(legal)
spec=importlib.util.spec_from_file_location('update_html',here/'update-html.py')
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
assert not out.exists()
out.mkdir()
stats={'before':{},'after':{},'protected':{}}
def digest(b): return sha256(b).hexdigest()
def save(n,b,previous=None):
    if isinstance(b,str):b=b.encode()
    p=out/'payload'/n
    p.parent.mkdir(parents=True,exist_ok=True)
    assert not p.exists()
    p.write_bytes(b)
    stats['after'][n]=digest(b)
    if previous is not None:stats['before'][n]=digest(previous)
def exactly(h,a,b):
    assert h.count(a)==1,(a,h.count(a))
    return h.replace(a,b,1)
stage=prior/'STAGING-ONLY-NOINDEX'
plan=json.loads((prior/'CHECKS-NEVER-WEBROOT/additive-plan.json').read_text())
build=prior/'CHECKS-NEVER-WEBROOT/build-release.py'
sp=importlib.util.spec_from_file_location('baseline',build);baseline=importlib.util.module_from_spec(sp);sp.loader.exec_module(baseline)
_,old_payload,_,published=baseline.assemble_stage()
import tempfile
with tempfile.TemporaryDirectory() as tmp:
    temporary=Path(tmp)/'analytics'
    subprocess.run([sys.executable,str(repo/'tools/blog-analytics/prepare.py'),str(src),str(repo/'blog'),str(temporary)],check=True)
    analytics=(temporary/'analytics.js').read_bytes()
    app=Path(tmp)/'app.js'
    app.write_bytes(old_payload['app-blog-6c312f0.js'])
    subprocess.run([sys.executable,str(here/'patch-app.py'),str(app)],check=True)
    app_src=app.read_text()
tag='contacts-'+digest(analytics+app_src.encode()+(here/'style.css').read_bytes()+legal_source+(here/'update-legal.py').read_bytes())[:9]
names={key:f'{key}-{tag}.js' for key in ['analytics-blog','app-blog','blog-init','legal-documents']}
save(names['analytics-blog'],analytics)
app_src=exactly(app_src,'./legal-documents.js?v=6aa2d40f6f92','./'+names['legal-documents'])
save(names['app-blog'],exactly(app_src,'./analytics-blog-6c312f0.js','./'+names['analytics-blog']))
save(names['legal-documents'],legal.module(legal_source.decode()))
stats['protected']['legal-documents.js']=digest(legal_source)
save(names['blog-init'],f"import {{ setupAnalytics }} from './{names['analytics-blog']}';\nsetupAnalytics();\n")
extra_style=f'{tag}.css'
style=(here/'style.css').read_bytes()
save(extra_style,style)
for n, b in published.items():
    if n=='blog/media/blog.css':
        save(n,b+b'\n'+style,b)
        continue
    if not n.endswith('index.html'):
        stats['protected'][n]=digest(b)
        continue
    h=b.decode()
    h=m.migrate(h,len(Path(n).parts)==3)
    h=exactly(h,'/blog-init-6c312f0.js','/'+names['blog-init'])
    h=exactly(h,'media/blog.css"','media/blog.css?v='+tag+'"')
    save(n,h,b)
for row in plan['proposed_existing_html_edits']:
    n=row['path']
    b=(src/n).read_bytes()
    assert digest(b)==row['expected_before_sha256']
    h=b.decode()
    h=exactly(h,'</a><a class="nav-cta','</a><a href="https://damvi.ru/blog/">Блог</a><a class="nav-cta')
    h=h.replace(row['old_app_reference'],row['new_app_reference'])
    b=h.encode()
    assert digest(b)==row['expected_after_sha256'],n
    h=m.replace_address(h)
    h=h.replace('/app-blog-6c312f0.js','/'+names['app-blog'])
    h=exactly(h,'</head>',f'<link rel="stylesheet" href="/{extra_style}">\n</head>')
    if 'Связаться</a>' in h and n.startswith('_pages/services/'):
        slug=Path(n).stem
        assert re.fullmatch('[a-z0-9-]+',slug)
        h=exactly(h,'<a class="button button-red button-shine" href="/#contact-form">Связаться</a>',f'<button type="button" class="button button-red button-shine" data-request-callback="{slug}" aria-haspopup="dialog">Заказать звонок</button>')
    if n=='_pages/privacy.html':
        h=legal.privacy(h)
        assert 'Для заказа звонка обязательны имя' in h
    if n=='_pages/consent.html':
        h=legal.consent(h)
        assert 'я указываю имя и номер' in h and 'Версия 2026-12-20.1' in h
    if n=='_pages/projects.html':
        h=exactly(h,'<h1 class="direction-title">Наши работы</h1>', '<p>ПОРТФОЛИО DAMVI</p><h1 class="direction-title">Наши работы</h1>')
        h,k=re.subn(r'<section class="projects-page"><div class="section-heading">.*?(?=<div class="projects-grid">)', '<section class="projects-page"><div class="section-heading projects-heading"><h2>НАШИ РАБОТЫ</h2><p>Сайты и цифровые продукты, которые уже работают для бизнеса.</p></div>', h, count=1,flags=re.S)
        assert k==1
    save(n,h,b)
n='api/contact-lib.php'
old=subprocess.check_output(['git','-C',str(repo),'show','6c312f025b3935a6182a8595743c8657033f40ee:public/'+n])
save(n,(repo/'public'/n).read_bytes(),old)
stats['protected']['api/contact.php']=digest((repo/'public/api/contact.php').read_bytes())
stats['protected']['sitemap.xml']=plan['proposed_sitemap_sha256']
stats['protected']['robots.txt']=digest((src/'robots.txt').read_bytes())
stats['tag']=tag
(out/'manifest.json').write_text(json.dumps(stats,indent=2))
