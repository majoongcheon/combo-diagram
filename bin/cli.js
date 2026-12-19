#!/usr/bin/env node
// combo-diagram CLI: combo-diagram a.puml|a.svg [b.puml ...] --out DIR [--pptx FILE] [--header TEXT] [--size fit|grow] [--min-pt N] [--font NAME] [--font-file PATH] [--color rich|plain] [--splines auto|ortho|spline|polyline] [--lines connector|route] [--layout builtin|plantuml] [--palette spec_lock.md|colors.json] [--no-png]
import fs from "fs"; import path from "path";
import { render } from "../src/index.js";
const a = process.argv.slice(2), opt = { png: true }, inputs = [];
const val = k => { const i = a.indexOf(k); return i >= 0 ? a.splice(i, 2)[1] : undefined; };
if (!a.length || a.includes("-h") || a.includes("--help")) { console.log(fs.readFileSync(new URL(import.meta.url)).toString().split("\n")[1].replace(/^\/\/ /, "usage: ")); process.exit(a.length ? 0 : 1); }
for (const [k, n] of [["--out", "outDir"], ["--pptx", "pptx"], ["--header", "header"], ["--size", "size"], ["--font", "font"], ["--font-file", "fontFile"], ["--color", "color"], ["--splines", "splines"], ["--lines", "lines"], ["--layout", "layout"], ["--palette", "palette"]]) { const v = val(k); if (v !== undefined) opt[n] = v; }
const mp = val("--min-pt"); if (mp) opt.minPt = +mp;
const np = a.indexOf("--no-png"); if (np >= 0) { a.splice(np, 1); opt.png = false; }
if (!opt.outDir) { console.error("--out is required"); process.exit(2); }
for (const f of a) inputs.push({ name: path.basename(f).replace(/\.[^.]+$/, ""), source: fs.readFileSync(f, "utf8"), path: f });
const r = await render(inputs, opt);
console.log(r.report);
process.exit(0);
