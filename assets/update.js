/* NEXAMED update notice.
   A static host cannot tell a student that the site changed, so the site keeps a
   small version file and compares it with the one this device last saw. When they
   differ the home page shows one quiet line; one press takes the new version and
   reloads. Nothing is shown on a first visit, and nothing is shown when the site
   has not changed. */
(function () {
  "use strict";

  var FILE = "/assets/version.json";
  var KEY = "nexamed.build";
  var shown = false;

  function lastSeen() {
    try { return localStorage.getItem(KEY); } catch (e) { return null; }
  }
  function remember(v) {
    try { localStorage.setItem(KEY, v); } catch (e) { /* private mode */ }
  }

  var CSS = [
    ".nx-upd{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:0 0 14px;padding:9px 14px;" +
      "border-radius:999px;border:1px solid rgba(212,175,55,.45);background:rgba(212,175,55,.10);" +
      "font-family:'Noto Sans Arabic',Manrope,sans-serif;direction:rtl;text-align:right;color:var(--ink,#0f2430)}",
    ".nx-upd[hidden]{display:none}",
    ".nx-upd-t{font-size:.84rem;font-weight:700}",
    ".nx-upd-b{font:inherit;font-size:.8rem;font-weight:700;padding:6px 14px;border-radius:999px;cursor:pointer;" +
      "border:1px solid rgba(212,175,55,.55);background:#d4af37;color:#20180a}"
  ].join("");

  function style() {
    if (document.getElementById("nx-upd-style")) return;
    var st = document.createElement("style");
    st.id = "nx-upd-style";
    st.appendChild(document.createTextNode(CSS));
    document.head.appendChild(st);
  }

  function isHome() {
    var p = location.pathname.replace(/\/index\.html$/, "/");
    return p === "/" || p === "";
  }

  function host() {
    var main = document.querySelector("main .wrap") || document.querySelector("main") || document.body;
    return main;
  }

  function paint(onPress) {
    if (shown) return;
    shown = true;
    style();
    var box = document.createElement("div");
    box.className = "nx-upd";
    var t = document.createElement("span");
    t.className = "nx-upd-t";
    t.setAttribute("aria-live", "polite");
    t.textContent = "فيه تحديث على NEXAMED";
    var b = document.createElement("button");
    b.type = "button";
    b.className = "nx-upd-b";
    b.textContent = "حدّث";
    b.addEventListener("click", onPress);
    box.appendChild(t);
    box.appendChild(b);
    var h = host();
    if (h.firstChild) h.insertBefore(box, h.firstChild);
    else h.appendChild(box);
  }

  function fresh(v) {
    var reg = navigator.serviceWorker && navigator.serviceWorker.getRegistration
      ? navigator.serviceWorker.getRegistration() : Promise.resolve(null);
    return reg.then(function (r) { return r ? r.update().catch(function () {}) : null; })
      .then(function () { remember(v); location.reload(); });
  }

  function start() {
    if (!isHome()) return;
    fetch(FILE, { cache: "no-store" }).then(function (r) {
      if (!r.ok) throw new Error("no version");
      return r.json();
    }).then(function (j) {
      var v = String((j && j.v) || "");
      if (!v) return;
      var seen = lastSeen();
      if (!seen) { remember(v); return; }
      if (seen !== v) paint(function () { fresh(v); });
    }).catch(function () { /* no version file: stay quiet */ });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
