/* ==========================================================================
   NEXAMED — the assistant, one tap away
   A small bot mark in the header of every page that opens /materials/assistant/.
   It is a bot, not a search box: the point is that there is someone to ask.
   ========================================================================== */
(function () {
  'use strict';
  if (window.__nexamedBot) return;
  window.__nexamedBot = 1;

  var HREF = '/materials/assistant/';

  var css =
    '.nx-bot{display:inline-flex;align-items:center;gap:7px;height:36px;padding:0 11px 0 6px;' +
    'border-radius:999px;border:1px solid var(--gold-line,rgba(229,188,94,.42));' +
    'background:radial-gradient(circle at 30% 25%,rgba(239,182,74,.22),rgba(6,34,44,.9));' +
    'color:var(--gold,#f0c56c);font:inherit;font-size:.8rem;font-weight:700;text-decoration:none;' +
    'flex:0 0 auto;margin-right:6px;transition:border-color .15s ease,transform .15s ease}' +
    '.nx-bot:hover,.nx-bot:focus-visible{border-color:var(--gold,#f0c56c);transform:translateY(-1px)}' +
    '.nx-bot svg{display:block;width:24px;height:24px}' +
    '.nx-bot .nx-bot-word{display:none}' +
    '@media (min-width:1040px){.nx-bot .nx-bot-word{display:inline}}';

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
    var inner = document.querySelector('.header-inner');
    if (!inner) return;

    var style = document.createElement('style');
    style.appendChild(document.createTextNode(css));
    document.head.appendChild(style);

    var a = document.createElement('a');
    a.className = 'nx-bot';
    a.href = HREF;
    a.setAttribute('aria-label', 'Ask the assistant');
    a.title = 'Ask the assistant';
    a.innerHTML = SVG;
    var word = document.createElement('span');
    word.className = 'nx-bot-word';
    word.textContent = 'Ask';
    a.appendChild(word);

    inner.appendChild(a);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', build);
  } else {
    build();
  }
}());
