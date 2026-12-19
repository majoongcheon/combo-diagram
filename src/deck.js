// 구조에서의 위치: index.js 가 부른다(옵션 deck). 이미 있는 pptx 를 열어 쪽의 「그림 자리」를 찾고, 그 자리 크기에 맞춰 combo 도형을 그려 넣는다(2026-12-19).
// 다른 부분(마스터 · 레이아웃 · 테마 · 다른 쪽)은 바이트 그대로 둔다. 바뀌는 파일은 그림을 넣은 쪽 xml 뿐이다.
// 그림 자리 찾기(앞에서부터): 이름이 같음 → 「diagram:<자리>」 → 「<자리>-slot …」(slide-master structured 내보내기) → 숫자면 자리표시자 idx.
//   쪽에 없으면 그 쪽 레이아웃의 같은 이름 자리표시자 크기를 쓴다. 자리 도형은 지우고(숨김이면 둔다) 그 자리에 묶음(grpSp)을 넣는다.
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
  const theme = txt("ppt/theme/theme1.xml"), minor = (/<a:minorFont>([\s\S]*?)<\/a:minorFont>/.exec(theme) || [])[1] || "";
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
  const byPh = ph => layShapes.find(s => s.ph && ph && s.ph.idx === ph.idx && (ph.idx !== "0" || s.ph.type === ph.type));
  let t = shapes.find(s => matches(s.name, slot)) || (/^\d+$/.test(String(slot)) ? shapes.find(s => s.ph && s.ph.idx === String(slot)) : null);
  if (t) {
    const box = boxOf(t.xml) || (t.ph && byPh(t.ph) && boxOf(byPh(t.ph).xml));
    if (!box) return { error: "slide " + slideNo + ": '" + t.name + "' has no size (no xfrm on the slide or its layout)" };
    return { slidePath, xml, target: t, box, how: "'" + t.name + "'" + (t.hidden ? " (hidden, kept)" : " (replaced)") };
  }
  const l = layShapes.find(s => matches(s.name, slot)) || (/^\d+$/.test(String(slot)) ? layShapes.find(s => s.ph && s.ph.idx === String(slot)) : null);
  if (l && boxOf(l.xml)) return { slidePath, xml, target: null, box: boxOf(l.xml), how: "layout placeholder '" + l.name + "'" };
  const names = [...shapes.map(s => s.name), ...layShapes.filter(s => s.ph).map(s => s.name + " (layout)")].filter(Boolean);
  return { error: "slide " + slideNo + ": no shape named '" + slot + "', 'diagram:" + slot + "' or '" + slot + "-slot …'. Shapes: " + names.slice(0, 12).join(", ") };
}

export function placeDiagram(deck, spot, item, o) {
  // spot: findSlot 결과, item: {name, d}, o: {tw, face, minPt, maxPt} → 그린 크기 · 경고. deck.files 의 쪽 xml 을 바꾼다
  const [bx, by, bw, bh] = spot.box, d = item.d, warn = [];
  let sc = Math.min(bw / d.w, bh / d.h);   // EMU / px
  const sizes = d.ops.map(op => op.size).filter(v => v > 0), big = sizes.length ? Math.max(...sizes) : 0, small = sizes.length ? Math.min(...sizes) : 0;
  if (o.maxPt && big && big * sc / 12700 > o.maxPt) sc = o.maxPt * 12700 / big;   // 덱의 그림 글자 크기보다 크게 그리지 않는다
  if (small && small * sc / 12700 < (o.minPt || 7)) warn.push("small text: " + (small * sc / 12700).toFixed(1) + " pt in this slot (< " + (o.minPt || 7) + " pt) - use a bigger slot, split the diagram or shorten text");
  const ids = [...spot.xml.matchAll(/<p:cNvPr [^>]*\bid="(\d+)"/g)].map(m => +m[1]);
  const s = new Slide(Math.max(1, ...ids), o.face || null), gw = d.w * sc, gh = d.h * sc, ox = bx + (bw - gw) / 2, oy = by + (bh - gh) / 2;
  s.group("combo: " + item.name, () => drawDiagram(s, d, ox, oy, sc, o.tw), [ox, oy, gw, gh]);
  const t = spot.target, xml = spot.xml;
  const out = t && !t.hidden ? xml.slice(0, t.start) + s.sp.join("") + xml.slice(t.end) : t ? xml.slice(0, t.end) + s.sp.join("") + xml.slice(t.end) : xml.replace(/<\/p:spTree>(?![\s\S]*<\/p:spTree>)/, () => s.sp.join("") + "</p:spTree>");
  deck.files[spot.slidePath] = strToU8(out);
  return { pt: [small * sc / 12700, big * sc / 12700], size: [gw / 914400, gh / 914400], warn };
}

export function saveDeck(deck) { return zipSync(deck.files, { level: 6 }); }
