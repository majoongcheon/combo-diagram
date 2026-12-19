// 구조에서의 위치: 시험 전용. smoke.mjs 가 부른다. 덱에 넣기 시험용 작은 pptx 를 새로 만든다(실제 자료를 저장소에 넣지 않으려고).
// 1쪽: 레이아웃 「Diagram」의 자리표시자(obj idx 10, 이름 diagram-slot Placeholder)를 쓰는 structured 쪽(쪽에는 크기 없는 자리표시자만)
// 2쪽: 빈 레이아웃에 이름이 diagram:flow 인 사각형을 둔 flat 쪽. 3쪽: 쪽 · 레이아웃 자리표시자(idx 1)에 크기가 없어 마스터 본문 자리에서 물려받는 쪽. checkDeck 은 넣은 뒤 구조를 검사한다.
import { zipSync, unzipSync, strToU8, strFromU8 } from "fflate";
const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const OD = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/";
const rels = l => H + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + l.map(([i, t, g]) => '<Relationship Id="' + i + '" Type="' + OD + t + '" Target="' + g + '"/>').join("") + "</Relationships>";
const tree = inner => '<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>' + inner + "</p:spTree>";
const sp = (id, name, ph, xf, text) => '<p:sp><p:nvSpPr><p:cNvPr id="' + id + '" name="' + name + '"/><p:cNvSpPr/><p:nvPr>' + (ph || "") + "</p:nvPr></p:nvSpPr><p:spPr>" + (xf ? '<a:xfrm><a:off x="' + xf[0] + '" y="' + xf[1] + '"/><a:ext cx="' + xf[2] + '" cy="' + xf[3] + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>' : "") + '</p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p>' + (text ? "<a:r><a:t>" + text + "</a:t></a:r>" : "") + "</a:p></p:txBody></p:sp>";
export function makeTestDeck(font = "Arial") {
  const f = {};
  f["[Content_Types].xml"] = H + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
    [["/ppt/presentation.xml", "presentationml.presentation.main"], ["/ppt/slideMasters/slideMaster1.xml", "presentationml.slideMaster"], ["/ppt/slideLayouts/slideLayout1.xml", "presentationml.slideLayout"], ["/ppt/slideLayouts/slideLayout2.xml", "presentationml.slideLayout"], ["/ppt/theme/theme1.xml", "theme"], ["/ppt/slides/slide1.xml", "presentationml.slide"], ["/ppt/slides/slide2.xml", "presentationml.slide"], ["/ppt/slideLayouts/slideLayout3.xml", "presentationml.slideLayout"], ["/ppt/slides/slide3.xml", "presentationml.slide"]]
      .map(([p, t]) => '<Override PartName="' + p + '" ContentType="application/vnd.openxmlformats-officedocument.' + t + '+xml"/>').join("") + "</Types>";
  f["_rels/.rels"] = rels([["rId1", "officeDocument", "ppt/presentation.xml"]]);
  f["ppt/presentation.xml"] = H + "<p:presentation " + NS + '><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst><p:sldId id="256" r:id="rId3"/><p:sldId id="257" r:id="rId4"/><p:sldId id="258" r:id="rId5"/></p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>';
  f["ppt/_rels/presentation.xml.rels"] = rels([["rId1", "slideMaster", "slideMasters/slideMaster1.xml"], ["rId2", "theme", "theme/theme1.xml"], ["rId3", "slide", "slides/slide1.xml"], ["rId4", "slide", "slides/slide2.xml"], ["rId5", "slide", "slides/slide3.xml"]]);
  f["ppt/slideMasters/slideMaster1.xml"] = H + "<p:sldMaster " + NS + "><p:cSld>" + tree(sp(2, "Title Placeholder 1", '<p:ph type="title"/>', [457200, 274638, 11277600, 900000]) + sp(3, "Text Placeholder 2", '<p:ph type="body" idx="1"/>', [609600, 1600200, 10972800, 4525963])) + '</p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/><p:sldLayoutId id="2147483650" r:id="rId2"/><p:sldLayoutId id="2147483651" r:id="rId4"/></p:sldLayoutIdLst></p:sldMaster>';
  f["ppt/slideMasters/_rels/slideMaster1.xml.rels"] = rels([["rId1", "slideLayout", "../slideLayouts/slideLayout1.xml"], ["rId2", "slideLayout", "../slideLayouts/slideLayout2.xml"], ["rId3", "theme", "../theme/theme1.xml"], ["rId4", "slideLayout", "../slideLayouts/slideLayout3.xml"]]);
  f["ppt/slideLayouts/slideLayout1.xml"] = H + "<p:sldLayout " + NS + ' preserve="1"><p:cSld name="Diagram">' + tree(sp(2, "title-slot Placeholder", '<p:ph type="title"/>', [457200, 274638, 11277600, 900000]) + sp(3, "diagram-slot Placeholder", '<p:ph type="obj" idx="10"/>', [914400, 1371600, 10363200, 4800600])) + "</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>";
  f["ppt/slideLayouts/_rels/slideLayout1.xml.rels"] = rels([["rId1", "slideMaster", "../slideMasters/slideMaster1.xml"]]);
  f["ppt/slideLayouts/slideLayout2.xml"] = H + "<p:sldLayout " + NS + ' type="blank" preserve="1"><p:cSld name="Blank">' + tree("") + "</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>";
  f["ppt/slideLayouts/_rels/slideLayout2.xml.rels"] = rels([["rId1", "slideMaster", "../slideMasters/slideMaster1.xml"]]);
  f["ppt/slides/slide1.xml"] = H + "<p:sld " + NS + "><p:cSld>" + tree(sp(2, "title-slot Placeholder Carrier", '<p:ph type="title"/>', null, "Structured slide") + sp(3, "diagram-slot Placeholder Carrier", '<p:ph type="obj" idx="10"/>', null, "")) + "</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>";
  f["ppt/slides/_rels/slide1.xml.rels"] = rels([["rId1", "slideLayout", "../slideLayouts/slideLayout1.xml"]]);
  f["ppt/slides/slide2.xml"] = H + "<p:sld " + NS + "><p:cSld>" + tree(sp(2, "TextBox 1", "", [457200, 274638, 6000000, 600000], "Flat slide") + sp(3, "diagram:flow", "", [6096000, 1371600, 5486400, 4572000], "")) + "</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>";
  f["ppt/slides/_rels/slide2.xml.rels"] = rels([["rId1", "slideLayout", "../slideLayouts/slideLayout2.xml"]]);
  f["ppt/slideLayouts/slideLayout3.xml"] = H + "<p:sldLayout " + NS + ' preserve="1"><p:cSld name="Content">' + tree(sp(2, "Content Placeholder 2", '<p:ph idx="1"/>', null)) + "</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>";
  f["ppt/slideLayouts/_rels/slideLayout3.xml.rels"] = rels([["rId1", "slideMaster", "../slideMasters/slideMaster1.xml"]]);
  f["ppt/slides/slide3.xml"] = H + "<p:sld " + NS + "><p:cSld>" + tree(sp(2, "Content Placeholder 2", '<p:ph idx="1"/>', null, "")) + "</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>";
  f["ppt/slides/_rels/slide3.xml.rels"] = rels([["rId1", "slideLayout", "../slideLayouts/slideLayout3.xml"]]);
  f["ppt/theme/theme1.xml"] = H + '<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="test"><a:themeElements><a:clrScheme name="t"><a:dk1><a:srgbClr val="000000"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="1F497D"/></a:dk2><a:lt2><a:srgbClr val="EEECE1"/></a:lt2><a:accent1><a:srgbClr val="4F81BD"/></a:accent1><a:accent2><a:srgbClr val="C0504D"/></a:accent2><a:accent3><a:srgbClr val="9BBB59"/></a:accent3><a:accent4><a:srgbClr val="8064A2"/></a:accent4><a:accent5><a:srgbClr val="4BACC6"/></a:accent5><a:accent6><a:srgbClr val="F79646"/></a:accent6><a:hlink><a:srgbClr val="0000FF"/></a:hlink><a:folHlink><a:srgbClr val="800080"/></a:folHlink></a:clrScheme><a:fontScheme name="t"><a:majorFont><a:latin typeface="' + font + '"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="' + font + '"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="t"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="12700"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>';
  const z = {}; for (const [k, v] of Object.entries(f)) z[k] = strToU8(v);
  return zipSync(z, { level: 6 });
}

export function checkDeck(inBytes, outBytes) {
  // → { changed: [바뀐 파일], same: 바뀌지 않은 파일 수, problems: [...] }
  //  ① 쪽 xml 말고는 바이트 그대로(마스터 · 레이아웃 · 테마) ② 연결선의 stCxn · endCxn 이 같은 쪽의 도형 id 를 가리킴 ③ 쪽 안 id 가 겹치지 않음 ④ 넣은 묶음이 자리 안에 있음은 smoke 가 본다
  const A = unzipSync(inBytes), B = unzipSync(outBytes), changed = [], problems = []; let same = 0;
  for (const k of Object.keys(A)) { if (!B[k]) problems.push("missing in output: " + k); else if (Buffer.compare(Buffer.from(A[k]), Buffer.from(B[k]))) changed.push(k); else same++; }
  for (const k of Object.keys(B)) if (!A[k]) problems.push("new file in output: " + k);
  for (const k of changed) {
    if (!/^ppt\/slides\/slide\d+\.xml$/.test(k)) { problems.push("changed outside slides: " + k); continue; }
    const t = strFromU8(B[k]), ids = [...t.matchAll(/<p:cNvPr [^>]*\bid="(\d+)"/g)].map(m => m[1]);
    const dup = ids.filter((v, i) => ids.indexOf(v) !== i); if (dup.length) problems.push(k + ": duplicate ids " + [...new Set(dup)].join(","));
    const shapeIds = new Set([...t.matchAll(/<p:sp>\s*<p:nvSpPr>\s*<p:cNvPr [^>]*\bid="(\d+)"/g)].map(m => m[1]));
    const refs = [...t.matchAll(/<a:(?:stCxn|endCxn) id="(\d+)"/g)].map(m => m[1]), bad = refs.filter(r => !shapeIds.has(r));
    if (bad.length) problems.push(k + ": connectors point at missing shapes " + bad.join(","));
    if (!refs.length) problems.push(k + ": no glued connectors");
  }
  return { changed, same, problems };
}
