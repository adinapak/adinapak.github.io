(() => {
  'use strict';
  const rail = document.querySelector('.about-page .chapter-rail');
  if (!rail) return;
  const links = [...rail.querySelectorAll('a')];
  const sections = links.map(link => document.getElementById(link.hash.slice(1)));
  const header = document.querySelector('.top-nav');
  const root = document.documentElement;
  let current = 0, frame = 0;
  function update() {
    frame = 0;
    const center = (innerHeight + header.offsetHeight) / 2;
    let next = 0;
    sections.forEach((section, index) => {
      if (section.getBoundingClientRect().top <= center) next = index;
    });
    if (current === next) return;
    links[current].removeAttribute('aria-current');
    current = next;
    links[current].setAttribute('aria-current', 'location');
  }
  function measure() {
    root.style.setProperty('--chapter-top', sections[0].offsetTop + 'px');
    update();
  }
  measure();
  if ('ResizeObserver' in window) new ResizeObserver(measure).observe(header);
  addEventListener('resize', measure);
  addEventListener('pageshow', update);
  let settled;
  addEventListener('scroll', () => {
    if (!frame) frame = requestAnimationFrame(update);
    clearTimeout(settled);
    settled = setTimeout(syncAddress, 180);
  }, {passive: true});
  // Keep a copied URL in sync after a normal scroll, without adding history
  // entries or replacing a more specific link such as the footnote.
  function syncAddress() {
    update();
    const target = document.getElementById(location.hash.slice(1));
    if (sections[current].contains(target) || (!location.hash && current === 0)) return;
    history.replaceState(history.state, '', links[current].href);
  }

  // Vertical scrolling and anchor navigation stay native, even on the long timeline.
  function move(direction) {
    const link = links[current + direction];
    if (link) link.click();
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
