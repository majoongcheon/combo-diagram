// 구조에서의 위치: index.js 가 부른다. PlantUML 이 아닌 도구의 SVG 를 읽어 공통 자료(구역 · 상자 · 선)로 바꾸고, plantuml-svg.js 의 finish() 로 그린다.
// SVG 는 그림의 표준이고 상자 사이의 관계를 적는 자리는 정해져 있지 않다. 그래서 관계는 도구마다 다른 곳에서 읽는다(2026-12-25):
//   Graphviz = 선 묶음의 <title>(a->b), Mermaid = data-ast 또는 선 id, draw.io = svg 의 content 속성(mxfile), abc:diagram 을 쓰는 도구 = <abc:diagram>
// 어느 것도 아니면 도형 모양으로 짐작하고(guess), 상자와 선을 못 찾으면 그림 그대로 넣는다(picture).
// 원 그래프(Mermaid pie · 호로 그린 부채꼴)는 조각 · 범례 · 글로 읽는다(pie). 저장하는 파일은 없다. 알려진 한계는 README 「알려진 한계와 오류」.
import { inflateSync, strFromU8 } from "fflate";
import { D } from "./draw.js";
import { C, roleKind, fillKind } from "./style.js";
import { tree, nums, pathPts, dist, polyDist, inside, onEdge, area, QTY, fromPlantumlSvg, finish } from "./plantuml-svg.js";

const sane = v => Number.isFinite(v) && Math.abs(v) < 1e7;   // 1e999 · 1e30 같은 좌표는 pptx 를 깨뜨린다
const num = v => { const n = parseFloat(v); return sane(n) ? n : 0; };
const all = (e, f, o = []) => { for (const k of e.kids) { if (f(k)) o.push(k); all(k, f, o); } return o; };
const find = (e, tag) => all(e, k => k.tag === tag)[0];
const kid = (e, tag) => e.kids.find(k => k.tag === tag);
const has = (e, c) => (" " + (e.a.class || "") + " ").includes(" " + c + " ");
const own = e => (e.text || "").replace(/\s+/g, " ").trim();

// ── 좌표 · 스타일 풀기: transform · <style> · 상속을 풀어 절대 좌표의 도형 목록으로 만든다 ──
const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const ap = (m, p) => [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]];
export function matrix(s) {
  let m = [1, 0, 0, 1, 0, 0];
  for (const [, f, a] of (s || "").matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
    const v = nums(a), r = (v[0] || 0) * Math.PI / 180;
    m = mul(m, f === "translate" ? [1, 0, 0, 1, v[0] || 0, v[1] || 0] : f === "scale" ? [v[0], 0, 0, v[1] ?? v[0], 0, 0] : f === "matrix" && v.length === 6 ? v
      : f === "rotate" ? mul(mul([1, 0, 0, 1, v[1] || 0, v[2] || 0], [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0]), [1, 0, 0, 1, -(v[1] || 0), -(v[2] || 0)])
      : f === "skewX" ? [1, 0, Math.tan(r), 1, 0, 0] : f === "skewY" ? [1, Math.tan(r), 0, 1, 0, 0] : [1, 0, 0, 1, 0, 0]);
  }
  return m;
}
// 「;」 로 나누되 괄호 안(url(data:…;base64,…))은 나누지 않는다
function parts(s) { const out = []; let n = 0, a = 0; for (let i = 0; i < s.length; i++) { const c = s[i]; if (c === "(") n++; else if (c === ")") n = Math.max(0, n - 1); else if (c === ";" && !n) { out.push(s.slice(a, i)); a = i + 1; } } out.push(s.slice(a)); return out; }
const decl = s => Object.fromEntries(parts(s || "").map(p => { const i = p.indexOf(":"); return i < 0 ? null : [p.slice(0, i).trim(), p.slice(i + 1).replace(/!important/, "").trim()]; }).filter(Boolean));
function cssRules(svg) {
  const css = all(svg, e => e.tag === "style").map(e => e.text).join("\n").replace(/\/\*[\s\S]*?\*\//g, "").replace(/@[\w-]+[^{;]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}|@[^;{]*;/g, ""), out = [];
  for (const [, sel, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) for (const s of sel.split(",")) {
    if (/[:\[+~]/.test(s)) continue;
    const parts = s.replace(/>/g, " ").trim().split(/\s+/).map(p => ({ tag: (/^[a-zA-Z][\w-]*/.exec(p) || [""])[0], id: (/#([\w-]+)/.exec(p) || [])[1], cls: [...p.matchAll(/\.([\w-]+)/g)].map(m => m[1]) }));
    out.push({ parts, d: decl(body), w: parts.reduce((n, p) => n + (p.id ? 100 : 0) + p.cls.length * 10 + (p.tag ? 1 : 0), 0) });
  }
  return out.sort((a, b) => a.w - b.w);
}
const hit = (p, e) => (!p.tag || p.tag === e.tag) && (!p.id || p.id === e.a.id) && p.cls.every(c => has(e, c));
function matches(r, chain) { let i = r.parts.length - 1, j = chain.length - 1; if (!hit(r.parts[i], chain[j])) return false; for (i--, j--; i >= 0; j--) { if (j < 0) return false; if (hit(r.parts[i], chain[j])) i--; } return true; }
const INHERIT = ["fill", "stroke", "stroke-dasharray", "font-size", "font-weight", "text-anchor", "visibility", "marker-end", "marker-start"], PROPS = [...INHERIT, "display", "opacity", "dominant-baseline"];
// 색 이름 → #rrggbb. black · white 는 뒤에서 「기본색」을 가릴 때 이름으로 견주므로 그대로 둔다
const NAMED = new Map("aliceblue:f0f8ff antiquewhite:faebd7 aqua:00ffff aquamarine:7fffd4 azure:f0ffff beige:f5f5dc bisque:ffe4c4 blanchedalmond:ffebcd blue:0000ff blueviolet:8a2be2 brown:a52a2a burlywood:deb887 cadetblue:5f9ea0 chartreuse:7fff00 chocolate:d2691e coral:ff7f50 cornflowerblue:6495ed cornsilk:fff8dc crimson:dc143c cyan:00ffff darkblue:00008b darkcyan:008b8b darkgoldenrod:b8860b darkgray:a9a9a9 darkgreen:006400 darkgrey:a9a9a9 darkkhaki:bdb76b darkmagenta:8b008b darkolivegreen:556b2f darkorange:ff8c00 darkorchid:9932cc darkred:8b0000 darksalmon:e9967a darkseagreen:8fbc8f darkslateblue:483d8b darkslategray:2f4f4f darkslategrey:2f4f4f darkturquoise:00ced1 darkviolet:9400d3 deeppink:ff1493 deepskyblue:00bfff dimgray:696969 dimgrey:696969 dodgerblue:1e90ff firebrick:b22222 floralwhite:fffaf0 forestgreen:228b22 fuchsia:ff00ff gainsboro:dcdcdc ghostwhite:f8f8ff gold:ffd700 goldenrod:daa520 gray:808080 green:008000 greenyellow:adff2f grey:808080 honeydew:f0fff0 hotpink:ff69b4 indianred:cd5c5c indigo:4b0082 ivory:fffff0 khaki:f0e68c lavender:e6e6fa lavenderblush:fff0f5 lawngreen:7cfc00 lemonchiffon:fffacd lightblue:add8e6 lightcoral:f08080 lightcyan:e0ffff lightgoldenrodyellow:fafad2 lightgray:d3d3d3 lightgreen:90ee90 lightgrey:d3d3d3 lightpink:ffb6c1 lightsalmon:ffa07a lightseagreen:20b2aa lightskyblue:87cefa lightslategray:778899 lightslategrey:778899 lightsteelblue:b0c4de lightyellow:ffffe0 lime:00ff00 limegreen:32cd32 linen:faf0e6 magenta:ff00ff maroon:800000 mediumaquamarine:66cdaa mediumblue:0000cd mediumorchid:ba55d3 mediumpurple:9370db mediumseagreen:3cb371 mediumslateblue:7b68ee mediumspringgreen:00fa9a mediumturquoise:48d1cc mediumvioletred:c71585 midnightblue:191970 mintcream:f5fffa mistyrose:ffe4e1 moccasin:ffe4b5 navajowhite:ffdead navy:000080 oldlace:fdf5e6 olive:808000 olivedrab:6b8e23 orange:ffa500 orangered:ff4500 orchid:da70d6 palegoldenrod:eee8aa palegreen:98fb98 paleturquoise:afeeee palevioletred:db7093 papayawhip:ffefd5 peachpuff:ffdab9 peru:cd853f pink:ffc0cb plum:dda0dd powderblue:b0e0e6 purple:800080 rebeccapurple:663399 red:ff0000 rosybrown:bc8f8f royalblue:4169e1 saddlebrown:8b4513 salmon:fa8072 sandybrown:f4a460 seagreen:2e8b57 seashell:fff5ee sienna:a0522d silver:c0c0c0 skyblue:87ceeb slateblue:6a5acd slategray:708090 slategrey:708090 snow:fffafa springgreen:00ff7f steelblue:4682b4 tan:d2b48c teal:008080 thistle:d8bfd8 tomato:ff6347 turquoise:40e0d0 violet:ee82ee wheat:f5deb3 whitesmoke:f5f5f5 yellow:ffff00 yellowgreen:9acd32".split(" ").map(p => p.split(":")));
const byte = v => Math.max(0, Math.min(255, Math.round(v) || 0)).toString(16).padStart(2, "0");
export function color(v, vars = {}, n = 0) {
  v = String(v || "").trim(); if (n > 8) return "";
  let m = /^var\(\s*(--[\w-]+)\s*(?:,([\s\S]*))?\)$/.exec(v); if (m) return color(vars[m[1]] ?? m[2] ?? "", vars, n + 1);
  if ((m = /^light-dark\(((?:[^(),]|\([^()]*\))+),/.exec(v))) return color(m[1], vars, n + 1);
  if ((m = /^rgba?\(([^)]*)\)$/.exec(v))) { const c = nums(m[1]); return c.length > 3 && c[3] === 0 ? "none" : c.length < 3 ? "" : "#" + c.slice(0, 3).map(byte).join(""); }
  if (/^#[0-9a-f]{3}$/i.test(v)) return "#" + [...v.slice(1)].map(c => c + c).join("").toLowerCase();
  v = v.toLowerCase();
  if (/^#[0-9a-f]{6}([0-9a-f]{2})?$/.test(v)) return v.length === 9 ? (v.endsWith("00") ? "none" : v.slice(0, 7)) : v;
  if (/^(none|transparent|black|white)$/.test(v)) return v;
  return NAMED.has(v) ? "#" + NAMED.get(v) : "";
}
const HIDE = new Set(["defs", "marker", "clipPath", "mask", "symbol", "pattern", "style", "script", "title", "desc", "metadata", "filter", "linearGradient", "radialGradient"]);
const BLOCK = /^(div|p|li|tr|table|ul|ol|h[1-6])$/;
function htmlLines(e, out = [""]) { const nl = () => { if (out[out.length - 1].trim()) out.push(""); }; for (const k of e.parts || []) { if (typeof k === "string") out[out.length - 1] += k.replace(/\s+/g, " "); else if (k.tag === "br") out.push(""); else if (BLOCK.test(k.tag)) { nl(); htmlLines(k, out); nl(); } else htmlLines(k, out); } return out; }
const lineList = l => l.map(t => t.replace(/[\s\u{a0}]+/gu, " ").trim()).filter(Boolean);

// 도형 하나: { tag, g(묶음 사슬), pts, x, y, w, h, closed, fill, stroke, dash, me, ms } · 글 하나: { tag: "text", t, x, y, size, anchor }
export function flat(svg) {
  const rules = cssRules(svg), vars = {}, out = [], ids = {}, lost = new Set();
  all({ kids: [svg] }, e => { if (e.a.id) ids[e.a.id] = e; for (const [k, v] of Object.entries(decl(e.a.style))) if (k.startsWith("--") && !(k in vars)) vars[k] = v; return false; });
  for (const r of rules) for (const [k, v] of Object.entries(r.d)) if (k.startsWith("--") && !(k in vars)) vars[k] = v;
  let used = 0;   // <use> 로 되풀이해 펼친 도형 수
  const walk = (e, m, st, chain, inUse = 0) => {
    if (inUse && ++used > 20000) { lost.add("use"); return; }
    chain = [...chain, e]; const s = Object.fromEntries(INHERIT.filter(k => st[k] != null).map(k => [k, st[k]]));
    for (const k of PROPS) if (e.a[k] != null && e.a[k] !== "") s[k] = e.a[k];
    for (const r of rules) if (matches(r, chain)) for (const k of PROPS) if (r.d[k]) s[k] = r.d[k];
    const inl = decl(e.a.style); for (const k of PROPS) if (inl[k]) s[k] = inl[k];
    if (/var\(/.test(s["font-size"] || "")) { const v = /var\(\s*(--[\w-]+)\s*(?:,([^)]*))?/.exec(s["font-size"]); s["font-size"] = nums(vars[v[1]] ?? v[2] ?? "")[0] || nums((/,\s*([\d.]+)px/.exec(vars[v[1]] || "") || [])[1] || "14")[0]; }
    if (s.display === "none" || s.visibility === "hidden" || s.opacity === "0") return;
    if (e.a.transform) m = mul(m, matrix(e.a.transform));
    const k = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1, size = (num(s["font-size"]) || 14) * k;
    if (e.tag === "svg" && chain.length > 1) { const vb = nums(e.a.viewBox || ""); m = mul(m, [1, 0, 0, 1, num(e.a.x), num(e.a.y)]); if (vb.length === 4 && vb[2] && num(e.a.width)) m = mul(m, mul([num(e.a.width) / vb[2], 0, 0, num(e.a.height) / vb[3] || 1, 0, 0], [1, 0, 0, 1, -vb[0], -vb[1]])); }
    if (e.tag === "use") { const t = ids[(e.a.href || e.a["xlink:href"] || "").slice(1)]; if (!t || inUse > 4 || chain.includes(t)) { lost.add("use"); return; } const m2 = mul(m, [1, 0, 0, 1, num(e.a.x), num(e.a.y)]); if (t.tag === "symbol") t.kids.forEach(c => walk(c, m2, s, chain, inUse + 1)); else walk(t, m2, s, chain, inUse + 1); return; }
    if (HIDE.has(e.tag)) return;
    if (e.tag === "image") { lost.add("image"); return; }
    const base = { tag: e.tag, e, chain };
    if (e.tag === "text") { texts(e, m, s, base, size, k); return; }
    if (e.tag === "foreignObject") {
      const inner = all(e, x => /margin-left|padding-top/.test(x.a.style || ""))[0], q = inner ? decl(inner.a.style) : null, fs = all(e, x => /font-size/.test(x.a.style || "")).map(x => num(decl(x.a.style)["font-size"])).filter(Boolean).pop();
      const L = lineList(htmlLines(e)), z = fs ? fs * k : size, w = num(e.a.width), h = num(e.a.height), left = q && !/center/.test(q["justify-content"] || "") && num(q.width) > 1;
      const c = ap(m, q ? [num(q["margin-left"]) + (left ? 0 : num(q.width) / 2), num(q["padding-top"])] : [num(e.a.x) + w / 2, num(e.a.y) + h / 2]);
      L.forEach((t, i) => out.push({ ...base, tag: "text", t, x: c[0], y: c[1] + (i - (L.length - 1) / 2) * z * 1.25 + z * 0.35, size: z, anchor: left ? "start" : "middle" })); return;
    }
    if (e.tag === "switch") { const t = e.kids.find(c => c.tag === "text") || e.kids.find(c => c.tag === "foreignObject") || e.kids[0]; const fo = e.kids.find(c => c.tag === "foreignObject"); if (fo && lineList(htmlLines(fo)).length) walk(fo, m, s, chain, inUse); else if (t) walk(t, m, s, chain, inUse); return; }
    let P = null, closed = true; const a = e.a;
    if (e.tag === "rect") { const x = num(a.x), y = num(a.y), w = num(a.width), h = num(a.height); P = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]; }
    else if (e.tag === "circle" || e.tag === "ellipse") { const rx = num(e.tag === "circle" ? a.r : a.rx), ry = num(e.tag === "circle" ? a.r : a.ry); P = [...Array(24)].map((_, i) => [num(a.cx) + rx * Math.cos(i * Math.PI / 12), num(a.cy) + ry * Math.sin(i * Math.PI / 12)]); }
    else if (e.tag === "line") { P = [[num(a.x1), num(a.y1)], [num(a.x2), num(a.y2)]]; closed = false; }
    else if (e.tag === "polyline" || e.tag === "polygon") { const v = nums(a.points || ""); P = []; for (let i = 0; i + 1 < v.length; i += 2) P.push([v[i], v[i + 1]]); closed = e.tag === "polygon"; }
    else if (e.tag === "path") { const r = pathPts(a.d || ""); P = r.pts; closed = r.closed || (P.length > 3 && dist(P[0], P[P.length - 1]) < 0.5) || (P.length > 3 && !!s.fill && color(s.fill, vars) !== "none" && color(s.fill, vars) !== "transparent"); }   // Mermaid 의 원통은 Z 없이 끝난다 → 채움색이 있으면 닫힌 모양
    if (P) {
      if (!P.length) return; P = P.map(p => ap(m, p)); if (!P.every(p => sane(p[0]) && sane(p[1]))) { lost.add("far"); return; } const xs = P.map(p => p[0]), ys = P.map(p => p[1]), x = Math.min(...xs), y = Math.min(...ys);
      const f = color(s.fill ?? (closed ? "black" : "none"), vars);
      out.push({ ...base, pts: P, x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y, closed, fill: f === "transparent" || /^#[0-9a-f]{6}00$/.test(f) ? "none" : f, stroke: color(s.stroke || "none", vars), dash: !!s["stroke-dasharray"] && !/^(none|0(px)?)$/.test(s["stroke-dasharray"]), me: mk(s["marker-end"]), ms: mk(s["marker-start"]) });
      return;
    }
    for (const c of e.kids) walk(c, m, s, chain, inUse);
  };
  const mk = v => { const id = (/url\(["']?[^#]*#([^"')]+)/.exec(v || "") || [])[1]; return id || null; };
  // <text> 안의 <tspan>: 새 자리(x · y · dy)가 있으면 새 줄, 없으면 같은 줄에 이어 붙인다
  const texts = (e, m, s, base, size, k) => {
    const em = (v, z) => /em\s*$/.test(v || "") ? num(v) * z : num(v), z0 = size / k, runs = []; let x = nums(e.a.x || "")[0] || 0, y = em(e.a.y, z0) + em(e.a.dy, z0);
    const put = (t, sz, anc, fresh) => { if (fresh || !runs.length) runs.push({ t: "", x, y, z: sz, anc }); const r = runs[runs.length - 1]; if (!r.t.trim()) { r.z = sz; r.anc = anc; } r.t += t; };
    const go = (n, z, anc, fresh) => {
      const q = decl(n.a.style); z = num(q["font-size"] || (/var/.test(n.a["font-size"] || "") ? "" : n.a["font-size"])) || z; anc = q["text-anchor"] || n.a["text-anchor"] || anc;
      if (n !== e) { if (n.a.x != null) { x = nums(n.a.x)[0] || 0; } if (n.a.y != null) y = em(n.a.y, z); if (n.a.dy != null) y += em(n.a.dy, z); fresh = n.a.x != null || n.a.y != null || (n.a.dy != null && Math.abs(em(n.a.dy, z)) > z * 0.6); if (fresh) put("", z, anc, true); }
      for (const c of n.parts) if (typeof c === "string") { if (c.trim() || (c && runs.length)) put(c.replace(/\s+/g, " "), z, anc, false); } else if (c.tag === "tspan" || c.tag === "a" || c.tag === "textPath") go(c, z, anc, false);
    };
    go(e, z0, s["text-anchor"] || "start", false);
    const bl = s["dominant-baseline"] || e.a["alignment-baseline"] || "", off = z => /middle|central/.test(bl) ? z * 0.35 : /hanging|before-edge/.test(bl) ? z * 0.8 : 0;
    for (const r of runs) { const t = r.t.replace(/[\s\u{a0}]+/gu, " ").trim(); if (!t) continue; const p = ap(m, [r.x, r.y + off(r.z)]); if (!sane(p[0]) || !sane(p[1]) || !(r.z * k < 1000)) { lost.add("far"); continue; } out.push({ ...base, tag: "text", t, x: p[0], y: p[1], size: r.z * k, anchor: r.anc }); }
  };
  walk(svg, [1, 0, 0, 1, 0, 0], {}, []);
  return { items: out, lost, ids, vars };
}
// ── 그림 그대로 넣을 때: PNG 를 만드는 resvg 는 var() · color-mix() 를 몰라 검게 칠한다 → 실제 값으로 바꿔 넣는다 ──
function closing(s, i) { for (let n = 0; i < s.length; i++) { if (s[i] === "(") n++; else if (s[i] === ")" && !--n) return i; } return -1; }
const comma = s => { for (let i = 0, n = 0; i < s.length; i++) { if (s[i] === "(") n++; else if (s[i] === ")") n--; else if (s[i] === "," && !n) return i; } return -1; };
const split = s => { const i = comma(s); return i < 0 ? [s] : [s.slice(0, i), ...split(s.slice(i + 1))]; };
const rgb = c => { const v = color(({ white: "#ffffff", black: "#000000" })[c] || c); return /^#[0-9a-f]{6}$/.test(v) ? [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16)) : null; };
function mix(args) {
  const [, ...P] = split(args), [a, b] = P.map(p => { const m = /^\s*(.*?)(?:\s+([\d.]+)%)?\s*$/.exec(p); return { c: m[1], p: m[2] == null ? null : m[2] / 100 }; });
  if (!a || !b) return "";
  const x = rgb(a.c), y = rgb(b.c), p = a.p ?? (b.p == null ? 0.5 : 1 - b.p), q = b.p ?? 1 - p, k = p / (p + q || 1);
  return x && y ? "#" + x.map((v, i) => Math.round(v * k + y[i] * (1 - k)).toString(16).padStart(2, "0")).join("") : a.c;   // 섞을 수 없는 색(투명 등)은 첫 색
}
// 순환하는 변수(--a: var(--a) var(--a))와 여러 갈래로 불어나는 변수에 멈추지 않게: 펼치는 중인 이름을 기억하고, 치환 횟수 · 길이에 상한을 둔다
function value(s, vars, budget = { n: 20000 }, busy = new Set(), depth = 0) {
  let out = "", rest = s;
  for (let m; depth < 40 && out.length < 1e6 && (m = /(var|color-mix)\(/.exec(rest));) {
    const open = m.index + m[1].length, end = closing(rest, open); if (end < 0 || budget.n-- <= 0) break;
    const inner = rest.slice(open + 1, end); let r = "";
    if (m[1] === "var") {
      const i = comma(inner), name = (i < 0 ? inner : inner.slice(0, i)).trim(), back = i < 0 ? "" : inner.slice(i + 1).trim();
      const cyc = busy.has(name), raw = String(cyc ? back : vars[name] ?? back).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "'");
      busy.add(name); r = value(raw, vars, budget, busy, depth + 1); if (!cyc) busy.delete(name);
    } else r = mix(value(inner, vars, budget, busy, depth + 1));
    out += rest.slice(0, m.index) + (r.length > 10000 ? "" : r); rest = rest.slice(end + 1);
  }
  return out + rest;
}
// 그림을 그리는 resvg 는 XML 규칙을 그대로 요구한다. AI 가 쓰거나 HTML 에서 복사한 SVG 에 흔히 빠지는 선언을 채운다
const standalone = src => { let done = false; return src.replace(/&(\w+);/g, (m, k) => ENT[k] ? "&#" + ENT[k].codePointAt(0) + ";" : m)
  .replace(/<!--[\s\S]*?-->|<svg(?=[\s>\/])[^>]*>/g, tag => done || tag.startsWith("<!--") ? tag : (done = true, tag.replace(/^<svg/, "<svg" + (/\sxmlns=/.test(tag) ? "" : ' xmlns="http://www.w3.org/2000/svg"') + (/xlink:/.test(src) && !/\sxmlns:xlink=/.test(src) ? ' xmlns:xlink="http://www.w3.org/1999/xlink"' : "")))); };
// 태그 안(속성)과 <style> 안만 바꾼다. 그림의 글에 적힌 "var(" 는 그대로 둔다
const plain = (src, vars) => src.replace(/(<style[^>]*>)([\s\S]*?)(<\/style>)/g, (_, a, css, b) => a + value(css, vars) + b)
  .replace(/<[^!?\/](?:"[^"]*"|'[^']*'|[^'">])*>/g, tag => tag.replace(/="([^"]*)"/g, (_, v) => '="' + value(v, vars) + '"'));
const of = (F, g) => F.items.filter(i => i.chain.includes(g));
const shapes = L => L.filter(i => i.closed && i.w > 1 && i.h > 1).sort((a, b) => b.w * b.h - a.w * a.h);
const txt = L => L.filter(i => i.tag === "text");
const boxOf = P => { const xs = P.map(p => p[0]), ys = P.map(p => p[1]), x = Math.min(...xs), y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }; };
const isDiamond = i => { const P = i.pts.filter((p, k) => !k || dist(p, i.pts[k - 1]) > 0.5), q = P.length > 1 && dist(P[0], P[P.length - 1]) < 0.5 ? P.slice(0, -1) : P, cx = i.x + i.w / 2, cy = i.y + i.h / 2; if (P.length > 6 && i.w > 14 && i.h > 14 && P.every(p => { const v = Math.abs(p[0] - cx) / (i.w / 2) + Math.abs(p[1] - cy) / (i.h / 2); return v > 0.9 && v < 1.06; })) return true;   // 모서리가 둥근 마름모(Mermaid 13)
  return q.length === 4 && q.every(p => Math.abs(p[0] - cx) < i.w * 0.03 + 0.6 || Math.abs(p[1] - cy) < i.h * 0.03 + 0.6); };
const shapeOf = i => i.tag === "ellipse" || i.tag === "circle" ? "oval" : isDiamond(i) ? "diamond" : "rect";
const fillOf = i => i.fill === "none" ? "" : i.fill;

// ── 선의 양 끝 ──
const rim = (p, r) => { const q = [Math.max(r.x, Math.min(r.x + r.w, p[0])), Math.max(r.y, Math.min(r.y + r.h, p[1]))]; if (dist(q, p) > 0.01) return q; const g = [p[0] - r.x, r.x + r.w - p[0], p[1] - r.y, r.y + r.h - p[1]], i = g.indexOf(Math.min(...g)); return i === 0 ? [r.x, p[1]] : i === 1 ? [r.x + r.w, p[1]] : i === 2 ? [p[0], r.y] : [p[0], r.y + r.h]; };
// 상자 가운데에서 p 쪽으로 곧게 나갈 때 테두리와 만나는 자리
const cut = (r, p) => { const c = [r.x + r.w / 2, r.y + r.h / 2], dx = p[0] - c[0], dy = p[1] - c[1], k = Math.min(1, 1 / Math.max(Math.abs(dx) / (r.w / 2) || 0, Math.abs(dy) / (r.h / 2) || 0, 1e-9)); return [c[0] + dx * k, c[1] + dy * k]; };
const gap = (p, r) => dist(p, rim(p, r));
// 도구가 화살촉 자리만큼 선을 짧게 끝내므로, 가까우면(기본 16px) 상자 테두리까지 잇는다
function snap(pts, A, B, m = 16) {
  const o = pts.map(p => [...p]), fit = (p, r) => gap(p, r) >= m || ((r.shape === "diamond" || r.shape === "oval") && inside(p, r)) ? p : rim(p, r);   // 마름모 · 타원은 사각 테두리 안쪽에서 닿는다
  if (A) o[0] = fit(o[0], A); if (B) o[o.length - 1] = fit(o[o.length - 1], B); return o;
}
function nearest(p, B, m = 12) { return B.filter(b => gap(p, b) <= m).sort((a, b) => gap(p, a) - gap(p, b) || area(a) - area(b))[0]; }
// 가로 · 세로로 곧은 선을 이 상자에 붙이면 기울어지는가 → 그 상자에 닿은 선이 아니다
const skews = (P, i, r) => { if (P.length !== 2) return false; const [p, q] = P, t = rim(P[i], r); return Math.abs(p[1] - q[1]) < 1 ? Math.abs(t[1] - P[i][1]) > 2 : Math.abs(p[0] - q[0]) < 1 ? Math.abs(t[0] - P[i][0]) > 2 : false; };
// 상자에 붙지 않은 가로 · 세로 선이 상자 뒤로 지나가면(생명선 등) 상자 밖의 토막만 남긴다. combo 는 선을 상자 위에 그리기 때문이다
function behind(P, B) {
  if (P.length !== 2) return [P]; const v = Math.abs(P[0][0] - P[1][0]) < 0.6 ? 1 : Math.abs(P[0][1] - P[1][1]) < 0.6 ? 0 : -1; if (v < 0) return [P];
  const c = P[0][1 - v], rev = P[0][v] > P[1][v]; let S = [[Math.min(P[0][v], P[1][v]), Math.max(P[0][v], P[1][v])]];
  for (const b of B) { const lo = v ? b.y : b.x, hi = lo + (v ? b.h : b.w), a = v ? b.x : b.y, z = a + (v ? b.w : b.h); if (c <= a + 3 || c >= z - 3) continue; S = S.flatMap(([s, e]) => hi <= s || lo >= e ? [[s, e]] : [[s, lo], [hi, e]].filter(([p, q]) => q - p > 1)); }
  return (rev ? S.reverse() : S).map(([s, e]) => (rev ? [e, s] : [s, e]).map(t => v ? [c, t] : [t, c]));
}
// 원본에 길이 없을 때: 마주 보는 변 사이를 직각으로 잇는다(지나는 점이 있으면 그 점을 지난다)
export function route(A, B, via = []) {
  const c = r => [r.x + r.w / 2, r.y + r.h / 2], ov = (a, x, b, y) => Math.min(a + x, b + y) - Math.max(a, b);
  if (via.length) { const side = (r, p) => { const inX = p[0] >= r.x && p[0] <= r.x + r.w, inY = p[1] >= r.y && p[1] <= r.y + r.h, m = c(r); return inX && !inY ? [p[0], p[1] < r.y ? r.y : r.y + r.h] : inY && !inX ? [p[0] < r.x ? r.x : r.x + r.w, p[1]] : [Math.abs(p[0] - m[0]) / r.w > Math.abs(p[1] - m[1]) / r.h ? (p[0] < m[0] ? r.x : r.x + r.w) : m[0], Math.abs(p[0] - m[0]) / r.w > Math.abs(p[1] - m[1]) / r.h ? m[1] : (p[1] < m[1] ? r.y : r.y + r.h)]; }; return [side(A, via[0]), ...via, side(B, via[via.length - 1])]; }
  const ox = ov(A.x, A.w, B.x, B.w), oy = ov(A.y, A.h, B.y, B.h), a = c(A), b = c(B), dn = b[1] > a[1], rt = b[0] > a[0];
  if (ox > 8 && oy <= 0) { const x = Math.max(A.x, B.x) + ox / 2; return [[x, dn ? A.y + A.h : A.y], [x, dn ? B.y : B.y + B.h]]; }
  if (oy > 8 && ox <= 0) { const y = Math.max(A.y, B.y) + oy / 2; return [[rt ? A.x + A.w : A.x, y], [rt ? B.x : B.x + B.w, y]]; }
  if (-oy >= -ox) { const y0 = dn ? A.y + A.h : A.y, y1 = dn ? B.y : B.y + B.h, m = (y0 + y1) / 2; return [[a[0], y0], [a[0], m], [b[0], m], [b[0], y1]]; }
  const x0 = rt ? A.x + A.w : A.x, x1 = rt ? B.x : B.x + B.w, m = (x0 + x1) / 2; return [[x0, a[1]], [m, a[1]], [m, b[1]], [x1, b[1]]];
}
// 선 위의 한 점에서 옆으로 n 만큼 떨어진 자리(draw.io 의 선 글). 선이 가는 쪽의 왼쪽이 +
const beside = (pts, t, n) => { const p = at(pts, t); if (!n) return p; const a = at(pts, t - 0.02), b = at(pts, t + 0.02), L = dist(a, b) || 1; return [p[0] + (b[1] - a[1]) / L * n, p[1] - (b[0] - a[0]) / L * n]; };
const at = (pts, t) => { const L = pts.slice(1).map((p, i) => dist(p, pts[i])), T = L.reduce((a, b) => a + b, 0); let r = T * Math.max(0, Math.min(1, t)); for (let i = 0; i < L.length; i++) { if (r <= L[i] || i === L.length - 1) { const k = L[i] ? r / L[i] : 0; return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k]; } r -= L[i]; } return pts[0]; };
const headOf = n => !n ? null : /extension|inherit|realiz|generaliz/i.test(n) ? "otri" : /aggregat/i.test(n) ? "odiamond" : /composit/i.test(n) ? "diamond" : "tri";
const qtyOf = n => !n ? null : /zeroOrMore|zero_or_more|ERzeroToMany/i.test(n) ? "0..N" : /oneOrMore|one_or_more|ERoneToMany/i.test(n) ? "1..N" : /zeroOrOne|zero_or_one|ERzeroToOne/i.test(n) ? "0..1" : /onlyOne|only_one|ERmandOne|ERone/i.test(n) ? "1" : /ERmany/i.test(n) ? "N" : null;

// 원본 자료(draw.io · abc:diagram)에는 선이 지나는 길이 다 적혀 있지 않다 → 그려진 선 가운데 양 끝이 맞는 것을 찾아 그 길을 쓴다
function drawnRoutes(M, F) {
  const votes = {}, B = [...M.boxes, ...M.zones], S = F.items.filter(i => i.closed && i.w > 6);
  for (const b of B) for (const s of S) if (Math.abs(s.w - b.w) < 0.6 && Math.abs(s.h - b.h) < 0.6) { const k = Math.round(s.x - b.x) + "," + Math.round(s.y - b.y); (votes[k] ||= []).push([s.x - b.x, s.y - b.y]); }
  const best = Object.values(votes).sort((a, b) => b.length - a.length)[0]; if (!best || best.length < Math.min(2, B.length)) return;
  const [dx, dy] = best[0], free = F.items.filter(i => !i.closed && i.pts && (i.fill === "none" || i.tag !== "path") && i.stroke !== "none" && (i.w > 6 || i.h > 6)).map(i => ({ i, pts: i.pts.map(p => [p[0] - dx, p[1] - dy]) }));
  const by = Object.fromEntries([...M.texts.filter(t => t.box).map(t => [t.id, t.box]), ...B.map(b => [b.id, b])]);
  for (const e of M.edges) {
    if (e.free || e.line) continue; const A = by[e.a], Z = by[e.b], end = (r, p, q) => p ? v => Math.min(dist(v, p), r ? gap(v, r) + 6 : 1e9) : r ? v => gap(v, r) : q ? v => dist(v, q) : null, ends = [end(A, e.p0, e.pts && e.pts[0]), end(Z, e.p1, e.pts && e.pts[e.pts.length - 1])]; if (!ends[0] || !ends[1]) continue;
    const mid = e.via && e.via.length ? f => e.via.reduce((n, v) => n + Math.min(20, polyDist(v, f)), 0) : () => 0;
    const c = free.filter(f => !f.used).flatMap(f => [[f, f.pts], [f, [...f.pts].reverse(), true]]).map(([f, p, rev]) => ({ f, p, rev, d0: ends[0](p[0]), d1: ends[1](p[p.length - 1]) })).filter(q => q.d0 < 14 && q.d1 < 14).map(q => ({ ...q, s: q.d0 + q.d1 + mid(q.p) })).sort((a, b) => a.s - b.s)[0];
    if (!c) continue; c.f.used = true; e.pts = c.p; e.drawn = true; if (e.head === undefined) { const [h0, h1] = c.rev ? [c.f.i.me, c.f.i.ms] : [c.f.i.ms, c.f.i.me]; e.head = headOf(h1); e.tail = headOf(h0); }
  }
}

// ── 도구별 읽기 → { zones, boxes, edges, texts, note } ──
function graphviz(svg, F) {
  const M = { zones: [], boxes: [], edges: [], texts: [], note: [] }, G = all(svg, e => e.tag === "g"), name = g => (kid(g, "title") || { text: "" }).text.trim();
  for (const g of G.filter(g => has(g, "cluster"))) { const L = of(F, g), s = shapes(L)[0]; if (s) M.zones.push({ id: name(g), x: s.x, y: s.y, w: s.w, h: s.h, label: txt(L).map(t => t.t).join(" ") }); }
  for (const g of G.filter(g => has(g, "node"))) {
    const L = of(F, g), s = shapes(L)[0], t = txt(L);
    if (!s) { if (t.length) { const w = Math.max(...t.map(q => q.t.length * q.size * 0.7)) + 12; M.boxes.push({ id: name(g), x: t[0].x - w / 2, y: t[0].y - t[0].size - 4, w, h: t[t.length - 1].y - t[0].y + t[0].size * 1.4 + 8, texts: t, shape: "rect" }); } continue; }
    M.boxes.push({ id: name(g), ...boxOf(s.pts), shape: shapeOf(s), fill: fillOf(s), texts: t, store: s.tag === "path" && L.some(i => i !== s && i.tag === "polyline"), seps: L.filter(i => i.tag === "polyline" && i.h < 0.6 && i.w > s.w * 0.9).map(i => i.y) });
  }
  const ids = new Set(M.boxes.map(b => b.id));
  for (const g of G.filter(g => has(g, "edge"))) {
    const L = of(F, g), p = L.find(i => i.tag === "path" && !i.closed) || L.find(i => i.pts && !i.closed); if (!p) continue;
    const T = name(g); let a, b; for (const m of T.matchAll(/->|--/g)) { const q = [T.slice(0, m.index), T.slice(m.index + 2)].map(v => ids.has(v) ? v : v.replace(/:[^:]*(:\w+)?$/, "")); if (ids.has(q[0]) && ids.has(q[1])) { [a, b] = q; break; } }
    const e = { a, b, pts: p.pts.map(q => [...q]), dash: p.dash, col: p.stroke, texts: txt(L), head: null, tail: null };
    for (const h of L.filter(i => i !== p && i.closed)) {
      const c = [h.x + h.w / 2, h.y + h.h / 2], end = dist(c, e.pts[e.pts.length - 1]) <= dist(c, e.pts[0]), from = end ? e.pts[e.pts.length - 1] : e.pts[0], tipP = [...h.pts].sort((x, y) => dist(y, from) - dist(x, from))[0], n = new Set(h.pts.map(q => q.map(v => v.toFixed(1)).join())).size;
      const k = (h.fill === "none" || h.fill === "white" ? "o" : "") + (n === 4 && h.tag === "polygon" ? "diamond" : "tri"); if (end) { e.head = k; e.pts.push(tipP); } else { e.tail = k; e.pts.unshift(tipP); }
    }
    M.edges.push(e);
  }
  const inG = new Set(G.filter(g => has(g, "cluster") || has(g, "node") || has(g, "edge"))); M.texts = txt(F.items).filter(t => !t.chain.some(c => inG.has(c)));
  return M;
}

function mermaid(svg, F) {
  const M = { zones: [], boxes: [], edges: [], texts: [], note: [] }, G = all(svg, e => e.tag === "g"), type = svg.a["aria-roledescription"] || "";
  const idOf = g => g.a["data-id"] && !/^(flowchart|classId|state|entity)-/.test(g.a["data-id"]) ? g.a["data-id"] : (/(?:^|-)(?:flowchart|classId|state|entity)-(.+?)-\d+$/.exec(g.a.id || "") || [, g.a["data-id"] || g.a.id || ""])[1];
  const alias = {}, addAlias = (g, id) => { for (const v of [id, g.a.id, g.a["data-id"], g.a.id && svg.a.id && g.a.id.startsWith(svg.a.id + "-") ? g.a.id.slice(svg.a.id.length + 1) : "", (/^n:(.*)$/.exec(g.a["data-ast"] || "") || [])[1]]) if (v && !(v in alias)) alias[v] = id; };
  const er10 = !G.some(g => has(g, "node")) && G.filter(g => /^entity-/.test(g.a.id || "")), nodeG = er10 && er10.length ? er10 : G.filter(g => has(g, "node") && topmost(g, "node"));   // 10판의 ERD 에는 node 묶음이 없다
  const used = new Set(); function topmost(g, c) { return !of(F, g).some(i => { const k = i.chain.indexOf(g); return i.chain.slice(0, k).some(p => p.tag === "g" && has(p, c)); }); }
  for (const g of G.filter(g => has(g, "cluster") || has(g, "statediagram-cluster"))) { const L = of(F, g), s = shapes(L)[0]; if (!s) continue; L.forEach(i => used.add(i)); const id = g.a["data-id"] || g.a.id || ""; addAlias(g, id); M.zones.push({ id, x: s.x, y: s.y, w: s.w, h: s.h, label: txt(L).map(t => t.t).join(" ") }); }
  for (const g of nodeG) {
    const L = of(F, g), s = shapes(L).filter(i => !has(i.e, "divider"))[0], t = txt(L); if (!s) continue; L.forEach(i => used.add(i)); const id = er10 && er10.length ? g.a.id : idOf(g); addAlias(g, id);
    M.boxes.push({ id, ...boxOf(s.pts), shape: shapeOf(s), fill: g.a["data-color-id"] ? "" : fillOf(s), texts: t, store: s.tag === "path" && /a/i.test(s.e.a.d) && /flowchart/i.test(type) && L.filter(i => i.tag === "path").length <= 2 && s.pts.length < 14, dot: !t.length && s.w <= 30 && s.h <= 30, ring: shapes(L).length > 1 && !/fork|join/i.test(g.a.class || ""), ...(!t.length && s.w <= 30 && Math.abs(s.w - s.h) < 1 && /^state/i.test(type) ? { shape: "oval" } : {}),
      seps: t.length > 1 ? [...new Set([...L.filter(i => i.pts && i !== s && (!i.closed || has(i.e, "divider"))).flatMap(i => i.pts.slice(1).map((p, k) => [i.pts[k], p])).filter(([p, q]) => Math.abs(p[1] - q[1]) < 0.8 && Math.abs(p[0] - q[0]) > s.w * 0.8).map(([p]) => p[1]), ...L.filter(i => i !== s && i.closed && has(i.e, "attributeBoxOdd")).map(i => i.y).slice(0, 1)].filter(y => y > s.y + 4 && y < s.y + s.h - 4).map(y => Math.round(y * 2) / 2))].sort((p, q) => p - q).slice(0, /^er/i.test(type) ? 1 : 9) : [] });
  }
  // 선 id(L_a_b_0)를 두 이름으로 나눈다. 이름에 밑줄이 있을 수 있어 아는 이름과 맞는 자리에서만 자른다
  const known = { has: v => v in alias }, split = v => { for (let i = 1; i < v.length; i++) if (/[_-]/.test(v[i]) && known.has(v.slice(0, i))) for (const q of [v.slice(i + 1), v.slice(i + 1).replace(/[_-]\d+$/, "")]) if (known.has(q)) return [v.slice(0, i), q]; return []; };
  const isLabel = i => i.chain.some(c => has(c, "edgeLabels") || has(c, "edgeLabel") || has(c, "edgeTerminals")) || has(i.e, "relationshipLabel") || has(i.e, "relationshipLabelBox"), marker = i => i.chain.some(c => has(c, "marker"));
  for (const i of F.items) {
    if (!i.pts || i.closed || used.has(i) || isLabel(i) || marker(i)) continue; const g = i.chain.find(c => c.tag === "g" && (has(c, "edge") || /^e:/.test(c.a["data-ast"] || ""))) || i.chain.find(c => has(c, "edgePaths")), k = i.e.a.class || "";
    if (!g && !/flowchart-link|relation|transition|relationshipLine/.test(k)) continue; used.add(i);
    const ast = /^e:(.*?)>(.*)$/.exec((g && g.a["data-ast"]) || ""), cl = [/\bLS-(\S+)/.exec(k), /\bLE-(\S+)/.exec(k)], id = i.e.a["data-id"] || i.e.a.id || (g && g.a.id) || "";
    let a, b; if (ast) { const v = g.a["data-ast"].slice(2); for (let q = v.indexOf(">"); q > 0; q = v.indexOf(">", q + 1)) if (known.has(v.slice(0, q)) && known.has(v.slice(q + 1))) { a = v.slice(0, q); b = v.slice(q + 1); break; } } else if (cl[0] && cl[1]) { a = cl[0][1]; b = cl[1][1]; } else { const m = /(?:^|-)(?:L|id|e|edge)[_-](.+)$/.exec(id); if (m) [a, b] = split(m[1]); if (!a) [a, b] = split(id); }
    const e = { a: alias[a], b: alias[b], pts: i.pts, dash: i.dash || /dotted|dashed/.test(k + " " + ((g && g.a.class) || "")), col: i.stroke, head: headOf(i.me), tail: headOf(i.ms), qty: [qtyOf(i.ms), qtyOf(i.me)] };
    if (e.qty[0]) e.tail = null; if (e.qty[1]) e.head = null;
    // 13판은 끝 모양을 marker 정의가 아니라 묶음 안의 도형으로 그린다
    if (g && ast) for (const h of of(F, g).filter(q => q !== i && marker(q))) { used.add(h); const c = [h.x + h.w / 2, h.y + h.h / 2], end = dist(c, i.pts[i.pts.length - 1]) <= dist(c, i.pts[0]), n = h.chain.filter(q => has(q, "marker")).map(q => q.a.class).join(" "), q = qtyOf(n); if (q) e.qty[end ? 1 : 0] = q; else e[end ? "head" : "tail"] = headOf(n.replace(/\bmarker\b/g, "")) === "tri" || !n.replace(/\bmarker\b/g, "").trim() ? (isDiamond(h) ? "diamond" : "tri") : headOf(n); }
    M.edges.push(e);
  }
  M.labels = txt(F.items).filter(isLabel); M.texts = txt(F.items).filter(t => !used.has(t) && !isLabel(t));
  return M;
}

const ENT = { nbsp: " ", mdash: "—", ndash: "–", hellip: "…", rarr: "→", larr: "←", middot: "·", times: "×", bull: "•" };   // XML 에 없는 HTML 이름
const htmlText = v => { const s = String(v || "").replace(/&(\w+);/g, (m, k) => ENT[k] ?? m); return lineList(/<\w|&\w+;/.test(s) ? htmlLines(tree("<r>" + s.replace(/<br\s*>/gi, "<br/>").replace(/<(hr|img|input)\b([^>]*[^/])?>/gi, "") + "</r>")) : s.split(/\n/)); };
const styleOf = s => { const o = {}; for (const p of (s || "").split(";")) { const i = p.indexOf("="); if (i < 0) { if (p.trim()) o[p.trim()] = "1"; } else o[p.slice(0, i).trim()] = p.slice(i + 1).trim(); } return o; };
function drawio(svg, F) {
  const M = { zones: [], boxes: [], edges: [], texts: [], note: [] }; let d = tree(svg.a.content), pages = all(d, e => e.tag === "diagram");
  if (pages.length > 1) M.note.push("the draw.io source has " + pages.length + " pages; only the first one is read");
  if (pages.length && !pages[0].kids.length) { const b = atob(pages[0].text.trim()), raw = strFromU8(inflateSync(Uint8Array.from(b, c => c.charCodeAt(0)))); d = tree(/^\s*</.test(raw) ? raw : decodeURIComponent(raw)); } else if (pages.length) d = pages[0];
  // <object label id><mxCell/></object> 꼴은 겉 요소에 이름과 id 가 있다
  const cells = []; (function walk(e) { for (const k of e.kids) { if (k.tag === "mxCell") cells.push({ ...k.a, id: k.a.id ?? e.a.id, value: k.a.value ?? (e.tag === "object" || e.tag === "UserObject" ? e.a.label : ""), geo: kid(k, "mxGeometry") }); else walk(k); } })(d);
  const by = Object.fromEntries(cells.map(c => [c.id, c])), st = c => (c.st ||= styleOf(c.style)), g = c => (c.geo || { a: {}, kids: [] }), hidden = c => c && (c.visible === "0" || hidden(by[c.parent]));
  const pos = c => { const p = by[c.parent], o = p && p.vertex === "1" ? pos(p) : [0, 0]; if (g(c).a.relative === "1" && p && p.vertex === "1") return [o[0] + num(g(c).a.x) * num(g(p).a.width), o[1] + num(g(c).a.y) * num(g(p).a.height)]; return [o[0] + num(g(c).a.x), o[1] + num(g(c).a.y)]; };
  const pt = (e, as) => { const p = e.kids.find(k => k.a.as === as); return p ? [num(p.a.x), num(p.a.y)] : null; };
  for (const c of cells.filter(c => c.vertex === "1" && !hidden(c) && !(by[c.parent] && by[c.parent].edge === "1"))) {
    const s = st(c), quarter = Math.abs(num(s.rotation)) % 180 === 90; let [x, y] = pos(c), w = num(g(c).a.width), h = num(g(c).a.height); if (quarter) { x += (w - h) / 2; y += (h - w) / 2; [w, h] = [h, w]; } const lines = htmlText(c.value), size = num(s.fontSize) || 12; if (w < 1 || h < 1) continue;
    const bare = "text" in s || (s.strokeColor === "none" && (!s.fillColor || s.fillColor === "none"));
    if ("group" in s && !lines.length) continue;
    if (s.shape === "image" && !lines.length && !cells.some(e => e.edge === "1" && (e.source === c.id || e.target === c.id))) continue;   // 이름도 선도 없는 장식 그림
    if (bare) { if (lines.length) M.texts.push({ x: s.align === "left" ? x : x + w / 2, y: y + h / 2, size, anchor: s.align === "left" ? "start" : "middle", lines, w, id: c.id, box: { x, y, w, h } }); continue; }
    if (s.shape === "waypoint") { M.boxes.push({ id: c.id, x: x + w / 2 - 4, y: y + h / 2 - 4, w: 8, h: 8, lines: [], size, fill: "", shape: "oval", dot: true }); continue; }
    const kind = s.shape || "", b = { id: c.id, x, y, w, h, lines, size, fill: color(s.fillColor === "default" ? "" : s.fillColor), shape: "rhombus" in s || kind === "rhombus" ? "diamond" : "ellipse" in s ? "oval" : "rect", store: /cylinder|datastore|database/i.test(kind) };
    if ("swimlane" in s || s.container === "1") M.zones.push({ ...b, label: lines.join(" ") }); else M.boxes.push(b);
  }
  const drawn = new Set([...M.boxes, ...M.zones, ...M.texts].map(b => b.id));
  for (const c of cells.filter(c => c.edge === "1" && !hidden(c))) {
    const s = st(c), p = by[c.parent], o = p && p.vertex === "1" ? pos(p) : [0, 0], mv = q => q && [q[0] + o[0], q[1] + o[1]], arr = g(c).kids.find(k => k.a.as === "points"), via = arr ? arr.kids.filter(k => k.tag === "mxPoint").map(k => mv([num(k.a.x), num(k.a.y)])) : [], p0 = mv(pt(g(c), "sourcePoint")), p1 = mv(pt(g(c), "targetPoint"));
    const hd = (n, fill, dflt) => { const v = n ?? dflt; return v === "none" || qtyOf(v) ? null : /diamond/i.test(v) ? (fill === "0" ? "odiamond" : "diamond") : /block|triangle/i.test(v) && fill === "0" ? "otri" : "tri"; };
    const e = { a: drawn.has(c.source) ? c.source : undefined, b: drawn.has(c.target) ? c.target : undefined, via, dash: s.dashed === "1", col: color(s.strokeColor), head: hd(s.endArrow, s.endFill, "classic"), tail: hd(s.startArrow, s.startFill, "none"), qty: [qtyOf(s.startArrow), qtyOf(s.endArrow)], labels: [], size: num(s.fontSize) || 11 };
    // 상자에 붙은 쪽의 sourcePoint · targetPoint 는 옛 자리가 남은 값이다. exitX · entryX 는 상자 안의 상대 위치(1 = 오른쪽 · 아래 끝)
    const pin = (id, x, y, dx, dy) => { const q = by[id]; if (!q || x == null || y == null || by[id].vertex !== "1") return null; const o = pos(q); const w = num(g(q).a.width), h = num(g(q).a.height), dir = { south: 90, west: 180, north: 270 }[st(q).direction] || 0, t = (num(st(q).rotation) + dir) * Math.PI / 180, side = dir % 180 === 90, u = (num(x) - 0.5) * (side ? h : w) + num(dx), v = (num(y) - 0.5) * (side ? w : h) + num(dy); return [o[0] + w / 2 + u * Math.cos(t) - v * Math.sin(t), o[1] + h / 2 + u * Math.sin(t) + v * Math.cos(t)]; };
    e.straight = !s.edgeStyle && !via.length;   // edgeStyle 이 없는 선은 draw.io 가 곧게 잇는다
    e.p0 = pin(e.a, s.exitX, s.exitY, s.exitDx, s.exitDy) || (e.a ? null : p0); e.p1 = pin(e.b, s.entryX, s.entryY, s.entryDx, s.entryDy) || (e.b ? null : p1); if (!e.a && !e.b && p0 && p1) e.pts = [p0, ...via, p1];
    const v = htmlText(c.value); if (v.length) e.labels.push({ t: v.join(" "), at: 0.5 + num(g(c).a.x) / 2, n: num(g(c).a.y), off: pt(g(c), "offset") });
    for (const k of cells.filter(k => k.vertex === "1" && k.parent === c.id)) { const t = htmlText(k.value); if (t.length) e.labels.push({ t: t.join(" "), at: 0.5 + num(g(k).a.x) / 2, n: num(g(k).a.y), off: pt(g(k), "offset") }); }
    M.edges.push(e);
  }
  enclose(M); mergeText(M); drawnRoutes(M, F); return M;
}

function ddbm(svg, F) {
  const M = { zones: [], boxes: [], edges: [], texts: [], note: [] }, d = tree(find(svg, "abc:diagram").text), pages = all(d, e => e.tag === "page"), root = pages[0] || d;
  if (pages.length > 1) M.note.push("the abc:diagram source has " + pages.length + " pages; only the first one is read");
  const N = all(root, e => e.tag === "node"), by = Object.fromEntries(N.map(n => [n.a.id, n])), pos = n => { const p = by[n.a.parent], o = p ? pos(p) : [0, 0]; return [o[0] + num(n.a.x), o[1] + num(n.a.y)]; }, parents = new Set(N.map(n => n.a.parent).filter(Boolean));
  // 끝 표시(startMark · endMark): ERD 는 관계 수, 나머지는 화살촉. 적혀 있으면 kind 로 짐작하지 않는다
  const MARK = { oneOnly: "1", one: "1", zeroOne: "0..1", many: "N", zeroMany: "0..N", oneMany: "1..N" }, tip = v => !v || v === "none" || MARK[v] ? null : /diamond/i.test(v) ? (/open|hollow|empty/i.test(v) ? "odiamond" : "diamond") : /triangle|block/i.test(v) && /open|hollow|empty/i.test(v) ? "otri" : "tri";
  const life = {}, port = q => { const n = q && by[q.a.node], v = q && nums(q.a.port || ""); if (!n || v.length < 2) return null; const [x, y] = pos(n); return [x + v[0] * num(n.a.w), y + v[1] * num(n.a.h)]; };
  for (const n of N) {
    const [x, y] = pos(n), lines = lineList(((kid(n, "label") || {}).text || "").split("\n")), s = n.a.shape || "", b = { id: n.a.id, x, y, w: num(n.a.w), h: num(n.a.h), lines, size: 13, shape: /decision|diamond|gateway/i.test(s) ? "diamond" : /use-?case|ellipse/i.test(s) ? "oval" : "rect", store: /database|datastore|cylinder/i.test(s), actor: /actor/i.test(s) };
    if (b.w < 1 || b.h < 1) continue;
    // 시퀀스의 생명선: 노드가 위에서 아래까지 한 덩어리다 → 위의 이름 상자와 세로선으로 나눈다. 메시지는 이름 상자가 아니라 세로선에 닿는다
    if (/^sequence\//.test(s) && b.h > 200) { const h = 44, cx = b.x + b.w / 2; M.boxes.push({ ...b, h, actor: /actor/.test(s) }, { ...b, id: b.id + "~foot", y: b.y + b.h + 6, h, actor: /actor/.test(s) }); M.edges.push({ pts: [[cx, b.y + h], [cx, b.y + b.h]], head: null, line: true }); life[b.id] = b; continue; }
    // 칸이 있는 상자(표 · class): 칸의 글을 줄로 싣는다
    const rows = all(n, e => /^(row|field|attr|attribute|column|item|operation|method)$/.test(e.tag)).map(e => own(e) || [/PK/.test(e.a.key || "") && "#", /FK/.test(e.a.key || "") && "→", e.a.name, e.a.type].filter(Boolean).join(" ")).filter(Boolean); if (rows.length) b.rows = rows;
    if (parents.has(b.id)) M.zones.push({ ...b, label: lines.join(" ") }); else M.boxes.push(b);
  }
  for (const n of all(root, e => e.tag === "edge")) {
    const end = r => kid({ kids: n.kids.filter(k => k.a.role === r) }, "end"), s = end("source"), t = end("target"), k = n.a.kind || "", l = n.kids.filter(q => q.tag === "label" && own(q));
    const p0 = port(s), p1 = port(t), seq = p0 && p1 && (life[s.a.node] || life[t.a.node]), via0 = n.kids.filter(q => q.tag === "point").map(q => [num(q.a.x), num(q.a.y)]);
    if (seq) { const self = s.a.node === t.a.node; M.edges.push({ pts: self ? [p0, ...(via0.length ? via0 : [[p0[0] + 40, p0[1]], [p0[0] + 40, Math.max(p1[1], p0[1] + 16)]]), [p1[0], Math.max(p1[1], p0[1] + 16)]] : [p0, ...via0, p1], free: true, dash: /reply|return/i.test(k), kind: k, head: "tri", labels: l.map(q => ({ t: own(q), at: self ? 0.5 : 0.5, off: q.a.dx || q.a.dy ? [num(q.a.dx), num(q.a.dy)] : [self ? 6 : 0, -9] })), size: 11 }); continue; }
    const m0 = n.a.startMark, m1 = n.a.endMark, marks = m0 != null || m1 != null ? { head: tip(m1), tail: tip(m0), qty: [MARK[m0] || null, MARK[m1] || null] } : {};
    M.edges.push({ ...marks, p0, p1, a: s && s.a.node, b: t && t.a.node, via: n.kids.filter(q => q.tag === "point").map(q => [num(q.a.x), num(q.a.y)]), dash: /depend|realiz|include|extend|return/i.test(k), kind: k, labels: l.map(q => ({ t: own(q), at: q.a.at ? num(q.a.at) : 0.5, off: [num(q.a.dx), num(q.a.dy)] })), size: 11 });
  }
  enclose(M); drawnRoutes(M, F);
  for (const e of M.edges) if (e.head === undefined) e.head = /generaliz|inherit|realiz/i.test(e.kind) ? "otri" : /composit/i.test(e.kind) ? null : /depend|flow|message|transition|include|extend|control|directed/i.test(e.kind) ? "tri" : null;
  return M;
}
// 다른 상자를 품은 상자는 구역이다
function enclose(M) { M.boxes = M.boxes.filter(z => { const q = M.boxes.some(b => b !== z && area(b) < area(z) && b.x >= z.x - 1 && b.y >= z.y - 1 && b.x + b.w <= z.x + z.w + 1 && b.y + b.h <= z.y + z.h + 1); if (q) M.zones.push({ ...z, label: (z.lines || []).join(" ") }); return !q; }); }
// 글 없는 상자 위에 따로 놓인 글은 그 상자의 이름이다
function mergeText(M) { M.texts = M.texts.filter(t => { const b = M.boxes.filter(b => !b.lines.length && inside([t.x + (t.anchor === "start" ? t.w / 2 : 0), t.y], b)).sort((a, c) => area(a) - area(c))[0]; if (b) { b.lines = t.lines; b.size = t.size; for (const e of M.edges) { if (e.a === t.id) e.a = b.id; if (e.b === t.id) e.b = b.id; } } return !b; }); }

// ── 공통 자료 → 그림 ──
function wrap(t, size, room, tw) { const out = []; let cur = ""; for (const w of t.split(" ")) { const n = cur ? cur + " " + w : w; if (cur && tw(n, size) > room) { out.push(cur); cur = w; } else cur = n; } if (cur) out.push(cur); return out; }
function put(d, b, kind, tw) {
  const paras = b.lines && b.lines.length ? b.lines : [""], k = b.shape === "diamond" ? 0.62 : 1, room = b.w * k - (k < 1 ? 0 : 10), tall = b.h * (k < 1 ? 0.66 : 1) - 2; let size = Math.min(20, Math.max(8, b.size || 13)), L;
  for (;; size -= 0.5) { L = paras.flatMap((p, i) => wrap(p, size, room, tw).map(t => ({ t, main: !i }))); if (!L.length) L = [{ t: "", main: true }]; if (size <= 6 || (L.every(l => tw(l.t, size) <= room) && L.length * size * 1.25 <= tall)) break; }
  size = Math.round(size * 10) / 10;
  if (b.shape === "diamond") d.diamond(b.id, b.x + b.w / 2, b.y + b.h / 2, b.w, b.h, L.map(l => l.t), size, false);
  else if (b.shape === "oval") d.oval(b.id, b.x, b.y, b.w, b.h, L.map(l => l.t), size, kind, false);
  else if (L.length === 1) d.node(b.id, b.x, b.y, b.w, b.h, L[0].t, "", "", kind, size, true);
  else d.card(b.id, b.x, b.y, b.w, b.h, paras.join(" "), [], [], kind, size, L.map((l, i) => ({ ...l, size, y: b.h / 2 + (i - (L.length - 1) / 2) * size * 1.25 + size * 0.35 })));
}
function draw(M, tw, rich, opt, from) {
  const by = Object.create(null), note = new Set(M.note), labels = [], lines = [], d0 = [];
  // 글: 자리가 있는 글(texts)은 위에서 아래로 줄이 된다
  for (const b of M.boxes) if (!b.lines) { const t = [...b.texts].sort((p, q) => p.y - q.y || p.x - q.x), R = []; for (const q of t) { const l = R[R.length - 1]; if (l && Math.abs(l.y - q.y) < 2) l.t += " " + q.t; else R.push({ ...q }); } b.lines = R.map(r => r.t); b.pos = R; b.size = t[0] ? t[0].size : 13; }
  for (const b of [...M.zones, ...M.boxes]) by[b.id] = b;
  let guessed = 0, open = 0;
  for (const e of M.edges) {
    if (e.free || e.line) continue;   // 시퀀스의 메시지 · 생명선은 상자에 붙지 않는다
    const B = [...M.boxes, ...M.zones];
    if (e.pts) for (const k of ["a", "b"]) if (!by[e[k]]) { const r = nearest(k === "a" ? e.pts[0] : e.pts[e.pts.length - 1], B); if (r && !skews(e.pts, k === "a" ? 0 : e.pts.length - 1, r)) { e[k] = r.id; guessed++; } }
    const A = by[e.a], Z = by[e.b]; if (!e.pts) { const pin = p => ({ x: p[0], y: p[1], w: 0.1, h: 0.1 }), tb = id => (M.texts.find(t => t.id === id) || {}).box, s = A || (e.p0 && pin(e.p0)) || tb(e.a), t = Z || (e.p1 && pin(e.p1)) || tb(e.b); if (!s || !t || s === t) { open++; e.skip = true; continue; } e.pts = route(s, t, e.via || []); if (e.straight && e.pts.length > 2) { const c = r => [r.x + r.w / 2, r.y + r.h / 2], P = e.p0 || c(s), Q = e.p1 || c(t); e.pts = [e.p0 ? P : cut(s, Q), e.p1 ? Q : cut(t, P)]; } for (const [p, k] of [[e.p0, 0], [e.p1, 1]]) if (p) { if (e.pts.length === 2) e.pts[k] = p; else if (k) { const n = e.pts.length, v = e.pts[n - 2]; if (Math.abs(v[0] - e.pts[n - 1][0]) < 0.5) v[0] = p[0]; else v[1] = p[1]; e.pts[n - 1] = p; } else { const v = e.pts[1]; if (Math.abs(v[0] - e.pts[0][0]) < 0.5) v[0] = p[0]; else v[1] = p[1]; e.pts[0] = p; } } }
    // 큰 상자의 안쪽에 닿는 선은 테두리에 붙일 수 없다 → 붙이지 않고 그 자리에 둔다
    for (const [k, i, r] of [["a", 0, A], ["b", e.pts.length - 1, Z]]) if (r && r.shape !== "diamond" && r.shape !== "oval" && inside(e.pts[i], r) && gap(e.pts[i], r) > 16) { e[k] = undefined; }
    if (!by[e.a] || !by[e.b]) open++; e.pts = snap(e.pts, by[e.a], by[e.b]);
  }
  M.edges = M.edges.flatMap(e => { if (e.skip || (e.labels || []).length || (e.texts || []).length) return [e]; const S = behind(e.pts, M.boxes.filter(b => !b.dot && b.id !== e.a && b.id !== e.b)); return S.length === 1 && S[0] === e.pts ? [e] : S.map((pts, i) => ({ ...e, pts, a: i ? undefined : e.a, b: i === S.length - 1 ? e.b : undefined, tail: i ? null : e.tail, head: i === S.length - 1 ? e.head : null, line: i > 0 || e.line })); });
  if (guessed) note.add(guessed + " line end(s) had no box name in the source and were matched by position");
  if (open) note.add(open + " line(s) are not attached to a box at both ends in the source");
  // 그림 크기: 모든 요소를 감싸고 여백 16
  const E = M.edges.filter(e => !e.skip), T = [...(M.labels || []).map(t => ({ ...t, link: true })), ...M.texts.flatMap(t => t.lines ? t.lines.map((l, i) => ({ t: l, x: t.x, y: t.y + (i - (t.lines.length - 1) / 2) * t.size * 1.25 + t.size * 0.35, size: t.size, anchor: t.anchor })) : [t])];
  for (const e of E) {
    for (const t of e.texts || []) T.push({ ...t, link: true, e });
    for (const l of e.labels || []) { const p = beside(e.pts, l.at, l.n), o = l.off || [0, 0]; T.push({ t: l.t, x: p[0] + o[0], y: p[1] + o[1] + e.size * 0.35, size: e.size, anchor: "middle", link: true }); }
  }
  for (const t of T) { t.w = tw(t.t, t.size); t.x0 = t.anchor === "middle" ? t.x - t.w / 2 : t.anchor === "end" ? t.x - t.w : t.x;
    // Graphviz 는 글을 선 옆에 두는데, 이 글꼴이 더 넓으면 선을 덮는다 → 선에서 먼 쪽으로 민다
    if (t.e && from === "graphviz") { const y = t.y - t.size * 0.35, q = t.e.pts.slice(1).map((p, i) => [t.e.pts[i], p]).filter(([a, b]) => Math.min(a[1], b[1]) <= y && Math.max(a[1], b[1]) >= y && a[1] !== b[1]).map(([a, b]) => a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]))[0]; if (q != null && t.x0 < q + 4 && t.x0 + t.w > q - 4 && Math.abs(t.x - q) > 3) t.x0 = t.x > q ? q + 5 : q - t.w - 5; } }
  const X = [...M.boxes, ...M.zones].flatMap(b => [[b.x, b.y], [b.x + b.w, b.y + b.h]]).concat(E.flatMap(e => e.pts), T.flatMap(t => [[t.x0, t.y - t.size], [t.x0 + t.w, t.y + t.size * 0.3]])), bb = boxOf(X), ox = 16 - bb.x, oy = 16 - bb.y, W = bb.w + 32, H = bb.h + 32;
  const d = new D(W, H, rich); d.routes = 0; d.imported = true; d.from = from;
  for (const b of [...M.boxes, ...M.zones]) { b.x += ox; b.y += oy; }
  // 색: 거의 모든 상자가 같은 색이면 그 도구의 기본색으로 보고 버린다. 나머지는 .puml 에서 준 색과 같은 규칙(fillKind)
  const cnt = {}; for (const b of M.boxes) cnt[b.fill || ""] = (cnt[b.fill || ""] || 0) + 1; const top = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0], common = top && top[1] >= M.boxes.length * 0.6 ? top[0] : null;
  const boxes = {}, kinds = {};
  for (const b of M.boxes) {
    boxes[b.id] = { x: b.x, y: b.y, w: b.w, h: b.h }; if (b.dot) { d.solid(b.id, b.x, b.y, b.w, b.h, b.shape === "oval" ? "oval" : "rect", b.ring); continue; }
    const name = b.lines.join(" "), given = b.fill && b.fill !== common && !/^(#ffffff|white)$/.test(b.fill) ? fillKind(b.fill, rich) : "", kind = given || (rich ? (b.store ? "store" : roleKind({ kind: b.actor ? "actor" : "rectangle", name, sub: "" }, rich)) : ""); kinds[b.id] = kind;
    const sep = (b.seps || []).map(y => y + oy - b.y).filter(y => y > 4 && y < b.h - 4).sort((p, q) => p - q);
    if (sep.length && b.pos && b.pos.length > 1) {
      const P = b.pos.map(p => ({ ...p, y: p.y + oy - b.y })), head = P.filter(p => p.y <= sep[0] + 1), rows = P.filter(p => p.y > sep[0] + 1);
      const title = head.map(p => p.t).join(" "), fit = Math.max(8, Math.min(b.size, b.size * (b.w - 8) / Math.max(1, tw(title, b.size))));
      d.card(b.id, b.x, b.y, b.w, b.h, title, rows.map(p => { const w = tw(p.t, p.size), z = Math.max(7, Math.min(p.size, p.size * (b.w - 12) / Math.max(1, w))), w2 = tw(p.t, z); return { t: p.t, x: Math.max(6, Math.min(b.w - w2 - 4, p.x + ox - b.x - (p.anchor === "middle" ? w2 / 2 : p.anchor === "end" ? w2 : 0))), y: p.y, size: z, w: w2 }; }), sep, kind, fit);
    } else if (b.rows) { const h0 = Math.min(28, b.h / (b.rows.length + 1)), z = Math.max(7, Math.min(12, (b.h - h0) / b.rows.length / 1.3)); d.card(b.id, b.x, b.y, b.w, b.h, name, b.rows.map((t, i) => ({ t, x: 8, y: h0 + (i + 0.5) * (b.h - h0) / b.rows.length + z * 0.35, size: z, w: tw(t, z) })), [h0], kind, 13); }
    else put(d, b, kind, tw);
  }
  for (const e of E) {
    let pts = e.pts.map(p => [p[0] + ox, p[1] + oy]), a = by[e.a] && e.a, b = by[e.b] && e.b, head = e.head || null, tail = e.tail || null, qty = e.qty && (e.qty[0] || e.qty[1]) ? [...e.qty] : [null, null];
    if (!head && tail) { pts = pts.reverse(); [a, b, head, tail] = [b, a, tail, null]; qty.reverse(); }
    for (const t of T) if (t.e === e && QTY.test(t.t)) { const p = [t.x0 + t.w / 2 + ox, t.y - t.size * 0.35 + oy], k = dist(p, pts[0]) <= dist(p, pts[pts.length - 1]) ? 0 : 1; if (!qty[k] && boxes[k ? b : a] && dist(p, k ? pts[pts.length - 1] : pts[0]) < 45) { qty[k] = t.t; t.skip = true; } }
    if (/^o/.test(head || "")) note.add("hollow arrowheads (inheritance · aggregation) are drawn filled in PowerPoint");
    lines.push({ a, b, pts, head, dash: !!e.dash, col: /^#[0-9a-f]{6}/.test(e.col || "") ? e.col : null, qty, known: !e.line, both: !!tail });
  }
  // 거의 모든 선이 같은 색이면 그 도구의 기본색이다
  const lc = {}; for (const l of lines) lc[l.col] = (lc[l.col] || 0) + 1; for (const l of lines) if (l.col && lc[l.col] >= lines.length * 0.6) l.col = null;
  if (lines.some(l => l.both)) note.add("lines with arrowheads at both ends keep only the one at the end");
  for (const t of T) if (!t.skip) labels.push({ t: t.t, x: t.x0 + ox, y: t.y + oy, size: Math.max(8, t.size), w: t.w, cx: t.x0 + ox + t.w / 2, link: !!t.link });
  const zones = M.zones.map(z => ({ x: z.x, y: z.y, w: z.w, h: z.h, label: z.label }));
  return finish({ d, boxes, kinds, zones, lines, labels, note, tw, rich, opt: { ...opt, ports: true }, W, H, type: from });
}

// ── 모르는 SVG: 절대 좌표로 푼 도형을 PlantUML 활동 그림처럼 모양으로 읽는다 ──
function guess(svg, F, tw, rich, opt) {
  const vb = nums(svg.a.viewBox || ""), P = F.items.filter(i => i.pts).flatMap(i => i.pts), b0 = P.length ? boxOf(P) : { x: 0, y: 0, w: 1, h: 1 }, V = vb.length === 4 && vb.every(sane) && vb[2] > 0 && vb[3] > 0 ? { x: vb[0], y: vb[1], w: vb[2], h: vb[3] } : { x: Math.min(0, b0.x), y: Math.min(0, b0.y), w: num(svg.a.width) || b0.x + b0.w, h: num(svg.a.height) || b0.y + b0.h };
  const kids = [], seen = new Set(), el = (tag, a, text = "") => kids.push({ tag, a, kids: [], text }), S = q => q.map(p => (p[0] - V.x).toFixed(2) + "," + (p[1] - V.y).toFixed(2)).join(" ");
  const arrow = (p, q) => { const L = dist(p, q) || 1, u = [(q[0] - p[0]) / L, (q[1] - p[1]) / L]; el("polygon", { points: S([q, [q[0] - u[0] * 8 - u[1] * 4, q[1] - u[1] * 8 + u[0] * 4], [q[0] - u[0] * 8 + u[1] * 4, q[1] - u[1] * 8 - u[0] * 4]]), fill: "#555555" }); };
  const boxed = F.items.filter(i => i.closed && i.w > 14 && i.h > 14 && i.w < V.w - 2);
  for (const i of F.items) {
    if (i.tag === "text") { el("text", { x: String(i.x - V.x), y: String(i.y - V.y), "font-size": String(i.size), "text-anchor": i.anchor }, i.t); continue; }
    if (i.closed) {
      if (i.stroke === "none" && /^(none|white|#ffffff)$/.test(i.fill)) continue;   // 안 보이는 도형 · 글 뒤의 흰 바탕
      const k = [i.x, i.y, i.w, i.h].map(Math.round).join(); if (seen.has(k)) continue; seen.add(k);
      const a = { fill: i.fill === "none" || !i.fill ? "#ffffff" : /^#[0-9a-f]{6}/.test(i.fill) ? i.fill.slice(0, 7) : i.fill === "black" ? "#000000" : "#f1f1f1" };
      if (i.tag === "ellipse" || i.tag === "circle") el("ellipse", { ...a, cx: String(i.x + i.w / 2 - V.x), cy: String(i.y + i.h / 2 - V.y), rx: String(i.w / 2), ry: String(i.h / 2) });
      else if (Math.max(i.w, i.h) <= 14 || isDiamond(i)) el("polygon", { ...a, points: S(isDiamond(i) && Math.max(i.w, i.h) > 14 ? [[i.x + i.w / 2, i.y], [i.x + i.w, i.y + i.h / 2], [i.x + i.w / 2, i.y + i.h], [i.x, i.y + i.h / 2]] : i.pts) });
      else el("rect", { ...a, x: String(i.x - V.x), y: String(i.y - V.y), width: String(i.w), height: String(i.h) });
    } else if (i.stroke !== "none" && i.pts.length > 1) {
      // 상자 안의 짧은 장식 선은 관계가 아니다
      if (boxed.some(b => i.pts.every(p => inside(p, b, 1)) && !boxed.some(c => c !== b && inside([c.x + c.w / 2, c.y + c.h / 2], b)))) continue;
      const A = nearest(i.pts[0], boxed, 8), B = nearest(i.pts[i.pts.length - 1], boxed, 8), p = snap(i.pts, A, B, 9); for (const q of behind(p, boxed.filter(b => F.items.indexOf(b) > F.items.indexOf(i) && !boxed.some(c => c !== b && inside([c.x + c.w / 2, c.y + c.h / 2], b))))) el("polyline", { points: S(q) });
      if (i.me) arrow(p[p.length - 2], p[p.length - 1]); if (i.ms) arrow(p[1], p[0]);
    }
  }
  const g = fromPlantumlSvg({ tag: "#root", a: {}, text: "", kids: [{ tag: "svg", a: { viewBox: "0 0 " + V.w + " " + V.h }, kids, text: "" }] }, tw, rich, { ...opt, generic: true });
  g.d.from = "unknown"; return g;
}

// ── 원 그래프: 상자 · 선이 아니라 조각 · 범례 · 글이다 → 따로 고칠 수 있는 도형으로. 읽지 못하는 꼴이면 null(짐작 · 그림으로 넘어간다) ──
// 조각의 정보(중심 · 반지름 · 각도)는 호(A)로 그린 부채꼴에 그대로 있다. 곡선(C)으로 그린 원 그래프와 도넛은 읽지 못한다
const solid = c => c === "black" ? "#000000" : c === "white" ? "#ffffff" : /^#[0-9a-f]{6}$/.test(c) ? c : "";
const degrees = (c, p) => (Math.atan2(p[1] - c[1], p[0] - c[0]) * 180 / Math.PI + 360) % 360;
function sector(i) {
  const d = i.e.a.d || "", A = [...d.matchAll(/[Aa]([^A-Za-z]*)/g)];
  if (i.e.tag !== "path" || !A.length || /[CcSsQqTt]/.test(d)) return null;
  const v = nums(A[0][1]); if (v.length !== 7 || Math.abs(v[0] - v[1]) > 0.5) return null;
  const k = pathPts(d.slice(0, A[0].index)).pts.length, p = i.pts[k - 1], q = i.pts[k]; if (!p || !q) return null;
  if (A.length === 2 && !/[LlHhVv]/.test(d) && dist(p, i.pts[k + 1] || q) < 0.5) return { c: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], r: dist(p, q) / 2, st: 0, en: 360, full: true };
  if (A.length !== 1) return null;
  const c = i.pts.find(c => dist(c, p) > 1 && dist(c, q) > 1 && Math.abs(dist(c, p) - dist(c, q)) < dist(c, p) * 0.02) || (dist(p, q) > 1 ? i.pts.find(c => dist(c, p) > 1 && Math.abs(dist(c, p) * 2 - dist(p, q)) < 0.5 && dist(c, q) > 1) : null);
  if (!c) return null;
  let st = degrees(c, v[4] ? p : q), en = degrees(c, v[4] ? q : p); const span = (en - st + 360) % 360;
  if (Math.abs(span - 180) > 0.5 && (span > 180) !== !!v[3]) [st, en] = [en, st];
  return { c, r: dist(c, p), st, en };
}
function pie(src, vars, tw, rich, from) {
  const svg = find(tree(plain(src, vars)), "svg"), F = flat(svg), mm = from === "mermaid", slices = [], keys = [], used = new Set();
  for (const i of F.items.filter(i => i.pts)) {
    if (mm && !has(i.e, "pieCircle")) continue;
    const s = sector(i); if (!s || !i.fill || i.fill === "none") { if (mm) return null; continue; }
    used.add(i); slices.push({ x: s.c[0] - s.r, y: s.c[1] - s.r, w: 2 * s.r, h: 2 * s.r, st: s.st, en: s.en, full: s.full, fill: solid(i.fill), line: i.stroke === "none" ? "" : solid(i.stroke) });
  }
  if (!slices.length) return null;
  const T = txt(F.items), key = (s, t) => { used.add(s).add(t); keys.push({ x: s.x, y: s.y, w: s.w, h: s.h, fill: solid(s.fill), t: t.t, size: t.size, tx: t.x, ty: t.y, tw: tw(t.t, t.size) }); };
  if (mm) for (const g of all(svg, g => g.tag === "g" && has(g, "legend"))) { const L = of(F, g), s = L.find(i => i.closed), t = txt(L)[0]; if (s && t) key(s, t); }
  else {
    // 다른 도구: 같은 중심의 조각이 둘 이상이고, 그 밖에는 범례 칸 · 글 · 바탕 · 테두리 원만 있을 때만 원 그래프로 본다(다른 내용을 잃지 않게)
    const [s0] = slices, c = [s0.x + s0.w / 2, s0.y + s0.h / 2];
    if (slices.length < 2 || slices.some(s => dist([s.x + s.w / 2, s.y + s.h / 2], c) > 1 || Math.abs(s.w - s0.w) > 1)) return null;
    for (const s of F.items.filter(i => i.closed && !used.has(i) && i.w <= 30 && i.h <= 30 && i.fill !== "none")) { const t = T.find(t => !used.has(t) && t.x >= s.x + s.w - 1 && t.x < s.x + s.w + 24 && Math.abs(t.y - t.size * 0.35 - (s.y + s.h / 2)) < Math.max(s.h, t.size)); if (t) key(s, t); }
    const plainShape = i => i.tag === "text" || used.has(i) || (i.stroke === "none" && /^(none|white|#ffffff)$/.test(i.fill)) || ((i.tag === "circle" || i.tag === "ellipse") && i.fill === "none" && dist([i.x + i.w / 2, i.y + i.h / 2], c) < 1);
    if (!F.items.every(plainShape)) return null;
  }
  const vb = nums(svg.a.viewBox || "");
  // 이 글꼴이 원본보다 넓을 수 있어 오른쪽 끝은 범례 글에 맞춰 늘린다
  const W = Math.max(sane(vb[2]) && vb[2] > 0 ? vb[2] : 800, ...keys.map(k => k.tx + k.tw + 8)), H = sane(vb[3]) && vb[3] > 0 ? vb[3] : 600, d = new D(W, H, rich); d.imported = true; d.routes = 0; d.from = from;
  for (const s of slices) d.ops.push({ k: "slice", ...s });
  for (const k of keys) d.ops.push({ k: "key", ...k });
  for (const t of T) if (!used.has(t)) d.label(t.x, t.y, t.t, C.INK, t.size, t.anchor, false, has(t.e, "pieTitleText"));
  return { d, type: "PIE", warn: [], glued: 0, boxes: slices.length };
}

// ── 원본 자료 없이 내보낸 파일: 흔적으로 알아보고 다시 내보내는 방법을 알린다 ──
function missingSource(src) {
  if (/Do not edit this file with editors other than draw\.io|Text is not SVG|data-cell-id=|SVG11\/feature#Extensibility|diagrams\.net/.test(src)) return "this looks like a draw.io SVG without the diagram source. Export it again with File > Export as > SVG and check 'Include a copy of my diagram'; boxes and lines are then read exactly.";
  if (/id="abcShadow"|abc\.sumzip\.com/.test(src) && !/<abc:diagram/.test(src)) return "this looks like an abc:diagram SVG without its diagram data. Export it again with the diagram data (abc:diagram) included; boxes and lines are then read exactly.";
  return "";
}

export function detect(src, svg) {
  if (/mxfile|mxGraphModel/.test((svg.a.content || "").slice(0, 400))) return "drawio";
  if (find(svg, "abc:diagram")) return "ddbm";
  if (/data-diagram-type=|<\?plantuml|<!--\s*SRC=\[|class="(?:entity|link|cluster|participant)[ "][^>]*data-(?:entity|qualified|source-line)|contentStyleType=/.test(src)) return "plantuml";
  const G = all(svg, e => e.tag === "g");
  if (svg.a["data-mermaid-version"] || /^(flowchart|class|state|er$|sequence|pie|gantt|journey|gitGraph|mindmap|timeline|c4|quadrant|requirement|sankey|block|xychart|kanban|architecture|packet|radar)/i.test(svg.a["aria-roledescription"] || "") || (svg.a["aria-roledescription"] && G.some(g => has(g, "nodes") || has(g, "root") || has(g, "edgePaths")))) return "mermaid";
  if (G.some(g => has(g, "graph")) && G.some(g => has(g, "node") && kid(g, "title"))) return "graphviz";
  return G.some(g => /^(elem|link)_/.test(g.a.id || "") || has(g, "entity") || has(g, "link")) ? "plantuml" : "unknown";
}

export const NAMES = { graphviz: "Graphviz", mermaid: "Mermaid", drawio: "draw.io", ddbm: "abc:diagram", unknown: "unknown tool" };
const READ = { graphviz, mermaid, drawio, ddbm };
// → fromPlantumlSvg 와 같은 꼴 + { from, guess, picture }
export function fromSvg(src, tw, rich, opt = {}) {
  src = src.replace(/^\u{feff}/u, ""); const svg = find(tree(src), "svg"); if (!svg) throw new Error("not an SVG file");
  const from = detect(src, svg); if (from === "plantuml") return { ...fromPlantumlSvg(src, tw, rich, opt), from };
  const F = flat(svg), warn = []; let r = null;
  if (from === "unknown" || (from === "mermaid" && svg.a["aria-roledescription"] === "pie")) { const p = pie(src, F.vars, tw, rich, from); if (p) return { ...p, from }; }
  const hint = from === "unknown" ? missingSource(src) : "";
  if (READ[from]) {
    try { const M = READ[from](svg, F); if (M.boxes.length && (M.edges.length || M.boxes.length > 1)) r = draw(M, tw, rich, opt, from); else warn.push(NAMES[from] + " diagram without readable boxes" + (svg.a["aria-roledescription"] ? " (" + svg.a["aria-roledescription"] + ")" : "")); }
    catch (e) { warn.push(NAMES[from] + " data could not be read (" + e.message + ")"); }
  }
  const dropped = [F.lost.has("far") && "approximation: shapes or text with out-of-range coordinates or sizes were left out", F.lost.has("use") && "approximation: some repeated <use> shapes were left out (cycle or too many)"].filter(Boolean);
  if (r) { if (F.lost.has("image")) r.warn.push("pictures inside the SVG (icons) are not kept"); r.warn.push(...dropped.map(t => t.slice(15))); return { ...r, from }; }
  try { const g = guess(svg, F, tw, rich, opt), named = g.d.ops.filter(o => o.title || (o.lines || []).some(Boolean)).length; if (named >= 2 && g.glued + g.d.routes >= 1) return { ...g, from, hint, guess: true, warn: [...warn, ...g.warn, ...dropped.map(t => t.slice(15))] }; } catch (e) { warn.push("shapes could not be read (" + e.message + ")"); }
  const vb = nums(svg.a.viewBox || ""), side = (...v) => v.find(n => sane(n) && n > 0), W = side(vb[2], num(svg.a.width), 800), H = side(vb[3], num(svg.a.height), 600), d = new D(W, H, rich); d.imported = true; d.routes = 0; d.from = from;
  d.ops.push({ k: "image", x: 0, y: 0, w: W, h: H, src: standalone(plain(src, F.vars)) }); return { d, type: "PICTURE", warn, glued: 0, boxes: 0, from, hint, picture: true, html: /<foreignObject/.test(src) };
}
