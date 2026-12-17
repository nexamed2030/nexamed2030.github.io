/* The unfinished set, at the top of the home page. Reads the same local stores
   the quiz writes; it never records anything itself. */
(function () {
  'use strict';
  if (window.__nxResume) return;
  window.__nxResume = 1;
  var BANKS = [
    { key: 'nexamed.foundation.quiz.progress.v1', label: 'Foundation questions', match: '/foundation-quiz' },
    { key: 'nexamed.cns.quiz.progress.v1', label: 'CNS questions', match: '/cns-quiz' },
    { key: 'nexamed.concept2.quiz.progress.v1', label: 'Concept 2 questions', match: '/concept-2-quiz' }
  ];
  var read = function (key) {
    try { return JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch (err) { return {}; }
  };
  var best = null;
  BANKS.forEach(function (bank) {
    var stored = read(bank.key);
    var last = stored.lastSet;
    if (!last || !Array.isArray(last.ids) || !last.ids.length) return;
    var answered = stored.answered && typeof stored.answered === 'object' ? stored.answered : {};
    var done = last.ids.filter(function (id) { return answered[id]; }).length;
    if (done >= last.ids.length) return;
    var at = Date.parse(last.at || '') || 0;
    if (!best || at > best.at) best = { at: at, label: bank.label, href: last.path || bank.match, done: done, total: last.ids.length };
  });
  if (!best) return;
  var main = document.querySelector('main');
  if (!main) return;
  var band = document.createElement('section');
  band.className = 'continue-band';
  band.innerHTML = '<div class="wrap"><a class="continue-row" href="' + best.href + '">' +
    '<span class="continue-label">Continue</span>' +
    '<span class="continue-main"><b>' + best.label + '</b><span>' + best.done + ' of ' + best.total + ' answered in this set</span></span>' +
    '<span class="continue-go">Pick it up <span aria-hidden="true">&rarr;</span></span>' +
    '</a></div>';
  main.insertBefore(band, main.firstChild);
})();
