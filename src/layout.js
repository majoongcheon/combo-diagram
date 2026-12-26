// 구조에서의 위치: index.js 가 부른다. 그림 자료(P)를 좌표로 바꿔 D(그림 요소 목록)를 만든다. Python 판 seq · graph_diagram 을 옮겼다.
// 순서 그림은 글자 길이로 참여자 간격을 정하고, 나머지는 Graphviz(wasm, 설치 필요 없음)가 위치를 정한다.
// 선 글 · 구역 이름은 크기를 고정한 빈 표로 Graphviz 에 넘긴다: 글꼴 측정을 Graphviz 에 맡기지 않아 어느 PC 에서나 같은 배치가 나온다(2026-12-19 시험: 설치판 dot 과 차이 0).
// 선은 PowerPoint 연결선(상자에 붙어 상자를 옮기면 따라옴)으로 그리고, 연결선이 다른 상자를 지나면 Graphviz 경로(붙지 않는 선)로 둔다.
import { Graphviz } from "@hpcc-js/wasm-graphviz";
import { D, connPoints, site } from "./draw.js";
import { C, roleKind, fillKind, isHuman, colorOf } from "./style.js";
import { planFold } from "./fold.js";
import { FRAMES } from "./parse.js";
let GV = null;
const CIRC = "①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮";
const circ = t => { const m = t.match(/^(\d+)\.\s*(.*)$/); return m && +m[1] > 0 && +m[1] <= 15 ? CIRC[+m[1] - 1] + " " + m[2] : t; };

export function seqDiagram(P, tw, rich) {
  const ids = [...P.order];
  // 선언하지 않은 참여자는 메시지나 note over 에 처음 나온 차례로 더한다(PlantUML 과 같다). 전에는 note 만 있는 참여자의 좌표가 NaN 이 되었다(PR #19 에 남긴 결함)
  for (const s of P.steps) for (const x of s[0] === "msg" ? [P.edges[s[1]].a, P.edges[s[1]].b] : s[0] === "note" ? [s[1], s[2]] : []) if (!P.parts[x]) { P.parts[x] = { kind: "participant", name: x, sub: "" }; ids.push(x); }
  // 참여자가 하나도 없으면 틀을 그릴 자리가 없다(PlantUML 은 문법 오류): 빈 그림과 그리지 못한 틀의 이름을 돌려준다. 전에는 좌표가 NaN 이 되었다(v0.9.2)
  if (!ids.length) { const d = new D(98, 48, rich); d.noFrames = P.steps.filter(s => FRAMES.has(s[0])).map(s => (s[0] + " " + s[1]).trim()); return d; }
  const idx = Object.fromEntries(ids.map((a, i) => [a, i]));
  const parts = ids.map(a => { const p = P.parts[a]; return [p.name, p.sub, p.kind === "actor" ? (roleKind(p, rich) === "user" ? "user" : "actor") : roleKind(p, rich)]; });
  const steps = [];
  for (const s of P.steps) {
    if (s[0] === "msg") { const e = P.edges[s[1]], a = idx[e.a], b = idx[e.b];
      const dflt = ["actor", "user"].includes(parts[a][2]) || ["actor", "user"].includes(parts[b][2]) ? C.LINK : C.MUTED;
      const c = colorOf(e.col, dflt), t = circ(e.t); steps.push(a === b ? ["s", a, t, c, e.both] : ["m", a, b, t, c, e.dashSeq, e.both]); }
    else if (s[0] === "note") steps.push(["note", idx[s[1]], idx[s[2]], s[3]]);
    else steps.push(s);
  }
  const n = parts.length;
  const bws = parts.map(([nm, sub]) => Math.max(120, Math.max(tw(nm, 14), tw(sub, 11)) + 40));
  const gaps = [...Array(Math.max(0, n - 1))].map((_, i) => bws[i] / 2 + bws[i + 1] / 2 + 30);
  let rmar = bws[n - 1] / 2 + 20;
  const sum = (a, i, j) => a.slice(i, j).reduce((x, y) => x + y, 0);
  for (const st of steps) {
    if (st[0] === "m") { const [a, bb] = [st[1], st[2]].sort((x, y) => x - y), need = tw(st[3], 12) + 50, have = sum(gaps, a, bb);
      if (have < need) { const add = (need - have) / (bb - a); for (let i = a; i < bb; i++) gaps[i] += add; } }
    else if (st[0] === "s") { const i = st[1], need = 54 + tw(st[2], 12) + 30, have = sum(gaps, i) + rmar;
      if (have < need) { const k = gaps.length - i + 1, add = (need - have) / k; for (let j = i; j < gaps.length; j++) gaps[j] += add; rmar += add; } }
  }
  const px = [bws[0] / 2 + 20]; for (const g of gaps) px.push(px[px.length - 1] + g);
  let W = px[px.length - 1] + rmar;
  const cond = t => t ? "[" + t + "]" : "";  // 말이 없으면 대괄호도 그리지 않는다
  const tabOf = st => Math.max(40, tw(st[0], 11) + 12), guardOf = (st, els) => Math.max(tw(cond(st[1]), 11), ...els.map(es => tw(cond(es[1]), 11)));
  // 안에 메시지 · 메모가 없는 틀(v0.9.2): PlantUML 처럼 첫 참여자 자리에서 시작해 글이 들어가는 너비로 그린다. 전에는 알리지 않고 뺐다. bare: 그 틀 → 오른쪽 끝
  const bare = new Map(), open = [];
  for (const st of steps) {
    if (FRAMES.has(st[0])) open.push({ st, els: [], used: false }); else if (st[0] === "else") open[open.length - 1].els.push(st);
    else if (st[0] !== "end") for (const f of open) f.used = true;
    else { const f = open.pop(); if (!f.used) { const hi = Math.max(px[0] + 60, px[0] - 60 + guardOf(f.st, f.els) + tabOf(f.st) + 30); bare.set(f.st, hi); W = Math.max(W, hi + 8); } }
  }
  let y = 72, lay = [];
  for (const st of steps) {
    const k = st[0];
    if (k === "m") { y += 44; lay.push([st, y]); } else if (k === "s") { y += 36; lay.push([st, y]); y += 22; }
    else if (FRAMES.has(k)) { y += 34; lay.push([st, y]); } else if (k === "else") { y += 32; lay.push([st, y]); }
    else if (k === "end") { y += 20; lay.push([["end"], y]); } else if (k === "note") { y += 40; lay.push([st, y]); }
  }
  let H = y + 20 + 60 + 12; const want = W / 2.05;
  if (H < want) { const f = (want - 112) / (H - 112); lay = lay.map(([st, yy]) => [st, 72 + (yy - 72) * f]); H = want; }
  const d = new D(W, H, rich), top = 20, bot = H - 60 - 8;
  px.forEach((x, i) => d.line([[x, 76], [x, bot + 6]], C.GRID, { dash: true, arrow: false, width: 1, conn: { a: "p" + i + "t", b: "p" + i + "b", sa: 2, sb: 0, S: [x, 76], E: [x, bot + 6], orient: "v", type: "straight" } }));
  const frames = [], cur = [];
  for (const [st, yy] of lay) {
    if (FRAMES.has(st[0])) cur.push({ st, y: yy, idx: new Set(), els: [], ext: 0 });
    else if (st[0] === "else") cur[cur.length - 1].els.push([st, yy]);
    else if (st[0] === "end") { const f = cur.pop(); f.y2 = yy; frames.push(f); if (bare.has(f.st)) for (const g of [f, ...cur]) { g.idx.add(0); g.ext = Math.max(g.ext, bare.get(f.st)); } }
    else if (cur.length) {
      let ids, ext;
      if (st[0] === "s") { ids = [st[1]]; ext = px[st[1]] + 54 + tw(st[2], 12) + 12; }
      else if (st[0] === "m") { ids = [st[1], st[2]]; ext = (px[st[1]] + px[st[2]]) / 2 + tw(st[3], 12) / 2 + 12; }
      else { ids = [st[1], st[2]]; ext = 0; }
      for (const f of cur) { ids.forEach(i => f.idx.add(i)); f.ext = Math.max(f.ext, ext); }
    }
  }
  for (const f of frames) {
    const xs = [...f.idx].map(i => px[i]);
    let lo = Math.min(...xs) - 60, hi = Math.max(Math.max(...xs) + 60, f.ext);
    const guard = guardOf(f.st, f.els.map(([es]) => es)), tabW = tabOf(f.st);
    hi = Math.max(hi, lo + guard + tabW + 30); lo = Math.max(lo, 8); hi = Math.min(hi, W - 8);
    d.frame(lo, f.y - 16, hi - lo, f.y2 - f.y + 10, f.st[0], tabW);
    if (f.st[1]) d.label(lo + tabW + 8, f.y - 3, cond(f.st[1]), C.INK, 11, "start", false, true);
    for (const [es, ey] of f.els) { d.line([[lo, ey - 18], [hi, ey - 18]], C.GRID, { dash: true, arrow: false, width: 1 }); if (es[1]) d.label(lo + 8, ey - 3, cond(es[1]), C.INK, 11, "start", false, true); }
  }
  for (const [st, yy] of lay) {
    if (st[0] === "m") { const [, a, bb, t, c, dash, both] = st, x1 = px[a], x2 = px[bb], dd = x2 > x1 ? 1 : -1;
      d.line([[both ? x1 + dd * 2 : x1, yy], [x2 - dd * 2, yy]], c, { dash, tail: both && "tri", width: dash ? (c === C.ACC ? 1.6 : 1.1) : (c === C.ACC ? 2.2 : 1.4) }); d.label((x1 + x2) / 2, yy - 6, t, c, 12); }
    else if (st[0] === "s") { const [, a, t, c, both] = st, x = px[a]; d.line([[both ? x + 3 : x, yy], [x + 40, yy], [x + 40, yy + 20], [x + 3, yy + 20]], c, { width: 1.4, tail: both && "tri" }); d.label(x + 50, yy + 15, t, c, 12, "start", true); }
    else if (st[0] === "note") { const [, a, bb, t] = st, lo = Math.min(px[a], px[bb]) - 60; let hi = Math.max(px[a], px[bb]) + 60; hi = Math.max(hi, lo + tw(t, 12) + 30);
      d.bar(Math.max(8, lo), yy - 14, Math.min(W - 8, hi) - Math.max(8, lo), 24, t); }
  }
  parts.forEach(([nm, sub, kind], i) => {
    const bw = bws[i], k = kind === "actor" ? "ext" : kind, tag = kind === "actor" && !rich && tw(nm, 14) + 2 * (tw("ACTOR", 9) + 18) <= bw ? "ACTOR" : "";
    d.node("p" + i + "t", px[i] - bw / 2, top, bw, 56, nm, sub, tag, k, 14); d.node("p" + i + "b", px[i] - bw / 2, bot + 6, bw, 48, nm, "", tag, k, 13);
  });
  return d;
}

// 「\n」 으로 나눈 줄에서 빈 줄을 뺀다. 모두 비면 빈 줄 하나를 남긴다: 줄이 0개면 상자 너비가 -Infinity 가 되어 그 호출의 그리기가 멈춘다(2026-12-23, #12)
const textLines = t => { const ls = t.split("\n").map(s => s.trim()).filter(Boolean); return ls.length ? ls : [""]; };
export function twoLines(t, tw) {
  if (t.includes("\n")) return textLines(t);  // .puml 에서 「\n」 으로 나눈 줄을 그대로
  if (tw(t, 12) < 170) return [t];
  const w = t.split(" "); let best = null;
  for (let i = 1; i < w.length; i++) { const a = w.slice(0, i).join(" "), b = w.slice(i).join(" "), s = Math.max(tw(a, 12), tw(b, 12)); if (!best || s < best[0]) best = [s, [a, b]]; }
  return best ? best[1] : [t];
}
// 유스케이스 · 시작 상자의 줄: 준 줄을 모두 그린다(전에는 유스케이스 둘째 줄이 빠졌다). 유스케이스의 줄은 parse.js 가 text 에 그대로 남긴다
const ovalLines = p => textLines(p.text ?? p.name);
function nodeSize(p, tw) {
  if (p.kind === "usecase" || p.kind === "start") { const ls = ovalLines(p); return [Math.max(...ls.map(x => tw(x, 12))) + 44, 40 + 15 * (ls.length - 1)]; }
  if (p.kind === "diamond") { const ls = twoLines(p.name, tw); return [Math.max(...ls.map(x => tw(x, 12))) * 1.5 + 50, 46 + 18 * ls.length]; }
  const tag = p.kind === "database" ? 2 * (tw("DB", 9) + 18) : 36;  // room for the DB tag on both sides so the centered title clears it
  return [Math.max(110, Math.max(tw(p.name, 13) + tag, tw(p.sub, 10) + 36)), p.sub ? 52 : 44];
}
function bez(pts, steps = 10) {
  const out = [pts[0]];
  for (let i = 0; i + 3 < pts.length; i += 3) { const [p0, p1, p2, p3] = pts.slice(i, i + 4);
    for (let k = 1; k <= steps; k++) { const t = k / steps, a = (1 - t) ** 3, b = 3 * (1 - t) ** 2 * t, c = 3 * (1 - t) * t * t, e = t ** 3;
      out.push([a * p0[0] + b * p1[0] + c * p2[0] + e * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + e * p3[1]]); } }
  return out;
}
const q = s => '"' + String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
// 크기만 있는 빈 표: Graphviz 가 이만큼 자리를 비워 두고, 글은 우리가 그린다
const box = (w, h) => "<<TABLE BORDER=\"0\" CELLBORDER=\"0\" CELLSPACING=\"0\" CELLPADDING=\"0\" FIXEDSIZE=\"TRUE\" WIDTH=\"" + Math.ceil(w) + "\" HEIGHT=\"" + Math.ceil(h) + "\"><TR><TD></TD></TR></TABLE>>";
const hit = (p, r, m = 2) => p[0] > r.x + m && p[0] < r.x + r.w - m && p[1] > r.y + m && p[1] < r.y + r.h - m;
export function pathMid(pts) {
  // 선 길이의 가운데 점
  const L = []; let tot = 0; for (let i = 0; i < pts.length - 1; i++) { const l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); L.push(l); tot += l; }
  let h = tot / 2; for (let i = 0; i < L.length; i++) { if (h <= L[i] && L[i] > 0) { const t = h / L[i]; return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t]; } h -= L[i]; }
  return pts[0];
}
// 접은 줄 사이를 상자 밖으로 도는 선의 글은 꺾이는 모서리에 걸리지 않게 가장 긴 구간 가운데에 둔다
const longest = pts => pts.slice(1).map((p, i) => [pts[i], p]).reduce((a, s) => Math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]) > Math.hypot(a[1][0] - a[0][0], a[1][1] - a[0][1]) + 0.01 ? s : a);
function crosses(pts, rects) {
  // 선을 3px 간격으로 잘라 다른 상자 안을 지나는지 본다
  for (let i = 0; i < pts.length - 1; i++) { const [a, b] = [pts[i], pts[i + 1]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3));
    for (let k = 0; k <= n; k++) { const p = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]; if (rects.some(r => hit(p, r))) return true; } }
  return false;
}
function sideOf(p, r) {
  const d = [Math.abs(p[1] - r.y), Math.abs(p[0] - r.x), Math.abs(p[1] - r.y - r.h), Math.abs(p[0] - r.x - r.w)];
  return d.indexOf(Math.min(...d));
}
// Graphviz 는 마름모 · 타원도 바깥 사각형으로 보고 선을 그 변에서 끝낸다. 붙지 않는 선은 그대로 두면 테두리에서 떨어져 보이므로, 선의 끝을 안쪽으로 늘여 테두리에 닿게 한다(v0.7.0)
function touch(poly, r, kind, end) {
  if (!["diamond", "usecase", "start"].includes(kind)) return poly;
  const n = poly.length, p = poly[end ? n - 1 : 0], order = end ? [...poly].reverse() : poly, o = order.find(k => Math.hypot(k[0] - p[0], k[1] - p[1]) > 1); if (!o) return poly;
  const l = Math.hypot(p[0] - o[0], p[1] - o[1]), ux = (p[0] - o[0]) / l, uy = (p[1] - o[1]) / l, cx = r.x + r.w / 2, cy = r.y + r.h / 2, rr = r.h / 2;
  const inside = (x, y) => kind === "diamond" ? Math.abs(x - cx) / (r.w / 2) + Math.abs(y - cy) / (r.h / 2) <= 1 : Math.hypot(Math.max(0, Math.abs(x - cx) - (r.w / 2 - rr)), y - cy) <= rr;
  for (let t = 0; t < Math.max(r.w, r.h) / 2; t += 0.5) if (inside(p[0] + ux * t, p[1] + uy * t)) {
    if (t < 1) return poly;
    const q = [p[0] + ux * t, p[1] + uy * t]; return end ? [...poly.slice(0, -1), q] : [q, ...poly.slice(1)];
  }
  return poly;
}
// 판정의 본 흐름(곧게 이어지는 갈래) 말. 한글 글에 yes 로 적거나 그 반대여도 알아본다: 전에는 「예」 만 봐서 yes 갈래도 옆으로 갔다(v0.7.0)
const isYes = (t, yes) => t === yes || /^(yes|y|예|네)$/i.test(t);
function simplify(pts) {
  const o = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) { const a = o[o.length - 1], b = pts[i], c = pts[i + 1];
    if (Math.abs((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) > 1 && Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.5) o.push(b); }
  o.push(pts[pts.length - 1]); return o;
}
export function connector(A, B, route, splines, others) {
  // Glued connector that follows the Graphviz route: ortho -> straight / elbow / Z with the same bend; spline -> straight between facing sites.
  const tryC = (sa, sb, type, adj) => {
    const S = site(A, sa), E = site(B, sb), orient = sa % 2 === 0 ? "v" : "h";
    if (type !== "straight" && Math.abs(orient === "v" ? S[0] - E[0] : S[1] - E[1]) < 1.5 && (sb % 2) === (sa % 2)) type = "straight";
    const pts = connPoints(S, E, orient, type, 12, adj);
    return crosses(pts, others) ? null : { sa, sb, S, E, orient, type, adj, pts };
  };
  if (splines === "ortho") {
    const r = simplify(route), sa = sideOf(r[0], A), sb = sideOf(r[r.length - 1], B);
    let c = null;
    if ((sa % 2) !== (sb % 2)) c = tryC(sa, sb, "elbow");
    else if (r.length >= 4) { const S = site(A, sa), E = site(B, sb), k = sa % 2 === 0 ? 1 : 0, bend = r[1][k];
      c = tryC(sa, sb, "bent", Math.abs(E[k] - S[k]) > 1 ? (bend - S[k]) / (E[k] - S[k]) : 0.5); }
    else c = tryC(sa, sb, "bent", 0.5);
    if (c) return c;
    const bc0 = [B.x + B.w / 2, B.y + B.h / 2], ac0 = [A.x + A.w / 2, A.y + A.h / 2], dn = bc0[1] > ac0[1], rt = bc0[0] > ac0[0];
    const V = [dn ? 2 : 0, dn ? 0 : 2], Hh = [rt ? 3 : 1, rt ? 1 : 3];
    for (const [s1, s2, t] of [[V[0], Hh[1], "elbow"], [Hh[0], V[1], "elbow"], [V[0], V[1], "bent"], [Hh[0], Hh[1], "bent"]]) {
      if (t === "bent" && (s1 % 2 === 0 ? Math.max(B.y - (A.y + A.h), A.y - (B.y + B.h)) : Math.max(B.x - (A.x + A.w), A.x - (B.x + B.w))) < 8) continue;
      if (t === "elbow") { const S = site(A, s1), E = site(B, s2); if (s1 % 2 === 0 ? (dn ? E[1] < A.y + A.h + 8 : E[1] > A.y - 8) : (rt ? E[0] < A.x + A.w + 8 : E[0] > A.x - 8)) continue;
        if (s1 % 2 === 0 ? (rt ? S[0] > B.x - 8 : S[0] < B.x + B.w + 8) : (dn ? S[1] > B.y - 8 : S[1] < B.y + B.h + 8)) continue; }
      if ((c = tryC(s1, s2, t, 0.5))) return c;
    }
  }
  const ac = [A.x + A.w / 2, A.y + A.h / 2], bc = [B.x + B.w / 2, B.y + B.h / 2], dx = bc[0] - ac[0], dy = bc[1] - ac[1];
  const vGap = Math.max(B.y - (A.y + A.h), A.y - (B.y + B.h)), hGap = Math.max(B.x - (A.x + A.w), A.x - (B.x + B.w));
  const pairs = [];
  if (vGap > 8) pairs.push(dy > 0 ? [2, 0] : [0, 2]);
  if (hGap > 8) pairs.push(dx > 0 ? [3, 1] : [1, 3]);
  if (vGap / A.h < hGap / A.w) pairs.reverse();
  for (const [sa, sb] of pairs) { const c = tryC(sa, sb, "straight"); if (c) return c; }
  return null;
}
// 선을 구역 테두리에서 자른다: 구역 안 상자까지 간 Graphviz 경로에서 구역 밖 부분만 남긴다. end: 끝 쪽이 구역이면 참. plantuml-svg.js 도 쓴다
export function clip(poly, z, end) {
  const p = end ? poly : [...poly].reverse(), i = p.findIndex(q => hit(q, z, 0)); if (i < 1) return poly;
  const [a, b] = [p[i - 1], p[i]], t = Math.max(0, ...[0, 1].flatMap(k => { const lo = k ? z.y : z.x, hi = lo + (k ? z.h : z.w), dd = b[k] - a[k]; return a[k] < lo ? [(lo - a[k]) / dd] : a[k] > hi ? [(hi - a[k]) / dd] : []; }));
  const out = [...p.slice(0, i), [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]]; return end ? out : out.reverse();
}
export async function graphDiagram(P, splines, tw, rich, opt = {}) {
  if (!GV) GV = await Graphviz.load();
  // 구역(묶음)으로 가는 · 구역에서 나오는 선(v0.9.1): 배치는 구역 안의 상자 하나(대표)와 잇고, 그릴 때 구역 테두리에서 끝낸다
  const kids = ci => P.clusters.flatMap((c, i) => c.up === ci ? [i] : []), inside = ci => new Set([...P.clusters[ci].nodes, ...kids(ci).flatMap(i => [...inside(i)])]);
  const emptyZones = P.clusters.filter((c, i) => !inside(i).size).map(c => c.label || c.id);
  const zoneOf = x => P.parts[x] ? -1 : P.clusters.findIndex(c => c.id === x), undrawn = [], ends = P.edges.map(e => {
    const za = zoneOf(e.a), zb = zoneOf(e.b); if (za < 0 && zb < 0) return { a: e.a, b: e.b, za, zb };
    const A = za < 0 ? new Set([e.a]) : inside(za), B = zb < 0 ? new Set([e.b]) : inside(zb);
    const why = !A.size || !B.size ? "the zone is empty" : [...A].some(x => B.has(x)) ? "one end is inside the other" : "";
    if (why) { undrawn.push('"' + e.a + (e.both ? " <--> " : " --> ") + e.b + (e.t ? " : " + e.t : "") + '" (' + why + ")"); return null; }
    // 대표: 들어가는 선은 구역 흐름의 첫 상자, 나오는 선은 마지막 상자
    const first = [...B].find(x => !P.edges.some(k => k.b === x && B.has(k.a))) || [...B][0], last = [...A].reverse().find(x => !P.edges.some(k => k.a === x && A.has(k.b))) || [...A].at(-1);
    return { a: za < 0 ? e.a : last, b: zb < 0 ? e.b : first, za, zb, A, B };
  });
  for (const e of P.edges) for (const x of [e.a, e.b]) if (!P.parts[x] && zoneOf(x) < 0) { P.parts[x] = { kind: "rectangle", name: x, sub: "" }; P.order.push(x); }
  const parts = Object.values(P.parts), hasD = parts.some(p => p.kind === "diamond");
  const L = ["digraph G {", "rankdir=" + (P.lr ? "LR" : "TB") + ";", "splines=" + splines + "; nodesep=" + (hasD ? "0.9" : "0.35") + "; ranksep=" + (P.edges.some(e => e.t) ? "1.3" : "0.9") + "; compound=true;",
    'node [shape=box fixedsize=true label=""]; edge [arrowsize=0.6];'];
  const nd = a => { const [w, h] = nodeSize(P.parts[a], tw); return q(a) + " [width=" + (w / 72).toFixed(3) + " height=" + (h / 72).toFixed(3) + "];"; };
  const inc = new Set();
  const sub = (c, ci) => { L.push('subgraph "cluster_' + ci + '" { margin=18; label=' + (c.label ? box(tw(c.label, 11) + 14, 16) : '""') + ";"); for (const a of c.nodes) { L.push(nd(a)); inc.add(a); } for (const i of kids(ci)) sub(P.clusters[i], i); L.push("}"); };
  for (const i of kids(-1)) sub(P.clusters[i], i);
  for (const a of P.order) if (!inc.has(a)) L.push(nd(a));
  const lab = t => t.replace(/<</g, "«").replace(/>>/g, "»");
  P.edges.forEach((e, i) => { const n = ends[i]; if (!n) return; const t = e.t ? " " + (splines === "ortho" ? "xlabel" : "label") + "=" + box(tw(lab(e.t), 10) + 8, 14) : ""; L.push(q(n.a) + " -> " + q(n.b) + ' [id="e' + i + '"' + t + "];"); });
  if (hasD) {
    // 판정 그림: 「아니오」 등 갈래 상자는 판정과 같은 줄(옆)에, 나머지 흐름은 한 줄로 곧게
    const side = new Set();
    for (const e of P.edges) if (P.parts[e.a].kind === "diamond" && e.t && !isYes(e.t, opt.yes)) { L.push("{rank=same; " + q(e.a) + "; " + q(e.b) + ";}"); side.add(e.b); }
    for (const a of P.order) if (!side.has(a)) L.push(q(a) + " [group=main];");
  }
  L.push("}");
  const g = JSON.parse(GV.layout(L.join("\n"), "json", "dot"));
  const bb = g.bb.split(",").map(Number), M = 24, X = x => x + M, Y = y => bb[3] - y + M;
  const d = new D(bb[2] + 2 * M, bb[3] + 2 * M, rich); d.dot = L.join("\n"); d.routes = 0; d.undrawn = undrawn; d.emptyZones = emptyZones;
  const zlab = [], elab = [], rect = {}, zones = [], routes = {};
  for (const o of g.objects || []) {
    if (o.name.startsWith("cluster_") && o.bb) { const [x0, y0, x1, y1] = o.bb.split(",").map(Number); zones.push({ x: X(x0), y: Y(y1), w: x1 - x0, h: y1 - y0, ci: +o.name.slice(8) }); }
    else if (o.pos) { const [cx, cy] = o.pos.split(",").map(Number), [w, h] = nodeSize(P.parts[o.name], tw); rect[o.name] = { x: X(cx) - w / 2, y: Y(cy) - h / 2, w, h }; }
  }
  for (const e of g.edges || []) {
    let endp = null; const pts = [];
    for (const tk of e.pos.split(/\s+/)) { if (tk.startsWith("e,")) endp = tk.slice(2).split(",").map(Number); else if (!tk.startsWith("s,")) pts.push(tk.split(",").map(Number)); }
    const poly = bez(pts); if (endp) poly.push(endp); routes[+e.id.slice(1)] = poly.map(([x, y]) => [X(x), Y(y)]);
  }
  // 바깥 구역을 먼저 그려 안쪽 구역이 위에 보이게 한다
  const depth = ci => ci < 0 ? 0 : 1 + depth(P.clusters[ci].up); zones.sort((a, b) => depth(a.ci) - depth(b.ci));
  // 긴 한 줄 흐름이면 여러 줄로 접는다(fold.js). 접지 않으면 좌표를 바꾸지 않는다. 겹친 구역 · 구역에 닿는 선이 있으면 접지 않는다
  const noFold = P.clusters.some(c => c.up >= 0) || ends.some(n => n && (n.za >= 0 || n.zb >= 0));
  const ids = (g.edges || []).map(e => +e.id.slice(1));
  const px = [...parts.map(p => p.sub ? 10 : ["usecase", "start", "diamond"].includes(p.kind) ? 12 : 13), ...P.edges.map(e => e.t ? 10 : 99), ...P.clusters.map(c => c.label ? 11 : 99)];
  const F = opt.fold === "off" || noFold ? null : planFold({ rect, zones, edges: ids.map(i => ({ a: P.edges[i].a, b: P.edges[i].b, poly: routes[i], lw: P.edges[i].t ? tw(lab(P.edges[i].t), 10) + 8 : 0 })),
    isDiamond: a => P.parts[a].kind === "diamond", lr: P.lr, box: opt.box || [885, 432], minPx: Math.min(...px), w: d.w, h: d.h, crosses, pathMid });
  if (F) {
    d.w = F.w; d.h = F.h; d.fold = { rows: F.rows, lr: P.lr, from: F.from, to: F.to };
    for (const i of ids) { const [dx, dy] = F.shift(P.edges[i]); routes[i] = routes[i].map(([x, y]) => [x + dx, y + dy]); }
    zones.forEach((z, k) => { zones[k] = F.move(z); });
    for (const [k, r] of Object.entries(rect).map(([k, r]) => [k, F.move(r)])) rect[k] = r;
  }
  for (const z of zones) { d.zone(z.x, z.y, z.w, z.h, "", rich ? zlab.length : null, "zone:" + z.ci); zlab.push([z.x + z.w / 2, z.y + 4, P.clusters[z.ci].label]); }
  // 구역 쪽 끝: 구역을 상자처럼 본다. 윗변 가운데에는 구역 이름이 있으므로 이름을 비켜 붙인다
  const zoneEnd = (ci, o) => { const z = zones.find(v => v.ci === ci), t = P.clusters[ci].label, half = t ? tw(t, 11) / 2 + 14 : 0, mid = z.x + z.w / 2; let x = Math.min(z.x + z.w - 12, Math.max(z.x + 12, o.x + o.w / 2));
    if (Math.abs(x - mid) < half) x = x > mid ? Math.min(z.x + z.w - 6, mid + half) : Math.max(z.x + 6, mid - half);
    return { ...z, at: [(x - z.x) / z.w] }; };
  ids.forEach((i, k) => {
    const E = P.edges[i], N = ends[i], link = F && F.links[k];
    const st = E.t.toLowerCase(); let c, dash;
    if (st.includes("include") || st.includes("extend")) { c = C.ACC; dash = true; }
    else { const pa = P.parts[E.a]; const human = pa?.kind === "actor" && (rich ? isHuman(pa) : E.a === P.order[0]); c = colorOf(E.col, human ? C.LINK : C.MUTED); dash = E.dashGraph; }
    const width = dash ? (c === C.ACC ? 1.6 : 1.1) : (c === C.ACC ? 2.2 : 1.3), tail = E.both && "tri";
    let RA = rect[E.a], RB = rect[E.b], poly = routes[i];
    if (N.za >= 0) { RA = zoneEnd(N.za, RB || zones.find(v => v.ci === N.zb)); poly = clip(poly, RA, false); }
    if (N.zb >= 0) { RB = zoneEnd(N.zb, RA); poly = clip(poly, RB, true); }
    const ia = N.za >= 0 ? "zone:" + N.za : E.a, ib = N.zb >= 0 ? "zone:" + N.zb : E.b;
    const others = Object.entries(rect).filter(([k]) => k !== E.a && k !== E.b && !N.A?.has(k) && !N.B?.has(k)).map(([, r]) => r);
    const cn = opt.lines === "route" || E.a === E.b ? null : link ? link.conn : connector(RA, RB, poly, splines, others);
    let path;
    if (cn) { d.line(cn.pts, c, { dash, width, tail, conn: { a: ia, b: ib, sa: cn.sa, sb: cn.sb, S: cn.S, E: cn.E, orient: cn.orient, type: cn.type, adj: cn.adj } }); path = cn.pts; }
    else { path = link ? link.pts : touch(touch(poly, RA, P.parts[E.a]?.kind, false), RB, P.parts[E.b]?.kind, true); d.line(path, c, { dash, width, tail }); d.routes++; }
    if (E.t) { const [mx, my] = pathMid(link && !link.conn ? longest(path) : path); elab.push([mx, my + 4, lab(E.t), c]); }
  });
  for (const a of Object.keys(rect)) {
    const p = P.parts[a], { x, y, w, h } = rect[a];
    if (p.kind === "usecase" || p.kind === "start") d.oval(a, x, y, w, h, ovalLines(p), 12, fillKind(p.col, rich));
    else if (p.kind === "diamond") d.diamond(a, x + w / 2, y + h / 2, w, h, twoLines(p.name, tw), 12);
    else d.node(a, x, y, w, h, p.name, p.sub, p.kind === "database" ? "DB" : "", roleKind(p, rich), 13);
  }
  for (const [zx, zy, zl] of zlab) if (zl) d.label(zx, zy, zl, C.SOFT, 11);
  for (const [lx, ly, lt, lc] of elab) d.label(lx, ly, lt, lc, 10);
  return d;
}
