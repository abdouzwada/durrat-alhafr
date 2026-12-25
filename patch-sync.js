const fs = require("fs");

const block = [
  "<script>",
  "  (function () {",
  "    function refreshDurratState() {",
  "      for (const fn of [\"loadInitialFromServer\", \"loadBookings\", \"fetchBookings\", \"loadState\", \"renderRooms\", \"renderAll\"]) {",
  "        if (typeof window[fn] === \"function\") { window[fn](); return; }",
  "      }",
  "    }",
  "    if (typeof window.io === \"function\") {",
  "      const base = window.DURRAT_API_BASE || \"\";",
  "      const liveSocket = window.socket || window.io(base || undefined, { transports: [\"websocket\", \"polling\"] });",
  "      window.socket = liveSocket;",
  "      liveSocket.on(\"connect\", () => console.log(\"Socket connected:\", liveSocket.id));",
  "      liveSocket.on(\"bookings:updated\", () => refreshDurratState());",
  "    }",
  "    document.addEventListener(\"visibilitychange\", () => {",
  "      if (!document.hidden) refreshDurratState();",
  "    });",
  "    setInterval(refreshDurratState, 15000);",
  "  })();",
  "</script>"
].join("\n");

for (const file of ["index.html", "public/index.html"]) {
  if (!fs.existsSync(file)) continue;
  let html = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  html = html.replace(/<script>\s*\(function \(\) \{[\s\S]*?refreshDurratState[\s\S]*?<\/script>\s*/g, "");
  html = html.replace(/<script>\s*if \(typeof socket !== "undefined"[\s\S]*?<\/script>\s*/g, "");
  html = /<\/body>/i.test(html) ? html.replace(/<\/body>/i, block + "\n</body>") : html + "\n" + block;
  fs.writeFileSync(file, html, "utf8");
}
console.log("Patched index.html and public/index.html cleanly");
