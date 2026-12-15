/* ==========================================================================
   NEXAMED — the AI entry point
   One persistent "NEXAMED AI" pill. On a wide screen it sits fixed in the top
   right corner of every page; on a phone it joins the row that already owns the
   top of the page (the site header, or the reader's own toolbar) so it never
   covers content. It opens /materials/assistant/, which focuses its own box.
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
    /* wide screens: keep the strip at the top and the reader bar clear of it */
    'body.has-nx-ai .news-banner-inner{padding-right:168px}' +
    'body.has-nx-ai .theme-switch--float{right:136px}' +
    'body.has-nx-ai .vw-bar{padding-right:180px}' +
    /* phones: the pill joins the top row instead of sitting over content, so the
       announcement keeps its full width and nothing is covered */
    '@media (max-width:720px){' +
    '.nx-ai--inbar{position:static;height:30px;padding:0 10px;font-size:.64rem;' +
    'letter-spacing:.05em;margin-left:8px;box-shadow:none;gap:0}' +
    '.nx-ai--inbar svg{display:none}' +
    'body.has-nx-ai .news-banner-inner{padding-right:18px}' +
    'body.has-nx-ai .theme-switch--float{display:none}' +
    'body.has-nx-ai .site-header .theme-switch{display:none}' +
    'body.has-nx-ai .vw-bar{padding-right:50px}}';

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

  var narrow = window.matchMedia('(max-width: 720px)');
  var pill = null;

  function place() {
    if (!pill) return;
    var host = document.querySelector('.header-inner') || document.querySelector('.vw-bar');
    var inBar = narrow.matches && host;
    pill.classList.toggle('nx-ai--inbar', !!inBar);
    if (inBar) {
      var menu = host.querySelector('.nav-toggle');
      if (menu && menu.parentElement === host) host.insertBefore(pill, menu);
      else host.appendChild(pill);
    } else if (pill.parentElement !== document.body) {
      document.body.appendChild(pill);
    }
  }

  function build() {
    var style = document.createElement('style');
    style.appendChild(document.createTextNode(css));
    document.head.appendChild(style);
    document.body.classList.add('has-nx-ai');

    pill = document.createElement('a');
    pill.className = 'nx-ai';
    pill.href = HREF;
    pill.setAttribute('aria-label', 'NEXAMED AI, ask a question');
    pill.title = 'NEXAMED AI';
    pill.innerHTML = SVG;
    var word = document.createElement('span');
    word.textContent = 'NEXAMED AI';
    pill.appendChild(word);
    document.body.appendChild(pill);
    place();
    if (narrow.addEventListener) narrow.addEventListener('change', place);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', build);
  } else {
    build();
  }
})();
