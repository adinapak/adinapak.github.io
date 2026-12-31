(() => {
  'use strict';
  const main = document.querySelector('.about-page main');
  const pager = document.querySelector('.chapter-pager');
  if (!main || !pager) return;
  const sections = [...main.querySelectorAll('.about-chapter')];
  const previousLink = pager.querySelector('[rel="prev"]');
  const nextLink = pager.querySelector('[rel="next"]');
  if (sections.length !== 3 || !previousLink || !nextLink) return;
  const adjacent = (index, step) => (index + step + sections.length) % sections.length;
  function destination(link, index, direction) {
    const id = sections[index].id;
    link.hash = id;
    link.querySelector('em').textContent = id;
    link.setAttribute('aria-label', direction + ' section, ' + id[0].toUpperCase() + id.slice(1));
  }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let current = -1;
  let animation;
  function show(hash, initial = false) {
    const target = document.getElementById(hash.slice(1));
    const next = Math.max(0, sections.findIndex(section => section.contains(target)));
    const previous = current;
    current = next;
    animation?.cancel();
    sections.forEach((section, i) => {
      section.classList.toggle('active-slide', i === next);
    });
    destination(previousLink, adjacent(next, -1), 'Previous');
    destination(nextLink, adjacent(next, 1), 'Next');
    main.classList.add('slides');
    const slide = sections[next];
    const inner = target && slide.contains(target) && target !== slide;
    if (inner) target.scrollIntoView({block:'nearest', behavior:'instant'});
    else window.scrollTo({top:0, behavior:'instant'});
    if (initial) return;
    const focus = inner ? target : slide.querySelector('h1,h2');
    if (!focus.hasAttribute('tabindex') && !focus.matches('a[href]')) focus.tabIndex = -1;
    focus.focus({preventScroll:true});
    if (next !== previous && !reduced.matches && slide.animate) {
      const from = next === adjacent(previous, 1) ? '100%' : '-100%';
      animation = slide.animate(
        [{transform:'translateX(' + from + ')', opacity:.24}, {transform:'translateX(0)',opacity:1}],
        {duration:350,easing:'cubic-bezier(.22,.76,.26,1)'}
      );
    }
  }
  function visit(hash) {
    if (hash !== location.hash) history.pushState(null,'',hash);
    show(hash);
  }
  document.addEventListener('click', event => {
    const anchor = event.target.closest('a[href^="#"]');
    if (!anchor || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey ||
        event.altKey || event.shiftKey || anchor.target) return;
    const target = document.getElementById(anchor.hash.slice(1));
    if (!sections.some(section => section.contains(target))) return;
    event.preventDefault();
    visit(anchor.hash);
  });
  window.addEventListener('hashchange', () => show(location.hash));
  show(location.hash, true);

  // Vertical scrolling always stays in the current section.
  function move(direction) {
    visit('#' + sections[adjacent(current, direction)].id);
  }
  function skip(event) {
    return event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey ||
      event.target.closest?.('input,textarea,select,[contenteditable="true"]') ||
      window.visualViewport?.scale > 1.01;
  }
  addEventListener('keydown', event => {
    if (skip(event) || event.repeat || event.shiftKey) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      move(event.key === 'ArrowRight' ? 1 : -1);
    }
  });

  // Only capture deliberately sideways trackpad gestures. Ignore the momentum tail.
  let last = -Infinity, total = 0, used = false;
  addEventListener('wheel', event => {
    if (skip(event)) return;
    const now = performance.now();
    if (now - last > 180) { total = 0; used = false; }
    last = now;
    if (Math.abs(event.deltaX) <= 1.5 * Math.abs(event.deltaY)) return;
    if (event.cancelable) event.preventDefault();
    if (used) return;
    total += event.deltaX * [1, 16, innerWidth][event.deltaMode];
    if (Math.abs(total) >= 36) {
      used = true;
      move(Math.sign(total));
    }
  }, {passive:false});

  let start;
  addEventListener('touchstart', event => {
    start = null;
    if (skip(event) || event.touches.length !== 1) return;
    const {clientX:x, clientY:y} = event.touches[0];
    if (x > 22 && x < innerWidth - 22) start = {x,y};
  }, {passive:true});
  addEventListener('touchcancel', () => { start = null; });
  addEventListener('touchend', event => {
    if (!start || event.touches.length) return;
    const dx = start.x - event.changedTouches[0].clientX;
    const dy = start.y - event.changedTouches[0].clientY;
    start = null;
    if (Math.abs(dx) > Math.max(42, 1.5 * Math.abs(dy))) move(Math.sign(dx));
  }, {passive:true});
})();
