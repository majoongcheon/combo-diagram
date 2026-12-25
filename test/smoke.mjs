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
const lines = r.report.split("\n");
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
