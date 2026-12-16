/* NEXAMED AI — turn an answer into an A4 file in the house design.
   Loaded only when someone asks for a file. Needs html2canvas + jsPDF. */
(function () {
  'use strict';
  if (window.NXDoc) return;

  var A4W = 794;   /* 210mm at 96dpi */
  var A4H = 1123;  /* 297mm at 96dpi */
  var PAD = 62;

  var CSS = [
    '.nx-doc-stage{position:fixed;left:-20000px;top:0;z-index:-1;pointer-events:none}',
    '.nx-sheet{position:relative;box-sizing:border-box;background:#fff;color:#12222b;overflow:hidden;' +
      'font-family:"Noto Sans Arabic","Manrope",-apple-system,"Segoe UI",sans-serif;font-size:15px;line-height:1.65}',
    '.nx-sheet *{box-sizing:border-box}',
    '.nx-sheet-head{display:flex;align-items:center;gap:10px;padding:0 62px;height:62px;' +
      'border-bottom:1px solid #e6dcc4}',
    '.nx-sheet-head img{width:22px;height:22px;display:block}',
    '.nx-sheet-head b{font-family:Manrope,-apple-system,sans-serif;font-weight:800;letter-spacing:.18em;' +
      'font-size:11px;color:#0b1a22}',
    '.nx-sheet-head span{margin-left:auto;font-size:10px;letter-spacing:.16em;text-transform:uppercase;color:#9a8a5f}',
    '.nx-sheet[dir="rtl"] .nx-sheet-head span{margin-left:0;margin-right:auto}',
    '.nx-sheet-body{padding:26px 62px 0;overflow:hidden}',
    '.nx-sheet-foot{position:absolute;left:0;right:0;bottom:0;height:46px;padding:0 62px;display:flex;' +
      'align-items:center;font-size:10px;letter-spacing:.1em;color:#9a8a5f;border-top:1px solid #efe7d6}',
    '.nx-sheet-foot i{font-style:normal;margin-left:auto}',
    '.nx-sheet[dir="rtl"] .nx-sheet-foot i{margin-left:0;margin-right:auto}',
    '.nx-doc-title{font-family:Manrope,"Noto Sans Arabic",sans-serif;font-weight:800;font-size:26px;line-height:1.25;' +
      'margin:0 0 6px;color:#0b1a22}',
    '.nx-doc-rule{width:64px;height:3px;background:#d4af37;margin:0 0 18px;border-radius:2px}',
    '.nx-sheet-body p{margin:0 0 9px}',
    '.nx-sheet-body h4{margin:16px 0 7px;font-size:16px;font-weight:800;color:#0b1a22}',
    '.nx-sheet-body h4:first-child{margin-top:0}',
    '.nx-sheet-body ul,.nx-sheet-body ol{margin:0 0 10px;padding-inline-start:1.15em}',
    '.nx-sheet-body li{margin:0 0 5px}',
    '.nx-sheet-body strong{font-weight:800;color:#0b1a22}',
    '.nx-sheet-body table{border-collapse:collapse;width:100%;font-size:13px;margin:2px 0 12px}',
    '.nx-sheet-body th,.nx-sheet-body td{border:1px solid #ded4bd;padding:6px 8px;text-align:start;vertical-align:top}',
    '.nx-sheet-body th{background:#f6f1e4;font-weight:800;color:#0b1a22}',
    '.nx-sheet-body code{font-family:ui-monospace,Menlo,monospace;font-size:.9em;background:#f3efe6;padding:1px 4px;border-radius:4px}'
  ].join('');

  function injectCSS() {
    if (document.getElementById('nx-doc-style')) return;
    var st = document.createElement('style');
    st.id = 'nx-doc-style';
    st.appendChild(document.createTextNode(CSS));
    document.head.appendChild(st);
  }

  function isArabic(t) { return /[\u0600-\u06FF]/.test(String(t || '')); }

  function slug(t) {
    var s = String(t || '').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
    return (s || 'NEXAMED AI').replace(/\s/g, '-');
  }

  /* split the answer into pieces that must not be broken in the middle:
     a paragraph, a single list item, or a table row group */
  function blocksFrom(root) {
    var out = [];
    var kids = root.children;
    for (var i = 0; i < kids.length; i += 1) {
      var el = kids[i];
      var tag = el.tagName;
      if (tag === 'UL' || tag === 'OL') {
        var items = el.querySelectorAll(':scope > li');
        for (var j = 0; j < items.length; j += 1) out.push({ type: 'li', list: tag, node: items[j] });
      } else if (el.classList && el.classList.contains('ai-table-wrap')) {
        out.push({ type: 'table', node: el });
      } else if (tag === 'TABLE') {
        out.push({ type: 'table', node: el });
      } else {
        out.push({ type: 'block', node: el });
      }
    }
    return out;
  }

  function tableChunks(tableEl) {
    /* returns arrays of <tr> rows, header row repeated in each chunk */
    var table = tableEl.tagName === 'TABLE' ? tableEl : tableEl.querySelector('table');
    if (!table) return [];
    var head = table.querySelector('thead tr');
    var rows = Array.prototype.slice.call(table.querySelectorAll('tbody tr'));
    if (!rows.length) rows = Array.prototype.slice.call(table.querySelectorAll('tr')).filter(function (r) {
      return r !== head;
    });
    return { head: head, rows: rows };
  }

  function buildSheets(contentRoot, opts) {
    injectCSS();
    opts = opts || {};
    var stage = document.createElement('div');
    stage.className = 'nx-doc-stage';
    document.body.appendChild(stage);

    var sheets = [];
    var bodyH = 0;

    function newSheet() {
      var s = document.createElement('section');
      s.className = 'nx-sheet';
      s.style.width = A4W + 'px';
      s.style.height = A4H + 'px';
      if (opts.dir) s.setAttribute('dir', opts.dir);

      var head = document.createElement('div');
      head.className = 'nx-sheet-head';
      head.innerHTML = '<img src="/assets/logo-mark.png" alt=""><b>NEXAMED</b><span></span>';
      var body = document.createElement('div');
      body.className = 'nx-sheet-body';
      var foot = document.createElement('div');
      foot.className = 'nx-sheet-foot';
      foot.innerHTML = '<span>NEXAMED &middot; Alexandria</span><i></i>';

      s.appendChild(head); s.appendChild(body); s.appendChild(foot);
      stage.appendChild(s);

      if (!bodyH) bodyH = A4H - head.offsetHeight - foot.offsetHeight - 26;
      body.style.height = bodyH + 'px';
      var page = { el: s, body: body, head: head, foot: foot };
      sheets.push(page);
      return page;
    }

    var page = newSheet();

    /* title block on page one */
    if (opts.title) {
      var h = document.createElement('h1');
      h.className = 'nx-doc-title';
      h.textContent = opts.title;
      var rule = document.createElement('div');
      rule.className = 'nx-doc-rule';
      page.body.appendChild(h);
      page.body.appendChild(rule);
      page.head.querySelector('span').textContent = opts.kicker || 'Study note';
    } else {
      page.head.querySelector('span').textContent = opts.kicker || 'Study note';
    }

    function overflow(p) { return p.body.scrollHeight > p.body.clientHeight + 1; }

    var blocks = blocksFrom(contentRoot);
    var curList = null;

    function pushList(p, listTag) {
      var l = document.createElement(listTag);
      p.body.appendChild(l);
      return l;
    }

    for (var i = 0; i < blocks.length; i += 1) {
      var b = blocks[i];

      if (b.type === 'li') {
        if (!curList || curList.tagName !== b.list) { curList = pushList(page, b.list); }
        var li = b.node.cloneNode(true);
        curList.appendChild(li);
        if (overflow(page)) {
          curList.removeChild(li);
          if (!curList.children.length) curList.parentNode.removeChild(curList);
          curList = null;
          page = newSheet();
          curList = pushList(page, b.list);
          curList.appendChild(li);
        }
        continue;
      }

      curList = null;

      if (b.type === 'table') {
        var parts = tableChunks(b.node);
        if (!parts || !parts.rows) continue;
        var idx = 0;
        while (idx < parts.rows.length) {
          var wrap = document.createElement('div');
          wrap.style.margin = '2px 0 12px';
          var tbl = document.createElement('table');
          if (parts.head) {
            var th = document.createElement('thead');
            th.appendChild(parts.head.cloneNode(true));
            tbl.appendChild(th);
          }
          var tb = document.createElement('tbody');
          tbl.appendChild(tb);
          wrap.appendChild(tbl);
          page.body.appendChild(wrap);
          var added = 0;
          while (idx < parts.rows.length) {
            var tr = parts.rows[idx].cloneNode(true);
            tb.appendChild(tr);
            if (overflow(page)) {
              tb.removeChild(tr);
              if (!added) {
                /* a single row taller than the page: keep it and move on */
                tb.appendChild(tr); added += 1; idx += 1;
                page.body.removeChild(wrap);
                page.body.appendChild(wrap);
                break;
              }
              break;
            }
            added += 1; idx += 1;
          }
          if (!added) break;
          if (idx < parts.rows.length) {
            page.body.removeChild(wrap);
            page = newSheet();
            page.body.appendChild(wrap);
            if (overflow(page)) { /* accept */ }
            page = newSheet();
          }
        }
        /* the last chunk stays on the current page */
        continue;
      }

      var node = b.node.cloneNode(true);
      page.body.appendChild(node);
      if (overflow(page)) {
        page.body.removeChild(node);
        page = newSheet();
        page.body.appendChild(node);
        if (overflow(page)) {
          /* block taller than a whole page: keep it rather than lose it */
        }
      }
    }

    /* footers: page n of N */
    var total = sheets.length;
    for (var k = 0; k < sheets.length; k += 1) {
      sheets[k].foot.querySelector('i').textContent = (k + 1) + ' / ' + total;
    }
    return { stage: stage, sheets: sheets };
  }

  function save(sheets, filename, onProgress) {
    var jsPDFCtor = (window.jspdf && window.jspdf.jsPDF) || window.jsPDF;
    if (!jsPDFCtor || !window.html2canvas) return Promise.reject(new Error('libs'));
    var pdf = new jsPDFCtor({ unit: 'pt', format: 'a4', compress: true });
    var i = 0;
    function next() {
      if (i >= sheets.length) {
        pdf.save(filename);
        return Promise.resolve(true);
      }
      var el = sheets[i].el;
      if (onProgress) onProgress(i + 1, sheets.length);
      return window.html2canvas(el, { scale: 2, backgroundColor: '#ffffff', logging: false, useCORS: true })
        .then(function (canvas) {
          var img = canvas.toDataURL('image/jpeg', 0.9);
          if (i) pdf.addPage();
          pdf.addImage(img, 'JPEG', 0, 0, 595.28, 841.89, undefined, 'FAST');
          i += 1;
          return next();
        });
    }
    return next();
  }

  window.NXDoc = {
    build: function (contentRoot, opts) { return buildSheets(contentRoot, opts || {}); },
    save: save,
    drop: function (built) { if (built && built.stage && built.stage.parentNode) built.stage.parentNode.removeChild(built.stage); },
    isArabic: isArabic,
    slug: slug
  };
})();
