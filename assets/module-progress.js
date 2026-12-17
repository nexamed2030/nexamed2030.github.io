/* Per-module question progress, read from the same local store the quiz writes.
   Nothing new is recorded here: it counts what is already saved on this device. */
(function () {
  'use strict';
  if (window.__nxModuleProgress) return;
  window.__nxModuleProgress = 1;
  var BANKS = {
    foundation: { key: 'nexamed.foundation.quiz.progress.v1', total: 455, href: '/foundation-quiz/' },
    cns: { key: 'nexamed.cns.quiz.progress.v1', total: 97, href: '/cns-quiz/' },
    'concept-2': { key: 'nexamed.concept2.quiz.progress.v1', total: 132, href: '/concept-2-quiz/' }
  };
  var YEAR_BANKS = { '1': ['foundation'], '2': ['cns', 'concept-2'], '3': [] };
  var read = function (key) {
    try { return JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch (err) { return {}; }
  };
  var stats = function (name) {
    var bank = BANKS[name];
    if (!bank) return null;
    var stored = read(bank.key);
    var answered = stored.answered && typeof stored.answered === 'object' ? stored.answered : {};
    var ids = Object.keys(answered);
    var correct = ids.filter(function (id) { return answered[id] && answered[id].correct; }).length;
    var total = Number(stored.total) || bank.total;
    return { total: total, done: ids.length, correct: correct, wrong: ids.length - correct };
  };
  var sum = function (names) {
    var out = { total: 0, done: 0, correct: 0, wrong: 0, banks: 0 };
    names.forEach(function (name) {
      var s = stats(name);
      if (!s) return;
      out.total += s.total; out.done += s.done; out.correct += s.correct; out.wrong += s.wrong; out.banks += 1;
    });
    return out.banks ? out : null;
  };
  var pct = function (done, total) { return total ? Math.min(100, Math.round(done / total * 1000) / 10) : 0; };
  var bar = function (done, total) {
    return '<span class="progress-bar"><i style="width:' + pct(done, total) + '%"></i></span>';
  };

  /* module page header: done of total, correct, incorrect, and a bar */
  var chips = document.querySelector('.module-hero .meta-chips');
  if (chips) {
    var slug = (location.pathname.match(/\/modules\/([^/]+)\/?$/) || [])[1];
    var s = slug ? stats(slug) : null;
    if (s) {
      var box = document.createElement('div');
      box.className = 'progress-table';
      box.innerHTML =
        '<div class="progress-table-rows">' +
        '<span class="progress-cell"><span class="progress-key">Done</span><b>' + s.done + ' of ' + s.total + '</b></span>' +
        '<span class="progress-cell"><span class="progress-key">Correct</span><b class="is-right">' + s.correct + '</b></span>' +
        '<span class="progress-cell"><span class="progress-key">Incorrect</span><b class="is-wrong">' + s.wrong + '</b></span>' +
        '</div>' + bar(s.done, s.total);
      chips.parentNode.insertBefore(box, chips.nextSibling);
      // the scores of past attempts for this module, newest first
      var stored = read(BANKS[slug].key);
      var exams = Array.isArray(stored.exams) ? stored.exams.slice(0, 3) : [];
      if (exams.length) {
        var list = document.createElement('div');
        list.className = 'attempts';
        list.innerHTML = '<span class="attempts-title">Past attempts</span>' + exams.map(function (e) {
          var when = new Date(e.at);
          var stamp = isNaN(when) ? '' : when.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
          var score = Number(e.score) || 0;
          return '<span class="attempt"><span class="attempt-date">' + stamp + '</span>' +
            '<b>' + (Number(e.correct) || 0) + '/' + (Number(e.total) || 0) + '</b>' +
            '<span class="attempt-pct">' + score + '%</span></span>';
        }).join('');
        box.appendChild(list);
      }
    }
  }

  /* the module cards on the year pages */
  [].forEach.call(document.querySelectorAll('.grid--modules a.card'), function (card) {
    var m = (card.getAttribute('href') || '').match(/\/modules\/([^/]+)\/?$/);
    var s = m ? stats(m[1]) : null;
    if (!s) return;
    var line = document.createElement('span');
    line.className = 'card-progress';
    line.innerHTML = '<span class="card-progress-text"><b>' + s.done + '</b> of ' + s.total +
      ' <span class="card-progress-split">&middot; ' + s.correct + ' correct &middot; ' + s.wrong + ' wrong</span></span>' +
      bar(s.done, s.total);
    card.appendChild(line);
  });

  /* the year cards on the home page: the same numbers, added up for the year */
  [].forEach.call(document.querySelectorAll('.grid--years a.card'), function (card) {
    var y = (card.getAttribute('href') || '').match(/\/year-(\d)\/?$/);
    var agg = y ? sum(YEAR_BANKS[y[1]] || []) : null;
    if (!agg) return;
    var line = document.createElement('span');
    line.className = 'card-progress';
    line.innerHTML = '<span class="card-progress-text"><b>' + agg.done + '</b> of ' + agg.total +
      ' questions <span class="card-progress-split">&middot; ' + agg.correct + ' correct &middot; ' + agg.wrong + ' wrong</span></span>' +
      bar(agg.done, agg.total);
    card.appendChild(line);
  });
})();
