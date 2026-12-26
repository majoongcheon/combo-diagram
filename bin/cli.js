#!/usr/bin/env node
// combo-diagram CLI: combo-diagram a.puml|a.svg [b.puml ...] --out DIR [--pptx FILE] [--header TEXT] [--size fit|grow] [--min-pt N] [--font NAME] [--font-file PATH] [--color rich|plain] [--splines auto|ortho|spline|polyline] [--lines connector|route] [--fold auto|off] [--layout builtin|plantuml] [--palette spec_lock.md|colors.json] [--deck IN.pptx --place NAME=SLIDE:SLOT ...] [--no-png]
import fs from "fs"; import path from "path";
import { render, minPtOf } from "../src/index.js";
const a = process.argv.slice(2), opt = { png: true }, inputs = [];
const val = k => { const i = a.indexOf(k); return i >= 0 ? a.splice(i, 2)[1] : undefined; };
if (!a.length || a.includes("-h") || a.includes("--help")) { console.log(fs.readFileSync(new URL(import.meta.url)).toString().split("\n")[1].replace(/^\/\/ /, "usage: ")); process.exit(a.length ? 0 : 1); }
for (const [k, n] of [["--out", "outDir"], ["--pptx", "pptx"], ["--header", "header"], ["--size", "size"], ["--font", "font"], ["--font-file", "fontFile"], ["--color", "color"], ["--splines", "splines"], ["--lines", "lines"], ["--fold", "fold"], ["--layout", "layout"], ["--palette", "palette"], ["--deck", "deck"]]) { const v = val(k); if (v !== undefined) opt[n] = v; }
// --place 이름=쪽:자리 (여러 번): 덱에 넣을 자리. 이름이 같은 파일이 여럿이면 차례대로 쓴다
const places = {}; for (let v; (v = val("--place")) !== undefined;) { const m = /^(.+?)=(\d+):(.+)$/.exec(v || ""); if (!m) { console.error("--place needs NAME=SLIDE:SLOT, got " + v); process.exit(2); } (places[m[1]] ||= []).push({ slide: +m[2], slot: m[3] }); }
if (a.includes("--min-pt")) { try { opt.minPt = minPtOf(val("--min-pt") ?? "", "--min-pt"); } catch (e) { console.error(e.message); process.exit(2); } }
const np = a.indexOf("--no-png"); if (np >= 0) { a.splice(np, 1); opt.png = false; }
if (!opt.outDir) { console.error("--out is required"); process.exit(2); }
// 모르는 옵션 · 읽을 수 없는 파일: 한 줄 오류로 멈춘다(아무것도 만들기 전)
const odd = a.find(f => f.startsWith("--")); if (odd) { console.error("unknown or repeated option " + odd + " (see --help)"); process.exit(2); }
const read = f => { try { return fs.readFileSync(f, "utf8"); } catch (e) { console.error("cannot read " + f + " (" + (e.code === "ENOENT" ? "no such file" : e.code || e.message) + ")"); process.exit(2); } };
for (const f of a) { const name = path.basename(f).replace(/\.[^.]+$/, ""); inputs.push({ name, source: read(f), path: f, ...(places[name]?.shift() || {}) }); }
const r = await render(inputs, opt);
console.log(r.report);
process.exit(0);
