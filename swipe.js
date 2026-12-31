(() => {
  'use strict';
  const root = document.documentElement;
  const pages = ['index.html', 'about.html', 'about.html#priors', 'about.html#friends', 'principles.html'];
  const chapters = [...document.querySelectorAll('.about-chapter')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const marker = 'adina:paper-transition';
  const isAbout = n => n >= 1 && n <= 3;
  function position(url) {
    const path = url.pathname.split('/').pop().replace(/\.html$/, '');
    if (!path || path === 'index') return 0;
    if (path === 'principles') return 4;
    if (path !== 'about') return -1;
    const target = document.getElementById(url.hash.slice(1));
    if (target?.closest('#friends,.about-footnotes') || ['#friends','#note-universe'].includes(url.hash)) return 3;
    if (target?.closest('#priors') || url.hash === '#priors') return 2;
    return 1;
  }
  let current = position(location);
  if (current < 0) return;
  let lockedUntil = 0;
  function select(n) {
    if (chapters.length !== 3 || !isAbout(n)) return;
    root.dataset.chapter = chapters[n - 1].id;
    chapters.forEach((el, i) => el.classList.toggle('current-chapter', i === n - 1));
  }
  function entry() {
    try {
      const info = JSON.parse(sessionStorage.getItem(marker));
      sessionStorage.removeItem(marker);
      if (info && info.to === current && Date.now() - info.at < 5000) {
        root.dataset.slide = info.direction;
        lockedUntil = performance.now() + 520;
        if ('onpagereveal' in window) {
          addEventListener('pagereveal', e => {
            if (!e.viewTransition) fallback();
          }, {once:true});
        } else fallback();
      }
    } catch { /* Navigation also works without session storage. */ }
  }
  function fallback() {
    if (reduced.matches) return;
    root.classList.add('slide-fallback');
    setTimeout(() => root.classList.remove('slide-fallback'), 500);
  }
  select(current);
  entry();
  function chapter(n, url, push, direction) {
    const target = document.getElementById(url.hash.slice(1));
    const change = () => {
      if (push) history.pushState(null, '', url.href);
      current = n;
      select(n);
      window.scrollTo({ top: 0, behavior: 'instant' });
      if (target && !target.classList.contains('about-chapter')) {
        target.scrollIntoView({block:'nearest', behavior:'instant'});
        target.focus({preventScroll:true});
      } else {
        const heading = chapters[n - 1].querySelector('h1,h2');
        heading.tabIndex = -1;
        heading.focus({preventScroll:true, focusVisible:false});
      }
    };
    root.dataset.slide = direction;
    if (document.startViewTransition && !reduced.matches) document.startViewTransition(change);
    else { change(); fallback(); }
  }
  function go(n, horizontal = false, url = null) {
    if (n < 0 || n >= pages.length || n === current) return;
    const direction = horizontal ? (n > current ? 'left' : 'right') : (n > current ? 'down' : 'up');
    const dest = url || new URL(pages[n], location.href);
    lockedUntil = performance.now() + 500;
    if (isAbout(current) && isAbout(n)) {
      chapter(n, dest, true, direction);
    } else {
      try { sessionStorage.setItem(marker, JSON.stringify({direction, to:n, at:Date.now()})); } catch {}
      location.assign(dest.href);
    }
  }
  function restore() {
    const n = position(location);
    if (n !== current && isAbout(n) && chapters.length) {
      const direction = n > current ? 'down' : 'up';
      current = n;
      chapter(n, new URL(location.href), false, direction);
    }
  }
  addEventListener('popstate', restore);
  addEventListener('hashchange', restore);
  addEventListener('pageshow', e => {
    if (e.persisted) { lockedUntil = performance.now()+300; restore(); }
  });
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href]');
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target || a.hasAttribute('download')) return;
    const url = new URL(a.href);
    if (url.origin !== location.origin || url.search) return;
    const n = position(url);
    if (n < 0 || n === current) return;
    e.preventDefault();
    go(n, false, url);
  });
  function excluded(el) {
    return el.closest?.('input,textarea,select,[contenteditable="true"],dialog,.email-mini-player,.date-proof-panel') ||
      document.querySelector('dialog[open],.date-proof.open,.email-mini-player.open') || (window.visualViewport?.scale || 1) > 1.01;
  }
  function canScroll(sign) {
    const doc = document.scrollingElement;
    return sign < 0 ? doc.scrollTop > 2 : doc.scrollTop + doc.clientHeight < doc.scrollHeight - 2;
  }
  // Keep a whole trackpad gesture (including inertia) on one page.
  let last = -1000, spent = false, delta = 0, local = false;
  addEventListener('wheel', e => {
    if (e.ctrlKey || e.metaKey || excluded(e.target)) return;
    const horizontal = Math.abs(e.deltaX) > Math.abs(e.deltaY);
    const amount = (horizontal ? e.deltaX : e.deltaY) * [1, 16, innerHeight][e.deltaMode];
    if (!amount) return;
    const now = performance.now();
    if (now - last > 175) {
      spent = now < lockedUntil;
      local = !horizontal && canScroll(Math.sign(amount));
      delta = 0;
    }
    last = now;
    if (local && !spent) return;
    if (spent) { e.preventDefault(); return; }
    const next = current + Math.sign(amount);
    if (next < 0 || next >= pages.length) return;
    e.preventDefault();
    delta += amount;
    if (Math.abs(delta) >= 24) {
      spent = true;
      go(current + Math.sign(delta), horizontal);
    }
  }, {passive:false});
  let touch;
  addEventListener('touchstart', e => {
    touch = null;
    if (excluded(e.target) || e.touches.length !== 1) return;
    const {clientX:x, clientY:y} = e.touches[0];
    if (x < 18 || x > innerWidth-18) return;
    touch = {x,y,above:canScroll(-1),below:canScroll(1)};
  }, {passive:true});
  addEventListener('touchend', e => {
    if (!touch || e.touches.length) return;
    const {x,y,above,below} = touch;
    touch = null;
    const dx = x-e.changedTouches[0].clientX, dy = y-e.changedTouches[0].clientY;
    if (Math.abs(dx) > Math.max(44,Math.abs(dy)*1.15)) go(current+Math.sign(dx),true);
    else if (Math.abs(dy)>Math.max(48,Math.abs(dx)) && !(dy>0?below:above)) go(current+Math.sign(dy));
  }, {passive:true});
  addEventListener('touchcancel', () => touch = null);
  addEventListener('keydown', e => {
    if (e.defaultPrevented || e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || excluded(e.target)) return;
    const step = {ArrowLeft:-1,ArrowRight:1,PageUp:-1,PageDown:1,ArrowUp:-1,ArrowDown:1}[e.key];
    const across = e.key === 'ArrowLeft' || e.key === 'ArrowRight';
    if (!step || (!across && canScroll(step))) return;
    if (current+step >= 0 && current+step < pages.length) {
      e.preventDefault();
      go(current+step,across);
    }
  });
})();
