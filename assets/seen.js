/* ==========================================================================
   NEXAMED — what this student has actually opened
   A quiet record of the pages and lectures a device opens, so "covered" and
   "not covered" mean something real. Same anonymous device id as the answers,
   no names, nothing shared. Failures are silent: the page never waits on it.
   ========================================================================== */
(function () {
  'use strict';
  if (window.__nxSeen) return;
  window.__nxSeen = 1;

  var ID_KEY = 'nexamed-cohort-id';

  function endpoint() {
    var base = typeof window.COHORT_ENDPOINT === 'string' && window.COHORT_ENDPOINT
      ? window.COHORT_ENDPOINT
      : 'https://nexamed-cohort.nexamed.workers.dev';
    return String(base).replace(/\/+$/, '');
  }
  function deviceId() {
    var id = null;
    try { id = window.localStorage.getItem(ID_KEY); } catch (e) { id = null; }
    if (typeof id === 'string' && /^[a-z0-9]{8,40}$/.test(id)) return id;
    var out = '', alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
    try {
      var buf = new Uint8Array(16);
      (window.crypto || window.msCrypto).getRandomValues(buf);
      for (var i = 0; i < buf.length; i += 1) out += alphabet[buf[i] % alphabet.length];
    } catch (e) {
      for (var j = 0; j < 16; j += 1) out += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    try { window.localStorage.setItem(ID_KEY, out); } catch (e) { /* this visit only */ }
    return out;
  }

  function subject() {
    var p = location.pathname.split('/').filter(Boolean);
    var skip = { theory: 1, practical: 1, modules: 1, 'mind-maps': 1, materials: 1, 'foundation-quiz': 1 };
    for (var i = 0; i < p.length; i += 1) {
      var seg = p[i].replace(/\.html$/, '');
      if (skip[seg]) continue;
      if (/^(theory|mind-maps)-\d/.test(seg)) return 'foundation';
      return seg;
    }
    return 'foundation';
  }

  var pending = {};
  var timer = null;
  function remember(k) {
    if (!k || pending[k]) return;
    pending[k] = 1;
    if (!timer) timer = setTimeout(flush, 4000);
  }
  function flush() {
    timer = null;
    var base = endpoint();
    var keys = Object.keys(pending);
    if (!base || !keys.length) return;
    var items = keys.map(function (k) { return { k: k.slice(0, 118), s: subject() }; });
    pending = {};
    try {
      fetch(base + '/seen', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        keepalive: true,
        body: JSON.stringify({ device: deviceId(), items: items })
      }).catch(function () { /* quiet */ });
    } catch (e) { /* quiet */ }
  }

  function lectureFromHref(href) {
    if (!href) return null;
    var m = /\/assets\/materials\/([a-z-]+)\/(?:pdf|audio)\/([^?#]+)\.(pdf|m4a)$/i.exec(href);
    if (!m) return null;
    return 'lecture:' + m[1] + ':' + decodeURIComponent(m[2]).slice(0, 90);
  }

  function wire() {
    remember('page:' + location.pathname);
    document.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var a = t.closest('a[href]');
      if (a) {
        var k = lectureFromHref(a.getAttribute('href'));
        if (k) remember(k);
      }
      var play = t.closest('[data-pvid],[data-audio]');
      if (play) {
        var id = play.getAttribute('data-pvid') || play.getAttribute('data-audio');
        if (id) remember('video:' + id);
      }
      var doc = t.closest('.doc-card');
      if (doc) {
        var name = doc.querySelector('.doc-name');
        if (name) remember('doctor:' + subject() + ':' + String(name.textContent || '').trim().slice(0, 60));
      }
    }, true);
    window.addEventListener('pagehide', flush);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();
}());
