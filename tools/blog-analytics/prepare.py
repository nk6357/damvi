"""Produce an isolated staging tree only. No network, no in-place edits."""
from pathlib import Path
from hashlib import sha256
import sys, json, re, shutil
kit=Path(__file__).resolve().parent
src,blog,out=map(Path,sys.argv[1:])
if out.exists() or not __debug__: sys.exit('Use a new directory and normal Python mode.')
a=(src/'analytics.js').read_bytes()
if sha256(a).hexdigest()!='a8b57494234b948216527fdc123323e6d9cf5a81b0046c30371841862f51d291':
    sys.exit('analytics.js changed. Review consent and goals before porting.')
a=a.decode()
routes=sorted('/blog/'+str(p.relative_to(blog))[:-10] for p in blog.rglob('index.html'))
assert len(routes)==318 and sum(bool(re.fullmatch('/blog/[^/]+/',p)) for p in routes)==289
assert all(re.fullmatch('/blog/([a-z0-9-]+/|page/[0-9]+/)?',p) for p in routes)
services=(kit/'services.txt').read_text().splitlines()
assert all(re.fullmatch('/services/[a-z-]+',p) for p in services)
def edit(old,new):
    global a
    assert a.count(old)==1,old
    a=a.replace(old,new)
edit("new Set(['button_click'", "new Set(['blog_article_open','blog_action_click','blog_lead_success','button_click'")
edit(" : '/404';"," : blogPath(input.pathname) || '/404';")
edit("export function trackGoal(name, details = {}) {", """export function trackGoal(name, details = {}) {
  sendGoal(name, details);
  if (name === 'lead_success') sendGoal('blog_lead_success', details);
}
function sendGoal(name, details = {}) {""")
edit("  if (!ready) { if (pending.length", """  if (name.startsWith('blog_')) {
    const context = attribution();
    if (!context) return;
    for (const key of Object.keys(params)) delete params[key];
    params.blog_entry = context.first;
    if (name === 'blog_lead_success' && !context.source) return;
    if (context.source) params.blog_source = context.source;
    if (context.firstArticle) params.blog_first_article = context.firstArticle;
    if (name === 'blog_lead_success' && ['main', 'callback'].includes(details.leadType)) params.blog_lead_type = details.leadType;
    if (details.target && article('/blog/' + details.target + '/') === details.target) params.blog_target = details.target;
    if (places.has(details.place)) params.blog_place = details.place;
    if (actions.has(details.kind)) params.blog_action = details.kind;
    if (services.has(location.pathname)) params.blog_service = location.pathname.split('/')[2];
    if (services.has(details.service)) params.blog_service = details.service.split('/')[2];
  }
  if (!ready) { if (pending.length""")
edit('  loading = true;', '  attribution();\n  loading = true;')
edit('  granted = false;', '  forgetBlog();\n  granted = false;')
edit('  if (!choice) showChoice', '  window.addEventListener("pageshow", e => { if (e.persisted) { choice = loadChoice(); if (!choice?.analytics) disable(); else if (granted) attribution(); } });\n  if (!choice?.analytics) forgetBlog();\n  if (!choice) showChoice')
edit("  if (link.matches('.project-card .button'))", "  if (!blogPath(location.pathname) && link.matches('.project-card .button'))")
edit("function production() { return location.hostname === 'damvi.ru' && location.protocol === 'https:'; }", "function production() { return location.origin === 'https://damvi.ru'; }")
edit("  if (!granted || !ready || !production()) return;\n  const path", "  if (granted && choice?.expiresAt <= Date.now()) { disable(); return; }\n  if (!granted || !ready || !production()) return;\n  const path")
edit('    const placement =', '    if (granted) blogClick(target);\n    const placement =')
edit("  const path = new URL(safeAnalyticsUrl(location.href, false)).pathname;", "  attribution();\n  const path = new URL(safeAnalyticsUrl(location.href, false)).pathname;")
edit('title: document.title', "title: blogPath(path) ? 'DAMVI ' + path : document.title")
edit("  if (!granted || !production() || !EVENTS.has(name)) return;", """  if (granted && choice?.expiresAt <= Date.now()) { disable(); return; }
  if (!granted || !production() || !EVENTS.has(name)) return;""")
a+='\nconst blogRoutes = new Set('+json.dumps(routes)+');\nconst services = new Set('+json.dumps(services)+');\n'+(kit/'extension.js').read_text()
out.mkdir()
(out/'analytics.js').write_text(a)
(out/'blog-init.js').write_text("import { setupAnalytics } from './analytics.js';\nsetupAnalytics();\n")
for p in blog.rglob('*'):
    assert not p.is_symlink()
    if not p.is_file():continue
    dest=out/'blog'/p.relative_to(blog)
    dest.parent.mkdir(parents=True,exist_ok=True)
    if p.name=='index.html':
        h=p.read_text()
        assert h.count('</head>')==h.count('</footer>')==1 and 'setupAnalytics' not in h
        h=h.replace('</head>','<script type="module" src="/blog-init.js"></script></head>')
        h=h.replace('</footer>','<button type="button" class="button" data-analytics-settings>Настройки аналитики</button></footer>')
        dest.write_text(h)
    else:
        assert p.parent in (blog/'media',blog/'media/assets')
        assert p.suffix in {'.js','.svg','.css','.txt','.woff2'} and not p.name.startswith('.')
        shutil.copyfile(p,dest)
with (out/'blog/media/blog.css').open('a') as f: print((kit/'notice.css').read_text(), file=f)
