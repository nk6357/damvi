const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const overlay=process.argv[2], fixture=process.argv[3], fallback=process.argv[4];
const sample='/blog/pochemu-teryayutsya-zayavki-na-bankety/';
const second='/blog/kak-soglasovat-proizvodstvennuyu-ekskursiyu/';
const checks=[];
(async()=>{
const browser=await chromium.launch({executablePath:process.env.DAMVI_CHROMIUM||'/tmp/chromium', args:['--no-sandbox']});
for (const [width,height] of [[1440,900],[768,1024],[390,844],[320,570]]) {
const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce'});
const page=await context.newPage();
let posted=[], errors=[];
page.on('pageerror', e=>errors.push(e.message));
let reject=true;
await context.route('**/*',async r=>{
  const u=new URL(r.request().url()), uri=u.pathname;
  if(u.hostname==='mc.yandex.ru') {
    if(uri.includes('tag.js')) return r.fulfill({contentType:'text/javascript',body:'window.tags=[];window.ym=(...a)=>window.tags.push(a);'});
    return r.abort();
  }
  if(u.origin!=='https://damvi.ru') return r.abort();
  if(uri==='/api/contact.php'){posted.push(r.request().postDataJSON());return r.fulfill({status:reject?422:200, json:reject?{ok:false,errors:{phone:'Проверка отклонения'}}:{ok:true}});}
  const rel=uri==='/'?'index.html':uri.endsWith('/')?uri.slice(1)+'index.html':uri.includes('.')?uri.slice(1):'_pages'+uri+'.html';
  for(const d of [overlay,fixture,fallback]) {
     const f=path.join(d,rel);
     try { await fs.access(f); if(!(await fs.stat(f)).isFile())continue;return r.fulfill({path:f}); } catch {}
  }
  return r.fulfill({status:404,body:'missing'});
});
await page.goto('https://damvi.ru'+sample);
assert.equal(await page.locator('a[data-blog-telegram]').count(),1);
const url=new URL(await page.locator('a[data-blog-telegram]').getAttribute('href'));
assert.equal(url.origin,'https://t.me');
assert.equal(url.pathname,'/nk6357');
assert.match(url.searchParams.get('text'),/ресторан теряет заявки на банкеты/);
const footer=page.locator('footer address');
await footer.locator('button[data-request-callback="footer"]').waitFor();
assert.equal(await footer.locator('a[href="mailto:office@damvi.ru"]').count(),1);
assert.equal(await footer.locator('a[href="https://t.me/nk6357"]').count(),1);
assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
assert.equal(await page.evaluate(()=>window.tags),undefined);
const tgButton=await page.locator('[data-blog-telegram]').boundingBox();
const callbackButton=await page.locator('[data-request-callback="article"]').boundingBox();
assert.equal(tgButton.width,callbackButton.width);
assert.equal(tgButton.height,callbackButton.height);
await page.locator('[data-request-callback="article"]').click();
const firstDialog=page.getByRole('dialog',{name:'Заказать звонок'});
assert.equal(await firstDialog.locator('input[name=source], input[name=page]').count(),0);
for(const source of ['article','footer']) {
  if(source==='footer') await page.locator('footer [data-request-callback="footer"]').click();
  await firstDialog.getByLabel('Имя',{exact:true}).fill('Тест');
  await firstDialog.getByLabel('Номер телефона',{exact:true}).focus();
  await firstDialog.getByLabel('Номер телефона',{exact:true}).fill('89990000000');
  await firstDialog.getByRole('checkbox').check();
  await firstDialog.getByRole('button',{name:'Заказать звонок'}).click();
  await firstDialog.getByText('Проверка отклонения').waitFor();
  assert.equal(posted.at(-1).source,source);
  assert.equal(posted.at(-1).page,sample);
  await page.keyboard.press('Escape');
}
posted.length=0;
await page.locator('[data-analytics-accept]').click();
await page.waitForFunction(()=>window.tags?.some(x=>x[1]==='hit'));
await page.locator('[data-blog-telegram]').focus();
await page.locator('[data-blog-telegram]').evaluate(e=>e.addEventListener('click', x=>x.preventDefault(),{once:true}));
await page.locator('[data-blog-telegram]').click();
assert.ok((await page.evaluate(()=>window.tags)).some(x=>x[2]==='blog_action_click'&&x[3].blog_action==='article_telegram'));
await page.goto('https://damvi.ru'+second);
await page.waitForFunction(()=>window.tags?.some(x=>x[1]==='hit'));
if(width===1440 || width===390) {
  async function blankCard() {
    const card=page.locator('.card.project-card').first();
    await card.waitFor();
    await card.scrollIntoViewIfNeeded();
    const href=await card.locator('a.more').evaluate(e=>e.href);
    const pos=await card.boundingBox();
    assert.ok(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.matches('a.more'),{x:pos.x+12,y:pos.y+28}));
    await page.mouse.click(pos.x+12,pos.y+28);
    await page.waitForURL(href);
    assert.ok(await page.locator('#article-title').count());
  }
  await page.goto('https://damvi.ru/blog/');
  await blankCard();
  await page.goto('https://damvi.ru/blog/page/2/');
  await blankCard();
  await page.goto('https://damvi.ru/blog/');
  await page.locator('#blog-query').fill('доставка');
  await page.locator('#blog-query').press('Enter');
  await page.waitForFunction(()=>location.hash.includes('q=')&&!document.querySelector('#blog-catalog').hasAttribute('aria-busy'));
  const resultCard=page.locator('.card.project-card').first();
  await resultCard.scrollIntoViewIfNeeded();
  const searchUrl=page.url();
  const beforeY=await page.evaluate(()=>scrollY);
  await blankCard();
  await page.locator('.service-back .button-back').click();
  await page.waitForURL(searchUrl);
  await page.waitForFunction(y=>Math.abs(window.scrollY-y)<=1,beforeY);
  assert.match(page.url(),/#q=/);
  await page.evaluate(()=>sessionStorage.removeItem('damvi-blog-entry-v1'));
  await page.goto('https://damvi.ru'+sample);
  await page.waitForFunction(()=>window.tags?.some(x=>x[1]==='hit'));
  await page.goto('https://damvi.ru'+second);
}
await page.goto('https://damvi.ru/services/geo');
for(const q of await page.locator('details.service-faq-item > summary').all()) {
  await q.scrollIntoViewIfNeeded();
  const box=await q.boundingBox();
  await q.click({position:{x:box.width-10,y:6}});
  assert.equal(await q.evaluate(el=>el.parentElement.open),true);
  await q.press('Enter');
  assert.equal(await q.evaluate(el=>el.parentElement.open),false);
}

await page.waitForFunction(()=>window.tags?.some(x=>x[1]==='hit'));
const trigger=page.locator('button[data-request-callback="geo"]');
await trigger.click();
const dialog=page.getByRole('dialog',{name:'Заказать звонок'});
await dialog.waitFor();
assert.ok(await dialog.evaluate(e=>e.matches(':modal')));
const nm=dialog.getByLabel('Имя',{exact:true});
assert.equal(await nm.getAttribute('maxlength'),'15');
await nm.fill('Александр-Павелб');
assert.equal((await nm.inputValue()).length,15);
await nm.focus();
await page.waitForFunction(()=>getComputedStyle(document.querySelector('.callback-form'),'::before').opacity==='1');
assert.match(await dialog.locator('button[type=submit]').getAttribute('class'),/button-shine/);
await dialog.getByLabel('Номер телефона',{exact:true}).focus();
await page.waitForFunction(()=>getComputedStyle(document.querySelector('.callback-form'),'::after').opacity==='1');
await nm.fill('');

assert.equal(await dialog.locator('input:not([aria-hidden=true])').count(),3);
const dimensions=await dialog.boundingBox();
assert.ok(dimensions.x>=8&&dimensions.x+dimensions.width<=width-8&&dimensions.y>=0&&dimensions.height<height);
assert.match(await dialog.evaluate(e=>getComputedStyle(e,'::backdrop').backdropFilter),/blur/);
const send=dialog.getByRole('button',{name:'Заказать звонок'});
await send.click();
assert.equal(posted.length,0);
await dialog.getByLabel('Имя',{exact:true}).fill('Тест');
await dialog.getByLabel('Номер телефона',{exact:true}).focus();
await dialog.getByLabel('Номер телефона',{exact:true}).fill('89990000000');
assert.equal(await dialog.getByLabel('Номер телефона',{exact:true}).inputValue(),'+7 (999) 000-00-00');
await dialog.getByRole('checkbox').check();
await send.click();
await dialog.getByText('Проверка отклонения').waitFor();
assert.equal(posted.length,1);
assert.ok(!(await page.evaluate(()=>window.tags)).some(x=>x[2]==='lead_success'));
reject=false;
await send.click();
await dialog.getByText('Звонок заказан').waitFor();
assert.equal(posted.length,2);
assert.equal(posted[1].type,'callback');
assert.equal(posted[1].service,'geo');
const leads=(await page.evaluate(()=>window.tags)).filter(x=>x[2]==='blog_lead_success');
assert.equal(leads.length,1);
assert.equal(leads[0][3].blog_first_article,sample.split('/')[2]);
assert.equal(leads[0][3].blog_source,second.split('/')[2]);
assert.equal(leads[0][3].blog_lead_type,'callback');
assert.ok(!JSON.stringify(leads).includes('999')&&!JSON.stringify(leads).includes('Тест'));
await page.keyboard.press('Escape');
assert.ok(await trigger.evaluate(e=>document.activeElement===e));
await page.goto('https://damvi.ru/projects');
await page.locator('.projects-heading').waitFor();
assert.equal(await page.locator('.projects-heading h2').count(),1);
assert.ok(await page.locator('.project-card').count()>0);
assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
assert.deepEqual(errors,[]);
checks.push(width);
await context.close();
}
console.log('Viewport passed:',checks.join(', '),'; CTA, modal, validation, attribution, footer, projects');
await browser.close();
})().catch(err=>{console.error(err);process.exit(1);});
