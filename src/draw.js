// 구조에서의 위치: layout.js 가 그림 요소(ops)를 쌓고, svg() 는 미리보기 SVG, pptx.js 는 같은 ops 로 고칠 수 있는 도형을 만든다.
// 연결선(conn)은 PowerPoint 연결선과 같은 모양(곧은 선 · 꺾인 선 · S자 곡선)으로 그려 SVG 와 pptx 가 같게 보인다(2026-12-19).
import { C, nodeCol, zoneCol, NODE_W, DIAMOND } from "./style.js";
const esc = s => String(s).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\u{FFFE}\u{FFFF}]/gu, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const f2 = v => Math.round(v * 100) / 100;
// 연결점 좌표: 0 위 · 1 왼쪽 · 2 아래 · 3 오른쪽 (PowerPoint 사각형 · 마름모의 연결점 순서)
// b.at[i] 가 있으면 그 변의 가운데 대신 그 비율 자리에 붙인다(다른 도구의 SVG 에서 한 변에 선이 여럿 닿을 때)
export const site = (b, i) => { const t = b.at?.[i] ?? 0.5; return [[b.x + b.w * t, b.y], [b.x, b.y + b.h * t], [b.x + b.w * t, b.y + b.h], [b.x + b.w, b.y + b.h * t]][i]; };
export function connPoints(S, E, orient, type, n = 12, adj = 0.5) {
  // 연결선 모양을 점 목록으로(겹침 검사 · 글 위치용). orient: 'h' 가로로 나가는 선, 'v' 세로로 나가는 선
  if (type === "straight") return [S, E];
  const sw = ([x, y]) => orient === "h" ? [x, y] : [y, x];
  const [sx, sy] = sw(S), [ex, ey] = sw(E), mx = (sx + ex) / 2, my = (sy + ey) / 2, h = ey - sy;
  let pts;
  if (type === "bent") { const bx = sx + (ex - sx) * (adj ?? 0.5); pts = [[sx, sy], [bx, sy], [bx, ey], [ex, ey]]; }
  else if (type === "elbow") pts = [[sx, sy], [ex, sy], [ex, ey]];
  else {
    const x1 = (sx + mx) / 2, x3 = (ex + mx) / 2, cub = (p0, p1, p2, p3) => [...Array(n)].map((_, k) => { const t = (k + 1) / n, a = (1 - t) ** 3, b = 3 * (1 - t) ** 2 * t, c = 3 * (1 - t) * t * t, d = t ** 3; return [a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]]; });
    pts = [[sx, sy], ...cub([sx, sy], [x1, sy], [mx, sy + h / 4], [mx, my]), ...cub([mx, my], [mx, sy + 3 * h / 4], [x3, ey], [ex, ey])];
  }
  return pts.map(sw);
}
export class D {
  constructor(w, h, rich) { this.w = w; this.h = h; this.rich = rich; this.ops = []; }
  zone(x, y, w, h, label, tone, id = null) { this.ops.push({ k: "zone", x, y, w, h, label, tone, id }); }
  node(id, x, y, w, h, title, sub = "", tag = "", kind = "", size = 15, bold = true) { this.ops.push({ k: "node", id, x, y, w, h, title, sub, tag, kind, size, bold }); }
  diamond(id, cx, cy, w, h, lines, size = 13, bold = true) { this.ops.push({ k: "diamond", id, x: cx - w / 2, y: cy - h / 2, w, h, lines, size, bold }); }
  oval(id, x, y, w, h, lines, size = 13, kind = "", bold = true) { this.ops.push({ k: "oval", id, x, y, w, h, lines, size, kind, bold }); }
  // PlantUML SVG 가져오기용: 칸 나뉜 상자(class · ERD), 검은 점 · 막대(시작 · 끝 · fork), 채운 작은 다각형(선 중간 화살촉)
  card(id, x, y, w, h, title, rows, seps, kind = "", size = 13, head = null) { this.ops.push({ k: "card", id, x, y, w, h, title, rows, seps, kind, size, head }); }
  solid(id, x, y, w, h, shape = "oval", ring = false) { this.ops.push({ k: "solid", id, x, y, w, h, shape, ring }); }
  poly(pts, color = C.MUTED) { this.ops.push({ k: "poly", pts, color }); }
  line(pts, color = C.MUTED, o = {}) { this.ops.push({ k: "line", pts, color, dash: !!o.dash, arrow: o.arrow !== false, head: o.head || null, tail: o.tail || null, width: o.width || 1.3, conn: o.conn || null }); }
  label(x, y, t, color = C.MUTED, size = 11, anchor = "middle", mask = true, bold = false) { this.ops.push({ k: "label", x, y, t, color, size, anchor, mask, bold }); }
  frame(x, y, w, h, tab, tabW = 40) { this.ops.push({ k: "frame", x, y, w, h, tab, tabW }); }
  bar(x, y, w, h, t) { this.ops.push({ k: "bar", x, y, w, h, t }); }
  svg(font, tw) {
    const F = esc(font); const o = ['<svg viewBox="0 0 ' + f2(this.w) + " " + f2(this.h) + '" xmlns="http://www.w3.org/2000/svg">',
      "<defs>" + [C.MUTED, C.ACC, C.LINK, C.INK].map(c => '<marker id="a' + c.slice(1) + '" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto"><polygon points="0 0, 8 3, 0 6" fill="' + c + '"/></marker>').join("") +
        (this.ops.some(op => op.head && op.head !== "tri") ? ['<marker id="otri" markerWidth="12" markerHeight="10" refX="11" refY="5" orient="auto"><polygon points="1 1, 11 5, 1 9" fill="#FFFFFF" stroke="' + C.MUTED + '"/></marker>', '<marker id="diamond" markerWidth="14" markerHeight="8" refX="13" refY="4" orient="auto"><polygon points="1 4, 7 1, 13 4, 7 7" fill="' + C.MUTED + '"/></marker>', '<marker id="odiamond" markerWidth="14" markerHeight="8" refX="13" refY="4" orient="auto"><polygon points="1 4, 7 1, 13 4, 7 7" fill="#FFFFFF" stroke="' + C.MUTED + '"/></marker>'].join("") : "") +
        // 시작 끝의 모양(양쪽 화살표, v0.9.2): 끝 쪽 모양을 좌우로 뒤집은 것. 쓰는 그림에만 넣는다
        (this.ops.some(op => op.tail) ? [C.MUTED, C.ACC, C.LINK, C.INK].map(c => '<marker id="s' + c.slice(1) + '" markerWidth="8" markerHeight="6" refX="1" refY="3" orient="auto"><polygon points="8 0, 0 3, 8 6" fill="' + c + '"/></marker>').join("") + '<marker id="sotri" markerWidth="12" markerHeight="10" refX="1" refY="5" orient="auto"><polygon points="11 1, 1 5, 11 9" fill="#FFFFFF" stroke="' + C.MUTED + '"/></marker>' +
          [["sdiamond", C.MUTED + '"'], ["sodiamond", '#FFFFFF" stroke="' + C.MUTED + '"']].map(([id, f]) => '<marker id="' + id + '" markerWidth="14" markerHeight="8" refX="1" refY="4" orient="auto"><polygon points="1 4, 7 1, 13 4, 7 7" fill="' + f + '/></marker>').join("") : "") + "</defs>",
      '<rect width="100%" height="100%" fill="' + C.WHITE + '"/>'];
    const T = (x, y, t, fill, size, extra = "") => '<text x="' + f2(x) + '" y="' + f2(y) + '" fill="' + fill + '" font-size="' + size + '" font-family="' + F + '" ' + extra + ">" + esc(t) + "</text>";
    const dia = this.rich ? DIAMOND.rich : DIAMOND.plain;
    for (const op of this.ops) {
      const { x, y, w, h } = op;
      if (op.k === "zone") { const [zf, zs] = zoneCol(op.tone); o.push('<rect x="' + f2(x) + '" y="' + f2(y) + '" width="' + f2(w) + '" height="' + f2(h) + '" rx="8" fill="' + zf + '" stroke="' + zs + '" stroke-width="1"/>'); }
      else if (op.k === "node") {
        const [fill, st] = nodeCol(op.kind);
        o.push('<rect x="' + f2(x) + '" y="' + f2(y) + '" width="' + f2(w) + '" height="' + f2(h) + '" rx="6" fill="' + fill + '" stroke="' + st + '" stroke-width="' + (NODE_W[op.kind] || 1.2) + '"/>');
        if (op.tag) { const tc = op.kind === "accent" ? C.ACC : C.SOFT, lw = tw(op.tag, 9) + 10;
          o.push('<rect x="' + f2(x + 6) + '" y="' + f2(y + 6) + '" width="' + f2(lw) + '" height="14" rx="2" fill="none" stroke="' + tc + '" stroke-width="0.8"/>' + T(x + 6 + lw / 2, y + 17, op.tag, tc, 9, 'text-anchor="middle"')); }
        const cy = y + h / 2 + (op.sub ? -2 : op.size * 0.35);
        o.push(T(x + w / 2, cy, op.title, C.INK, op.size, (op.bold === false ? "" : 'font-weight="700" ') + 'text-anchor="middle"'));
        if (op.sub) o.push(T(x + w / 2, y + h / 2 + op.size * 0.9 + 2, op.sub, C.MUTED, op.size - 3, 'text-anchor="middle"'));
      } else if (op.k === "diamond" || op.k === "oval") {
        if (op.k === "diamond") o.push('<polygon points="' + (op.hex ? [[x + h / 2, y], [x + w - h / 2, y], [x + w, y + h / 2], [x + w - h / 2, y + h], [x + h / 2, y + h], [x, y + h / 2]] : [[x + w / 2, y], [x + w, y + h / 2], [x + w / 2, y + h], [x, y + h / 2]]).map(p => p.map(f2).join(",")).join(" ") + '" fill="' + dia[0] + '" stroke="' + dia[1] + '" stroke-width="1.2"/>');
        else { const [of, os] = nodeCol(op.kind); o.push('<rect x="' + f2(x) + '" y="' + f2(y) + '" width="' + f2(w) + '" height="' + f2(h) + '" rx="' + f2(h / 2) + '" fill="' + of + '" stroke="' + os + '" stroke-width="' + (NODE_W[op.kind] || 1.2) + '"/>'); }
        const n = op.lines.length; op.lines.forEach((l, i) => o.push(T(x + w / 2, y + h / 2 + (i - (n - 1) / 2) * op.size * 1.25 + op.size * 0.35, l, C.INK, op.size, (op.bold === false ? "" : 'font-weight="700" ') + 'text-anchor="middle"')));
      } else if (op.k === "line") {
        const p = op.conn ? connPoints(op.conn.S, op.conn.E, op.conn.orient, op.conn.type, 12, op.conn.adj) : op.pts, d = "M " + p.map(q => q.map(f2).join(",")).join(" L ");
        o.push('<path d="' + d + '" fill="none" stroke="' + op.color + '" stroke-width="' + op.width + '"' + (op.dash ? ' stroke-dasharray="5,4"' : "") + (op.tail ? ' marker-start="url(#s' + (op.tail !== "tri" ? op.tail : op.color.slice(1)) + ')"' : "") + (op.arrow ? ' marker-end="url(#' + (op.head && op.head !== "tri" ? op.head : "a" + op.color.slice(1)) + ')"' : "") + "/>");
      } else if (op.k === "label") {
        const ww = (op.w || tw(op.t, op.size)) + 8, lx = { middle: op.x - ww / 2, start: op.x - 4, end: op.x - ww + 4 }[op.anchor];
        if (op.mask) o.push('<rect x="' + f2(lx) + '" y="' + f2(op.y - op.size) + '" width="' + f2(ww) + '" height="' + f2(op.size * 1.35) + '" fill="' + C.WHITE + '"/>');
        o.push(T(op.x, op.y, op.t, op.color, op.size, (op.bold ? 'font-weight="700" ' : "") + 'text-anchor="' + op.anchor + '"'));
      } else if (op.k === "card") {
        const [fill, st] = nodeCol(op.kind), band = op.rows.length && op.seps.length;   // 칸이 있는 상자는 제목칸에만 색을 넣는다
        o.push('<rect x="' + f2(x) + '" y="' + f2(y) + '" width="' + f2(w) + '" height="' + f2(h) + '" rx="4" fill="' + (band ? C.WHITE : fill) + '" stroke="' + st + '" stroke-width="1.2"/>');
        if (band) o.push('<path d="M ' + f2(x) + "," + f2(y + op.seps[0]) + " V " + f2(y + 4) + " Q " + f2(x) + "," + f2(y) + " " + f2(x + 4) + "," + f2(y) + " H " + f2(x + w - 4) + " Q " + f2(x + w) + "," + f2(y) + " " + f2(x + w) + "," + f2(y + 4) + " V " + f2(y + op.seps[0]) + ' Z" fill="' + (fill === C.WHITE ? C.EXT_T : fill) + '" stroke="' + st + '" stroke-width="1.2"/>');
        for (const sy of op.seps) o.push('<line x1="' + f2(x) + '" y1="' + f2(y + sy) + '" x2="' + f2(x + w) + '" y2="' + f2(y + sy) + '" stroke="' + st + '" stroke-width="0.8"/>');
        if (op.head) for (const l of op.head) o.push(T(x + w / 2, y + l.y, l.t, l.main ? C.INK : C.MUTED, l.size, (l.main ? 'font-weight="700" ' : "") + 'text-anchor="middle"'));
        else o.push(T(x + w / 2, y + (op.seps[0] || h) / 2 + op.size * 0.35, op.title, C.INK, op.size, 'font-weight="700" text-anchor="middle"'));
        for (const r of op.rows) o.push(T(x + r.x, y + r.y, r.t, C.INK, r.size));
      } else if (op.k === "solid") {
        if (op.shape === "rect") o.push('<rect x="' + f2(x) + '" y="' + f2(y) + '" width="' + f2(w) + '" height="' + f2(h) + '" rx="2" fill="' + C.INK + '"/>');
        else { o.push('<ellipse cx="' + f2(x + w / 2) + '" cy="' + f2(y + h / 2) + '" rx="' + f2(w / 2) + '" ry="' + f2(h / 2) + '" fill="' + (op.ring ? C.WHITE : C.INK) + '" stroke="' + C.INK + '" stroke-width="1.2"/>');
          if (op.ring) o.push('<ellipse cx="' + f2(x + w / 2) + '" cy="' + f2(y + h / 2) + '" rx="' + f2(w * 0.3) + '" ry="' + f2(h * 0.3) + '" fill="' + C.INK + '"/>'); }
      } else if (op.k === "image") {
        // 도형으로 읽지 못한 SVG(svg-import.js): 원본을 그림 그대로 넣는다. <image> 안의 SVG 는 스크립트 · 바깥 파일을 불러오지 않는다
        o.push('<image x="' + f2(x) + '" y="' + f2(y) + '" width="' + f2(w) + '" height="' + f2(h) + '" href="data:image/svg+xml;base64,' + Buffer.from(op.src, "utf8").toString("base64") + '"/>');
      } else if (op.k === "slice") {
        const r = w / 2, p = a => [x + r + r * Math.cos(a * Math.PI / 180), y + r + r * Math.sin(a * Math.PI / 180)].map(f2).join(",");
        if (op.full) o.push('<circle cx="' + f2(x + r) + '" cy="' + f2(y + r) + '" r="' + f2(r) + '" fill="' + op.fill + '"' + (op.line ? ' stroke="' + op.line + '" stroke-width="1.5"' : "") + "/>");
        else o.push('<path d="M ' + f2(x + r) + "," + f2(y + r) + " L " + p(op.st) + " A " + f2(r) + " " + f2(r) + " 0 " + ((op.en - op.st + 360) % 360 > 180 ? 1 : 0) + " 1 " + p(op.en) + ' Z" fill="' + op.fill + '"' + (op.line ? ' stroke="' + op.line + '" stroke-width="1.5"' : "") + "/>");
      } else if (op.k === "key") {
        o.push('<rect x="' + f2(x) + '" y="' + f2(y) + '" width="' + f2(w) + '" height="' + f2(h) + '" fill="' + op.fill + '" stroke="' + C.SOFT + '" stroke-width="0.8"/>' + T(op.tx, op.ty, op.t, C.INK, op.size));
      } else if (op.k === "poly") {
        o.push('<polygon points="' + op.pts.map(p => p.map(f2).join(",")).join(" ") + '" fill="' + op.color + '"/>');
      } else if (op.k === "frame") {
        o.push('<rect x="' + f2(x) + '" y="' + f2(y) + '" width="' + f2(w) + '" height="' + f2(h) + '" rx="4" fill="none" stroke="' + C.INK + '" stroke-opacity="0.45" stroke-width="1"/>');
        o.push('<rect x="' + f2(x) + '" y="' + f2(y) + '" width="' + f2(op.tabW) + '" height="18" fill="' + C.INK + '" fill-opacity="0.08"/>' + T(x + op.tabW / 2, y + 13, op.tab, C.INK, 11, 'font-weight="700" text-anchor="middle"'));
      } else if (op.k === "bar") {
        o.push('<rect x="' + f2(x) + '" y="' + f2(y) + '" width="' + f2(w) + '" height="' + f2(h) + '" rx="4" fill="' + C.EXT_T + '" stroke="' + C.SOFT + '" stroke-width="0.8"/>' + T(x + w / 2, y + h / 2 + 4, op.t, C.INK, 12, 'text-anchor="middle"'));
      }
    }
    // 선 끝의 관계 수(1 · N · 0..1): 상자에 딸린 글이라 상자 op 에 담겨 온다(plantuml-svg.js)
    for (const op of this.ops) for (const e of op.ends || []) o.push(T(e.x + e.w / 2, e.y + e.h / 2 + e.size * 0.35, e.t, C.INK, e.size, 'font-weight="700" text-anchor="middle"'));
    o.push("</svg>"); return o.join("\n");
  }
}
