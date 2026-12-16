/* NEXAMED offline recordings.
   Two separate things, deliberately kept apart:
     1. Download  - a plain link to our own file, so the phone saves it and plays it
                    with no connection at all, outside the site.
     2. Offline   - asks the service worker to keep the file, so it plays inside the
                    site with no connection. Only ever when the student asks for it.
   YouTube embeds are never offered here: they cannot be stored, and pretending
   otherwise would be a lie the student would discover on a train. */
(function () {
  "use strict";

  var CACHE = "nexamed-media-v1";
  var KEY = "nexamed.offline.media";
  var HEADROOM = 8 * 1024 * 1024;   // never fill the quota to the brim

  function saved() {
    try {
      var raw = JSON.parse(window.localStorage.getItem(KEY) || "{}");
      return raw && typeof raw === "object" ? raw : {};
    } catch (err) { return {}; }
  }
  function setSaved(map) {
    try { window.localStorage.setItem(KEY, JSON.stringify(map)); } catch (err) { /* the page still works */ }
  }
  function bytes(n) {
    if (!n || n < 1024) return (n || 0) + " B";
    if (n < 1048576) return Math.round(n / 1024) + " KB";
    return (n / 1048576).toFixed(1) + " MB";
  }
  function fileName(url) {
    var base = url.split("/").pop().split("?")[0];
    var m = base.match(/^agha-read-(\d+)\.m4a$/i);
    if (m) return "NEXAMED-Agha-reading-" + m[1] + ".m4a";
    if (/co-enzymes\.mp4$/i.test(base)) return "NEXAMED-co-enzymes.mp4";
    return "NEXAMED-" + base;
  }
  function sizeOf(url) {
    return fetch(url, { method: "HEAD" }).then(function (r) {
      var n = Number(r.headers.get("content-length") || 0);
      return n > 0 ? n : 0;
    }).catch(function () { return 0; });
  }

  var total = null;

  function summary() {
    if (!total) {
      total = document.createElement("p");
      total.className = "offline-summary";
      total.setAttribute("aria-live", "polite");
    }
    return total;
  }

  function paintSummary(host) {
    var map = saved();
    var keys = Object.keys(map);
    var sum = keys.reduce(function (a, k) { return a + (map[k].size || 0); }, 0);
    var el = summary();
    if (!keys.length) { el.textContent = "Nothing saved for offline yet. Saving a recording lets it play here without a connection."; }
    else { el.textContent = keys.length + (keys.length === 1 ? " recording saved" : " recordings saved") + " for offline · " + bytes(sum); }
    if (!el.parentElement && host && host.parentElement) host.parentElement.insertBefore(el, host.parentElement.firstChild);
  }

  function paintButton(btn) {
    var map = saved();
    var entry = map[btn.dataset.url];
    if (entry) {
      btn.classList.add("is-saved");
      btn.textContent = "Saved \u00b7 " + bytes(entry.size) + " \u00b7 remove";
      btn.setAttribute("aria-label", "Remove this recording from offline");
    } else {
      btn.classList.remove("is-saved");
      btn.textContent = "Save offline";
      btn.setAttribute("aria-label", "Save this recording for offline use");
    }
  }

  function say(btn, text) {
    var note = btn.parentElement.querySelector(".offline-note");
    if (!note) {
      note = document.createElement("span");
      note.className = "offline-note";
      btn.parentElement.appendChild(note);
    }
    note.textContent = text;
    clearTimeout(note._t);
    note._t = setTimeout(function () { note.textContent = ""; }, 6000);
  }

  function save(btn) {
    var url = btn.dataset.url;
    if (!("caches" in window)) { say(btn, "This browser cannot keep files offline."); return; }
    btn.disabled = true;
    sizeOf(url).then(function (size) {
      var estimate = (navigator.storage && navigator.storage.estimate) ? navigator.storage.estimate() : Promise.resolve(null);
      return estimate.then(function (est) {
        if (est && est.quota) {
          var free = est.quota - (est.usage || 0);
          if (size && size + HEADROOM > free) {
            say(btn, "Not enough space: this file needs " + bytes(size) + " and the browser has " + bytes(free) + " free.");
            return null;
          }
        }
        if (navigator.storage && navigator.storage.persist) { navigator.storage.persist().catch(function () {}); }
        return caches.open(CACHE).then(function (cache) {
          return cache.add(new Request(url, { mode: "no-cors" })).then(function () { return size; });
        });
      });
    }).then(function (size) {
      if (size === null) return;
      var map = saved();
      map[url] = { size: size, at: new Date().toISOString() };
      setSaved(map);
      paintButton(btn);
      paintSummary(btn);
      say(btn, "Saved. It will play here with no connection.");
    }).catch(function () {
      say(btn, "The browser would not keep this file. The download button still works.");
    }).then(function () { btn.disabled = false; });
  }

  function remove(btn) {
    var url = btn.dataset.url;
    btn.disabled = true;
    caches.open(CACHE).then(function (cache) { return cache.delete(url); }).catch(function () {})
      .then(function () {
        var map = saved();
        delete map[url];
        setSaved(map);
        paintButton(btn);
        paintSummary(btn);
        say(btn, "Removed. It is no longer stored on this device.");
      }).then(function () { btn.disabled = false; });
  }

  function build(host, url) {
    var dl = document.createElement("a");
    dl.className = "mat-link offline-dl";
    dl.href = url;
    dl.setAttribute("download", fileName(url));
    dl.textContent = "Download \u2193";

    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "mat-link offline-save";
    btn.dataset.url = url;
    btn.addEventListener("click", function () {
      if (saved()[url]) remove(btn); else save(btn);
    });
    paintButton(btn);

    host.appendChild(dl);
    host.appendChild(btn);
  }

  function start() {
    var targets = [];

    // the materials page: one row per lecture, actions in .mat-actions
    var audioBtns = document.querySelectorAll("[data-audio]");
    for (var i = 0; i < audioBtns.length; i += 1) {
      var act = audioBtns[i].closest(".mat-actions");
      if (act) targets.push([act, audioBtns[i].getAttribute("data-audio")]);
    }
    var mp4 = document.querySelectorAll("[data-video]");
    for (var j = 0; j < mp4.length; j += 1) {
      var act2 = mp4[j].closest(".mat-actions");
      if (act2) targets.push([act2, mp4[j].getAttribute("data-video")]);
    }

    // the theory page: the Revision block, one <audio> per reading
    var players = document.querySelectorAll(".lec-list--audio li");
    for (var k = 0; k < players.length; k += 1) {
      var a = players[k].querySelector("audio");
      if (a && a.getAttribute("src")) targets.push([players[k], a.getAttribute("src")]);
    }

    // any row anywhere that plays a file we host: the theory pages, the mind
    // maps, and the one lecture that is our own video. YouTube rows have no
    // audio element and no data-video pointing at /assets, so they get nothing.
    var rows = document.querySelectorAll(".lec-list li");
    for (var m = 0; m < rows.length; m += 1) {
      var a2 = rows[m].querySelector("audio");
      var src2 = a2 ? (a2.getAttribute("src") || "") : "";
      if (src2.indexOf("/assets/materials/") >= 0) { targets.push([rows[m], src2]); continue; }
      var own = rows[m].querySelector(".lec[data-video]");
      var vs = own ? (own.getAttribute("data-video") || "") : "";
      if (vs.indexOf("/assets/materials/") >= 0) targets.push([rows[m], vs]);
    }

    var seen = {};
    var first = null;
    targets.forEach(function (pair) {
      if (!pair[1] || seen[pair[1]]) return;
      seen[pair[1]] = 1;
      if (!first) first = pair[0];
      build(pair[0], pair[1]);
    });
    if (first) paintSummary(first);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
