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
