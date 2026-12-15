/* ==========================================================================
   NEXAMED — NEXAMED AI
   The ask box at the top of /materials/assistant.

   A question goes to the site's Worker, which answers from the material the
   student is studying. A photo of a slide or a PDF can be sent instead.
   Nothing secret lives in this file: the Worker holds the account, this page
   only calls it.

   When the daily free allowance is spent, the assistant says so in one line
   and hands the question to the card search that already works, instead of
   failing.
   ========================================================================== */
(function () {
  'use strict';

  var API = 'https://nexamed-ai.nexamed.workers.dev';
  var CARD_INDEX = '/assets/materials/tropical-medicine/osce-day-1-index.json';
  var LECTURE_INDEX = '/assets/materials/search-index.json';
  var MAX_PDF = 8 * 1024 * 1024;
  var MAX_PHOTO = 12 * 1024 * 1024;
  var MAX_URI = 3400000;
  var MAX_PHOTO_SIDE = 1400;
  var HISTORY_TURNS = 6;

  var form = document.getElementById('aiForm');
  var input = document.getElementById('aiInput');
  var statusEl = document.getElementById('aiStatus');
  var threadEl = document.getElementById('aiThread');
  var photoInput = document.getElementById('aiPhoto');
  var pdfInput = document.getElementById('aiPdf');
  var goBtn = document.getElementById('aiGo');
  if (!form || !input) return;

  var cards = [];
  var pages = [];
  var history = [];
  var busy = false;

  /* ---------- small helpers ---------- */

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function inline(s) {
    return esc(s)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[\s(])\*([^*\n]+)\*/g, '$1<em>$2</em>');
  }

  function cells(line) {
    var t = line.trim().replace(/^\|/, '').replace(/\|$/, '');
    return t.split('|').map(function (c) { return c.trim(); });
  }

  function table(head, rows) {
    var wrap = document.createElement('div');
    wrap.className = 'ai-table-wrap';
    var t = document.createElement('table');
    var thead = document.createElement('thead');
    var tr = document.createElement('tr');
    head.forEach(function (h) {
      var th = document.createElement('th');
      th.innerHTML = inline(h);
      tr.appendChild(th);
    });
    thead.appendChild(tr);
    t.appendChild(thead);
    var tb = document.createElement('tbody');
    rows.forEach(function (r) {
      var row = document.createElement('tr');
      for (var i = 0; i < head.length; i += 1) {
        var td = document.createElement('td');
        td.innerHTML = inline(r[i] || '');
        row.appendChild(td);
      }
      tb.appendChild(row);
    });
    t.appendChild(tb);
    wrap.appendChild(t);
    return wrap;
  }

  /* a small markdown renderer: headings, lists, tables, bold, code */
  function md(text) {
    var lines = String(text || '').split(/\r?\n/);
    var frag = document.createDocumentFragment();
    var i = 0;
    while (i < lines.length) {
      var line = lines[i];
      if (/^\s*$/.test(line)) { i += 1; continue; }

      if (/\|/.test(line) && i + 1 < lines.length && /^\s*\|?[\s:\-|]+\|[\s:\-|]*$/.test(lines[i + 1])) {
        var head = cells(line);
        var rows = [];
        i += 2;
        while (i < lines.length && /\|/.test(lines[i]) && !/^\s*$/.test(lines[i])) {
          rows.push(cells(lines[i]));
          i += 1;
        }
        frag.appendChild(table(head, rows));
        continue;
      }

      if (/^\s*#{1,6}\s+/.test(line)) {
        var h = document.createElement('h4');
        h.innerHTML = inline(line.replace(/^\s*#{1,6}\s+/, ''));
        frag.appendChild(h);
        i += 1;
        continue;
      }

      if (/^\s*[-*]\s+/.test(line)) {
        var ul = document.createElement('ul');
        while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
          var li = document.createElement('li');
          li.innerHTML = inline(lines[i].replace(/^\s*[-*]\s+/, ''));
          ul.appendChild(li);
          i += 1;
        }
        frag.appendChild(ul);
        continue;
      }

      if (/^\s*\d+[.)]\s+/.test(line)) {
        var ol = document.createElement('ol');
        while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
          var oli = document.createElement('li');
          oli.innerHTML = inline(lines[i].replace(/^\s*\d+[.)]\s+/, ''));
          ol.appendChild(oli);
          i += 1;
        }
        frag.appendChild(ol);
        continue;
      }

      var buf = [line];
      i += 1;
      while (i < lines.length && !/^\s*$/.test(lines[i]) && !/^\s*[-*]\s+/.test(lines[i]) &&
             !/^\s*\d+[.)]\s+/.test(lines[i]) && !/^\s*#{1,6}\s+/.test(lines[i]) && !/\|/.test(lines[i])) {
        buf.push(lines[i]);
        i += 1;
      }
      var p = document.createElement('p');
      p.innerHTML = inline(buf.join(' '));
      frag.appendChild(p);
    }
    return frag;
  }

  function setStatus(text, resting) {
    statusEl.textContent = text || '';
    if (resting) statusEl.classList.add('ai-status--resting');
    else statusEl.classList.remove('ai-status--resting');
  }

  function lock(on) {
    busy = on;
    goBtn.disabled = on;
    photoInput.disabled = on;
    pdfInput.disabled = on;
  }

  function turn(question) {
    var box = document.createElement('div');
    box.className = 'ai-turn';
    var q = document.createElement('p');
    q.className = 'ai-q';
    q.textContent = question;
    box.appendChild(q);
    var a = document.createElement('div');
    a.className = 'ai-a';
    a.setAttribute('dir', 'auto');
    box.appendChild(a);
    threadEl.appendChild(box);
    box.scrollIntoView({ block: 'nearest' });
    return { box: box, answer: a };
  }

  function say(text) {
    var p = document.createElement('p');
    p.textContent = text;
    statusEl.textContent = '';
    statusEl.appendChild(p);
  }

  /* ---------- the material the answer is built from ---------- */

  function terms(q) {
    return String(q || '').toLowerCase().replace(/[^\w\u0600-\u06FF\s]/g, ' ')
      .split(/\s+/).filter(function (w) { return w.length > 2; });
  }

  function score(text, ts) {
    var t = String(text || '').toLowerCase();
    var n = 0;
    for (var i = 0; i < ts.length; i += 1) if (t.indexOf(ts[i]) !== -1) n += 1;
    return n;
  }

  function contextFor(q) {
    var ts = terms(q);
    if (!ts.length) return [];
    var out = [];
    var scored = cards.map(function (c) {
      return { c: c, n: score(c.q, ts) * 2 + score((c.a || []).join(' '), ts) };
    }).filter(function (x) { return x.n > 0; })
      .sort(function (a, b) { return b.n - a.n; })
      .slice(0, 3);
    scored.forEach(function (x) { out.push({ q: x.c.q, a: x.c.a }); });

    var pscored = [];
    for (var d = 0; d < pages.length && pscored.length < 40; d += 1) {
      var doc = pages[d];
      for (var p = 0; p < doc.p.length; p += 1) {
        var text = doc.p[p] || '';
        var n = score(text, ts);
        if (n > 0) pscored.push({ n: n, text: text, title: doc.t, subject: doc.s });
      }
    }
    pscored.sort(function (a, b) { return b.n - a.n; });
    pscored.slice(0, 2).forEach(function (hit) {
      var at = Math.max(0, hit.text.toLowerCase().indexOf(ts[0]) - 200);
      out.push({ q: hit.subject + ': ' + hit.title, a: [hit.text.slice(at, at + 900)] });
    });
    return out;
  }

  /* ---------- talking to the Worker ---------- */

  function ask(text) {
    var q = String(text || '').trim();
    if (!q) { setStatus('Type a question first.'); input.focus(); return; }
    if (busy) return;
    lock(true);
    var t0 = Date.now();
    setStatus('Thinking\u2026 0s');
    var ticker = setInterval(function () {
      setStatus('Thinking\u2026 ' + Math.round((Date.now() - t0) / 1000) + 's');
    }, 1000);

    var messages = history.slice(-HISTORY_TURNS).concat([{ role: 'user', content: q }]);
    var box = turn(q);
    box.answer.textContent = '\u2026';

    fetch(API + '/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ messages: messages, cards: contextFor(q) })
    }).then(function (r) { return r.json(); }).then(function (o) {
      clearInterval(ticker);
      lock(false);
      if (o && o.ok && o.answer) {
        box.answer.textContent = '';
        box.answer.appendChild(md(o.answer));
        if (o.cost && typeof o.cost.neurons === 'number') {
          var cost = document.createElement('p');
          cost.className = 'ai-cost';
          cost.textContent = 'This answer used ' + o.cost.neurons + ' neurons of the free daily allowance.';
          box.box.appendChild(cost);
        }
        history = messages.concat([{ role: 'assistant', content: o.answer }]);
        setStatus('');
      } else {
        box.box.parentNode.removeChild(box.box);
        handle(o || {}, q);
      }
    }).catch(function () {
      clearInterval(ticker);
      lock(false);
      box.box.parentNode.removeChild(box.box);
      setStatus('The connection dropped before the answer came back. Try again.');
    });
  }

  function handle(o, q) {
    var reason = o.reason || '';
    if (reason === 'resting') { degrade(q); return; }
    if (reason === 'slow') {
      setStatus('That is a lot of questions from this connection at once. Try again in ' + (o.retryMinutes || 10) + ' minutes, or use the card search below.');
      return;
    }
    if (reason === 'busy') { setStatus('The model is busy right now. Try again in a moment.'); return; }
    if (reason === 'pdf-too-big') {
      setStatus('That PDF is ' + mb(o.bytes) + '. The limit is 8 MB, so send a smaller file or a photo of the pages you need.');
      return;
    }
    if (reason === 'image-too-big') {
      setStatus('That photo is still too large after resizing. Try a smaller one, or send the slide as a PDF.');
      return;
    }
    if (reason === 'unsupported-image') {
      setStatus('That image type (' + (o.found || 'unknown') + ') is not supported. Send a JPEG, PNG or WebP photo.');
      return;
    }
    if (reason === 'unsupported') {
      setStatus('That file is not a photo or a PDF. Send a JPEG, PNG or WebP photo, or a PDF.');
      return;
    }
    if (reason === 'pdf-unreadable') {
      setStatus('That PDF has no text the reader can extract. It is probably a scan of images or a locked file, so send photos of the pages instead.');
      return;
    }
    setStatus('The assistant could not answer that one. Try again, or use the card search below.');
  }

  /* the allowance is spent: hand the question to the search that always works */
  function degrade(q) {
    setStatus('The assistant is resting until it resets. The card search below still has your question.', true);
    var searchInput = document.getElementById('asInput');
    if (searchInput) {
      searchInput.value = q || '';
      searchInput.dispatchEvent(new Event('input', { bubbles: true }));
      var panel = document.querySelector('.as-panel');
      if (panel && panel.scrollIntoView) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  /* ---------- a photo or a PDF ---------- */

  function mb(bytes) { return (Math.round(bytes / 104857.6) / 10) + ' MB'; }

  function sendImage(file) {
    if (!/^image\//.test(file.type)) {
      setStatus('That is not an image (' + (file.type || 'unknown type') + '). Send a JPEG, PNG or WebP photo, or a PDF.');
      return;
    }
    if (file.size > MAX_PHOTO) {
      setStatus('That photo is ' + mb(file.size) + '. The limit is 12 MB, so take a smaller photo.');
      return;
    }
    setStatus('Reading the photo\u2026');
    var url = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function () {
      var w = img.width, h = img.height;
      if (w > h && w > MAX_PHOTO_SIDE) { h = Math.round(h * MAX_PHOTO_SIDE / w); w = MAX_PHOTO_SIDE; }
      else if (h >= w && h > MAX_PHOTO_SIDE) { w = Math.round(w * MAX_PHOTO_SIDE / h); h = MAX_PHOTO_SIDE; }
      var canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d').drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      var uri;
      try { uri = canvas.toDataURL('image/jpeg', 0.82); } catch (e) { uri = ''; }
      if (!uri || uri.length > MAX_URI) {
        setStatus('That photo is too large to send even after resizing. Try a smaller one.');
        return;
      }
      sendDoc(JSON.stringify({ dataUri: uri, name: file.name }), 'application/json', 'the photo');
    };
    img.onerror = function () {
      URL.revokeObjectURL(url);
      setStatus('This browser cannot open that image format (iPhone HEIC photos often fail). Take the photo with the camera button, or send a PDF.');
    };
    img.src = url;
  }

  function sendPdf(file) {
    if (file.type && file.type !== 'application/pdf') {
      setStatus('That is not a PDF (' + file.type + '). Send a PDF, or a photo of the pages.');
      return;
    }
    if (file.size > MAX_PDF) {
      setStatus('That PDF is ' + mb(file.size) + '. The limit is 8 MB, so send a smaller file or a photo of the pages you need.');
      return;
    }
    setStatus('Reading the PDF\u2026');
    sendDoc(file, 'application/pdf', 'the PDF');
  }

  function sendDoc(body, type, label) {
    if (busy) return;
    lock(true);
    var t0 = Date.now();
    setStatus('Reading ' + label + '\u2026 0s');
    var ticker = setInterval(function () {
      setStatus('Reading ' + label + '\u2026 ' + Math.round((Date.now() - t0) / 1000) + 's');
    }, 1000);
    var box = turn(label.charAt(0).toUpperCase() + label.slice(1) + ': what is in it?');
    box.answer.textContent = '\u2026';

    fetch(API + '/doc', { method: 'POST', headers: { 'content-type': type }, body: body })
      .then(function (r) { return r.json(); }).then(function (o) {
        clearInterval(ticker);
        lock(false);
        if (o && o.ok && o.answer) {
          box.answer.textContent = '';
          box.answer.appendChild(md(o.answer));
          var notes = [];
          if (o.truncated) notes.push('Read the first ' + o.read + ' of ' + o.chars + ' characters of the file.');
          if (o.cost && typeof o.cost.neurons === 'number') notes.push(o.cost.neurons + ' neurons of the free daily allowance.');
          if (notes.length) {
            var note = document.createElement('p');
            note.className = 'ai-cost';
            note.textContent = notes.join(' \u00b7 ');
            box.box.appendChild(note);
          }
          setStatus('');
        } else {
          box.box.parentNode.removeChild(box.box);
          handle(o || {}, '');
        }
      }).catch(function () {
        clearInterval(ticker);
        lock(false);
        box.box.parentNode.removeChild(box.box);
        setStatus('The connection dropped before the answer came back. Try again.');
      });
  }

  /* ---------- wiring ---------- */

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    ask(input.value);
    input.value = '';
    input.focus();
  });

  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      ask(input.value);
      input.value = '';
    }
  });

  photoInput.addEventListener('change', function () {
    var f = photoInput.files && photoInput.files[0];
    photoInput.value = '';
    if (f) sendImage(f);
  });

  pdfInput.addEventListener('change', function () {
    var f = pdfInput.files && pdfInput.files[0];
    pdfInput.value = '';
    if (f) sendPdf(f);
  });

  /* land on the page ready to type: the button on a lecture page hands over ?q= */
  var params = new URLSearchParams(location.search);
  var prefill = params.get('q') || params.get('ask') || '';
  if (prefill) input.value = prefill;
  setTimeout(function () {
    try { input.focus({ preventScroll: true }); } catch (e) { input.focus(); }
  }, 60);

  /* the material, for grounding the answer */
  fetch(CARD_INDEX, { credentials: 'same-origin' })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (data) { if (data && data.cards) cards = data.cards; })
    .catch(function () { /* the lecture index alone still grounds an answer */ })
    .then(function () {
      return fetch(LECTURE_INDEX, { credentials: 'same-origin' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (data) { if (data && data.docs) pages = data.docs; })
        .catch(function () {});
    })
    .then(function () {
      if (!statusEl.textContent) {
        setStatus('Ask anything from the material, or send a photo of a slide or a PDF.');
      }
    });
})();
