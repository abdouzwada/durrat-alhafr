const fs = require("fs");
const PUBLIC_API = "https://YOUR-PUBLIC-BACKEND.example.com";

const cfg = [
  "<script>",
  "  (function () {",
  "    const isLocal = [\"localhost\", \"127.0.0.1\"].includes(location.hostname);",
  `    window.DURRAT_API_BASE = isLocal ? "" : "${PUBLIC_API}";`,
  "    const origFetch = window.fetch.bind(window);",
  "    window.fetch = function (input, init) {",
  "      if (typeof input === \"string\" && input.startsWith(\"/api/\") && window.DURRAT_API_BASE) {",
  "        input = window.DURRAT_API_BASE + input;",
  "      }",
  "      return origFetch(input, init);",
  "    };",
  "  })();",
  "</script>"
].join("\n");

for (const file of ["index.html", "public/index.html"]) {
  if (!fs.existsSync(file)) continue;
  let html = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  html = html.replace(/<script>\s*\(function \(\) \{\s*const isLocal[\s\S]*?<\/script>\s*/g, "");
  html = /<\/head>/i.test(html) ? html.replace(/<\/head>/i, cfg + "\n</head>") : cfg + "\n" + html;
  fs.writeFileSync(file, html, "utf8");
}
console.log("Configured DURRAT_API_BASE");
