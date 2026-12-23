// 구조에서의 위치: 시험 전용. 배포 zip 을 빈 폴더에 풀어 놓은 곳에서 git · npm ci 없이(Node 만으로)
// bin/cli.js 와 bin/mcp.js 가 실제로 도는지 본다. .github/workflows/release.yml 의 verify 작업(Linux · Windows, Node 20/22) · macos.yml 과
// README 의 오프라인 자체 시험이 부른다. zip 에는 bin · src · node_modules · examples/*.puml · test 가 들어 있다.
import fs from "fs"; import os from "os"; import path from "path"; import { spawn, spawnSync } from "child_process"; import { fileURLToPath } from "url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const VERSION = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version;
let fails = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) fails++; };
const out = fs.mkdtempSync(path.join(os.tmpdir(), "combo-bundle-"));
const env = { ...process.env, COMBO_LAYOUT: "builtin" };

// 1) 번들 안에 실행에 필요한 것이 다 있는지(의존성은 zip 에 들어 있어 설치는 하지 않는다)
for (const p of ["bin/cli.js", "bin/mcp.js", "src/index.js", "src/guide.md", "package.json", "package-lock.json", "node_modules/@hpcc-js/wasm-graphviz/package.json", "node_modules/@resvg/resvg-wasm/package.json", "node_modules/@resvg/resvg-wasm/index_bg.wasm", "node_modules/fflate/package.json"]) check(fs.existsSync(path.join(root, p)), "bundle has " + p);
const examples = fs.readdirSync(path.join(root, "examples")).filter(f => f.endsWith(".puml")).sort();
check(examples.length >= 5, "bundle has examples/*.puml: " + examples.length);
// 함께 넣은 패키지의 라이선스 안내가 실제 판과 맞는지, 이 폴더의 README 상대 링크가 깨지지 않았는지
const notices = fs.readFileSync(path.join(root, "THIRD_PARTY_NOTICES.md"), "utf8");
for (const [n, v] of Object.entries(JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).dependencies)) check(notices.includes("| " + n + " | " + v + " |") && JSON.parse(fs.readFileSync(path.join(root, "node_modules", n, "package.json"), "utf8")).version === v, "license notice for " + n + " " + v);
for (const f of ["README.md", "README.ko.md"]) { const bad = [...fs.readFileSync(path.join(root, f), "utf8").matchAll(/\]\((?!https?:|#)([^)#]+)[^)]*\)/g)].map(m => m[1]).filter(p => !fs.existsSync(path.join(root, p))); check(!bad.length, f + " links " + bad.join(", ")); }

// 2) CLI: 예제 3개를 그리고 svg · png · pptx 가 생기는지
const cliOut = path.join(out, "cli"), pptx = path.join(cliOut, "bundle.pptx");
const cli = spawnSync(process.execPath, [path.join(root, "bin/cli.js"), ...["usecase_overview", "seq_order", "arch"].map(n => path.join(root, "examples", n + ".puml")), "--out", cliOut, "--pptx", pptx], { env, encoding: "utf8" });
check(cli.status === 0, "CLI exit code 0" + (cli.status === 0 ? "" : " (" + cli.status + "): " + (cli.stderr || "").slice(0, 200)));
const first = (cli.stdout || "").split("\n")[0];
check(first.startsWith("combo-diagram " + VERSION + " · layout: builtin"), "CLI report first line: " + first.slice(0, 70));
for (const n of ["usecase_overview", "seq_order", "arch"]) for (const ext of [".svg", ".png"]) { const f = path.join(cliOut, n + ext); check(fs.existsSync(f) && fs.statSync(f).size > 500, "CLI wrote " + n + ext); }
check(fs.existsSync(pptx) && fs.readFileSync(pptx).subarray(0, 2).toString() === "PK" && fs.statSync(pptx).size > 1000, "CLI wrote pptx");

// 3) MCP: stdio 한 줄에 JSON-RPC 하나 — initialize · tools/list · render_diagram
const mcp = spawn(process.execPath, [path.join(root, "bin/mcp.js")], { env });
let buf = ""; const got = {};
mcp.stdout.on("data", d => { buf += d; let i; while ((i = buf.indexOf("\n")) >= 0) { const m = JSON.parse(buf.slice(0, i)); got[m.id] = m; buf = buf.slice(i + 1); } });
const send = m => mcp.stdin.write(JSON.stringify(m) + "\n");
send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } });
send({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} });
send({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "render_diagram", arguments: { diagrams: [{ name: "bundle_check", puml: "@startuml\nactor User\nrectangle \"API server\" as api\nUser --> api : request\n@enduml\n" }], out_dir: path.join(out, "mcp"), pptx: "bundle.pptx" } } });
for (let t = 0; t < 600 && !got[3]; t++) await new Promise(s => setTimeout(s, 100));
mcp.kill();
check(got[1]?.result?.serverInfo?.name === "combo-diagram" && got[1]?.result?.serverInfo?.version === VERSION, "MCP initialize: " + JSON.stringify(got[1]?.result?.serverInfo));
const names = (got[2]?.result?.tools || []).map(t => t.name).sort().join(", ");
check(names === "diagram_guide, render_diagram", "MCP tools/list: " + names);
const report = got[3]?.result?.content?.[0]?.text || "";
check(report.startsWith("combo-diagram " + VERSION + " · layout: builtin"), "MCP render_diagram report first line: " + report.split("\n")[0]);
check(fs.existsSync(path.join(out, "mcp", "bundle_check.svg")) && fs.existsSync(path.join(out, "mcp", "bundle_check.png")) && fs.existsSync(path.join(out, "mcp", "bundle.pptx")), "MCP render_diagram wrote svg · png · pptx");

console.log(fails ? fails + " check(s) failed" : "all checks passed", "(" + process.platform + ", node " + process.versions.node + ")");
fs.rmSync(out, { recursive: true, force: true });
process.exit(fails ? 1 : 0);
