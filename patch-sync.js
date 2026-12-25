const fs = require("fs");
for (const file of ["index.html", "public/index.html"]) {
  if (!fs.existsSync(file)) continue;
  let html = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  if (!html.includes("bookings:updated")) {
    const patch = [
      "<script>",
      "  if (typeof socket !== \"undefined\" && socket) {",
      "    socket.on(\"bookings:updated\", () => {",
      "      if (typeof loadInitialFromServer === \"function\") loadInitialFromServer();",
      "    });",
      "  }",
      "  setInterval(() => {",
      "    if (typeof loadInitialFromServer === \"function\") loadInitialFromServer();",
      "  }, 15000);",
      "</script>"
    ].join("\n");
    html = /<\/body>/i.test(html) ? html.replace(/<\/body>/i, patch + "\n</body>") : html + "\n" + patch;
  }
  fs.writeFileSync(file, html, "utf8");
}
console.log("Patched index.html and public/index.html");
