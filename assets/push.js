/* NEXAMED notifications.
   One card, once, in the student's own language, only after they have spent a
   little time on the site. The browser prompt never appears on its own. */
(function () {
  "use strict";

  var API = "https://nexamed-ai.nexamed.workers.dev";
  var ASKED = "nexamed.push.asked";     /* "yes" | "no" */
  var SEEN = "nexamed.push.visits";     /* session counter */
  var asked = null;
  try { asked = localStorage.getItem(ASKED); } catch (e) { asked = null; }

  function supported() {
    return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  }

  function isStandalone() {
    return (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
      window.navigator.standalone === true;
  }

  function isIOS() {
    var ua = navigator.userAgent || "";
    return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  }

  function remember(v) { try { localStorage.setItem(ASKED, v); } catch (e) { /* private mode */ } }

  function keyBytes(base64) {
    var b64 = String(base64).replace(/-/g, "+").replace(/_/g, "/");
    var raw = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
    var out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
    return out;
  }

  function subscribe() {
    return navigator.serviceWorker.ready.then(function (reg) {
      return reg.pushManager.getSubscription().then(function (existing) {
        if (existing) return existing;
        return fetch(API + "/push/key").then(function (r) { return r.json(); }).then(function (k) {
          if (!k || !k.key) throw new Error("no key");
          return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(k.key) });
        });
      }).then(function (sub) {
        return fetch(API + "/push/subscribe", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ subscription: sub.toJSON() })
        }).then(function () { return sub; });
      });
    });
  }

  var CSS = [
    ".nx-push{position:fixed;left:12px;right:12px;bottom:12px;z-index:2147483000;max-width:520px;margin:0 auto;" +
      "background:#0a2129;color:#eef3f8;border:1px solid rgba(212,175,55,.45);border-radius:16px;" +
      "box-shadow:0 18px 48px rgba(0,0,0,.45);padding:16px 16px 14px;font-family:'Noto Sans Arabic',Manrope,sans-serif;" +
      "direction:rtl;text-align:right}",
    ".nx-push h3{margin:0 0 6px;font-size:1rem;font-weight:800;color:#fff}",
    ".nx-push p{margin:0 0 12px;font-size:.88rem;line-height:1.6;color:#cfd8e3}",
    ".nx-push-actions{display:flex;gap:8px;flex-wrap:wrap}",
    ".nx-push button{font:inherit;font-size:.86rem;padding:9px 16px;border-radius:999px;cursor:pointer;border:1px solid transparent}",
    ".nx-push-yes{background:#d4af37;color:#20180a;font-weight:700}",
    ".nx-push-no{background:transparent;color:#cfd8e3;border-color:rgba(255,255,255,.22)}",
    ".nx-push-close{position:absolute;top:8px;left:10px;background:none;border:0;color:#9fb0c0;font-size:1.1rem;cursor:pointer}",
    ".nx-push-toast{position:fixed;left:12px;right:12px;bottom:16px;z-index:2147483000;max-width:520px;margin:0 auto;" +
      "background:#12313b;color:#eef3f8;border:1px solid rgba(212,175,55,.4);border-radius:12px;padding:11px 14px;" +
      "font-family:'Noto Sans Arabic',Manrope,sans-serif;direction:rtl;text-align:right;font-size:.86rem}"
  ].join("");

  function style() {
    if (document.getElementById("nx-push-style")) return;
    var st = document.createElement("style");
    st.id = "nx-push-style";
    st.appendChild(document.createTextNode(CSS));
    document.head.appendChild(st);
  }

  function toast(text) {
    style();
    var t = document.createElement("div");
    t.className = "nx-push-toast";
    t.textContent = text;
    document.body.appendChild(t);
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 4200);
  }

  function card() {
    if (document.querySelector(".nx-push")) return;
    style();
    var iosHint = isIOS() && !isStandalone();
    var box = document.createElement("div");
    box.className = "nx-push";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-live", "polite");

    var close = document.createElement("button");
    close.className = "nx-push-close";
    close.setAttribute("aria-label", "إغلاق");
    close.textContent = "×";
    close.addEventListener("click", function () { remember("no"); done(); });

    var h = document.createElement("h3");
    var p = document.createElement("p");
    var actions = document.createElement("div");
    actions.className = "nx-push-actions";

    if (iosHint) {
      h.textContent = "الإشعارات على الآيفون";
      p.textContent = "عشان الإشعارات توصلك على الآيفون، لازم NEXAMED يبقى على الشاشة الرئيسية: اضغط زر المشاركة، اختار «إضافة إلى الشاشة الرئيسية»، وبعدها افتحه من الأيقونة.";
      var ok = document.createElement("button");
      ok.className = "nx-push-yes";
      ok.textContent = "تمام";
      ok.addEventListener("click", function () { remember("no"); done(); });
      actions.appendChild(ok);
    } else {
      h.textContent = "خلّي NEXAMED يوصلك";
      p.textContent = "نبعتلك إشعار لما ينزل جديد أو تبقى قريب تخلص. من غير إيميلات ومن غير رسايل.";
      var yes = document.createElement("button");
      yes.className = "nx-push-yes";
      yes.textContent = "فعّل الإشعارات";
      var no = document.createElement("button");
      no.className = "nx-push-no";
      no.textContent = "مش دلوقتي";
      no.addEventListener("click", function () { remember("no"); done(); });
      yes.addEventListener("click", function () {
        yes.disabled = true;
        yes.textContent = "…";
        Notification.requestPermission().then(function (state) {
          if (state === "granted") {
            return subscribe().then(function () {
              remember("yes");
              done();
              toast("تمام، هنبعتلك أول ما ينزل جديد.");
            });
          }
          remember("no");
          done();
        }).catch(function () {
          yes.disabled = false;
          yes.textContent = "فعّل الإشعارات";
        });
      });
      actions.appendChild(yes);
      actions.appendChild(no);
    }

    box.appendChild(close);
    box.appendChild(h);
    box.appendChild(p);
    box.appendChild(actions);
    document.body.appendChild(box);

    function done() { if (box.parentNode) box.parentNode.removeChild(box); }
  }

  function start() {
    if (!supported()) return;
    /* already decided on this device: stay quiet for good */
    if (asked) {
      if (asked === "yes" && Notification.permission === "granted") {
        /* a cleared subscription should not mean silence */
        subscribe().catch(function () { /* nothing to do quietly */ });
      }
      return;
    }
    if (Notification.permission === "denied") { remember("no"); return; }
    if (Notification.permission === "granted") {
      remember("yes");
      subscribe().catch(function () { /* nothing to do quietly */ });
      return;
    }

    var visits = 0;
    try {
      visits = parseInt(sessionStorage.getItem(SEEN) || "0", 10) + 1;
      sessionStorage.setItem(SEEN, String(visits));
    } catch (e) { visits = 1; }

    /* a little time on the site, or a second page: not on the first screen */
    var shown = false;
    function show() {
      if (shown || asked) return;
      shown = true;
      card();
    }
    if (visits >= 2) setTimeout(show, 4000);
    else setTimeout(show, 45000);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
