// Editable PowerPoint writer (OOXML by hand, zipped with fflate).
// Each box is one group with the text that belongs to it (DB tag, 1 / N at its line ends), and the whole diagram is one outer group (v0.8.0).
//   겉 묶음: 통째로 옮기거나 글꼴 · 글자 크기를 한꺼번에 바꾼다. 그룹 해제를 한 번 하면 상자 단위 묶음이 남아, 상자를 끌 때 딸린 글과 붙은 선이 함께 온다.
//   겉 묶음을 풀지 않고 안을 끌면 PowerPoint 는 단위 묶음이 아니라 도형 하나만 옮긴다(2026-12-23 사용자가 PowerPoint 에서 확인).
// Lines with .conn become connectors glued to shapes (stCxn/endCxn); text uses theme fonts (+mn-lt/+mn-ea) and normAutofit.
import { zipSync, strToU8 } from "fflate";
import { C, NODE_COL, nodeCol, zoneCol, NODE_W, DIAMOND } from "./style.js";
const x = s => String(s).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\u{FFFE}\u{FFFF}]/gu, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const E = v => Number.isFinite(v) ? Math.round(v) : 0;
const hex = c => { const h = String(c).replace("#", "").toUpperCase(); return /^[0-9A-F]{6}$/.test(h) ? h : "808080"; };   // srgbClr 은 16진수 6자리만 받는다
const HANGUL = /[\u{3131}-\u{D7A3}]/u;
const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';

// face: 글꼴 이름을 직접 적을 때(덱에 넣기 — 덱 테마 글꼴이 그림을 잰 글꼴과 다를 수 있어서). 없으면 테마 글꼴(+mn-lt) 참조
// 연결점을 더해야 하는 상자: 기본 도형에는 연결점을 더할 수 없어 같은 모양의 사용자 도형으로 쓴다. 0~3 번은 rect 와 같은 차례(위 · 왼 · 아래 · 오른)
function portGeom(w, h, sites) {
  const W = E(w), H = E(h), P = [[0.5, 0], [0, 0.5], [0.5, 1], [1, 0.5], ...sites];
  const cxn = P.map(([x, y]) => '<a:cxn ang="' + (y === 0 ? 16200000 : y === 1 ? 5400000 : x === 0 ? 10800000 : 0) + '"><a:pos x="' + Math.round(x * W) + '" y="' + Math.round(y * H) + '"/></a:cxn>').join("");
  const to = (x, y, t = "lnTo") => "<a:" + t + '><a:pt x="' + x + '" y="' + y + '"/></a:' + t + ">";
  return '<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst>' + cxn + '</a:cxnLst><a:rect l="0" t="0" r="r" b="b"/><a:pathLst><a:path w="' + W + '" h="' + H + '">' +
    to(0, 0, "moveTo") + to(W, 0) + to(W, H) + to(0, H) + "<a:close/></a:path></a:pathLst></a:custGeom>";
}
export class Slide {
  constructor(firstId = 1, face = null) { this.id = firstId; this.sp = []; this.map = Object.create(null); this.face = face; this.media = []; }
  nid() { return ++this.id; }
  run(t, o) {
    return '<a:r><a:rPr lang="' + (HANGUL.test(t) ? "ko-KR" : "en-US") + '" sz="' + Math.min(400000, Math.max(100, Math.round(o.pt * 100) || 0)) + '" b="' + (o.bold ? 1 : 0) + '" dirty="0"><a:solidFill><a:srgbClr val="' + hex(o.color) + '"/></a:solidFill><a:latin typeface="' + (this.face ? x(this.face) : o.major ? "+mj-lt" : "+mn-lt") + '"/><a:ea typeface="' + (this.face ? x(this.face) : o.major ? "+mj-ea" : "+mn-ea") + '"/></a:rPr><a:t>' + x(t) + "</a:t></a:r>";
  }
  body(paras, o = {}) {
    const al = { middle: "ctr", start: "l", end: "r" }[o.align || "middle"];
    return '<p:txBody><a:bodyPr wrap="' + (o.nowrap ? "none" : "square") + '" lIns="' + E(o.ins || 0) + '" tIns="0" rIns="' + E(o.ins || 0) + '" bIns="0" anchor="' + (o.anchor || "ctr") + '" rtlCol="0">' + (o.fit === false ? "<a:noAutofit/>" : "<a:normAutofit/>") + "</a:bodyPr><a:lstStyle/>" +
      (paras.length ? paras.map(p => '<a:p><a:pPr algn="' + (p.align ? { middle: "ctr", start: "l", end: "r" }[p.align] : al) + '"/>' + this.run(p.t, p) + "</a:p>").join("") : "<a:p/>") + "</p:txBody>";
  }
  shape({ id, name, geom, adj, x0, y0, w, h, fill, line, lw, dash, paras, text = {}, sites, av }) {
    const i = this.nid(); if (id) this.map[id] = i;
    const fl = fill ? '<a:solidFill><a:srgbClr val="' + hex(fill) + '"/></a:solidFill>' : "<a:noFill/>";
    const ln = line ? '<a:ln w="' + E(lw) + '"><a:solidFill><a:srgbClr val="' + hex(line) + '"/></a:solidFill>' + (dash ? '<a:prstDash val="dash"/>' : "") + "</a:ln>" : "<a:ln><a:noFill/></a:ln>";
    this.sp.push('<p:sp><p:nvSpPr><p:cNvPr id="' + i + '" name="' + x(name || "Shape " + i) + '"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="' + E(x0) + '" y="' + E(y0) + '"/><a:ext cx="' + E(Math.max(w, 1)) + '" cy="' + E(Math.max(h, 1)) + '"/></a:xfrm>' + (sites ? portGeom(Math.max(w, 1), Math.max(h, 1), sites) : '<a:prstGeom prst="' + geom + '"><a:avLst>' + (adj != null ? '<a:gd name="adj" fmla="val ' + Math.round(adj * 100000) + '"/>' : "") + (av || []).map((v, k) => '<a:gd name="adj' + (k + 1) + '" fmla="val ' + Math.round(v) + '"/>').join("") + "</a:avLst></a:prstGeom>") + fl + ln + "</p:spPr>" +
      this.body(paras || [], text) + "</p:sp>");
    return i;
  }
  // tail: 시작 끝의 모양(양쪽 화살표). DrawingML 은 headEnd(시작) · tailEnd(끝) 차례로 적어야 한다
  ln(line, lw, dash, arrow, tail) { const end = (n, k) => k ? '<a:' + n + ' type="' + (/diamond/.test(k) ? "diamond" : "triangle") + '" w="med" len="med"/>' : "";
    return '<a:ln w="' + E(lw) + '"><a:solidFill><a:srgbClr val="' + hex(line) + '"/></a:solidFill>' + (dash ? '<a:prstDash val="dash"/>' : "") + end("headEnd", tail) + end("tailEnd", arrow) + "</a:ln>"; }
  group(name, fn, b) {
    // 묶음(grpSp): 안의 도형을 함께 옮긴다. 연결선은 묶음 안 도형에도 붙는다
    const at = this.sp.length; fn(); const inner = this.sp.splice(at), i = this.nid();
    this.sp.push('<p:grpSp><p:nvGrpSpPr><p:cNvPr id="' + i + '" name="' + x(name) + '"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="' + E(b[0]) + '" y="' + E(b[1]) + '"/><a:ext cx="' + E(b[2]) + '" cy="' + E(b[3]) + '"/><a:chOff x="' + E(b[0]) + '" y="' + E(b[1]) + '"/><a:chExt cx="' + E(b[2]) + '" cy="' + E(b[3]) + '"/></a:xfrm></p:grpSpPr>' + inner.join("") + "</p:grpSp>");
  }
  // 그림(PNG) 하나. 파일과 관계(rels)는 부르는 쪽(buildPptx · deck.js)이 media 를 보고 만든다
  image({ png, x0, y0, w, h }) {
    const i = this.nid(), rid = "rIdCombo" + i; this.media.push({ rid, png });
    this.sp.push('<p:pic><p:nvPicPr><p:cNvPr id="' + i + '" name="Picture ' + i + '"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="' + rid + '"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="' + E(x0) + '" y="' + E(y0) + '"/><a:ext cx="' + E(w) + '" cy="' + E(h) + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>');
  }
  freeform({ pts, line, lw, dash, arrow, tail, fill }) {
    const i = this.nid(), xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(1, Math.max(...xs) - x0), h = Math.max(1, Math.max(...ys) - y0);
    const path = pts.map((p, k) => (k ? "<a:lnTo>" : "<a:moveTo>") + '<a:pt x="' + E(p[0] - x0) + '" y="' + E(p[1] - y0) + '"/>' + (k ? "</a:lnTo>" : "</a:moveTo>")).join("");
    this.sp.push('<p:sp><p:nvSpPr><p:cNvPr id="' + i + '" name="Line ' + i + '"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="' + E(x0) + '" y="' + E(y0) + '"/><a:ext cx="' + E(w) + '" cy="' + E(h) + '"/></a:xfrm><a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/><a:pathLst><a:path w="' + E(w) + '" h="' + E(h) + '"' + (fill ? "" : ' fill="none"') + ">" + path + (fill ? "<a:close/>" : "") + "</a:path></a:pathLst></a:custGeom>" + (fill ? '<a:solidFill><a:srgbClr val="' + hex(fill) + '"/></a:solidFill><a:ln><a:noFill/></a:ln>' : "<a:noFill/>" + this.ln(line, lw, dash, arrow, tail)) + "</p:spPr></p:sp>");
  }
  connector({ a, b, sa, sb, S, E: En, orient, type, adj, line, lw, dash, arrow, tail }) {
    // vertical bent/curved connectors = horizontal preset rotated 90deg; flips chosen so path start/end land on S/E
    const i = this.nid(), dx = En[0] - S[0], dy = En[1] - S[1], cx = (S[0] + En[0]) / 2, cy = (S[1] + En[1]) / 2;
    let rot = 0, fH, fV, w, h;
    if (orient === "h" || type === "straight") { w = Math.abs(dx); h = Math.abs(dy); fH = dx < 0; fV = dy < 0; }
    else { rot = 5400000; w = Math.abs(dy); h = Math.abs(dx); fH = dy < 0; fV = dx > 0; }
    const prst = { straight: "straightConnector1", elbow: "bentConnector2", bent: "bentConnector3", curved: "curvedConnector3" }[type];
    const av = type === "bent" && adj != null && Math.abs(adj - 0.5) > 0.001 ? '<a:gd name="adj1" fmla="val ' + Math.round(adj * 100000) + '"/>' : "";
    const st = a != null && this.map[a] != null ? '<a:stCxn id="' + this.map[a] + '" idx="' + sa + '"/>' : "", en = b != null && this.map[b] != null ? '<a:endCxn id="' + this.map[b] + '" idx="' + sb + '"/>' : "";
    this.sp.push('<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="' + i + '" name="Connector ' + i + '"/><p:cNvCxnSpPr>' + st + en + '</p:cNvCxnSpPr><p:nvPr/></p:nvCxnSpPr><p:spPr><a:xfrm' + (rot ? ' rot="' + rot + '"' : "") + (fH ? ' flipH="1"' : "") + (fV ? ' flipV="1"' : "") + '><a:off x="' + E(cx - w / 2) + '" y="' + E(cy - h / 2) + '"/><a:ext cx="' + E(w) + '" cy="' + E(h) + '"/></a:xfrm><a:prstGeom prst="' + prst + '"><a:avLst>' + av + '</a:avLst></a:prstGeom><a:noFill/>' + this.ln(line, lw, dash, arrow, tail) + "</p:spPr></p:cxnSp>");
  }
  xml() { return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<p:sld ' + NS + '><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>' + this.sp.join("") + '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>'; }
}

export function drawDiagram(s, d, ox, oy, sc, tw) {
  // z-order: zones/frames, plain lines, connectors, boxes, labels/tags. Box ids are assigned before connectors reference them.
  const X = v => ox + v * sc, Y = v => oy + v * sc, L = v => v * sc, PT = px => px * sc / 12700;
  const dia = d.rich ? DIAMOND.rich : DIAMOND.plain;
  const back = [], lines = [], conns = [], boxes = [], fronts = [];
  // 상자와 딸린 글(꼬리표 tag · 선 끝의 관계 수 ends)을 한 묶음으로. 딸린 글이 없으면 도형 하나로 둔다. 선은 묶지 않고 상자에 붙인다
  const unit = (op, name, draw, tag, always) => boxes.push(() => {
    const E = op.ends || [], own = [X(op.x), Y(op.y), L(op.w), L(op.h)];
    // 연결점을 더한 상자: 보통 도형에는 연결점을 더할 수 없다 → 선 · 채움 없는 밑받침을 맨 아래에 두어 선을 붙이고, 그 위에 보통 상자(둥글기 조절점 유지)를 얹어 묶는다
    const body = op.sites ? () => { s.shape({ id: op.id, name: "Anchor " + name, geom: "rect", x0: own[0], y0: own[1], w: own[2], h: own[3], sites: op.sites }); draw(); } : draw;
    if (!E.length && !tag && !always) return op.sites ? s.group(name, body, own) : draw();
    const x0 = Math.min(op.x, ...E.map(e => e.x)), y0 = Math.min(op.y, ...E.map(e => e.y)), x1 = Math.max(op.x + op.w, ...E.map(e => e.x + e.w)), y1 = Math.max(op.y + op.h, ...E.map(e => e.y + e.h));
    // 딸린 글이 있으면 밑받침과 상자를 안쪽 묶음으로 둔다: 바깥 묶음을 한 번 풀어도 둘은 함께 움직인다
    s.group(name, () => { if (op.sites && (E.length || tag)) s.group(name + " box", body, own); else body(); if (tag) tag();
      for (const e of E) s.shape({ name: "Cardinality", geom: "rect", x0: X(e.x), y0: Y(e.y), w: L(e.w), h: L(e.h), paras: [{ t: e.t, pt: PT(e.size), bold: true, color: C.INK }], text: { fit: false, nowrap: true } });
    }, [X(x0), Y(y0), L(x1 - x0), L(y1 - y0)]);
  });
  for (const op of d.ops) {
    if (op.k === "zone") { const [f, st] = zoneCol(op.tone); const own = { x0: X(op.x), y0: Y(op.y), w: L(op.w), h: L(op.h) }, draw = () => s.shape({ id: op.sites ? null : op.id, name: "Zone", geom: "roundRect", adj: 0.03, ...own, fill: f, line: st, lw: L(1) });
      // 변의 가운데가 아닌 자리에 선이 붙은 구역(PlantUML 배치): 상자와 같이 연결점을 더한 밑받침을 두고 묶는다
      back.push(op.sites ? () => s.group("Zone", () => { s.shape({ id: op.id, name: "Anchor Zone", geom: "rect", ...own, sites: op.sites }); draw(); }, Object.values(own)) : draw); }
    else if (op.k === "frame") {
      back.push(() => s.shape({ name: "Frame", geom: "rect", x0: X(op.x), y0: Y(op.y), w: L(op.w), h: L(op.h), line: "#7F899C", lw: L(1) }));
      fronts.push(() => s.shape({ name: "Frame tab", geom: "rect", x0: X(op.x), y0: Y(op.y), w: L(op.tabW), h: L(18), fill: "#EBEDF1", paras: [{ t: op.tab, pt: PT(11), bold: true, color: C.INK }], text: { fit: false } }));
    } else if (op.k === "node") {
      const [f, st] = nodeCol(op.kind);
      const paras = [{ t: op.title, pt: PT(op.size), bold: op.bold !== false, color: C.INK }].concat(op.sub ? [{ t: op.sub, pt: PT(op.size - 3), color: C.MUTED }] : []);
      const tc = op.kind === "accent" ? C.ACC : C.SOFT, lw = op.tag ? tw(op.tag, 9) + 10 : 0;
      unit(op, op.title, () => s.shape({ id: op.sites ? null : op.id, name: op.title, geom: "roundRect", adj: 0.12, x0: X(op.x), y0: Y(op.y), w: L(op.w), h: L(op.h), fill: f, line: st, lw: L(NODE_W[op.kind] || 1.2), paras }),
        op.tag && (() => s.shape({ name: "Tag", geom: "roundRect", adj: 0.15, x0: X(op.x + 6), y0: Y(op.y + 6), w: L(lw), h: L(14), line: tc, lw: L(0.8), paras: [{ t: op.tag, pt: PT(9), color: tc }], text: { fit: false, nowrap: true } })));
    } else if (op.k === "diamond" || op.k === "oval") {
      const [f, st] = op.k === "diamond" ? dia : nodeCol(op.kind);
      unit(op, op.lines.join(" "), () => s.shape({ id: op.id, name: op.lines.join(" "), geom: op.k === "diamond" ? (op.hex ? "flowChartPreparation" : "diamond") : "roundRect", adj: op.k === "oval" ? 0.5 : null, x0: X(op.x), y0: Y(op.y), w: L(op.w), h: L(op.h), fill: f, line: st, lw: L(NODE_W[op.kind] || 1.2), paras: op.lines.map(t => ({ t, pt: PT(op.size), bold: op.bold !== false, color: C.INK })) }));
    } else if (op.k === "card") {
      const [f, st] = nodeCol(op.kind), h0 = op.seps[0] || op.h, band = op.rows.length && op.seps.length, head = band ? (f === C.WHITE ? C.EXT_T : f) : null;
      unit(op, op.title, () => {
        s.shape({ id: op.sites ? null : op.id, name: op.title, geom: "rect", x0: X(op.x), y0: Y(op.y), w: L(op.w), h: L(op.h), fill: band ? C.WHITE : f, line: st, lw: L(1.2) });
        s.shape({ fill: head, line: band ? st : null, lw: band ? L(1.2) : null, name: "Title", geom: "rect", x0: X(op.x), y0: Y(op.y), w: L(op.w), h: L(h0), paras: op.head ? op.head.map(l => ({ t: l.t, pt: PT(l.size), bold: l.main, color: l.main ? C.INK : C.MUTED })) : [{ t: op.title, pt: PT(op.size), bold: true, color: C.INK }], text: { fit: false } });
        for (const sy of op.seps) s.connector({ S: [X(op.x), Y(op.y + sy)], E: [X(op.x + op.w), Y(op.y + sy)], orient: "h", type: "straight", line: st, lw: L(0.8) });
        for (const r of op.rows) s.shape({ name: "Row", geom: "rect", x0: X(op.x + r.x), y0: Y(op.y + r.y - r.size), w: L(Math.max(10, op.w - r.x - 4)), h: L(r.size * 1.35), paras: [{ t: r.t, pt: PT(r.size), color: C.INK }], text: { align: "start", fit: false, nowrap: true } });
      }, null, true);
    } else if (op.k === "solid") {
      if (op.ring) boxes.push(() => s.group("End", () => {
        s.shape({ id: op.id, name: "End", geom: "roundRect", adj: 0.5, x0: X(op.x), y0: Y(op.y), w: L(op.w), h: L(op.h), fill: C.WHITE, line: C.INK, lw: L(1.2) });
        s.shape({ name: "End dot", geom: "roundRect", adj: 0.5, x0: X(op.x + op.w * 0.2), y0: Y(op.y + op.h * 0.2), w: L(op.w * 0.6), h: L(op.h * 0.6), fill: C.INK });
      }, [X(op.x), Y(op.y), L(op.w), L(op.h)]));
      else boxes.push(() => s.shape({ id: op.id, name: op.shape === "rect" ? "Bar" : "Start", geom: "roundRect", adj: op.shape === "rect" ? 0.2 : 0.5, x0: X(op.x), y0: Y(op.y), w: L(op.w), h: L(op.h), fill: C.INK }));
    } else if (op.k === "slice") {
      boxes.push(() => s.shape({ name: "Slice", geom: op.full ? "ellipse" : "pie", av: op.full ? null : [op.st * 60000, op.en * 60000], x0: X(op.x), y0: Y(op.y), w: L(op.w), h: L(op.h), fill: op.fill, line: op.line || null, lw: L(1.5) }));
    } else if (op.k === "key") {
      // 범례 한 줄 = 색 칸 + 글을 묶음 하나로
      boxes.push(() => s.group("Legend " + op.t, () => {
        s.shape({ name: "Key", geom: "rect", x0: X(op.x), y0: Y(op.y), w: L(op.w), h: L(op.h), fill: op.fill, line: C.SOFT, lw: L(0.8) });
        s.shape({ name: "Key text", geom: "rect", x0: X(op.tx), y0: Y(op.ty - op.size), w: L(op.tw + 8), h: L(op.size * 1.35), paras: [{ t: op.t, pt: PT(op.size), color: C.INK }], text: { align: "start", fit: false, nowrap: true } });
      }, [X(op.x), Y(Math.min(op.y, op.ty - op.size)), L(op.tx + op.tw + 8 - op.x), L(Math.max(op.h, op.size * 1.35))]));
    } else if (op.k === "image") {
      if (op.png) back.push(() => s.image({ png: op.png, x0: X(op.x), y0: Y(op.y), w: L(op.w), h: L(op.h) }));
    } else if (op.k === "poly") {
      fronts.push(() => s.freeform({ pts: op.pts.map(p => [X(p[0]), Y(p[1])]), fill: op.color }));
    } else if (op.k === "bar") {
      boxes.push(() => s.shape({ name: "Note", geom: "roundRect", adj: 0.2, x0: X(op.x), y0: Y(op.y), w: L(op.w), h: L(op.h), fill: C.EXT_T, line: C.SOFT, lw: L(0.8), paras: [{ t: op.t, pt: PT(12), color: C.INK }] }));
    } else if (op.k === "line") {
      const o = { line: op.color, lw: L(op.width), dash: op.dash, arrow: op.arrow ? (op.head || true) : false, tail: op.tail }, pts = op.pts.map(p => [X(p[0]), Y(p[1])]);
      if (op.conn) conns.push(() => s.connector({ ...op.conn, S: [X(op.conn.S[0]), Y(op.conn.S[1])], E: [X(op.conn.E[0]), Y(op.conn.E[1])], ...o }));
      else if (pts.length === 2) lines.push(() => s.connector({ S: pts[0], E: pts[1], orient: "h", type: "straight", ...o }));
      else lines.push(() => s.freeform({ pts, ...o }));
    } else if (op.k === "label") {
      const ww = (op.w || tw(op.t, op.size)) + 10, lx = { middle: op.x - ww / 2, start: op.x - 4, end: op.x - ww + 4 }[op.anchor];
      fronts.push(() => s.shape({ name: "Label", geom: "rect", x0: X(lx), y0: Y(op.y - op.size), w: L(ww), h: L(op.size * 1.35), fill: op.mask ? C.WHITE : null, paras: [{ t: op.t, pt: PT(op.size), bold: op.bold, color: op.color }], text: { align: op.anchor, fit: false, nowrap: true } }));
    }
  }
  for (const f of back) f(); for (const f of lines) f();
  const at = s.sp.length; for (const f of boxes) f();
  const boxXml = s.sp.splice(at); for (const f of conns) f(); s.sp.push(...boxXml);
  for (const f of fronts) f();
}

// 테마 색 구성도 역할 색으로 채운다: PowerPoint 색 고르기 칸에 같은 색이 나오게(외부 색표를 쓰면 그 색)
const theme = font => '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="combo-diagram"><a:themeElements><a:clrScheme name="combo"><a:dk1><a:srgbClr val="000000"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="' + hex(C.INK) + '"/></a:dk2><a:lt2><a:srgbClr val="' + hex(C.EXT_T) + '"/></a:lt2><a:accent1><a:srgbClr val="' + hex(C.LINK) + '"/></a:accent1><a:accent2><a:srgbClr val="' + hex(C.ACC) + '"/></a:accent2><a:accent3><a:srgbClr val="' + hex(NODE_COL.store[1]) + '"/></a:accent3><a:accent4><a:srgbClr val="' + hex(NODE_COL.ai[1]) + '"/></a:accent4><a:accent5><a:srgbClr val="' + hex(DIAMOND.rich[1]) + '"/></a:accent5><a:accent6><a:srgbClr val="' + hex(C.SOFT) + '"/></a:accent6><a:hlink><a:srgbClr val="' + hex(C.LINK) + '"/></a:hlink><a:folHlink><a:srgbClr val="' + hex(NODE_COL.ai[1]) + '"/></a:folHlink></a:clrScheme>' +
  '<a:fontScheme name="combo"><a:majorFont><a:latin typeface="' + x(font) + '"/><a:ea typeface="' + x(font) + '"/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="' + x(font) + '"/><a:ea typeface="' + x(font) + '"/><a:cs typeface=""/></a:minorFont></a:fontScheme>' +
  '<a:fmtScheme name="combo"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="12700"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>';
const tree = '<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree>';
const rels = list => '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + list.map(([id, t, tg]) => '<Relationship Id="' + id + '" Type="http://schemas.openxmlformats.org/' + t + '" Target="' + tg + '"/>').join("") + "</Relationships>";
const OD = "officeDocument/2006/relationships/";
export function growPt(d, minPt) {
  const fit = Math.min(885 / d.w, 432 / d.h), g = Math.max(fit, minPt);
  return Math.min(g, (55 * 72 - 72) / d.w, (55 * 72 - 108) / d.h);
}
export function buildPptx(items, o) {
  // items: [{title, d}]; o: {font, header, size, minPt, tw}
  const IN = 914400, PTE = 12700;
  let SW = 13.333, SH = 7.5, scales;
  if (o.size === "grow") {
    scales = items.map(({ d }) => growPt(d, o.minPt));
    SW = Math.max(13.333, ...items.map(({ d }, i) => d.w * scales[i] / 72 + 1.0)); SH = Math.max(7.5, ...items.map(({ d }, i) => d.h * scales[i] / 72 + 1.5));
  } else scales = items.map(({ d }) => Math.min(885 / d.w, 432 / d.h));
  const files = {}, H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  items.forEach(({ title, d }, i) => {
    const s = new Slide(), sc = scales[i] * PTE, aw = (SW - 1.0) * IN, ah = (SH - 1.5) * IN;
    const tb = (x0, y0, w, h, t, pt, bold, color, align, major) => s.shape({ name: "TextBox", geom: "rect", x0, y0, w, h, paras: [{ t, pt, bold, color, major }], text: { align, anchor: "t", fit: false } });
    if (o.header) tb(0.5 * IN, 0.22 * IN, (SW - 1.3) * IN, 0.3 * IN, o.header, 11, false, C.MUTED, "start");
    if (title) tb(0.5 * IN, 0.45 * IN, (SW - 1.0) * IN, 0.6 * IN, title, 24, true, C.INK, "start", true);
    const ox = 0.5 * IN + (aw - d.w * sc) / 2, oy = 1.2 * IN + (ah - d.h * sc) / 2;
    s.group("combo: " + (title || "diagram"), () => drawDiagram(s, d, ox, oy, sc, o.tw), [ox, oy, d.w * sc, d.h * sc]);
    tb((SW - 1.13) * IN, (SH - 0.45) * IN, 0.9 * IN, 0.35 * IN, String(i + 1), 11, false, C.MUTED, "end");
    files["ppt/slides/slide" + (i + 1) + ".xml"] = s.xml();
    files["ppt/slides/_rels/slide" + (i + 1) + ".xml.rels"] = rels([["rId1", OD + "slideLayout", "../slideLayouts/slideLayout1.xml"], ...s.media.map((m, k) => [m.rid, OD + "image", "../media/combo" + (i + 1) + "_" + (k + 1) + ".png"])]);
    s.media.forEach((m, k) => { files["ppt/media/combo" + (i + 1) + "_" + (k + 1) + ".png"] = m.png; });
  });
  const n = items.length, ct = t => "application/vnd.openxmlformats-officedocument." + t + "+xml";
  files["[Content_Types].xml"] = H + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' + (Object.keys(files).some(k => k.endsWith(".png")) ? '<Default Extension="png" ContentType="image/png"/>' : "") +
    [["/ppt/presentation.xml", ct("presentationml.presentation.main")], ["/ppt/slideMasters/slideMaster1.xml", ct("presentationml.slideMaster")], ["/ppt/slideLayouts/slideLayout1.xml", ct("presentationml.slideLayout")], ["/ppt/theme/theme1.xml", ct("theme")], ["/docProps/core.xml", "application/vnd.openxmlformats-package.core-properties+xml"], ["/docProps/app.xml", ct("extended-properties")], ...[...Array(n)].map((_, i) => ["/ppt/slides/slide" + (i + 1) + ".xml", ct("presentationml.slide")])]
      .map(([p, c]) => '<Override PartName="' + p + '" ContentType="' + c + '"/>').join("") + "</Types>";
  files["_rels/.rels"] = rels([["rId1", OD + "officeDocument", "ppt/presentation.xml"], ["rId2", "package/2006/relationships/metadata/core-properties", "docProps/core.xml"], ["rId3", OD + "extended-properties", "docProps/app.xml"]]);
  files["docProps/core.xml"] = H + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>combo-diagram</dc:title></cp:coreProperties>';
  files["docProps/app.xml"] = H + '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>combo-diagram</Application><Slides>' + n + "</Slides></Properties>";
  files["ppt/presentation.xml"] = H + "<p:presentation " + NS + '><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>' + [...Array(n)].map((_, i) => '<p:sldId id="' + (256 + i) + '" r:id="rId' + (i + 3) + '"/>').join("") +
    '</p:sldIdLst><p:sldSz cx="' + E(SW * IN) + '" cy="' + E(SH * IN) + '"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>';
  files["ppt/_rels/presentation.xml.rels"] = rels([["rId1", OD + "slideMaster", "slideMasters/slideMaster1.xml"], ["rId2", OD + "theme", "theme/theme1.xml"], ...[...Array(n)].map((_, i) => ["rId" + (i + 3), OD + "slide", "slides/slide" + (i + 1) + ".xml"])]);
  files["ppt/slideMasters/slideMaster1.xml"] = H + "<p:sldMaster " + NS + '><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>' + tree + '</p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>';
  files["ppt/slideMasters/_rels/slideMaster1.xml.rels"] = rels([["rId1", OD + "slideLayout", "../slideLayouts/slideLayout1.xml"], ["rId2", OD + "theme", "../theme/theme1.xml"]]);
  files["ppt/slideLayouts/slideLayout1.xml"] = H + "<p:sldLayout " + NS + ' type="blank" preserve="1"><p:cSld name="Blank">' + tree + "</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>";
  files["ppt/slideLayouts/_rels/slideLayout1.xml.rels"] = rels([["rId1", OD + "slideMaster", "../slideMasters/slideMaster1.xml"]]);
  files["ppt/theme/theme1.xml"] = theme(o.font);
  const z = {}; for (const [k, v] of Object.entries(files)) z[k] = typeof v === "string" ? strToU8(v) : v;
  return { bytes: zipSync(z, { level: 6 }), slide: [SW, SH], scales };
}
