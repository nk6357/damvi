"""Guarded Beget deployment. Run outside public_html; default is preflight only."""
import argparse, json, os, re, secrets, shutil, subprocess
from pathlib import Path
from hashlib import sha256
from urllib.request import build_opener, ProxyHandler, Request
from urllib.error import HTTPError

base=Path(__file__).resolve().parent
parser=argparse.ArgumentParser()
parser.add_argument('docroot',type=Path)
parser.add_argument('--apply',action='store_true')
args=parser.parse_args()
root=args.docroot.resolve(strict=True)
assert root.name=='public_html' and not base.is_relative_to(root) and not root.is_relative_to(base)
manifest=json.loads((base/'manifest.json').read_text())
before=manifest['before']; after=manifest['after']; protected=manifest['protected']
assert not set(after)&set(protected) and set(before)<=set(after)
assert len(before)==348 and (set(after)-set(before)) and set(after)-set(before)=={f'{stem}-{manifest["tag"]}.js' for stem in ('app-blog','analytics-blog','blog-init','legal-documents')}|{manifest['tag']+'.css'}

def checked_path(directory, name):
    assert re.fullmatch(r'[a-zA-Z0-9._/-]+',name)
    rel=Path(name)
    assert not rel.is_absolute() and '..' not in rel.parts
    for part in rel.parts:
        directory=directory/part
        assert not directory.is_symlink(),name
    return directory
def digest(p):
    assert p.is_file(),str(p)
    return sha256(p.read_bytes()).hexdigest()
for name, expected in (before|protected).items():
    assert digest(checked_path(root,name))==expected, 'Live baseline differs: '+name
for name, expected in after.items():
    assert digest(checked_path(base/'payload',name))==expected,name
    if name not in before:assert not checked_path(root,name).exists(),name
htaccess=digest(checked_path(root,'.htaccess'))
subprocess.run(['php','-l',str(base/'payload/api/contact-lib.php')],check=True)
if not args.apply:
    print('PREFLIGHT_OK',len(before),len(after),len(protected));sys_exit=__import__('sys').exit;sys_exit(0)
backup=base/('rollback-'+secrets.token_hex(5))
backup.mkdir(mode=0o700)
for name in before:
    file=checked_path(backup,name)
    file.parent.mkdir(parents=True,exist_ok=True)
    shutil.copy2(checked_path(root,name),file)
def atomic(source,dest):
    temp=dest.parent/('.damvi-'+secrets.token_hex(10))
    try:
        shutil.copy2(source,temp)
        os.chmod(temp,0o644)
        os.replace(temp,dest)
    finally:
        temp.unlink(missing_ok=True)
done=[]
def put(name):
    atomic(checked_path(base/'payload',name),checked_path(root,name))
    done.append(name)
def url_check(path, name):
    opener=build_opener(ProxyHandler({}))
    request=Request('https://damvi.ru'+path+'?release_probe='+secrets.token_hex(5),headers={'User-Agent':'DamviReleaseCheck/1.0'})
    with opener.open(request,timeout=12) as res:
        assert res.status==200 and sha256(res.read()).hexdigest()==(after|protected)[name],path
try:
    for name in sorted(set(after)-set(before)):put(name)
    put('api/contact-lib.php')
    put('blog/media/blog.css')
    for name in after:
        if name.startswith('blog/') and name.endswith('index.html'):put(name)
    for name in after:
        if name.endswith('.html') and not name.startswith('blog/'):put(name)
    for name,value in (after|protected).items():
        assert digest(checked_path(root,name))==value,name
    assert digest(checked_path(root,'.htaccess'))==htaccess
    for path,name in [('/','index.html'),('/projects','_pages/projects.html'),('/services/geo','_pages/services/geo.html'),('/blog/','blog/index.html'),('/blog/pochemu-teryayutsya-zayavki-na-bankety/','blog/pochemu-teryayutsya-zayavki-na-bankety/index.html'),('/sitemap.xml','sitemap.xml'),('/robots.txt','robots.txt')]:
        url_check(path,name)
    for name in sorted(set(after)-set(before)):url_check('/'+name,name)
except BaseException:
    for name in reversed(done):
        where=checked_path(root,name)
        if name in before:atomic(checked_path(backup,name), where)
        else:where.unlink(missing_ok=True)
    for name in before:assert digest(checked_path(root,name))==before[name],name
    print('ROLLED_BACK')
    raise
print('RELEASE_OK',len(after),'protected:',len(protected))
