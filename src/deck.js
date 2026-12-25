// 구조에서의 위치: index.js 가 부른다(옵션 deck). 이미 있는 pptx 를 열어 쪽의 「그림 자리」를 찾고, 그 자리 크기에 맞춰 combo 도형을 그려 넣는다(2026-12-19).
// 다른 부분(마스터 · 레이아웃 · 테마 · 다른 쪽)은 바이트 그대로 둔다. 바뀌는 파일은 그림을 넣은 쪽 xml 뿐이다.
// 그림 자리 찾기(앞에서부터): 이름이 같음 → 「diagram:<자리>」 → 「<자리>-slot …」(slide-master structured 내보내기) → 숫자면 자리표시자 idx.
//   쪽에 없으면 그 쪽 레이아웃의 같은 이름 자리표시자 크기를 쓴다. 자리 도형은 지우고(숨김이면 둔다) 그 자리에 묶음(grpSp)을 넣는다. 묶음 안에는 상자마다 단위 묶음이 있다(pptx.js).
import { unzipSync, zipSync, strFromU8, strToU8 } from "fflate";
import path from "path";
import { Slide, drawDiagram } from "./pptx.js";

const attr = (s, k) => (new RegExp("\\b" + k + '="([^"]*)"').exec(s) || [])[1];
const unx = s => String(s).replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const rel = (dir, t) => path.posix.normalize(path.posix.join(dir, t));

export function openDeck(bytes) {
  const files = unzipSync(bytes), txt = p => files[p] ? strFromU8(files[p]) : "";
  const pres = txt("ppt/presentation.xml"), prels = txt("ppt/_rels/presentation.xml.rels");
  const target = id => attr((new RegExp('<Relationship[^>]*Id="' + id + '"[^>]*>').exec(prels) || [""])[0], "Target");
  const slides = [...pres.matchAll(/<p:sldId [^>]*r:id="([^"]+)"/g)].map(m => rel("ppt", target(m[1])));
  // 테마 글꼴(본문): 덱에 넣을 때 기본 글꼴 후보
  // 테마: 첫 슬라이드 마스터의 rels 가 가리키는 파일(이름이 theme1.xml 이 아닐 수 있다, 피클 #9 의견)
  const mId = (/<p:sldMasterId [^>]*r:id="([^"]+)"/.exec(pres) || [])[1], mPath = mId ? rel("ppt", target(mId)) : "";
  const mRels = mPath ? txt(mPath.replace(/([^/]+)$/, "_rels/$1.rels")) : "", tRel = (/<Relationship[^>]*\/theme"[^>]*>/.exec(mRels) || [""])[0];
  const themePath = tRel ? rel(path.posix.dirname(mPath), attr(tRel, "Target")) : "ppt/theme/theme1.xml";
  const theme = txt(themePath), minor = (/<a:minorFont>([\s\S]*?)<\/a:minorFont>/.exec(theme) || [])[1] || "";
  return { files, txt, slides, themeFont: { latin: attr((/<a:latin [^>]*>/.exec(minor) || [""])[0], "typeface") || "", ea: attr((/<a:ea [^>]*>/.exec(minor) || [""])[0], "typeface") || "" } };
}

// 맨 위(spTree 바로 아래) 도형들: [{start, end, xml, name, hidden, ph, tag}]
function topShapes(xml) {
  const a = xml.indexOf("<p:spTree>"), b = xml.lastIndexOf("</p:spTree>"); if (a < 0 || b < 0) return [];
  const out = [], re = /<(p:sp|p:grpSp|p:pic|p:graphicFrame|p:cxnSp|mc:AlternateContent)[\s>]/g; re.lastIndex = a;  // 뿌리의 <p:nvGrpSpPr> · <p:grpSpPr> 는 아래 꼴과 맞지 않는다
  let m;
  while ((m = re.exec(xml)) && m.index < b) {
    const tag = m[1]; let depth = 0, i = m.index, end = -1; const open = new RegExp("<" + tag + "[\\s>]|</" + tag + ">", "g"); open.lastIndex = i;
    let t; while ((t = open.exec(xml))) { if (t[0][1] === "/") { if (--depth === 0) { end = t.index + t[0].length; break; } } else depth++; }
    if (end < 0) break;
    const el = xml.slice(m.index, end), c = (/<p:cNvPr [^>]*>/.exec(el) || [""])[0], ph = (/<p:ph\b[^>]*>/.exec(el) || [""])[0];
    out.push({ start: m.index, end, xml: el, tag, name: unx(attr(c, "name") || ""), hidden: attr(c, "hidden") === "1", ph: ph ? { type: attr(ph, "type") || "obj", idx: attr(ph, "idx") || "0" } : null });
    re.lastIndex = end;
  }
  return out;
}
function boxOf(el) {
  // 첫 xfrm 의 off · ext (EMU). 없으면 null(자리표시자가 레이아웃 크기를 물려받는 경우)
  const xf = /<(?:a|p):xfrm\b[^>]*>([\s\S]*?)<\/(?:a|p):xfrm>/.exec(el); if (!xf) return null;
  const off = /<a:off [^>]*>/.exec(xf[1]), ext = /<a:ext [^>]*>/.exec(xf[1]); if (!off || !ext) return null;
  return [+attr(off[0], "x"), +attr(off[0], "y"), +attr(ext[0], "cx"), +attr(ext[0], "cy")];
}
const matches = (name, slot) => { const n = name.toLowerCase(), s = String(slot).toLowerCase(); return n === s || n === "diagram:" + s || n === s + "-slot" || n.startsWith(s + "-slot "); };

export function findSlot(deck, slideNo, slot) {
  // → { slidePath, xml, target(맨 위 도형 또는 null), box, how } 또는 { error }
  const slidePath = deck.slides[slideNo - 1]; if (!slidePath) return { error: "slide " + slideNo + " not found (the deck has " + deck.slides.length + ")" };
  const xml = deck.txt(slidePath), shapes = topShapes(xml);
  const srels = deck.txt(slidePath.replace(/slides\/(slide\d+\.xml)$/, "slides/_rels/$1.rels"));
  const layPath = rel(path.posix.dirname(slidePath), attr((/<Relationship[^>]*slideLayout"[^>]*>|<Relationship[^>]*Target="[^"]*slideLayout[^"]*"[^>]*>/.exec(srels) || [""])[0], "Target") || "");
  const layShapes = deck.files[layPath] ? topShapes(deck.txt(layPath)) : [];
  // 레이아웃의 마스터: 레이아웃 자리표시자에도 크기가 없으면 마스터에서 물려받는다(피클 #9 의견)
  const lrels = deck.txt(layPath.replace(/([^/]+)$/, "_rels/$1.rels")), mrel = (/<Relationship[^>]*\/slideMaster"[^>]*>/.exec(lrels) || [""])[0];
  const masShapes = mrel ? topShapes(deck.txt(rel(path.posix.dirname(layPath), attr(mrel, "Target")))) : [];
  const same = (s, ph) => s.ph && ph && (ph.idx !== "0" ? s.ph.idx === ph.idx : s.ph.type === ph.type);
  const phBox = ph => { const l = layShapes.find(s => same(s, ph)), m = masShapes.find(s => same(s, ph)); return (l && boxOf(l.xml)) || (m && boxOf(m.xml)) || null; };
  let t = shapes.find(s => matches(s.name, slot)) || (/^\d+$/.test(String(slot)) ? shapes.find(s => s.ph && s.ph.idx === String(slot)) : null);
  if (t) {
    const box = boxOf(t.xml) || (t.ph && phBox(t.ph));
    if (!box) return { error: "slide " + slideNo + ": '" + t.name + "' has no size (no xfrm on the slide, its layout or master)" };
    return { slidePath, xml, target: t, box, how: "'" + t.name + "'" + (t.hidden ? " (hidden, kept)" : " (replaced)") };
  }
  const l = layShapes.find(s => matches(s.name, slot)) || (/^\d+$/.test(String(slot)) ? layShapes.find(s => s.ph && s.ph.idx === String(slot)) : null);
  const lb = l && (boxOf(l.xml) || (l.ph && phBox(l.ph)));
  if (lb) return { slidePath, xml, target: null, box: lb, how: "layout placeholder '" + l.name + "'" };
  const names = [...shapes.map(s => s.name), ...layShapes.filter(s => s.ph).map(s => s.name + " (layout)")].filter(Boolean);
  return { error: "slide " + slideNo + ": no shape named '" + slot + "', 'diagram:" + slot + "' or '" + slot + "-slot …'. Shapes: " + names.slice(0, 12).join(", ") };
}

// pptx 에 실제로 그리는 글자 크기(px) 전부: 노드 보조 글자(size-3) · 카드 행 · 꼬리표(9) · 프레임 탭(11) · 메모(12) 포함(피클 #9 의견, pptx.js drawDiagram 과 같게)
export function textSizes(d) {
  const out = [];
  for (const op of d.ops) {
    if (op.k === "node") { out.push(op.size); if (op.sub) out.push(op.size - 3); if (op.tag) out.push(9); }
    else if (op.k === "card") { out.push(...(op.head ? op.head.map(l => l.size) : [op.size]), ...op.rows.map(r => r.size)); }
    else if (op.k === "frame") out.push(11);
    else if (op.k === "bar") out.push(12);
    else if (op.size > 0) out.push(op.size);
    for (const e of op.ends || []) out.push(e.size);
  }
  return out.filter(v => v > 0);
}

export function placeDiagram(deck, spot, item, o) {
  // spot: findSlot 결과, item: {name, d}, o: {tw, face, minPt, maxPt} → 그린 크기 · 경고. deck.files 의 쪽 xml 을 바꾼다
  const [bx, by, bw, bh] = spot.box, d = item.d, warn = [];
  let sc = Math.min(bw / d.w, bh / d.h);   // EMU / px
  const sizes = textSizes(d), big = sizes.length ? Math.max(...sizes) : 0, small = sizes.length ? Math.min(...sizes) : 0;
  if (o.maxPt && big && big * sc / 12700 > o.maxPt) sc = o.maxPt * 12700 / big;   // 덱의 그림 글자 크기보다 크게 그리지 않는다
  if (small && small * sc / 12700 < (o.minPt || 7)) warn.push("small text: " + (small * sc / 12700).toFixed(1) + " pt in this slot (< " + (o.minPt || 7) + " pt) - use a bigger slot, split the diagram or shorten text");
  const ids = [...spot.xml.matchAll(/<p:cNvPr [^>]*\bid="(\d+)"/g)].map(m => +m[1]);
  const s = new Slide(Math.max(1, ...ids), o.face || null), gw = d.w * sc, gh = d.h * sc, ox = bx + (bw - gw) / 2, oy = by + (bh - gh) / 2;
  s.group("combo: " + item.name, () => drawDiagram(s, d, ox, oy, sc, o.tw), [ox, oy, gw, gh]);
  const t = spot.target, xml = spot.xml;
  const out = t && !t.hidden ? xml.slice(0, t.start) + s.sp.join("") + xml.slice(t.end) : t ? xml.slice(0, t.end) + s.sp.join("") + xml.slice(t.end) : xml.replace(/<\/p:spTree>(?![\s\S]*<\/p:spTree>)/, () => s.sp.join("") + "</p:spTree>");
  deck.files[spot.slidePath] = strToU8(out);
  // 그림 그대로 넣은 SVG: 그림 파일 · 그 쪽의 관계 · 파일 종류 목록에 한 줄씩 더한다
  if (s.media.length) {
    const rp = spot.slidePath.replace(/([^/]+)$/, "_rels/$1.rels"), base = path.posix.basename(spot.slidePath, ".xml"); let rx = deck.txt(rp) || '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>';
    for (const m of s.media) { const f = "combo_" + base + "_" + m.rid + ".png"; deck.files["ppt/media/" + f] = m.png; rx = rx.replace("</Relationships>", '<Relationship Id="' + m.rid + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/' + f + '"/></Relationships>'); }
    deck.files[rp] = strToU8(rx); const ct = deck.txt("[Content_Types].xml"); if (!/Extension="png"/i.test(ct)) deck.files["[Content_Types].xml"] = strToU8(ct.replace(/<Types[^>]*>/, t => t + '<Default Extension="png" ContentType="image/png"/>'));
  }
  return { pt: [small * sc / 12700, big * sc / 12700], size: [gw / 914400, gh / 914400], warn };
}

export function saveDeck(deck) { return zipSync(deck.files, { level: 6 }); }
