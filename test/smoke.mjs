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
for (let t = 0; t < 600 && !got[2]; t++) await new Promise(s => setTimeout(s, 100));
mcp.kill();
check(got[1]?.result?.serverInfo?.version === VERSION, "MCP serverInfo.version " + got[1]?.result?.serverInfo?.version);
const mt = got[2]?.result?.content?.[0]?.text || "";
check(mt.startsWith("combo-diagram " + VERSION + " · layout: " + layout), "MCP report first line: " + mt.split("\n")[0]);

console.log(fails ? fails + " check(s) failed" : "all checks passed", "(" + process.platform + ", node " + process.versions.node + ", expect " + expect + ")");
fs.rmSync(out, { recursive: true, force: true });
process.exit(fails ? 1 : 0);
