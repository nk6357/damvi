// Injected inside the existing analytics module, sharing its consent and queue.
const entryKey = 'damvi-blog-entry-v1';
const idle = 30 * 60 * 1000;
function forgetBlog() {
  try {
    sessionStorage.removeItem(entryKey);
  } catch {}
}
function blogPath(path) {
  return blogRoutes.has(path) ? path : blogRoutes.has(path + '/') ? path + '/' : '';
}
function article(path) {
  const route = blogPath(path);
  return /^\/blog\/[^/]+\/$/.test(route) ? route.split('/')[2] : '';
}
function attribution() {
  if (!production() || !granted || !choice?.analytics || choice.expiresAt <= Date.now()) return;
  try {
    const now = Date.now();
    const path = blogPath(location.pathname);
    let record = JSON.parse(sessionStorage.getItem(entryKey) || 'null');
    if (
      !record ||
      record.choice !== choice.decidedAt ||
      !(record.at <= now && now - record.at < idle) ||
      (record.first !== 'catalog' && article('/blog/' + record.first + '/') !== record.first)
    ) {
      forgetBlog();
      if (!path) return;
      record = { first: article(path) || 'catalog', choice: choice.decidedAt };
    }
    const currentArticle = article(path);
    record.firstArticle = article('/blog/' + record.firstArticle + '/') || (record.first !== 'catalog' ? record.first : '') || currentArticle;
    record.source = currentArticle || article('/blog/' + record.source + '/');
    record.at = now;
    sessionStorage.setItem(entryKey, JSON.stringify(record));
    return record;
  } catch {
    return;
  }
}
const places = new Set(['catalog', 'search', 'related', 'article', 'service']);
const actions = new Set([
  'header_form',
  'primary_form',
  'form',
  'telegram',
  'phone',
  'email',
  'service',
  'back',
  'menu',
  'read',
  'title',
  'home',
  'projects',
  'services',
  'blog',
  'footer_form',
  'callback_open',
  'callback_footer',
  'article_telegram',
]);
function blogClick(target) {
  try {
    const path = location.pathname;
    const from = article(path);
    const place = from ? 'article' : services.has(path) ? 'service' : '';
    if (target.matches('.nav-toggle') && place) {
      sendGoal('blog_action_click', { place, kind: 'menu' });
      return;
    }
    if (target.matches('button[data-request-callback]')) {
      sendGoal('blog_action_click', { place: place || (blogPath(path) ? 'catalog' : ''), kind: target.dataset.requestCallback === 'footer' ? 'callback_footer' : 'callback_open' });
      return;
    }
    if (!target.matches('a[href]')) return;
    const url = new URL(target.href);
    const local = url.origin === location.origin;
    const to = local && article(url.pathname);
    if (to && blogPath(path)) {
      const search = new URLSearchParams(location.hash.slice(1)).has('q');
      sendGoal('blog_article_open', {
        place: from ? 'related' : search ? 'search' : 'catalog',
        kind: target.matches('.more') ? 'read' : 'title',
        target: to,
      });
      return;
    }
    if (!place) return;
    let kind;
    if (url.protocol === 'tel:') kind = 'phone';
    else if (url.protocol === 'mailto:') kind = 'email';
    else if (url.origin === 'https://t.me' && url.pathname === '/nk6357') kind = target.hasAttribute('data-blog-telegram') ? 'article_telegram' : 'telegram';
    else if (!local) return;
    else if (target.matches('.button-back')) kind = 'back';
    else if (url.hash === '#contact-form') {
      kind = target.matches('.nav-cta')
        ? 'header_form'
        : target.matches('.primary')
          ? 'primary_form'
          : target.closest('footer')
            ? 'footer_form'
            : 'form';
    } else if (services.has(url.pathname)) kind = 'service';
    else if (url.hash === '#services') kind = 'services';
    else if (url.pathname === '/projects') kind = 'projects';
    else if (url.pathname === '/blog/') kind = 'blog';
    else if (url.pathname === '/' && !url.hash) kind = 'home';
    if (kind) sendGoal('blog_action_click', { place, kind, service: local ? url.pathname : '' });
  } catch {
    /* A tracking failure must never interrupt navigation. */
  }
}
