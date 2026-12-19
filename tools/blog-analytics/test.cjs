const { chromium } = require('playwright-core'),
  fs = require('fs'),
  assert = require('node:assert/strict');
const root = 'https://damvi.ru/',
  slug = 'nuzhen-li-sayt-deteyling-studii',
  entry = root + 'blog/' + slug + '/';
(async () => {
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--host-resolver-rules=MAP * ~NOTFOUND'],
  });
  try {
    // A granted choice on a non-production origin must never start the counter.
    {
      const ctx = await browser.newContext({ serviceWorkers: 'block' });
      const p = await ctx.newPage();
      const requests = [];
      await ctx.route('**/*', (r) => {
        const path = new URL(r.request().url()).pathname;
        if (path === '/damvi/blog/')
          return r.fulfill({
            contentType: 'text/html',
            body: '<script type="module" src="/blog-init.js"></script>',
          });
        if (path === '/blog-init.js' || path === '/analytics.js')
          return r.fulfill({ path: 'staging' + path });
        requests.push(path);
        return r.abort();
      });
      await ctx.addInitScript(() =>
        localStorage.setItem(
          'damvi-analytics-consent-v1',
          JSON.stringify({ version: 1, analytics: true, expiresAt: Date.now() + 60000 }),
        ),
      );
      await p.goto('https://nk6357.github.io/damvi/blog/');
      assert.deepEqual(requests, []);
      assert.equal(await p.evaluate(() => typeof window.ym), 'undefined');
      console.log('Pages guard OK');
      await ctx.close();
    }
    for (const mode of [
      'none',
      'decline',
      'direct',
      'related',
      'homepageOff',
      'service',
      'revoked',
      'search',
      'catalog',
      'expired',
    ]) {
      const ctx = await browser.newContext({
        serviceWorkers: 'block',
        viewport: { width: mode === 'service' ? 1366 : 390, height: 844 },
      });
      const log = [],
        errors = [];
      let calls = 0,
        tags = 0;
      await ctx.exposeFunction('record', (args) => log.push(args));
      await ctx.addInitScript(() => {
        window.ym = (...a) => {
          if (a[1] === 'hit') window.hitReady = true;
          return window.record(a);
        };
      });
      await ctx.route('**/*', async (r) => {
        const req = r.request(),
          u = new URL(req.url()),
          path = u.pathname;
        if (u.hostname === 'mc.yandex.ru' && path === '/metrika/tag.js') {
          tags++;
          return r.fulfill({ contentType: 'text/javascript', body: '/* stub */' });
        }
        if (u.origin !== 'https://damvi.ru') return r.abort();
        if (req.method() === 'POST' && path === '/api/contact.php') {
          calls++;
          return r.fulfill({ status: calls === 1 ? 500 : 200, json: { ok: calls !== 2 } });
        }
        const file =
          {
            '/': 'home.html',
            '/services/geo': 'geo.html',
            '/app.js': 'live.js',
            '/analytics.js': 'staging/analytics.js',
            '/blog-init.js': 'staging/blog-init.js',
          }[path] ||
          (path.startsWith('/blog/')
            ? 'staging' + path + (path.endsWith('/') ? 'index.html' : '')
            : path.slice(1));
        if (
          (file.startsWith('staging/blog/') ||
            /^(home.html|geo.html|live.js|styles.css|staging\/analytics.js|staging\/blog-init.js|legal-documents.js|other-services.js|search-content.js|seo.js|service-search-content.js)$/.test(
              file,
            )) &&
          !file.includes('..') &&
          fs.existsSync(file) &&
          fs.statSync(file).isFile()
        )
          return r.fulfill({ path: file });
        return r.abort();
      });
      const p = await ctx.newPage();
      p.setDefaultTimeout(3500);
      p.on('pageerror', (e) => errors.push(e.message));
      const goals = (n) => log.filter((a) => a[1] === 'reachGoal' && a[2] === n);
      const off = ['none', 'decline', 'homepageOff'].includes(mode);
      await p.goto(
        ['direct', 'homepageOff'].includes(mode)
          ? root
          : mode === 'catalog'
            ? root + 'blog/'
            : entry + '?q=PRIVATE#q=PRIVATE',
      );
      await p.waitForSelector('[data-analytics-accept]');
      assert.equal(tags, 0);
      assert.equal(log.length, 0);
      assert.equal(await p.evaluate(() => sessionStorage.length), 0);
      if (!['none', 'homepageOff'].includes(mode))
        await p.click(mode === 'decline' ? '[data-analytics-decline]' : '[data-analytics-accept]');
      if (!off) await p.waitForFunction(() => window.hitReady);
      if (mode === 'catalog') {
        await p.locator('.project-card a').first().click();
        await p.waitForURL(entry);
      }
      if (mode === 'search') {
        await p.goto(root + 'blog/');
        await p.fill('#blog-query', 'PRIVATE');
        await p.press('#blog-query', 'Enter');
        await p.waitForTimeout(300);
        await p.fill('#blog-query', 'детейлинг');
        await p.press('#blog-query', 'Enter');
        await p.locator('.project-card a.more[href*="deteyling"]').first().click();
        await p.waitForURL(entry);
      }
      if (mode === 'related') {
        await p.locator('a[href*="zapis-v-avtoservis"]').first().click();
        await p.waitForURL('**/zapis-v-avtoservis-bez-dozvona/');
      }
      if (mode === 'revoked') {
        await p.click('[data-analytics-settings]');
        await p.click('[data-analytics-decline]');
        assert.equal(await p.evaluate(() => sessionStorage.getItem('damvi-blog-entry-v1')), null);
      }
      if (mode === 'expired') {
        await p.goto(root);
        await p.evaluate(() => {
          const k = 'damvi-blog-entry-v1';
          const x = JSON.parse(sessionStorage[k]);
          x.at -= 1900000;
          sessionStorage[k] = JSON.stringify(x);
        });
      }
      if (mode === 'service') {
        await p.click('a[href="https://damvi.ru/services/geo"]');
        await p.waitForURL(root + 'services/geo');
        await p
          .locator('a[href^="https://t.me/"]')
          .first()
          .evaluate((a) => {
            a.addEventListener('click', (e) => e.preventDefault(), { once: true });
            a.click();
          });
        await p.locator('a[href="/#contact-form"].button').first().click();
      } else if (!['direct', 'expired', 'homepageOff'].includes(mode)) {
        await p
          .locator('a[href="https://damvi.ru/#contact-form"]')
          .last()
          .evaluate((a) => a.click());
      }
      await p.waitForSelector('#contact-form');
      await p.fill('#problem', 'PRIVATE');
      await p.fill('#contact', 'private@example.org');
      await p.fill('#phone', '+79990000000');
      await p.locator('#consent').evaluate((c) => c.click());
      for (let n = 1; n <= 3; n++) {
        const response = p.waitForResponse('**/api/contact.php');
        await p.locator('#contact-form').evaluate((f) => {
          f.requestSubmit();
          f.requestSubmit();
        });
        await response;
        await p.waitForSelector(n === 3 ? '.form-confirmation' : '#form-status.is-error');
        await p.waitForTimeout(60);
        const success = Number(n === 3 && !off && mode !== 'revoked');
        assert.equal(goals('lead_success').length, success, mode);
        assert.equal(
          goals('blog_lead_success').length,
          ['direct', 'expired'].includes(mode) ? 0 : success,
          mode,
        );
      }
      assert.equal(calls, 3);
      assert.deepEqual(errors, []);
      if (off) {
        assert.equal(tags, 0);
        assert.equal(log.length, 0);
      }
      assert.equal(goals('project_open').length, 0);
      if (mode === 'service')
        assert.equal(log.filter((a) => a[1] === 'hit' && a[2] === entry).length, 1);
      const actions = goals('blog_action_click').map((a) => a[3].blog_place + '/' + a[3].blog_action);
      assert.deepEqual(
        actions,
        mode === 'service'
          ? ['article/service', 'service/telegram', 'service/form']
          : ['search', 'catalog', 'related'].includes(mode)
            ? ['article/footer_form']
            : [],
        mode,
      );
      const opens = goals('blog_article_open').map((a) => a[3]);
      assert.deepEqual(
        opens.map((o) => o.blog_place),
        ['search', 'catalog', 'related'].includes(mode) ? [mode] : [],
      );
      if (opens.length)
        assert.equal(opens[0].blog_target, mode === 'related' ? 'zapis-v-avtoservis-bez-dozvona' : slug);
      if (mode === 'related')
        assert.equal(goals('blog_lead_success')[0][3].blog_source, 'zapis-v-avtoservis-bez-dozvona');
      if (mode === 'service') assert.equal(goals('blog_lead_success')[0][3].blog_source, slug);
      for (const a of log) {
        assert.equal(a[0], 114751003);
        assert(!/PRIVATE|детейлинг|example\.org|9990000000|#q=|\?q=/i.test(JSON.stringify(a)));
        if (a[1] === 'reachGoal' && a[2].startsWith('blog_'))
          assert.equal(a[3].blog_entry, mode === 'catalog' ? 'catalog' : slug);
      }
      if (!off && mode !== 'direct') assert(log.some((a) => a[1] === 'hit' && a[2] === entry));
      console.log(mode, 'OK');
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
})();
