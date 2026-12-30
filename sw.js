/* ================================================================
ROUTINE — SERVICE WORKER v49
Offline support + stale-while-revalidate caching.
Admin message channel lives outside the app cache.
Widget bridge: notification actions + summary mirror.
Web push: receives server pushes and shows reminders.
================================================================ */
const CACHE = "routine-v49";

try { importScripts("/assets/js/core/bridge.js"); } catch (e) {}

const CORE = [
  "/",
  "/index.html",
  "/404.html",
  "/manifest.json",
  "/assets/css/main.css",
  "/assets/css/components.css",
  "/assets/css/widget.css",
  "/assets/css/calendar-reminder.css",
  "/assets/js/ui/icons.js",
  "/assets/js/core/utils.js",
  "/assets/js/core/calendar.js",
  "/assets/js/core/i18n.js",
  "/assets/js/core/store.js",
  "/assets/js/core/updater.js",
  "/assets/js/core/bridge.js",
  "/assets/js/core/vault.js",
  "/assets/js/ui/datepicker.js",
  "/assets/js/features/tasks.js",
  "/assets/js/features/habits.js",
  "/assets/js/features/stats.js",
  "/assets/js/features/share-card.js",
  "/assets/js/features/game.js",
  "/assets/js/features/pomodoro.js",
  "/assets/js/features/report-card.js",
  "/assets/js/features/auth.js",
  "/assets/js/features/reminder.js",
  "/assets/js/features/fx-fireball-bg.js",
  "/assets/js/features/rewards.js",
  "/assets/js/ui/modal.js",
  "/assets/js/ui/toast.js",
  "/assets/js/app.js",
  "/assets/js/ui/install.js",
  "/assets/icons/icon.svg",
  "/assets/icons/icon-192.png",
  "/assets/icons/icon-512.png",
  "/assets/icons/icon-maskable-192.png",
  "/assets/icons/icon-maskable-512.png",
  "/assets/js/features/wave-bg.js",
  "/assets/js/features/animated-bg.js",
  "/assets/js/features/notes.js",
  "/assets/js/features/fx-saturn-bg.js",
  "/assets/js/features/autosave.js",
  "/assets/js/features/widget-character.js",
  "/assets/js/features/widget-notifications.js",
  "/assets/js/features/widget.js",
  "/assets/js/features/widget-install.js",
  "/assets/js/features/widget-settings-entry.js",
  "/assets/js/features/widget-custom-art.js",
  "/assets/js/features/presence.js",
  "/assets/js/features/messages.js",
  "/assets/js/features/push.js",
  "/assets/js/features/desktop-link.js",
  "/assets/js/features/calendar-reminder.js",
  "/assets/js/features/tiko-loader.js",
  "/assets/js/features/sync.js",
  "/assets/js/features/team-bridge.js",
  "/team/index.html",
  "/team/team.css",
  "/team/team.js",
  "/rahnama/styles.css",
  "/rahnama/index.html",
  "/rahnama/chand-rooz-adat/",
  "/rahnama/ghanoon-do-daghighe/",
  "/rahnama/esterik-chist/",
  "/rahnama/barnamerizi-rooz-shamsi/",
  "/rahnama/technique-pomodoro/",
  "/rahnama/si-ideh-adat/",
  "/rahnama/khab-e-zood/",
  "/rahnama/ahmal-kari/",
  "/rahnama/afzayesh-tamarkoz/",
  "/rahnama/kholase-adat-haye-atomi/",
  "/en/index.html"
];

function freshRequest(url) {
  return new Request(url, { cache: "no-store" });
}

function offlineResponse() {
  return new Response(
    '<!doctype html><meta charset="utf-8"><title>Offline</title>' +
      '<p style="font-family:sans-serif;text-align:center;padding:40px">آفلاین هستید و این صفحه در کش نیست.</p>',
    { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } }
  );
}

self.addEventListener("message", function (event) {
  var d = event.data;
  if (d && (d.type === "SKIP_WAITING" || d.type === "skip-waiting")) {
    self.skipWaiting();
  }
});

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches
      .open(CACHE)
      .then(function (cache) {
        return Promise.all(
          CORE.map(function (url) {
            return cache.add(freshRequest(url)).catch(function () {});
          })
        );
      })
      .then(function () {
        return self.skipWaiting();
      })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches
      .keys()
      .then(function (keys) {
        const oldKeys = keys.filter(function (key) {
          return key !== CACHE;
        });
        return Promise.all(
          oldKeys.map(function (key) {
            return caches.delete(key);
          })
        ).then(function () {
          return oldKeys.length > 0;
        });
      })
      .then(function (hadOldCaches) {
        return caches
          .open(CACHE)
          .then(function (cache) {
            return cache.match("/index.html").then(function (hit) {
              if (!hit) {
                return Promise.all(
                  CORE.map(function (url) {
                    return cache.add(freshRequest(url)).catch(function () {});
                  })
                );
              }
            });
          })
          .then(function () {
            return self.clients.claim().then(function () {
              broadcastAdminMessage();
              if (hadOldCaches && !self.__migrated) {
                self.__migrated = true;
                return self.clients
                  .matchAll({ type: "window", includeUncontrolled: true })
                  .then(function (clients) {
                    clients.forEach(function (client) {
                      client.postMessage({ type: "sw-update", version: CACHE });
                      client.navigate(client.url).catch(function () {});
                    });
                  });
              }
            });
          });
      })
  );
});

function isCacheableHost(hostname) {
  return (
    hostname === "fonts.googleapis.com" ||
    hostname === "fonts.gstatic.com" ||
    hostname === "www.gstatic.com"
  );
}

self.addEventListener("fetch", function (event) {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (!url.protocol.startsWith("http")) return;
    if (url.origin === self.location.origin && url.pathname.indexOf("/admin") === 0) return;

  const sameOrigin = url.origin === self.location.origin;

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then(function (res) {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then(function (cache) {
              cache.put(req, copy);
            });
          }
          return res;
        })
        .catch(function () {
          return caches.match(req).then(function (cached) {
            if (cached) return cached;
            return caches.match("/index.html").then(function (fallback) {
              if (fallback) return fallback;
              return offlineResponse();
            });
          });
        })
    );
    return;
  }

  if (sameOrigin || isCacheableHost(url.hostname)) {
    event.respondWith(
      caches.match(req).then(function (cached) {
        const networkRequest = sameOrigin ? freshRequest(req.url) : req;
        const network = fetch(networkRequest)
          .then(function (res) {
            if (res && (res.ok || res.type === "opaque")) {
              const copy = res.clone();
              caches.open(CACHE).then(function (cache) {
                cache.put(req, copy);
              });
            }
            return res;
          })
          .catch(function () {
            if (cached) return cached;
            return new Response("", { status: 503, statusText: "Offline" });
          });
        return cached || network;
      })
    );
  }
});

/* ================================================================
ADMIN MESSAGE CHANNEL (outside app cache)
================================================================ */
function fetchAdminMessage() {
  return fetch(freshRequest("/admin-message.json"))
    .then(function (res) {
      return res.ok ? res.json() : null;
    })
    .then(function (data) {
      if (!data || !data.show || !data.id || !data.message) return null;
      return {
        type: "ADMIN_MESSAGE",
        id: data.id,
        text: data.message,
        force_update: data.force_update === true
      };
    })
    .catch(function () {
      return null;
    });
}

function broadcastAdminMessage() {
  return fetchAdminMessage().then(function (msg) {
    if (!msg) return;
    return self.clients.matchAll({ type: "window" }).then(function (clients) {
      clients.forEach(function (client) {
        client.postMessage(msg);
      });
    });
  });
}

self.addEventListener("message", function (event) {
  const d = event.data;
  if (d && d.type === "CHECK_ADMIN_MESSAGE" && event.source) {
    event.waitUntil(
      fetchAdminMessage().then(function (msg) {
        if (msg) event.source.postMessage(msg);
      })
    );
  }
});

/* ================================================================
WIDGET BRIDGE — notification actions + summary mirror
================================================================ */
function bridge() { return self.TikoBridge || null; }

function notifyClients(msg) {
  return self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (cs) {
    cs.forEach(function (c) { c.postMessage(msg); });
  });
}

function focusOrOpen(url) {
  return self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (cs) {
    for (var i = 0; i < cs.length; i++) {
      var c = cs[i];
      if (c.url && c.url.indexOf(self.location.origin) === 0 && "focus" in c) return c.focus();
    }
    if (self.clients.openWindow) return self.clients.openWindow(url || "/");
  });
}

function completeNextFromBridge() {
  var b = bridge();
  if (!b) return Promise.resolve(false);
  return b.getSummary().then(function (s) {
    if (!s || !s.next || !s.next.type || !s.next.id) return false;
    return b.enqueue("complete-next", { id: s.next.id, type: s.next.type }).then(function () {
      return notifyClients({ type: "tiko-queue" }).then(function () { return true; });
    });
  }).catch(function () { return false; });
}

self.addEventListener("notificationclick", function (event) {
  var action = event.action || "";
  var data = event.notification && event.notification.data ? event.notification.data : {};
  event.notification.close();

  if (action === "snooze") {
    var b = bridge();
    var until = Date.now() + 60 * 60 * 1000;
    event.waitUntil(
      (b ? b.enqueue("snooze", { until: until }) : Promise.resolve())
        .then(function () { return notifyClients({ type: "tiko-queue" }); })
        .catch(function () {})
    );
    return;
  }

  if (action === "done") {
    event.waitUntil(
      completeNextFromBridge().then(function (ok) {
        if (ok) {
          return self.registration.showNotification("تیکوچی", {
            body: "یکی از کارهای امروز بسته شد ✓",
            icon: "/assets/icons/icon-192.png",
            badge: "/assets/icons/icon-192.png",
            tag: "tiko-widget-done",
            silent: true,
            data: { url: "/" }
          }).then(function () {
            return self.registration.getNotifications({ tag: "tiko-widget-done" }).then(function (ns) {
              setTimeout(function () { ns.forEach(function (n) { n.close(); }); }, 4000);
            });
          });
        }
        return focusOrOpen(data.url || "/");
      }).catch(function () { return focusOrOpen(data.url || "/"); })
    );
    return;
  }

  event.waitUntil(focusOrOpen(data.url || "/"));
});

self.addEventListener("notificationclose", function () {});

self.addEventListener("message", function (event) {
  var d = event.data;
  if (!d) return;
  if (d.type === "TIKO_SUMMARY" && d.summary) {
    var b = bridge();
    if (b) event.waitUntil(b.setSummary(d.summary).catch(function () {}));
  }
  if (d.type === "TIKO_DRAIN") {
    event.waitUntil(notifyClients({ type: "tiko-queue" }));
  }
});

/* ================================================================
WEB PUSH — server-sent reminders
================================================================ */
self.addEventListener("push", function (event) {
  var data = {};
  try { data = event.data ? event.data.json() : {}; }
  catch (e) { data = { body: event.data ? event.data.text() : "" }; }
  var title = data.title || "تیکوچی";
  var opts = {
    body: data.body || "",
    icon: data.icon || "/assets/icons/icon-192.png",
    badge: data.badge || "/assets/icons/icon-192.png",
    tag: data.tag || "tiko-widget-reminder",
    renotify: data.renotify !== false,
    data: data.data || { url: "/" },
    actions: data.actions || []
  };
  event.waitUntil(self.registration.showNotification(title, opts));
});
