const fs = require("fs");
const vm = require("vm");
const p = "C:\\Users\\dell\\my-project\\index.html";
let html = fs.readFileSync(p, "utf8");

const markerStart = "/* DURRA_AUTO_SYNC_START */";
const markerEnd = "/* DURRA_AUTO_SYNC_END */";

const syncBlock = `<script>
${markerStart}
(function () {
  if (window.__durraAutoSyncInstalled) return;
  window.__durraAutoSyncInstalled = true;

  const isGhPages = /github\\.io$/i.test(location.hostname);
  const SYNC_INTERVAL_MS = 45000;
  const SYNC_KEY = "durra_sql_sync_state_v7";
  const CHANNEL_NAME = "durra_realtime_sync";

  if (isGhPages && typeof window.fetch === "function") {
    const origFetch = window.fetch.bind(window);
    window.fetch = function (input, init) {
      const url = typeof input === "string" ? input : (input && input.url) || "";
      if (/^https?:\\/\\/(localhost|127\\.0\\.0\\.1):3000\\b/i.test(url)) {
        return Promise.resolve(
          new Response(JSON.stringify({ ok: false, offlineStatic: true, skippedLocalhost: true }), {
            status: 200,
            headers: { "Content-Type": "application/json" }
          })
        );
      }
      return origFetch(input, init);
    };
  }

  function isAdminEditing() {
    const active = document.activeElement;
    if (!active) return false;
    if (/^(INPUT|TEXTAREA|SELECT)$/i.test(active.tagName)) return true;
    return Boolean(active.closest && active.closest("[data-admin-panel], .admin-panel, #adminModal, #adminDrawer"));
  }

  function triggerUiRefresh(source) {
    if (isAdminEditing()) return;
    const fnNames = ["renderAll", "renderUnits", "renderPricing", "renderPromos", "syncMarketMetricsLocal", "hydrateFromState"];
    for (const name of fnNames) {
      if (typeof window[name] === "function") {
        try { window[name](source); } catch (_) {}
      }
    }
    window.dispatchEvent(new CustomEvent("durra:sync-refresh", { detail: { source } }));
  }

  if (typeof BroadcastChannel === "function") {
    try {
      const ch = new BroadcastChannel(CHANNEL_NAME);
      ch.addEventListener("message", (ev) => {
        if (ev && ev.data && ev.data.type === "state_updated") triggerUiRefresh("broadcast");
      });
    } catch (_) {}
  }

  window.addEventListener("storage", (ev) => {
    if (ev.key === SYNC_KEY || ev.key === "durra_sync_ping") triggerUiRefresh("storage");
  });

  setInterval(() => {
    if (document.hidden || isAdminEditing()) return;
    if (typeof window.pullRemoteSyncState === "function") {
      Promise.resolve().then(() => window.pullRemoteSyncState()).then(() => triggerUiRefresh("poll")).catch(() => {});
    } else {
      triggerUiRefresh("poll");
    }
  }, SYNC_INTERVAL_MS);
})();
${markerEnd}
</script>`;

if (html.includes(markerStart)) {
  const s = html.indexOf("<script>\n" + markerStart);
  const e = html.indexOf(markerEnd + "\n</script>");
  if (s !== -1 && e !== -1) {
    html = html.slice(0, s) + syncBlock + html.slice(e + (markerEnd + "\n</script>").length);
  }
} else if (/<\/body>/i.test(html)) {
  html = html.replace(/<\/body>/i, `${syncBlock}\n</body>`);
} else {
  html += "\n" + syncBlock;
}

fs.writeFileSync(p, html, "utf8");

const re = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
let m, idx = 0, fails = 0;
while ((m = re.exec(html))) {
  idx++;
  if (!m[1].trim()) continue;
  try { new vm.Script(m[1], { filename: `script${idx}.js` }); }
  catch (e) { fails++; console.log(`FAIL Script #${idx}: ${e.message}`); }
}
console.log("Post-inject script fails:", fails);
