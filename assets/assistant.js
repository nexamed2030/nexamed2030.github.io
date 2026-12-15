/* ==========================================================================
   NEXAMED — Ask the file
   Word matching over one indexed document. No key, no service, no cost: the
   cards are a JSON file and the matching happens in this browser.

   What it does: finds the cards in the indexed file whose question wording,
   answer terms or ranked topic wording contain what the student typed, then
   shows those cards as they are. It never writes an answer of its own and
   never answers from anything outside the file.
   ========================================================================== */
(function () {
  'use strict';

  var INDEX_URL = '/assets/materials/tropical-medicine/osce-day-1-index.json';
  var MAX_RESULTS = 5;

  /* only function words: every other word in the file is a real search term */
  var STOP = {};
  ('a an and are as at be been but by can could did do does for from had has have how i if in into is it its me my no not of on or our should so than that the their them then there these they this to was we were what when where which who why will with would you your').split(' ')
    .forEach(function (w) { STOP[w] = 1; });

  /* field name and how much a hit there counts */
  var FIELDS = [['q', 3], ['topic', 2.4], ['a', 1]];

  var form = document.getElementById('asForm');
  var input = document.getElementById('asInput');
  var statusEl = document.getElementById('asStatus');
  var resultsEl = document.getElementById('asResults');
  var examplesEl = document.getElementById('asExamples');

  var cards = [];
  var df = {};
  var total = 0;
  var docName = '';

  function normalise(s) {
    s = String(s == null ? '' : s).toLowerCase();
    if (s.normalize) s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return s;
  }

  function words(s) {
    var out = normalise(s).replace(/[^a-z0-9]+/g, ' ').split(' ');
    var kept = [];
    for (var i = 0; i < out.length; i += 1) if (out[i]) kept.push(out[i]);
    return kept;
  }

  /* palpate / palpation, ascites / ascitic: same first five letters is close
     enough, anything shorter has to match exactly */
  function alike(a, b) {
    if (a === b) return true;
    if (a.length < 5 || b.length < 5) return false;
    return a.slice(0, 5) === b.slice(0, 5);
  }

  function idf(w) {
    var d = df[w] || 0;
    return Math.log(1 + (total - d + 0.5) / (d + 0.5));
  }

  function buildIndex(data) {
    docName = data.doc || '';
    total = (data.cards || []).length;
    df = {};
    cards = (data.cards || []).map(function (c) {
      var fields = {};
      var seen = {};
      FIELDS.forEach(function (pair) {
        var text = pair[0] === 'a' ? (c.a || []).join(' ') : (c[pair[0]] || '');
        var toks = words(text);
        fields[pair[0]] = toks;
        for (var i = 0; i < toks.length; i += 1) {
          if (!seen[toks[i]]) { seen[toks[i]] = 1; df[toks[i]] = (df[toks[i]] || 0) + 1; }
        }
      });
      return {
        c: c,
        f: fields,
        hay: normalise([c.q, c.topic, (c.a || []).join(' ')].join(' '))
      };
    });
  }

  function search(query) {
    var qs = words(query).filter(function (w) { return !STOP[w]; });
    var phrase = normalise(query).replace(/\s+/g, ' ').trim();
    var idQuery = /^m\d{1,2}$/.test(qs.join(''));
    var hits = [];

    cards.forEach(function (item) {
      var score = 0;
      var matched = [];

      if (idQuery && normalise(item.c.id) === qs.join('')) score += 60;

      for (var q = 0; q < qs.length; q += 1) {
        var qt = qs[q];
        var best = 0;
        for (var f = 0; f < FIELDS.length; f += 1) {
          var weight = FIELDS[f][1];
          var toks = item.f[FIELDS[f][0]];
          for (var i = 0; i < toks.length; i += 1) {
            if (toks[i] === qt) {
              if (weight * idf(qt) > best) best = weight * idf(qt);
              break;
            }
            if (alike(toks[i], qt) && weight * idf(qt) * 0.72 > best) {
              best = weight * idf(qt) * 0.72;
            }
          }
        }
        if (best > 0) { score += best; matched.push(qt); }
      }

      if (!score) return;
      if (qs.length > 1 && phrase.length > 6 && item.hay.indexOf(phrase) !== -1) {
        score += 6 * qs.length;   /* the exact wording of the question */
      }
      hits.push({ item: item, score: score, matched: matched });
    });

    hits.sort(function (a, b) { return b.score - a.score; });
    if (!hits.length) return { qs: qs, hits: [] };

    var floor = hits[0].score * 0.32;
    var kept = hits.filter(function (h) { return h.score >= floor; }).slice(0, MAX_RESULTS);
    return { qs: qs, hits: kept };
  }

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.appendChild(document.createTextNode(text));
    return node;
  }

  function renderCard(hit) {
    var c = hit.item.c;
    var card = el('article', 'as-card');

    var head = el('div', 'as-head');
    head.appendChild(el('span', 'as-id', c.id));
    if (c.mult) head.appendChild(el('span', 'as-tag', c.mult));
    if (c.today) head.appendChild(el('span', 'as-tag as-tag--today', 'Today'));
    head.appendChild(el('span', 'as-page', 'page ' + c.page));
    card.appendChild(head);

    card.appendChild(el('h3', 'as-q', c.q));

    if (c.a && c.a.length) {
      var list = el('ul', 'as-a');
      for (var i = 0; i < c.a.length; i += 1) list.appendChild(el('li', '', c.a[i]));
      card.appendChild(list);
    }

    if (c.note) card.appendChild(el('p', 'as-note', c.note));

    var link = el('a', 'as-open', 'Open page ' + c.page + ' in the file ');
    link.href = (hit.item.file || '') + '#page=' + c.page;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    var arrow = el('span', '', '\u2197');
    arrow.setAttribute('aria-hidden', 'true');
    link.appendChild(arrow);
    card.appendChild(link);

    return card;
  }

  function run(query) {
    if (!cards.length) return;
    var q = String(query || '').trim();
    if (!q) {
      statusEl.textContent = 'Type a word or a phrase. ' + total + ' cards from the ' + docName + ' file are indexed.';
      resultsEl.textContent = '';
      return;
    }
    var out = search(q);
    resultsEl.textContent = '';

    if (!out.qs.length) {
      statusEl.textContent = 'Those are all joining words. Try a term from the question, the answer or the examination.';
      return;
    }

    if (!out.hits.length) {
      statusEl.textContent = 'No card in the ' + docName + ' file matches those words.';
      var empty = el('p', 'as-empty',
        'It only knows the ' + total + ' cards in this one file, and it matches words, not meaning. ' +
        'Try one word you remember from the question or the answer (spleen, ascites, umbilicus, SAAG), or a card number such as M29.');
      resultsEl.appendChild(empty);
      return;
    }

    var words_used = out.hits[0].matched.join(', ');
    statusEl.textContent = out.hits.length + (out.hits.length === 1 ? ' card matches' : ' cards match') +
      ' \u201c' + q + '\u201d in the ' + docName + ' file' +
      (words_used ? ' (matched on: ' + words_used + ')' : '') + '.';

    out.hits.forEach(function (hit) { resultsEl.appendChild(renderCard(hit)); });
  }

  var timer = null;
  function debounced() {
    if (timer) clearTimeout(timer);
    timer = setTimeout(function () { run(input.value); }, 130);
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (timer) clearTimeout(timer);
    run(input.value);
    input.blur();
  });
  input.addEventListener('input', debounced);
  input.addEventListener('search', function () { run(input.value); });

  if (examplesEl) {
    examplesEl.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('.as-chip') : null;
      if (!btn) return;
      input.value = btn.getAttribute('data-q') || '';
      if (timer) clearTimeout(timer);
      run(input.value);
      input.focus();
    });
  }

  var start = /[?&]q=([^&]*)/.exec(window.location.search);
  if (start) input.value = decodeURIComponent(start[1].replace(/\+/g, ' '));

  statusEl.textContent = 'Loading the cards\u2026';

  fetch(INDEX_URL, { credentials: 'same-origin' })
    .then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    })
    .then(function (data) {
      buildIndex(data);
      cards.forEach(function (item) { item.file = data.file; });
      run(input.value);
    })
    .catch(function () {
      statusEl.textContent = 'The card index did not load, so search is off for now. Reload the page; if it keeps happening the index file is missing.';
    });
}());
