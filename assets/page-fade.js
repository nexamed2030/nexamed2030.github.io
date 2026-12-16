/* One fade for the whole site, 200ms, in and out. Nothing slides.
   Off entirely when the reader asks for reduced motion, and off on back and
   forward, where the browser restores the page itself and a fade reads as a
   stutter rather than a transition. */
(function () {
  var root = document.documentElement;
  if (!root || !window.matchMedia) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var navEntry = (performance.getEntriesByType && performance.getEntriesByType('navigation')[0]) || null;
  var navType = navEntry && navEntry.type;
  if (navType === 'back_forward') return;

  root.classList.add('nx-fade');

  window.addEventListener('pageshow', function (event) {
    if (event.persisted) root.classList.remove('nx-fade', 'nx-leaving');
  });

  function plainClick(event) {
    if (event.defaultPrevented || event.button !== 0) return false;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
    return true;
  }

  document.addEventListener('click', function (event) {
    if (!plainClick(event)) return;
    var link = event.target.closest ? event.target.closest('a') : null;
    if (!link) return;
    if (link.target && link.target !== '_self') return;
    if (link.hasAttribute('download') || link.hasAttribute('data-no-fade')) return;
    var href = link.getAttribute('href') || '';
    if (!href || href.charAt(0) === '#') return;
    if (/^(mailto:|tel:|javascript:)/i.test(href)) return;
    var url;
    try { url = new URL(link.href, location.href); } catch (_) { return; }
    if (url.origin !== location.origin) return;
    if (url.pathname === location.pathname && url.search === location.search && url.hash) return;
    event.preventDefault();
    root.classList.add('nx-leaving');
    setTimeout(function () { location.href = link.href; }, 160);
  }, true);
})();
