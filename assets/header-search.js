/* ==========================================================================
   NEXAMED — ask the file, from any page
   A small search control in the header of every page. It opens a field under
   the header (so the nav never moves), and typing sends the words to
   /materials/assistant/?q=... where the assistant runs them on load.
   ========================================================================== */
(function () {
  'use strict';
  if (window.__nexamedSearch) return;
  window.__nexamedSearch = 1;

  var TARGET = '/materials/assistant/';
  var PLACEHOLDER = '\u0627\u0633\u0623\u0644 \u0639\u0646 \u0623\u064a \u062D\u0627\u062C\u0629';

  var css =
    '.nx-search-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:36px;' +
    'padding:0 12px;border-radius:999px;border:1px solid var(--line,rgba(255,255,255,.12));' +
    'background:rgb(var(--wash,255 255 255) / .06);color:var(--ink,#f0fbf9);font:inherit;font-size:.8rem;' +
    'font-weight:600;cursor:pointer;flex:0 0 auto;margin-right:6px}' +
    '.nx-search-btn:hover,.nx-search-btn:focus-visible{border-color:var(--gold-line,rgba(229,188,94,.42));' +
    'color:var(--gold,#f0c56c)}' +
    '.nx-search-btn span.nx-search-word{display:none}' +
    '@media (min-width:900px){.nx-search-btn span.nx-search-word{display:inline}}' +
    '.nx-search{position:absolute;left:0;right:0;top:100%;z-index:90;display:none;' +
    'background:var(--surface-menu,#06131d);border-bottom:1px solid var(--gold-line-soft,rgba(229,188,94,.22));' +
    'box-shadow:0 18px 40px rgba(0,0,0,.35)}' +
    '.nx-search.is-open{display:block}' +
    '.nx-search form{max-width:var(--wrap,1160px);margin:0 auto;padding:14px clamp(14px,3vw,28px);' +
    'display:flex;gap:10px}' +
    '.nx-search input{flex:1 1 auto;min-width:0;font:inherit;font-size:16px;padding:13px 16px;' +
    'border-radius:12px;border:1px solid var(--gold-line,rgba(229,188,94,.42));' +
    'background:var(--surface-input,#0a2129);color:var(--ink,#f0fbf9)}' +
    '.nx-search button{font:inherit;font-weight:800;font-size:.9rem;padding:0 20px;border-radius:12px;' +
    'border:1px solid var(--gold-line,rgba(229,188,94,.42));' +
    'background:linear-gradient(180deg,var(--gold-hi,#edd075),var(--gold-lo,#bc8429));color:#17240f;cursor:pointer}';

  function go(words) {
    var q = String(words || '').trim();
    if (!q) return;                       /* empty: stay where we are */
    window.location.href = TARGET + '?q=' + encodeURIComponent(q);
  }

  function build() {
    var header = document.querySelector('.site-header');
    if (!header) return;

    var style = document.createElement('style');
    style.appendChild(document.createTextNode(css));
    document.head.appendChild(style);

    var panel = document.createElement('div');
    panel.className = 'nx-search';
    var form = document.createElement('form');
    form.setAttribute('role', 'search');
    var input = document.createElement('input');
    input.type = 'search';
    input.name = 'q';
    input.placeholder = PLACEHOLDER;
    input.setAttribute('aria-label', 'Search the materials and lectures');
    input.autocomplete = 'off';
    var submit = document.createElement('button');
    submit.type = 'submit';
    submit.textContent = 'Search';
    form.appendChild(input);
    form.appendChild(submit);
    panel.appendChild(form);
    header.appendChild(panel);
    if (getComputedStyle(header).position === 'static') header.style.position = 'relative';

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'nx-search-btn';
    btn.setAttribute('aria-label', 'Search the materials and lectures');
    btn.setAttribute('aria-expanded', 'false');
    var icon = document.createElement('span');
    icon.setAttribute('aria-hidden', 'true');
    icon.innerHTML = '&#128269;';
    btn.appendChild(icon);
    var word = document.createElement('span');
    word.className = 'nx-search-word';
    word.textContent = 'Ask the file';
    btn.appendChild(word);

    var inner = header.querySelector('.header-inner');
    (inner || header).appendChild(btn);

    function open() {
      panel.classList.add('is-open');
      btn.setAttribute('aria-expanded', 'true');
      input.focus();
    }
    function close() {
      panel.classList.remove('is-open');
      btn.setAttribute('aria-expanded', 'false');
    }

    btn.addEventListener('click', function () {
      if (panel.classList.contains('is-open')) { close(); } else { open(); }
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      go(input.value);
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && panel.classList.contains('is-open')) { close(); btn.focus(); }
    });

    document.addEventListener('click', function (e) {
      if (!panel.classList.contains('is-open')) return;
      if (panel.contains(e.target) || btn.contains(e.target)) return;
      close();
    });
  }

  function openOnHash() {
    if (window.location.hash !== '#search') return;
    var panel = document.querySelector('.nx-search');
    var btn = document.querySelector('.nx-search-btn');
    if (panel) panel.classList.add('is-open');
    if (btn) btn.setAttribute('aria-expanded', 'true');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { build(); openOnHash(); });
  } else {
    build();
    openOnHash();
  }
}());
