/* NEXAMED service worker.
   One job: make the site installable, and let the shell open on a poor connection.
   Deliberately narrow so a deploy can never be served stale:
     - HTML: network first, cache only as the offline fallback.
     - images and fonts: cache first, they are content-addressed by URL and change rarely.
     - everything else (JS, CSS, PDFs, audio, the Worker API): untouched, straight to the network.
   Bump CACHE when the fallback rules change; old caches are dropped on activate.
   A new version installs and then WAITS: the page offers the update, and it also
   takes over by itself the next time every tab is closed. */
var CACHE = "nexamed-shell-v9";
var MEDIA = "nexamed-media-v1";
var SHELL = ["/", "/offline.html", "/icons/icon-192.png", "/icons/icon-512.png"];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return cache.addAll(SHELL).catch(function () { /* a missing shell file must not block install */ });
    })
  );
});

/* the page asks for this when someone taps the update notice */
self.addEventListener("message", function (event) {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        return (key === CACHE || key === MEDIA) ? null : caches.delete(key);
      }));
    }).then(function () { return self.clients.claim(); }).then(function () {
      /* tell any open tab that a new version has just taken over */
      return self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (list) {
        list.forEach(function (client) {
          try { client.postMessage({ type: "NEXAMED_UPDATED" }); } catch (err) { /* nothing to tell */ }
        });
      });
    })
  );
});

function isAsset(url) {
  return /\.(png|jpe?g|svg|webp|ico|woff2?|ttf|otf)$/i.test(url.pathname);
}

self.addEventListener("fetch", function (event) {
  var request = event.request;
  if (request.method !== "GET") return;

  var url;
  try { url = new URL(request.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return;   /* fonts from Google, YouTube embeds: leave alone */


  /* saved recordings: only ever the ones the student chose */
  if (/\.(m4a|mp4|mp3)$/i.test(url.pathname)) {
    event.respondWith(
      caches.open(MEDIA).then(function (cache) {
        return cache.match(request).then(function (hit) { return hit || fetch(request); });
      })
    );
    return;
  }

  if (isAsset(url)) {
    event.respondWith(
      caches.match(request).then(function (hit) {
        return hit || fetch(request).then(function (response) {
          if (response && response.ok) {
            var copy = response.clone();
            caches.open(CACHE).then(function (cache) { cache.put(request, copy); });
          }
          return response;
        });
      })
    );
    return;
  }

  if (request.mode === "navigate" || /\.html$/.test(url.pathname)) {
    event.respondWith(
      fetch(request).then(function (response) {
        if (response && response.ok) {
          var copy = response.clone();
          caches.open(CACHE).then(function (cache) { cache.put(request, copy); });
        }
        return response;
      }).catch(function () {
        return caches.match(request).then(function (hit) {
          return hit || caches.match("/offline.html") || caches.match("/");
        });
      })
    );
  }
});

/* ---------- push ---------- */
self.addEventListener("push", function (event) {
  var data = {};
  try { data = event.data ? event.data.json() : {}; } catch (err) { data = { body: event.data ? event.data.text() : "" }; }
  var title = data.title || "NEXAMED";
  var body = data.body || "\u0641\u064A\u0647 \u062C\u062F\u064A\u062F \u0639\u0644\u0649 NEXAMED";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: body,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      dir: "rtl",
      lang: "ar",
      tag: "nexamed",
      data: { url: data.url || "/" }
    })
  );
});

self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  var target = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (list) {
      for (var i = 0; i < list.length; i += 1) {
        if (list[i].url.indexOf(target) >= 0 && list[i].focus) return list[i].focus();
      }
      return self.clients.openWindow(target);
    })
  );
});
