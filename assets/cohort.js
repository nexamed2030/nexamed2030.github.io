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
    if (!qid || !label) return;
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
    if (!base || optedOut() || flushing) return Promise.resolve(false);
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
            if (q[k].qid === lastRender.qid) { render(lastRender.el, lastRender.qid, lastRender.labels); break; }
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

  function render(el, qid, labels) {
    if (!el) return;
    lastRender = { el: el, qid: qid, labels: labels };
    if (!endpoint()) {
      el.hidden = true;
      return;
    }
    fetchCounts(qid).then(function (row) {
      var summary = summarise(row, labels);
      el.replaceChildren();
      if (!summary) {
        el.hidden = true;
        return;
      }
      el.hidden = false;
      el.classList.toggle("is-thin", summary.thin);
      var head = document.createElement("p");
      head.className = "cohort-head";
      head.textContent =
        "How the cohort answered · " + summary.total + " " + plural(summary.total, "answer", "answers");
      el.appendChild(head);
      summary.options.forEach(function (opt) {
        var row = document.createElement("div");
        row.className = "cohort-row";
        var label = document.createElement("span");
        label.className = "cohort-label";
        label.textContent = opt.label;
        var track = document.createElement("span");
        track.className = "cohort-track";
        var fill = document.createElement("span");
        fill.className = "cohort-fill";
        fill.style.width = opt.pct + "%";
        track.appendChild(fill);
        var value = document.createElement("span");
        value.className = "cohort-value";
        value.textContent = opt.pct + "% · " + opt.count + " " + plural(opt.count, "answer", "answers");
        row.append(label, track, value);
        el.appendChild(row);
      });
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
    render: render
  };
})();
