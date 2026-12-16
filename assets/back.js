/* ==========================================================================
   NEXAMED — one back control, every page
   A student who wants out of a page should not have to find the browser's own
   back. This puts a small arrow at the top left of the header; it uses the
   browser history when there is any, and otherwise falls back to the section
   the page belongs to.
   ========================================================================== */
(function () {
  'use strict';
  if (window.__nexamedBack) return;
  window.__nexamedBack = 1;

  var css =
    '.nx-back{display:inline-flex;align-items:center;justify-content:center;gap:5px;height:36px;min-width:36px;' +
    'padding:0 12px;margin-right:6px;border-radius:999px;border:1px solid var(--gold-line,rgba(229,188,94,.42));' +
    'background:rgb(var(--wash,255 255 255) / .06);color:var(--gold,#f0c56c);font:inherit;font-size:.8rem;' +
    'font-weight:700;text-decoration:none;cursor:pointer;flex:0 0 auto}' +
    '.nx-back:hover,.nx-back:focus-visible{background:rgb(var(--wash,255 255 255) / .12);' +
    'border-color:var(--gold,#f0c56c);color:var(--gold,#f0c56c)}' +
    '.nx-back--fixed{position:fixed;top:10px;left:10px;z-index:80}' +
    '@media (max-width:560px){.nx-back{padding:0 10px;height:34px;font-size:.76rem}}';

  /* where "back" lands when the student opened the page directly: the section
     the page belongs to, else the site root */
  function fallback() {
    /* a page may name its own parent: <meta name="nx-back" content="/year-1/"> */
    var m = document.querySelector('meta[name="nx-back"]');
    if (m && m.getAttribute('content')) return m.getAttribute('content');
    var p = location.pathname;
    if (/^\/(theory|mind-maps|materials|foundation-quiz)\b/.test(p)) {
      var seg = p.split('/')[1];
      return '/' + seg + '/';
    }
    /* there is no /modules/ index page, so a module page falls back to the site root
       rather than to a URL that answers 404 */
    return '/';
  }

  function build() {
    if (location.pathname === '/' || location.pathname === '/index.html') return;

    var style = document.createElement('style');
    style.appendChild(document.createTextNode(css));
    document.head.appendChild(style);

    var btn = document.createElement('a');
    btn.className = 'nx-back';
    btn.href = fallback();
    btn.setAttribute('role', 'button');
    btn.setAttribute('aria-label', 'Go back');
    btn.title = 'Back';
    var arrow = document.createElement('span');
    arrow.setAttribute('aria-hidden', 'true');
    arrow.innerHTML = '&#8592;';
    btn.appendChild(arrow);
    btn.appendChild(document.createTextNode(' Back'));

    btn.addEventListener('click', function (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
      if (window.history.length > 1) {
        e.preventDefault();
        window.history.back();
      }
    });

    var inner = document.querySelector('.header-inner');
    if (inner) {
      inner.insertBefore(btn, inner.firstChild);
    } else {
      btn.className += ' nx-back--fixed';
      document.body.appendChild(btn);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', build);
  } else {
    build();
  }
}());
