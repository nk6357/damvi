(() => {
  const nav = document.getElementById('site-nav');
  const toggle = nav.querySelector('.nav-toggle');
  function setOpen(open) {
    nav.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
    document.body.classList.toggle('menu-open', open);
  }
  toggle.addEventListener('click', () => setOpen(!nav.classList.contains('is-open')));
  nav.querySelectorAll('a').forEach(link => link.addEventListener('click', () => setOpen(false)));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && nav.classList.contains('is-open')) {
      setOpen(false);
      toggle.focus();
    }
  });
  const narrow = window.matchMedia('(max-width: 860px)');
  const resize = event => { if (!event.matches) setOpen(false); };
  if (narrow.addEventListener) narrow.addEventListener('change', resize);
  else narrow.addListener(resize);
  nav.querySelector('.button-shine').classList.add('is-shine-visible');
})();
