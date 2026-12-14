/* NEXAMED service worker.
   One job: make the site installable, and let the shell open on a poor connection.
   Deliberately narrow so a deploy can never be served stale:
     - HTML: network first, cache only as the offline fallback.
     - images and fonts: cache first, they are content-addressed by URL and change rarely.
     - everything else (JS, CSS, PDFs, audio, the Worker API): untouched, straight to the network.
   Bump CACHE when the fallback rules change; old caches are dropped on activate. */
var CACHE = "nexamed-shell-v4";
var MEDIA = "nexamed-media-v1";
var SHELL = ["/", "/offline.html", "/icons/icon-192.png", "/icons/icon-512.png"];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return cache.addAll(SHELL).catch(function () { /* a missing shell file must not block install */ });
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        return (key === CACHE || key === MEDIA) ? null : caches.delete(key);
      }));
    }).then(function () { return self.clients.claim(); })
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
