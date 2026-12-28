const fs = require("fs");
const lines = fs.readFileSync("server.js", "utf8").split(/\r?\n/);
let depth = 0;
for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  const before = depth;
  let inStr = false, quote = "", esc = false;
  for (let j = 0; j < line.length; j++) {
    const ch = line[j];
    if (esc) { esc = false; continue; }
    if (ch === "\\") { esc = true; continue; }
    if (inStr) { if (ch === quote) inStr = false; continue; }
    if (ch === "'" || ch === '"' || ch === "`") { inStr = true; quote = ch; continue; }
    if (ch === "{") depth++;
    if (ch === "}") depth--;
  }
  if (i >= 330 && i <= 380) {
    console.log(`${i + 1} [${before}->${depth}]: ${line}`);
  }
}
console.log("FINAL_DEPTH:", depth);
