// 구조에서의 위치: 시험 전용. npm test 가 부른다(컨테이너 · CI 도 같은 스크립트). src/index.js 의 render 와 bin/mcp.js 를 직접 불러 보고와 결과 파일을 검사한다.
// 기대 배치는 EXPECT_LAYOUT 로 준다: builtin(기본) · plantuml(PlantUML 있음) · missing(설정은 plantuml, PlantUML 없음)
import fs from "fs"; import os from "os"; import path from "path"; import { spawn } from "child_process"; import { fileURLToPath } from "url";
import { render } from "../src/index.js";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const VERSION = JSON.parse(fs.readFileSync(path.join(root, "package.json"))).version;
const expect = process.env.EXPECT_LAYOUT || "builtin";
const layout = expect === "builtin" ? "builtin" : "plantuml";
let fails = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) fails++; };
const out = fs.mkdtempSync(path.join(os.tmpdir(), "combo-smoke-"));
const ex = fs.readdirSync(path.join(root, "examples")).filter(f => f.endsWith(".puml")).sort();
const inputs = ex.map(f => ({ name: f.replace(/\.puml$/, ""), source: fs.readFileSync(path.join(root, "examples", f), "utf8") }));

// 1) 예제 전부 그리기
const r = await render(inputs, { outDir: out, pptx: path.join(out, "all.pptx"), layout });
const lines = r.report.split("\n"), r0Report = r.report;
console.log(lines.slice(0, 2).join("\n"));
check(lines[0].startsWith("combo-diagram " + VERSION + " · layout: " + layout), "first line has version and layout");
if (expect === "plantuml") check(/^combo-diagram \S+ · layout: plantuml \(PlantUML: /.test(lines[0]), "PlantUML found");
if (expect === "missing") check(lines[0].includes("PlantUML not found"), "PlantUML missing is reported on the first line");
check(lines[1].startsWith("font: "), "second line is the font");
const viaPu = lines.filter(l => / plantuml-svg /.test(l)).length;
check(expect === "plantuml" ? viaPu >= 3 : viaPu === 0, "diagrams laid out by PlantUML: " + viaPu);
for (const i of inputs) for (const ext of [".svg", ".png"]) { const f = path.join(out, i.name + ext); check(fs.existsSync(f) && fs.statSync(f).size > 500, i.name + ext); }
const pp = fs.readFileSync(path.join(out, "all.pptx"));
check(pp.subarray(0, 2).toString() === "PK" && lines.some(l => l === "pptx: " + inputs.length + " slide(s)" || l.startsWith("pptx: " + inputs.length + " slide(s)")), "pptx with " + inputs.length + " slides");

// 2) PlantUML 이 있으면 문법 오류 → 내장 배치 + 줄 번호
if (expect === "plantuml") {
  const bad = await render([{ name: "bad", source: "@startuml\nactor A\nusecase U\nA -->> -- U\n@enduml" }], { outDir: out, pptx: null, png: false, layout });
  check(/PlantUML layout failed|syntax error/.test(bad.report), "syntax error falls back with a reason");
}

// 3) 색표: spec_lock.md · JSON · 잘못된 파일, 호출마다 기본값으로 되돌아가는지 (2026-12-19)
//    기대: 4색 → 6역할(primary→ink, accent→link · user_line, warn→accent, blue_soft→user_fill · zone1_fill)
const lock = path.join(out, "spec_lock.md"), js = path.join(out, "colors.json"), badJs = path.join(out, "bad.json");
fs.writeFileSync(lock, "## canvas\n- viewBox: 0 0 1280 720\n\n## colors\n- primary: #102030\n- accent: #1457A8\n- warn: #AA3300\n- blue_soft: #EEF3FA\n- olive: #808000\n- teal_line: teal\n\n## typography\n- body: 24\n");
fs.writeFileSync(js, JSON.stringify({ ink: "#111111", link: "#0055AA", nope: "#000000", muted: "blue" }));
fs.writeFileSync(badJs, "{ not json");
const uc = [{ name: "uc", source: inputs.find(i => i.name === "usecase_overview").source }];
const svgOf = n => fs.readFileSync(path.join(out, "p", n + ".svg"), "utf8").toUpperCase();
let p = await render(uc, { outDir: path.join(out, "p"), pptx: path.join(out, "p", "p.pptx"), png: false, layout: "builtin", palette: lock });
check(/^palette: spec_lock\.md \(6 of 26 roles; default kept: /m.test(p.report), "spec_lock.md palette reported: " + (p.report.match(/^palette: .*$/m) || [""])[0].slice(0, 60));
check(svgOf("uc").includes("#102030") && svgOf("uc").includes("#1457A8"), "spec_lock.md colors used in SVG");
check(fs.readFileSync(path.join(out, "p", "p.pptx")).length > 1000, "pptx with palette");
p = await render(uc, { outDir: path.join(out, "p"), pptx: null, png: false, layout: "builtin" });
check(!/^palette:/m.test(p.report) && !svgOf("uc").includes("#102030") && svgOf("uc").includes("#00143A"), "next call without palette is back to default colors");
p = await render(uc, { outDir: path.join(out, "p"), pptx: null, png: false, layout: "builtin", palette: js });
check(/palette: colors\.json \(2 of 26 roles.*ignored: nope \(unknown role\), muted \(not #RRGGBB\)/.test(p.report) && svgOf("uc").includes("#111111"), "JSON palette with bad keys reported");
p = await render(uc, { outDir: path.join(out, "p"), pptx: null, png: false, layout: "builtin", palette: badJs });
check(/palette: bad\.json is not valid JSON/.test(p.report) && svgOf("uc").includes("#00143A"), "broken JSON falls back to default colors");
p = await render(uc, { outDir: path.join(out, "p"), pptx: null, png: false, layout: "builtin", palette: path.join(out, "none.md") });
check(/palette: cannot read/.test(p.report), "missing palette file reported");
{ const r0 = await render(uc, { outDir: path.join(out, "p0"), pptx: null, png: false, layout: "builtin", palette: lock });
  check(/ignored: teal_line \(not #RRGGBB\), olive \(no role\)/.test(r0.report), "spec_lock.md bad value and unmapped name reported: " + (r0.report.match(/ignored: .*$/m) || [""])[0]); }
// 동시 호출: 색표가 다른 render 둘을 겹쳐 불러도 각자 자기 색으로 그린다(피클 #8 의견)
{ const [a, b] = await Promise.all([
    render(uc, { outDir: path.join(out, "ca"), pptx: null, png: false, layout: "builtin", palette: js }),
    render(uc, { outDir: path.join(out, "cb"), pptx: null, png: false, layout: "builtin" })]);
  const sa = fs.readFileSync(path.join(out, "ca", "uc.svg"), "utf8").toUpperCase(), sb = fs.readFileSync(path.join(out, "cb", "uc.svg"), "utf8").toUpperCase();
  check(/colors\.json/.test(a.report) && sa.includes("#111111") && !sb.includes("#111111") && sb.includes("#00143A"), "concurrent renders keep their own palettes"); }

// 4b) 덱에 넣기: 새로 만든 시험 덱(structured 쪽 · flat 쪽)에 넣고 구조를 검사한다 (2026-12-19)
{
  const { makeTestDeck, checkDeck } = await import("./deck.mjs");
  const { unzipSync, strFromU8, zipSync, strToU8 } = await import("fflate");
  const dIn = path.join(out, "deck.pptx"), dOut = path.join(out, "deck-out.pptx"); fs.writeFileSync(dIn, makeTestDeck("Arial"));
  const two = [{ name: "uc", source: inputs.find(i => i.name === "usecase_overview").source, slide: 1, slot: "diagram" }, { name: "flow", source: inputs.find(i => i.name === "gate").source, slide: 2, slot: "flow" }];
  const dr = await render(two, { outDir: path.join(out, "d"), png: false, layout: "builtin", deck: dIn, pptx: dOut, palette: lock });
  check(/^deck: 2 of 2 diagram\(s\) placed/m.test(dr.report), "deck: 2 diagrams placed");
  check(/^font: Arial/m.test(dr.report), "deck: theme font used for measuring: " + (dr.report.match(/^font: .*$/m) || [""])[0].slice(0, 40));
  const ck = checkDeck(fs.readFileSync(dIn), fs.readFileSync(dOut));
  check(!ck.problems.length && ck.changed.join() === "ppt/slides/slide1.xml,ppt/slides/slide2.xml", "deck: only slides 1-2 changed, masters / layouts / theme byte-identical, connectors glued " + JSON.stringify(ck.problems));
  const Z = unzipSync(fs.readFileSync(dOut)), s1 = strFromU8(Z["ppt/slides/slide1.xml"]), s2 = strFromU8(Z["ppt/slides/slide2.xml"]);
  const gbox = (t, n) => { const i = t.indexOf('name="combo: ' + n + '"'), m = /<a:off x="(\d+)" y="(\d+)"\/><a:ext cx="(\d+)" cy="(\d+)"\/>/.exec(t.slice(i)); return m ? m.slice(1).map(Number) : null; };
  const inside = (g, b) => g && g[0] >= b[0] - 2 && g[1] >= b[1] - 2 && g[0] + g[2] <= b[0] + b[2] + 2 && g[1] + g[3] <= b[1] + b[3] + 2;
  check(inside(gbox(s1, "uc"), [914400, 1371600, 10363200, 4800600]) && s1.includes("diagram-slot Placeholder Carrier") === false, "structured slide: fitted to the layout placeholder size, carrier replaced");
  check(inside(gbox(s2, "flow"), [6096000, 1371600, 5486400, 4572000]) && !s2.includes('name="diagram:flow"') && s2.includes("Flat slide"), "flat slide: fitted to the diagram:flow shape, other shapes kept");
  check(s1.includes('typeface="Arial"') && !/typeface="\+mn-/.test(s1.slice(s1.indexOf("combo: uc"))) && s1.toUpperCase().includes("102030"), "deck: inserted text names the measured font and uses palette colors");
  // 검사기가 잘못을 잡는지: 연결선 id 하나를 없는 번호로 바꾼다
  const Zb = { ...Z }; Zb["ppt/slides/slide1.xml"] = strToU8(s1.replace(/<a:stCxn id="\d+"/, '<a:stCxn id="99999"'));
  check(checkDeck(fs.readFileSync(dIn), zipSync(Zb)).problems.some(p => /missing shapes 99999/.test(p)), "deck checker catches a broken connector");
  const e1 = await render([{ ...two[0], slot: "nowhere" }], { outDir: path.join(out, "d"), png: false, layout: "builtin", deck: dIn, pptx: dOut });
  check(/no shape named 'nowhere'.*Shapes: .*diagram-slot Placeholder/.test(e1.report), "deck: unknown slot lists the shapes");
  const e2 = await render([two[0]], { outDir: path.join(out, "d"), png: false, layout: "builtin", deck: dIn, pptx: dIn });
  check(/same file as the input deck/.test(e2.report), "deck: refuses to overwrite the input deck");

  // 피클 #9 의견: 보조 글자까지 잰 pt, 덱 실패는 ok=false, 대소문자만 다른 원본 경로, 마스터에서 크기 물려받기, 덱 모드의 단독 쪽 검사
  const subSrc = "@startuml\nactor 사용자\nrectangle \"주문 서버\\nAPI 처리\" as srv\n사용자 --> srv\n@enduml\n";
  const sb = await render([{ name: "sub", source: subSrc, slide: 2, slot: "flow" }], { outDir: path.join(out, "d"), png: false, layout: "builtin", deck: dIn, pptx: dOut });
  const tm = /text (\d+\.\d)-(\d+\.\d) pt/.exec(sb.report);
  check(tm && +tm[1] < +tm[2] && !/low fill/.test(sb.report), "deck: smallest text counts sub text (" + (tm ? tm[0] : "none") + "), no 16:9 low-fill check");
  const gone = path.join(out, "d", "never.pptx");
  const e4 = await render([two[0]], { outDir: path.join(out, "d"), png: false, layout: "builtin", deck: path.join(out, "no-such.pptx"), pptx: gone });
  check(!e4.ok && /deck: cannot open/.test(e4.report) && !/All checks passed/.test(e4.report) && !fs.existsSync(gone), "deck: unreadable deck fails and writes no stand-alone pptx");
  if (process.platform === "win32" || process.platform === "darwin") {
    const before = fs.readFileSync(dIn), e5 = await render([two[0]], { outDir: path.join(out, "d"), png: false, layout: "builtin", deck: dIn, pptx: dIn.replace(/deck\.pptx$/, "DECK.pptx") });
    check(!e5.ok && /same file as the input deck/.test(e5.report) && Buffer.compare(before, fs.readFileSync(dIn)) === 0, "deck: same path in other letter case is refused");
  }
  const e6 = await render([{ ...two[0], slide: 3, slot: "Content Placeholder 2" }], { outDir: path.join(out, "d"), png: false, layout: "builtin", deck: dIn, pptx: dOut });
  const s3 = strFromU8(unzipSync(fs.readFileSync(dOut))["ppt/slides/slide3.xml"]);
  check(e6.ok !== undefined && /deck: 1 of 1/.test(e6.report) && inside(gbox(s3, "uc"), [609600, 1600200, 10972800, 4525963]), "deck: placeholder size inherited from the master");
  const e3 = await render([{ name: "x", source: two[0].source }], { outDir: path.join(out, "d"), png: false, layout: "builtin", deck: dIn, pptx: dOut });
  check(/not placed - give slide and slot/.test(e3.report), "deck: diagram without slide/slot is reported");
}

// 3-2) 줄바꿈 「\n」 · 상자에 준 색 (v0.6.1). 기대값은 상자마다 [채움] 으로 적는다
{ const { unzipSync, strFromU8 } = await import("fflate");
  const dir = path.join(out, "nl"), svg = n => fs.readFileSync(path.join(dir, n + ".svg"), "utf8");
  const src = { flow: '@startuml\ntitle A\\nB\n:start one\\nstart two;\n:build\\nsub text;\nif (first\\nsecond ?) then (no\\nway)\n  :stop; <<#EEEEEE>>\nendif\n:ship; <<#FFF1E6>>\n@enduml',
    uc: '@startuml\nrectangle "zone\\nname" {\n  usecase "UC1\\nsecond line" as U\n}\nactor "Kim" as K\nK --> U : one\\ntwo\n@enduml',
    seq: '@startuml\nparticipant "A" as A #FFFFFF\nparticipant "B" as B #FBEAE5\nA -> B : one\\ntwo\nnote over A, B : n1\\nn2\n@enduml',
    col: '@startuml\nrectangle "model white" as a #FFFFFF\nrectangle "gray" as b #EEEEEE\nrectangle "red" as c #FBEAE5\nrectangle "blue" as d #DCE7F8\nrectangle "green" as e #E7F4EC\nrectangle "purple" as f #F0EBFA\nrectangle "short" as g #FFF\nrectangle "named" as h #LightGray\nrectangle "model none" as i\nusecase "uc gray" as u #EEEEEE\na --> b\n@enduml' };
  const nl = await render(Object.entries(src).map(([name, source]) => ({ name, source })), { outDir: dir, pptx: path.join(dir, "nl.pptx"), png: false, layout: "builtin" });
  const xml = Object.entries(unzipSync(fs.readFileSync(path.join(dir, "nl.pptx")))).filter(([k]) => /slides\/slide\d+\.xml$/.test(k)).map(([, v]) => strFromU8(v)).join("");
  check(!["flow", "uc", "seq"].some(n => svg(n).includes("\\n")) && !xml.includes("\\n") && !/literal/.test(nl.report), "no literal \\n in SVG, pptx (title too)");
  const has = (n, ts) => ts.every(t => svg(n).includes(">" + t + "</text>"));
  check(has("flow", ["start one", "start two", "build", "sub text", "first", "second ?", "no way"]), "decision flow: lines split");
  check(has("uc", ["UC1", "second line", "zone name", "one two"]), "use case second line, zone and arrow label kept");
  check(has("seq", ["one two", "n1 n2"]), "sequence label and note on one line");
  const fill = (n, t) => { const a = svg(n).split("\n"), i = a.findIndex(l => l.includes(">" + t + "</text>")); for (let j = i; j >= 0; j--) { const m = /^<rect .*rx="\d+(?:\.\d+)?" fill="(#[0-9A-Fa-f]{6})"/.exec(a[j]); if (m) return m[1].toUpperCase(); } return ""; };
  const want = { "model white": "#FFFFFF", gray: "#ECEEF1", red: "#F9ECE7", blue: "#DCE7F8", green: "#E7F4EC", purple: "#F0EBFA", short: "#FFFFFF", named: "#ECEEF1", "model none": "#F0EBFA", "uc gray": "#ECEEF1" };
  const bad = Object.entries(want).filter(([t, w]) => fill("col", t) !== w).map(([t, w]) => t + " " + fill("col", t) + " (want " + w + ")");
  check(!bad.length, "fill colors honored " + bad.join(", "));
  check(fill("flow", "stop") === "#ECEEF1" && fill("flow", "ship") === "#F9ECE7" && fill("flow", "build") === "#FFFFFF", "decision flow colors unchanged");
  // 빈 글 상자도 그린다(예외가 나면 같은 호출의 다음 그림까지 멈춘다). 유스케이스는 세 줄을 모두 그린다. 8자리 · 이름 색 (#12 코멘트)
  const more = { blank1: ":;\n:next;", blank2: ":   ;\n:next;", blank3: 'usecase " " as U\nactor A\nA --> U', blank4: "if (\\n) then\n:no;\nendif", blank5: 'usecase "\\n" as U\nactor A\nA --> U',
    uc3: 'usecase "UC1\\nline2\\nline3" as U\nactor A\nA --> U', col2: 'rectangle "black" as a #Black\nrectangle "teal" as b #Teal\nrectangle "blue8" as c #DCE7F8FF\nrectangle "gray8" as d #EEEEEEFF\nactor A\nA --> a' };
  let err = ""; try { await render(Object.entries(more).map(([name, s]) => ({ name, source: "@startuml\n" + s + "\n@enduml" })), { outDir: dir, pptx: path.join(dir, "more.pptx"), png: true, layout: "builtin" }); } catch (e) { err = e.message.trim(); }
  check(!err, "blank text boxes do not stop the render " + err);
  if (!err) {
    check(Object.keys(more).every(n => !/Infinity|NaN|undefined/.test(svg(n))) && has("blank1", ["next"]), "blank text boxes have finite sizes");
    const mx = Object.entries(unzipSync(fs.readFileSync(path.join(dir, "more.pptx")))).filter(([k]) => /slides\/slide\d+\.xml$/.test(k)).map(([, v]) => strFromU8(v)).join("");
    check((mx.match(/<p:txBody>[\s\S]*?<\/p:txBody>/g) || []).every(b => b.includes("<a:p>") || b.includes("<a:p ")), "pptx: every text body has a paragraph");
    check(has("uc3", ["UC1", "line2", "line3"]), "use case shows all three lines");
    const w2 = { black: "#ECEEF1", teal: "#E7F4EC", blue8: "#DCE7F8", gray8: "#ECEEF1" }, b2 = Object.entries(w2).filter(([t, w]) => fill("col2", t) !== w).map(([t, w]) => t + " " + fill("col2", t) + " (want " + w + ")");
    check(!b2.length, "8-digit and named fill colors " + b2.join(", "));
  }
  if (expect === "plantuml") { await render([{ name: "pu", source: src.col }], { outDir: dir, pptx: null, png: false, layout });
    check(fill("pu", "model white") === "#FFFFFF" && fill("pu", "gray") === "#ECEEF1" && fill("pu", "red") === "#F9ECE7" && fill("pu", "model none") === "#F0EBFA" && fill("pu", "uc gray") === "#ECEEF1", "PlantUML layout: same fill colors");
    await render([{ name: "note", source: "@startuml\nclass Order\nnote right of Order : memo\n@enduml" }], { outDir: dir, pptx: null, png: false, layout });
    // 1.2020 판은 메모를 상자가 아닌 선으로 읽는다 → 글이 있고 초록(#FEFFDD 를 준 색으로 잘못 본 것)이 아닌지만 본다
    check(svg("note").includes(">memo</text>") && fill("note", "memo") !== "#E7F4EC", "PlantUML layout: note is not tinted green " + fill("note", "memo")); } }

// 3-3) 긴 흐름 접기 · 판정 선의 끝 (v0.7.0). 크기는 보고의 px 로, 선의 끝은 SVG 좌표로 본다
{ const { unzipSync, strFromU8 } = await import("fflate");
  const dir = path.join(out, "fold"), svg = n => fs.readFileSync(path.join(dir, n + ".svg"), "utf8");
  const step = i => ':step ' + i + '\\nsome detail text ' + i + ';', many = n => [...Array(n)].map((_, i) => step(i + 1)).join("\n");
  const src = { wide: '@startuml\nleft to right direction\n' + many(9) + '\n@enduml', tall: '@startuml\n' + many(12) + '\n@enduml', short: '@startuml\nleft to right direction\n' + many(3) + '\n@enduml',
    zone: '@startuml\nleft to right direction\nrectangle "first box" as a\nrectangle "Zone" {\nrectangle "in one" as b\nrectangle "in two" as c\nrectangle "in three" as d\n}\nrectangle "after one" as e\nrectangle "after two" as f\nrectangle "after three" as g\nrectangle "after four" as h\na --> b : go\nb --> c\nc --> d\nd --> e\ne --> f\nf --> g\ng --> h\n@enduml',
    yesno: '@startuml\n:준비;\nif (통과?) then (yes)\n:진행;\nelse (no)\n:멈춤;\nendif\n@enduml', both: '@startuml\n:ready;\nif (which ?) then (left)\n:one;\nelse (right)\n:two;\nendif\n@enduml' };
  const inp = Object.entries(src).map(([name, source]) => ({ name, source }));
  const f = await render(inp, { outDir: dir, pptx: path.join(dir, "f.pptx"), png: false, layout: "builtin" });
  const sec = (r, n) => r.report.split("\n[" + n + "] ")[1].split("\n[")[0], sz = (r, n) => /(\d+)x(\d+)px/.exec(sec(r, n)).slice(1).map(Number), at = (n, t) => { const m = new RegExp('<text x="([\\d.]+)" y="([\\d.]+)"[^>]*>' + t + "</text>").exec(svg(n)); return m ? [+m[1], +m[2]] : [NaN, NaN]; };
  const ptOf = n => +/-> ([\d.]+) pt/.exec(sec(f, n))?.[1];
  check(/folded: .* rows/.test(sec(f, "wide")) && ptOf("wide") >= 7 && /folded: .* columns/.test(sec(f, "tall")) && ptOf("tall") >= 7, "long flows folded, text " + ptOf("wide") + " / " + ptOf("tall") + " pt");
  // 줄마다 왼쪽에서 오른쪽으로, 다음 줄은 아래에: 차례대로 보면 x 가 늘거나(같은 줄) y 가 늘어난다(새 줄)
  const order = (n, k, m) => [...Array(k - 1)].every((_, i) => { const a = at(n, "step " + (i + 1)), b = at(n, "step " + (i + 2)); return Math.abs(a[1 - m] - b[1 - m]) < 2 ? b[m] > a[m] : b[1 - m] > a[1 - m]; });
  check(order("wide", 9, 0) && order("tall", 12, 1), "folded flows keep the reading order");
  const zr = /<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)" rx="8"/.exec(svg("zone")).slice(1).map(Number), inZ = t => { const [x, y] = at("zone", t); return x > zr[0] && x < zr[0] + zr[2] && y > zr[1] && y < zr[1] + zr[3]; };
  check(/folded/.test(sec(f, "zone")) && ["in one", "in two", "in three"].every(inZ) && !["first box", "after one", "after two", "after three", "after four"].some(inZ), "a zone is moved as a whole");
  check(!/folded/.test(sec(f, "short")), "a short flow is not folded");
  const X = Object.fromEntries(Object.entries(unzipSync(fs.readFileSync(path.join(dir, "f.pptx")))).filter(([k]) => /slides\/slide\d+\.xml$/.test(k)).map(([k, v]) => [k, strFromU8(v)]));
  const glued = (X["ppt/slides/slide1.xml"].match(/<a:stCxn [^>]*>\s*<a:endCxn /g) || []).length;
  check(glued === 8, "pptx: every line of the folded flow is glued, row links too (" + glued + " of 8)");
  const off = await render(inp.slice(0, 2), { outDir: path.join(out, "foldoff"), pptx: null, png: false, layout: "builtin", fold: "off" }), big = await render(inp.slice(0, 2), { outDir: path.join(out, "foldgrow"), pptx: null, png: false, layout: "builtin", size: "grow" });
  check(!/folded/.test(off.report + big.report) && sz(off, "wide")[0] > 2 * sz(f, "wide")[0], "fold: off and size: grow keep one line");
  // 선의 양 끝이 상자(사각형 · 마름모 · 둥근 상자) 테두리에서 2px 안에 있는지
  const gap = n => { const s = svg(n), sh = [...s.matchAll(/<polygon points="([^"]+)" fill="[^"]+" stroke=/g)].map(m => { const p = m[1].split(" ").map(q => q.split(",").map(Number)); return { d: 1, x: p[3][0], y: p[0][1], w: p[1][0] - p[3][0], h: p[2][1] - p[0][1] }; })
      .concat([...s.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)" rx="([\d.]+)" fill="[^"]+" stroke=/g)].map(m => { const [x, y, w, h, r] = m.slice(1).map(Number); return { x, y, w, h, r }; }));
    const dist = ([x, y], b) => { const dx = Math.abs(x - b.x - b.w / 2), dy = Math.abs(y - b.y - b.h / 2); if (b.d) return Math.abs(dx / (b.w / 2) + dy / (b.h / 2) - 1) * Math.min(b.w, b.h) / 2; const r = Math.min(b.r, b.h / 2), qx = dx - b.w / 2 + r, qy = dy - b.h / 2 + r; return Math.abs(Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r); };
    return Math.max(...[...s.matchAll(/<path d="M ([^"]+)" fill="none"/g)].flatMap(m => { const p = m[1].split(" L ").map(q => q.split(",").map(Number)); return [p[0], p[p.length - 1]]; }).map(p => Math.min(...sh.map(b => dist(p, b))))); };
  const gaps = Object.keys(src).map(n => [n, gap(n)]), far = gaps.filter(([, v]) => !(v <= 2)).map(([n, v]) => n + " " + v.toFixed(1) + "px");
  check(!far.length, "every line end touches its box " + far.join(", "));
  const [p, y, no] = ["통과\\?", "진행", "멈춤"].map(t => at("yesno", t));
  check(Math.abs(p[0] - y[0]) < 2 && y[1] > p[1] && Math.abs(p[1] - no[1]) < 4 && no[0] > p[0], "yes/no labels in a Korean flow: yes goes on, no goes to the side");
  const { makeTestDeck } = await import("./deck.mjs"); const dk = path.join(dir, "deck.pptx"); fs.writeFileSync(dk, makeTestDeck("Arial"));
  const fd = await render([{ ...inp[0], slide: 2, slot: "flow" }], { outDir: path.join(dir, "d"), png: false, layout: "builtin", deck: dk, pptx: path.join(dir, "deck-out.pptx") });
  check(/folded: /.test(fd.report) && /deck: 1 of 1/.test(fd.report), "deck: a long flow is folded for the slot"); }

// 3-4) pptx 묶음 · ERD 표시 (v0.8.0). test/erd.svg 는 PlantUML 1.2026.10 이 그린 시험용 ERD 다. 기대값은 원문에서 손으로 적었다:
//   stop ||--o{ arrival / stop |o--|{ a / a }|--|| b / b }o..o| arrival / stop "1" -- "N" K
{ const { unzipSync, strFromU8 } = await import("fflate");
  const dir = path.join(out, "erd"), er = await render([{ name: "erd", source: fs.readFileSync(path.join(root, "test", "erd.svg"), "utf8") }, { name: "db", source: '@startuml\ndatabase "Orders" as DB\nrectangle "API" as A\nA --> DB : save\n@enduml' }], { outDir: dir, pptx: path.join(dir, "e.pptx"), png: false, layout: "builtin" });
  const Z = unzipSync(fs.readFileSync(path.join(dir, "e.pptx"))), page = n => strFromU8(Z["ppt/slides/slide" + n + ".xml"]), svg = fs.readFileSync(path.join(dir, "erd.svg"), "utf8");
  // 묶음 나무: { name, kids(바로 안의 묶음), names(바로 안의 도형 이름), texts(바로 안의 글) }
  const groups = xml => { const rootG = { name: "", kids: [], names: [], texts: [] }, st = [rootG]; let named = false;
    for (const m of xml.matchAll(/<p:grpSp>|<\/p:grpSp>|<p:cNvPr id="\d+" name="([^"]*)"|<a:t>([^<]*)<\/a:t>/g)) { const g = st[st.length - 1];
      if (m[0] === "<p:grpSp>") { const k = { name: null, kids: [], names: [], texts: [] }; g.kids.push(k); st.push(k); } else if (m[0] === "</p:grpSp>") st.pop();
      else if (m[1] != null) { if (g.name === null) g.name = m[1]; else g.names.push(m[1]); } else g.texts.push(m[2]); } return rootG; };
  const g1 = groups(page(1)), g2 = groups(page(2)), all = g1.kids[0] || { kids: [], names: [] };
  check(g1.kids.length === 1 && g2.kids.length === 1 && /^combo: /.test(all.name) && all.kids.length === 5 && all.names.filter(n => /^Connector/.test(n)).length >= 4, "pptx: one outer group, one unit group per table, lines outside the units (" + all.kids.length + " units)");
  const want = { "정류장 stop": "0..1,1,1", "도착 기록 arrival": "0..1,N", a: "1..N,1..N", b: "1,N", "«service» K": "N" };
  const got = Object.fromEntries(all.kids.map(k => [k.name, k.texts.slice(k.texts.length - k.names.filter(n => n === "Cardinality").length).sort().join()]));
  const bad = Object.keys(want).filter(k => got[k] !== want[k]).map(k => k + ": " + got[k] + " (want " + want[k] + ")");
  check(!bad.length, "crow's feet and written quantities become 1 / N / 0..1 / 1..N in the unit of their table " + bad.join("; "));
  check(["# stop_id : TEXT", "* name : TEXT", "# arrival_id", "→ stop_id", "+ pub", "- pri", "# pro", "~ pack"].every(t => svg.includes(">" + t + "</text>")), "key and visibility marks are kept");
  check(/font-size="14" [^>]*font-weight="700"[^>]*>정류장</.test(svg) && /font-size="11\.2" [^>]*>stop</.test(svg) && !svg.includes("정류장 stop"), "two-line table name: bold first line, small second line");
  check(!/text overflow|label overlap|end marks/.test(er.report), "no false overflow or overlap warnings");
  const ids = new Set([...page(1).matchAll(/<p:sp><p:nvSpPr><p:cNvPr id="(\d+)"/g)].map(m => m[1])), refs = [...page(1).matchAll(/<a:(?:stCxn|endCxn) id="(\d+)"/g)].map(m => m[1]);
  check(refs.length >= 8 && refs.every(i => ids.has(i)), "lines stay glued to shapes inside the units (" + refs.length + " ends)");
  // 배경색을 준 그림(그림 크기의 사각형)도 멈추지 않고, 배경을 상자로 세지 않는다
  let be = "", br = null; try { br = await render([{ name: "bg", source: fs.readFileSync(path.join(root, "test", "erd.svg"), "utf8").replace("<defs/>", '<defs/><rect x="0" y="0" width="239" height="696" fill="#FAFAFA"/>') }], { outDir: dir, pptx: null, png: false, layout: "builtin" }); } catch (e) { be = e.message; }
  check(!be && / 5 box\(es\)/.test(br.report), "an SVG with a background color is read " + be);
  const db = g2.kids[0]?.kids.find(k => k.name === "Orders");
  check(db && db.names.includes("Tag") && db.texts.join() === "Orders,DB", "the DB tag is in the unit of its box"); }

// 3-5) PlantUML 이 아닌 SVG (svg-import.js). 표본은 모두 이 시험을 위해 새로 쓴 것이고, 기대값은 표본의 글에서 손으로 셌다
{ const { unzipSync, deflateSync, strToU8, strFromU8 } = await import("fflate"), { Graphviz } = await import("@hpcc-js/wasm-graphviz");
  const S = (body, a = 'viewBox="0 0 400 300"') => '<svg xmlns="http://www.w3.org/2000/svg" ' + a + ">" + body + "</svg>", esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  // Graphviz: 이름에 "->" 가 있어도 양 끝을 맞춘다. 상자 3(하나는 구역 안) · 선 2
  const gv = (await Graphviz.load()).dot('digraph { rankdir=LR; "a-1" [shape=box]; "a-1" -> "b->c" [label=yes]; "b->c" -> d [style=dashed]; subgraph cluster_z { label="Zone Z"; "b->c" [shape=diamond, label="ok?"] } d [shape=cylinder, label="기록"] }');
  // Mermaid: 이름에 밑줄이 있는 선 id(L_my_node_B_0), Z 없이 끝나는 원통. 상자 3 · 구역 1 · 선 2
  const node = (id, x, y, sh, t) => '<g class="node default" id="flowchart-' + id + '-1" transform="translate(' + x + "," + y + ')">' + sh + '<foreignObject x="-30" y="-12" width="60" height="24"><div xmlns="http://www.w3.org/1999/xhtml"><span><p>' + t + "</p></span></div></foreignObject></g>";
  const mm = S('<style>#m .node rect,#m .node path{fill:#ECECFF;stroke:#9370DB;}#m .flowchart-link{stroke:#333333;fill:none;}</style><g class="root"><g class="clusters"><g class="cluster" id="g1"><rect x="150" y="20" width="230" height="100"/><foreignObject x="230" y="22" width="60" height="20"><div xmlns="http://www.w3.org/1999/xhtml">묶음</div></foreignObject></g></g><g class="edgePaths"><path d="M90,75L170,75" id="L_my_node_B_0" class="flowchart-link" marker-end="url(#m_flowchart-v2-pointEnd)"/><path d="M230,75L300,75" id="L_B_DB_0" class="edge-pattern-dotted flowchart-link" marker-end="url(#m_flowchart-v2-pointEnd)"/></g><g class="edgeLabels"><g class="edgeLabel" transform="translate(130,65)"><foreignObject x="-10" y="-10" width="20" height="20"><div xmlns="http://www.w3.org/1999/xhtml">예</div></foreignObject></g></g><g class="nodes">'
    + node("my_node", 50, 75, '<rect x="-40" y="-20" width="80" height="40"/>', "밑줄") + node("B", 200, 75, '<rect x="-30" y="-20" width="60" height="40"/>', "처리") + node("DB", 335, 75, '<path d="M-30,-20a30,6 0,0,0 60,0a30,6 0,0,0 -60,0l0,40a30,6 0,0,0 60,0l0,-40"/>', "저장") + "</g></g>", 'id="m" viewBox="0 0 400 150" aria-roledescription="flowchart-v2"');
  // draw.io: 구역 안 상자는 구역 기준 좌표, 글은 HTML. 그려진 도형은 없고 원본 자료만 있다. 상자 3 · 구역 1 · 선 2(하나는 옆으로 20 떨어진 글)
  const model = '<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/><mxCell id="z" value="Zone" style="swimlane;" vertex="1" parent="1"><mxGeometry x="0" y="100" width="200" height="120" as="geometry"/></mxCell><mxCell id="a" value="Lamp&lt;br&gt;on&amp;nbsp;now" style="rounded=1;html=1;" vertex="1" parent="1"><mxGeometry x="40" y="0" width="120" height="40" as="geometry"/></mxCell><mxCell id="b" value="Inner" style="html=1;" vertex="1" parent="z"><mxGeometry x="40" y="40" width="120" height="40" as="geometry"/></mxCell><mxCell id="c" value="Far" style="rhombus;" vertex="1" parent="1"><mxGeometry x="300" y="130" width="100" height="60" as="geometry"/></mxCell><mxCell id="e1" value="Yes" style="endArrow=block;endFill=0;" edge="1" parent="1" source="a" target="b"><mxGeometry y="20" relative="1" as="geometry"/></mxCell><mxCell id="e2" style="edgeStyle=orthogonalEdgeStyle;" edge="1" parent="1" source="b" target="c"><mxGeometry relative="1" as="geometry"/></mxCell></root></mxGraphModel>';
  const dio = t => S('<rect x="0" y="0" width="1" height="1"/>', 'viewBox="0 0 401 221" content="' + esc('<mxfile><diagram id="p">' + t + "</diagram></mxfile>") + '"');
  // abc:diagram: 관계는 metadata 의 edge 에만 있다. 둘째 표본은 생명선 2 · 메시지 2(순서 그림)
  const abc = t => S('<metadata><abc:diagram xmlns:abc="https://abc.sumzip.com/ns/diagram"><![CDATA[<diagram><page>' + t + "</page></diagram>]]></abc:diagram></metadata>");
  const box = (id, x, y, w, h, t, a = "") => '<node id="' + id + '" x="' + x + '" y="' + y + '" w="' + w + '" h="' + h + '" ' + a + "><label>" + t + "</label></node>", end = (r, n, p = "") => '<end role="' + r + '" node="' + n + '"' + (p && ' port="' + p + '"') + "/>";
  const dep = abc(box("h", 0, 0, 300, 200, "호스트") + box("s", 30, 60, 100, 50, "서비스", 'parent="h"') + box("d", 180, 60, 100, 50, "main.db", 'parent="h"') + '<edge id="e" kind="dependency">' + end("source", "s") + end("target", "d") + "<label>저장</label></edge>");
  const seq = abc(box("p", 0, 0, 100, 400, "화면", 'shape="sequence/participant"') + box("q", 200, 0, 100, 400, "서버", 'shape="sequence/participant"') + '<edge id="m1" kind="message">' + end("source", "p", "0.5,0.25") + end("target", "q", "0.5,0.25") + '<label>요청</label></edge><edge id="m2" kind="reply">' + end("source", "q", "0.5,0.5") + end("target", "p", "0.5,0.5") + "<label>응답</label></edge>");
  // abc:diagram ERD: 관계 수는 startMark · endMark, 키는 row 의 key 에 있다. 관계 수 1 · 0..N, 화살촉 없음
  const cols = (id, x, t, rows) => '<node id="' + id + '" shape="entity-relationship/entity" x="' + x + '" y="0" w="180" h="90"><label>' + t + '</label><compartment kind="col">' + rows.map(([n, k]) => '<row name="' + n + '" type="INT" key="' + k + '"/>').join("") + "</compartment></node>";
  const erd = abc(cols("u", 0, "users", [["uid", "PK"], ["age", ""]]) + cols("o", 380, "orders", [["oid", "PK,FK"], ["owner", "FK"]]) + '<edge id="r" kind="entity-relationship/one-to-many-relationship" startMark="oneOnly" endMark="zeroMany">' + end("source", "u") + end("target", "o") + "</edge>");
  // 모르는 도구: 상자 2 · 선 1 은 짐작하고, 상자가 없는 그림은 그림 그대로 넣는다
  const unk = S('<g transform="translate(10,10)"><rect width="100" height="50" fill="#fff" stroke="#000"/><text x="50" y="30" text-anchor="middle">Left</text><rect x="200" width="100" height="50" fill="#fff" stroke="#000"/><text x="250" y="30" text-anchor="middle">Right</text><path d="M100,25H200" stroke="#000" fill="none"/></g>');
  const pie = '<?xml version="1.0"?>\n<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">\n' + S('<path d="M20,100C40,20 160,20 180,100Z" fill="#cc3300"/><path d="M20,100C40,180 160,180 180,100Z" fill="#0033cc"/>', 'viewBox="0 0 200 200"');
  // 원본에서 상자 뒤로 지나가는 세로선(생명선): 상자 "Step" 위아래의 두 토막(30~80, 110~200)만 그린다. 옆을 지나는 화살표는 상자에 끌려가 기울지 않는다(y 72)
  const lifeM = '<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/><mxCell id="l" style="endArrow=none;" edge="1" parent="1" source="t"><mxGeometry relative="1" as="geometry"><mxPoint x="50" y="200" as="targetPoint"/></mxGeometry></mxCell><mxCell id="t" value="Top" vertex="1" parent="1"><mxGeometry x="0" y="0" width="100" height="30" as="geometry"/></mxCell><mxCell id="s" value="Step" vertex="1" parent="1"><mxGeometry x="10" y="80" width="80" height="30" as="geometry"/></mxCell><mxCell id="m" value="" edge="1" parent="1"><mxGeometry relative="1" as="geometry"><mxPoint x="200" y="72" as="sourcePoint"/><mxPoint x="58" y="72" as="targetPoint"/></mxGeometry></mxCell></root></mxGraphModel>';
  // 색을 CSS 변수 · color-mix() 로 적은 그림(Mermaid 13 원 그래프)을 그림 그대로 넣을 때: 검게 칠해지지 않아야 한다. 기대색은 흰색과 반씩 섞은 값
  { const s = S('<path d="M20,100C40,20 160,20 180,100Z" fill="var(--a)"/><path d="M20,100C40,180 160,180 180,100Z" fill="var(--b)"/>', 'viewBox="0 0 200 200" style="--a:var(--x,color-mix(in srgb,var(--bg) 50%,#e879f9));--b:color-mix(in srgb,var(--bg) 50%,#2dd4bf);--bg:var(--y,#ffffff)"');
    const vr = await render([{ name: "vars", source: s }], { outDir: path.join(out, "vars"), png: false }), v = fs.readFileSync(vr.files.find(f => f.endsWith(".svg")), "utf8"), inner = Buffer.from(/base64,([^"]+)/.exec(v)[1], "base64").toString("utf8");
    check(!/var\(|color-mix\(/.test(inner.replace(/style="[^"]*"/, "")) && inner.includes('fill="#f4bcfc"') && inner.includes('fill="#96eadf"'), "picture: CSS variables and color-mix() are turned into real colours"); }
  // 한 상자의 같은 변에 서로 다른 높이로 닿는 선: 가운데 한 점에 모으지 않고 연결점을 더해 붙인다. 기대값: 왼쪽 표의 0.2 · 0.8 높이
  { const t = (id, x, y) => '<node id="' + id + '" shape="entity-relationship/entity" x="' + x + '" y="' + y + '" w="180" h="100"><label>' + id + '</label><compartment kind="col"><row name="' + id + '_id" type="INT" key="PK"/></compartment></node>';
    const rel = (id, to, at) => '<edge id="' + id + '" kind="entity-relationship/one-to-many-relationship" startMark="oneOnly" endMark="zeroMany">' + end("source", "a", "1," + at) + end("target", to, "0,0.5") + "</edge>";
    const pr = await render([{ name: "ports", source: abc(t("a", 0, 100) + t("b", 400, 0) + t("c", 400, 200) + rel("r1", "b", "0.2") + rel("r2", "c", "0.8")) }], { outDir: path.join(out, "ports"), pptx: path.join(out, "ports", "p.pptx"), png: false, layout: "builtin" });
    const x = strFromU8(unzipSync(fs.readFileSync(path.join(out, "ports", "p.pptx")))["ppt/slides/slide1.xml"]), st = [...x.matchAll(/<a:stCxn id="(\d+)" idx="(\d+)"/g)].map(m => m[2]).sort().join(), a = x.slice(x.indexOf('name="Anchor a"'), x.indexOf("</p:sp>", x.indexOf('name="Anchor a"'))), H = Number((/<a:ext cx="\d+" cy="(\d+)"/.exec(a) || [])[1]);
    // 연결점은 선 · 채움이 없는 밑받침 도형에 두고, 그 위에 보통 상자를 얹어 안쪽 묶음으로 만든다
    const base = x.slice(x.indexOf('name="Anchor a"'), x.indexOf("</p:sp>", x.indexOf('name="Anchor a"'))), top = x.slice(x.indexOf('name="a"', x.indexOf('name="Anchor a"'))), id = (/<p:cNvPr id="(\d+)" name="Anchor a"/.exec(x) || [])[1];
    check(base.includes("<a:custGeom>") && base.includes("<a:noFill/><a:ln><a:noFill/></a:ln>") && /^name="a"[\s\S]{0,300}<a:prstGeom prst="rect">/.test(top) && x.includes('<a:stCxn id="' + id + '"') && /<p:grpSp>(?:(?!<\/p:grpSp>|<p:sp>)[\s\S])*<p:grpSp>/.test(x), "connection points sit on an invisible base under the box, inside a nested group");
    const at = [...a.matchAll(/<a:cxn ang="\d+"><a:pos x="\d+" y="(\d+)"/g)].map(m => (m[1] / H).toFixed(1)).join();
    check(/ 2 glued/.test(pr.report) && st === "4,5" && at === "0.0,0.5,1.0,0.5,0.2,0.8", "two lines on one side keep their heights and stay glued (idx " + st + ", sites " + at + ")"); }
  // Mermaid 원 그래프: 그림 한 장이 아니라 조각 · 범례 · 글자를 따로 고칠 수 있는 도형으로. 기대값: 40% 조각은 270°→54°, 60% 조각은 54°→270°
  { const slice = (d, f) => '<path d="' + d + '" fill="' + f + '" class="pieCircle"/>', key = (y, f, t) => '<g class="legend" transform="translate(216,' + y + ')"><rect width="18" height="18" style="fill: ' + f + '; stroke: ' + f + ';"/><text x="22" y="14">' + t + "</text></g>";
    const s = S('<g transform="translate(225,225)">' + slice("M0,-185A185,185,0,0,1,108.74,149.668L0,0Z", "#ECECFF") + slice("M108.74,149.668A185,185,0,1,1,0,-185L0,0Z", "#ffffde") + '<text transform="translate(132,-43)" style="text-anchor: middle;">40%</text><text x="0" y="-200" class="pieTitleText" style="text-anchor: middle;">비율</text>' + key(-22, "rgb(236, 236, 255)", "가") + key(0, "rgb(255, 255, 222)", "나") + "</g>", 'viewBox="0 0 528 450" aria-roledescription="pie"');
    const pr = await render([{ name: "pie", source: s }], { outDir: path.join(out, "pie"), pptx: path.join(out, "pie", "p.pptx"), png: false, layout: "builtin" });
    const x = strFromU8(unzipSync(fs.readFileSync(path.join(out, "pie", "p.pptx")))["ppt/slides/slide1.xml"]), adj = [...x.matchAll(/<a:prstGeom prst="pie"><a:avLst><a:gd name="adj1" fmla="val (\d+)"\/><a:gd name="adj2" fmla="val (\d+)"/g)].map(m => Math.round(m[1] / 60000) + ">" + Math.round(m[2] / 60000)).join();
    check(adj === "270>54,54>270" && !x.includes("<p:pic>") && ["비율", "40%", "가", "나"].every(t => x.includes("<a:t>" + t + "</a:t>")) && (x.match(/name="Legend/g) || []).length === 2, "Mermaid pie: editable slices, legend and text, not a picture (" + adj + ")"); }
  // Mermaid 가 아닌 부채꼴 원 그래프(상대 좌표 명령 포함)와 조각이 하나뿐인 원 그래프. 기대값: 270°→0°, 0°→270°
  { const two = S('<path d="M100,100L100,20A80,80 0 0 1 180,100Z" fill="#cc3300"/><path d="M100,100l80,0a80,80 0 1 1 -80,-80z" fill="#0033cc"/><rect x="200" y="20" width="14" height="14" fill="#cc3300"/><text x="220" y="32">Red</text>', 'viewBox="0 0 300 200"');
    const one = S('<g transform="translate(225,225)"><path d="M0,-185A185,185,0,1,1,0,185A185,185,0,1,1,0,-185Z" fill="#ECECFF" class="pieCircle"/><text x="0" y="0">100%</text></g>', 'viewBox="0 0 528 450" aria-roledescription="pie"');
    const pr = await render([{ name: "two", source: two }, { name: "one", source: one }], { outDir: path.join(out, "pie2"), pptx: path.join(out, "pie2", "p.pptx"), png: false, layout: "builtin" }), Zp = unzipSync(fs.readFileSync(path.join(out, "pie2", "p.pptx"))), a = strFromU8(Zp["ppt/slides/slide1.xml"]), b = strFromU8(Zp["ppt/slides/slide2.xml"]);
    const adj = [...a.matchAll(/name="adj1" fmla="val (\d+)"\/><a:gd name="adj2" fmla="val (\d+)"/g)].map(m => Math.round(m[1] / 60000) + ">" + Math.round(m[2] / 60000)).join();
    check(adj === "270>0,0>270" && a.includes('name="Legend Red"') && !a.includes("<p:pic>") && b.includes('name="Slice"><') === false && /name="Slice"[\s\S]{0,400}prst="ellipse"/.test(b) && !b.includes("<p:pic>"), "pies from other tools and a single-slice pie are editable shapes (" + adj + ")"); }
  // 원본 자료 없이 내보낸 draw.io · abc:diagram 은 다시 내보내는 방법을 알린다
  { const boxes = '<rect width="100" height="50" fill="#fff" stroke="#000"/><text x="50" y="30">A</text>';
    const pr = await render([{ name: "nodio", source: S('<switch><g requiredFeatures="http://www.w3.org/TR/SVG11/feature#Extensibility"/></switch>' + boxes) }, { name: "noddbm", source: S('<defs><filter id="abcShadow"/></defs>' + boxes) }], { outDir: path.join(out, "hint"), pptx: null, png: false, layout: "builtin" });
    check(/\[nodio\][^\n]*\n  - source missing: .*Include a copy of my diagram/.test(pr.report) && /\[noddbm\][^\n]*\n  - source missing: .*abc:diagram/.test(pr.report), "draw.io and abc:diagram exports without their data tell how to export again"); }
  const dir = path.join(out, "svgs"), src = { gv, mm, dio: dio(model), dioz: dio(btoa(String.fromCharCode(...deflateSync(strToU8(encodeURIComponent(model)))))), dep, seq, erd, unk, life: dio(lifeM), pie };
  const sr = await render(Object.entries(src).map(([name, source]) => ({ name, source })), { outDir: dir, pptx: path.join(dir, "s.pptx"), layout: "builtin" });
  const Z = unzipSync(fs.readFileSync(path.join(dir, "s.pptx"))), names = Object.keys(src), page = n => strFromU8(Z["ppt/slides/slide" + (names.indexOf(n) + 1) + ".xml"]), svg = n => fs.readFileSync(path.join(dir, n + ".svg"), "utf8"), head = n => sr.report.split("\n").find(l => l.startsWith("[" + n + "] ")) || "";
  const want = { gv: "svg from Graphviz, 3 box(es), 2 glued", mm: "svg from Mermaid, 3 box(es), 2 glued", dio: "svg from draw.io, 3 box(es), 2 glued", dioz: "svg from draw.io, 3 box(es), 2 glued", dep: "svg from abc:diagram, 2 box(es), 1 glued", seq: "svg from abc:diagram, 4 box(es), 0 glued", erd: "svg from abc:diagram, 2 box(es), 1 glued", unk: "svg from unknown tool (guessed), 2 box(es), 1 glued", life: "svg from draw.io, 2 box(es), 0 glued", pie: "svg from unknown tool (picture), 0 box(es), 0 glued" };
  const off = names.filter(n => !head(n).includes(want[n])).map(n => head(n) + " (want " + want[n] + ")"); check(!off.length, "SVG from Graphviz, Mermaid, draw.io (plain and compressed), abc:diagram and unknown tools: boxes and glued lines " + off.join("; "));
  // 연결선이 가리키는 도형의 이름으로 양 끝과 방향을 본다
  const ends = n => { const x = page(n), id = Object.fromEntries([...x.matchAll(/<p:cNvPr id="(\d+)" name="([^"]*)"/g)].map(m => [m[1], m[2]])), text = i => { const at = x.indexOf('<p:cNvPr id="' + i + '"'), s = x.slice(at, x.indexOf("</p:sp>", at)); return [...s.matchAll(/<a:t>([^<]*)</g)].map(m => m[1]).join(" ") || id[i]; }; return [...x.matchAll(/<a:stCxn id="(\d+)"[^>]*\/><a:endCxn id="(\d+)"/g)].map(m => text(m[1]) + ">" + text(m[2])).sort().join("; "); };
  const wantEnds = { gv: "a-1>ok?; ok?>기록", mm: "밑줄>처리; 처리>저장", dep: "서비스>main.db", unk: "Left>Right" }, badEnds = Object.keys(wantEnds).filter(n => ends(n) !== wantEnds[n]).map(n => n + ": " + ends(n)); check(!badEnds.length, "line ends and directions match the source " + badEnds.join(" | "));
  check(ends("dio") === ends("dioz") && svg("dio") === svg("dioz") && !svg("dio").includes("nbsp"), "draw.io: compressed source gives the same picture, no HTML entity left (" + ends("dio") + ")");
  check(["Zone Z", "yes"].every(t => svg("gv").includes(">" + t + "<")) && ["묶음", "예"].every(t => svg("mm").includes(">" + t + "<")) && ["Zone", "Yes"].every(t => svg("dio").includes(">" + t + "<")) && ["호스트", "저장"].every(t => svg("dep").includes(">" + t + "<")), "zone names and arrow labels are kept");
  const et = [...svg("erd").matchAll(/<text[^>]*>([^<]*)</g)].map(m => m[1]), wantEt = ["1", "0..N", "# uid INT", "age INT", "# → oid INT", "→ owner INT"], lost = wantEt.filter(t => et.filter(u => u === t).length !== 1);
  check(!lost.length && !/<a:(head|tail)End type="(triangle|arrow|stealth)"/.test(page("erd")), "abc:diagram ERD: cardinalities and key marks from the source, no arrowhead " + (lost.length ? "missing " + lost.join(", ") + " in " + et.join(" | ") : ""));
  const ty = t => Number((new RegExp('<text x="[\\d.]+" y="([\\d.]+)"[^>]*>' + t + "<").exec(svg("seq")) || [])[1]); check(ty("응답") - ty("요청") > 80 && ty("응답") - ty("요청") < 120, "abc:diagram sequence: messages at the height given by their port (" + (ty("응답") - ty("요청")).toFixed(0) + "px apart, 100 in the source)");
  const seg = [...svg("life").matchAll(/<path d="M ([^"]+)" fill="none"/g)].map(m => m[1].split(" L ").map(q => q.split(",").map(Number))), vert = seg.filter(q => Math.abs(q[0][0] - q[q.length - 1][0]) < 1).map(q => Math.round(Math.abs(q[0][1] - q[q.length - 1][1]))).sort((a, b) => a - b), hor = seg.filter(q => Math.abs(q[0][0] - q[q.length - 1][0]) > 50);
  check(vert.join() === "50,90" && hor.length === 1 && Math.abs(hor[0][0][1] - hor[0][1][1]) < 0.5, "a line behind a box is drawn only outside it, a free arrow near a box stays level (" + vert.join() + ")");
  check(/^  - guessed: unknown tool/m.test(sr.report) && /^  - picture: unknown tool/m.test(sr.report) && !/ - OK$/.test(head("unk")) && !/ - OK$/.test(head("pie")), "guessed and picture results are never reported as OK");
  const rel = strFromU8(Z["ppt/slides/_rels/slide" + names.length + ".xml.rels"]), rid = (/<p:pic>[\s\S]*?r:embed="([^"]+)"/.exec(page("pie")) || [])[1], tgt = (new RegExp('Id="' + rid + '"[^>]*Target="\\.\\./([^"]+)"').exec(rel) || [])[1];
  check(rid && tgt && Z["ppt/" + tgt]?.[1] === 0x50 && /Extension="png"/.test(strFromU8(Z["[Content_Types].xml"])), "picture: the pptx slide holds the image file it points to (" + tgt + ")");
  const { makeTestDeck, checkDeck } = await import("./deck.mjs"), dk = path.join(dir, "deck.pptx"), dko = path.join(dir, "deck-out.pptx"); fs.writeFileSync(dk, makeTestDeck("Arial"));
  const dr = await render([{ name: "pie", source: pie, slide: 2, slot: "flow" }], { outDir: path.join(dir, "d"), png: false, layout: "builtin", deck: dk, pptx: dko }), Zd = unzipSync(fs.readFileSync(dko)), // 그림에는 연결선이 없고, 그림 파일 · 관계 · 종류 목록이 한 줄씩 느는 것이 정상이다. 그 밖의 문제만 남긴다
    odd = checkDeck(fs.readFileSync(dk), fs.readFileSync(dko)).problems.filter(p => !/^new file in output: ppt\/media\/combo_slide2_\S+\.png$|^changed outside slides: (\[Content_Types\]\.xml|ppt\/slides\/_rels\/slide2\.xml\.rels)$|slide2\.xml: no glued connectors$/.test(p));
  check(/deck: 1 of 1/.test(dr.report) && !odd.length && Object.keys(Zd).some(k => /^ppt\/media\/combo_slide2_.*\.png$/.test(k)) && /relationships\/image/.test(strFromU8(Zd["ppt/slides/_rels/slide2.xml.rels"])), "deck: a picture is put on the slide with its file, nothing else changed " + odd.join("; ")); }

// 3-1) 망가졌거나 일부러 꼬아 놓은 입력 (PR 전 검토에서 재현한 것)
{
  const { unzipSync, strFromU8 } = await import("fflate"), d = path.join(out, "bad"), t0 = Date.now();
  const S = body => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300">' + body + "</svg>";
  const run = async (list, extra = {}) => render(list.map(([name, source]) => ({ name, source })), { outDir: d, png: false, layout: "builtin", ...extra });
  const slides = f => Object.entries(unzipSync(fs.readFileSync(path.join(d, f)))).filter(([n]) => /slide\d+\.xml$/.test(n)).map(([, v]) => strFromU8(v)).join("");
  await run([["col", S('<path d="M200,150 L200,50 A100,100 0 0 1 300,150 Z" fill="red"/><path d="M200,150 L300,150 A100,100 0 1 1 200,50 Z" fill="#4682b480" stroke="rgb(300,0,0)"/>')],
    ["num", S('<rect x="1e30" y="10" width="80" height="40"/><rect x="10" y="10" width="80" height="40" fill="#fff" stroke="#000"/><rect x="10" y="200" width="80" height="40" fill="#fff" stroke="#000"/><line x1="50" y1="50" x2="50" y2="200" stroke="#000"/><text x="20" y="30">A&#1;</text><text x="20" y="220">B</text>')]], { pptx: path.join(d, "a.pptx") });
  const xml = slides("a.pptx"), colors = [...xml.matchAll(/<a:srgbClr val="([^"]*)"/g)].map(m => m[1]);
  check(colors.includes("FF0000") && colors.includes("4682B4") && colors.every(c => /^[0-9A-F]{6}$/.test(c)), "colour names, alpha and out-of-range rgb give 6-digit srgbClr (" + [...new Set(colors)].join() + ")");
  check(!/NaN|Infinity|e\+\d|[\x00-\x08\x0B\x0C\x0E-\x1F]/.test(xml), "huge coordinates and control characters do not reach the slide XML");
  const loop = '<g id="a">' + '<use href="#a"/>'.repeat(40) + '</g><rect width="50" height="50" style="--a:var(--a) var(--a)" fill="var(--a)"/>';
  await run([["loop", S(loop)]]);
  const many = "<style>" + [...Array(60)].map((_, i) => ".c" + i + "{fill:var(--x)}").join("") + "</style>";
  await run([["many", S(many + '<path style="--x:#ff8800" class="c59" d="M10,10 C60,0 90,90 10,90 Z"/>')]]);
  check(!fs.readFileSync(path.join(d, "many.svg"), "utf8").includes("var(") && !/var\(/.test(Buffer.from((/base64,([^"]+)/.exec(fs.readFileSync(path.join(d, "many.svg"), "utf8")) || [, ""])[1], "base64").toString()), "more than 40 var() in one style sheet are all resolved");
  const mixed = await render([{ name: "nons", source: '<svg viewBox="0 0 200 200"><path d="M10,10 C60,0 90,90 10,90 Z" fill="#336699"/></svg>' }, { name: "broken", source: "<svg " + "<" }, { name: "ok", source: inputs[0].source }], { outDir: d, layout: "builtin", pptx: path.join(d, "m.pptx") });
  check(["nons.png", "ok.png", "m.pptx"].every(f => fs.existsSync(path.join(d, f))), "an SVG without xmlns is drawn and a broken input does not stop the others");
  const half = await render([{ name: "ok", source: inputs[0].source }, { name: "bad", source: "<svg " + "<" }], { outDir: d, png: false, layout: "builtin" });
  check(!half.ok && !/All checks passed/.test(half.report) && half.diagrams.some(x => x.name === "bad" && /^failed: /.test(x.warnings[0])), "a failed diagram is never reported as passed");
  await run([["vb", '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 -400 300"><rect x="10" y="10" width="80" height="40" fill="#fff" stroke="#000"/><rect x="10" y="200" width="80" height="40" fill="#fff" stroke="#000"/><line x1="50" y1="50" x2="50" y2="200" stroke="#000"/><g transform="scale(1e30)"><text x="1" y="1">z</text></g><text x="20" y="30">A</text><text x="20" y="220">B</text></svg>']], { pptx: path.join(d, "v.pptx") });
  check(!/NaN|Infinity|e\+\d|="-\d{6,}"/.test(slides("v.pptx")), "negative viewBox and scaled text do not break the slide XML");
  await run([["uni", "@startuml\nactor \"A<U+FFFFFF><U+0001>\" as a\nusecase \"B\" as b\na --> b\n@enduml"]]);
  await run([["pi", "<?a b?>".repeat(28) + "x"]]).catch(() => {});
  check(Date.now() - t0 < 20000, "cyclic var() / <use>, bad code points and many declarations finish quickly (" + (Date.now() - t0) + " ms)");
}

// 3-6) v0.9.0 검토에서 재현한 결함 9건과 더 찾은 5건 (v0.9.1), PR #19 에 남긴 4건(15~18), 그 뒤 3건(19~21, v0.9.2). 기대값은 입력에서 손으로 적었다. 결함 하나가 예외로 멈춰도 나머지를 본다
{ const { unzipSync, strFromU8 } = await import("fflate"), { spawnSync } = await import("child_process"), { makeTestDeck } = await import("./deck.mjs"), { toPlantuml, findPlantuml, runPlantuml } = await import("../src/plantuml-run.js");
  const base = path.join(out, "v091"), dirOf = n => { const d = path.join(base, n); fs.mkdirSync(d, { recursive: true }); return d; }, L = (...a) => a.join("\n"), read = f => fs.existsSync(f) ? fs.readFileSync(f, "utf8") : "";
  const part = async (n, fn) => { try { await fn(dirOf(n)); } catch (e) { check(false, n + " stopped: " + e.message.trim()); } };
  const go = (list, dir, o = {}) => render(list, { outDir: dir, png: false, layout: "builtin", ...o }), noCase = process.platform === "win32" || process.platform === "darwin";
  const texts = s => [...s.matchAll(/<text x="([\d.]+)" y="([\d.]+)"[^>]*>([^<]*)</g)].map(m => ({ x: +m[1], y: +m[2], t: m[3] })), has = (s, t) => texts(s).some(q => q.t === t);
  const zones = s => [...s.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)" rx="8"/g)].map(m => { const [x, y, w, h] = m.slice(1).map(Number); return { x, y, w, h }; });
  const mcpCall = (args, name = "render_diagram") => JSON.parse(spawnSync(process.execPath, [path.join(root, "bin", "mcp.js")], { input: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }) + "\n", encoding: "utf8" }).stdout.trim() || "{}");
  const box = t => 'rectangle "' + t + '" as a', G = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 200"><rect x="10" y="10" width="80" height="40" fill="#fff" stroke="#000"/><text x="20" y="35">A</text><rect x="180" y="10" width="80" height="40" fill="#fff" stroke="#000"/><text x="190" y="35">B</text><path d="M90 30 L180 30" stroke="#000" fill="none"/></svg>';

  await part("1 original SVG", async d => {
    const f = path.join(d, "Pic.SVG"); fs.writeFileSync(f, G); await go([{ name: "Pic", source: G, path: f }], d);
    check(read(f) === G && fs.readdirSync(d).includes(noCase ? "Pic_combo.svg" : "Pic.svg"), "Pic.SVG in the output folder is kept, the result is another file (" + fs.readdirSync(d) + ")");
    const g = path.join(d, "low.svg"); fs.writeFileSync(g, G);
    if (noCase) { await go([{ name: "low", source: G, path: g }], path.join(path.dirname(d), path.basename(d).toUpperCase())); check(read(g) === G && fs.existsSync(path.join(d, "low_combo.svg")), "an original in a folder written in other letter case is kept"); }
    // 다른 입력의 결과 이름이 원본과 같을 때: 결과 fig.svg · fig_combo.svg 가 모두 원본이다
    for (const n of ["fig.svg", "fig_combo.svg"]) fs.writeFileSync(path.join(d, n), G);
    await go([{ name: "fig", source: box("puml") }, ...["fig", "fig_combo"].map(n => ({ name: n, source: G, path: path.join(d, n + ".svg") }))], d);
    check(["fig.svg", "fig_combo.svg"].every(n => read(path.join(d, n)) === G), "no result is written over any input SVG"); });

  await part("2 files copy", async d => {
    const src = path.join(d, "src"), to = path.join(d, "to"); for (const p of [src, to]) fs.mkdirSync(p);
    fs.writeFileSync(path.join(src, "x.puml"), box("new")); fs.writeFileSync(path.join(to, "x.puml"), "other original"); fs.writeFileSync(path.join(src, "y.puml"), box("y"));
    const r = mcpCall({ files: ["x", "y"].map(n => path.join(src, n + ".puml")), out_dir: to, pptx: "", layout: "builtin" }).result.content[0].text;
    check(read(path.join(to, "x.puml")) === "other original" && /x\.puml.*not overwritten/.test(r) && !/y\.puml.*not overwritten/.test(r) && read(path.join(to, "y.puml")) === box("y") && has(read(path.join(to, "x.svg")), "new"), "MCP files: another x.puml in out_dir is kept and reported");
    mcpCall({ diagrams: [{ name: "x", puml: box("again") }], out_dir: to, pptx: "", layout: "builtin" }); check(read(path.join(to, "x.puml")) === box("again"), "MCP diagrams: the .puml is still replaced on a redraw"); });

  await part("3 same name", async d => {
    const same = [["same", "one"], ["Same", "two"], ["same", "three"]], r = await go(same.map(([name, t]) => ({ name, source: box(t) })), d, { png: true });
    check(["same", "Same_2", "same_3"].every((n, i) => has(read(path.join(d, n + ".svg")), same[i][1]) && fs.existsSync(path.join(d, n + ".png"))) && /Same_2/.test(r.report.split("\n").find(l => /same name/.test(l)) || ""), "same names (letter case too): _2, _3 and a line in the report");
    const m = mcpCall({ diagrams: [{ name: "m", puml: box("one") }, { name: "m", puml: box("two") }], out_dir: path.join(d, "m"), pptx: "", layout: "builtin" }).result.content[0].text;
    check(read(path.join(d, "m", "m.puml")) === box("one") && read(path.join(d, "m", "m_2.puml")) === box("two") && /m_2/.test(m), "MCP: the .puml files get the same names");
    const dk = path.join(d, "deck.pptx"), dko = path.join(d, "o.pptx"), slide = n => strFromU8(unzipSync(fs.readFileSync(dko))["ppt/slides/slide" + n + ".xml"]); fs.writeFileSync(dk, makeTestDeck("Arial"));
    const r2 = await go([{ name: "s", source: box("one"), slide: 1, slot: "diagram" }, { name: "s", source: box("two"), slide: 2, slot: "flow" }], d, { deck: dk, pptx: dko });
    check(/deck: 2 of 2/.test(r2.report) && slide(1).includes(">one<") && slide(2).includes(">two<"), "deck: two diagrams of one name go to their own slots");
    for (const n of ["a", "b"]) { fs.mkdirSync(path.join(d, n)); fs.writeFileSync(path.join(d, n, "f.puml"), box("from " + n)); }
    const files = ["a", "b"].map(n => path.join(d, n, "f.puml")), ok2 = () => slide(1).includes(">from a<") && slide(2).includes(">from b<");
    fs.rmSync(dko); mcpCall({ files, places: [{ name: "f", slide: 1, slot: "diagram" }, { name: "f", slide: 2, slot: "flow" }], out_dir: path.join(d, "p"), deck: dk, pptx: dko, layout: "builtin" }); check(ok2(), "MCP places: the second f goes to the second place");
    fs.rmSync(dko); spawnSync(process.execPath, [path.join(root, "bin", "cli.js"), ...files, "--out", path.join(d, "c"), "--no-png", "--layout", "builtin", "--deck", dk, "--pptx", dko, "--place", "f=1:diagram", "--place", "f=2:flow"]); check(ok2(), "CLI --place: the second f goes to the second place"); });

  await part("4 nested zones", async d => {
    const src = { nest: L('rectangle "Outer" as o {', 'rectangle "Inner" as i {', 'rectangle "x" as x', "}", 'rectangle "y" as y', "}", 'rectangle "w" as w', "x --> y", "y --> w"),
      edge: L('rectangle "w" as w', 'rectangle "Outer" as o {', 'rectangle "Inner" as i {', 'rectangle "x" as x', "}", 'rectangle "y" as y', "}", 'rectangle "v" as v', "w --> o : into", "o --> v : out", "y --> i"),
      self: L('rectangle "Zone" as z {', 'rectangle "x" as x', "}", 'rectangle "y" as y', "x --> z : own", "x --> y") };
    src.lr = "left to right direction\n" + src.edge;
    src.long = L("left to right direction", 'rectangle "Outer" as o {', 'rectangle "Inner" as i {', 'rectangle "first" as s1', "}", 'rectangle "second" as s2', "}", ...[...Array(9)].map((_, k) => 'rectangle "step number ' + (k + 3) + '" as s' + (k + 3)), ...[...Array(10)].map((_, k) => "s" + (k + 1) + " --> s" + (k + 2)));
    const pp = path.join(d, "n.pptx"), r = await go(Object.entries(src).map(([name, source]) => ({ name, source })), d, { pptx: pp }), svg = n => read(path.join(d, n + ".svg")), sec = n => r.report.split("\n[" + n + "] ")[1].split("\n[")[0];
    const at = (n, t) => texts(svg(n)).find(q => q.t === t), inZ = (z, p) => p.x > z.x && p.x < z.x + z.w && p.y > z.y && p.y < z.y + z.h, inR = (o, i) => i.x > o.x && i.y > o.y && i.x + i.w < o.x + o.w && i.y + i.h < o.y + o.h;
    for (const n of ["nest", "edge", "lr"]) { const z = zones(svg(n)); check(z.length === 2 && inR(z[0], z[1]) && inZ(z[1], at(n, "x")) && !inZ(z[1], at(n, "y")) && inZ(z[0], at(n, "y")) && !inZ(z[0], at(n, "w")), n + ": the inner zone is drawn inside the outer one, each box in its own zone"); }
    const boxes = n => (svg(n).match(/rx="6"/g) || []).length; check(boxes("edge") === 4 && boxes("lr") === 4 && boxes("self") === 2, "an arrow to a zone makes no new box (" + ["edge", "lr", "self"].map(boxes) + ", want 4,4,2)");
    // 구역으로 가는 선의 끝은 구역 테두리에 닿고, 구역 이름에 가리지 않는다
    const near = (z, [x, y]) => x >= z.x - 2 && x <= z.x + z.w + 2 && y >= z.y - 2 && y <= z.y + z.h + 2 && Math.min(Math.abs(x - z.x), Math.abs(x - z.x - z.w), Math.abs(y - z.y), Math.abs(y - z.y - z.h)) <= 2;
    for (const n of ["edge", "lr"]) { const z = zones(svg(n)), P = [...svg(n).matchAll(/<path d="M ([^"]+)" fill="none"/g)].map(m => m[1].split(" L ").map(q => q.split(",").map(Number))), hid = (q, zz, t) => Math.abs(q[1] - zz.y) < 8 && Math.abs(q[0] - zz.x - zz.w / 2) < t.length * 3;
      check(P.length === 3 && near(z[0], P[0].at(-1)) && near(z[0], P[1][0]) && near(z[1], P[2].at(-1)) && !hid(P[0].at(-1), z[0], "Outer") && !hid(P[2].at(-1), z[1], "Inner"), n + ": lines to and from a zone end on its border, clear of its name"); }
    check(!/not drawn/.test(sec("edge")) && /not drawn.*x --> z/.test(sec("self")) && !/ - OK/.test(sec("self").split("\n")[0]) && !r.ok, "a line between a zone and a box inside it is reported as not drawn");
    check(!/folded/.test(sec("long")) && zones(svg("long")).length === 2, "a flow with nested zones is not folded");
    const x2 = strFromU8(unzipSync(fs.readFileSync(pp))["ppt/slides/slide2.xml"]), zid = [...x2.matchAll(/<p:cNvPr id="(\d+)" name="Zone"/g)].map(m => m[1]), ref = [...x2.matchAll(/<a:(?:stCxn|endCxn) id="(\d+)"/g)].map(m => m[1]);
    check(zid.length === 2 && zid.every(i => ref.includes(i)), "pptx: lines are glued to the zones"); });

  await part("5 frame words", async d => {
    const words = ["alt", "opt", "loop", "par", "group", "critical", "break"], src = L('participant "A" as A', 'participant "B" as B', ...words.flatMap(w => [w + " about " + w, "A -> B : m", "end"]), "par", "A -> B : x", "else", "B -> A : y", "else last", "A -> B : z", "end");
    await go([{ name: "f", source: src }], d, { pptx: path.join(d, "f.pptx") }); const s = read(path.join(d, "f.svg")), x = strFromU8(unzipSync(fs.readFileSync(path.join(d, "f.pptx")))["ppt/slides/slide1.xml"]);
    const tabs = [...s.matchAll(/width="([\d.]+)" height="18"[^>]*\/><text [^>]*>([^<]*)</g)].map(m => [m[2], +m[1]]);
    check(tabs.map(t => t[0]).join() === [...words, "par"].join() && words.every(w => has(s, "[about " + w + "]") && x.includes("<a:t>" + w + "</a:t>")), "frames keep their own word: " + tabs.map(t => t[0]));
    check(tabs.find(t => t[0] === "alt")[1] === 40 && tabs.find(t => t[0] === "critical")[1] > 45, "a long word gets a wider tab");
    check(!s.includes(">[]<") && !x.includes(">[]<") && !has(s, "[par]") && has(s, "[last]"), "no brackets when there is no text");
    const only = await go([{ name: "o", source: L("loop 3 times", "A -> B : m", "end") }], d); check(/\[o\] sequence/.test(only.report), "loop alone still makes a sequence diagram"); });

  await part("6 deck SVG", async d => {
    const f = path.join(d, "fig.svg"), dk = path.join(d, "deck.pptx"); fs.writeFileSync(f, G); fs.writeFileSync(dk, makeTestDeck("Arial"));
    const r = await go([{ name: "fig", source: G, path: f, slide: 2, slot: "flow" }], d, { deck: dk, pptx: path.join(d, "o.pptx") }); check(/deck: 1 of 1/.test(r.report) && read(f) === G, "deck: an SVG from the output folder is placed"); });

  await part("7 min pt", async d => {
    const f = path.join(d, "a.puml"), o = path.join(d, "o"); fs.writeFileSync(f, L(box("a"), 'rectangle "b" as b', "a --> b"));
    const cli = v => spawnSync(process.execPath, [path.join(root, "bin", "cli.js"), f, "--out", o, "--no-png", "--layout", "builtin", "--size", "grow", "--pptx", path.join(o, "a.pptx"), "--min-pt", ...v], { encoding: "utf8" });
    const bad = [["abc"], ["0"], ["-1"], [""], ["Infinity"], []].filter(v => { const r = cli(v); return !(r.status === 2 && r.stderr.trim().split("\n").length === 1 && /min-pt/.test(r.stderr) && !fs.existsSync(o)); }); check(!bad.length, "CLI --min-pt: a wrong value stops with exit 2 and one line, no file " + JSON.stringify(bad));
    const good = cli(["2"]); check(good.status === 0 && fs.existsSync(path.join(o, "a.pptx")), "CLI --min-pt 2 works");
    const mo = path.join(d, "m"), mb = ["abc", 0, -1].filter(v => { const r = mcpCall({ files: [f], out_dir: mo, size: "grow", min_pt: v }).result; return !(r?.isError && /min_pt/.test(r.content[0].text) && !fs.existsSync(mo)); }); check(!mb.length, "MCP min_pt: a wrong value is an error, no file " + JSON.stringify(mb)); });

  await part("8 MCP errors", async d => {
    const r = mcpCall({ files: [path.join(d, "none.puml")], out_dir: path.join(d, "o") }); check(!r.error && r.result?.isError === true && /none\.puml/.test(r.result.content[0].text), "MCP: a missing file is a tool result with isError");
    check(mcpCall({}, "nope").error?.code === -32602, "MCP: an unknown tool name is still -32602"); });

  await part("9 title line", async () => {
    for (const nl of ["\n", "\r\n"]) { const src = ["@startuml", "", "", "  title T", "", "class A", "class B", "@enduml"].join(nl), t = toPlantuml(src, "Arial"), ls = t.s.split(/\r?\n/); check(ls.indexOf("class A") + 1 - t.off === 6 && !/title/.test(t.s), "title is blanked and line numbers stay (" + JSON.stringify(nl) + ", line " + (ls.indexOf("class A") + 1 - t.off) + ")"); }
    if (expect === "plantuml") { const t = toPlantuml(L("@startuml", "", "", "title T", "class A", "class B", "A -->> -- B", "@enduml"), "Arial"), e = runPlantuml(findPlantuml(), t.s, t.off); // 옛 판(Debian 의 1.2020)은 「Error line N」 을 쓰지 않아 보고에 줄 번호가 없다 → 번호가 있을 때만 견준다
      check(/line 7 of the \.puml/.test(e.error || "") || (/Syntax Error/.test(e.error || "") && !/at line \d/.test(e.error)), "PlantUML reports the line of the .puml, if it gives one: " + e.error); } });

  // 9건을 고치며 더 찾은 5건 (v0.9.1)
  const sec = (r, n) => (r.report.split("\n[" + n + "] ")[1] || "").split("\n[")[0], many = (o, d, x) => go(Object.entries(o).map(([name, source]) => ({ name, source })), d, x);
  await part("10 braces", async d => {
    const kinds = ["node", "component", "database"], src = Object.fromEntries(kinds.map(k => [k, L('rectangle "Outer" as o {', k + ' "Group" as n {', 'rectangle "x" as x', "}", 'rectangle "y" as y', "}", 'rectangle "w" as w', "w --> n")]));
    src.entity = L('rectangle "Outer" as o {', 'entity "Ent" as e {', "# id", 'rectangle "field" as f', "deep {", "a --> b", "}", "}", 'rectangle "y" as y', "}", 'rectangle "w" as w', "e --> w");
    const r = await many(src, d), svg = n => read(path.join(d, n + ".svg")), at = (n, t) => texts(svg(n)).find(q => q.t === t), inZ = (z, p) => p.x > z.x && p.x < z.x + z.w && p.y > z.y && p.y < z.y + z.h, boxes = n => (svg(n).match(/rx="6"/g) || []).length;
    for (const k of kinds) { const z = zones(svg(k)); check(z.length === 2 && boxes(k) === 3 && inZ(z[1], at(k, "x")) && !inZ(z[1], at(k, "y")) && inZ(z[0], at(k, "x")) && inZ(z[0], at(k, "y")) && !inZ(z[0], at(k, "w")) && has(svg(k), "Group") && !/ignored/.test(sec(r, k)), k + " { } inside a zone is a zone of its own"); }
    const z = zones(svg("entity")); check(z.length === 1 && boxes("entity") === 3 && inZ(z[0], at("entity", "Ent")) && inZ(z[0], at("entity", "y")) && !inZ(z[0], at("entity", "w")) && ["# id", "field", "a --> b"].every(t => sec(r, "entity").includes(t)) && !/ignored.*"}"/.test(sec(r, "entity")), "entity { } stays one box, its lines are reported as ignored, the outer zone goes on"); });

  await part("11 stray end", async d => {
    const A = L('participant "A" as A', 'participant "B" as B'), src = { end: L(A, "A -> B : m", "end", "B -> A : n"), els: L(A, "else x", "A -> B : m"), open: L(A, "alt one", "A -> B : m", "loop two", "B -> A : n"), extra: L(A, "alt one", "A -> B : m", "end", "end", "else late", "B -> A : n") };
    const r = await many(src, d), svg = n => read(path.join(d, n + ".svg"));
    check(["end", "open", "extra"].every(n => has(svg(n), "m") && has(svg(n), "n")) && has(svg("els"), "m"), "a stray end or else does not stop the drawing");
    check(/ignored.*"end"/.test(sec(r, "end")) && /ignored.*"else x"/.test(sec(r, "els")) && /ignored.*"end", "else late"/.test(sec(r, "extra")), "stray end and else are reported");
    check(/without "end".*"alt one".*"loop two"/.test(sec(r, "open")) && has(svg("open"), "alt") && has(svg("open"), "loop") && !/NaN|undefined/.test(svg("open")), "frames without end are drawn and reported"); });

  await part("12 CLI input", async d => {
    const f = path.join(d, "a.puml"), o = path.join(d, "o"); fs.writeFileSync(f, box("a"));
    const bad = [[path.join(d, "none.puml"), "none.puml"], ["--sizee", "--sizee"]].filter(([x, w]) => { const r = spawnSync(process.execPath, [path.join(root, "bin", "cli.js"), f, x, "--out", o, "--no-png"], { encoding: "utf8" }); return !(r.status === 2 && r.stderr.trim().split("\n").length === 1 && r.stderr.includes(w) && !fs.existsSync(o)); });
    check(!bad.length, "CLI: a missing file and an unknown option stop with exit 2 and one line, no file " + bad.map(b => b[1])); });

  await part("13 direction line", async () => {
    const pr = await import("../src/plantuml-run.js");
    for (const nl of ["\n", "\r\n"]) { const s = ["@startuml", "", "  left to right direction ", "", ":a;", "@enduml"].join(nl), t = (pr.dropDirection || (x => x.replace(/^\s*left to right direction\s*$/gm, "")))(s); check(t.split(/\r?\n/).indexOf(":a;") === 4 && !/direction/.test(t), "the direction line is blanked and line numbers stay (" + JSON.stringify(nl) + ")"); }
    if (expect === "plantuml") { const r = await go([{ name: "f", source: L("@startuml", "", "left to right direction", "", "start", ":a;", "while (more ?)", ":b;", "endwhile", "if if if", "stop", "@enduml") }], dirOf("13"), { layout: "plantuml" }), n = /at line (\d+)/.exec(r.report); check(/PlantUML layout failed/.test(r.report) && (!n || n[1] === "10"), "PlantUML error line in a flow with a direction line: " + (n ? n[1] : "none given") + " (want 10)"); } });

  await part("14 empty zone", async d => {
    const r = await many({ one: L('rectangle "Empty" as e {', "}", 'rectangle "x" as x'), two: L('rectangle "Outside" as o {', 'node "Within" as i {', "}", "}", 'rectangle "x" as x'), full: L('rectangle "Outside" as o {', 'rectangle "Within" as i {', 'rectangle "x" as x', "}", "}") }, d);
    check(/not drawn: .*"Empty"/.test(sec(r, "one")) && /not drawn: .*"Outside", "Within"/.test(sec(r, "two")) && !/ - OK/.test(sec(r, "one") + sec(r, "two")) && !/not drawn/.test(sec(r, "full")) && !r.ok, "an empty zone is reported by name, also one that holds only empty zones"); });

  // PR #19 「고치지 않은 결함」 4건. 기대값은 PlantUML 1.2026.10 이 같은 글을 그리는 모습에 맞춰 실행 전에 적었다
  const inZone = (z, p) => !!z && !!p && p.x > z.x && p.x < z.x + z.w && p.y > z.y && p.y < z.y + z.h, find = (s, t) => texts(s).find(q => q.t === t), noNaN = s => !!s && !/NaN|undefined|Infinity/.test(s);
  await part("15 package braces", async d => {
    // 기대: 구역 2개, 상자 3개. x 는 안쪽 구역, y 는 바깥 구역(안쪽 밖), w 는 모든 구역 밖
    const src = head => L('rectangle "Outer" as o {', head, 'rectangle "x" as x', "}", 'rectangle "y" as y', "}", 'rectangle "w" as w'), two = (s, name) => { const z = zones(s), [x, y, w] = ["x", "y", "w"].map(t => find(s, t)); return z.length === 2 && inZone(z[1], x) && !inZone(z[1], y) && inZone(z[0], x) && inZone(z[0], y) && !inZone(z[0], w) && inZone(z[1], find(s, name)); };
    const kinds = ["package", "folder", "frame", "cloud", "storage", "card", "artifact", "file", "stack", "hexagon", "process", "action"], drawn = Object.fromEntries(kinds.map(k => [k, L(src(k + ' "Group" as n {'), "w --> n")]));
    Object.assign(drawn, { bare: L(src("package Group {"), "w --> Group"), tight: L(src("rectangle Group{"), "w --> Group"), color: src('package "Group" #DDDDDD {') });
    const r = await many(drawn, d, { pptx: path.join(d, "p.pptx") }), svg = n => read(path.join(d, n + ".svg")), bad = Object.keys(drawn).filter(n => !(two(svg(n), "Group") && (svg(n).match(/rx="6"/g) || []).length === 3 && !/ignored|not drawn|without/.test(sec(r, n))));
    check(!bad.length, "package, folder, cloud ... { } inside a zone is a zone of its own, the outer zone goes on " + bad);
    const x1 = strFromU8(unzipSync(fs.readFileSync(path.join(d, "p.pptx")))["ppt/slides/slide1.xml"]); check(/<a:stCxn [^>]*\/><a:endCxn /.test(x1) && x1.includes("<a:t>Group</a:t>"), "pptx: the package is there and the arrow is glued to it");
    // 그리지 않는 묶음. 기대: 구역 1개(Outer), x · y 는 그 안, w 는 밖, 묶음의 첫 줄이 보고에 나오고 } 는 나오지 않는다
    const heads = { together: "together {", noname: "rectangle {", tagged: 'package "Tagged" <<AWS>> {', ns: "namespace ns {" }, r2 = await many(Object.fromEntries(Object.entries(heads).map(([n, h]) => [n, src(h)])), d);
    const one = s => { const z = zones(s), [x, y, w] = ["x", "y", "w"].map(t => find(s, t)); return z.length === 1 && inZone(z[0], x) && inZone(z[0], y) && !inZone(z[0], w) && (s.match(/rx="6"/g) || []).length === 3; };
    const b2 = Object.entries(heads).filter(([n, h]) => !(one(svg(n)) && /not drawn: group/.test(sec(r2, n)) && sec(r2, n).includes(JSON.stringify(h)) && !/"}"/.test(sec(r2, n)))).map(([n]) => n); check(!b2.length, "a group that is not drawn is reported by name and does not close the outer zone " + b2);
    // skinparam 묶음의 } 도 바깥 구역을 닫지 않는다. 묶음 이름은 무시한 줄이 많아도 보고에 남는다
    const r3 = await many({ skin: L('rectangle "Outer" as o {', "skinparam rectangle {", "BackgroundColor red", "}", 'rectangle "x" as x', 'rectangle "y" as y', "}", 'rectangle "w" as w'), lots: L(...[1, 2, 3, 4, 5, 6].map(i => "junk line " + i), src("together {")) }, d);
    check(one(svg("skin")) && !/without|"}"/.test(sec(r3, "skin")) && /not drawn: group "together \{"/.test(sec(r3, "lots")), "skinparam { } in a zone does not close it, a group name is not cut from a long report");
    if (expect === "plantuml") { const ks = kinds.slice(0, 4), r4 = await many(Object.fromEntries(ks.map(k => ["pu_" + k, drawn[k]])), d, { layout: "plantuml" }), marked = ks.every(k => /plantuml-svg DESCRIPTION/.test(sec(r4, "pu_" + k)));
      // 옛 판(Debian 의 1.2020)의 SVG 에는 구역 표시가 없어 rectangle 구역도 상자로 읽힌다(전부터 그럼) → 표시가 있을 때만 구역 모양을 본다
      const b4 = ks.filter(k => !(/plantuml-svg/.test(sec(r4, "pu_" + k)) && (!marked || two(svg("pu_" + k), "Group")) && !/not drawn|without/.test(sec(r4, "pu_" + k)))); check(!b4.length, "PlantUML layout: " + (marked ? "the same zones " : "drawn, zones not compared (old PlantUML without marks) ") + b4); } });

  await part("16 note over", async d => {
    // 기대: PlantUML 처럼 처음 나온 차례로 참여자가 된다(선언한 참여자 뒤). 이름은 위 · 아래 두 번씩
    const A = L("participant A", "participant B"), want = { one: ["A", "B", "Q"], pair: ["A", "B", "Q"], both: ["A", "B", "Q", "R"], mixed: ["A", "B", "Z", "Q", "Y"], framed: ["A", "B", "Q"], later: ["A", "B", "Q"], known: ["A", "B"], only: ["Q"] };
    const src = { one: L(A, "A -> B : m", "note over Q : memo"), pair: L(A, "A -> B : m", "note over A, Q : memo"), both: L(A, "A -> B : m", "note over Q, R : memo"), mixed: L(A, "A -> Z : m", "note over Q : memo", "B -> Y : k"), framed: L(A, "alt c", "A -> B : m", "note over Q : memo", "end"), later: L(A, "note over Q : memo", "A -> Q : m"), known: L(A, "A -> B : m", "note over A, B : memo"), only: L("opt c", "note over Q : memo", "end") };
    const r = await many(src, d, { pptx: path.join(d, "n.pptx") }), svg = n => read(path.join(d, n + ".svg")), names = ["A", "B", "Q", "R", "Z", "Y"];
    const bad = Object.keys(want).filter(n => { const t = texts(svg(n)).filter(q => names.includes(q.t)), top = Math.min(...t.map(q => q.y)), row = t.filter(q => q.y === top).sort((a, b) => a.x - b.x).map(q => q.t); return !(noNaN(svg(n)) && row.join() === want[n].join() && t.length === 2 * row.length && has(svg(n), "memo")); });
    check(!bad.length, "note over a participant that was not declared draws it, no NaN in SVG " + bad);
    const xml = Object.entries(unzipSync(fs.readFileSync(path.join(d, "n.pptx")))).filter(([k]) => /slides\/slide\d+\.xml$/.test(k)).map(([, v]) => strFromU8(v)); check(xml.length === 8 && xml.every(noNaN) && !/ignored|not drawn/.test(r.report), "note over an undeclared participant: no NaN in pptx, nothing reported as lost");
    const s = svg("pair"), mid = (find(s, "A").x + find(s, "Q").x) / 2; check(Math.abs(find(s, "memo").x - mid) < 1, "note over A, Q is centered between A and Q"); });

  await part("17 zone in a sequence", async d => {
    // 기대: 구역 이름 둘 다 보고. 참여자 · 메시지는 구역 줄이 없는 글과 똑같이 그린다
    const body = (a, b, c) => L("participant A", ...a, "participant B", "A -> B : m", ...b, "participant C", ...c, "B -> C : n"), r = await many({ z: body(['rectangle "Zone S" as s {'], ['node "Inner S" {'], ["}", "}"]), plain: body([], [], []) }, d), svg = n => read(path.join(d, n + ".svg"));
    check(/not drawn: zone "Zone S", "Inner S"/.test(sec(r, "z")) && !/ - OK/.test(sec(r, "z")) && !/not drawn/.test(sec(r, "plain")) && / - OK|low fill/.test(sec(r, "plain")), "a zone in a sequence diagram is reported by name");
    check(!!svg("z") && svg("z") === svg("plain"), "participants and messages in it are drawn as before"); });

  await part("18 zone without }", async d => {
    // 기대: 안 닫힌 구역의 이름을 바깥부터. 안쪽 } 하나만 빠지면 남은 } 가 안쪽을 닫으므로 바깥 이름이 나온다
    const O = 'rectangle "Outer" as o {', I = 'package "Inner" as i {', x = 'rectangle "x" as x', y = 'rectangle "y" as y', src = { one: L(O, x, y), both: L(O, x, I, y), inner: L(O, I, x, "}", y), seq: L("participant A", O, "participant B", "A -> B : m"), tag: L('package "Tag" <<AWS>> {', x), ent: L(O, 'entity "Ent" as e {', "# id") };
    const want = { one: '"Outer"', both: '"Outer", "Inner"', inner: '"Outer"', seq: '"Outer"', tag: '"package \\"Tag\\" <<AWS>> {"', ent: '"Outer", "Ent"' }, said = (r, n) => (/without "}": (.*?)\. /.exec(sec(r, n)) || [])[1], svg = n => read(path.join(d, n + ".svg"));
    const r = await many(src, d), bad = Object.keys(want).filter(n => said(r, n) !== want[n]).map(n => n + " " + said(r, n)); check(!bad.length && !r.ok, "a zone without } is reported by name " + bad);
    check(zones(svg("both")).length === 2 && inZone(zones(svg("both"))[1], find(svg("both"), "y")), "zones without } are still drawn");
    // 정상 입력에는 나오지 않는다: 여러 줄 메모 · 주석 · skinparam · entity 안의 중괄호
    const fine = { nest: L(O, I, x, "}", y, "}"), memo: L(O, x, "note right of x", '"a": {', '"b": 1', "},", "}", "end note", "}", y), remark: L("/' old", 'rectangle "Old" {', "'/", O, x, "}", y), skin: L("skinparam rectangle {", "BackgroundColor red", "}", O, x, "}"), ent: L(O, 'entity "Ent" as e {', "# id", "}", "}"), seq: L("participant A", "participant B", "A -> B : {", "note over A : {"),
      noend: L('rectangle "n" as note', "note --> x", "note right of x", O, x, "}", y), named: L('rectangle "l" as legend', "legend --> x", O, x, "}", y) };
    const f = await many(fine, d), odd = Object.keys(fine).filter(n => !sec(f, n) || /without "}"/.test(sec(f, n))); check(!odd.length && !/without "}"/.test(r0Report), "no such line for zones that are closed, nor for the examples " + odd);
    const kept = ["memo", "remark", "noend", "named"].filter(n => !(inZone(zones(svg(n)).at(-1), find(svg(n), "x")) && zones(svg(n)).length === 1)); check(!kept.length, "braces in notes and comments, or a note without end note, do not change the zones " + kept);
    if (expect === "plantuml") {
      const p = await many({ pone: src.one, pboth: src.both, pnest: fine.nest, pcls: L("package P {", "class A {", "+run() : void", "}", "note right of A", '"k": {', "},", "end note", "}", "class B", "A --> B") }, d, { layout: "plantuml" });
      check(said(p, "pone") === '"Outer"' && said(p, "pboth") === '"Outer", "Inner"' && (sec(p, "pboth").match(/without "}"/g) || []).length === 1 && !/without "}"/.test(sec(p, "pnest") + sec(p, "pcls")), "PlantUML layout: a zone without } is reported too, closed ones are not"); } });

  // v0.9.2: 0.9.1 뒤에 찾은 2건. 기대값은 PlantUML 1.2026.10 으로 같은 글을 그려 보고 실행 전에 적었다
  const slides = f => { const z = unzipSync(fs.readFileSync(f)); return Object.keys(z).filter(k => /slides\/slide\d+\.xml$/.test(k)).sort((a, b) => a.length - b.length || (a < b ? -1 : 1)).map(k => strFromU8(z[k])); };
  await part("19 frame without participants", async d => {
    // 참여자가 없으면 틀을 그릴 자리가 없다(PlantUML 은 문법 오류). 기대: NaN 이 없고, 틀의 이름을 바깥부터 모두 보고하고 OK 가 아니다
    const bare = { one: L("alt x", "end"), els: L("alt x", "else y", "end"), nest: L("title T", "alt x", "loop y", "end", "end"), noend: L("alt x"), half: L("alt x", "loop y", "end"), word: L("par", "end") }, want = { one: '"alt x"', els: '"alt x"', nest: '"alt x", "loop y"', noend: '"alt x"', half: '"alt x", "loop y"', word: '"par"' };
    const pp = path.join(d, "b.pptx"), r = await many(bare, d, { pptx: pp, png: true }), svg = n => read(path.join(d, n + ".svg")), said = (r, n) => (/not drawn: frame (.*?)\. /.exec(sec(r, n)) || [])[1];
    const bad = Object.keys(bare).filter(n => !(noNaN(svg(n)) && said(r, n) === want[n] && !/NaN| - OK|drawn down/.test(sec(r, n)) && r.diagrams.find(q => q.name === n).warnings.length)); check(!bad.length && !r.ok && !/NaN|Infinity/.test(r.report), "frames without any participant: no NaN in SVG and report, every frame reported by name " + bad);
    const xs = slides(pp); check(xs.length === 6 && xs.every(x => noNaN(x) && (x.match(/<a:chExt cx="0"/g) || []).length === 1) && /without "end": "alt x"/.test(sec(r, "noend")) && /without "end": "alt x"/.test(sec(r, "half")), "frames without any participant: no NaN and no zero size in pptx, a missing end is still reported");
    const dk = path.join(d, "deck.pptx"); fs.writeFileSync(dk, makeTestDeck("Arial")); const r2 = await go([{ name: "s", source: bare.one, slide: 1, slot: "diagram" }], d, { deck: dk, pptx: path.join(d, "o.pptx") }); check(!/NaN|Infinity/.test(r2.report) && noNaN(slides(path.join(d, "o.pptx"))[0]) && !r2.ok, "frames without any participant: no NaN in a deck slot");
    // 참여자가 있으면 안이 빈 틀도 그린다: PlantUML 처럼 첫 참여자 자리에서 시작해 글이 들어가는 너비로, 겹치면 바깥 틀이 안쪽 틀을 품는다
    const A = L("participant A", "participant B", "participant C"), long = "a very long condition that is wider than the only participant of this small diagram";
    const full = { empty: [L(A, "alt x", "end"), 1], both: [L(A, "alt x", "loop y", "end", "end"), 2], inner: [L(A, "alt x", "B -> C : m", "loop y", "end", "end"), 2], els: [L(A, "A -> B : m", "alt x", "else y", "end", "B -> C : n"), 1], noend: [L(A, "alt x"), 1], long: [L("participant A", "alt " + long, "end"), 1], lnest: [L(A, "alt x", "loop " + long + long, "end", "B -> C : m", "end"), 2] };
    const f = await many(Object.fromEntries(Object.entries(full).map(([n, [s]]) => [n, s])), d, { pptx: path.join(d, "f.pptx") });
    const frames = s => [...s.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)" rx="4" fill="none"/g)].map(m => { const [x, y, w, h] = m.slice(1).map(Number); return { x, y, w, h }; }).sort((a, b) => a.y - b.y), cw = t => t.length * 4;   // cw: 글 폭의 낮은 어림(11px 글자)
    const odd = Object.entries(full).filter(([n, [, k]]) => { const s = svg(n), F = frames(s), W = +/viewBox="0 0 ([\d.]+)/.exec(s)[1], a = find(s, "A");
      return !(noNaN(s) && F.length === k && !/not drawn/.test(sec(f, n)) && F.every(q => q.x > 0 && q.x < a.x && q.x + q.w > a.x && q.x + q.w <= W) && (k < 2 || (F[0].x <= F[1].x && F[0].y < F[1].y && F[0].x + F[0].w >= F[1].x + F[1].w && F[0].y + F[0].h >= F[1].y + F[1].h))
        && texts(s).filter(t => /^\[/.test(t.t)).every(t => F.some(q => t.x > q.x && t.x + cw(t.t) < q.x + q.w && t.y > q.y && t.y < q.y + q.h))); }).map(([n]) => n);
    check(!odd.length && slides(path.join(d, "f.pptx")).every(noNaN), "a frame with nothing in it is drawn from the first participant, its text fits, outer frames hold inner ones " + odd);
    const none = await many({ nil: "", title: "title T", people: A }, d, { pptx: path.join(d, "0.pptx") }); check(["nil", "title", "people"].every(n => noNaN(svg(n))) && slides(path.join(d, "0.pptx")).every(noNaN) && !["nil", "title", "people"].some(n => /not drawn|frame without/.test(sec(none, n).split("\nfiles: ")[0])), "no participants and no frames, or participants only: no NaN and no word about frames"); });

  await part("20 lines to zones in PlantUML SVG", async d => {
    // 자료: PlantUML 1.2026.10 이 그린 SVG 의 좌표를 그대로 옮긴 것. 구역은 cluster, 상자는 entity, 선은 link 묶음이다
    // 기대(선마다 [시작, 끝, 화살촉]): 시작과 끝이 그 구역 · 상자의 테두리에 닿고(1.5px), 화살촉은 .puml 의 화살표 쪽에 있다. 전에는 구역 쪽 화살촉이 없고 끝이 5px 모자랐다
    const R = (c, id, x, y, w, h, t) => '<g class="' + c + '" data-qualified-name="' + t + '" id="' + id + '"><rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + (c === "cluster" ? "none" : "#F1F1F1") + '" style="stroke:#181818;stroke-width:1;"/><text x="' + (x + 10) + '" y="' + (y + 18) + '" fill="#000" font-size="14" textLength="9">' + t + "</text></g>";
    const K = (a, b, p, heads = [], type = "dependency") => '<g class="link" data-entity-1="' + a + '" data-entity-2="' + b + '" data-link-type="' + type + '"><path d="' + p + '" style="stroke:#181818;stroke-width:1;" fill="none"/>' + heads.map(h => '<polygon points="' + h + '" fill="#181818"/>').join("") + "</g>";
    const T1 = (k, x, y, t) => k.replace("</g>", '<text x="' + x + '" y="' + y + '" fill="#000" font-size="13" textLength="' + 13 * t.length + '">' + t + "</text></g>");
    const S = (w, h, ...g) => '<svg xmlns="http://www.w3.org/2000/svg" data-diagram-type="DESCRIPTION" viewBox="0 0 ' + w + " " + h + '"><g>' + g.join("") + "</g></svg>";
    const Z = R("cluster", "Z", 7, 119.08, 162, 109.08, "Zone"), zb = [R("entity", "B", 31.33, 165.08, 29.34, 39.08, "B"), R("entity", "C", 95.94, 165.08, 30.11, 39.08, "C")], O = R("cluster", "O", 7, 70.08, 185, 258.16, "Outer"), I = R("cluster", "I", 47, 179.16, 97, 109.08, "Inner");
    const F = {
      into: [S(192, 242, Z, ...zb, R("entity", "A", 146.33, 7, 29.34, 39.08, "A"), K("A", "Z", "M161,46.37 C161,56.585 161,70.084 161,84.633 C161,91.907 161,99.444 161,106.963 C161,110.723 161,114.479 161,118.195 C161,118.427 161,113.659 161,113.891", ["161,118.891,165,109.891,161,113.891,157,109.891,161,118.891"])), [["A", "Zone", 1]]],
      from: [S(192, 242, R("cluster", "Z", 7, 7, 162, 109.08, "Zone"), R("entity", "B", 31.33, 53, 29.34, 39.08, "B"), R("entity", "A", 146.33, 189.08, 29.34, 39.08, "A"), K("Z", "A", "M161,116.508 C161,117.245 161,117.986 161,118.731 C161,142.578 161,165.565 161,183.67", ["161,188.67,165,179.67,161,183.67,157,179.67,161,188.67"])), [["Zone", "A", 1]]],
      between: [S(120, 280, R("cluster", "Z", 7, 7, 97, 109.08, "Zone"), R("cluster", "Y", 7, 156.08, 97, 109.08, "Next"), R("entity", "B", 31.33, 53, 29.34, 39.08, "B"), R("entity", "D", 30.94, 202.08, 30.11, 39.08, "D"), K("Z", "Y", "M96,116.248 C96,117.787 96,118.818 96,120.906 C96,129.292 96,138.2 96,147.108 C96,149.334 96,151.561 96,153.78 C96,155.581 96,150.719 96,150.857", ["96,155.857,100,146.857,96,150.857,92,146.857,96,155.857"])), [["Zone", "Next", 1]]],
      nested: [S(240, 342, O, I, R("entity", "C", 118.94, 116.08, 30.11, 39.08, "C"), R("entity", "B", 71.33, 225.16, 29.34, 39.08, "B"), R("entity", "A", 195.33, 7, 29.34, 39.08, "A"),
        K("A", "I", "M211.63,46.38 C213.16,71.89 213.49,118.45 200,155.16 C191.89,177.235 176.62,198.698 163.03,214.963 C156.235,223.095 149.86,229.928 145.01,234.889 C144.707,235.199 147.919,231.94 147.628,232.235", ["144.119,235.797,153.285,232.193,147.628,232.235,147.586,226.579,144.119,235.797"]),
        K("A", "O", "M205.47,46.19 C201.86,61.05 196.71,82.263 192.359,100.186 C192.291,100.466 192.223,100.746 192.155,101.024 C192.122,101.163 193.267,96.443 193.234,96.582", ["192.054,101.441,198.064,93.639,193.234,96.582,190.29,91.751,192.054,101.441"]),
        K("C", "I", "M134.35,155.27 C134.419,158.985 134.495,163.097 134.576,167.455 C134.658,171.875 134.701,174.159 134.765,177.614 C134.784,178.632 134.693,173.778 134.696,173.924", ["134.789,178.923,138.621,169.851,134.696,173.924,130.622,169.999,134.789,178.923"])), [["A", "Inner", 1], ["A", "Outer", 1], ["C", "Inner", 1]]],
      // A <-- Z, A -- Z: 화살촉이 첫 상자 쪽에 있는 선, 없는 선. 양쪽에 있는 선은 21 에서 본다
      back: [S(130, 195, R("cluster", "Z", 7, 70.08, 97, 109.08, "Zone"), R("entity", "B", 31.33, 116.08, 29.34, 39.08, "B"), R("entity", "A", 81.33, 7, 29.34, 39.08, "A"), K("A", "Z", "M78.042,39.934 C73.307,46.222 73.068,51.503 71.309,61.889 C70.87,64.485 70.523,67.151 70.269,69.857", ["81.05,35.94,72.441,40.723,78.042,39.934,78.831,45.536,81.05,35.94"]), K("A", "Z", "M96,46.19 C96,49.905 96,54.017 96,58.375 C96,60.555 96,62.795 96,65.079 C96,68.824 96,69.115 96,69.843", [], "association")), [["Zone", "A", 1], ["A", "Zone", 0]]],
      // 구역과 그 안의 상자: PlantUML 은 구역 안쪽 점(이름 아래)에서 끝낸다. 테두리까지 이어 그린다
      own: [S(166, 175, R("cluster", "O", 7, 7, 143, 153.8, "Outer"), R("entity", "B", 31.33, 97.72, 29.34, 39.08, "B"), R("entity", "C", 95.94, 97.72, 30.11, 39.08, "C"), K("B", "O", "M53.64,97.5 C62.68,75.33 74.762,45.67 76.022,42.58", ["77.91,37.95,70.808,44.773,76.022,42.58,78.216,47.794,77.91,37.95"]), K("O", "C", "M78.09,37.95 C79.4,41.04 91.862,70.721 101.182,92.891", ["103.12,97.5,103.32,87.653,101.182,92.891,95.945,90.753,103.12,97.5"])), [["B", "Outer", 1], ["Outer", "C", 1]]],
      hollow: [S(140, 296, R("cluster", "P", 6, 6, 123, 118, "Pack"), R("entity", "F", 29.94, 52, 56.12, 48, "F"), R("entity", "G", 94.11, 210, 30, 48, "G"), K("G", "P", "M121,209.64 C121,188.33 121,156.087 121,128.728 C121,127.873 121,127.022 121,126.177 C121,125.755 121,125.334 121,124.914 C121,124.704 121,142.494 121,142.285", ["121,124.285,115,142.285,127,142.285,121,124.285"], "extension")), [["G", "Pack", 1]]],
      // package 는 이름표 아래의 몸통에서(24px 안쪽), 구역을 품은 구역에서 오는 선은 구역 안에서 끝난다 → 밖에서 처음 만나는 테두리에서 끝낸다
      enter: [S(352, 388, R("cluster", "P", 65, 6, 272, 367.93, "Outer"), R("cluster", "R", 145, 186.31, 96, 107.62, "Inner"), R("entity", "Y", 242.06, 51, 27.89, 38.62, "Y"), R("entity", "X", 168.79, 231.31, 28.42, 38.62, "X"), R("entity", "E", 7, 60, 16, 30, "E"),
        K("P", "R", "M329.01,71.37 C329.15,72.61 331.2,92.67 321,101.31 C306.69,113.43 249.81,95.62 237,109.31 C226.51,120.52 220.941,134.71 218.505,149.734 C217.288,157.247 216.854,164.967 216.98,172.629 C217.043,176.459 217.246,180.275 217.561,184.042 C217.6,184.513 217.641,184.983 217.684,185.452 C217.706,185.687 217.254,205.565 217.277,205.799", ["217.75,210.777,220.88,201.439,217.277,205.799,212.916,202.196,217.75,210.777"]),
        K("R", "Y", "M229.027,210.823 C229.03,208.975 229.044,181.103 229.07,179.219 C229.172,171.683 229.464,163.884 230.016,156.009 C231.119,140.259 233.26,124.2 237,109.31 C238.65,102.73 239.286,100.418 242.346,94.458", ["244.63,90.01,236.961,96.189,242.346,94.458,244.078,99.843,244.63,90.01"]),
        K("E", "R", "M22.72,77.21 C33.84,84.39 53.92,96.16 73,101.31 C88.04,105.37 201.53,98.77 213,109.31 C224.415,119.8 229.101,173.585 231.258,205.566", ["231.595,210.555,234.98,201.306,231.258,205.566,226.998,201.844,231.595,210.555"])), [["Outer", "Inner", 1], ["Inner", "Y", 1], ["E", "Inner", 1]]],
      // 선 글(셋째 값: 선마다 그 글): 곧게 편 연결선이 글에서 멀어지면 안 된다. 기대는 글 상자에서 자기 선까지 12px 안, 넷째 값은 그래도 붙는 연결선으로 남아야 하는 선의 수
      label: [S(199, 357, R("cluster", "Z", 7, 7, 158, 107.62, "Zone"), R("entity", "X", 30.79, 52, 28.42, 38.62, "X"), R("entity", "Y", 94.06, 52, 27.89, 38.62, "Y"), R("entity", "W", 87.32, 187.62, 33.35, 38.62, "W"), R("entity", "V", 133.56, 305.24, 28.88, 38.62, "V"),
        T1(K("Z", "W", "M143.773,114.752 C143.738,114.853 143.703,114.954 143.668,115.056 C143.528,115.461 143.388,115.867 143.247,116.273 C142.683,117.895 142.111,119.518 141.532,121.13 C140.375,124.355 139.193,127.543 138,130.62 C130.38,150.28 122.453,167.687 115.253,182.777", ["113.1,187.29,120.586,180.89,115.253,182.777,113.366,177.445,113.1,187.29"]), 135.69, 153.77, "하나"),
        T1(K("Z", "V", "M165.008,109.879 C165.028,109.991 165.048,110.104 165.068,110.217 C165.108,110.442 165.147,110.668 165.187,110.895 C165.504,112.705 165.814,114.54 166.114,116.388 C167.315,123.78 168.353,131.395 169,138.62 C174.47,199.6 161.469,266.769 153.749,300.069", ["152.62,304.94,158.549,297.076,153.749,300.069,150.756,295.269,152.62,304.94"]), 170.66, 212.58, "둘"),
        T1(K("W", "V", "M111.07,226.5 C119.28,248.08 130.961,278.787 139.171,300.347", ["140.95,305.02,141.485,295.186,139.171,300.347,134.009,298.033,140.95,305.02"]), 129.63, 271.39, "셋")), [["Zone", "W", 1], ["Zone", "V", 1], [null, null, 1]], ["하나", "둘", "셋"], 2],
      labels: [S(296, 440, R("cluster", "P", 6, 157.12, 115, 264.24, "Web"), R("cluster", "Q", 157.46, 153.56, 121.32, 134.06, "Ext"), R("entity", "U", 30, 223.12, 48, 38.62, "U"), R("entity", "I", 36.51, 358.74, 40.99, 38.62, "I"), R("entity", "G", 185, 223.12, 48, 38.62, "G"), R("entity", "C", 93, 6, 40, 77.54, "C"),
        T1(K("C", "P", "M113,84.45 C113,98.48 113,115.111 113,132.214 C113,136.489 113,140.794 113,145.096 C113,147.246 113,149.396 113,151.541 C113,152.613 113,153.684 113,154.753 C113,155.288 113,175.443 113,175.976", ["113,180.976,117,171.976,113,175.976,109,171.976,113,180.976"]), 114, 129.27, "접속"),
        T1(K("P", "Q", "M121.119,201.91 C121.168,201.749 121.218,201.587 121.267,201.425 C121.664,200.133 122.079,198.829 122.513,197.516 C129.453,176.52 141.235,153.435 161,140.92 C194.04,119.99 218.99,116.04 249,141.12 C253.12,144.561 256.535,148.587 259.355,153.014 C260.059,154.12 260.727,155.252 261.359,156.405 C261.438,156.55 259.149,152.29 259.227,152.435", ["261.594,156.839,260.856,147.018,259.227,152.435,253.81,150.806,261.594,156.839"]), 162, 129.27, "결제 요청"),
        T1(K("Q", "I", "M259.101,286.016 C258.93,286.4 258.756,286.783 258.579,287.164 C258.225,287.926 257.857,288.682 257.475,289.43 C256.711,290.927 255.893,292.393 255.014,293.817 C253.258,296.664 251.264,299.339 249,301.74 C201.72,351.89 121.931,368.504 82.801,374.004", ["77.85,374.7,87.319,377.408,82.801,374.004,86.206,369.486,77.85,374.7"]), 238.01, 324.89, "결과")), [["C", "Web", 1], ["Web", "Ext", 1], ["Ext", "I", 1]], ["접속", "결제 요청", "결과"], 1],
      crow: [S(140, 304, R("cluster", "Z", 7, 181.08, 97, 109.08, "Zone"), R("entity", "B", 31.33, 227.08, 29.34, 39.08, "B"), R("entity", "A", 81.33, 7, 29.34, 39.08, "A"), K("A", "Z", "M96,54.51 C96,80.625 96,121.268 96,163.935 C96,169.268 96,174.509 96,179.6 C96,179.918 96,162.235 96,162.552", [], "crowfoot").replace("</g>", [[92, 50.51, 100, 50.51], [92, 53.51, 100, 53.51], [96, 54.51, 96, 46.51], [96, 172.552, 102, 180.552], [96, 172.552, 90, 180.552], [96, 172.552, 96, 180.552]].map(q => '<line x1="' + q[0] + '" y1="' + q[1] + '" x2="' + q[2] + '" y2="' + q[3] + '"/>').join("") + '<ellipse cx="96" cy="166.552" rx="4" ry="4" fill="none"/></g>')), [["A", "Zone", 0]]] };
    const rects = s => [...s.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)" rx="[68]"/g)].map(m => { const [x, y, w, h] = m.slice(1).map(Number); return { x, y, w, h }; });
    const named = (s, t) => { const p = texts(s).find(q => q.t === t); return p && rects(s).filter(z => p.x >= z.x && p.x <= z.x + z.w && p.y >= z.y && p.y <= z.y + z.h).sort((a, b) => a.w * a.h - b.w * b.h)[0]; };
    const rim = (z, [x, y]) => x < z.x - 1.5 || x > z.x + z.w + 1.5 || y < z.y - 1.5 || y > z.y + z.h + 1.5 ? 99 : Math.min(...[x - z.x, x - z.x - z.w, y - z.y, y - z.y - z.h].map(Math.abs));
    const paths = s => [...s.matchAll(/<path d="M ([^"Z]+)" fill="none"([^>]*)>/g)].map(m => ({ pts: m[1].split(" L ").map(q => q.split(",").map(Number)), head: /marker-end/.test(m[2]) }));
    // 되돌아가는 곳이 없다: 이웃한 두 조각이 거의 반대로 꺾이면 화살촉이 거꾸로 선다
    const back = P => P.some((q, i) => { if (!i || i === P.length - 1) return false; const a = [q[0] - P[i - 1][0], q[1] - P[i - 1][1]], b = [P[i + 1][0] - q[0], P[i + 1][1] - q[1]], n = Math.hypot(...a) * Math.hypot(...b); return n > 0 && (a[0] * b[0] + a[1] * b[1]) / n < -0.5; });
    // 한쪽이 다른 쪽을 품지 않으면 선은 두 도형 안을 지나지 않는다(양 끝만 테두리에 닿는다). 안쪽 구역으로 가는 선은 안쪽 구역 안을 지나지 않는다
    const holds = (o, i) => i.x >= o.x && i.y >= o.y && i.x + i.w <= o.x + o.w && i.y + i.h <= o.y + o.h, within = (z, [x, y]) => x > z.x + 2 && x < z.x + z.w - 2 && y > z.y + 2 && y < z.y + z.h - 2, through = (A, B, P) => (!holds(A, B) && P.some(q => within(A, q))) || (!holds(B, A) && P.some(q => within(B, q)));
    const bad = (s, want) => { const P = paths(s); return P.length !== want.length ? "lines " + P.length : want.map(([a, b, h], i) => { if (!a) return ""; const A = named(s, a), B = named(s, b), e = A && B ? [rim(A, P[i].pts[0]), rim(B, P[i].pts.at(-1))] : [99, 99]; return e[0] <= 1.5 && e[1] <= 1.5 && P[i].head === !!h && !back(P[i].pts) && !through(A, B, P[i].pts) ? "" : a + ">" + b + " head " + P[i].head + " gap " + e.map(v => v.toFixed(1)) + (back(P[i].pts) ? " turns back" : "") + (A && B && through(A, B, P[i].pts) ? " runs inside" : ""); }).filter(Boolean).join("; "); };
    // 선 글의 상자(폭은 낮게 어림)에서 자기 선까지의 거리가 12px 를 넘는 글
    const away = (s, T = []) => { const P = paths(s); return T.map((t, i) => { const q = t && texts(s).find(q => q.t === t); if (!t) return ""; if (!q || !P[i]) return t + " missing"; const w = t.length * 10, gap = Math.min(...P[i].pts.slice(1).flatMap((b, j) => { const a = P[i].pts[j], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]))); return Array.from({ length: n + 1 }, (_, k) => { const x = a[0] + (b[0] - a[0]) * k / n, y = a[1] + (b[1] - a[1]) * k / n; return Math.hypot(Math.max(q.x - x, 0, x - q.x - w), Math.max(q.y - 11 - y, 0, y - q.y - 3)); }); })); return gap <= 12 ? "" : t + " " + gap.toFixed(0) + "px"; }).filter(Boolean).join(", "); };
    // pptx: 붙인 선의 양 끝이 그 도형의 연결점 자리와 같다(EMU, 0.5px 안), 화살촉이 있다
    const glue = x => { const num = (s, k) => +(new RegExp(" " + k + '="(-?\\d+)"').exec(s) || [])[1], shp = {};
      for (const [m] of x.matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)) { const X = /<a:off [^>]*\/><a:ext [^>]*\/>/.exec(m)[0], w = num(X, "cx"), h = num(X, "cy"), c = [...m.matchAll(/<a:cxn [^>]*><a:pos x="(\d+)" y="(\d+)"/g)].map(q => [+q[1], +q[2]]); shp[/<p:cNvPr id="(\d+)" name="([^"]*)"/.exec(m)[1]] = { name: /name="([^"]*)"/.exec(m)[1], at: (c.length ? c : [[w / 2, 0], [0, h / 2], [w / 2, h], [w, h / 2]]).map(p => [num(X, "x") + p[0], num(X, "y") + p[1]]) }; }
      return [...x.matchAll(/<p:cxnSp>[\s\S]*?<\/p:cxnSp>/g)].map(([m]) => { const T = /<a:xfrm([^>]*)>(<a:off [^>]*\/><a:ext [^>]*\/>)/.exec(m), w = num(T[2], "cx"), h = num(T[2], "cy"), cx = num(T[2], "x") + w / 2, cy = num(T[2], "y") + h / 2, fh = /flipH/.test(T[1]) ? -1 : 1, fv = /flipV/.test(T[1]) ? -1 : 1, rot = /rot="5400000"/.test(T[1]);
        const pt = s => { const a = s * fh * w / 2, b = s * fv * h / 2; return rot ? [cx - b, cy + a] : [cx + a, cy + b]; }, end = (t, p) => { const c = new RegExp("<a:" + t + ' id="(\\d+)" idx="(\\d+)"').exec(m), q = c && shp[c[1]]?.at[c[2]]; return { name: c && shp[c[1]]?.name, gap: q ? Math.hypot(q[0] - p[0], q[1] - p[1]) / 12700 : 99 }; };
        return { a: end("stCxn", pt(-1)), b: end("endCxn", pt(1)), head: /<a:tailEnd type="triangle"/.test(m) }; }); };
    const run = async (o, dir, x = {}) => { const pp = path.join(dir, "z.pptx"), r = await many(o, dir, { pptx: pp, ...x }); return { r, x: slides(pp), svg: n => read(path.join(dir, n + ".svg")) }; }, names = Object.keys(F), src = Object.fromEntries(names.map(n => [n, F[n][0]]));
    for (const lines of ["connector", "route"]) { const q = await run(src, dirOf("20 " + lines), { lines }), e = names.map(n => { const b = bad(q.svg(n), F[n][1]); return b && n + ": " + b; }).filter(Boolean); check(!e.length, "PlantUML SVG, lines " + lines + ": lines to and from zones have their arrowhead and end on the border " + e.join(" | "));
      const far = names.map(n => { const a = away(q.svg(n), F[n][2]); return a && n + ": " + a; }).filter(Boolean); check(!far.length, "PlantUML SVG, lines " + lines + ": the text of a line to or from a zone stays within 12px of its line " + far.join(" | "));
      if (lines === "connector") { const gl = names.filter(n => F[n][3] != null).map(n => [n, +/(\d+) glued/.exec(sec(q.r, n))[1], F[n][3], /label/.test(sec(q.r, n).split("\nfiles: ")[0])]); check(gl.every(g => g[1] === g[2] && g[3]), "lines whose text is near stay glued, the report says why the others are not " + JSON.stringify(gl)); }
      const loose = names.filter((n, i) => F[n][1].filter(w => w[2]).length > (q.x[i].match(/<a:tailEnd type="triangle"/g) || []).length); check(!loose.length && q.x.every(noNaN), "pptx, lines " + lines + ": the same arrowheads " + loose);
      if (lines === "connector") { const G = ["into", "from", "between"].map(n => glue(q.x[names.indexOf(n)])), all = names.flatMap((n, i) => glue(q.x[i]).filter(c => c.a.name || c.b.name)); check(G.every(g => g.length === 1 && g[0].a.name && g[0].b.name && g[0].head) && all.every(c => c.a.gap < 0.5 && c.b.gap < 0.5) && /Zone/.test(G[0][0].b.name + G[1][0].a.name) && /Zone/.test(G[2][0].a.name) && /Zone/.test(G[2][0].b.name), "pptx: connectors are glued to the zones at the point where they end " + JSON.stringify(all.map(c => [c.a.name, c.a.gap, c.b.name, c.b.gap])));
        const p = paths(q.svg("into"))[0].pts; check(p.length === 2 && Math.abs(p[1][0] - 161) < 2, "a box above the end of a wide zone gets a straight line down, as in PlantUML (x " + p.at(-1)[0] + ", want 161)"); } }
    // 실제 PlantUML: 배치 설정으로 준 .puml 과 그 SVG 를 입력으로 준 것이 같고, 둘 다 위의 기대에 맞는다
    if (expect === "plantuml") {
      const box = (t, a) => 'rectangle "' + t + '" as ' + a, zn = (t, a, ...b) => L((a === "p" ? "package" : a === "q" ? "database" : a === "k" ? "cloud" : "rectangle") + ' "' + t + '" as ' + a + " {", ...b, "}"), two = zn("Zone", "z", box("B", "b"), box("C", "c"));
      const T = { into: [L(box("A", "a"), two, "a --> z"), [["A", "Zone", 1]]], from: [L(box("A", "a"), two, "z --> a"), [["Zone", "A", 1]]], lr: [L("left to right direction", box("A", "a"), two, box("D", "e"), "a --> z", "z --> e"), [["A", "Zone", 1], ["Zone", "D", 1]]], between: [L(zn("Zone", "z", box("B", "b")), zn("Next", "y", box("D", "e")), "z --> y"), [["Zone", "Next", 1]]],
        nested: [L(box("A", "a"), zn("Outer", "o", zn("Inner", "i", box("B", "b")), box("C", "c")), "a --> i", "a --> o", "c --> i"), [["A", "Inner", 1], ["A", "Outer", 1], ["C", "Inner", 1]]], own: [L(zn("Outer", "o", box("B", "b"), box("C", "c")), "b --> o", "o --> c"), [["B", "Outer", 1], ["Outer", "C", 1]]],
        kinds: [L(zn("Pack", "p", box("B", "b")), zn("Data", "q", box("C", "c")), zn("Net", "k", box("D", "e")), "p --> q", "q --> k"), [["Pack", "Data", 1], ["Data", "Net", 1]]], back: [L(box("A", "a"), zn("Zone", "z", box("B", "b")), "a <-- z"), [["Zone", "A", 1]]],
        pack: [L(box("A", "a"), zn("Pack", "p", box("B", "b"), box("C", "c")), "a --> p", "p --> a : back"), [["A", "Pack", 1], ["Pack", "A", 1]]], deep: [L(zn("Outer", "p", zn("Middle", "q", 'package "Inner" as r {', box("X", "x"), "}"), box("Y", "y")), box("E", "e"), "p --> r", "y --> q", "r --> y", "e --> r"), [["Outer", "Inner", 1], ["Y", "Middle", 1], ["Inner", "Y", 1], ["E", "Inner", 1]]],
        label: [L(zn("Zone", "o", box("X", "xx"), box("Y", "yy")), box("W", "w"), box("V", "v"), "o --> w : 하나", "o --> v : 둘", "w --> v : 셋"), [["Zone", "W", 1], ["Zone", "V", 1], [null, null, 1]], ["하나", "둘", "셋"]],
        stack: [L("left to right direction", box("A", "a"), two, box("D", "e"), "a --> z : 첫 줄\\n둘째 줄\\n셋째 줄", "z --> e : 긴 글이 있는 선"), [["A", "Zone", 1], ["Zone", "D", 1]], ["셋째 줄", "긴 글이 있는 선"], 2],
        labels: [L('package "Web" as web {', box("UI", "ui"), box("API", "api"), "}", 'cloud "Ext" as ext {', box("Pay", "pay"), "}", 'database "DB" as db', 'actor "User" as c', "c --> web : 접속", "web --> ext : 결제 요청", "ext ..> api : 결과", "api --> db : 저장", "ui --> api"), [["User", "Web", 1], ["Web", "Ext", 1], ["Ext", "API", 1], [null, null, 1], [null, null, 1]], ["접속", "결제 요청", "결과", "저장"]] }, N = Object.keys(T);
      for (const lines of ["connector", "route"]) { const a = await run(Object.fromEntries(N.map(n => [n, T[n][0]])), dirOf("20 pu " + lines), { layout: "plantuml", lines });
        // PlantUML 이 그린 중간 파일을 그대로 입력으로 준다(따로 만들면 글꼴이 달라 배치가 다를 수 있다)
        const raw = Object.fromEntries(N.map(n => [n, a.svg(n + ".plantuml")])), marked = N.some(n => /class="cluster"/.test(raw[n])), why = n => (/PlantUML layout failed.*/.exec(sec(a.r, n)) || [])[0], b = await run(raw, dirOf("20 svg " + lines), { lines });
        // 옛 판(Debian 의 1.2020)의 SVG 에는 구역 · 선 표시가 없어 어느 구역의 선인지 알 수 없다 → 두 입력이 같은지만 본다
        const e = N.map(n => { const m = marked ? [bad(a.svg(n), T[n][1]), away(a.svg(n), T[n][2]), lines === "connector" && T[n][3] && !sec(a.r, n).includes(T[n][3] + " glued") && "not " + T[n][3] + " glued lines"].filter(Boolean).join("; ") : ""; return (why(n) ? n + ": " + why(n) + " " : a.svg(n) !== b.svg(n) ? n + ": differs from its SVG " : "") + (m && n + ": " + m); }).filter(Boolean); check(!e.length, "PlantUML layout, lines " + lines + ": " + (marked ? "arrowheads and ends on the zone border, " : "(old PlantUML without marks: ends not checked) ") + "the same from .puml and from its SVG " + e.join(" | ")); } } });

  await part("21 arrows with heads at both ends", async d => {
    // 기대(선마다 [상자, 그쪽 끝 모양, 상자, 그쪽 끝 모양], "" = 없음). 전에는 내장 배치가 A <--> B 를 읽지 못해 선이 빠졌고, PlantUML 배치와 다른 도구의 SVG 는 화살촉을 하나만 남겼다
    const rects = s => [...s.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)" rx="[\d.]+"/g)].map(m => { const [x, y, w, h] = m.slice(1).map(Number); return { x, y, w, h }; });
    const named = (s, t) => { const p = texts(s).find(q => q.t === t); return p && rects(s).filter(z => p.x >= z.x && p.x <= z.x + z.w && p.y >= z.y && p.y <= z.y + z.h).sort((a, b) => a.w * a.h - b.w * b.h)[0]; };
    const rim = (z, [x, y]) => Math.min(...[[z.x, z.y, z.x + z.w, z.y], [z.x + z.w, z.y, z.x + z.w, z.y + z.h], [z.x, z.y + z.h, z.x + z.w, z.y + z.h], [z.x, z.y, z.x, z.y + z.h]].map(([a, b, c, e]) => Math.hypot(x - Math.max(a, Math.min(c, x)), y - Math.max(b, Math.min(e, y)))));
    // 끝 모양: marker 의 도형으로 읽는다. 끝쪽 marker 는 뾰족한 곳(refX)이 오른쪽, 시작쪽은 왼쪽이어야 상자를 가리킨다
    const marks = s => Object.fromEntries([...s.matchAll(/<marker id="([^"]+)"[^>]*refX="([\d.]+)"[^>]*orient="auto"><polygon points="([^"]+)" fill="([^"]+)"/g)].map(([, id, r, p, f]) => { const xs = p.split(/[ ,]+/).map(Number).filter((_, i) => i % 2 === 0); return [id, { k: (f === "#FFFFFF" ? "o" : "") + (xs.length === 4 ? "diamond" : "tri"), end: Math.abs(r - Math.max(...xs)) <= 1, start: Math.abs(r - Math.min(...xs)) <= 1 }]; }));
    const arrows = s => { const M = marks(s); return [...s.matchAll(/<path d="M ([^"Z]+)" fill="none"([^>]*)>/g)].map(([, p, a]) => { const e = k => { const id = (new RegExp("marker-" + k + '="url\\(#([^)]+)\\)"').exec(a) || [])[1]; return id ? (M[id]?.[k] ? M[id].k : "bad " + id) : ""; }; return { pts: p.split(" L ").map(q => q.split(",").map(Number)), s: e("start"), e: e("end"), dash: /dasharray/.test(a) }; }); };
    // 양쪽 화살표의 끝은 테두리에서 2px 안. 한쪽 화살표는 lines route 에서 상자 5px 앞에서 끝나므로(전부터 그렇다) 6px 까지 본다
    const miss = (s, want) => { const P = arrows(s).filter(p => p.s || p.e); return (P.length !== want.length ? "arrows " + P.length + " " : "") + want.filter(([a, ka, b, kb]) => { const A = named(s, a), B = named(s, b), tol = ka && kb ? 2 : 6; return !A || !B || !P.some(p => { const f = p.pts[0], l = p.pts.at(-1); return (p.s === ka && p.e === kb && rim(A, f) <= tol && rim(B, l) <= tol) || (p.s === kb && p.e === ka && rim(B, f) <= tol && rim(A, l) <= tol); }); }).map(w => w.join(" ")).join(", "); };
    // pptx: 양쪽 모양이 있는 선마다 headEnd · tailEnd 가 이 차례로 있다(차례가 바뀌면 PowerPoint 가 파일을 고치려 한다)
    const both = x => (x.match(/<a:headEnd type="(?:triangle|diamond)" w="med" len="med"\/><a:tailEnd type="(?:triangle|diamond)"/g) || []).length, heads = x => (x.match(/<a:headEnd/g) || []).length;
    const run = async (T, dir, x) => { const pp = path.join(dir, "b.pptx"), r = await many(Object.fromEntries(Object.entries(T).map(([n, t]) => [n, t[0]])), dir, { pptx: pp, ...x }), S = slides(pp);
      return { r, e: Object.entries(T).map(([n, [, want]], i) => { const n2 = want.filter(w => w[1] && w[3]).length, m = miss(read(path.join(dir, n + ".svg")), want) + (both(S[i]) !== n2 || heads(S[i]) !== n2 ? " pptx " + both(S[i]) + "/" + n2 : "") + (/ignored lines|keep only/.test(sec(r, n).split("\nfiles: ")[0]) ? " reported" : "") + ((/PlantUML layout failed.*/.exec(sec(r, n)) || [""])[0]); return m && n + ": " + m; }).filter(Boolean).join(" | ") }; };
    const bx = (...t) => L(...t.map(q => 'rectangle "' + q + '" as ' + q.toLowerCase())), zn = L('rectangle "Zone" as z {', bx("P", "Q"), "}");
    const T = { box: [L(bx("A", "B", "C", "D"), "a <--> b : 양쪽", "b <..> c", "c --> d"), [["A", "tri", "B", "tri"], ["B", "tri", "C", "tri"], ["C", "", "D", "tri"]]], one: [L(bx("A", "B"), "a <-> b"), [["A", "tri", "B", "tri"]]], color: [L(bx("A", "B"), "a <-[#C2410C]-> b : key"), [["A", "tri", "B", "tri"]]],
      zone: [L(bx("A"), zn, 'rectangle "Next" as y {', bx("R"), "}", "a <--> z", "z <--> y : 둘"), [["A", "tri", "Zone", "tri"], ["Zone", "tri", "Next", "tri"]]], user: [L('actor "U" as u', 'usecase "X" as x', "u <--> x"), [["U", "tri", "X", "tri"]]], side: [L('actor "U" as u', 'usecase "X" as x', "u <-> x"), [["U", "tri", "X", "tri"]]] };
    for (const lines of ["connector", "route"]) { const q = await run(T, dirOf("21 " + lines), { lines }); check(!q.e, "built-in layout, lines " + lines + ": A <--> B has an arrowhead at both ends " + q.e); }
    const u = await many({ self: L(bx("A"), "a <--> a"), in: L(zn, "p <--> z") }, d); check(arrows(read(path.join(d, "self.svg"))).filter(p => p.s === "tri" && p.e === "tri").length === 1 && /"p <--> z"/.test(sec(u, "in")), "an arrow to itself has both heads, one that cannot be drawn is named as written");
    const sq = await many({ seq: L("participant A", "participant B", "A <-> B : one", "B <--> A : two", "A -> B : three", "A <-> A : self") }, d, { pptx: path.join(d, "s.pptx") }), ss = read(path.join(d, "seq.svg")), P = arrows(ss).filter(p => p.s || p.e), xA = texts(ss).find(t => t.t === "A").x, xB = texts(ss).find(t => t.t === "B").x, near = (p, a, b) => Math.abs(p.pts[0][0] - a) <= 3 && Math.abs(p.pts.at(-1)[0] - b) <= 3;
    check(P.length === 4 && P.map(p => p.s + ">" + p.e + (p.dash ? " dash" : "")).join() === "tri>tri,tri>tri dash,>tri,tri>tri" && near(P[0], xA, xB) && near(P[1], xB, xA) && near(P[2], xA, xB) && near(P[3], xA, xA) && both(slides(path.join(d, "s.pptx"))[0]) === 3 && !/ignored lines/.test(sec(sq, "seq")), "sequence diagram: A <-> B and A <--> B have both arrowheads " + P.map(p => p.s + ">" + p.e));
    // PlantUML 1.2026.10 이 그린 SVG 의 좌표: 양쪽 모양이 같은 선과 다른 선(B *--> D: 마름모와 화살촉)
    const R = (c, id, x, y, w, h, t) => '<g class="' + c + '" id="' + id + '"><rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + (c === "cluster" ? "none" : "#F1F1F1") + '"/><text x="' + (x + 10) + '" y="' + (y + 18) + '" font-size="14" textLength="9">' + t + "</text></g>";
    const K = (a, b, type, p, ...h) => '<g class="link" data-entity-1="' + a + '" data-entity-2="' + b + '" data-link-type="' + type + '"><path d="' + p + '" fill="none"/>' + h.map(([q, f]) => '<polygon points="' + q + '" fill="' + (f || "none") + '"/>').join("") + "</g>", S = (w, h, ...g) => '<svg xmlns="http://www.w3.org/2000/svg" data-diagram-type="CLASS" viewBox="0 0 ' + w + " " + h + '"><g>' + g.join("") + "</g></svg>", k = "#181818";
    const V = { cls: [S(138, 286, R("entity", "A", 45.48, 7, 39.2, 48, "A"), R("entity", "B", 8, 115, 38.2, 48, "B"), R("entity", "C", 83.64, 115, 38.9, 48, "C"), R("entity", "D", 45.06, 223, 40, 48, "D"),
        K("A", "B", "dependency", "M55.062,59.967 C48.722,77.647 43.429,92.424 37.089,110.084", ["56.75,55.26,49.947,62.382,55.062,59.967,57.477,65.082,56.75,55.26", k], ["35.4,114.79,42.206,107.671,37.089,110.084,34.676,104.968,35.4,114.79", k]),
        K("A", "C", "extension", "M79.496,72.204 C85.836,89.884 82.356,80.186 88.686,97.846", ["73.42,55.26,73.848,74.229,85.144,70.178,73.42,55.26"], ["94.76,114.79,94.335,95.821,83.038,99.87,94.76,114.79"]),
        K("B", "D", "composition", "M39.471,174.556 C45.811,192.236 48.743,200.423 55.073,218.083", ["35.42,163.26,33.68,170.258,39.471,174.556,41.211,167.558,35.42,163.26", k], ["56.76,222.79,57.489,212.968,55.073,218.083,49.958,215.667,56.76,222.79", k]),
        K("C", "D", "aggregation", "M90.699,174.556 C84.359,192.236 83.795,193.836 77.455,211.496", ["94.75,163.26,88.959,167.558,90.699,174.556,96.49,170.258,94.75,163.26"], ["73.4,222.79,79.192,218.494,77.455,211.496,71.663,215.791,73.4,222.79"])), [["A", "tri", "B", "tri"], ["A", "otri", "C", "otri"], ["B", "diamond", "D", "tri"], ["C", "odiamond", "D", "odiamond"]]],
      zone: [S(190, 420, R("cluster", "Z", 7, 118.62, 160, 107.62, "Zone"), R("cluster", "Y", 70, 293.24, 97, 107.62, "Next"), R("entity", "B", 30.92, 163.62, 28.17, 38.62, "B"), R("entity", "D", 94, 338, 28, 38.62, "D"), R("entity", "A", 144.39, 7, 29.22, 38.62, "A"),
        K("A", "Z", "dependency", "M159,50.96 C159,61.08 159,69.454 159,83.867 C159,91.073 159,98.54 159,105.989 C159,109.714 159,113.435 159,117.116 C159,117.576 159,113.036 159,113.495", ["159,45.96,155,54.96,159,50.96,163,54.96,159,45.96", k], ["159,118.495,163,109.495,159,113.495,155,109.495,159,118.495", k]),
        K("Z", "Y", "dependency", "M159,232.004 C159,233.166 159,231.074 159,232.261 C159,234.636 159,237.058 159,239.518 C159,249.361 159,259.816 159,270.27 C159,275.497 159,280.724 159,285.874 C159,287.162 159,288.445 159,289.721 C159,290.36 159,290.997 159,291.632 C159,291.95 159,292.267 159,292.583 C159,292.742 159,287.9 159,288.058", ["159,227.004,155,236.004,159,232.004,163,236.004,159,227.004", k], ["159,293.058,163,284.058,159,288.058,155,284.058,159,293.058", k])), [["A", "tri", "Zone", "tri"], ["Zone", "tri", "Next", "tri"]]],
      // 다른 도구: Mermaid 의 A <--> B, 모르는 도구의 양 끝 marker
      mermaid: ['<svg xmlns="http://www.w3.org/2000/svg" id="m" class="flowchart" aria-roledescription="flowchart-v2" viewBox="0 0 120 240"><g><marker id="m_flowchart-v2-pointEnd" class="marker flowchart-v2" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M 0 0 L 10 5 L 0 10 z"/></marker><marker id="m_flowchart-v2-pointStart" class="marker flowchart-v2" viewBox="0 0 10 10" refX="4.5" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M 0 5 L 10 10 L 10 0 z"/></marker><g class="root"><g class="clusters"/><g class="edgePaths"><path d="M60,64L60,176" id="L_A_B_0" class="edge-thickness-normal edge-pattern-solid flowchart-link" data-id="L_A_B_0" marker-start="url(#m_flowchart-v2-pointStart)" marker-end="url(#m_flowchart-v2-pointEnd)" stroke="#333" fill="none"/></g><g class="edgeLabels"/><g class="nodes"><g class="node default" id="flowchart-A-0" transform="translate(60, 34)"><rect class="basic label-container" x="-40" y="-26" width="80" height="52" fill="#eee" stroke="#333"/><text text-anchor="middle" y="5" font-size="14">Alpha</text></g><g class="node default" id="flowchart-B-1" transform="translate(60, 206)"><rect class="basic label-container" x="-40" y="-26" width="80" height="52" fill="#eee" stroke="#333"/><text text-anchor="middle" y="5" font-size="14">Beta</text></g></g></g></g></svg>', [["Alpha", "tri", "Beta", "tri"]]],
      other: ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 100"><defs><marker id="ar" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto-start-reverse"><path d="M0,0 L8,4 L0,8 z"/></marker></defs><rect x="10" y="20" width="90" height="50" fill="#fff" stroke="#000"/><text x="55" y="50" text-anchor="middle" font-size="14">Alpha</text><rect x="210" y="20" width="90" height="50" fill="#fff" stroke="#000"/><text x="255" y="50" text-anchor="middle" font-size="14">Beta</text><line x1="100" y1="45" x2="210" y2="45" stroke="#000" marker-start="url(#ar)" marker-end="url(#ar)"/></svg>', [["Alpha", "tri", "Beta", "tri"]]] };
    for (const lines of ["connector", "route"]) { const q = await run(V, dirOf("21 svg " + lines), { lines }); check(!q.e, "SVG input, lines " + lines + ": arrows with both ends marked keep both " + q.e); }
    if (expect === "plantuml") { const U = { ...T, cls: [L("class A", "class B", "class C", "class D", "A <--> B", "A <|--|> C", "B *--> D", "C o--o D"), V.cls[1]] };
      for (const lines of ["connector", "route"]) { const dir = dirOf("21 pu " + lines), q = await run(U, dir, { layout: "plantuml", lines }), marked = Object.keys(U).some(n => /class="link"/.test(read(path.join(dir, n + ".plantuml.svg")))); check(!marked || !q.e, "PlantUML layout, lines " + lines + ": A <--> B has an arrowhead at both ends " + (marked ? q.e : "(old PlantUML without marks: not checked)")); } } }); }

// 4) 한글 글꼴: EXPECT_HANGUL_FONT=1 이면 한글 그림에 글자 빠짐이 없어야 한다(한글 글꼴이 설치된 환경)
if (process.env.EXPECT_HANGUL_FONT === "1") check(!/glyphs missing/.test(r.report), "Hangul font chosen: " + lines[1]);

// 5) MCP: initialize 의 판 번호, render_diagram 보고 첫 줄
const env = { ...process.env, COMBO_LAYOUT: layout };
const mcp = spawn(process.execPath, [path.join(root, "bin", "mcp.js")], { env });
let buf = ""; const got = {};
mcp.stdout.on("data", d => { buf += d; let i; while ((i = buf.indexOf("\n")) >= 0) { const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); got[m.id] = m; } });
const send = m => mcp.stdin.write(JSON.stringify(m) + "\n");
send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } });
send({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "render_diagram", arguments: { diagrams: [{ name: "m", puml: inputs[0].source }], out_dir: path.join(out, "mcp"), pptx: "" } } });
const dIn2 = path.join(out, "deck.pptx");
send({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "render_diagram", arguments: { diagrams: [{ name: "m3", puml: inputs[0].source, slide: 2, slot: "flow" }], out_dir: path.join(out, "mcp3"), deck: dIn2 } } });
for (let t = 0; t < 600 && !got[3]; t++) await new Promise(s => setTimeout(s, 100));
for (let t = 0; t < 600 && !got[2]; t++) await new Promise(s => setTimeout(s, 100));
mcp.kill();
check(got[1]?.result?.serverInfo?.version === VERSION, "MCP serverInfo.version " + got[1]?.result?.serverInfo?.version);
check(/deck: 1 of 1 diagram/.test(got[3]?.result?.content?.[0]?.text || "") && fs.existsSync(path.join(out, "mcp3", "deck-combo.pptx")), "MCP deck + slide/slot writes <deck>-combo.pptx");
const mt = got[2]?.result?.content?.[0]?.text || "";
check(mt.startsWith("combo-diagram " + VERSION + " · layout: " + layout), "MCP report first line: " + mt.split("\n")[0]);

console.log(fails ? fails + " check(s) failed" : "all checks passed", "(" + process.platform + ", node " + process.versions.node + ", expect " + expect + ")");
fs.rmSync(out, { recursive: true, force: true });
process.exit(fails ? 1 : 0);
