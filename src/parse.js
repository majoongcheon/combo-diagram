// 구조에서의 위치: index.js 가 부른다. PlantUML(.puml) 글을 읽어 그림 자료(P)로 바꾼다. Python 판 combo_diagram.py 의 parse · parse_activity 와 같은 문법.
// 순서 그림(participant · alt/opt · note over), 유스케이스 · 구성(actor · usecase · rectangle 묶음 · database · 화살표), 판정(:글; · if/else/endif).
// 이름 · 별칭은 한글 등 모든 글자를 받는다(\w 는 영문뿐이라 `고객 --> 주문서버` 를 버렸다, 2026-12-19)
// 따옴표 없는 이름은 { 로 끝나지 않는다(`rectangle {` · `rectangle P{` 의 { 를 이름으로 읽으면 그 } 가 바깥 구역을 닫는다)
const DECL = /^(actor|participant|usecase|rectangle|component|node|database|boundary|control|entity|collections|queue|package|folder|frame|cloud|storage|card|artifact|file|stack|hexagon|process|action)\s+(?:"([^"]+)"|(\S*[^\s{]))(?:\s+as\s+([\p{L}\p{N}_]+))?\s*(#[0-9A-Fa-f]{6}|#\w+)?\s*(\{)?\s*$/u;
// 앞의 < 는 양쪽 화살표(A <--> B, v0.9.2)
const ARROW = /^([\p{L}\p{N}_]+)\s*(<)?([-.]+)(?:\[(#[0-9A-Fa-f]{6})\])?([-.]*)>\s*([\p{L}\p{N}_]+)\s*(?::\s*(.*))?$/u;
// { } 를 붙이면 구역(묶음)이 되는 낱말. GROUPS 는 { } 가 있을 때만 읽는다(PR #19 에 남긴 결함: package { } 의 } 가 바깥 구역을 닫았다)
const GROUPS = new Set(["package", "folder", "frame", "cloud", "storage", "card", "artifact", "file", "stack", "hexagon", "process", "action"]);
const ZONES = new Set(["rectangle", "node", "component", "database", ...GROUPS]);
// 여러 줄 글의 시작과 끝: 메모(「: 글」 이나 따옴표 글이 없는 note) · legend · 주석. 그 안의 { } 는 묶음이 아니다
const TEXT_BLOCKS = [[/^[hr]?note\s+(?:left|right|top|bottom|over|across|as|on)\b(?!.*(?<!:):(?!:))/i, /^end ?[hr]?note$/i], [/^legend(?:\s+(?:left|right|center|top|bottom)\b.*)?$/i, /^end ?legend$/i], [/^\/'(?!.*'\/)/, /'\/$/]];
// 순서 그림에서 여러 줄을 묶는 틀의 낱말
export const FRAMES = new Set(["alt", "opt", "loop", "group", "par", "critical", "break"]);
export function splitName(s) { s = s.replace(/\\n/g, "\n"); const i = s.indexOf("\n"); return i < 0 ? [s.trim(), ""] : [s.slice(0, i).trim(), s.slice(i + 1).trim().replace(/\n/g, " ")]; }
// 한 줄로만 그리는 글(선 글 · 구역 · 메모 · 제목)의 「\n」 은 공백으로 바꾼다. 그대로 두면 역슬래시와 n 이 글자로 찍힌다(2026-12-23)
const flat = s => s.replace(/\s*\\n\s*/g, " ").trim();
export const isActivity = src => /^\s*(start|if\s*\(|:.*;)/m.test(src) && !src.includes("participant");
export function parse(src) {
  const P = { title: "", parts: {}, order: [], steps: [], edges: [], clusters: [], lr: false, seq: false, unknown: [], open: [], groups: [], unclosed: [] }; const stack = [];   // open: 아직 닫히지 않은 틀(alt · loop 등)의 줄, groups: 그리지 않는 묶음의 첫 줄, unclosed: } 가 없는 구역의 이름
  let skip = 0, skipName = "", textEnd = null;   // skip: 구역이 아닌 선언의 { } 안이면 그 깊이, skipName: 그 선언의 이름, textEnd: 여러 줄 글 안이면 그 끝을 찾는 식
  // stack 에는 그리지 않는 묶음({ group: 첫 줄 })도 넣어 } 의 짝을 맞춘다. 안의 상자는 그것을 둘러싼 구역에 넣는다
  const zone = () => stack.findLast(c => !c.group);
  // PlantUML 의 글자 번호 표기 <U+005B> 를 글자로 되돌린다
  const rows = src.replace(/<U\+([0-9A-F]{4,6})>/gi, (all, h) => { const c = parseInt(h, 16); return c <= 0x10FFFF && (c >= 0x20 || c === 9) && c !== 0xFFFE && c !== 0xFFFF && !(c >= 0xD800 && c <= 0xDFFF) ? String.fromCodePoint(c) : all; }).split(/\r?\n/).map(s => s.trim());
  for (const [n, l] of rows.entries()) {
    if (textEnd) { if (textEnd.test(l)) textEnd = null; else if (l === "}" || l.endsWith("{")) { P.unknown.push(l); continue; } }   // 주석의 끝('/)은 ' 로 시작하므로 주석 줄을 거르기 전에 본다
    if (l.startsWith("skinparam") && l.endsWith("{")) { if (!skip++) skipName = ""; continue; }
    if (!l || l.startsWith("'") || l.startsWith("skinparam") || l.startsWith("@")) continue;
    // entity 등의 { } 안은 읽지 않는다: 줄마다 알리고, 자기 } 까지만 닫는다(전에는 그 } 가 바깥 구역을 닫았다, v0.9.1)
    if (skip) { if (l === "}") skip--; else { if (l.endsWith("{")) skip++; P.unknown.push(l); } continue; }
    if (!textEnd) textEnd = TEXT_BLOCKS.find(([s, e]) => s.test(l) && rows.slice(n + 1).some(t => e.test(t)))?.[1] || null;   // 끝이 없으면 여러 줄 글로 보지 않는다
    if (l.startsWith("title ")) { P.title = flat(l.slice(6)); continue; }
    if (l === "left to right direction") { P.lr = true; continue; }
    let m = l.match(DECL);
    if (m && (m[6] || !GROUPS.has(m[1]))) {
      const [, k, q, bare, alias0, col, brace] = m; const label = q || bare; const alias = alias0 || bare || q;
      if (brace && ZONES.has(k)) { const c = { id: alias, label: flat(label), nodes: [], up: P.clusters.indexOf(zone()) };  // up: 바깥 구역의 번호, 없으면 -1
        P.clusters.push(c); stack.push(c); continue; }
      const [nm, sub] = splitName(label);
      P.parts[alias] = { kind: k, name: nm, sub, col: col || null }; P.order.push(alias);
      if (k === "usecase") P.parts[alias].text = label.replace(/\\n/g, "\n");  // 타원은 작은 글이 없어 모든 줄을 그대로 그린다(layout.js ovalLines)
      zone()?.nodes.push(alias);
      if (brace) { skip = 1; skipName = flat(label); }
      continue;
    }
    if (l === "}" && stack.length) { stack.pop(); continue; }
    // 꼬리표에는 원래 낱말을 쓴다(전에는 opt 말고 모두 alt 로 그렸다, v0.9.1)
    if ((m = l.match(/^(alt|opt|loop|group|par|critical|break)\b\s*(.*)$/))) { P.steps.push([m[1], flat(m[2])]); P.open.push(l); continue; }
    // 짝이 없는 else · end 는 그리지 않고 알린다(전에는 그리다가 멈췄다, v0.9.1)
    if (!P.open.length && /^(else\b.*|end)$/.test(l)) { P.unknown.push(l); continue; }
    if ((m = l.match(/^else\b\s*(.*)$/))) { P.steps.push(["else", flat(m[1])]); continue; }
    if (l === "end") { P.steps.push(["end"]); P.open.pop(); continue; }
    if ((m = l.match(/^note\s+over\s+([\p{L}\p{N}_]+)\s*(?:,\s*([\p{L}\p{N}_]+))?\s*:\s*(.*)$/u))) { P.steps.push(["note", m[1], m[2] || m[1], flat(m[3])]); continue; }
    if ((m = l.match(ARROW))) {
      const [, a, lt, d1, col, d2, b, t] = m; const s = d1 + d2;
      // 순서 그림은 -- 가 응답(점선), 유스케이스 · 구성 그림은 . 이 점선
      P.edges.push({ a, b, t: flat(t || ""), dashSeq: s.includes("--") || s.includes("."), dashGraph: s.includes("."), col: col || null, both: !!lt });
      P.steps.push(["msg", P.edges.length - 1]); continue;
    }
    // 모르는 묶음(together · 이름 없는 rectangle · <<꼬리표>> 가 붙은 package 등): 테두리는 그리지 않고 자기 } 까지만 닫는다
    if (l.endsWith("{")) { P.groups.push(l); stack.push({ group: l }); continue; }
    P.unknown.push(l);
  }
  for (const _ of P.open) P.steps.push(["end"]);   // 닫히지 않은 틀은 끝까지 그린다
  // 구역 낱말이 아닌 묶음(class 등)은 빼고 알린다: PlantUML 배치에서는 여기서 모르는 문법도 정상 입력이다
  P.unclosed = stack.filter(c => !c.group || ZONES.has(/^\w*/.exec(c.group)[0].toLowerCase()) || /^(together|namespace)\b/i.test(c.group)).map(c => c.group || c.label || c.id);
  if (skip && skipName) P.unclosed.push(skipName);
  P.seq = Object.values(P.parts).some(p => p.kind === "participant") || P.steps.some(s => FRAMES.has(s[0]) || s[0] === "else");
  return P;
}
export function parseActivity(src, yes) {
  // yes: 「else 없는 if」의 이어지는 흐름에 붙일 말(한국어 글이면 「예」, 아니면 "yes")
  const P = { title: "", parts: {}, order: [], steps: [], edges: [], clusters: [], lr: false, seq: false, unknown: [] };
  let pend = [], first = true, n = 0; const stack = [];
  const add = (kind, name, col) => { const a = "n" + (++n);
    // 상자는 다른 그림과 같이 첫 줄 = 제목, 나머지 = 작은 글. 시작 · 판정은 준 대로 줄을 나눈다(layout.js twoLines · ovalLines)
    const [nm, sub] = kind === "action" ? splitName(name) : [name.replace(/\\n/g, "\n"), ""];
    P.parts[a] = { kind, name: nm, sub, col: col || null }; P.order.push(a);
    for (const [s, lab] of pend) P.edges.push({ a: s, b: a, t: flat(lab || ""), dashSeq: false, dashGraph: false, col: null }); return a; };
  for (const raw of src.split(/\r?\n/)) {
    const l = raw.trim(); let m;
    if (!l || l.startsWith("'") || l.startsWith("@") || l.startsWith("skinparam") || l === "start") continue;
    if (l.startsWith("title ")) { P.title = flat(l.slice(6)); continue; }
    if (l === "left to right direction") { P.lr = true; continue; }
    if ((m = l.match(/^:(.*);\s*(?:<<(#[0-9A-Fa-f]{6})>>)?\s*$/))) { const a = add(first ? "start" : "action", m[1].trim(), m[2]); first = false; pend = [[a, null]]; continue; }
    if ((m = l.match(/^if\s*\((.*)\)\s*then\s*(?:\((.*)\))?\s*$/))) { const a = add("diamond", m[1].trim()); stack.push({ d: a, ends: [], else: false }); pend = [[a, m[2]]]; continue; }
    if ((m = l.match(/^else\s*(?:\((.*)\))?\s*$/)) && stack.length) { const f = stack[stack.length - 1]; f.ends.push(...pend); f.else = true; pend = [[f.d, m[1]]]; continue; }
    if (l === "endif" && stack.length) { const f = stack.pop(); pend = [...f.ends, ...pend]; if (!f.else) pend.push([f.d, yes]); continue; }
    if (["stop", "end", "kill", "detach"].includes(l)) { pend = []; continue; }
    P.unknown.push(l);
  }
  return P;
}
