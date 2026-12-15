/* ==========================================================================
   NEXAMED — the AI entry point
   One persistent "NEXAMED AI" pill in the top right corner of every page.
   It opens /materials/assistant/ with the question box already focused, so a
   student can type the moment they arrive. On the assistant page itself the
   same pill just puts the cursor back in the box.
   ========================================================================== */
(function () {
  'use strict';
  if (window.__nexamedAI) return;
  window.__nexamedAI = 1;

  var HREF = '/materials/assistant/?focus=1';
  var ON_ASSISTANT = /^\/materials\/assistant\/?$/.test(location.pathname);

  var css =
    '.nx-ai{position:fixed;top:12px;right:12px;z-index:70;display:inline-flex;align-items:center;' +
    'gap:7px;height:34px;padding:0 13px 0 8px;border-radius:999px;' +
    'border:1px solid var(--gold-line,rgba(229,188,94,.45));' +
    'background:radial-gradient(circle at 28% 22%,rgba(239,182,74,.26),rgba(6,34,44,.94));' +
    'color:var(--gold,#f0c56c);font:inherit;font-size:.76rem;font-weight:800;letter-spacing:.05em;' +
    'text-decoration:none;white-space:nowrap;box-shadow:0 10px 24px -14px rgba(0,0,0,.7);' +
    'transition:border-color .15s ease,transform .15s ease}' +
    '.nx-ai:hover,.nx-ai:focus-visible{border-color:var(--gold,#f0c56c);transform:translateY(-1px)}' +
    '.nx-ai svg{display:block;width:21px;height:21px;flex:0 0 auto}' +
    /* keep the floating theme switch beside the pill, never under it */
    'body.has-nx-ai .theme-switch--float{right:136px}' +
    /* the reader bar owns the top strip: clear the pill and the switch */
    'body.has-nx-ai .vw-bar{padding-right:180px}' +
    '@media (max-width:520px){' +
    '.nx-ai{height:31px;padding:0 11px 0 7px;font-size:.7rem;gap:6px}' +
    '.nx-ai svg{width:19px;height:19px}' +
    'body.has-nx-ai .theme-switch--float{right:126px;top:14px}' +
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

  function focusBox() {
    var box = document.getElementById('asInput');
    if (!box) return;
    box.focus();
    if (box.setSelectionRange) { try { box.setSelectionRange(box.value.length, box.value.length); } catch (e) {} }
    box.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  function build() {
    var style = document.createElement('style');
    style.appendChild(document.createTextNode(css));
    document.head.appendChild(style);
    document.body.classList.add('has-nx-ai');

    var a = document.createElement('a');
    a.className = 'nx-ai';
    a.href = HREF;
    a.setAttribute('aria-label', 'NEXAMED AI, ask a question');
    a.title = 'NEXAMED AI';
    a.innerHTML = SVG;
    var word = document.createElement('span');
    word.textContent = 'NEXAMED AI';
    a.appendChild(word);
    document.body.appendChild(a);

    if (ON_ASSISTANT) {
      a.addEventListener('click', function (ev) { ev.preventDefault(); focusBox(); });
      if (/[?&]focus=1/.test(location.search)) setTimeout(focusBox, 120);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', build);
  } else {
    build();
  }
})();
