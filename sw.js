/* Judy & Karma — service worker.
   v6: scope guard. This worker is registered from the site root, so its
   scope covers the whole origin, including sibling apps under /german/
   and /home/. It must only handle the stars app itself ("/" and
   "/index.html"); every other path passes straight to the network and
   is never cached under the stars shell key. Navigations for the stars
   app stay stale-while-revalidate, and install re-precaches the shell
   fresh (no-store) so a previously poisoned cache entry is overwritten. */
var CACHE = "judy-karma-v6";
var SHELL = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable-512.png",
  "./apple-touch-icon.png"
];

function isStarsPath(pathname) {
  return pathname === "/" || pathname === "/index.html";
}

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      return Promise.all(SHELL.map(function (u) {
        return fetch(u, { cache: "no-store", credentials: "same-origin" })
          .then(function (res) { if (res.ok) return c.put(u, res); })
          .catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        if (k !== CACHE) return caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); }).then(function () {
      return self.clients.matchAll({ type: "window" }).then(function (list) {
        return Promise.all(list.map(function (c) {
          try {
            var u = new URL(c.url);
            if (!isStarsPath(u.pathname)) return null;
            if (typeof c.navigate !== "function") return null;
            u.searchParams.set("u", "2026.12.23-6");
            return c.navigate(u.toString()).catch(function () {});
          } catch (err) { return null; }
        }));
      });
    })
  );
});

self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET") return;
  var url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;
  // Sibling apps (/german/, /home/, anything else): never intercept.
  if (!isStarsPath(url.pathname) &&
      url.pathname !== "/manifest.webmanifest" &&
      url.pathname.indexOf("/icon-") !== 0 &&
      url.pathname !== "/apple-touch-icon.png" &&
      url.pathname !== "/version.json" &&
      url.pathname !== "/kaju-version.json") {
    return;
  }
  if (url.pathname === "/version.json" || url.pathname === "/kaju-version.json") {
    e.respondWith(fetch(e.request, { cache: "no-store" }).catch(function () {
      return new Response("{}", { headers: { "Content-Type": "application/json" } });
    }));
    return;
  }
  if (e.request.mode === "navigate") {
    e.respondWith(
      caches.match("./index.html", { ignoreSearch: true }).then(function (cached) {
        var network = fetch("./index.html", { cache: "no-store", credentials: "same-origin" }).then(function (res) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put("./index.html", copy); });
          return res;
        });
        if (cached) { network.catch(function () {}); return cached; }
        return network.catch(function () { return caches.match("./", { ignoreSearch: true }); });
      })
    );
    return;
  }
  e.respondWith(
    fetch(e.request).then(function (res) {
      var copy = res.clone();
      caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
      return res;
    }).catch(function () {
      return caches.match(e.request, { ignoreSearch: true });
    })
  );
});
