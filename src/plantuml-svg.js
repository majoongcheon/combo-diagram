// 구조에서의 위치: index.js 가 부른다. PlantUML 이 그린 SVG(-tsvg)를 읽어 D(그림 요소 목록)로 바꾼다. 배치는 PlantUML 것을 그대로 쓰고 색 · 상자는 combo 스타일로 다시 그린다.
// 상자(entity) · 화살표(link) 묶음이 있는 그림(class · 상태 · ERD · 유스케이스 · 구성)은 묶음으로, 묶음이 없는 그림(활동 · 마인드맵 등)은 도형 모양으로 읽는다.
import { D } from "./draw.js";
import { connector, clip } from "./layout.js";
import { C, roleKind, fillKind, colorOf } from "./style.js";

const ENT = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&apos;": "'" };
const unesc = s => s.replace(/&(amp|lt|gt|quot|apos);|&#(\d+);|&#x([0-9a-f]+);/gi, (m, n, d, h) => n ? ENT[m] : String.fromCodePoint(d ? +d : parseInt(h, 16)));
export function tree(src) {
  // 아주 작은 XML 읽기: PlantUML SVG 는 변환(transform) 없이 절대 좌표만 쓴다
  const root = { tag: "#root", a: {}, kids: [], text: "", parts: [] }, st = [root];   // parts: 글과 자식을 적힌 차례대로(svg-import.js 가 <br> · <tspan> 차례를 볼 때 쓴다)
  const re = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  let m;
  while ((m = re.exec(src))) {
    if (m[3]) {
      if (m[2]) { while (st.length > 1 && st.pop().tag !== m[3]); continue; }
      const a = {}; for (const [, k, v1, v2] of m[4].matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) a[k] = unesc(v1 ?? v2);
      const el = { tag: m[3], a, kids: [], text: "", parts: [] }; st[st.length - 1].kids.push(el); st[st.length - 1].parts.push(el); if (!m[5]) st.push(el);
    } else if (m[6] != null || m[1] != null) { const t = m[1] ?? unesc(m[6]); if (st.length > 1) { st[st.length - 1].text += t; st[st.length - 1].parts.push(t); } }
  }
  return root;
}
const num = v => parseFloat(v) || 0;
export const nums = s => (s.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi) || []).map(Number);
export function pathPts(d) {
  // M · L · H · V · C · Q · Z (절대 · 상대) → 점 목록(곡선은 잘게 나눔)
  const out = []; let cur = [0, 0], start = [0, 0], closed = false;
  const cub = (p0, p1, p2, p3, n = 8) => { for (let k = 1; k <= n; k++) { const t = k / n, a = (1 - t) ** 3, b = 3 * (1 - t) ** 2 * t, c = 3 * (1 - t) * t * t, e = t ** 3; out.push([a * p0[0] + b * p1[0] + c * p2[0] + e * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + e * p3[1]]); } };
  for (const [, cmd, args] of d.matchAll(/([MLHVCSQTAZmlhvcsqtaz])([^MLHVCSQTAZmlhvcsqtaz]*)/g)) {
    const v = nums(args), rel = cmd === cmd.toLowerCase(), C0 = cmd.toUpperCase(), P = (x, y) => rel ? [cur[0] + x, cur[1] + y] : [x, y];
    if (C0 === "Z") { closed = true; out.push(start); cur = start; continue; }
    if (C0 === "M") for (let i = 0; i + 1 < v.length; i += 2) { cur = P(v[i], v[i + 1]); if (i === 0) start = cur; out.push(cur); }
    else if (C0 === "L" || C0 === "T") for (let i = 0; i + 1 < v.length; i += 2) { cur = P(v[i], v[i + 1]); out.push(cur); }
    else if (C0 === "H") for (const x of v) { cur = [rel ? cur[0] + x : x, cur[1]]; out.push(cur); }
    else if (C0 === "V") for (const y of v) { cur = [cur[0], rel ? cur[1] + y : y]; out.push(cur); }
    else if (C0 === "C") for (let i = 0; i + 5 < v.length; i += 6) { const p1 = P(v[i], v[i + 1]), p2 = P(v[i + 2], v[i + 3]), p3 = P(v[i + 4], v[i + 5]); cub(cur, p1, p2, p3); cur = p3; }
    else if (C0 === "S") for (let i = 0; i + 3 < v.length; i += 4) { const p2 = P(v[i], v[i + 1]), p3 = P(v[i + 2], v[i + 3]); cub(cur, cur, p2, p3); cur = p3; }
    else if (C0 === "Q") for (let i = 0; i + 3 < v.length; i += 4) { const p1 = P(v[i], v[i + 1]), p2 = P(v[i + 2], v[i + 3]); cub(cur, [cur[0] + 2 / 3 * (p1[0] - cur[0]), cur[1] + 2 / 3 * (p1[1] - cur[1])], [p2[0] + 2 / 3 * (p1[0] - p2[0]), p2[1] + 2 / 3 * (p1[1] - p2[1])], p2); cur = p2; }
    else if (C0 === "A") for (let i = 0; i + 6 < v.length; i += 7) { cur = P(v[i + 5], v[i + 6]); out.push(cur); }
  }
  return { pts: out, closed };
}
const fillOf = e => (e.a.fill || (/fill:\s*([^;]+)/.exec(e.a.style || "") || [])[1] || "").trim().toLowerCase();
const noFill = e => ["", "none", "transparent", "#ffffff00", "#00000000"].includes(fillOf(e));
const dark = e => { const f = fillOf(e).replace("#", ""); if (!/^[0-9a-f]{3,8}$/.test(f)) return false; const h = f.length === 3 ? f.split("").map(c => c + c).join("") : f; return (parseInt(h.slice(0, 2), 16) + parseInt(h.slice(2, 4), 16) + parseInt(h.slice(4, 6), 16)) / 3 < 110; };
function geo(e) {
  const a = e.a;
  if (e.tag === "rect") return { x: num(a.x), y: num(a.y), w: num(a.width), h: num(a.height) };
  if (e.tag === "ellipse" || e.tag === "circle") { const rx = num(a.rx || a.r), ry = num(a.ry || a.r); return { x: num(a.cx) - rx, y: num(a.cy) - ry, w: 2 * rx, h: 2 * ry }; }
  const pts = ptsOf(e); if (!pts.length) return null;
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}
function ptsOf(e) {
  if (e.tag === "polygon" || e.tag === "polyline") { const v = nums(e.a.points || ""), o = []; for (let i = 0; i + 1 < v.length; i += 2) o.push([v[i], v[i + 1]]); return o; }
  if (e.tag === "line") return [[num(e.a.x1), num(e.a.y1)], [num(e.a.x2), num(e.a.y2)]];
  if (e.tag === "path") return pathPts(e.a.d || "").pts;
  return [];
}
export const area = g => g ? g.w * g.h : 0;
export const inside = (p, r, m = 0) => p[0] >= r.x - m && p[0] <= r.x + r.w + m && p[1] >= r.y - m && p[1] <= r.y + r.h + m;
export const onEdge = (p, r, m = 2.5) => inside(p, r, m) && !inside(p, { x: r.x + m, y: r.y + m, w: r.w - 2 * m, h: r.h - 2 * m });
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function segDist(p, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy; const t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0; return dist(p, [a[0] + t * dx, a[1] + t * dy]); }
export const polyDist = (p, pts) => { let m = Infinity; for (let i = 0; i + 1 < pts.length; i++) m = Math.min(m, segDist(p, pts[i], pts[i + 1])); return pts.length === 1 ? dist(p, pts[0]) : m; };
function textOf(e, tw) {
  const size = num(e.a["font-size"]) || 13, t = e.text.replace(/\s+/g, " ").trim(), x = num(e.a.x), y = num(e.a.y), w = num(e.a.textLength) || tw(t, size);
  const anc = e.a["text-anchor"] || "start", x0 = anc === "middle" ? x - w / 2 : anc === "end" ? x - w : x;
  return { t, size, x: x0, y, w, cx: x0 + w / 2, cy: y - size * 0.35, bold: /bold|[6-9]00/.test(e.a["font-weight"] || "") };
}
function flatten(el, out = []) { for (const k of el.kids) { if (k.tag === "g" || k.tag === "a") flatten(k, out); else out.push(k); } return out; }
// 선 끝 도형의 모양: 점 셋 = 세모, 넷 = 오목하면 화살촉 · 볼록하면 마름모. 양쪽 화살표는 두 끝이 다를 수 있어(B *--> D) 선의 종류가 아니라 도형을 본다
const headKind = p => { const u = p.filter((q, i) => !p.slice(0, i).some(r => dist(q, r) < 0.05)), n = u.length, s = u.map((q, i) => { const a = u[(i + 1) % n], b = u[(i + 2) % n]; return (a[0] - q[0]) * (b[1] - a[1]) - (a[1] - q[1]) * (b[0] - a[0]) > 0; });
  return n === 3 ? (p.hollow ? "otri" : "tri") : n === 4 && s.every(v => v === s[0]) ? (p.hollow ? "odiamond" : "diamond") : "tri"; };
const tip = pts => { const c = [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length]; let best = pts[0]; for (const p of pts) if (dist(p, c) > dist(best, c)) best = p; return { tip: best, base: c }; };
const axis = pts => pts.every((p, i) => !i || Math.abs(p[0] - pts[i - 1][0]) < 0.6 || Math.abs(p[1] - pts[i - 1][1]) < 0.6);

// 상자 칸 앞의 표시(#PK · *필수 · + - ~): PlantUML 은 작은 도형으로 바꾸고 원래 글자를 data-visibility-modifier 로 남긴다
const MARK = { PROTECTED: "#", IE: "*", PUBLIC: "+", PRIVATE: "-", PACKAGE: "~" };
function marksOf(el, out = []) { for (const k of el.kids) { const v = k.a["data-visibility-modifier"]; if (v) { const g = k.kids.map(geo).filter(Boolean)[0], m = MARK[v.split("_")[0]]; if (g && m) out.push({ m, x: g.x, cy: g.y + g.h / 2 }); } else if (k.kids?.length) marksOf(k, out); } return out; }
// 까마귀발 문법(||--o{)의 끝 모양 → 관계 수. 한 끝에 모인 짧은 선 · 동그라미로 읽는다: 한 점에서 갈라진 선 셋 = 여럿, 동그라미 = 없을 수 있음
function cardinality(lines, circles) {
  const same = (p, q) => dist(p, q) < 0.6, ends = lines.flat(), apex = ends.find(p => lines.filter(l => l.some(q => same(p, q))).length >= 3);
  if (apex) return circles ? "N" : lines.length > 3 ? "1..N" : "N";
  return circles && lines.length >= 2 ? "0..1" : !circles && lines.length === 3 ? "1" : null;
}
export const QTY = /^(?:\d+|[*nNmM])(?:\s*\.\.\s*(?:\d+|[*nNmM]))?$/;   // "1" -- "0..*" 로 직접 적은 관계 수
const rectHit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const rim = r => [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h], [r.x, r.y]];   // 테두리를 한 바퀴 도는 점
// 구역에 닿는 선(v0.9.2): PlantUML 은 구역 쪽 끝을 화살촉 길이만큼 되돌려 끝내거나(선이 거꾸로 꺾인다), 구역 안의 상자와 잇는 선은 이름 아래의 점에서 끝낸다.
//  끝의 되돌아간 점을 빼고 화살촉 끝까지 잇는다. 밖에서 구역 안까지 들어온 선(package 는 이름표 아래의 몸통에서 끝난다)은 처음 만나는 테두리에서 자르고,
//  나머지는 가장 가까운 변까지 잇는다. 그 사이에 상자 · 구역 이름(block)이 있으면 다른 변을 고른다
function zoneEnds(pts, ends, heads, block) {
  for (const k of [0, 1]) {
    let p = k ? [...pts] : [...pts].reverse(), last = p[p.length - 1]; const h = heads.find(q => { const c = tip(q).base; return dist(c, last) < dist(c, p[0]); });
    let to = h ? h[0] : last;   // PlantUML 화살촉 다각형의 첫 점이 뾰족한 끝이다
    const { r, zone } = ends[k];
    const cp = zone ? clip(p, r, true) : p;
    if (cp !== p) { p = cp; last = to = p[p.length - 1]; }
    else if (zone) {
      const [x, y] = [Math.max(r.x, Math.min(r.x + r.w, to[0])), Math.max(r.y, Math.min(r.y + r.h, to[1]))], c = [[x, r.y], [r.x, y], [x, r.y + r.h], [r.x + r.w, y]].sort((a, b) => dist(a, to) - dist(b, to));
      to = c.find(q => dist(q, to) <= 6 || !block.some(b => pathHit([to, q], b))) || c[0];
    }
    const cut = Math.max(dist(last, to), ...(h || []).map(q => dist(q, h[0]))) + 0.5; while (p.length > 1 && dist(p[p.length - 1], to) < cut) p.pop();
    p.push(to); pts = k ? p : p.reverse();
  }
  return pts;
}
const pathHit = (pts, r) => pts.slice(1).some((q, i) => { const p = pts[i], k = Math.max(1, Math.ceil(dist(p, q) / 2)); for (let j = 0; j <= k; j++) if (inside([p[0] + (q[0] - p[0]) * j / k, p[1] + (q[1] - p[1]) * j / k], r)) return true; return false; });

const DEF = ["#f1f1f1", "#fefece", "#ffffff", "#fff", "#e2e2f0", "#181818", "#222222", "#222", "#555555", "#555"];   // PlantUML 기본색
export function fromPlantumlSvg(src, tw, rich, opt = {}) {
  const root = typeof src === "string" ? tree(src) : src, svg = (function find(e) { if (e.tag === "svg") return e; for (const k of e.kids) { const r = find(k); if (r) return r; } return null; })(root);
  if (!svg) throw new Error("not an SVG file");
  const vb = nums(svg.a.viewBox || ""), W = vb.length === 4 ? vb[2] : num(svg.a.width), H = vb.length === 4 ? vb[3] : num(svg.a.height);
  const type = (svg.a["data-diagram-type"] || "").toUpperCase(), d = new D(W, H, rich); d.routes = 0; d.imported = true;
  const note = new Set(), boxes = {}, used = new Set(), zones = [], labels = [], lines = [], heads = [];
  let n = 0; const nid = () => "s" + (++n);
  const groups = []; (function walk(e) { for (const k of e.kids) if (k.tag === "g" && /\b(entity|start_entity|end_entity|cluster|link)\b/.test(k.a.class || "")) groups.push(k); else if (k.kids?.length) walk(k); })(svg);
  const kindOf = name => rich ? roleKind({ kind: "rectangle", name, sub: "" }, rich) : "";
  // .puml 에서 준 색: PlantUML 기본 채움(#F1F1F1 · #FEFECE 등)이 아니면 내장 배치와 같은 규칙(fillKind)으로. 흰색도 준 색으로 본다(2026-12-23)
  const given = (e, k) => { let f = fillOf(e); if (f && /^#[0-9a-f]{3}$/.test(f)) f = "#" + [...f.slice(1)].map(c => c + c).join(""); if (!f || (f !== "#ffffff" && DEF.includes(f)) || !/^#[0-9a-f]{6}$/.test(f)) return k; return f === "#feffdd" ? "ext" : fillKind(f, rich) || k; };  // #FEFFDD = PlantUML 메모 기본색(준 색이 아님) → 회색
  const strokeOf = e => (/stroke:s*(#[0-9A-Fa-f]{6})/.exec(e.a.style || "") || [, e.a.stroke])[1];
  const kinds = {};
  const texts = els => els.filter(e => e.tag === "text" && e.text.trim()).map(e => textOf(e, tw));

  // 1) 구역(package · 칸) 2) 상자(entity) 3) 화살표(link)
  for (const g of groups.filter(g => /\bcluster\b/.test(g.a.class))) {
    const els = flatten(g); els.forEach(e => used.add(e));
    const shape = els.filter(e => ["rect", "polygon", "path"].includes(e.tag)).map(e => [e, geo(e)]).sort((a, b) => area(b[1]) - area(a[1]))[0];
    if (!shape) continue; const r = shape[1], ts = texts(els), st = ts.filter(t => /^«.*»$/.test(t.t)), nm = ts.filter(t => !st.includes(t));
    zones.push({ ...r, id: g.a.id, label: [...nm, ...st].map(t => t.t).join(" ") });
  }
  for (const g of groups.filter(g => /\b(entity|start_entity|end_entity)\b/.test(g.a.class))) {
    const els = flatten(g); els.forEach(e => used.add(e));
    const id = g.a.id || nid(), tx = texts(els);
    const shapes = els.filter(e => ["rect", "ellipse", "circle", "polygon", "path"].includes(e.tag)).map(e => [e, geo(e)]).filter(([, r]) => r && r.w > 1 && r.h > 1).sort((a, b) => area(b[1]) - area(a[1]));
    if (!shapes.length) continue;
    const [main, r] = shapes[0], cls = g.a.class;
    if (/start_entity|end_entity/.test(cls) || (!tx.length && r.w <= 30 && r.h <= 30)) { boxes[id] = r; d.solid(id, r.x, r.y, r.w, r.h, main.tag === "rect" ? "rect" : "oval", /end_entity/.test(cls) || shapes.filter(([e]) => e.tag === "ellipse").length > 1); continue; }
    if (main.tag !== "rect" && main.tag !== "polygon" && !(main.tag === "ellipse" && tx.length) && shapes.some(([e]) => e.tag === "ellipse") && tx.length && tx[0].y > r.y + r.h - 2) {
      // 막대 사람(actor): 모양 + 아래 이름 → 사람 상자
      const all = shapes.map(([, q]) => q).concat(tx.map(t => ({ x: t.x, y: t.y - t.size, w: t.w, h: t.size * 1.2 }))), x0 = Math.min(...all.map(q => q.x)), y0 = Math.min(...all.map(q => q.y)), x1 = Math.max(...all.map(q => q.x + q.w)), y1 = Math.max(...all.map(q => q.y + q.h));
      boxes[id] = { x: x0 - 6, y: y0, w: x1 - x0 + 12, h: y1 - y0 }; const human = !/api|서버|시스템|서비스|타이머|외부|server|service|system|timer|external|cron|bot/i.test(tx.map(t => t.t).join(" ")); kinds[id] = rich && human ? "user" : "ext";
      d.node(id, x0 - 6, y0, x1 - x0 + 12, y1 - y0, tx.map(t => t.t).join(" "), "", "", kinds[id], tx[0].size, false); note.add("actor figures drawn as person boxes"); continue;
    }
    boxes[id] = r; const inner = tx.filter(t => inside([t.cx, t.cy], r, 2));
    const seps = els.filter(e => e.tag === "line").map(e => ptsOf(e)).filter(([a, b]) => Math.abs(a[1] - b[1]) < 0.6 && Math.abs(b[0] - a[0]) > r.w * 0.6).map(([a]) => a[1]).sort((a, b) => a - b);
    if (main.tag === "ellipse") { d.oval(id, r.x, r.y, r.w, r.h, inner.map(t => t.t), inner[0]?.size || 12, given(main, ""), false); continue; }
    if (main.tag === "polygon" && ptsOf(main).length <= 5 && Math.abs((r.x + r.w / 2) - ptsOf(main)[0][0]) < 1) { d.diamond(id, r.x + r.w / 2, r.y + r.h / 2, r.w, r.h, inner.map(t => t.t), inner[0]?.size || 12, false); continue; }
    if (seps.length) {
      const head = inner.filter(t => t.y <= seps[0] + 1), rows = inner.filter(t => t.y > seps[0] + 1).sort((a, b) => a.y - b.y);
      const title = head.map(t => t.t).join(" "), marks = marksOf(g);
      for (const t of rows) { const k = marks.find(k => Math.abs(k.cy - t.cy) < t.size * 0.6); if (k) { t.t = k.m + " " + t.t; t.w += t.x - k.x; t.x = k.x; } }
      // 이름 칸: 굵은 글씨가 상자보다 넓으면 조금 줄인다(PlantUML 은 보통 굵기로 상자를 잡는다). 두 줄 이상이면 첫 줄(«…» 제외)만 굵게, 나머지는 작게
      const fitTo = (t, size) => tw(t, size) <= r.w - 8 ? Math.round(size * 10) / 10 : Math.floor(Math.max(size * 0.8, size * (r.w - 8) / tw(t, size)) * 10) / 10, hs = head[0]?.size || 13, rowsOf = [];
      for (const t of [...head].sort((a, b) => a.y - b.y || a.x - b.x)) { const l = rowsOf[rowsOf.length - 1]; if (l && Math.abs(l.y - t.y) < 2) l.t += " " + t.t; else rowsOf.push({ t: t.t, y: t.y }); }
      const mi = Math.max(0, rowsOf.findIndex(l => !l.t.startsWith("«"))), hl = rowsOf.length > 1 ? rowsOf.map((l, i) => ({ t: l.t, y: l.y - r.y, main: i === mi, size: fitTo(l.t, i === mi ? hs : hs * 0.8) })) : null;
      d.card(id, r.x, r.y, r.w, r.h, title, rows.map(t => ({ t: t.t, x: t.x - r.x, y: t.y - r.y, size: t.size, w: t.w })), seps.map(y => y - r.y), given(main, kindOf(title)), title ? fitTo(title, hs) : hs, hl);
      continue;
    }
    const [t0, ...rest] = inner.sort((a, b) => a.y - b.y || a.x - b.x);
    const kd = given(main, /database/i.test(g.a["data-qualified-name"] || "") ? "store" : kindOf(t0 ? t0.t : "")); kinds[id] = kd;
    d.node(id, r.x, r.y, r.w, r.h, t0 ? t0.t : "", rest.map(t => t.t).join(" "), "", kd, t0?.size || 13, false);
  }
  for (const g of groups.filter(g => /\blink\b/.test(g.a.class))) {
    const els = flatten(g); els.forEach(e => used.add(e));
    const paths = els.filter(e => e.tag === "path" || e.tag === "line" || e.tag === "polyline").map(e => ({ e, pts: ptsOf(e), closed: e.tag === "path" && pathPts(e.a.d || "").closed }));
    const route = paths.filter(p => !p.closed).sort((a, b) => b.pts.length - a.pts.length)[0];
    const polys = els.filter(e => e.tag === "polygon").map(e => Object.assign(ptsOf(e), { hollow: noFill(e) })).concat(paths.filter(p => p.closed).map(p => Object.assign(p.pts, { hollow: noFill(p.e) })));
    const A = g.a["data-entity-1"], B = g.a["data-entity-2"], lt = (g.a["data-link-type"] || "").toLowerCase();
    if (!route) continue;
    let pts = route.pts; const dash = /dash/.test(route.e.a.style || "") || !!route.e.a["stroke-dasharray"];
    // 화살촉이 어느 끝에 있는지: 화살촉 모양의 가운데가 가까운 상자
    // 구역(cluster)이 끝인 선: 전에는 상자만 찾아서 화살촉이 빠지고 구역에 붙지 않았다(v0.9.2). 구역은 커서 가운데가 아니라 테두리까지의 거리로 견준다
    const zoneOf = id => id && !boxes[id] ? zones.find(z => z.id === id) : null, za = zoneOf(A), zb = zoneOf(B);
    let a = A, b = B; const ra = boxes[A] || za, rb = boxes[B] || zb, toZone = ra && rb && (za || zb), far = r => toZone ? polyDist(pts[0], rim(r)) : dist(pts[0], [r.x + r.w / 2, r.y + r.h / 2]);
    if (ra && rb && far(rb) < far(ra)) pts = [...pts].reverse();
    let headAt = null; for (const p of polys) { const c = tip(p).base; if (ra && rb) { const da = Math.min(dist(c, pts[0]), polyDist(c, rim(ra))), db = Math.min(dist(c, pts[pts.length - 1]), polyDist(c, rim(rb))); headAt = headAt || (db <= da ? "b" : "a"); p.at = db <= da ? "b" : "a"; if (A === B) p.at = dist(c, pts[pts.length - 1]) <= dist(c, pts[0]) ? "b" : "a"; } }
    const kind = /extension|implement/.test(lt) ? "otri" : /composition/.test(lt) ? "diamond" : /aggregation/.test(lt) ? "odiamond" : "tri";
    // 양 끝에 모양이 있으면(v0.9.2) 적힌 방향 그대로 두고 둘 다 그린다. 전에는 첫 모양 하나만 남겼다
    const [pa, pb] = ["a", "b"].map(k => polys.find(p => p.at === k)), both = pa && pb, head = both ? headKind(pb) : kind, start = both ? headKind(pa) : null; if (both) headAt = "b";
    if (headAt === "a") { [a, b] = [b, a]; pts = [...pts].reverse(); }
    // 양쪽 화살표의 PlantUML 경로는 모양 길이만큼 양 끝이 모자란다 → 뾰족한 끝(다각형의 첫 점)까지 잇는다. 안 이으면 짧은 선의 두 모양이 겹친다
    //  막대 사람의 상자는 그림보다 6px 넓게 그리므로 뾰족한 끝이 상자 안이면 잇지 않는다
    const out = (p, r) => r && !inside(p, r, -1); if (both && !toZone) pts = [...(out(pa[0], boxes[a]) ? [pa[0]] : []), ...pts, ...(out(pb[0], boxes[b]) ? [pb[0]] : [])];
    if (toZone) pts = zoneEnds(pts, [a, b].map(id => ({ r: id === A ? ra : rb, zone: !boxes[id] })), polys, Object.keys(boxes).filter(k => k !== A && k !== B).map(k => boxes[k]).concat([za, zb].filter(z => z && z.label).map(z => ({ x: z.x + 8, y: z.y + 4, w: tw(z.label, 12), h: 16 }))));   // 구역 이름은 finish() 가 그리는 자리로 본다
    if (head[0] === "o" || start?.[0] === "o") note.add("hollow arrowheads (inheritance · aggregation) are drawn filled in PowerPoint");
    // 선 끝의 관계 수: 직접 적은 글("1" -- "N")이 먼저, 없으면 까마귀발 모양에서 읽는다
    const qa = [null, null], tl = texts(els), at = p => dist(p, pts[0]) <= dist(p, pts[pts.length - 1]) ? 0 : 1, tail = k => k ? pts[pts.length - 1] : pts[0];
    for (const t of tl) { const k = at([t.cx, t.cy]); if (QTY.test(t.t) && !qa[k] && boxes[k ? b : a] && dist([t.cx, t.cy], tail(k)) < 45) { qa[k] = t.t; t.qty = true; } }
    if (route.e.tag === "path") for (const k of [0, 1]) {
      const mine = els.filter(e => (e.tag === "line" || e.tag === "ellipse") && at([geo(e).x + geo(e).w / 2, geo(e).y + geo(e).h / 2]) === k); if (!mine.length) continue;
      const q = cardinality(mine.filter(e => e.tag === "line").map(ptsOf), mine.filter(e => e.tag === "ellipse").length), R = boxes[k ? b : a];
      if (!q || !R) { note.add("some line end marks are not kept; write the cardinality as a label if it matters"); continue; }
      qa[k] = qa[k] || q;
      // PlantUML 은 모양 자리만큼 선을 짧게 끝낸다 → 상자 테두리까지 잇는다
      const p = tail(k), n = [Math.max(R.x, Math.min(R.x + R.w, p[0])), Math.max(R.y, Math.min(R.y + R.h, p[1]))]; pts = k ? [...pts, n] : [n, ...pts];
    }
    lines.push({ a, b, pts, head: headAt ? head : null, tail: start, dash, col: strokeOf(route.e), qty: qa, texts: toZone ? tl.filter(t => !t.qty) : null });
    for (const t of tl) if (!t.qty) labels.push({ ...t, link: true });
  }

  // 4) 묶음 밖의 도형(활동 · 마인드맵 등)
  const rest = flatten(svg).filter(e => !used.has(e));
  const free = [], segs = [];
  for (const e of rest) {
    if (["rect", "ellipse", "circle", "polygon"].includes(e.tag) || (e.tag === "path" && pathPts(e.a.d || "").closed && !noFill(e))) {
      const r = geo(e); if (!r || r.w < 1 || r.h < 1) continue;
      if (e.tag === "rect" && r.w >= W - 2 && r.h >= H - 2) continue;   // skinparam backgroundColor 가 만든 배경: 상자가 아니다(전에는 빈 상자로 읽어 검사에서 멈췄다)
      if (e.tag === "polygon" && Math.max(r.w, r.h) <= 14) { heads.push(ptsOf(e)); continue; }
      if (e.tag === "path" && Math.max(r.w, r.h) <= 14) { heads.push(pathPts(e.a.d).pts); continue; }
      if (noFill(e) && e.tag === "rect") { if (r.w > W * 0.5 || r.h > H * 0.5) note.add("frames without fill were skipped"); continue; }
      free.push({ e, r });
    } else if (e.tag === "line" || e.tag === "polyline" || e.tag === "path") { const p = ptsOf(e); if (p.length > 1) segs.push(p); }
  }
  // 같은 가운데의 원 두 개 = 끝 표시
  const solids = free.filter(f => (f.e.tag === "ellipse" || f.e.tag === "circle") && f.r.w <= 30);
  for (const f of solids) if (!f.skip) {
    const twin = solids.find(g => g !== f && !g.skip && dist([g.r.x + g.r.w / 2, g.r.y + g.r.h / 2], [f.r.x + f.r.w / 2, f.r.y + f.r.h / 2]) < 1);
    const big = twin && twin.r.w > f.r.w ? twin : f; if (twin) (big === f ? twin : f).skip = true;
    f.solid = { r: big.r, ring: !!twin }; if (big !== f) { f.skip = true; big.solid = f.solid; }
  }
  const loose = texts(rest.filter(e => !used.has(e)));
  const taken = new Set();
  free.sort((a, b) => area(a.r) - area(b.r));
  for (const f of free) {
    if (f.skip) continue; const id = nid(), r = f.solid ? f.solid.r : f.r;
    if (f.solid) { boxes[id] = r; d.solid(id, r.x, r.y, r.w, r.h, "oval", f.solid.ring); continue; }
    if (f.e.tag === "rect" && Math.min(r.w, r.h) <= 8 && dark(f.e)) { boxes[id] = r; d.solid(id, r.x, r.y, r.w, r.h, "rect", false); continue; }
    const inner = loose.filter(t => !taken.has(t) && inside([t.cx, t.cy], r, 1)); inner.forEach(t => taken.add(t));
    if (!inner.length && free.some(g => g !== f && !g.skip && inside([g.r.x + g.r.w / 2, g.r.y + g.r.h / 2], r) && area(g.r) < area(r))) { zones.push({ ...r, label: "" }); continue; }
    if (opt.generic && free.some(g => g !== f && !g.skip && g.r.w > 14 && g.r.h > 14 && inside([g.r.x, g.r.y], r) && inside([g.r.x + g.r.w, g.r.y + g.r.h], r) && area(g.r) < area(r) * 0.8)) { inner.sort((a, b) => a.y - b.y); const top = inner.filter(t => t.y < r.y + 40 && t.y - inner[0].y < 2); inner.forEach(t => { if (!top.includes(t)) taken.delete(t); }); zones.push({ ...r, label: top.map(t => t.t).join(" ") }); continue; }   // 모르는 SVG: 다른 상자를 품은 상자는 이름이 있어도 구역
    boxes[id] = r; inner.sort((a, b) => a.y - b.y || a.x - b.x);
    if (f.e.tag === "polygon" && ptsOf(f.e).length >= 4 && ptsOf(f.e).length <= 7 && !(Math.abs(ptsOf(f.e)[0][1] - r.y) < 0.6 && Math.abs(ptsOf(f.e)[0][0] - r.x) < 0.6)) { d.diamond(id, r.x + r.w / 2, r.y + r.h / 2, r.w, r.h, inner.map(t => t.t), inner[0]?.size || 11, false); if (ptsOf(f.e).length >= 6) d.ops[d.ops.length - 1].hex = true; }
    else if (f.e.tag === "ellipse" || f.e.tag === "circle") d.oval(id, r.x, r.y, r.w, r.h, inner.map(t => t.t), inner[0]?.size || 12, given(f.e, ""), false);
    else d.node(id, r.x, r.y, r.w, r.h, inner.map(t => t.t).join(" "), "", "", given(f.e, type === "ACTIVITY" ? "" : kindOf(inner.map(t => t.t).join(" "))), inner[0]?.size || 13, false);
  }
  for (const t of loose) if (!taken.has(t)) labels.push(t);
  // 선 조각을 이어 한 줄로: 끝점이 같은 조각끼리 묶는다
  const key = p => Math.round(p[0] * 2) + "," + Math.round(p[1] * 2);
  const atBox = k => { const [x, y] = k.split(",").map(v => v / 2); return Object.values(boxes).some(r => onEdge([x, y], r, 3)); };
  const deg = {}; for (const s of segs) for (const p of [s[0], s[s.length - 1]]) deg[key(p)] = (deg[key(p)] || 0) + 1;
  const left = segs.map(s => [...s]), chains = [];
  while (left.length) {
    let ch = left.shift(), grown = true;
    while (grown) { grown = false;
      for (let i = 0; i < left.length; i++) { const s = left[i], e0 = key(ch[ch.length - 1]), s0 = key(ch[0]);
        const join = k => deg[k] === 2 && !atBox(k);
        if (key(s[0]) === e0 && join(e0)) ch = ch.concat(s.slice(1)); else if (key(s[s.length - 1]) === e0 && join(e0)) ch = ch.concat([...s].reverse().slice(1));
        else if (key(s[s.length - 1]) === s0 && join(s0)) ch = s.concat(ch.slice(1)); else if (key(s[0]) === s0 && join(s0)) ch = [...s].reverse().concat(ch.slice(1)); else continue;
        left.splice(i, 1); grown = true; break; } }
    chains.push(ch);
  }
  const boxAt = p => Object.keys(boxes).filter(k => onEdge(p, boxes[k], 3)).sort((a, b) => area(boxes[a]) - area(boxes[b]))[0];
  const freeHeads = [];
  for (const ch of chains) {
    const A0 = boxAt(ch[0]), B0 = boxAt(ch[ch.length - 1]);
    // 화살촉: 끝에 닿은 것, 선 중간에 있는 것
    let dir = 0, endTip = false; const ends = [false, false]; for (const h of heads) { const { tip: tp, base } = tip(h); if (polyDist(tp, ch) > 2 && polyDist(base, ch) > 2) continue; h.used = true;
      if (dist(tp, ch[ch.length - 1]) < 3) { dir = 1; endTip = ends[1] = true; } else if (dist(tp, ch[0]) < 3) { dir = -1; endTip = ends[0] = true; } else { let best = 0, bd = Infinity; for (let i = 0; i + 1 < ch.length; i++) { const dd = segDist(tp, ch[i], ch[i + 1]); if (dd < bd) { bd = dd; best = i; } } const v = [ch[best + 1][0] - ch[best][0], ch[best + 1][1] - ch[best][1]], w = [tp[0] - base[0], tp[1] - base[1]]; dir = v[0] * w[0] + v[1] * w[1] >= 0 ? 1 : -1; freeHeads.push(h); h.mid = true; } }
    const both = ends[0] && ends[1]; if (both) dir = 1;
    const pts = dir < 0 ? [...ch].reverse() : ch, a = dir < 0 ? B0 : A0, b = dir < 0 ? A0 : B0;
    lines.push({ a, b, pts, head: endTip ? "tri" : null, tail: both ? "tri" : null, dash: false, flat: true });
  }
  for (const h of heads) if (!h.used || h.mid) d.poly(h, C.MUTED);

  return finish({ d, boxes, kinds, zones, lines, labels, note, tw, rich, opt, W, H, type });
}

// 그리기: 구역 → 선 → 글. 상자는 부르는 쪽이 이미 d 에 넣었다. 다른 도구의 SVG(svg-import.js)도 이 함수로 그린다
export function finish({ d, boxes, kinds, zones, lines, labels, note, tw, rich, opt, W, H, type }) {
  zones.sort((a, b) => area(b) - area(a)).map((z, i) => [z, i]).reverse().forEach(([z, i]) => { d.ops.unshift({ k: "zone", id: z.id ?? null, x: z.x, y: z.y, w: z.w, h: z.h, label: "", tone: rich ? i : null }); if (z.label) labels.push({ t: z.label, x: z.x + 8, y: z.y + 16, size: 12, bold: true, anchor: "start" }); });
  let glued = 0; const drawn = [];
  // 같은 두 상자를 잇는 선이 둘 이상이면(왕복 등) 붙는 연결선이 겹치므로 PlantUML 경로를 그대로 쓴다
  const pair = L => [L.a, L.b].sort().join("|"), cnt = {}; for (const L of lines) if (L.a && L.b) cnt[pair(L)] = (cnt[pair(L)] || 0) + 1;
  const selfCross = (pts, A, B, S, E) => { for (let i = 0; i + 1 < pts.length; i++) { const [p, q] = [pts[i], pts[i + 1]], k = Math.max(1, Math.ceil(dist(p, q) / 3));
      for (let j = 0; j <= k; j++) { const r = [p[0] + (q[0] - p[0]) * j / k, p[1] + (q[1] - p[1]) * j / k]; if (dist(r, S) < 5 || dist(r, E) < 5) continue; for (const R of [A, B]) if (inside(r, { x: R.x + 3, y: R.y + 3, w: R.w - 6, h: R.h - 6 })) return true; } } return false; };
  // 다른 도구의 SVG: 한 상자의 같은 변에 서로 다른 자리로 닿는 선들은 변 가운데 한 점에 모으면 겹친다 → 원본 자리를 연결점으로 더한다.
  // PlantUML SVG 는 지금까지의 결과를 바꾸지 않으려고 대상에서 뺀다
  const at = new Map();   // 선 → [시작 끝, 도착 끝] 의 { side, t }
  if (opt.ports || opt.generic) {
    const spot = {};
    for (const L of lines) for (const k of [0, 1]) {
      const id = k ? L.b : L.a, R = boxes[L.a] && boxes[L.b] && L.a !== L.b && boxes[id], op = R && d.ops.find(o => o.id === id); if (!op || (op.k !== "node" && op.k !== "card")) continue;
      const [x, y] = k ? L.pts[L.pts.length - 1] : L.pts[0], g = [y - R.y, x - R.x, R.y + R.h - y, R.x + R.w - x].map(Math.abs), side = g.indexOf(Math.min(...g)), len = side % 2 ? R.h : R.w;
      (spot[id + "\n" + side] ||= []).push({ L, k, side, len, t: Math.max(0.05, Math.min(0.95, (side % 2 ? y - R.y : x - R.x) / len)) });
    }
    for (const E of Object.values(spot)) if ((Math.max(...E.map(e => e.t)) - Math.min(...E.map(e => e.t))) * E[0].len > 6)
      for (const e of E) if (Math.abs(e.t - 0.5) * e.len > 3) { if (!at.has(e.L)) at.set(e.L, []); at.get(e.L)[e.k] = e; }
    // 원본이 곧은 선인데 한쪽 끝만 옮기면 없던 꺾임이 생긴다 → 다른 끝도 원본 자리에 둔다
    for (const [L, p] of at) {
      if (L.pts.length !== 2 || (p[0] && p[1])) continue; const k = p[0] ? 1 : 0, e = Object.values(spot).flat().find(e => e.L === L && e.k === k), [a, b] = L.pts;
      if (e && (Math.abs(a[0] - b[0]) < 1 || Math.abs(a[1] - b[1]) < 1)) p[k] = e;
    }
  }
  const pin = (R, p) => (p ? { ...R, at: { [p.side]: p.t } } : R);
  // 선의 끝이 구역이면 구역을 상자처럼 본다(v0.9.2). 구역은 넓으므로 변의 가운데가 아니라 PlantUML 이 닿은 자리에 붙인다(모서리에서 8px 안쪽)
  const zoneEnd = (id, p) => { const z = id != null && zones.find(z => z.id === id); if (!z) return undefined;
    const t = (v, o, len) => { const m = Math.min(8, len / 2), q = Math.max(m, Math.min(len - m, v - o)); return Math.abs(q - len / 2) < 1 ? undefined : q / len; }, tx = t(p[0], z.x, z.w), ty = t(p[1], z.y, z.h); return { ...z, at: [tx, ty, tx, ty] }; };
  // 쓴 연결점을 상자에 적고 그 번호(0~3 은 네 변의 가운데)를 돌려준다
  const port = (id, R, side) => {
    const t = R.at?.[side]; if (t == null) return side;
    const op = d.ops.find(o => o.id === id), p = [[t, 0], [0, t], [t, 1], [1, t]][side], S = (op.sites ||= []);
    let i = S.findIndex(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.005); if (i < 0) i = S.push(p) - 1; return 4 + i;
  };
  // 구역에 닿는 선(v0.9.2): 곧게 편 연결선이 선 글에서 멀어지면(글은 PlantUML 자리에 남는다) PlantUML 경로를 그대로 쓴다. 10px 는 12px 안에 두려고 글 폭을 잰 차이만큼 뺀 값.
  //  여러 줄 글의 먼 줄처럼 PlantUML 경로에서도 떨어진 글은 그보다 2px 넘게 더 멀어질 때만
  const textBox = t => ({ x: t.x ?? t.cx, y: t.y - t.size, w: t.w || tw(t.t, t.size), h: t.size * 1.3 });
  const textGap = (pts, r) => Math.min(...pts.slice(1).flatMap((q, i) => { const p = pts[i], k = Math.max(1, Math.ceil(dist(p, q) / 2)); return Array.from({ length: k + 1 }, (_, j) => { const x = p[0] + (q[0] - p[0]) * j / k, y = p[1] + (q[1] - p[1]) * j / k; return Math.hypot(Math.max(r.x - x, 0, x - r.x - r.w), Math.max(r.y - y, 0, y - r.y - r.h)); }); }));
  for (const L of lines) {
    const lc = L.col && !DEF.includes(L.col.toLowerCase()) ? colorOf(L.col, C.MUTED) : null, c = lc || (rich && kinds[L.a] === "user" ? C.LINK : C.MUTED), width = L.dash ? (c === C.ACC ? 1.6 : 1.1) : (c === C.ACC ? 2.2 : 1.3), A = boxes[L.a] ? pin(boxes[L.a], at.get(L)?.[0]) : zoneEnd(L.a, L.pts[0]), B = boxes[L.b] ? pin(boxes[L.b], at.get(L)?.[1]) : zoneEnd(L.b, L.pts[L.pts.length - 1]);
    const others = Object.entries(boxes).filter(([k]) => k !== L.a && k !== L.b).map(([, r]) => r);
    let cn = opt.lines !== "route" && A && B && L.a !== L.b && cnt[pair(L)] === 1 ? connector(A, B, L.pts, axis(L.pts) ? "ortho" : "spline", others) : null;
    if (cn && selfCross(cn.pts, A, B, cn.S, cn.E)) cn = null;
    if (cn && (L.texts || []).some(t => { const r = textBox(t); return textGap(cn.pts, r) > Math.max(10, textGap(L.pts, r) + 2); })) { cn = null; d.farText = true; }
    if (cn) { d.line(cn.pts, c, { dash: L.dash, width, arrow: !!L.head, head: L.head, tail: L.tail, conn: { a: L.a, b: L.b, sa: port(L.a, A, cn.sa), sb: port(L.b, B, cn.sb), S: cn.S, E: cn.E, orient: cn.orient, type: cn.type, adj: cn.adj } }); glued++; drawn.push([L, cn.pts]); }
    else { d.line(L.pts, L.flat && !A && !B && !L.head ? C.GRID : c, { dash: L.dash, width, arrow: !!L.head, head: L.head, tail: L.tail }); if (A || B || L.known) d.routes++; drawn.push([L, L.pts]); }
  }
  // 관계 수를 선 끝 옆, 상자 바로 밖에 둔다. 상자 · 다른 글 · 선과 가장 덜 겹치는 자리를 고르고, 상자에 딸린 글(ends)로 넘겨 상자와 함께 옮겨지게 한다
  const taken2 = labels.map(textBox), QS = 12;
  for (const [L, pts] of drawn) for (const k of [0, 1]) {
    const t = L.qty && L.qty[k], id = k ? L.b : L.a, R = boxes[id], op = t && d.ops.find(o => o.id === id); if (!op) continue;
    const [x, y] = k ? pts[pts.length - 1] : pts[0], w = tw(t, QS) + 4, h = 15, gap = [y - R.y, x - R.x, R.y + R.h - y, R.x + R.w - x].map(Math.abs), sd = gap.indexOf(Math.min(...gap)), c = [];
    if ((op.ends || []).some(e => e.t === t && dist(e.at, [x, y]) < 1)) continue;   // 같은 점에 모인 같은 수는 한 번만
    for (const o of [2, 16, 30]) c.push(...(sd % 2 ? [y - h - 1, y + 1].map(v => [sd === 1 ? x - w - o : x + o, v]) : [x + 3, x - w - 3].map(v => [v, sd ? y + o : y - h - o])));
    const bad = ([cx, cy]) => { const q = { x: cx, y: cy, w, h }, wide = { x: cx - 3, y: cy, w: w + 6, h }; return (cx < 0 || cy < 0 || cx + w > W || cy + h > H ? 10 : 0) + 10 * Object.values(boxes).filter(b => rectHit(q, b)).length + 6 * taken2.filter(b => rectHit(wide, b)).length + 3 * drawn.filter(([, p]) => pathHit(p, q)).length; };
    const [bx, by] = c.map((p, i) => [bad(p) + i * 0.1, p]).sort((a, b) => a[0] - b[0])[0][1], e = { t, x: bx, y: by, w, h, size: QS, at: [x, y] };
    (op.ends ||= []).push(e); taken2.push(e);
  }
  for (const t of labels) { d.label(t.anchor === "start" || t.x != null ? t.x : t.cx, t.y, t.t, C.INK, Math.max(8, t.size), "start", !!t.link && drawn.some(([, p]) => pathHit(p, textBox(t))), !!t.bold); if (t.w && t.link) d.ops[d.ops.length - 1].w = t.w; }  // 선이 지나는 선 글에는 흰 바탕. 폭은 PlantUML 이 잰 것(보통 굵기)
  const warn = [...note];
  return { d, type: type || "UNKNOWN", warn, glued, boxes: Object.keys(boxes).length };
}
