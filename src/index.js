// Core API: render(.puml sources) -> SVG, PNG, PPTX + a check report the caller (human or AI) can act on.
import fs from "fs"; import path from "path"; import { createRequire } from "module";
import { parse, parseActivity, isActivity } from "./parse.js";
import { seqDiagram, graphDiagram } from "./layout.js";
import { fromSvg as importSvg, NAMES } from "./svg-import.js";
import { findPlantuml, runPlantuml, toPlantuml, dropDirection } from "./plantuml-run.js";
import { buildPptx, growPt } from "./pptx.js";
import { resolveFont, fontsCovering } from "./font.js";
import { applyPalette } from "./style.js";
import { loadPalette } from "./palette.js";
import { openDeck, findSlot, placeDiagram, saveDeck } from "./deck.js";
const require = createRequire(import.meta.url);
// Node 18 에서는 Graphviz wasm 이 전역 crypto 를 찾지 못해 멈춘다(Linux 컨테이너 시험, 2026-12-19) — 알아볼 수 있는 오류로 먼저 멈춘다
if (+process.versions.node.split(".")[0] < 20) throw new Error("combo-diagram needs Node.js 20 or later (this is " + process.version + ")");
// 보고 첫 줄에 판 번호를 찍는다
const VERSION = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url))).version;
let RESVG = null;
async function resvg() {
  if (RESVG) return RESVG;
  const m = await import("@resvg/resvg-wasm");
  await m.initWasm(fs.readFileSync(require.resolve("@resvg/resvg-wasm/index_bg.wasm")));
  return (RESVG = m);
}
const HANGUL = /[\u{AC00}-\u{D7A3}]/u;
const FILL_MIN = 0.55, PT_MIN = 7;

function checks(d, tw, scale) {
  // geometry checks on the px drawing; scale = pt per px on the slide
  const out = [], boxes = d.ops.filter(o => ["node", "oval", "diamond", "card"].includes(o.k));
  const sizes = d.ops.filter(o => o.size).map(o => o.size).concat(d.ops.some(o => o.k === "label") ? [] : []);
  const minPx = Math.min(...d.ops.map(o => o.k === "node" && o.sub ? o.size - 3 : o.size || 99), ...d.ops.filter(o => o.k === "label").map(o => o.size), ...d.ops.flatMap(o => [...(o.head || []), ...(o.rows || []), ...(o.ends || [])].map(t => t.size)));
  if (minPx * scale < PT_MIN) out.push("small text: smallest text is " + (minPx * scale).toFixed(1) + " pt on the slide (< " + PT_MIN + " pt). Split the diagram, change direction, or use --size grow.");
  for (const b of boxes) {
    const lines = b.k === "node" ? [[b.title, b.size], [b.sub, b.size - 3]] : b.k === "card" ? (b.head || [{ t: b.title, size: b.size }]).map(l => [l.t, l.size]) : b.lines.map(l => [l, b.size]);
    const room = b.k === "diamond" ? (b.hex ? b.w - b.h * 0.8 : b.w * 0.62) : b.w - (b.k === "card" ? 2 : 8);  // 칸 줄은 아래에서 PlantUML 이 잰 폭으로 본다: tw 는 굵은 글씨 폭이라 보통 굵기 줄을 넘친다고 잘못 알렸다(v0.8.0)
    for (const [t, sz] of lines) if (t && tw(t, sz) > room) out.push('text overflow: "' + t + '" is wider than its box.');
    if (b.k === "card") { for (const r of b.rows) if (r.x + Math.min(tw(r.t, r.size), r.w || Infinity) > b.w - 2) out.push('text overflow: "' + r.t + '" is wider than its box.'); continue; }
    if (b.tag && (b.w - tw(b.title, b.size)) / 2 < tw(b.tag, 9) + 16) out.push('tag overlap: the "' + b.tag + '" tag touches "' + b.title + '".');
  }
  const labels = d.ops.filter(o => o.k === "label").map(o => { const w = o.w || tw(o.t, o.size) + 4, x = { middle: o.x - w / 2, start: o.x, end: o.x - w }[o.anchor]; return { t: o.t, x, y: o.y - o.size * 0.85, w, h: o.size * 1.1 }; }).concat(d.ops.flatMap(o => o.ends || []));
  const ov = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  for (let i = 0; i < labels.length; i++) {
    for (let j = i + 1; j < labels.length; j++) if (ov(labels[i], labels[j])) out.push('label overlap: "' + labels[i].t + '" and "' + labels[j].t + '".');
    const m = d.imported ? 4 : 2;  // PlantUML 은 갈래 글을 상자 바로 옆에 둔다
    for (const b of boxes) if (ov(labels[i], { x: b.x + m, y: b.y + m, w: b.w - 2 * m, h: b.h - 2 * m })) out.push('label on a box: "' + labels[i].t + '" covers "' + (b.title || (b.lines || []).join(" ")) + '".');
  }
  // 줄바꿈 표시가 글자로 남았는지(상자 · 선 글 · 메모 모두). 2026-12-23: 판정 그림에서 그대로 찍혔는데 보고에 나오지 않았다
  for (const o of d.ops) for (const t of [o.title, o.sub, o.t, o.tab, ...(o.lines || []), ...(o.rows || []).map(r => r.t)]) if (t && t.includes("\\n")) out.push('literal "\\n" left in the text: "' + t + '".');
  if (d.routes) out.push(d.routes + (d.imported ? " line(s) kept as " + (d.from ? "original" : "PlantUML") + " paths (round trips, loops, or a glued connector would cross a box" + (d.farText ? " or leave its label behind" : "") + ")" : " line(s) kept as free paths (a glued connector would cross another box)") + "; they will not follow boxes you move in PowerPoint.");
  return [...new Set(out)];
}

// 색표 · 글꼴이 모듈 전역(style.js)에 적용되므로, 한 프로세스(MCP 서버)에서 render 가 겹치지 않게 차례로 돌린다(피클 #8 의견)
let queue = Promise.resolve();
// 같은 파일인지: 대소문자를 가리지 않는 파일 시스템(Windows · macOS)과 링크까지 본다(피클 #9 의견)
function samePath(a, b) {
  const n = p => { let r = path.resolve(p); try { r = fs.realpathSync.native(r); } catch {} return process.platform === "win32" || process.platform === "darwin" ? r.toLowerCase() : r; };
  return n(a) === n(b);
}
// 결과 파일 이름 정하기(v0.9.1). mcp.js 도 .puml 사본의 이름을 맞추려고 부른다. 이미 정한 이름을 다시 넣으면 그대로 나온다
//  - 결과 SVG 가 입력 SVG 와 같은 파일이면 _combo 를 붙인다(원본을 덮어쓰지 않는다)
//  - 앞 그림과 이름이 같으면(대소문자만 다른 것 포함) _2 · _3 을 붙인다. was 에 처음 이름을 남겨 보고에 적는다
export function nameInputs(inputs, outDir) {
  const low = s => String(s).toLowerCase(), used = new Set(), asked = new Set(inputs.map(i => low(i.name)));
  const isInput = (i, n, exts) => exts.some(x => inputs.some(k => k.path && k !== i && samePath(k.path, path.join(outDir, n + x))));
  return inputs.map(i => {
    const exts = i.path ? [".svg"] : [".svg", ".plantuml.svg", ".puml"];   // 글로 받은 그림은 mcp.js 가 원문도 이 이름으로 쓴다
    const own = i.path && samePath(i.path, path.join(outDir, i.name + ".svg")), root = own ? i.name + "_combo" : i.name, bad = n => used.has(low(n)) || isInput(i, n, exts);
    let name = root; for (let k = 2; bad(name) || (k > 2 && asked.has(low(name))); k++) name = root + "_" + k;
    used.add(low(name)); return { ...i, name, was: i.was ?? (name === root ? undefined : i.name) };
  });
}
// --min-pt · min_pt: 0 보다 큰 수가 아니면 오류(전에는 크기가 NaN 인 pptx 를 만들었다, v0.9.1)
export function minPtOf(v, what = "minPt") {
  const n = typeof v === "number" || (typeof v === "string" && v.trim()) ? Number(v) : NaN;
  if (!(n > 0 && Number.isFinite(n))) throw new Error(what + " needs a number greater than 0, got " + JSON.stringify(v));
  return n;
}
// } 가 없는 구역을 알리는 말. 내장 배치와 PlantUML 배치가 같이 쓴다(PlantUML 도 알리지 않고 그린다)
const unclosed = P => P.unclosed?.length ? ['zone without "}": ' + P.unclosed.map(s => JSON.stringify(s)).join(", ") + '. Everything after its "{" is drawn inside it. Add the missing "}" there or in a zone inside it.'] : [];
// 입력이 SVG 인지: 앞의 선언 · 주석 · DOCTYPE 을 하나씩 건너뛴다(한 정규식으로 묶으면 주석이 많을 때 수십 초가 걸린다)
function isSvg(s) {
  const skip = /\s*(?:<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<!DOCTYPE[^>\[]*(?:\[(?:"[^"]*"|'[^']*'|[^\]"'])*\]\s*)?>)/iy, root = /\s*<svg[\s>]/iy;
  let i = 0;
  for (;;) { root.lastIndex = i; if (root.test(s)) return true; skip.lastIndex = i; if (!skip.test(s)) return false; i = skip.lastIndex; }
}
export function render(inputs, opt = {}) {
  const run = queue.then(() => renderOne(inputs, opt));
  queue = run.catch(() => {});
  return run;
}

async function renderOne(inputs, opt = {}) {
  // inputs: [{name, source}] ; opt: {outDir, pptx, header, size:'fit'|'grow', minPt, font, fontFile, color:'rich'|'plain', png:true, lines:'connector'|'route', fold:'auto'|'off' (긴 한 줄 흐름을 여러 줄로 접기, 내장 배치만), layout:'builtin'|'plantuml' (default: env COMBO_LAYOUT or builtin), palette: spec_lock.md | .json (default: env COMBO_PALETTE), deck: 넣을 pptx (inputs 의 slide · slot 자리에 그림을 넣는다)}
  const o = { size: "fit", color: "rich", png: true, ...opt, minPt: opt.minPt == null ? 1.0 : minPtOf(opt.minPt) }, rich = o.color !== "plain";
  // 색표: 옵션 palette → 환경 변수 COMBO_PALETTE. 없으면 기본 색. 호출마다 기본값에서 다시 시작한다
  const palFile = o.palette || process.env.COMBO_PALETTE || "";
  const pal = palFile ? loadPalette(palFile) : { roles: {} }, typo = pal.typo || {};
  applyPalette(pal.roles);
  // 덱에 넣기: 덱을 먼저 연다(글꼴 후보가 덱 테마에 있다)
  let deck = null, deckErr = "";
  if (o.deck) { try { deck = openDeck(fs.readFileSync(o.deck)); } catch (e) { deckErr = "deck: cannot open " + o.deck + " (" + (e.code || e.message) + ")"; } }
  // 글꼴: 옵션 → 색표(spec_lock.md)의 font_family → 덱 테마 본문 글꼴 → 이 PC 기본 글꼴(한글이 있는데 한글이 없으면 한글 글꼴, Linux · macOS)
  const allText = inputs.map(i => i.source || "").join("\n"), tf = deck ? (/[가-힣]/.test(allText) && deck.themeFont.ea ? deck.themeFont.ea : deck.themeFont.latin) : "";
  const fontName = o.font || (!o.fontFile && (typo.font || (tf && !tf.startsWith("+") ? tf : ""))) || undefined;
  const F = resolveFont(fontName, o.fontFile, allText), tw = (t, size) => [...(t || "")].reduce((a, ch) => a + size * F.cw(ch), 0);
  fs.mkdirSync(o.outDir, { recursive: true });
  inputs = nameInputs(inputs, o.outDir);
  const made = [], report = [], files = [];
  let layout = (o.layout || process.env.COMBO_LAYOUT || "builtin").trim().toLowerCase();
  // 잘못 쓴 값은 내장 배치로 두고 알린다
  let note = "";
  if (!["builtin", "plantuml"].includes(layout)) { note = " (unknown value '" + layout + "', use builtin or plantuml: built-in layout is used)"; layout = "builtin"; }
  const pu = layout === "builtin" ? null : findPlantuml();
  if (layout !== "builtin") note = pu ? " (PlantUML: " + pu.where + ")" : " (PlantUML not found: built-in layout is used; set PLANTUML_JAR, see README)";
  // 첫 줄: 판 · 배치(언제나), 둘째 줄: 글꼴
  report.push("combo-diagram " + VERSION + " · layout: " + layout + note, "font: " + F.name + " (" + F.src + ")");
  if (pal.note) report.push(pal.note + (typo.font ? "; font_family " + typo.font : "") + (typo.minPt ? "; diagram text " + typo.minPt + "-" + typo.maxPt + " pt" : ""));
  if (deckErr) report.push(deckErr);
  for (const i of inputs) if (i.was) report.push("[" + i.name + "] renamed from '" + i.was + "': another diagram or input file in this call has the same name");
  report.push(...(o.notes || []));
  const fromSvg = async (inp, title, source, pre = [], auto = false) => {
    const name = inp.name;
    // PlantUML 이 그린 SVG: 배치는 그대로, 스타일만 combo 로
    // 다른 도구(Graphviz · Mermaid · draw.io · abc:diagram 자료가 든 SVG)의 SVG 도 받는다. 모르는 SVG 는 짐작하거나 그림 그대로 넣고, 그렇다고 알린다
    const r = importSvg(source, tw, rich, { lines: o.lines }), d = r.d, pu = r.from === "plantuml", tool = NAMES[r.from];
    if (r.picture) {
      const m = await resvg(), fb = F.files.map(f => fs.readFileSync(f)), v = new m.Resvg(d.ops[0].src, { font: { fontBuffers: fb, defaultFontFamily: F.name, sansSerifFamily: F.name }, fitTo: { mode: "width", value: 1600 }, background: "white" }), img = v.render();
      d.ops[0].png = img.asPng(); img.free(); v.free();
    }
    const svg = d.svg(F.name, tw), svgPath = path.join(o.outDir, name + ".svg");
    fs.writeFileSync(svgPath, svg); files.push(svgPath);
    const sc = Math.min(885 / d.w, 432 / d.h), fill = (d.w * sc) * (d.h * sc) / (885 * 432);
    const slideSc = o.size === "grow" ? growPt(d, o.minPt) : sc;
    // 덱에 넣을 때는 자리 크기로 글자 pt 를 따로 재므로, 16:9 단독 쪽 기준의 글자 크기 · 채움 검사는 하지 않는다(피클 #9 의견)
    const warn = pre.concat(r.picture ? [] : checks(d, tw, o.deck ? Infinity : slideSc), r.warn.map(w => "approximation: " + w));
    if (r.guess) warn.unshift("guessed: " + tool + " - boxes and lines were read from shapes only, so names and line ends may be wrong. Compare the PNG with the original.");
    if (r.picture) warn.unshift("picture: " + tool + " - no boxes and lines could be read; the SVG is placed as a picture and cannot be edited as shapes." + (r.html ? " Its HTML text (foreignObject) is missing in the PNG and pptx." : ""));
    if (fill < FILL_MIN && o.size !== "grow" && !o.deck) warn.unshift("low fill " + fill.toFixed(2) + " (< " + FILL_MIN + "): " + (r.type === "ACTIVITY"
      ? "the flow is " + (d.h > d.w ? "tall" : "wide") + ". " + (pre.some(w => w.startsWith("direction:")) ? "S" : "Add 'left to right direction' (" + (auto ? "drawn by the built-in layout" : "with .puml input and the built-in layout") + "), s") + "plit the flow, or use --size grow."
      : !pu ? "the layout comes from the original SVG; change the direction there and export it again, split the diagram, or use --size grow."
      : "the layout comes from PlantUML; " + (d.h > d.w ? "add" : "remove") + " 'left to right direction' in the .puml and " + (auto ? "render" : "export the SVG") + " again, split the diagram, or use --size grow."));
    if (r.hint) warn.unshift("source missing: " + r.hint);
    report.push("[" + name + "] " + (pu ? "plantuml-svg " + r.type : "svg from " + tool + (r.guess ? " (guessed)" : r.picture ? " (picture)" : "")) + ", " + r.boxes + " box(es), " + r.glued + " glued line(s), " + Math.round(d.w) + "x" + Math.round(d.h) + "px, fill " + fill.toFixed(2) + ", scale " + slideSc.toFixed(2) + " pt/px" + (warn.length ? "" : " - OK"));
    for (const w of warn) report.push("  - " + w);
    // 그림 안의 그림(SVG)에는 resvg 가 글꼴을 주지 않아 글이 빠진다 → PNG 를 만들 때는 위에서 그린 PNG 를 쓴다
    made.push({ name, inp, title, d, svg: r.picture ? svg.replace(/data:image\/svg\+xml;base64,[^"]*/, () => "data:image/png;base64," + Buffer.from(d.ops[0].png).toString("base64")) : svg, warn });
  };
  const failed = [];
  for (const inp of inputs) {
    const { name, source } = inp;
    if (isSvg(source)) {
      // 그림 하나를 못 읽어도 함께 준 다른 그림은 만든다
      try { await fromSvg(inp, inp.title || name, source); }
      catch (e) { failed.push(Object.assign(e, { name })); report.push("[" + name + "] failed: " + e.message); }
      continue;
    }
    let pre = [];
    // 판정(활동) 그림에 방향을 적은 경우: PlantUML 활동 그림에는 방향 문법이 없어 오류가 난다 (#6 평가 뒤 검토)
    //  내장 배치가 모두 읽을 수 있으면 일부러 내장 배치로 가로 그림을 그리고, 못 읽는 줄이 있으면 방향 줄만 빼고 PlantUML 로 보낸다
    const actLR = isActivity(source) && /^\s*left to right direction\s*$/m.test(source);
    let src = source;
    if (pu && actLR) {
      if (!parseActivity(source, HANGUL.test(source) ? "예" : "yes").unknown.length) pre = ["direction: decision flow laid out left to right by the built-in layout (PlantUML activity diagrams have no direction setting)"];
      else { src = dropDirection(source); pre = ["direction: 'left to right direction' ignored - PlantUML activity diagrams have no direction setting and this flow uses syntax the built-in layout cannot read; split the flow or use --size grow"]; }
    }
    if (pu && !(actLR && src === source) && !(!isActivity(source) && parse(source).seq)) {
      // 설정이 plantuml 이면 순서 그림을 뺀 그림은 PlantUML 로 배치한다(순서 그림은 내장 배치가 같은 모양)
      const t = toPlantuml(src, F.name), r = runPlantuml(pu, t.s, t.off);
      // PlantUML 이 순서 그림으로 읽은 것(participant 선언 없이 A -> B 만)은 내장 배치로: 순서 그림 SVG 가져오기는 지원하지 않는다
      if (r.svg && /class="participant/.test(r.svg)) pre = ["PlantUML reads this as a sequence diagram; built-in layout used. Declare the participants (actor / participant) to get the built-in sequence layout."];
      else if (r.svg) { // PlantUML 이 그린 중간 파일. 같은 이름의 입력 원본이나 다른 그림의 결과가 있으면 남기지 않는다
        const mid = path.join(o.outDir, name + ".plantuml.svg"); if (!inputs.some(i => (i.path && samePath(i.path, mid)) || i.name.toLowerCase() === name.toLowerCase() + ".plantuml")) fs.writeFileSync(mid, r.svg); const Q = parse(source); await fromSvg(inp, Q.title || name, r.svg, isActivity(source) ? pre : pre.concat(unclosed(Q)), true); continue; }
      else pre = ["PlantUML layout failed, built-in layout used: " + r.error];
    }
    const P = isActivity(source) ? parseActivity(source, HANGUL.test(source) ? "예" : "yes") : parse(source);
    const sp = o.splines && o.splines !== "auto" ? o.splines : Object.values(P.parts).some(p => ["usecase", "diamond"].includes(p.kind)) ? "ortho" : "spline";
    // 접기는 그림이 들어갈 자리의 모양으로 정한다: 덱에 넣을 때는 그 자리, 아니면 16:9 쪽. 쪽을 키우는 grow 에서는 접지 않는다
    const spot0 = deck && inp.slide && inp.slot != null && inp.slot !== "" ? findSlot(deck, +inp.slide, inp.slot) : null;
    const d = P.seq ? seqDiagram(P, tw, rich) : await graphDiagram(P, sp, tw, rich, { yes: HANGUL.test(source) ? "예" : "yes", lines: o.lines, fold: o.size === "grow" ? "off" : o.fold, box: spot0 && spot0.box ? spot0.box.slice(2).map(v => v / 12700) : undefined });
    const svg = d.svg(F.name, tw), svgPath = path.join(o.outDir, name + ".svg");
    fs.writeFileSync(svgPath, svg); files.push(svgPath);
    const sc = Math.min(885 / d.w, 432 / d.h), fill = (d.w * sc) * (d.h * sc) / (885 * 432);
    const slideSc = o.size === "grow" ? growPt(d, o.minPt) : sc;
    // 덱에 넣을 때는 자리 크기로 글자 pt 를 따로 재므로, 16:9 단독 쪽 기준의 글자 크기 · 채움 검사는 하지 않는다(피클 #9 의견)
    const warn = pre.concat(checks(d, tw, o.deck ? Infinity : slideSc));
    if (fill < FILL_MIN && o.size !== "grow" && !o.deck) warn.unshift("low fill " + fill.toFixed(2) + " (< " + FILL_MIN + "): the diagram is a wide band or tall column, so text gets small. Try 'left to right direction' (or remove it), or split the diagram.");
    if (d.emptyZones?.length) warn.push("not drawn: empty zone " + d.emptyZones.map(z => '"' + z + '"').join(", ") + ". Put a box in it or remove it.");
    if (d.noFrames) warn.push("not drawn: frame " + d.noFrames.map(s => JSON.stringify(s)).join(", ") + ". There is no participant to draw it around. Declare the participants before it.");
    // 순서 그림에는 구역을 그리지 않는다(PlantUML 에서는 문법 오류)
    if (P.seq && P.clusters.length) warn.push("not drawn: zone " + P.clusters.map(c => JSON.stringify(c.label || c.id)).join(", ") + ". A sequence diagram has no zones; the participants and messages in it are drawn.");
    if (P.groups?.length) warn.push("not drawn: group " + P.groups.map(s => JSON.stringify(s)).join(", ") + ". The supported lines in it are drawn without its border and name.");
    warn.push(...unclosed(P));
    if (P.open?.length) warn.push('frame without "end": ' + P.open.map(s => JSON.stringify(s)).join(", ") + "." + (d.noFrames ? "" : " It is drawn down to the last line."));
    if (d.undrawn?.length) warn.push("not drawn: arrow to or from a zone " + d.undrawn.join(", ") + ". Draw it to a box instead.");
    if (P.unknown.length) warn.push("ignored lines (unsupported syntax): " + P.unknown.slice(0, 5).map(s => JSON.stringify(s)).join(", ") + (P.unknown.length > 5 ? " ..." : ""));
    report.push("[" + name + "] " + (P.seq ? "sequence" : "graph") + " " + Math.round(d.w) + "x" + Math.round(d.h) + "px, fill " + fill.toFixed(2) + ", scale " + slideSc.toFixed(2) + " pt/px" + (warn.length ? "" : " - OK"));
    if (d.fold) report.push("  folded: the long flow is drawn in " + d.fold.rows + (d.fold.lr ? " rows, each read left to right" : " columns, each read top to bottom") + "; smallest text " + d.fold.from.toFixed(1) + " -> " + d.fold.to.toFixed(1) + " pt (fold: off keeps one line)");
    for (const w of warn) report.push("  - " + w);
    made.push({ name, inp, title: P.title || name, d, svg, warn });
  }
  if (failed.length && !made.length) throw failed[0];   // 만든 것이 하나도 없으면 전처럼 오류로 알린다
  if (F.missing.size) report.push("glyphs missing in " + F.name + ": " + [...F.missing].slice(0, 20).join("") + " (widths estimated; PNG uses another installed font for them). Consider --font.");
  if (o.png) {
    const R = await resvg(); const extra = F.missing.size ? fontsCovering([...F.missing], F.files) : [];
    const fontBuffers = [...F.files, ...extra].map(f => fs.readFileSync(f));
    for (const m of made) {
      try {
        const r = new R.Resvg(m.svg, { font: { fontBuffers, defaultFontFamily: F.name, sansSerifFamily: F.name }, fitTo: { mode: "width", value: o.size === "grow" ? Math.min(12000, Math.max(1600, Math.round(m.d.w * 2))) : 1600 }, background: "white" });
        const p = path.join(o.outDir, m.name + ".png"); const img = r.render(); fs.writeFileSync(p, img.asPng()); img.free(); r.free(); files.push(p);
      } catch (e) { m.warn.push("PNG could not be written: " + e.message); report.push("[" + m.name + "] PNG could not be written: " + e.message); }
    }
  }
  // 덱을 열지 못했으면 실패로 남긴다(마지막 줄이 All checks passed 가 되지 않게, 피클 #9 의견)
  if (deckErr) for (const m of made) m.warn.push("not placed: " + deckErr);
  if (deck) {
    // 덱에 넣기: 그림마다 쪽 · 자리를 찾아 그 크기에 맞춰 그린다. 원본 덱은 덮어쓰지 않는다
    const outPath = path.resolve(o.pptx || path.join(o.outDir, path.basename(o.deck).replace(/\.pptx$/i, "") + "-combo.pptx"));
    if (samePath(outPath, o.deck)) { report.push("deck: output is the same file as the input deck; give another pptx path (the original is not overwritten)"); for (const m of made) m.warn.push("not placed: output is the input deck"); }
    else {
      let placed = 0;
      for (const m of made) {
        const inp = m.inp;   // 이름으로 찾지 않는다: 이름이 같은 그림이나 _combo 가 붙은 그림이 남의 자리를 쓰거나 자리를 못 찾았다(v0.9.1)
        if (!inp.slide || inp.slot == null || inp.slot === "") { m.warn.push("not placed: give slide and slot for this diagram"); report.push("deck: [" + m.name + "] not placed - give slide and slot"); continue; }
        const spot = findSlot(deck, +inp.slide, inp.slot);
        if (spot.error) { m.warn.push(spot.error); report.push("deck: [" + m.name + "] " + spot.error); continue; }
        const r = placeDiagram(deck, spot, { name: m.name, d: m.d }, { tw, face: F.name, minPt: typo.minPt, maxPt: typo.maxPt });
        placed++; m.warn.push(...r.warn);
        report.push("deck: [" + m.name + "] slide " + inp.slide + " " + spot.how + ", " + r.size[0].toFixed(2) + " x " + r.size[1].toFixed(2) + " in, text " + r.pt[0].toFixed(1) + "-" + r.pt[1].toFixed(1) + " pt" + (r.warn.length ? "" : " - OK"));
        for (const w of r.warn) report.push("  - " + w);
      }
      fs.mkdirSync(path.dirname(outPath), { recursive: true }); fs.writeFileSync(outPath, saveDeck(deck)); files.push(outPath);
      report.push("deck: " + placed + " of " + made.length + " diagram(s) placed, masters, layouts and other slides unchanged");
    }
  } else if (o.pptx && !o.deck) {  // 덱을 요청했는데 열지 못했으면 단독 pptx 를 만들지 않는다
    const r = buildPptx(made.map(m => ({ title: m.title, d: m.d })), { font: F.name, header: o.header || "", size: o.size, minPt: o.minPt, tw });
    fs.mkdirSync(path.dirname(path.resolve(o.pptx)), { recursive: true });
    fs.writeFileSync(o.pptx, r.bytes); files.push(path.resolve(o.pptx));
    report.push("pptx: " + made.length + " slide(s), " + r.slide[0].toFixed(1) + " x " + r.slide[1].toFixed(1) + " in");
  }
  report.push("files: " + files.join(", "));
  const ok = !failed.length && made.every(m => !m.warn.length);
  if (failed.length) report.push(failed.length + " diagram(s) failed and were not drawn (see the 'failed:' lines).");
  report.push(ok ? "All checks passed. Look at the PNG once to confirm arrow directions match the source." : "Fix the warnings above by editing the .puml and rendering again (for SVG input: edit the original, export the SVG again; 'approximation' lines are information only).");
  return { ok, files, report: report.join("\n"), diagrams: [...made.map(m => ({ name: m.name, warnings: m.warn })), ...failed.map(f => ({ name: f.name, warnings: ["failed: " + f.message] }))] };
}
