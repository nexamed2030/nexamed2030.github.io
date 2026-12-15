/* NEXAMED site extras: visit counter and the "new content" banner.
   Both are optional: if anything fails, nothing is shown. */
(function () {
  "use strict";

  var DEVICE_KEY = "nexamed.device";
  var BANNER_KEY = "nexamed.banner.seen";
  var ID_RE = /^[A-Za-z0-9-]{8,64}$/;

  function makeId() {
    try {
      if (window.crypto && typeof window.crypto.randomUUID === "function") {
        return window.crypto.randomUUID();
      }
    } catch (err) { /* fall through */ }
    var out = "";
    try {
      var bytes = new Uint8Array(16);
      window.crypto.getRandomValues(bytes);
      for (var i = 0; i < bytes.length; i += 1) {
        out += ("0" + bytes[i].toString(16)).slice(-2);
      }
    } catch (err2) {
      out = "";
    }
    return (out || "d") + "-" + Date.now().toString(16) + "-" + Math.random().toString(16).slice(2, 10);
  }

  var STATS_ENDPOINT = (typeof window.STATS_ENDPOINT === "string" && window.STATS_ENDPOINT)
    || "https://nexamed-cohort.nexamed.workers.dev";
  var STATS_KEY = "nexamed.stats.id";
  var STATS_RE = /^[a-z0-9]{8,40}$/;

  /* a random id for the counter alone: deliberately not the id used for answers,
     so the visit counts and the quiz answers cannot be joined to each other */
  function statsId() {
    try {
      var id = window.localStorage.getItem(STATS_KEY);
      if (id && STATS_RE.test(id)) return id;
      id = "";
      var bytes = new Uint8Array(12);
      window.crypto.getRandomValues(bytes);
      for (var i = 0; i < bytes.length; i += 1) id += ("0" + bytes[i].toString(16)).slice(-2);
      if (!STATS_RE.test(id)) return "";
      window.localStorage.setItem(STATS_KEY, id);
      return id;
    } catch (err) {
      return "";
    }
  }

  function deviceId() {
    try {
      var id = window.localStorage.getItem(DEVICE_KEY);
      if (!id || !ID_RE.test(id)) {
        id = makeId();
        if (!ID_RE.test(id)) return "";
        window.localStorage.setItem(DEVICE_KEY, id);
      }
      return id;
    } catch (err) {
      return "";
    }
  }

  function number(n) {
    try { return n.toLocaleString("en-US"); } catch (err) { return String(n); }
  }

  /* ---------- visit counter ---------- */

  function statsSlot() {
    var existing = document.getElementById("site-stats");
    if (existing) return existing;
    var footer = document.querySelector("footer.site-footer .wrap");
    if (!footer) return null;
    var el = document.createElement("span");
    el.id = "site-stats";
    el.className = "site-stats";
    el.hidden = true;
    footer.appendChild(el);
    return el;
  }

  var REDUCE_MOTION = false;
  try {
    REDUCE_MOTION = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  } catch (err) { /* motion is fine */ }

  function figure(el, key, label, gold) {
    var pair = document.createElement("span");
    pair.className = "site-stats-pair";
    var num = document.createElement("span");
    num.className = "stat-num site-stats-num" + (gold ? " gold" : "");
    num.setAttribute("data-stat", key);
    num.textContent = "0";
    var cap = document.createElement("span");
    cap.className = "stat-label";
    cap.textContent = label;
    pair.append(num, cap);
    el.appendChild(pair);
    return num;
  }

  function setFigure(node, value) {
    if (!node || node.textContent === value) return;
    node.textContent = value;
    if (REDUCE_MOTION) return;
    node.classList.add("is-tick");
    window.setTimeout(function () { node.classList.remove("is-tick"); }, 240);
  }

  function setDeviceLabel(el, n) {
    var num = el.querySelector('[data-stat="devices"]');
    var cap = num && num.parentNode ? num.parentNode.querySelector(".stat-label") : null;
    if (!cap) return;
    var text = n === 1 ? "Device has visited" : "Devices have visited";
    if (cap.textContent !== text) cap.textContent = text;
  }

  function render(el, data) {
    if (!data || typeof data.online !== "number" || typeof data.devices !== "number") return;
    var online = el.querySelector('[data-stat="online"]');
    var devices = el.querySelector('[data-stat="devices"]');
    if (!online || !devices) {
      // first paint: the numbers land solid, no fade on arrival
      el.replaceChildren();
      online = figure(el, "online", "On the site now", true);
      devices = figure(el, "devices", "Devices have visited", false);
      var note = document.createElement("span");
      note.className = "site-stats-note";
      note.textContent = "Counted from a random id on this device. No IP address, no tracking.";
      el.appendChild(note);
      online.textContent = number(data.online);
      devices.textContent = number(data.devices);
      setDeviceLabel(el, data.devices);
      el.hidden = false;
      return;
    }
    // after that, a change fades rather than snaps
    setFigure(online, number(data.online));
    setFigure(devices, number(data.devices));
    setDeviceLabel(el, data.devices);
    el.hidden = false;
  }

  function beat(el, id, marked) {
    var req;
    var url = STATS_ENDPOINT.replace(/\/+$/, "") + "/stats" + (marked ? "?test=1" : "");
    try {
      req = window.fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: id }),
        cache: "no-store",
        keepalive: true
      });
    } catch (err) {
      return;
    }
    req.then(function (res) {
      if (!res || !res.ok) throw new Error("unavailable");
      return res.json();
    }).then(function (data) {
      render(el, data);
    }).catch(function () {
      /* backend unavailable: leave the figure hidden rather than guess */
    });
  }

  /* a screenshot, preview or test browser reads the figure without being counted */
  function automatedBrowser() {
    try {
      if (navigator.webdriver) return true;
    } catch (err) { /* a person's browser */ }
    return false;
  }

  /* our own checks: this browser is marked once and stays marked, so a QA,
     preview or screenshot visit is answered but can never be counted */
  var QA_KEY = "nexamed_qa";
  function qaMarked() {
    var marked = false;
    try {
      if (/[?&]test=1(&|$)/.test(window.location.search)) {
        marked = true;
        if (window.localStorage) window.localStorage.setItem(QA_KEY, "1");
      }
      if (window.localStorage && window.localStorage.getItem(QA_KEY) === "1") marked = true;
    } catch (err) { /* storage blocked: no marker, ordinary visitor */ }
    return marked;
  }

  function peek(el, marked) {
    var req;
    var url = STATS_ENDPOINT.replace(/\/+$/, "") + "/stats" + (marked ? "?test=1" : "");
    try {
      req = window.fetch(url, { cache: "no-store" });
    } catch (err) {
      return;
    }
    req.then(function (res) {
      if (!res || !res.ok) throw new Error("unavailable");
      return res.json();
    }).then(function (data) {
      render(el, data);
    }).catch(function () {
      /* backend unavailable: leave the figure hidden rather than guess */
    });
  }

  function startStats() {
    var el = statsSlot();
    if (!el) return;
    var marked = qaMarked();
    if (automatedBrowser()) {
      peek(el, true);
      return;
    }
    var id = statsId();
    if (!id) return;
    beat(el, id, marked);
    window.setInterval(function () {
      if (document.visibilityState === "visible") beat(el, id, marked);
    }, 60000);
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible") beat(el, id, marked);
    });
  }

  /* ---------- announcement banner ---------- */

  function showBanner(item) {
    if (!item || !item.title) return;
    var seen = "";
    try { seen = window.localStorage.getItem(BANNER_KEY) || ""; } catch (err) { /* ignore */ }
    if (item.id && seen === item.id) return;

    var bar = document.createElement("div");
    bar.className = "news-banner";
    bar.setAttribute("role", "region");
    bar.setAttribute("aria-label", "What's new");

    var inner = document.createElement("div");
    inner.className = "news-banner-inner";

    var label = document.createElement("span");
    label.className = "news-banner-label";
    label.textContent = "New";

    var text = document.createElement("span");
    text.className = "news-banner-text";
    var line = item.text ? item.title + " \u2014 " + item.text : item.title;
    if (item.href) {
      var link = document.createElement("a");
      link.href = item.href;
      link.textContent = line;
      text.appendChild(link);
    } else {
      text.textContent = line;
    }

    var close = document.createElement("button");
    close.type = "button";
    close.className = "news-banner-close";
    close.setAttribute("aria-label", "Dismiss announcement");
    close.textContent = "\u00d7";
    close.addEventListener("click", function () {
      bar.parentNode && bar.parentNode.removeChild(bar);
      try { window.localStorage.setItem(BANNER_KEY, item.id || "seen"); } catch (err) { /* ignore */ }
    });

    inner.appendChild(label);
    inner.appendChild(text);
    inner.appendChild(close);
    bar.appendChild(inner);
    document.body.insertBefore(bar, document.body.firstChild);
  }

  function newestFreshItem(items) {
    var now = Date.now();
    var best = null;
    (items || []).forEach(function (item) {
      if (!item || !item.title || !item.date) return;
      var when = Date.parse(item.date + "T00:00:00Z");
      if (isNaN(when)) return;
      var ageDays = (now - when) / 86400000;
      if (ageDays < -1 || ageDays > 7) return;
      if (!best || when > Date.parse(best.date + "T00:00:00Z")) best = item;
    });
    return best;
  }

  function startBanner() {
    var req;
    try { req = window.fetch("/announcements.json", { cache: "no-store" }); } catch (err) { return; }
    req.then(function (res) {
      if (!res || !res.ok) throw new Error("no announcements");
      return res.json();
    }).then(function (data) {
      showBanner(newestFreshItem(data && data.items));
    }).catch(function () {
      /* no banner rather than a stale one */
    });
  }

  /* small-screen menu: the header nav is desktop only, so below 720px the same
     links live behind one button. Built from the nav that is already in the page,
     so there is one source of truth for what the nav holds. */
  function startMenu() {
    var header = document.querySelector(".site-header");
    var inner = header && header.querySelector(".header-inner");
    var nav = header && header.querySelector(".header-nav");
    if (!header || !inner || !nav) return;
    if (inner.querySelector(".nav-toggle")) return;

    var anchors = nav.querySelectorAll("a");
    if (!anchors.length) return;

    var panel = document.createElement("div");
    panel.className = "nav-menu";
    panel.id = "site-menu";
    panel.hidden = true;

    function close() {
      if (panel.hidden) return;
      panel.hidden = true;
      button.setAttribute("aria-expanded", "false");
      document.body.classList.remove("nav-open");
    }

    function open() {
      panel.hidden = false;
      button.setAttribute("aria-expanded", "true");
      document.body.classList.add("nav-open");
    }

    var button = document.createElement("button");
    button.type = "button";
    button.className = "nav-toggle";
    button.setAttribute("aria-expanded", "false");
    button.setAttribute("aria-controls", "site-menu");
    button.setAttribute("aria-label", "Menu");
    button.innerHTML = '<span class="nav-toggle-bar"></span><span class="nav-toggle-bar"></span><span class="nav-toggle-bar"></span>';

    for (var i = 0; i < anchors.length; i += 1) {
      var a = anchors[i];
      var item = document.createElement("a");
      item.href = a.getAttribute("href");
      if (a.classList.contains("header-cta")) {
        var full = a.querySelector(".cta-full");
        item.className = "nav-menu-cta";
        item.textContent = (full ? full.textContent : a.textContent).trim() + " \u2192";
      } else {
        item.textContent = a.textContent.replace(/\u2190/g, "").trim();
      }
      item.addEventListener("click", close);
      panel.appendChild(item);
    }

    button.addEventListener("click", function (e) {
      e.stopPropagation();
      if (panel.hidden) open(); else close();
    });
    document.addEventListener("click", function (e) {
      if (panel.hidden) return;
      if (panel.contains(e.target) || button.contains(e.target)) return;
      close();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !panel.hidden) { close(); button.focus(); }
    });
    window.addEventListener("resize", function () {
      if (window.innerWidth > 720) close();
    });

    inner.appendChild(button);
    header.appendChild(panel);
  }

  /* the site is installable: register the shell worker, quietly */
  function startWorker() {
    if (!("serviceWorker" in navigator)) return;
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("/sw.js").then(function (reg) {
        watchForUpdate(reg);
        // look for a new version now, and again when the tab comes back
        reg.update().catch(function () { /* offline: nothing to check */ });
        document.addEventListener("visibilitychange", function () {
          if (document.visibilityState === "visible") {
            reg.update().catch(function () { /* still offline */ });
          }
        });
      }).catch(function () {
        /* no worker, no install prompt; the site works exactly as before */
      });
    });
  }

  /* ---------------------------------------------------------------- update
     A deploy is picked up on the next open because pages are network-first.
     This is for the tab that is already open: it says a new version is here,
     and offers one clean reload. Ignored, it waits and applies on the next
     open; it never nags. */
  var HAD_CONTROLLER = !!(navigator.serviceWorker && navigator.serviceWorker.controller);
  var UPD_DISMISSED = "nexamed.update.dismissed";
  var UPD_PLACE = "nexamed.update.place";
  var updNote = null;

  function dismissed() {
    try { return sessionStorage.getItem(UPD_DISMISSED) === "1"; } catch (err) { return false; }
  }

  function buildNote() {
    if (updNote) return updNote;
    var box = document.createElement("div");
    box.className = "update-note";
    box.id = "update-note";
    box.setAttribute("role", "status");
    box.innerHTML = '<span class="update-note-text">'
      + '<span lang="ar" dir="rtl">نسخة جديدة متاحة</span>'
      + '<span class="update-note-en">A new version is available</span>'
      + '</span>'
      + '<button class="update-note-go" type="button" lang="ar">تحديث<span class="update-note-sep" aria-hidden="true"> · </span><span class="update-note-en">Update</span></button>'
      + '<button class="update-note-x" type="button" aria-label="Dismiss this notice">\u2715</button>';
    box.querySelector(".update-note-x").addEventListener("click", function () {
      box.classList.remove("is-shown");
      try { sessionStorage.setItem(UPD_DISMISSED, "1"); } catch (err) { /* it just may come back */ }
    });
    box.querySelector(".update-note-go").addEventListener("click", function () {
      box.classList.remove("is-shown");
      // keep the place across the reload
      try {
        sessionStorage.setItem(UPD_PLACE, JSON.stringify({
          href: location.pathname + location.search, y: window.scrollY || 0, at: Date.now()
        }));
      } catch (err) { /* nothing to restore */ }
      var reg = box._reg;
      var waiting = reg && reg.waiting;
      if (waiting) {
        var done = false;
        navigator.serviceWorker.addEventListener("controllerchange", function () {
          if (done) return;
          done = true;
          location.reload();
        });
        waiting.postMessage({ type: "SKIP_WAITING" });
        // if the handshake is slow, reload anyway: the new version is already installed
        setTimeout(function () { if (!done) { done = true; location.reload(); } }, 2500);
      } else {
        location.reload();
      }
    });
    document.body.appendChild(box);
    updNote = box;
    return box;
  }

  function showNote(reg) {
    if (dismissed()) return;
    var box = buildNote();
    box._reg = reg;
    requestAnimationFrame(function () { box.classList.add("is-shown"); });
  }

  function watchForUpdate(reg) {
    if (reg.waiting && HAD_CONTROLLER) showNote(reg);
    // the worker itself says when a new version has taken over
    navigator.serviceWorker.addEventListener("message", function (event) {
      if (event.data && event.data.type === "NEXAMED_UPDATED" && HAD_CONTROLLER) {
        showNote(reg);
      }
    });
    reg.addEventListener("updatefound", function () {
      var fresh = reg.installing;
      if (!fresh) return;
      fresh.addEventListener("statechange", function () {
        // a worker only means "new version" if one was already in charge
        if (fresh.state === "installed" && HAD_CONTROLLER) showNote(reg);
      });
    });
    navigator.serviceWorker.addEventListener("controllerchange", function () {
      if (updNote && updNote.classList.contains("is-shown")) return; /* the reload path handles it */
    });
  }

  /* put them back where they were after an update reload */
  function restorePlace() {
    var raw = null;
    try { raw = sessionStorage.getItem(UPD_PLACE); } catch (err) { return; }
    if (!raw) return;
    var saved;
    try { saved = JSON.parse(raw); } catch (err) { return; }
    try { sessionStorage.removeItem(UPD_PLACE); } catch (err) { /* fine */ }
    if (!saved || saved.href !== location.pathname + location.search) return;
    if (Date.now() - saved.at > 120000) return;
    if (saved.y > 0) window.scrollTo(0, saved.y);
  }

  /* ---------- each lecture's summary file ---------- */

  /* One link per lecture row, to the summary file that covers that lecture and
     no other. Keyed by the row's video id, so a rebuilt chapter page keeps its
     links, and a lecture with no file simply has no entry and no link. */
  /* the one-line summary that sits under a lecture's title, keyed by the row's
     own video id: two doctors have lectures with similar names, so the id is the
     only safe key */
  var LECTURE_LINE = {
    "-_nCzaXhUKo": "Opens with the four basic tissues, the general features of epithelium and how it is classified, then simple squamous, cuboidal and columnar and the places each one lines.",
    "_hcnkrs9lDg": "The simple epithelium itself: squamous, cuboidal and columnar, the sites of each, and the general features that come before them.",
    "-XENuno86TU": "The layered epithelium and its four kinds, squamous keratinized and non-keratinized, cuboidal, columnar and transitional, with the sites of each.",
    "67J9zv_taWU": "Why one layer of crowded cells looks layered, and the two places it lines: the male genital tract and the respiratory system.",
    "5zQGVKyrLYI": "Glands and the six criteria the book sorts them by, with the example given for every class.",
    "j-hBrjCqaaM": "Glandular epithelium criterion by criterion: number of cells, ducts, mode of secretion, nature of the secretion, shape of the secretory portion, branching.",
    "PFdUm8rnE-E": "Glandular epithelium: how the surface epithelium becomes a gland, and how the book classifies what it secretes.",
    "o_cZo1WyAeA": "Neuroepithelium, germinal epithelium and myoepithelial cells, then the functions of epithelium. The file stops at printed 158; the surfaces of the cell are in the Epithelial polarity lecture.",
    "jW7O92lf-No": "Cell polarity: the apical, basal and lateral surfaces and the modification each one carries.",
    "nH-5a0XRNS0": "Polarity carried further, surface by surface, with what sits on each one.",
    "K-kgNLdWJ9A": "The three surfaces of the cell and what sits on each: microvilli and cilia on the apical surface, the basal surface, then the basement membrane and how the cell anchors to it. The lateral surface is left to the next lecture.",
    "1gqMiXc-CK8": "The nucleus from its envelope and pores through chromatin, the nucleosome and the two forms of chromatin, to karyotyping, the Barr body and the nucleolus.",
  };

  /* rows we cannot point at a file, and why, in the page's own voice */
  var LECTURE_NOTE = {
    "5PraXRNvCJ8": "No file built for this lecture yet",
    "GRlfphFQfnA": "No file built for this lecture yet",
    "4lzg_gdqYtg": "No file built for this lecture yet",
    "mKCyq9JF09g": "No file built for this lecture yet",
  };

  var LECTURE_SUMMARY = {
    "Lb-Of1GQwbA": "/assets/materials/biochem/pdf/NEXAMED-Carbohydrate-Lecture-01-Introduction.pdf",
    "x3QNUR_xZb8": "/assets/materials/biochem/pdf/NEXAMED-Carbohydrate-Lecture-02-Monosaccharides.pdf",
    "TR4vCZunkCw": "/assets/materials/biochem/pdf/NEXAMED-Carbohydrate-Lecture-03-Disaccharides.pdf",
    "4dxdrpV4Jhw": "/assets/materials/biochem/pdf/NEXAMED-Carbohydrate-Lecture-04-Polysaccharides.pdf",
    "NkxfEgESwzI": "/assets/materials/biochem/pdf/NEXAMED-Lipid-Lecture-01-Simple-Lipids.pdf",
    "iHTGUIulICg": "/assets/materials/biochem/pdf/NEXAMED-Lipid-Lecture-02-Complex-Lipids.pdf",
    "Y86TR9pvgPg": "/assets/materials/biochem/pdf/NEXAMED-Lipid-Lecture-03-Derived-Lipids.pdf",
    /* epithelium: the section files, one per section of the book */
    "-_nCzaXhUKo": "/assets/materials/histology/pdf/NEXAMED-Histology-Simple-epithelium.pdf",
    "_hcnkrs9lDg": "/assets/materials/histology/pdf/NEXAMED-Histology-Simple-epithelium.pdf",
    "-XENuno86TU": "/assets/materials/histology/pdf/NEXAMED-Histology-Stratified-epithelium.pdf",
    "67J9zv_taWU": "/assets/materials/histology/pdf/NEXAMED-Histology-Pseudostratified-columnar-epithelium.pdf",
    "5zQGVKyrLYI": "/assets/materials/histology/pdf/NEXAMED-Histology-Glandular-epithelium.pdf",
    "j-hBrjCqaaM": "/assets/materials/histology/pdf/NEXAMED-Histology-Glandular-epithelium.pdf",
    "PFdUm8rnE-E": "/assets/materials/histology/pdf/NEXAMED-Histology-Glandular-epithelium.pdf",
    "o_cZo1WyAeA": "/assets/materials/histology/pdf/NEXAMED-Histology-Special-types-of-epithelium.pdf",
    /* the polarity lecture is the file behind both Nada rows, Epithelium 3 and Epithelium 4 */
    "jW7O92lf-No": "/assets/materials/histology/pdf/NEXAMED-Histology-Lecture-06-Epithelial-polarity.pdf",
    "nH-5a0XRNS0": "/assets/materials/histology/pdf/NEXAMED-Histology-Lecture-06-Epithelial-polarity.pdf",
    /* Sami's own Epithelial Polarity row, and his The Nucleus lecture */
    "K-kgNLdWJ9A": "/assets/materials/histology/pdf/NEXAMED-Histology-Lecture-06-Epithelial-polarity.pdf",
    "1gqMiXc-CK8": "/assets/materials/histology/pdf/NEXAMED-Histology-Lecture-05-The-nucleus.pdf",
    /* chapter 11 protein, split into its four lecture topics */
    "Zt6NNhCnScw": "/assets/materials/biochem/pdf/NEXAMED-Protein-Lecture-01-Amino-acids.pdf",
    "dC1lF_hvFUA": "/assets/materials/biochem/pdf/NEXAMED-Protein-Lecture-01-Amino-acids.pdf",
    "ox4tN81UJ2A": "/assets/materials/biochem/pdf/NEXAMED-Protein-Lecture-02-Properties-and-peptides.pdf",
    "XZxpxZIwZu0": "/assets/materials/biochem/pdf/NEXAMED-Protein-Lecture-02-Properties-and-peptides.pdf",
    "3aPESKT47_8": "/assets/materials/biochem/pdf/NEXAMED-Protein-Lecture-03-Structure.pdf",
    "IEvToNuvoME": "/assets/materials/biochem/pdf/NEXAMED-Protein-Lecture-03-Structure.pdf",
    "UNf1Bm-brfs": "/assets/materials/biochem/pdf/NEXAMED-Protein-Lecture-04-Denaturation-classification-collagen.pdf",
    /* chapter 12 enzymes, lecture 01 and lecture 02 */
    "1r4Oirp4ASU": "/assets/materials/biochem/pdf/NEXAMED-Enzymes-Lecture-01-Definition-specificity-mechanism.pdf",
    "dvtd6BoNXrk": "/assets/materials/biochem/pdf/NEXAMED-Enzymes-Lecture-01-Definition-specificity-mechanism.pdf",
    "DlNp-tiXYcc": "/assets/materials/biochem/pdf/NEXAMED-Enzymes-Lecture-02-Factors-affecting-the-rate.pdf",
    "wRiN04oXDPw": "/assets/materials/biochem/pdf/NEXAMED-Enzymes-Lecture-03-Control-and-Isoenzymes.pdf",
    "DtJEzdOv_DY": "/assets/materials/biochem/pdf/NEXAMED-Enzymes-Lecture-03-Control-and-Isoenzymes.pdf",
    "3YNdktztDRI": "/assets/materials/biochem/pdf/NEXAMED-Enzymes-Lecture-04-Clinical-importance-classification-coenzymes.pdf",
    /* chapter 15, an inferred placement: the row already carries its own note */
    "ZagKIql4w0I": "/assets/materials/biochem/pdf/NEXAMED-Molecular-Biology-Lecture-02-Nucleic-acid-structure.pdf",
    "ggXTjVe62_M": "/assets/materials/biochem/pdf/NEXAMED-Molecular-Biology-Lecture-03-DNA-replication.pdf",
    "aDCGkBDea1w": "/assets/materials/biochem/pdf/NEXAMED-Molecular-Biology-Lecture-05-Transcription.pdf",
    /* QfuMpNp2Mm0: a lecture that spans 2 of our files, in reading order */
    "QfuMpNp2Mm0": ["/assets/materials/biochem/pdf/NEXAMED-Carbohydrate-Lecture-01-Introduction.pdf", "/assets/materials/biochem/pdf/NEXAMED-Carbohydrate-Lecture-02-Monosaccharides.pdf"],
    /* s0-EU427jUQ: a lecture that spans 3 of our files, in reading order */
    "s0-EU427jUQ": ["/assets/materials/biochem/pdf/NEXAMED-Carbohydrate-Lecture-02-Monosaccharides.pdf", "/assets/materials/biochem/pdf/NEXAMED-Carbohydrate-Lecture-03-Disaccharides.pdf", "/assets/materials/biochem/pdf/NEXAMED-Carbohydrate-Lecture-04-Polysaccharides.pdf"],
    /* VvVlLDLIqp4: a lecture that spans 1 of our files, in reading order */
    "VvVlLDLIqp4": ["/assets/materials/biochem/pdf/NEXAMED-Carbohydrate-Lecture-04-Polysaccharides.pdf"],
    /* OcPO2pI0vyM: a lecture that spans 1 of our files, in reading order */
    "OcPO2pI0vyM": ["/assets/materials/biochem/pdf/NEXAMED-Lipid-Lecture-01-Simple-Lipids.pdf"],
    /* 3ik0Hz11fvQ: a lecture that spans 2 of our files, in reading order */
    "3ik0Hz11fvQ": ["/assets/materials/biochem/pdf/NEXAMED-Lipid-Lecture-02-Complex-Lipids.pdf", "/assets/materials/biochem/pdf/NEXAMED-Lipid-Lecture-03-Derived-Lipids.pdf"],
    /* rgniz_XC2MA: a lecture that spans 2 of our files, in reading order */
    "rgniz_XC2MA": ["/assets/materials/biochem/pdf/NEXAMED-Molecular-Biology-Lecture-01-Nucleotide-chemistry.pdf", "/assets/materials/biochem/pdf/NEXAMED-Molecular-Biology-Lecture-02-Nucleic-acid-structure.pdf"],
    /* 4iJqTuABWtk: a lecture that spans 1 of our files, in reading order */
    "4iJqTuABWtk": ["/assets/materials/biochem/pdf/NEXAMED-Molecular-Biology-Lecture-03-DNA-replication.pdf"],
    /* 1YtZZsCfh5w: a lecture that spans 2 of our files, in reading order */
    "1YtZZsCfh5w": ["/assets/materials/biochem/pdf/NEXAMED-Molecular-Biology-Lecture-05-Transcription.pdf", "/assets/materials/biochem/pdf/NEXAMED-Molecular-Biology-Lecture-06-Protein-biosynthesis.pdf"],
    /* vUa7irfzpic: a lecture that spans 2 of our files, in reading order */
    "vUa7irfzpic": ["/assets/materials/biochem/pdf/NEXAMED-Molecular-Biology-Lecture-07-Regulation-of-gene-expression.pdf", "/assets/materials/biochem/pdf/NEXAMED-Molecular-Biology-Lecture-08-Gene-mutations.pdf"],
    /* chapter 13 cell signaling: Dr Mohamed Salama's one lecture */
    "dqTnbY4WITI": "/assets/materials/biochem/pdf/NEXAMED-Molecular-Biology-Lecture-09-Cell-signaling.pdf",
    "ObNJdMSJeog": "/assets/materials/biochem/pdf/NEXAMED-Enzymes-Lecture-02-Factors-affecting-the-rate.pdf"
  };

  /* the same, for Dr El-Agha's readings, which are audio rows with no video id */
  var READING_SUMMARY = {
    /* CHO 1: the paper reading, summarised from Chapter 1 like the rest */
    "agha-read-1.m4a": "/assets/materials/biochem/pdf/NEXAMED-Carbohydrate-Lecture-01-Introduction.pdf",
    /* CHO 3 is the recorded lecture, and its ground runs across two of the files, in reading order */
    "agha-cho3-lecture.m4a": ["/assets/materials/biochem/pdf/NEXAMED-Carbohydrate-Lecture-03-Disaccharides.pdf", "/assets/materials/biochem/pdf/NEXAMED-Carbohydrate-Lecture-04-Polysaccharides.pdf"],
    "agha-read-2.m4a": "/assets/materials/biochem/pdf/NEXAMED-Carbohydrate-Lecture-02-Monosaccharides.pdf",
    "agha-read-4.m4a": "/assets/materials/biochem/pdf/NEXAMED-Carbohydrate-Lecture-04-Polysaccharides.pdf",
    "agha-read-5.m4a": "/assets/materials/biochem/pdf/NEXAMED-Lipid-Lecture-01-Simple-Lipids.pdf",
    "agha-read-6.m4a": "/assets/materials/biochem/pdf/NEXAMED-Lipid-Lecture-02-Complex-Lipids.pdf",
    "agha-read-7.m4a": "/assets/materials/biochem/pdf/NEXAMED-Lipid-Lecture-03-Derived-Lipids.pdf",
    "agha-read-8.m4a": "/assets/materials/biochem/pdf/NEXAMED-Protein-Lecture-01-Amino-acids.pdf",
    "agha-read-9.m4a": "/assets/materials/biochem/pdf/NEXAMED-Protein-Lecture-02-Properties-and-peptides.pdf",
    "agha-read-10.m4a": "/assets/materials/biochem/pdf/NEXAMED-Protein-Lecture-03-Structure.pdf",
    "agha-read-11.m4a": "/assets/materials/biochem/pdf/NEXAMED-Protein-Lecture-04-Denaturation-classification-collagen.pdf",
    "agha-read-12.m4a": "/assets/materials/biochem/pdf/NEXAMED-Enzymes-Lecture-01-Definition-specificity-mechanism.pdf",
    "agha-read-13.m4a": "/assets/materials/biochem/pdf/NEXAMED-Enzymes-Lecture-02-Factors-affecting-the-rate.pdf",
    "agha-read-14.m4a": "/assets/materials/biochem/pdf/NEXAMED-Enzymes-Lecture-03-Control-and-Isoenzymes.pdf",
    "agha-read-15.m4a": "/assets/materials/biochem/pdf/NEXAMED-Enzymes-Lecture-04-Clinical-importance-classification-coenzymes.pdf"
  };

  /* every summary control sits on its own line under the title, so the column
     reads the same whether a row opens one file or three */
  function sumLine(node) {
    var line = document.createElement("span");
    line.className = "lec-sum-line";
    line.appendChild(node);
    return line;
  }

  function summaryLink(href) {
    var a = document.createElement("a");
    a.className = "lec-file";
    a.href = href;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.setAttribute("aria-label", "Open this lecture's summary as a PDF, in a new tab");
    a.appendChild(document.createTextNode("Summary "));
    var arrow = document.createElement("span");
    arrow.setAttribute("aria-hidden", "true");
    arrow.innerHTML = "&#8599;";
    a.appendChild(arrow);
    return sumLine(a);
  }

  /* a lecture that runs across more than one file: the word Summary, then the
     parts in reading order, so the row shows a small ordered set */
  function summarySet(hrefs) {
    var wrap = document.createElement("span");
    wrap.className = "lec-sum-line";
    var lead = document.createElement("span");
    lead.className = "lec-file-lead";
    lead.appendChild(document.createTextNode("Summary"));
    wrap.appendChild(lead);
    for (var i = 0; i < hrefs.length; i += 1) {
      var a = document.createElement("a");
      a.className = "lec-file lec-file--part";
      a.href = hrefs[i];
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.setAttribute("data-summary", "1");
      a.setAttribute("aria-label",
        "Open part " + (i + 1) + " of " + hrefs.length + " of this lecture's summary, in a new tab");
      a.appendChild(document.createTextNode(String(i + 1)));
      wrap.appendChild(a);
    }
    return wrap;
  }

  function linksOf(value) {
    if (!value) return [];
    return Object.prototype.toString.call(value) === "[object Array]" ? value : [value];
  }

  function noSummary(className) {
    var note = document.createElement("span");
    note.className = className;
    note.setAttribute("data-nosummary", "1");
    note.appendChild(document.createTextNode("No summary yet"));
    return note;
  }

  function saysNone(li) {
    return !!li.querySelector('[data-nosummary="1"]');
  }

  function startSummaries() {
    /* a file can cover more than one lecture, and a page lists every lecture it
       covers. Each file is offered once per page: the first row that carries it
       links to it, and a later row says which lecture already offers it */
    var offered = {};

    function rowLabel(li) {
      var n = li.querySelector(".lec-name") || li.querySelector(".read-name") || li.querySelector(".video-name");
      var text = n ? n.textContent.replace(/\s+/g, " ").trim() : "";
      var parts = text.split("\u00b7").map(function (x) { return x.trim(); }).filter(Boolean);
      if (parts.length > 1) return parts[0] + " \u00b7 " + parts[parts.length - 1];
      return parts[0] || text;
    }

    function xrefNode(text, cls) {
      var ref = document.createElement("span");
      ref.className = cls;
      ref.setAttribute("data-xref", "1");
      ref.appendChild(document.createTextNode(text));
      return ref;
    }

    function xrefLine(name) {
      var line = document.createElement("span");
      line.className = "lec-sum-line";
      line.appendChild(xrefNode("Summary: same file as " + name + " above", "lec-xref"));
      return line;
    }

    function dropLink(li, href) {
      var a = li.querySelector('a[href="' + href + '"]');
      if (!a) return;
      var holder = a.parentElement;
      if (holder && holder.className === "lec-sum-line" && holder.children.length === 1) {
        holder.parentNode.removeChild(holder);
      } else {
        a.parentNode.removeChild(a);
      }
    }

    /* one file: link it the first time it appears on the page, point at the
       lecture that carries it every time after */
    function oneFile(li, href) {
      var existing = li.querySelector('a[href="' + href + '"]');
      if (offered[href]) {
        dropLink(li, href);
        if (!li.querySelector('[data-xref="1"]')) li.appendChild(xrefLine(offered[href]));
        return;
      }
      offered[href] = rowLabel(li);
      if (existing) {
        // the row already carries the file under another name: give it the one
        // wording used everywhere instead of a second link to the same PDF
        existing.setAttribute("data-summary", "1");
        existing.setAttribute("aria-label", "Open this lecture's summary as a PDF, in a new tab");
        existing.innerHTML = 'Summary <span aria-hidden="true">&#8599;</span>';
        if (!existing.parentElement || existing.parentElement.className !== "lec-sum-line") {
          var line = document.createElement("span");
          line.className = "lec-sum-line";
          existing.parentNode.insertBefore(line, existing);
          line.appendChild(existing);
        }
        return;
      }
      if (li.querySelector(".lec-file")) return;
      var player = li.querySelector(".lec-player");
      li.insertBefore(summaryLink(href), player || null);
    }

    /* a lecture that runs across several files: the parts in reading order,
       linking the ones this page has not offered yet and naming the lecture
       that already offers the rest */
    function manyFiles(li, files) {
      if (li.querySelector('[data-set="1"]') || li.querySelector('[data-xref="1"]')) return;
      var wrap = document.createElement("span");
      wrap.className = "lec-sum-line";
      wrap.setAttribute("data-set", "1");
      var lead = document.createElement("span");
      lead.className = "lec-file-lead";
      lead.appendChild(document.createTextNode("Summary"));
      wrap.appendChild(lead);
      for (var i = 0; i < files.length; i += 1) {
        var href = files[i];
        if (offered[href]) {
          wrap.appendChild(xrefNode((i + 1) + ": same as " + offered[href], "lec-xref lec-xref--part"));
          continue;
        }
        offered[href] = rowLabel(li);
        var a = document.createElement("a");
        a.className = "lec-file lec-file--part";
        a.href = href;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.setAttribute("data-summary", "1");
        a.setAttribute("aria-label",
          "Open part " + (i + 1) + " of " + files.length + " of this lecture's summary, in a new tab");
        a.appendChild(document.createTextNode(String(i + 1)));
        wrap.appendChild(a);
      }
      var holder = li.querySelector(".lec-player");
      li.insertBefore(wrap, holder || null);
    }

    var rows = document.querySelectorAll(".lec[data-vid]");
    for (var i = 0; i < rows.length; i += 1) {
      var li = rows[i].parentElement;
      if (!li) continue;
      var vid = rows[i].getAttribute("data-vid");
      var text = LECTURE_LINE[vid];
      if (text && !li.querySelector(".lec-line")) {
        var line = document.createElement("span");
        line.className = "lec-line";
        line.appendChild(document.createTextNode(text));
        li.insertBefore(line, rows[i].nextSibling);
      }
      var files = linksOf(LECTURE_SUMMARY[vid]);
      if (!files.length) {
        if (!saysNone(li) && !li.querySelector(".lec-file")) {
          var why = LECTURE_NOTE[vid];
          if (why) {
            var note = document.createElement("span");
            note.className = "lec-note";
            note.setAttribute("data-nosummary", "1");
            note.appendChild(document.createTextNode(why));
            li.appendChild(sumLine(note));
          } else {
            li.appendChild(sumLine(noSummary("lec-note")));
          }
        }
        continue;
      }
      if (files.length === 1) oneFile(li, files[0]);
      else manyFiles(li, files);
    }

    // the same rows on the all-videos pages, which use their own classes
    var vids = document.querySelectorAll(".video[data-vid]");
    for (var v = 0; v < vids.length; v += 1) {
      var vli = vids[v].parentElement;
      if (!vli) continue;
      var vfiles = linksOf(LECTURE_SUMMARY[vids[v].getAttribute("data-vid")]);
      if (!vfiles.length) {
        if (!saysNone(vli)) vli.appendChild(noSummary("video-note"));
        continue;
      }
      if (vli.querySelector('a[data-summary="1"]') || vli.querySelector('[data-xref="1"]')) continue;
      var vname = rowLabel(vli);
      var ext = vli.querySelector(".video-ext");
      for (var k = 0; k < vfiles.length; k += 1) {
        var vhref = vfiles[k];
        if (offered[vhref]) {
          vli.appendChild(xrefNode(
            (vfiles.length > 1 ? "Summary " + (k + 1) + ": same as " : "Summary: same file as ") +
            offered[vhref] + " above", "video-xref"));
          continue;
        }
        offered[vhref] = vname;
        var va = document.createElement("a");
        va.className = "video-ext";
        va.setAttribute("data-summary", "1");
        va.href = vhref;
        va.target = "_blank";
        va.rel = "noopener noreferrer";
        va.setAttribute("aria-label",
          "Open part " + (k + 1) + " of this lecture's summary as a PDF, in a new tab");
        va.innerHTML = (vfiles.length > 1 ? "Summary " + (k + 1) : "Summary") +
                       ' <span aria-hidden="true">&#8599;</span>';
        if (ext) {
          vli.insertBefore(va, ext.nextSibling);
          ext = va;
        } else {
          vli.appendChild(va);
        }
      }
    }

    var readings = document.querySelectorAll(".lec-list audio");
    for (var j = 0; j < readings.length; j += 1) {
      var src = readings[j].getAttribute("src") || "";
      var rname = src.split("?")[0].split("/").pop();
      var rfiles = linksOf(READING_SUMMARY[rname]);
      var row = readings[j].parentElement;
      if (!row) continue;
      if (!rfiles.length) {
        if (!saysNone(row)) row.appendChild(noSummary("lec-note"));
        continue;
      }
      if (row.querySelector(".lec-file")) continue;
      if (rfiles.length === 1) oneFile(row, rfiles[0]);
      else manyFiles(row, rfiles);
    }
  }

  function init() {
    startBanner();
    startSummaries();
    startStats();
    startMenu();
    startWorker();
    restorePlace();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
