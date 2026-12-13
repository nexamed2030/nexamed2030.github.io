/* NEXAMED site extras: visit counter and the "new content" banner.
   Static host: the counter is a free no-account page-view counter, and the
   banner comes from a small JSON file. If either fails, nothing is shown. */
(function () {
  "use strict";

  var COUNTER_URL = "https://abacus.jasoncameron.dev/hit/nexamed-team/visits";
  var BANNER_KEY = "nexamed.banner.seen";

  function siteBase() {
    var script = document.currentScript;
    if (!script) {
      var all = document.getElementsByTagName("script");
      script = all[all.length - 1];
    }
    var src = (script && script.src) || "";
    return src.replace(/[^/]*$/, "");
  }

  var BASE = siteBase();

  function number(n) {
    try { return n.toLocaleString("en-US"); } catch (err) { return String(n); }
  }

  /* ---------- visit counter (page views, no accounts, no cookies) ---------- */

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

  function startStats() {
    var el = statsSlot();
    if (!el) return;
    var req;
    try {
      req = window.fetch(COUNTER_URL, { cache: "no-store", credentials: "omit" });
    } catch (err) {
      return;
    }
    req.then(function (res) {
      if (!res || !res.ok) throw new Error("counter unavailable");
      return res.json();
    }).then(function (data) {
      var value = data && typeof data.value === "number" ? data.value : null;
      if (value === null) return;
      el.textContent = number(value) + (value === 1 ? " visit" : " visits");
      el.hidden = false;
    }).catch(function () {
      /* counter unreachable: leave it hidden rather than invent a number */
    });
  }

  /* ---------- announcement banner ---------- */

  function absoluteHref(href) {
    if (!href) return "";
    if (/^https?:\/\//i.test(href)) return href;
    return BASE + href.replace(/^\/+/, "");
  }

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
      link.href = absoluteHref(item.href);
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
    try { req = window.fetch(BASE + "announcements.json", { cache: "no-store" }); } catch (err) { return; }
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
