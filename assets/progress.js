/* ==========================================================================
   NEXAMED — a student's own progress
   Reads the answers this device has already sent to the cohort store and the
   lecture and doctor pages it has opened, and draws them back for that student
   only. Nothing here is shared, ranked or compared with anyone else.
   ========================================================================== */
(function () {
  'use strict';
  if (window.__nxProgress) return;
  window.__nxProgress = 1;

  var ID_KEY = 'nexamed-cohort-id';
  var script = document.currentScript || (function () {
    var all = document.getElementsByTagName('script');
    for (var i = all.length - 1; i >= 0; i -= 1) if (/progress\.js/.test(all[i].src)) return all[i];
    return null;
  })();
  var cohort = (script && script.getAttribute('data-cohort')) || 'year-1';

  var CSS =
    '.nxp{margin:18px 0 0;padding:16px 16px 14px;border:1px solid rgba(212,175,55,.38);border-radius:14px;background:#fffdf7}' +
    '.nxp[hidden]{display:none}' +
    '.nxp h3{margin:0 0 2px;font-size:1.02rem}' +
    '.nxp .nxp-sub{margin:0 0 12px;font-size:.78rem;color:#5d6f79}' +
    '.nxp .nxp-exam{display:block;margin:0 0 12px;padding:10px 12px;border-radius:12px;background:#fffaf0;border:1px solid rgba(212,175,55,.28);font-size:.84rem}' +
    '.nxp .nxp-exam b{color:#7c5310}' +
    '.nxp .nxp-row{display:flex;align-items:center;gap:10px;min-height:44px;padding:0 12px;border-top:1px solid rgba(212,175,55,.18)}' +
    '.nxp .nxp-row:first-of-type{border-top:0}' +
    '.nxp .nxp-list{margin:0;border:1px solid rgba(212,175,55,.30);border-radius:12px;background:#fffaf0;overflow:hidden}' +
    '.nxp .nxp-name{flex:1 1 auto;min-width:0;font-size:.86rem}' +
    '.nxp .nxp-val{flex:none;font-size:.78rem;color:#5d6f79;font-variant-numeric:tabular-nums}' +
    '.nxp .nxp-bar{flex:none;width:64px;height:6px;border-radius:3px;background:rgba(212,175,55,.18);overflow:hidden}' +
    '.nxp .nxp-bar i{display:block;height:100%;background:#d4af37}' +
    '.nxp-hero{display:flex;flex-direction:column;align-items:center;gap:8px;padding:6px 0 2px}' +
    '.nxp-ring-wrap{position:relative;display:inline-flex;align-items:center;justify-content:center}' +
    '.nxp-ring{width:168px;height:168px;display:block}' +
    '.nxp-ring-num{position:absolute;font-size:2rem;font-weight:800;color:#12303c;letter-spacing:-.02em}' +
    '.nxp-ring-cap{margin:0;font-size:.8rem;color:#5d6f79;text-align:center}' +
    '.nxp .nxp-name[href]{color:#7c5310;text-decoration:underline;text-underline-offset:2px}' +
    '.nxp .nxp-note{margin:10px 0 0;font-size:.74rem;color:#5d6f79}' +
    '.nxp .nxp-label{margin:14px 0 6px;font-size:.68rem;letter-spacing:.14em;text-transform:uppercase;color:#efb64a}' +
    '@media (max-width:420px){.nxp{padding:14px 12px 12px}.nxp .nxp-bar{width:44px}}';

  function css() {
    if (document.getElementById('nxp-style')) return;
    var s = document.createElement('style');
    s.id = 'nxp-style';
    s.appendChild(document.createTextNode(CSS));
    document.head.appendChild(s);
  }

  function deviceId() {
    var id = null;
    try { id = window.localStorage.getItem(ID_KEY); } catch (e) { id = null; }
    if (typeof id === 'string' && /^[a-z0-9]{8,40}$/.test(id)) return id;
    var bytes = [], alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
    try {
      var buf = new Uint8Array(16);
      (window.crypto || window.msCrypto).getRandomValues(buf);
      for (var i = 0; i < buf.length; i += 1) bytes.push(alphabet[buf[i] % alphabet.length]);
    } catch (e) {
      for (var j = 0; j < 16; j += 1) bytes.push(alphabet[Math.floor(Math.random() * alphabet.length)]);
    }
    id = bytes.join('');
    try { window.localStorage.setItem(ID_KEY, id); } catch (e) { /* still usable for this visit */ }
    return id;
  }

  /* the nudge lives on the assistant worker, which holds the push keys */
  var PUSH_BASE = 'https://nexamed-ai.nexamed.workers.dev';

  function endpoint() {
    var base = typeof window.COHORT_ENDPOINT === 'string' && window.COHORT_ENDPOINT
      ? window.COHORT_ENDPOINT
      : 'https://nexamed-cohort.nexamed.workers.dev';
    return String(base).replace(/\/+$/, '');
  }

  function getJSON(url) {
    return fetch(url, { credentials: 'omit' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function bar(pct) {
    var b = el('span', 'nxp-bar');
    var i = el('i');
    i.style.width = Math.max(0, Math.min(100, Math.round(pct))) + '%';
    b.appendChild(i);
    return b;
  }

  function fmtDate(d) {
    try {
      return new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
    } catch (e) { return d; }
  }

  function daysUntil(exam) {
    var when = new Date(String(exam.date) + 'T' + String(exam.time || '09:00') + ':00');
    return Math.round((when - new Date()) / 86400000);
  }


  /* nearly covered: most of a subject's lectures opened, so the nudge is earned and
     never becomes noise. The worker sends it at most once a day per device. */
  function nudgeIfClose(base, id, data) {
    try {
      var counts = window.NX_SUBJECT_PAGES;
      if (!counts) {
        fetch('/assets/data/subject-pages.json').then(function (r) { return r.json(); }).then(function (c) {
          window.NX_SUBJECT_PAGES = c;
          nudgeIfClose(base, id, data);
        }).catch(function () { /* no counts, no nudge */ });
        return;
      }
      var seen = {};
      (data.seen || []).forEach(function (x) {
        var m = /^lecture:([a-z-]+):/.exec(String(x.k || ''));
        if (!m) return;
        seen[m[1]] = seen[m[1]] || {};
        seen[m[1]][x.k] = 1;
      });
      Object.keys(seen).forEach(function (subject) {
        var total = counts[subject] || 0;
        var done = Object.keys(seen[subject]).length;
        if (!total || done / total < 0.8 || done >= total) return;
        fetch(PUSH_BASE + '/push/nudge', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ device: id, done: done, total: total, subject: subject, url: '/theory/' + subject + '/' })
        }).catch(function () { /* quiet */ });
      });
    } catch (e) { /* quiet */ }
  }

  function lastExam() {
    var key = (typeof window.QUIZ_STORAGE_KEY === 'string' && window.QUIZ_STORAGE_KEY) || 'nexamed.foundation.quiz.progress.v1';
    try {
      var raw = window.localStorage.getItem(key);
      if (!raw) return null;
      var st = JSON.parse(raw);
      var ex = st && st.exams && st.exams[0];
      return ex && ex.wrong ? ex : null;
    } catch (e) { return null; }
  }

  function examBlock(host, data, exam) {
    host.appendChild(el('p', 'nxp-label', 'This exam'));
    var line = el('span', 'nxp-exam');
    line.innerHTML = '<b>' + exam.score + '%</b> \u00b7 ' + exam.correct + ' of ' + exam.total + ' correct' +
      (exam.wrong && exam.wrong.length ? ' \u00b7 ' + exam.wrong.length + ' to look at' : '');
    host.appendChild(line);
    if (!exam.wrong || !exam.wrong.length) return;
    var groups = {};
    exam.wrong.forEach(function (qid) {
      var t = data.topic && data.topic[qid];
      var name = t ? t[0] : (data.key[qid] ? data.key[qid][1] : '');
      if (!name) return;
      if (!groups[name]) groups[name] = { n: 0, url: t ? t[2] : null };
      groups[name].n += 1;
    });
    var names = Object.keys(groups).sort(function (a, b) { return groups[b].n - groups[a].n; }).slice(0, 6);
    if (!names.length) return;
    host.appendChild(el('p', 'nxp-label', 'Where you lost the marks'));
    var box = el('div', 'nxp-list');
    names.forEach(function (name) {
      var row = el('div', 'nxp-row');
      if (groups[name].url) {
        var a = el('a', 'nxp-name');
        a.href = groups[name].url;
        a.textContent = name;
        row.appendChild(a);
      } else {
        row.appendChild(el('span', 'nxp-name', name));
      }
      row.appendChild(el('span', 'nxp-val', groups[name].n + (groups[name].n === 1 ? ' question' : ' questions')));
      box.appendChild(row);
    });
    host.appendChild(box);
    host.appendChild(el('p', 'nxp-note', 'A topic with a link opens the chapter that covers it. Where a question could not be placed, the topic is named without a link.'));
  }

  function ring(data) {
    var n = 0, r = 0;
    data.answers.forEach(function (a) {
      var k = data.key[a.qid];
      if (!k) return;
      n += 1;
      if (String(a.label).toUpperCase() === String(k[0]).toUpperCase()) r += 1;
    });
    if (!n) return null;
    var pct = Math.round((r / n) * 100);
    var size = 168, stroke = 14, radius = (size - stroke) / 2, circ = 2 * Math.PI * radius;
    var wrap = el('div', 'nxp-ring-wrap');
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 ' + size + ' ' + size);
    svg.setAttribute('class', 'nxp-ring');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', pct + ' percent of your answers right');
    var track = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    track.setAttribute('cx', size / 2); track.setAttribute('cy', size / 2); track.setAttribute('r', radius);
    track.setAttribute('fill', 'none'); track.setAttribute('stroke', 'rgba(212,175,55,.18)'); track.setAttribute('stroke-width', stroke);
    var arc = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    arc.setAttribute('cx', size / 2); arc.setAttribute('cy', size / 2); arc.setAttribute('r', radius);
    arc.setAttribute('fill', 'none'); arc.setAttribute('stroke', '#d4af37'); arc.setAttribute('stroke-width', stroke);
    arc.setAttribute('stroke-linecap', 'round');
    arc.setAttribute('transform', 'rotate(-90 ' + size / 2 + ' ' + size / 2 + ')');
    arc.setAttribute('stroke-dasharray', circ);
    arc.setAttribute('stroke-dashoffset', circ - (circ * pct) / 100);
    svg.appendChild(track); svg.appendChild(arc);
    var label = el('span', 'nxp-ring-num', pct + '%');
    wrap.appendChild(svg); wrap.appendChild(label);
    var cap = el('p', 'nxp-ring-cap', r + ' right out of ' + n + ' answers from this device');
    var box = el('div', 'nxp-hero');
    box.appendChild(wrap); box.appendChild(cap);
    return box;
  }

  function draw(host, data, timetable) {
    host.innerHTML = '';
    if (host.getAttribute('data-shape') === 'ring') {
      var box = ring(data);
      if (!box) { host.style.display = 'none'; return; }
      host.appendChild(box);
      host.hidden = false;
      host.style.display = '';
      return;
    }
    host.appendChild(el('h3', null, 'Your progress'));
    var exam = lastExam();
    if (exam) examBlock(host, data, exam);
    var total = data.answers.length;
    if (!total) {
      host.appendChild(el('p', 'nxp-sub', 'Nothing yet. Answer a few questions and this fills in from your own answers, on this device.'));
    } else {
      host.appendChild(el('p', 'nxp-sub', total + ' answers from this device, ' + data.seen.length + ' lecture and doctor pages opened.'));
    }

    /* the next exam from the cohort timetable, and what is left of it */
    var c = timetable && timetable.cohorts && timetable.cohorts[cohort];
    var exams = (c && c.exams) || [];
    var next = exams.filter(function (e) { return daysUntil(e) >= -1; }).sort(function (a, b) { return daysUntil(a) - daysUntil(b); })[0];
    if (next) {
      var d = daysUntil(next);
      var line = el('span', 'nxp-exam');
      var when = d <= 0 ? 'today or tomorrow' : 'in ' + d + (d === 1 ? ' day' : ' days');
      line.innerHTML = '<b>' + (next.subject || 'Exam') + '</b> · ' + fmtDate(next.date) + ' ' + (next.time || '') + ' · ' + when;
      host.appendChild(line);
    }

    if (!total) return;

    /* how this device is doing, subject by subject */
    var bySubject = {}, byPaper = {};
    data.answers.forEach(function (a) {
      var k = data.key[a.qid];
      if (!k) return;
      var right = String(a.label).toUpperCase() === String(k[0]).toUpperCase();
      [bySubject[k[1]], byPaper[k[2]]].forEach(function (bucket, idx) {
        if (!bucket) return;
        bucket.n += 1;
        if (right) bucket.r += 1;
      });
    });
    function rows(obj, label) {
      var list = Object.keys(obj).map(function (name) {
        var b = obj[name];
        return { name: name, n: b.n, pct: b.n ? (b.r / b.n) * 100 : 0 };
      }).sort(function (a, b) { return a.pct - b.pct; });
      if (!list.length) return;
      host.appendChild(el('p', 'nxp-label', label));
      var box = el('div', 'nxp-list');
      list.slice(0, 6).forEach(function (r) {
        var row = el('div', 'nxp-row');
        row.appendChild(el('span', 'nxp-name', r.name));
        row.appendChild(el('span', 'nxp-val', Math.round(r.pct) + '% of ' + r.n));
        row.appendChild(bar(r.pct));
        box.appendChild(row);
      });
      host.appendChild(box);
    }
    var subj = {}, paper = {};
    data.answers.forEach(function (a) {
      var k = data.key[a.qid];
      if (!k) return;
      var right = String(a.label).toUpperCase() === String(k[0]).toUpperCase();
      if (!subj[k[1]]) subj[k[1]] = { n: 0, r: 0 };
      subj[k[1]].n += 1; if (right) subj[k[1]].r += 1;
      if (!paper[k[2]]) paper[k[2]] = { n: 0, r: 0 };
      paper[k[2]].n += 1; if (right) paper[k[2]].r += 1;
    });
    rows(subj, 'Weakest subject first');
    rows(paper, 'By paper');

    if (data.seen.length) {
      host.appendChild(el('p', 'nxp-label', 'Opened so far'));
      var box2 = el('div', 'nxp-list');
      var seenSubj = {};
      data.seen.forEach(function (s) { seenSubj[s.subject || 'other'] = (seenSubj[s.subject || 'other'] || 0) + 1; });
      Object.keys(seenSubj).sort().forEach(function (name) {
        var row = el('div', 'nxp-row');
        var label = String(name).charAt(0).toUpperCase() + String(name).slice(1);
        var n = seenSubj[name];
        row.appendChild(el('span', 'nxp-name', label));
        row.appendChild(el('span', 'nxp-val', n + (n === 1 ? ' page' : ' pages')));
        box2.appendChild(row);
      });
      host.appendChild(box2);
    }
    host.appendChild(el('p', 'nxp-note', 'This is yours alone: it comes from what this device has answered and opened, and nothing is shared with anyone else.'));
  }

  var last = null;

  /* a compact account of this student's own numbers, for the assistant to build a plan from */
  window.NX_PROGRESS = {
    summary: function () {
      if (!last) return '';
      var d = last, out = [];
      var subj = {}, paper = {}, seen = {};
      d.answers.forEach(function (a) {
        var k = d.key[a.qid];
        if (!k) return;
        var right = String(a.label).toUpperCase() === String(k[0]).toUpperCase();
        if (!subj[k[1]]) subj[k[1]] = { n: 0, r: 0 };
        subj[k[1]].n += 1; if (right) subj[k[1]].r += 1;
        if (!paper[k[2]]) paper[k[2]] = { n: 0, r: 0 };
        paper[k[2]].n += 1; if (right) paper[k[2]].r += 1;
      });
      (d.seen || []).forEach(function (x) { seen[x.subject || 'other'] = (seen[x.subject || 'other'] || 0) + 1; });
      Object.keys(subj).forEach(function (n) {
        out.push(n + ': ' + Math.round((subj[n].r / subj[n].n) * 100) + '% of ' + subj[n].n + ' answers');
      });
      Object.keys(paper).forEach(function (n) {
        out.push('paper ' + n + ': ' + Math.round((paper[n].r / paper[n].n) * 100) + '% of ' + paper[n].n);
      });
      Object.keys(seen).forEach(function (n) { out.push('opened in ' + n + ': ' + seen[n] + ' pages'); });
      if (d.nextExam) out.push('next exam: ' + (d.nextExam.subject || '') + ' on ' + d.nextExam.date + ' ' + (d.nextExam.time || ''));
      return out.join('; ');
    }
  };

  function mount() {
    var host = document.getElementById('nxProgress');
    if (!host) {
      if (document.body.classList.contains('nx-home')) return;
      host = el('div', 'nxp');
      host.id = 'nxProgress';
      var summary = document.getElementById('examSummary');
      var theory = document.querySelector('.theory-index .wrap');
      if (summary && summary.parentNode) summary.parentNode.insertBefore(host, summary.nextSibling);
      else if (theory) theory.insertBefore(host, theory.firstChild);
      else host = null;
    }
    host.hidden = true;
    host.style.display = 'none';
    var base = endpoint();
    if (!base) return;
    css();
    var id = deviceId();
    Promise.all([
      getJSON(base + '/progress?device=' + encodeURIComponent(id)),
      getJSON('/assets/data/answer-key.json'),
      getJSON('/assets/data/exam-timetable.json'),
      getJSON('/assets/data/topic-map.json')
    ]).then(function (out) {
      var p = out[0], key = out[1], tt = out[2];
      if (!p || !p.ok || !key) return;
      last = { answers: p.answers || [], seen: p.seen || [], key: key, topic: out[3] || {} };
      var c = tt && tt.cohorts && tt.cohorts[cohort];
      last.nextExam = (c && c.exams || []).filter(function (e) { return daysUntil(e) >= -1; })
        .sort(function (a, b) { return daysUntil(a) - daysUntil(b); })[0] || null;
      nudgeIfClose(base, id, last);
      if (!host) return;
      draw(host, last, tt);
      host.hidden = false;
      if (host.getAttribute('data-shape') === 'ring') host.style.display = '';
    }).catch(function () { /* no store, no panel: the page is fine without it */ });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
}());
