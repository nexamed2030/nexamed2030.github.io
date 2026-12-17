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
  var LECTURE_URL = '/assets/materials/search-index.json';
  var MAX_RESULTS = 5;
  var MAX_PAGES = 4;

  /* ---------------------------------------------------------------------
     Two vocabularies the file does not use: the everyday English a student
     types, and Arabic. Both map onto words that are actually in this file, so
     a hit is still a real hit in the file, never an invention. A synonym hit
     counts a little less than the word itself, and the status line always says
     which word it swapped, so the student can see the guess.
     --------------------------------------------------------------------- */
  var SYNONYM = {
    /* everyday English -> the file's own words */
    belly: ['abdomen', 'abdominal'],
    tummy: ['abdomen', 'abdominal'],
    stomach: ['abdomen', 'abdominal'],
    gut: ['abdomen', 'abdominal'],
    navel: ['umbilicus', 'umbilical'],
    'belly button': ['umbilicus', 'umbilical'],
    'belly button out': ['everted', 'umbilicus'],
    yellow: ['jaundice'],
    yellowish: ['jaundice'],
    yellowness: ['jaundice'],
    'yellow eyes': ['jaundice'],
    water: ['ascites', 'fluid'],
    'water in the belly': ['ascites'],
    'water in the tummy': ['ascites'],
    fluid: ['ascites'],
    big: ['enlarged', 'splenomegaly', 'hepatomegaly', 'huge'],
    large: ['enlarged', 'splenomegaly', 'hepatomegaly'],
    huge: ['huge', 'massive'],
    'big spleen': ['splenomegaly', 'splenic'],
    'large spleen': ['splenomegaly'],
    'big liver': ['hepatomegaly'],
    'large liver': ['hepatomegaly'],
    swollen: ['swelling', 'enlarged', 'distension'],
    lump: ['mass', 'swelling', 'lipoma'],
    bruise: ['ecchymosis'],
    bruising: ['ecchymosis'],
    spots: ['petechiae', 'purpura'],
    rash: ['petechiae', 'purpura'],
    'red spots': ['petechiae'],
    itch: ['scratch'],
    vomit: ['vomiting', 'haematemesis'],
    vomiting: ['haematemesis'],
    'throwing up': ['vomiting', 'haematemesis'],
    'black stool': ['melaena'],
    stool: ['melaena', 'flatus'],
    touch: ['palpate', 'palpation', 'palpable'],
    feel: ['palpate', 'palpation', 'palpable'],
    press: ['pressure', 'palpation'],
    tap: ['paracentesis'],
    needle: ['paracentesis'],
    drain: ['paracentesis'],
    scan: ['ultrasound'],
    sonar: ['ultrasound'],
    'stretch marks': ['striae'],
    marks: ['striae', 'scratch'],
    scar: ['scars'],
    platelets: ['platelets'],
    clotting: ['PT', 'INR'],
    kidney: ['renal'],
    heart: ['cardiac', 'heart'],
    lungs: ['chest', 'respiratory'],
    lung: ['chest', 'respiratory'],
    breathing: ['respiratory', 'movements'],
    spleen: ['splenic'],
    liver: ['hepatic'],
    stomach_pain: ['epigastric', 'pain'],
    pain: ['tender', 'pain'],
    hurts: ['pain', 'tender'],
    ache: ['pain', 'tender'],
    swelling: ['distension', 'swelling'],
    cause: ['causes'],
    reasons: ['causes'],
    treatment: ['treat', 'management'],
    manage: ['management', 'treat'],
    diagnose: ['diagnosis', 'diagnose'],
    'how do i' : ['how'],
    /* Arabic -> the English words this file uses */
    '\u0628\u0637\u0646': ['abdomen', 'abdominal'],
    '\u0643\u0631\u0634': ['abdomen', 'abdominal'],
    '\u0637\u062D\u0627\u0644': ['spleen', 'splenic'],
    '\u0643\u0628\u062F': ['liver', 'hepatic'],
    '\u0627\u0633\u062A\u0633\u0642\u0627\u0621': ['ascites'],
    '\u0645\u0627\u0621': ['ascites', 'fluid'],
    '\u064A\u0631\u0642\u0627\u0646': ['jaundice'],
    '\u0635\u0641\u0627\u0631': ['jaundice'],
    '\u0635\u0641\u0631\u0647': ['jaundice'],
    '\u0633\u0631\u0647': ['umbilicus', 'umbilical'],
    '\u0641\u062A\u0642': ['hernia'],
    '\u062A\u0636\u062E\u0645': ['enlarged', 'splenomegaly', 'hepatomegaly'],
    '\u0627\u0644\u0645': ['pain', 'tender'],
    '\u0648\u062C\u0639': ['pain', 'tender'],
    '\u0646\u0632\u064A\u0641': ['bleeding', 'haemorrhage'],
    '\u062D\u0645\u0649': ['fever'],
    '\u0633\u062E\u0648\u0646\u064A\u0647': ['fever'],
    '\u0643\u062F\u0645\u0647': ['ecchymosis'],
    '\u062D\u0628\u0648\u0628': ['petechiae', 'purpura'],
    '\u0637\u0641\u062D': ['petechiae', 'purpura'],
    '\u062A\u0644\u064A\u0641': ['cirrhosis'],
    '\u0635\u0641\u0627\u0626\u062D': ['platelets'],
    '\u0627\u0644\u0628\u0648\u0645\u064A\u0646': ['albumin'],
    '\u0628\u064A\u0644\u064A\u0631\u0648\u0628\u064A\u0646': ['bilirubin'],
    '\u0627\u0646\u0632\u064A\u0645\u0627\u062A': ['enzymes'],
    '\u062F\u0648\u0627\u0644\u064A': ['varices'],
    '\u0642\u064A\u0621': ['vomiting', 'haematemesis'],
    '\u062F\u0645': ['blood', 'bleeding'],
    '\u062A\u0646\u0641\u0633': ['respiratory', 'movements'],
    '\u0642\u0644\u0628': ['cardiac', 'heart'],
    '\u0631\u0626\u0647': ['chest', 'respiratory'],
    '\u0643\u0644\u064A\u0647': ['kidney', 'renal'],
    '\u062D\u0645\u0644': ['pregnancy', 'pregnant'],
    '\u0633\u0645\u0646\u0647': ['obesity', 'obese'],
    '\u0643\u0628\u064A\u0631': ['enlarged', 'huge'],
    '\u0639\u064A\u0646': ['jaundice'],
    '\u0639\u0644\u0627\u0645\u0647': ['sign', 'signs'],
    '\u0639\u0644\u0627\u0645\u0627\u062A': ['signs'],
    '\u0627\u0633\u0628\u0627\u0628': ['causes'],
    '\u0627\u0646\u0648\u0627\u0639': ['types'],
    '\u0639\u0644\u0627\u062C': ['treat', 'management'],
    '\u062A\u0634\u062E\u064A\u0635': ['diagnosis', 'diagnose'],
    '\u0643\u064A\u0641': ['how'],
    '\u0644\u0645\u0633': ['palpation', 'palpate'],
    '\u0633\u0627\u0626\u0644': ['fluid', 'ascites'],
    '\u0635\u062F\u0631': ['chest'],
    '\u0636\u0631\u0628\u0627\u0646': ['pulsation', 'pulse', 'thrill']
  };

  /* words a student asks about as a symptom. When one is in the query, the
     answer field carries more weight: a symptom is answered in the answer, not
     in the title of the question. */
  var SYMPTOM = {};
  ('pain tender hurts ache fever vomiting vomit haematemesis melaena bleeding haemorrhage bruising '
    + 'ecchymosis petechiae purpura jaundice yellow swelling distension mass lump enlarged huge '
    + 'discharge itch scratch dull thrill fluid ascites').split(' ')
    .forEach(function (w) { SYMPTOM[w] = 1; });

  /* only function words: every other word in the file is a real search term */
  var STOP = {};
  ('a an and are as at be been but by can could did do does for from had has have how i if in into is it its me my no not of on or our should so than that the their them then there these they this to was we were what when where which who why will with would you your').split(' ')
    .forEach(function (w) { STOP[w] = 1; });

  /* field name and how much a hit there counts */
  var FIELDS = [['q', 4.4], ['topic', 2.4], ['a', 1]];

  var form = document.getElementById('asForm');
  var input = document.getElementById('asInput');
  var statusEl = document.getElementById('asStatus');
  var resultsEl = document.getElementById('asResults');
  var examplesEl = document.getElementById('asExamples');

  var cards = [];
  var pages = [];   /* every page of every lecture PDF, as text */
  var df = {};
  var total = 0;
  var docName = '';

  function normalise(s) {
    s = String(s == null ? '' : s).toLowerCase();
    if (s.normalize) s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    /* Arabic: drop the vowel marks, then fold the letter shapes students type
       interchangeably, so الطحال and طحال and طحأل all meet in one place */
    s = s.replace(/[\u064B-\u0652\u0670\u0640]/g, '');
    s = s.replace(/[\u0623\u0625\u0622]/g, '\u0627').replace(/\u0649/g, '\u064A').replace(/\u0629/g, '\u0647');
    return s;
  }

  function words(s) {
    var out = normalise(s).replace(/[^a-z0-9\u0600-\u06FF]+/g, ' ').split(' ');
    var kept = [];
    for (var i = 0; i < out.length; i += 1) {
      var w = out[i];
      if (!w) continue;
      kept.push(w);
      /* the Arabic definite article is glued on: الطحال -> طحال */
      if (/^[\u0600-\u06FF]{4,}$/.test(w) && w.slice(0, 2) === '\u0627\u0644') kept.push(w.slice(2));
    }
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

  /* a whole phrase the student typed that has its own mapping, e.g. "big spleen" */
  function phraseTerms(phrase) {
    var extra = [];
    for (var k in SYNONYM) {
      if (k.indexOf(' ') === -1) continue;
      if (phrase.indexOf(k) !== -1) {
        for (var i = 0; i < SYNONYM[k].length; i += 1) extra.push(SYNONYM[k][i]);
      }
    }
    return extra;
  }

  /* every word a query word may stand for, itself first */
  function expansions(qt) {
    var out = [{ t: qt, weight: 1, via: '' }];
    var mapped = SYNONYM[qt] || [];
    for (var i = 0; i < mapped.length; i += 1) {
      if (mapped[i] === qt) continue;
      out.push({ t: mapped[i], weight: 0.78, via: qt });
    }
    return out;
  }

  function search(query) {
    var qs = words(query).filter(function (w) { return !STOP[w]; });
    var phrase = normalise(query).replace(/\s+/g, ' ').trim();
    var idQuery = /^m\d{1,2}$/.test(qs.join(''));
    var hits = [];

    /* one group per idea the student typed; a card that answers two of the
       student's words beats a card that answers one of them twice */
    var groupsOf = [];
    for (var w0 = 0; w0 < qs.length; w0 += 1) groupsOf.push(expansions(qs[w0]));
    /* the rarest word the student typed is the one a card has to contain:
       "long bone" must find a card that says bone, not one that says long */
    var mustGroup = -1, mustIdf = -1;
    for (var mg = 0; mg < groupsOf.length; mg += 1) {
      for (var mi = 0; mi < groupsOf[mg].length; mi += 1) {
        var term = groupsOf[mg][mi].t;
        if (!df[term]) continue;   /* a word the file never uses cannot be required */
        var cand = idf(term) * groupsOf[mg][mi].weight;
        if (cand > mustIdf) { mustIdf = cand; mustGroup = mg; }
      }
    }
    /* if any word the student typed (or its file-side equivalent) is absent
       from the cards altogether, the cards cannot answer that query: leave it
       to the lecture pages instead of showing a card that matched half of it */
    var cardsCanAnswer = true;
    for (var ca = 0; ca < groupsOf.length; ca += 1) {
      var anyTerm = false;
      for (var cb = 0; cb < groupsOf[ca].length; cb += 1) {
        if (df[groupsOf[ca][cb].t]) { anyTerm = true; break; }
      }
      if (!anyTerm) { cardsCanAnswer = false; break; }
    }
    var phraseExtra = phraseTerms(phrase);
    for (var p0 = 0; p0 < phraseExtra.length; p0 += 1) {
      groupsOf.push([{ t: phraseExtra[p0], weight: 1, via: 'phrase' }]);
    }

    cards.forEach(function (item) {
      if (!cardsCanAnswer) return;
      var score = 0;
      var matched = [];
      var groups = 0;   /* how many of the student's ideas this card answers */

      if (idQuery && normalise(item.c.id) === qs.join('')) score += 60;

      var exactHit = false;
      var mustHit = false;
      for (var g = 0; g < groupsOf.length; g += 1) {
        var groupHit = 0;
        for (var q = 0; q < groupsOf[g].length; q += 1) {
          var want = groupsOf[g][q];
          var qt = want.t;
          var scale = want.weight;
          var symptom = SYMPTOM[qt] || SYMPTOM[want.via] ? 1 : 0;
          for (var f = 0; f < FIELDS.length; f += 1) {
            var fieldWeight = FIELDS[f][1];
            if (symptom && FIELDS[f][0] === 'a') fieldWeight *= 1.9;
            var weight = fieldWeight * scale;
            var toks = item.f[FIELDS[f][0]];
            for (var i = 0; i < toks.length; i += 1) {
              if (toks[i] === qt) {
                if (weight * idf(qt) > groupHit) groupHit = weight * idf(qt);
                exactHit = true;
                break;
              }
              if (alike(toks[i], qt) && weight * idf(qt) * 0.72 > groupHit) {
                groupHit = weight * idf(qt) * 0.72;
              }
            }
          }
          if (groupHit > 0) {
            var label = want.via ? want.via + '\u2192' + qt : qt;
            if (matched.indexOf(label) === -1) matched.push(label);
          }
        }
        if (groupHit > 0) {
          score += groupHit;
          groups += 1;
          if (g === mustGroup) mustHit = true;
        }
      }

      if (!score) return;
      /* a near-match (palpate / palpation) may only add to a card that also
         contains the word itself; on its own it never puts a card above a page */
      if (!exactHit && !(idQuery && normalise(item.c.id) === qs.join(''))) return;
      if (mustGroup >= 0 && !mustHit) return;
      if (groups > 1) score *= 1 + 0.35 * (groups - 1);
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
      /* this line belongs to the card search only, not to the assistant's coverage */
      statusEl.textContent = 'Card search: ' + total + ' cards from ' + docName + '. Type a word or a phrase.';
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
      var onlyPages = searchPages(q);
      if (onlyPages.length) {
        statusEl.textContent = 'No card matches those words, but ' + onlyPages.length +
          (onlyPages.length === 1 ? ' page of the lecture files does' : ' pages of the lecture files do') + '.';
        resultsEl.appendChild(el('p', 'as-group', 'In the lecture files'));
        onlyPages.forEach(function (hit) { resultsEl.appendChild(renderPage(hit)); });
        return;
      }
      statusEl.textContent = 'No card in the ' + docName + ' file matches those words.';
      var empty = el('p', 'as-empty',
        'It only knows the ' + total + ' cards in this one file, and it matches words, not meaning. ' +
        'Try one word you remember from the question or the answer (spleen, ascites, umbilicus, SAAG), ' +
        'a plain word for it (belly, big spleen, yellow eyes, water in the belly), the Arabic word, or a card number such as M29.');
      resultsEl.appendChild(empty);
      return;
    }

    var words_used = out.hits[0].matched.join(', ');
    var swapped = /\u2192/.test(words_used);
    statusEl.textContent = out.hits.length + (out.hits.length === 1 ? ' card matches' : ' cards match') +
      ' \u201c' + q + '\u201d in the ' + docName + ' file' +
      (words_used ? ' (matched on: ' + words_used + (swapped ? ' \u2014 a word it swapped for one the file uses' : '') + ')' : '') + '.';

    out.hits.forEach(function (hit) { resultsEl.appendChild(renderCard(hit)); });

    var pageHits = searchPages(q);
    if (pageHits.length) {
      resultsEl.appendChild(el('p', 'as-group', 'In the lecture files'));
      pageHits.forEach(function (hit) { resultsEl.appendChild(renderPage(hit)); });
    }
  }

  /* every query word, expanded the same way the cards use */
  function queryTerms(query) {
    var qs = words(query).filter(function (w) { return !STOP[w]; });
    var out = [];
    for (var i = 0; i < qs.length; i += 1) {
      var ex = expansions(qs[i]);
      for (var j = 0; j < ex.length; j += 1) out.push(ex[j].t);
    }
    var phrase = normalise(query).replace(/\s+/g, ' ').trim();
    var extra = phraseTerms(phrase);
    for (var k = 0; k < extra.length; k += 1) out.push(extra[k]);
    return { words: qs, terms: out };
  }

  function searchPages(query) {
    if (!pages.length) return [];
    var q = queryTerms(query);
    if (!q.terms.length) return [];
    var hits = [];
    for (var i = 0; i < pages.length; i += 1) {
      var page = pages[i];
      var found = 0, firstAt = -1;
      for (var t = 0; t < q.terms.length; t += 1) {
        var term = q.terms[t];
        if (term.length < 4) continue;
        var at = page.low.indexOf(term);
        if (at === -1) continue;
        found += 1;
        if (firstAt === -1 || at < firstAt) firstAt = at;
      }
      if (!found) continue;
      hits.push({ page: page, found: found, at: firstAt });
    }
    hits.sort(function (a, b) { return b.found - a.found || a.at - b.at; });
    var best = hits.length ? hits[0].found : 0;
    return hits.filter(function (h) { return h.found >= Math.max(1, best - 1); }).slice(0, MAX_PAGES);
  }

  function snippet(text, at) {
    var start = Math.max(0, at - 90);
    var piece = text.slice(start, start + 240);
    if (start > 0) piece = '\u2026' + piece;
    if (start + 240 < text.length) piece += '\u2026';
    return piece;
  }

  function renderPage(hit) {
    var p = hit.page;
    var card = el('article', 'as-card as-card--page');
    var head = el('div', 'as-head');
    head.appendChild(el('span', 'as-tag', p.subject));
    head.appendChild(el('span', 'as-page', 'page ' + p.page));
    card.appendChild(head);
    card.appendChild(el('h3', 'as-q', p.title));
    card.appendChild(el('p', 'as-snippet', snippet(p.text, hit.at)));
    var link = el('a', 'as-open', 'Open page ' + p.page + ' of the file ');
    link.href = p.url + '#page=' + p.page;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    var arrow = el('span', '', '\u2197');
    arrow.setAttribute('aria-hidden', 'true');
    link.appendChild(arrow);
    card.appendChild(link);
    return card;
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

  statusEl.textContent = 'Loading the cards\u2026';


  /* one fetch per JSON file per page: the assistant page loads two scripts that
     both want the same indexes, and a shared promise means the second one waits
     on the first instead of asking the network again */
  function sharedJSON(url) {
    var bag = window.__nxJSON = window.__nxJSON || {};
    var key = url.split('?')[0];
    if (!bag[key]) {
      bag[key] = fetch(url, { credentials: 'same-origin' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .catch(function () { return null; });
    }
    return bag[key];
  }

  sharedJSON(INDEX_URL)
    .then(function (data) {
      buildIndex(data);
      cards.forEach(function (item) { item.file = data.file; });
      run(input.value);
      return sharedJSON(LECTURE_URL)
        .then(function (lect) {
          if (!lect) return;
          (lect.docs || []).forEach(function (doc) {
            for (var i = 0; i < doc.p.length; i += 1) {
              pages.push({
                title: doc.t, subject: doc.s, url: doc.u, page: i + 1,
                text: doc.p[i], low: normalise(doc.p[i])
              });
            }
          });
          if (input.value) run(input.value);
        })
        .catch(function () { /* the lecture index is optional */ });
    })
    .catch(function () {
      statusEl.textContent = 'The card index did not load, so search is off for now. Reload the page; if it keeps happening the index file is missing.';
    });
}());
