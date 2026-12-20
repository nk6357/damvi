(() => {
  'use strict';
  const form = document.getElementById('blog-search');
  const catalog = document.getElementById('blog-catalog');
  if (!form || !catalog) return;
  const scriptBase = document.currentScript.src;
  const base = new URL(catalog.dataset.root, document.baseURI);
  const filePreview = catalog.dataset.filePreview === 'true';
  const entry = new URL(filePreview ? 'index.html' : './', base);
  const field = form.querySelector('input');
  const reset = form.querySelector('.search-reset');
  const cards = catalog.querySelector('.cols');
  const heading = catalog.querySelector('.catalog-heading');
  const status = catalog.querySelector('.catalog-status');
  const pageBox = catalog.querySelector('.pagination-box');
  const original = [cards.innerHTML, heading.textContent, status.textContent, pageBox.innerHTML];
  const currentIsRoot = location.pathname === entry.pathname;
  const files = new Map();
  const sortedTerms = new WeakMap();
  let run = 0;

  function loadIndex(name, symbol) {
    if (!files.has(name)) files.set(name,new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = new URL(name, scriptBase).href;
      script.referrerPolicy = 'no-referrer';
      script.onload = () => window[symbol] ? resolve(window[symbol]) : reject(Error('Неверный индекс'));
      script.onerror = () => reject(Error('Индекс не загрузился'));
      document.head.append(script);
    }).catch(error => { files.delete(name); throw error; }));
    return files.get(name);
  }

  function prefix(dict, word) {
    let keys=sortedTerms.get(dict);
    if(!keys){keys=Object.keys(dict).sort();sortedTerms.set(dict,keys);}
    let lo=0;
    let hi=keys.length;
    while(lo<hi){const mid=(lo+hi)>>1;if(keys[mid]<word) lo=mid+1; else hi=mid;}
    const found=[];
    for(let i=lo; i<keys.length && i<lo+24 && keys[i].startsWith(word); i++) found.push(keys[i]);
    return found;
  }

  function words(value) {
    return value.normalize('NFKC').toLowerCase().replace(/ё/g, 'е').match(/[\p{L}\p{N}]+/gu) || [];
  }

  function relatedTerms(word, endings) {
    const suffix = /^[а-я]{5,}$/.test(word) && endings.find(end => word.endsWith(end) && word.length-end.length>=4);
    return suffix ? [word, word.slice(0, -suffix.length)] : [word];
  }

  function matches(index, query, content) {
    const wordsAll=words(query);
    const phrase=wordsAll.join(' ');
    const stop=new Set(index.stop);
    const terms=[...new Set(wordsAll.filter(word=>!stop.has(word)))];
    if(!phrase) return {ids:[],strong:true};
    if(!terms.length) return {ids:index.docs.flatMap((doc,id)=>words(doc[1]).join(' ')===phrase?[id]:[]),strong:true};
    const scores=new Map();
    const has=(dict,key)=>Object.prototype.hasOwnProperty.call(dict,key);
    const scan=(dict,current,word,alternatives,isBody)=>{
      const found=word.length>=4 && !alternatives.some(t=>has(dict,t)) ? [...alternatives,...prefix(dict,word)] : alternatives;
      for(const token of found){
        if(!has(dict,token)) continue;
        for(const v of dict[token]){
          const id=isBody?v:v>>3;
          current.set(id,(current.get(id)||0)|(isBody?1:v&7));
        }
      }
    };
    for(const word of terms){
      const alternatives=relatedTerms(word,index.endings);
      const hit=new Map();
      scan(index.terms,hit,word,alternatives,false);
      if(content) scan(content,hit,word,alternatives,true);
      for(const [id,feature] of hit){
        const score=scores.get(id)||[0,0,0,0,0];
        score[0]++;
        score[1]+=(feature&4)!==0;
        score[2]+=(feature&2)!==0;
        score[3]+=(feature&1)!==0;
        score[4]+=(feature&6)!==0;
        scores.set(id,score);
      }
    }
    let strong=false;
    const eligible=[];
    for(const [id,score] of scores){
      const title=words(index.docs[id][1]).join(' ');
      const tier=title===phrase ? 5 : (` ${title} `).includes(` ${phrase} `) ? 4 : score[1]===terms.length ? 3 : score[1]>=Math.ceil(terms.length/2)&&score[1]>0 ? 2 : score[2]>0 ? 1 : 0;
      if(tier>=3 || score[4]===terms.length) strong=true;
      if(tier>=3 || score[0]>=Math.ceil(terms.length/2)) eligible.push([id,tier,...score]);
    }
    eligible.sort((a,b)=>b[1]-a[1]||b[2]-a[2]||b[3]-a[3]||b[4]-a[4]||b[5]-a[5]||a[0]-b[0]);
    return {ids:eligible.map(result=>result[0]),strong};
  }

  function searchURL(query, page) {
    const url = new URL(entry.href);
    const params = new URLSearchParams();
    if(query) params.set('q',query);
    if(query && page>1) params.set('p',String(page));
    url.hash=params.toString();
    return url;
  }

  function readState() {
    const params = new URLSearchParams(location.hash.slice(1));
    const query=(params.get('q')||'').trim().slice(0,120);
    const number=Number(params.get('p'));
    return [query,Number.isSafeInteger(number) && number>0 ? number : 1];
  }

  function articleURL(slug) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return base.href;
    return new URL(`${slug}/${filePreview?'index.html':''}`,base).href;
  }

  function elt(tag, className='', text='') {
    const e=document.createElement(tag);
    if(className) e.className=className;
    if(text) e.textContent=text;
    return e;
  }

  function resultCard(doc) {
    const [slug,title,summary,topic]=doc;
    const card=elt('article','card project-card');
    const h=elt('h3','direction-title');
    const a=elt('a','',title);
    const link=elt('a','button button-red more','Читать разбор');
    a.href=link.href=articleURL(slug);
    link.setAttribute('aria-label','Читать: '+title);
    h.append(a);
    card.append(elt('p','project-type',topic),h,elt('p','project-description',summary),link);
    return card;
  }

  function pageLinks(query, current, last) {
    if(last<2) return [];
    const visible=[...new Set([1,last,...Array.from({length:5},(_,i)=>current+i-2).filter(n=>n>0&&n<=last)])].sort((a,b)=>a-b);
    const nav=elt('nav','pagination');
    nav.setAttribute('aria-label','Страницы результатов поиска');
    for(let i=0;i<visible.length;i++) {
      const p=visible[i];
      if(i && p-visible[i-1]>1) {
        if(p-visible[i-1]===2) nav.append(pageLink(query,p-1,current));
        else {const gap=elt('span','ellipsis','…');gap.setAttribute('aria-hidden','true');nav.append(gap);}
      }
      nav.append(pageLink(query,p,current));
    }
    return [nav];
  }

  function pageLink(query,page,current) {
    const node=elt(page===current?'span':'a','button page-number'+(page===current?' button-red active':''),String(page));
    node.setAttribute('aria-label','Страница '+page);
    if(page===current) node.setAttribute('aria-current','page');
    else {node.href=searchURL(query,page).href;node.dataset.page=String(page);}
    return node;
  }

  async function render(query, wantedPage, scroll=false) {
    const turn=++run;
    field.value=query;
    reset.hidden=!query;
    if (!query) {
      cards.innerHTML=original[0];heading.textContent=original[1];status.textContent=original[2];pageBox.innerHTML=original[3];
      catalog.removeAttribute('aria-busy');
      return;
    }
    heading.textContent='Результаты поиска';
    if(!words(query).some(word=>word.length>=2)){
      status.textContent='Введите хотя бы два символа';
      cards.replaceChildren();pageBox.replaceChildren();catalog.removeAttribute('aria-busy');
      return;
    }
    status.textContent='Ищем статьи…';
    catalog.setAttribute('aria-busy','true');
    try {
      const index=await loadIndex('search-index.js?v=price-20261220','DamviBlogIndex');
      if(turn!==run) return;
      let matched=matches(index,query);
      if(!matched.strong){
        const content=await loadIndex('search-content.js','DamviBlogContent');
        if(turn!==run) return;
        matched=matches(index,query,content);
      }
      const results=matched.ids;
      const last=Math.max(1,Math.ceil(results.length/index.pageSize));
      const page=Math.min(wantedPage,last);
      if(currentIsRoot && page!==wantedPage) history.replaceState(null,'',searchURL(query,page));
      if(results.length) {
        status.textContent=`Найдено: ${results.length}${last>1?' · Страница '+page+' из '+last:''}`;
        cards.replaceChildren(...results.slice((page-1)*index.pageSize,page*index.pageSize).map(id=>resultCard(index.docs[id])));
      } else {
        status.textContent='Совпадений нет';
        cards.replaceChildren(elt('p','empty','Ничего не нашли. Попробуйте сократить запрос или ввести название услуги.'));
      }
      pageBox.replaceChildren(...pageLinks(query,page,last));
    } catch (e) {
      if(turn!==run) return;
      status.textContent='Не удалось загрузить поиск. Можно открыть статьи из списка ниже или попробовать ещё раз.';
      cards.innerHTML=original[0];pageBox.innerHTML=original[3];
    } finally {
      if(turn===run) {
        catalog.removeAttribute('aria-busy');
        if(scroll==='form') form.scrollIntoView({block:'start'});
        if(scroll==='results'){heading.focus({preventScroll:true});heading.scrollIntoView({block:'start'});}
      }
    }
  }

  function navigate(query,page,scroll=false) {
    const url=searchURL(query,page);
    if(!currentIsRoot) {location.assign(url);return;}
    if(url.href!==location.href) history.pushState(null,'',url);
    render(query,page,scroll);
  }

  form.addEventListener('submit', event=>{event.preventDefault();navigate(field.value.trim(),1,'form');});
  reset.addEventListener('click',()=>{navigate('',1);field.focus();});
  window.addEventListener('popstate',()=>{render(...readState());});
  pageBox.addEventListener('click',event=>{
    const a=event.target.closest('a[data-page]');
    if(!a || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button!==0) return;
    event.preventDefault();navigate(readState()[0],Number(a.dataset.page),'results');
  });
  form.hidden=false;
  if(readState()[0]) render(...readState());
})();
