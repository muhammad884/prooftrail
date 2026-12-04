// Run: node scripts/check-links.js   (no dependencies, local Markdown links only)
// Files and folders must exist (error). #anchors are checked best-effort against GitHub-style heading slugs (warning).
// External http(s) links are listed, not fetched.
const fs = require("fs"), path = require("path");
const root = path.resolve(__dirname, "..");
const SKIP = new Set([".git", "node_modules", "tools", ".vercel"]);
function walk(d, out = []) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p, out); else if (e.name.endsWith(".md")) out.push(p);
  }
  return out;
}
const strip = (t) => t.replace(/```[\s\S]*?```/g, "").replace(/~~~[\s\S]*?~~~/g, "").replace(/`[^`\n]*`/g, "");
const slug = (h) => h.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").replace(/\s/g, "-");
const anchors = {};
function anchorsOf(file) {
  if (!anchors[file]) {
    const seen = {}, set = new Set();
    for (const m of strip(fs.readFileSync(file, "utf8")).matchAll(/^#{1,6}\s+(.+?)\s*#*\s*$/gm)) {
      let s = slug(m[1].replace(/[*_`[\]]/g, "")); const n = seen[s] || 0; seen[s] = n + 1; set.add(n ? `${s}-${n}` : s);
    }
    anchors[file] = set;
  }
  return anchors[file];
}
let errors = 0, warnings = 0, checked = 0; const external = new Set();
for (const file of walk(root)) {
  const rel = path.relative(root, file), text = strip(fs.readFileSync(file, "utf8"));
  const targets = [...text.matchAll(/!?\[[^\]]*\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)].map((m) => m[1]);
  for (const m of text.matchAll(/^\s*\[[^\]]+\]:\s*<?(\S+?)>?(?:\s|$)/gm)) targets.push(m[1]);
  for (const t of targets) {
    if (/^(https?:|mailto:|tel:)/i.test(t)) { external.add(t); continue; }
    checked++;
    const [pathPart, frag] = t.split("#"); const clean = decodeURIComponent((pathPart || "").split("?")[0]);
    const target = clean ? path.resolve(path.dirname(file), clean) : file;
    if (clean && !target.startsWith(root)) { console.log(`ERROR  ${rel}: link leaves the repository: ${t}`); errors++; continue; }
    if (!fs.existsSync(target)) { console.log(`ERROR  ${rel}: missing target: ${t}`); errors++; continue; }
    if (frag && target.endsWith(".md") && fs.statSync(target).isFile() && !anchorsOf(target).has(decodeURIComponent(frag).toLowerCase())) {
      console.log(`WARN   ${rel}: anchor not found (best-effort check): ${t}`); warnings++;
    }
  }
}
console.log(`checked ${checked} local links in ${walk(root).length} Markdown files: ${errors} errors, ${warnings} warnings`);
console.log(`external links (not fetched): ${external.size}`); for (const u of [...external].sort()) console.log("  " + u);
process.exit(errors ? 1 : 0);
