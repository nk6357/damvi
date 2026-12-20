// Functional navigation only. No analytics, cross-site referrer, or personal data.
const pendingKey = 'damvi-blog-pending-v1';
const restoreKey = 'damvi-blog-restore-v1';
const articlePattern = /^\/[a-z0-9-]+\/(?:index\.html)?$/;
const blogPattern = /^\/(?:index\.html|page\/\d+\/(?:index\.html)?|[a-z0-9-]+\/(?:index\.html)?)?$/;
let initialized = false;

export function setupBlogReturn(base = '/blog') {
  if (initialized) return;
  initialized = true;
  const scoped = url => url.origin === location.origin && url.pathname.startsWith(base + '/')
    ? url.pathname.slice(base.length) : '';
  const slug = url => {
    const route = scoped(url);
    return articlePattern.test(route) ? route.split('/')[1] : '';
  };
  const read = key => { try { return JSON.parse(sessionStorage.getItem(key) || 'null'); } catch { return null; } };
  const clear = key => { try { sessionStorage.removeItem(key); } catch {} };
  const save = (key, value) => { try { sessionStorage.setItem(key, JSON.stringify(value)); } catch {} };
  const now = new URL(location.href);
  if (!blogPattern.test(scoped(now))) return;
  const previous = read(pendingKey);
  if (previous) {
    clear(pendingKey);
    try {
      const ref = new URL(document.referrer);
      const from = new URL(previous.url);
      if (previous.target === slug(now) && Date.now() - previous.at < 120000 &&
          ref.origin === from.origin && ref.pathname === from.pathname && blogPattern.test(scoped(from))) {
        history.replaceState({ ...history.state, damviBlogBack: previous }, '');
      }
    } catch {}
  }

  document.addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    if (!link || event.defaultPrevented || event.button !== 0 || event.altKey || event.ctrlKey ||
        event.metaKey || event.shiftKey || link.target === '_blank' || link.hasAttribute('download')) return;
    if (link.matches('.service-back .button-back') && slug(new URL(location.href))) {
      const back = history.state?.damviBlogBack;
      if (!back || back.target !== slug(new URL(location.href)) || history.length < 2) return;
      try {
        if (!blogPattern.test(scoped(new URL(back.url)))) return;
      } catch { return; }
      event.preventDefault();
      save(restoreKey, {...back, at: Date.now()});
      history.back();
      return;
    }
    const target = slug(new URL(link.href));
    if (target && target !== slug(new URL(location.href)) &&
        link.closest('.card, .related-services, .article')) {
      save(pendingKey, { target, url: location.href, x: scrollX, y: scrollY, at: Date.now() });
    }
  });

  function restore() {
    const state = read(restoreKey);
    if (!state || state.url !== location.href || Date.now() - state.at >= 30000) return;
    clear(restoreKey);
    const start = performance.now();
    const settle = () => {
      const form = document.getElementById('blog-catalog');
      if (form?.hasAttribute('aria-busy') && performance.now() - start < 3000) {
        requestAnimationFrame(settle);
        return;
      }
      window.scrollTo({left: state.x, top: state.y, behavior: 'instant'});
    };
    (document.fonts?.ready || Promise.resolve()).then(() => requestAnimationFrame(() => requestAnimationFrame(settle)));
  }
  window.addEventListener('pageshow', restore);
  restore();
}
