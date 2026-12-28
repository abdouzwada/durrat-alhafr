const fs = require("fs");
const lines = fs.readFileSync("server.js", "utf8").split(/\r?\n/);
let depth = 0, inStr = false, quote = "", esc = false, inBlock = false;
for (let i = 0; i < lines.length; i++) {
  const line = lines[i], before = depth;
  for (let j = 0; j < line.length; j++) {
    const ch = line[j], next = line[j + 1];
    if (inBlock) { if (ch === "*" && next === "/") { inBlock = false; j++; } continue; }
    if (!inStr && ch === "/" && next === "*") { inBlock = true; j++; continue; }
    if (!inStr && ch === "/" && next === "/") break;
    if (esc) { esc = false; continue; }
    if (ch === "\\") { esc = true; continue; }
    if (inStr) { if (ch === quote) inStr = false; continue; }
    if (ch === "'" || ch === '"' || ch === "`") { inStr = true; quote = ch; continue; }
    if (ch === "{") depth++;
    if (ch === "}") depth--;
  }
  if (depth < before && depth < 0) console.log((i + 1) + " [" + before + "->" + depth + "]: " + line);
}
console.log("FINAL_DEPTH:", depth);
