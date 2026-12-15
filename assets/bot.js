/* ==========================================================================
   NEXAMED — the AI entry point
   One persistent "NEXAMED AI" pill in the top right corner of every page.
   It opens /materials/assistant/, which focuses its own question box on load.
   ========================================================================== */
(function () {
  'use strict';
  if (window.__nexamedAI) return;
  window.__nexamedAI = 1;

  var HREF = '/materials/assistant/';

  var css =
    '.nx-ai{position:fixed;top:12px;right:12px;z-index:70;display:inline-flex;align-items:center;' +
    'gap:7px;height:34px;padding:0 13px 0 8px;border-radius:999px;' +
    'border:1px solid var(--gold-line,rgba(229,188,94,.45));' +
    'background:linear-gradient(180deg,#0c2c38 0%,#061620 100%);' +
    'color:var(--gold,#f0c56c);font:inherit;font-size:.76rem;font-weight:800;letter-spacing:.05em;' +
    'text-decoration:none;white-space:nowrap;box-shadow:0 10px 24px -14px rgba(0,0,0,.7);' +
    'transition:border-color .15s ease,transform .15s ease}' +
    '.nx-ai:hover,.nx-ai:focus-visible{border-color:var(--gold,#f0c56c);transform:translateY(-1px)}' +
    '.nx-ai svg{display:block;width:21px;height:21px;flex:0 0 auto}' +
    /* the announcement strip runs to the edge on some pages: keep its text and
       its close button clear of the pill */
    'body.has-nx-ai .news-banner-inner{padding-right:168px}' +
    /* keep the floating theme switch beside the pill, never under it */
    'body.has-nx-ai .theme-switch--float{right:136px}' +
    /* the reader bar owns the top strip: clear the pill and the switch */
    'body.has-nx-ai .vw-bar{padding-right:180px}' +
    '@media (max-width:520px){' +
    '.nx-ai{height:31px;padding:0 11px 0 7px;font-size:.7rem;gap:6px}' +
    '.nx-ai svg{width:19px;height:19px}' +
    'body.has-nx-ai .theme-switch--float{right:126px;top:14px}' +
    'body.has-nx-ai .news-banner-inner{padding-right:142px}' +
    'body.has-nx-ai .vw-bar{padding-right:166px}}';

  var SVG =
    '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
    '<path d="M12 2.6v2.2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>' +
    '<circle cx="12" cy="2.3" r="1.1" fill="currentColor"/>' +
    '<rect x="3.4" y="5.4" width="17.2" height="13.4" rx="4.2" stroke="currentColor" stroke-width="1.5"/>' +
    '<circle cx="8.7" cy="11.4" r="1.5" fill="currentColor"/>' +
    '<circle cx="15.3" cy="11.4" r="1.5" fill="currentColor"/>' +
    '<path d="M8.6 15.4c1 .9 2.1 1.3 3.4 1.3s2.4-.4 3.4-1.3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>' +
    '<path d="M1.8 11.2v3.2M22.2 11.2v3.2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>' +
    '</svg>';

  function build() {
    var style = document.createElement('style');
    style.appendChild(document.createTextNode(css));
    document.head.appendChild(style);
    document.body.classList.add('has-nx-ai');

    var a = document.createElement('a');
    a.className = 'nx-ai';
    var narrow = window.matchMedia('(max-width: 720px)');
    var header = document.querySelector('.header-inner');
    function place() {
      var inBar = narrow.matches && header;
      a.classList.toggle('nx-ai--inbar', !!inBar);
      if (inBar) { header.appendChild(a); }
      else if (a.parentElement !== document.body) { document.body.appendChild(a); }
    }
    a.href = HREF;
    a.setAttribute('aria-label', 'NEXAMED AI, ask a question');
    a.title = 'NEXAMED AI';
    a.innerHTML = SVG;
    var word = document.createElement('span');
    word.textContent = 'NEXAMED AI';
    a.appendChild(word);
    document.body.appendChild(a);
    place();
    if (narrow.addEventListener) narrow.addEventListener('change', place);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', build);
  } else {
    build();
  }
})();
