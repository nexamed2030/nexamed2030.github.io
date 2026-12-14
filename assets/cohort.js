/* ==========================================================================
   NEXAMED — cohort answers (anonymous)
   Client for the shared answer store. Nothing here runs until
   window.COHORT_ENDPOINT is set to a live Worker URL, so the site behaves
   exactly as before while the store does not exist.
   ========================================================================== */
(function () {
  "use strict";

  var ID_KEY = "nexamed-cohort-id";
  var OPT_KEY = "nexamed-cohort-optout";
  var QUEUE_KEY = "nexamed-cohort-queue";
  var CACHE_KEY = "nexamed-cohort-cache";
  var MIN_ANSWERS = 20;
  // our own checks open pages with ?test=1: they must never reach the store,
  // so the cohort numbers and the visit counter only ever hold real students
  var TEST = /[?&]test=1(&|$)/.test(window.location.search);
  var CACHE_MS = 10 * 60 * 1000;

  function read(key, fallback) {
    try {
      var raw = window.localStorage.getItem(key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (err) {
      return fallback;
    }
  }

  function write(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      /* a full or blocked storage must not break the quiz */
    }
  }

  function endpoint() {
    return typeof window.COHORT_ENDPOINT === "string" ? window.COHORT_ENDPOINT.replace(/\/+$/, "") : "";
  }

  function deviceId() {
    var id = read(ID_KEY, null);
    if (typeof id === "string" && /^[a-z0-9-]{8,40}$/.test(id)) return id;
    var bytes = [];
    if (window.crypto && window.crypto.getRandomValues) {
      var buf = new Uint8Array(12);
      window.crypto.getRandomValues(buf);
      for (var i = 0; i < buf.length; i += 1) bytes.push(("0" + buf[i].toString(16)).slice(-2));
    } else {
      for (var j = 0; j < 12; j += 1) bytes.push(("0" + Math.floor(Math.random() * 256).toString(16)).slice(-2));
    }
    id = bytes.join("");
    write(ID_KEY, id);
    return id;
  }

  function optedOut() {
    return read(OPT_KEY, false) === true;
  }

  function setOptOut(flag) {
    write(OPT_KEY, !!flag);
    if (flag) write(QUEUE_KEY, []);
  }

  function queue() {
    var q = read(QUEUE_KEY, []);
    return Array.isArray(q) ? q : [];
  }

  function enqueue(qid, label) {
    if (!qid || !label || TEST) return;
    var q = queue();
    for (var i = 0; i < q.length; i += 1) {
      if (q[i].qid === qid) {
        q[i].label = label;
        write(QUEUE_KEY, q);
        return;
      }
    }
    q.push({ qid: String(qid), label: String(label) });
    write(QUEUE_KEY, q.slice(-500));
  }

  var flushing = false;
  var lastRender = null;

  function flush() {
    var base = endpoint();
    if (!base || optedOut() || flushing || TEST) return Promise.resolve(false);
    var q = queue();
    if (!q.length) return Promise.resolve(false);
    flushing = true;
    var payload = { device: deviceId(), answers: q };
    return window
      .fetch(base + "/answer", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
        keepalive: true
      })
      .then(function (res) {
        flushing = false;
        if (!res || !res.ok) return false;
        q.forEach(function (item) { forget(item.qid); });
        write(QUEUE_KEY, []);
        // the student's own answer has now reached the store: refresh the bars
        // on screen, otherwise the first render wins the race and stays empty
        if (lastRender) {
          for (var k = 0; k < q.length; k += 1) {
            if (q[k].qid === lastRender.qid) { paint(lastRender.el, lastRender.qid, lastRender.labels, lastRender.answered); break; }
          }
        }
        return true;
      })
      .catch(function () {
        flushing = false;
        return false;
      });
  }

  function forget(qid) {
    var all = read(CACHE_KEY, {});
    if (!all || typeof all !== "object" || !all[qid]) return;
    delete all[qid];
    write(CACHE_KEY, all);
  }

  function record(qid, label) {
    if (optedOut()) return;
    enqueue(qid, label);
    // the student's own answer must move the bars now, so drop the cached
    // counts for this question and let the next render fetch fresh ones
    forget(qid);
    flush();
  }

  // The store only knows the labels somebody has answered, so a question with
  // one answer used to render as if it had one option. Passing the question's
  // own option labels lists every choice, with 0 answers for the ones nobody
  // has picked yet. Stored labels are uppercase, so match on the upper case.
  function summarise(row, labels) {
    if (!row || !row.counts) return null;
    var byLabel = {};
    var total = 0;
    Object.keys(row.counts).forEach(function (l) {
      var key = String(l).toUpperCase();
      var n = Number(row.counts[l]) || 0;
      byLabel[key] = (byLabel[key] || 0) + n;
      total += n;
    });
    if (!total) return null;
    var order = [];
    if (labels && labels.length) {
      labels.forEach(function (l) {
        var key = String(l).toUpperCase();
        if (order.indexOf(key) === -1) order.push(key);
      });
      Object.keys(byLabel).forEach(function (key) {
        if (order.indexOf(key) === -1) order.push(key);
      });
    } else {
      order = Object.keys(byLabel).sort();
    }
    return {
      total: total,
      thin: total < MIN_ANSWERS,
      options: order.map(function (key) {
        var n = byLabel[key] || 0;
        return { label: key, count: n, pct: Math.round((n / total) * 100) };
      })
    };
  }

  function plural(n, one, many) {
    return n === 1 ? one : many;
  }

  function cached(qid) {
    var all = read(CACHE_KEY, {});
    var row = all && all[qid];
    if (!row || typeof row.fetchedAt !== "number") return null;
    // never serve a cached "nobody has answered" result: the first real answer
    // must show up immediately, not when the cache expires
    if (!row.counts || !Object.keys(row.counts).length) return null;
    return row;
  }

  function store(qid, row) {
    var all = read(CACHE_KEY, {});
    if (!all || typeof all !== "object") all = {};
    all[qid] = row;
    write(CACHE_KEY, all);
  }

  function fetchCounts(qid) {
    var base = endpoint();
    if (!base) return Promise.resolve(null);
    var hit = cached(qid);
    if (hit && Date.now() - hit.fetchedAt < CACHE_MS) return Promise.resolve(hit);
    return window
      .fetch(base + "/counts?q=" + encodeURIComponent(qid))
      .then(function (res) {
        if (!res || !res.ok) return null;
        return res.json();
      })
      .then(function (data) {
        if (!data || !data.counts) return null;
        var row = { counts: data.counts, fetchedAt: Date.now() };
        store(qid, row);
        return row;
      })
      .catch(function () {
        return null;
      });
  }

  // The percentage belongs on the option itself, so this paints each option
  // row instead of building a panel. Nothing is painted until somebody has
  // answered the question, and a question nobody has answered looks untouched.
  // the note that stands in for a split nobody has produced yet
  function setNote(optionsEl, text) {
    var host = optionsEl.parentElement;
    if (!host) return;
    var note = host.querySelector(".cohort-note");
    if (!text) { if (note) note.remove(); return; }
    if (!note) {
      note = document.createElement("p");
      note.className = "cohort-note";
      optionsEl.insertAdjacentElement("afterend", note);
    }
    note.textContent = text;
  }

  function clearStats(optionsEl) {
    var stats = optionsEl.querySelectorAll(".option-stat");
    for (var i = 0; i < stats.length; i += 1) stats[i].remove();
    var thin = optionsEl.querySelectorAll(".option.is-thin");
    for (var j = 0; j < thin.length; j += 1) thin[j].classList.remove("is-thin");
  }

  // answered: the split is shown only after the student has committed to an answer,
  // never before, so it cannot colour their choice.
  function paint(optionsEl, qid, labels, answered) {
    if (!optionsEl) return;
    lastRender = { el: optionsEl, qid: qid, labels: labels, answered: answered };
    if (!endpoint()) { setNote(optionsEl, ""); return; }
    if (!answered) { clearStats(optionsEl); setNote(optionsEl, ""); return; }
    fetchCounts(qid).then(function (row) {
      var summary = summarise(row, labels);
      if (!summary) {
        clearStats(optionsEl);
        setNote(optionsEl, "The cohort split appears once other students answer this one.");
        return;
      }
      setNote(optionsEl, "");
      var byLabel = {};
      summary.options.forEach(function (o) { byLabel[o.label] = o; });
      var buttons = optionsEl.querySelectorAll(".option");
      for (var i = 0; i < buttons.length; i += 1) {
        var btn = buttons[i];
        var key = String((btn.dataset && btn.dataset.label) || "").toUpperCase();
        var opt = byLabel[key];
        if (!opt) continue;
        var stat = btn.querySelector(".option-stat");
        if (!stat) {
          stat = document.createElement("span");
          stat.className = "option-stat";
          btn.appendChild(stat);
        }
        stat.textContent = opt.pct + "% \u00b7 " + opt.count + " " + plural(opt.count, "answer", "answers");
        btn.classList.toggle("is-thin", summary.thin);
      }
    });
  }

  window.COHORT = {
    MIN_ANSWERS: MIN_ANSWERS,
    endpoint: endpoint,
    deviceId: deviceId,
    record: record,
    flush: flush,
    optedOut: optedOut,
    setOptOut: setOptOut,
    queue: queue,
    summarise: summarise,
    fetchCounts: fetchCounts,
    paint: paint
  };
})();
