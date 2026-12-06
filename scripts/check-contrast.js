// Run: node scripts/check-contrast.js   Reads the colour tokens in web/style.css and checks WCAG text contrast (>= 4.5:1).
const fs = require("fs"), path = require("path");
const css = fs.readFileSync(path.join(__dirname, "../web/style.css"), "utf8");
const grab = (block) => Object.fromEntries([...block.matchAll(/--([a-z-]+):(#[0-9a-fA-F]{6})/g)].map((m) => [m[1], m[2]]));
const light = grab(css.match(/:root\{([^}]*)\}/)[1]);
const dark = { ...light, ...grab(css.match(/prefers-color-scheme:dark\)\{:root\{([^}]*)\}/)[1]) };
const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const PAIRS = [["ink", "bg"], ["ink", "surface"], ["mut", "bg"], ["mut", "surface"], ["acc", "bg"], ["acc", "surface"], ["acc-ink", "acc"], ["ok", "bg"], ["ok", "surface"], ["warn", "bg"], ["warn", "surface"], ["bad", "bg"], ["bad", "surface"]];
let fails = 0;
for (const [name, t] of [["light", light], ["dark", dark]]) for (const [f, b] of PAIRS) { const r = ratio(t[f], t[b]), ok = r >= 4.5; if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"} ${name} ${f} on ${b}: ${r.toFixed(2)}:1`); }
// text on the danger button
for (const [name, t] of [["light", light], ["dark", dark]]) { const r = ratio(t["bad-ink"], t.bad), ok = r >= 4.5; if (!ok) fails++; console.log(`${ok ? "PASS" : "FAIL"} ${name} bad-ink on danger button: ${r.toFixed(2)}:1`); }
console.log(fails ? fails + " FAILED" : "ALL PASSED"); process.exit(fails ? 1 : 0);
