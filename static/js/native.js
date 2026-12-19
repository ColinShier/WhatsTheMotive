// Native shell bridge for the Capacitor app (native/).
//
// The phone app is a native WebView pointed at this same server, so every page
// below is shared with the web. Everything here is behind one native check and
// is inert in a browser — nothing in this file may change how the web app
// behaves, because the web is still the primary way people use WhatsTheMove.
(() => {
  const cap = window.Capacitor;
  if (!cap || typeof cap.isNativePlatform !== "function" || !cap.isNativePlatform()) return;

  const P = cap.Plugins || {};
  const platform = typeof cap.getPlatform === "function" ? cap.getPlatform() : "unknown";

  // Lets the stylesheet opt into safe-area insets and hide web-only chrome.
  document.documentElement.classList.add("native", `native--${platform}`);

  // ── Chrome ───────────────────────────────────────────────────────
  // Style.Light means dark content, which is what our light surface needs.
  if (P.StatusBar) {
    P.StatusBar.setStyle({ style: "LIGHT" }).catch(() => {});
    if (platform === "android") {
      P.StatusBar.setBackgroundColor({ color: "#F4F6F8" }).catch(() => {});
    }
  }

  // The splash is held open by config (launchAutoHide: false) so it covers the
  // first server round-trip instead of flashing an empty WebView.
  if (P.SplashScreen) {
    const hide = () => P.SplashScreen.hide({ fadeOutDuration: 200 }).catch(() => {});
    if (document.readyState === "complete") hide();
    else window.addEventListener("load", hide, { once: true });
  }

  // ── Android hardware back button ─────────────────────────────────
  // Without this, back closes the whole app from any screen.
  if (P.App) {
    P.App.addListener("backButton", ({ canGoBack }) => {
      if (canGoBack && window.history.length > 1) window.history.back();
      else P.App.exitApp();
    }).catch(() => {});
  }

  // ── Geolocation ──────────────────────────────────────────────────
  // "Rooms near you" calls navigator.geolocation directly. Rather than fork
  // that page for native, route the same call through the Capacitor plugin so
  // it gets a real OS permission prompt.
  if (P.Geolocation && navigator.geolocation) {
    const webGetCurrentPosition = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation);

    navigator.geolocation.getCurrentPosition = function (onSuccess, onError, options) {
      const opts = options || {};
      P.Geolocation.checkPermissions()
        .then((status) =>
          status.location === "granted" ? status : P.Geolocation.requestPermissions({ permissions: ["location"] })
        )
        .then((status) => {
          if (status.location !== "granted" && status.coarseLocation !== "granted") {
            throw Object.assign(new Error("Location permission denied"), { code: 1 });
          }
          return P.Geolocation.getCurrentPosition({
            enableHighAccuracy: false,
            timeout: opts.timeout || 8000,
            maximumAge: opts.maximumAge || 300000,
          });
        })
        .then((pos) => {
          // Hand back the same shape the web callback already expects.
          if (typeof onSuccess === "function") {
            onSuccess({ coords: pos.coords, timestamp: pos.timestamp });
          }
        })
        .catch((err) => {
          if (typeof onError === "function") onError({ code: err.code || 2, message: String(err.message || err) });
        });
    };

    // Keep the original reachable in case a future caller wants the web one.
    navigator.geolocation.__webGetCurrentPosition = webGetCurrentPosition;
  }

  // ── Haptics ──────────────────────────────────────────────────────
  const tap = (style) => {
    if (!P.Haptics) return;
    P.Haptics.impact({ style }).catch(() => {});
  };

  document.addEventListener("click", (event) => {
    if (event.target.closest(".rank-arrow")) tap("LIGHT");
    else if (event.target.closest(".avatar-option")) tap("LIGHT");
  });

  // Sortable fires this on the list after a successful drag.
  document.addEventListener("wtm:reordered", () => tap("MEDIUM"));

  document.addEventListener("submit", () => {
    if (P.Haptics) P.Haptics.notification({ type: "SUCCESS" }).catch(() => {});
  }, true);

  // ── Share sheet for the room code ────────────────────────────────
  // The whole app depends on getting a 6-character code to other people, so
  // this is the one place a native capability genuinely beats the web.
  if (P.Share) {
    const codeEl = document.querySelector(".room-code");
    const row = document.querySelector(".room-code-row");

    if (codeEl && row) {
      const code = codeEl.textContent.trim();
      const titleEl = document.querySelector(".lobby-title, .page-title");
      const roomTitle = titleEl ? titleEl.textContent.trim() : "a room";

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn btn--secondary";
      btn.textContent = "Share";
      btn.addEventListener("click", () => {
        tap("LIGHT");
        P.Share.share({
          title: "What's The Move?",
          text: `Join "${roomTitle}" on What's The Move — room code ${code}`,
          url: `${window.location.origin}/join?code=${encodeURIComponent(code)}`,
          dialogTitle: "Share this room",
        }).catch(() => {});
      });

      row.appendChild(btn);
    }
  }

  // ── Offline banner ───────────────────────────────────────────────
  // Every screen polls the server, so a dropped connection otherwise just looks
  // like the room has frozen.
  if (P.Network) {
    let banner = null;

    const setOffline = (offline) => {
      if (offline && !banner) {
        banner = document.createElement("div");
        banner.className = "native-offline-banner";
        banner.setAttribute("role", "status");
        banner.textContent = "No connection — waiting to reconnect…";
        document.body.appendChild(banner);
      } else if (!offline && banner) {
        banner.remove();
        banner = null;
        window.location.reload();
      }
    };

    P.Network.getStatus().then((s) => setOffline(!s.connected)).catch(() => {});
    P.Network.addListener("networkStatusChange", (s) => setOffline(!s.connected)).catch(() => {});
  }
})();
