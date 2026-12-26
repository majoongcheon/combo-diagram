// 구조에서의 위치: index.js 가 부른다. 설정(layout: plantuml)일 때 PC 에 있는 PlantUML 로 .puml 을 SVG 로 배치한다. PlantUML 이 없으면 null 을 돌려주고 index.js 는 내장 배치로 그린다.
// 찾는 순서: PLANTUML_JAR → PLANTUML_HOME/plantuml.jar → (Windows) %LOCALAPPDATA%/Programs/PlantUML/plantuml.jar → (Linux) /usr/share/plantuml · /usr/share/java → (macOS Homebrew) /opt/homebrew · /usr/local, Java 는 JAVA → jar 옆 jre → JAVA_HOME → PATH 의 java, 그다음 PATH 의 plantuml 명령.
import fs from "fs"; import path from "path"; import { spawnSync } from "child_process";
let FOUND;
// 실행되면 참. 옛 PlantUML(예: Debian 의 1.2020)은 -version 에 종료 코드 250 을 돌려주므로 출력 글도 본다
const ok = (cmd, args) => { try { const r = spawnSync(cmd, args, { timeout: 20000, windowsHide: true }); return r.status === 0 || /PlantUML version|version "?\d/i.test(String(r.stdout || "") + String(r.stderr || "")); } catch { return false; } };
export function findPlantuml() {
  if (FOUND !== undefined) return FOUND;
  const env = process.env, exe = process.platform === "win32" ? ".exe" : "";
  const jars = [env.PLANTUML_JAR, env.PLANTUML_HOME && path.join(env.PLANTUML_HOME, "plantuml.jar"), env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, "Programs", "PlantUML", "plantuml.jar"),
    "/usr/share/plantuml/plantuml.jar", "/usr/share/java/plantuml.jar", "/opt/homebrew/opt/plantuml/libexec/plantuml.jar", "/usr/local/opt/plantuml/libexec/plantuml.jar"].filter(Boolean);
  const jar = jars.find(f => fs.existsSync(f));
  if (jar) {
    const javas = [env.JAVA, path.join(path.dirname(jar), "jre", "bin", "java" + exe), env.JAVA_HOME && path.join(env.JAVA_HOME, "bin", "java" + exe)].filter(f => f && fs.existsSync(f));
    const java = javas[0] || (ok("java", ["-version"]) ? "java" : null);
    if (java) return (FOUND = { cmd: java, args: ["-Djava.awt.headless=true", "-jar", jar], where: jar });
  }
  if (ok("plantuml", ["-version"])) return (FOUND = { cmd: "plantuml", args: [], where: "plantuml (PATH)" });
  return (FOUND = null);
}
// 활동 그림에서 방향 줄만 비운다. 줄 수는 그대로 둔다(title 과 같은 까닭, v0.9.1)
export const dropDirection = src => src.replace(/^[^\S\r\n]*left to right direction[^\S\r\n]*$/gm, "");
export function toPlantuml(src, font) {
  // combo 문법은 PlantUML 문법의 부분집합이라 그대로 보낸다(":글; <<#색>>" 도 PlantUML 1.2026 의 색 문법). title 은 슬라이드 제목이 되므로 그림 안에서는 뺀다
  // 글꼴을 정하지 않았으면 combo 와 같은 글꼴로 PlantUML 이 글자 폭을 재게 한다
  // 돌려주는 off: 앞에 더한 줄 수. PlantUML 오류 줄 번호를 사용자의 .puml 줄 번호로 되돌릴 때 쓴다
  // title 줄은 그 줄만 비운다: \s 는 줄바꿈도 받아 앞의 빈 줄까지 지웠고, 그만큼 오류 줄 번호가 어긋났다(v0.9.1)
  let s = src.replace(/^[^\S\r\n]*title[^\S\r\n].*$/gm, ""), off = 0;
  if (!/^\s*@start/m.test(s)) { s = "@startuml\n" + s + "\n@enduml"; off++; }
  if (font && !/^\s*skinparam\s+defaultFontName/im.test(s)) { s = s.replace(/^(\s*@start\w*[^\n]*\n)/m, "$1skinparam defaultFontName \"" + font.replace(/"/g, "") + "\"\n"); off++; }
  return { s, off };
}
export function runPlantuml(pu, src, off = 0) {
  // 성공: { svg }, 실패: { error } (문법 오류는 줄 번호)
  const env = { ...process.env };
  if (!env.GRAPHVIZ_DOT && process.platform === "win32" && fs.existsSync("C:/Program Files/Graphviz/bin/dot.exe")) env.GRAPHVIZ_DOT = "C:/Program Files/Graphviz/bin/dot.exe";
  const r = spawnSync(pu.cmd, [...pu.args, "-tsvg", "-charset", "UTF-8", "-pipe"], { input: Buffer.from(src, "utf8"), env, timeout: 60000, maxBuffer: 64 << 20, windowsHide: true });
  const out = r.stdout ? r.stdout.toString("utf8") : "", err = r.stderr ? r.stderr.toString("utf8") : "";
  if (r.error) return { error: "PlantUML did not run: " + r.error.message };
  if (r.status !== 0 || !/<svg[\s>]/.test(out)) { const m = /Error line (\d+)/.exec(err + out); return { error: "PlantUML exit " + r.status + (m ? ", syntax error at line " + Math.max(1, m[1] - off) + " of the .puml" : "") + (err.trim() ? ": " + err.trim().split(/\r?\n/).filter(l => !/^(ERROR|\d+|Error line \d+ in standard input)$/.test(l.trim())).slice(-2).join(" ") : "") }; }
  return { svg: out, version: (/<\?plantuml ([^?\s]+)\s*\?>/.exec(out) || [])[1] || "" };
}
