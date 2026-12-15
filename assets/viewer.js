/* ==========================================================================
   NEXAMED — the reader
   A lecture PDF opened in our own viewer, with a pen, a highlighter, an eraser
   and a laser pointer drawn over the page.

   Where the notes live: IndexedDB on the device that made them, one record per
   page, keyed by the file path and the page number. IndexedDB and not
   localStorage because strokes are bigger than a few kilobytes per file and
   localStorage caps out at about 5 MB for the whole site. Nothing leaves the
   device; there is no server to leave it to.

   Strokes are stored in page-relative coordinates (0 to 1), so they sit in the
   same place whatever the screen size or zoom.
   ========================================================================== */
/* the UMD build: no module MIME rules to trip over on any host */
var pdfjsLib = window.pdfjsLib;
if (pdfjsLib) pdfjsLib.GlobalWorkerOptions.workerSrc = '/assets/pdfjs/pdf.worker.min.js';

var params = new URLSearchParams(window.location.search);
var FILE = params.get('f') || '';
var START_PAGE = parseInt(params.get('p') || '1', 10);

var stage = document.getElementById('vwStage');
var titleEl = document.getElementById('vwTitle');
var statusEl = document.getElementById('vwStatus');
var laserEl = document.getElementById('vwLaser');
var plainLink = document.getElementById('vwPlain');
var notesLink = document.getElementById('vwNotes');

/* the status line is a toast: it shows a message for a moment and fades, so it
   never holds a strip of the screen for the whole lecture */
var hintEl = document.querySelector('.vw-hint');
var toastTimer = null;
function toast(msg, ms) {
  if (!statusEl) return;
  statusEl.textContent = msg;
  statusEl.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { statusEl.classList.remove('is-on'); }, ms || 3200);
}
window.__vwToast = toast;

/* the hint is only needed before the first stroke: once he draws, it goes for
   good on this device, so the page starts at the top of the screen */
function retireHint() {
  if (!hintEl) return;
  hintEl.classList.add('is-gone');
  try { localStorage.setItem('nexamed-reader:hint', '1'); } catch (e) {}
}
try {
  if (localStorage.getItem('nexamed-reader:hint') === '1' && hintEl) hintEl.classList.add('is-gone');
} catch (e) {}

var tool = 'pen';
var colour = '#111111';
var penWidth = 2.4;
var highlighterWidth = 16;
var pages = [];          /* { num, page, viewport, ink, ctx, strokes } */
var db = null;
var drawing = null;

/* ---------- storage ---------- */

function openDb() {
  return new Promise(function (resolve, reject) {
    var req = indexedDB.open('nexamed-reader', 1);
    req.onupgradeneeded = function () {
      var d = req.result;
      if (!d.objectStoreNames.contains('ink')) d.createObjectStore('ink');
    };
    req.onsuccess = function () { resolve(req.result); };
    req.onerror = function () { reject(req.error); };
  });
}

function dbGet(key) {
  return new Promise(function (resolve) {
    if (!db) return resolve(null);
    var tx = db.transaction('ink', 'readonly');
    var req = tx.objectStore('ink').get(key);
    req.onsuccess = function () { resolve(req.result || null); };
    req.onerror = function () { resolve(null); };
  });
}

function dbSet(key, value) {
  return new Promise(function (resolve) {
    if (!db) return resolve(false);
    var tx = db.transaction('ink', 'readwrite');
    tx.objectStore('ink').put(value, key);
    tx.oncomplete = function () { resolve(true); };
    tx.onerror = function () { resolve(false); };
  });
}

function pageKey(num) { return FILE + '|' + num; }

/* ---------- drawing ---------- */

function styleFor(t) {
  if (t === 'highlighter') return { stroke: 'rgba(255, 214, 64, 0.38)', width: highlighterWidth, composite: 'multiply' };
  return { stroke: colour, width: penWidth, composite: 'source-over' };
}

function redraw(page) {
  var ctx = page.ctx;
  var w = page.ink.width;
  var h = page.ink.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, h);
  for (var i = 0; i < page.strokes.length; i += 1) {
    var s = page.strokes[i];
    var st = styleFor(s.tool);
    ctx.globalCompositeOperation = st.composite;
    ctx.strokeStyle = s.tool === 'pen' ? (s.colour || colour) : st.stroke;
    ctx.lineWidth = st.width * (w / 1000);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (var j = 0; j < s.points.length; j += 1) {
      var x = s.points[j][0] * w;
      var y = s.points[j][1] * h;
      if (j === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    if (s.points.length === 1) {
      ctx.arc(s.points[0][0] * w, s.points[0][1] * h, ctx.lineWidth / 2, 0, Math.PI * 2);
      ctx.fillStyle = ctx.strokeStyle;
      ctx.fill();
    } else {
      ctx.stroke();
    }
  }
  ctx.globalCompositeOperation = 'source-over';
}

function pointFrom(page, ev) {
  var rect = page.ink.getBoundingClientRect();
  return [
    Math.min(1, Math.max(0, (ev.clientX - rect.left) / rect.width)),
    Math.min(1, Math.max(0, (ev.clientY - rect.top) / rect.height))
  ];
}

function eraseAt(page, pt) {
  var r = 14 / page.ink.getBoundingClientRect().width;
  var before = page.strokes.length;
  page.strokes = page.strokes.filter(function (s) {
    for (var i = 0; i < s.points.length; i += 1) {
      var dx = s.points[i][0] - pt[0];
      var dy = s.points[i][1] - pt[1];
      if (Math.sqrt(dx * dx + dy * dy) < r) return false;
    }
    return true;
  });
  if (page.strokes.length !== before) {
    redraw(page);
    savePage(page);
  }
}

function savePage(page) {
  dbSet(pageKey(page.num), page.strokes).then(function (ok) {
    if (!ok) toast('Could not save on this device. The notes stay on screen but will not come back.', 6000);
  });
}

function attachInk(page) {
  var ink = page.ink;
  ink.addEventListener('pointerdown', function (ev) {
    if (tool === 'laser') { moveLaser(ev); return; }
    ev.preventDefault();
    retireHint();
    ink.setPointerCapture(ev.pointerId);
    var pt = pointFrom(page, ev);
    if (tool === 'eraser') { eraseAt(page, pt); drawing = { page: page, erase: true }; return; }
    drawing = { page: page, erase: false, stroke: { tool: tool, colour: colour, points: [pt] } };
    page.strokes.push(drawing.stroke);
    redraw(page);
  });
  ink.addEventListener('pointermove', function (ev) {
    if (tool === 'laser') { moveLaser(ev); return; }
    if (!drawing || drawing.page !== page) return;
    ev.preventDefault();
    var pt = pointFrom(page, ev);
    if (drawing.erase) { eraseAt(page, pt); return; }
    var pts = drawing.stroke.points;
    var last = pts[pts.length - 1];
    if (Math.abs(last[0] - pt[0]) + Math.abs(last[1] - pt[1]) < 0.0015) return;
    pts.push(pt);
    redraw(page);
  });
  function end(ev) {
    if (!drawing || drawing.page !== page) return;
    if (!drawing.erase) savePage(page);
    drawing = null;
  }
  ink.addEventListener('pointerup', end);
  ink.addEventListener('pointercancel', end);
  ink.addEventListener('pointerleave', end);
}

function moveLaser(ev) {
  laserEl.style.left = ev.clientX + 'px';
  laserEl.style.top = ev.clientY + 'px';
  laserEl.classList.add('is-on');
  clearTimeout(moveLaser.t);
  moveLaser.t = setTimeout(function () { laserEl.classList.remove('is-on'); }, 900);
}

/* ---------- pages ---------- */

function fitWidth(container) {
  return Math.max(240, Math.min(container.clientWidth, 980));
}

async function renderPage(doc, num) {
  var page = await doc.getPage(num);
  var scale = 1;
  var base = page.getViewport({ scale: 1 });
  var target = fitWidth(stage);
  scale = target / base.width;
  var viewport = page.getViewport({ scale: scale });
  var dpr = Math.min(2, window.devicePixelRatio || 1);

  var wrap = document.createElement('div');
  wrap.className = 'vw-page';
  var canvas = document.createElement('canvas');
  canvas.width = Math.floor(viewport.width * dpr);
  canvas.height = Math.floor(viewport.height * dpr);
  var ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  wrap.appendChild(canvas);

  var ink = document.createElement('canvas');
  ink.className = 'vw-ink';
  ink.width = canvas.width;
  ink.height = canvas.height;
  wrap.appendChild(ink);

  stage.appendChild(wrap);

  await page.render({ canvasContext: ctx, viewport: viewport }).promise;

  var entry = { num: num, page: page, ink: ink, ctx: ink.getContext('2d'), strokes: [] };
  pages.push(entry);
  attachInk(entry);

  if (dbReady) { await dbReady; }
  var saved = await dbGet(pageKey(num));
  if (saved && saved.length) { entry.strokes = saved; redraw(entry); }
  return entry;
}

/* ---------- export ---------- */

async function exportAnnotated() {
  toast('Building the annotated PDF\u2026', 12000);
  try {
    var PDFLib = window.PDFLib;
    if (!PDFLib) {
      await new Promise(function (resolve, reject) {
        var s = document.createElement('script');
        s.src = '/assets/pdfjs/pdf-lib.min.js';
        s.onload = resolve;
        s.onerror = reject;
        document.head.appendChild(s);
      });
      PDFLib = window.PDFLib;
    }
    var bytes = await fetch(FILE).then(function (r) { return r.arrayBuffer(); });
    var doc = await PDFLib.PDFDocument.load(bytes);
    var list = doc.getPages();
    for (var i = 0; i < pages.length; i += 1) {
      var p = pages[i];
      if (!p.strokes.length) continue;
      var target = list[p.num - 1];
      var box = target.getSize();
      for (var k = 0; k < p.strokes.length; k += 1) {
        var s = p.strokes[k];
        var st = styleFor(s.tool);
        var rgb = hexToRgb(s.tool === 'pen' ? (s.colour || colour) : '#ffd640');
        for (var j = 1; j < s.points.length; j += 1) {
          target.drawLine({
            start: { x: s.points[j - 1][0] * box.width, y: box.height - s.points[j - 1][1] * box.height },
            end: { x: s.points[j][0] * box.width, y: box.height - s.points[j][1] * box.height },
            thickness: st.width * 0.75,
            color: PDFLib.rgb(rgb[0], rgb[1], rgb[2]),
            opacity: s.tool === 'pen' ? 1 : 0.35
          });
        }
      }
    }
    var out = await doc.save();
    var blob = new Blob([out], { type: 'application/pdf' });
    var name = (FILE.split('/').pop() || 'lecture.pdf').replace(/\.pdf$/i, '') + ' (notes).pdf';
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    toast('Saved ' + name, 4500);
  } catch (err) {
    toast('The annotated PDF could not be built. Try Download PDF instead.', 6000);
    if (window.console) console.error(err);
  }
}

function hexToRgb(hex) {
  var h = hex.replace('#', '');
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255];
}

/* ---------- tools ---------- */

function setTool(t) {
  tool = t;
  ['pen', 'highlighter', 'eraser', 'laser'].forEach(function (name) {
    var b = document.getElementById('vw-' + name);
    if (b) b.setAttribute('aria-pressed', String(name === t));
  });
  document.querySelectorAll('.vw-ink').forEach(function (c) {
    c.style.cursor = t === 'laser' ? 'none' : 'crosshair';
  });
}

function init() {
  if (!FILE) {
    toast('No file given. Open a lecture from Materials or Theory.', 8000);
    return;
  }
  titleEl.textContent = FILE.split('/').pop().replace(/\.pdf$/i, '').replace(/-/g, ' ');
  plainLink.href = FILE;
  notesLink.addEventListener('click', function (e) { e.preventDefault(); exportAnnotated(); });

  document.getElementById('vw-pen').addEventListener('click', function () { setTool('pen'); });
  document.getElementById('vw-highlighter').addEventListener('click', function () { setTool('highlighter'); });
  document.getElementById('vw-eraser').addEventListener('click', function () { setTool('eraser'); });
  document.getElementById('vw-laser').addEventListener('click', function () { setTool('laser'); });
  document.querySelectorAll('.vw-swatch').forEach(function (b) {
    b.addEventListener('click', function () {
      colour = b.getAttribute('data-colour');
      document.querySelectorAll('.vw-swatch').forEach(function (o) { o.setAttribute('aria-pressed', String(o === b)); });
      setTool('pen');
    });
  });

  dbReady = openDb().then(function (d) { db = d; return d; }).catch(function () { db = null; return null; });

  /* the pages must not wait for storage: start reading the PDF now, and let
     the saved strokes join each page as soon as the database is open */
  var loadTask = pdfjsLib.getDocument(FILE).promise;
  setTimeout(function () {
    if (!pages.length) toast('Still opening. A large file can take a few seconds on a phone.', 6000);
  }, 8000);
  loadTask.then(async function (doc) {
    toast(doc.numPages + (doc.numPages === 1 ? ' page' : ' pages'));
    for (var n = 1; n <= doc.numPages; n += 1) {
      await renderPage(doc, n);
    }
    if (START_PAGE > 1 && pages[START_PAGE - 1]) {
      pages[START_PAGE - 1].ink.scrollIntoView({ block: 'start' });
    }
  }).catch(function (err) {
    toast('This file could not be opened. Try Download PDF instead.', 8000);
    if (window.console) console.error(err);
  });

  window.addEventListener('resize', function () {
    clearTimeout(window.__vwResize);
    window.__vwResize = setTimeout(function () {
      var saved = pages.map(function (p) { return { num: p.num, strokes: p.strokes }; });
      stage.innerHTML = '';
      pages = [];
      pdfjsLib.getDocument(FILE).promise.then(async function (doc) {
        for (var n = 1; n <= doc.numPages; n += 1) {
          var entry = await renderPage(doc, n);
          var old = saved.filter(function (s) { return s.num === n; })[0];
          if (old && old.strokes.length) { entry.strokes = old.strokes; redraw(entry); }
        }
      });
    }, 250);
  });
}

init();
