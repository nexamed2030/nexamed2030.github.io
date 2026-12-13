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

  function render(el, data) {
    if (!data || data.ok !== true) return;
    if (typeof data.visitors !== "number" || typeof data.online !== "number") return;
    el.textContent = number(data.visitors) + " visits \u00b7 " + number(data.online) + " online now";
    el.hidden = false;
  }

  function beat(el, id) {
    var req;
    try {
      req = window.fetch("/api/stats", {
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

  function startStats() {
    var el = statsSlot();
    if (!el) return;
    var id = deviceId();
    if (!id) return;
    beat(el, id);
    window.setInterval(function () {
      if (document.visibilityState === "visible") beat(el, id);
    }, 60000);
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible") beat(el, id);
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

  function init() {
    startBanner();
    startStats();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
