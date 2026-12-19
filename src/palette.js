// 구조에서의 위치: index.js 가 부른다(옵션 palette · 환경 변수 COMBO_PALETTE). 외부 색표 파일을 읽어 style.js 의 역할 이름 → #RRGGBB 로 바꾼다.
// 받는 파일: slide-master 의 spec_lock.md(「## colors」 절의 「- 이름: #색」 줄) · JSON(역할 이름을 키로). 덱과 그림의 색을 맞추려고(2026-12-19).
import fs from "fs"; import path from "path";
import { ROLE_DEFAULTS } from "./style.js";

// spec_lock.md 이름 → combo 역할. 앞 이름이 없으면 뒤 이름을 본다. 대응이 없는 역할은 기본값으로 남는다(README 표와 같게 유지)
export const SPEC_LOCK_MAP = {
  ink: ["text", "primary"], muted: ["text_secondary"], soft: ["text_secondary"], accent: ["warn", "orange_ink"], link: ["accent"],
  accent_fill: ["warn_soft", "orange_soft"], ext_fill: ["secondary_bg"], zone_fill: ["secondary_bg"], zone_line: ["border"], grid: ["border_strong"],
  user_fill: ["blue_soft"], user_line: ["accent"], store_fill: ["green_soft"], store_line: ["green"],
  zone1_fill: ["blue_soft"], zone1_line: ["blue_line"], zone2_fill: ["green_soft"], zone2_line: ["green_line"], zone3_fill: ["teal_soft"], zone3_line: ["teal_line"],
  zone4_fill: ["orange_soft"], zone4_line: ["orange_line"], decision_fill: ["orange_soft"], decision_line: ["orange_ink"],
};
const HEX = /^#[0-9a-f]{6}$/i;

export function specLockColors(text) {
  // 「## colors」 절 안의 「- 이름: #RRGGBB」 줄만 읽는다(다음 「## 」에서 끝)
  const out = {}, bad = []; let on = false;
  for (const line of text.split(/\r?\n/)) {
    if (/^##\s/.test(line)) { on = /^##\s+colou?rs\b/i.test(line); continue; }
    // 형식이 #RRGGBB 가 아닌 줄은 bad 로 모아 보고한다(피클 #8 의견)
    const m = on && /^\s*[-*]\s*([\w-]+)\s*:\s*(\S+)/.exec(line);
    if (m && HEX.test(m[2].replace(/[,;]$/, ""))) out[m[1].toLowerCase()] = m[2].replace(/[,;]$/, "");
    else if (m) bad.push(m[1] + " (not #RRGGBB)");
  }
  return Object.defineProperty(out, "bad", { value: bad, enumerable: false });
}

export function specLockTypography(text) {
  // 「## typography」 절: font_family 의 첫 글꼴, diagram_xs ~ diagram_xxl(pt) 중 가장 작은 · 큰 값
  const out = {}; let on = false; const sizes = [];
  for (const line of text.split(/\r?\n/)) {
    if (/^##\s/.test(line)) { on = /^##\s+typography\b/i.test(line); continue; }
    if (!on) continue;
    const m = /^\s*[-*]\s*([\w-]+)\s*:\s*(.+?)\s*$/.exec(line); if (!m) continue;
    if (m[1] === "font_family") out.font = m[2].split(",")[0].trim().replace(/^["']|["']$/g, "");
    if (/^diagram_/.test(m[1]) && !isNaN(+m[2])) sizes.push(+m[2]);
  }
  if (sizes.length) { out.minPt = Math.min(...sizes); out.maxPt = Math.max(...sizes); }
  return out;
}

export function loadPalette(file) {
  // → { roles: {역할: #색}, note: 보고 한 줄, typo: {font, minPt, maxPt}(spec_lock.md 의 typography, 덱에 넣을 때 씀) }. 읽지 못하면 roles 는 비고 note 에 까닭(그림은 기본 색으로 계속 그린다)
  const name = path.basename(file); let text;
  try { text = fs.readFileSync(file, "utf8"); } catch (e) { return { roles: {}, note: "palette: cannot read " + file + " (" + e.code + "): default colors are used" }; }
  const roles = {}, bad = []; let typo = {};
  if (/\.json$/i.test(file)) {
    let j; try { j = JSON.parse(text); } catch (e) { return { roles: {}, note: "palette: " + name + " is not valid JSON (" + e.message + "): default colors are used" }; }
    for (const [k, v] of Object.entries(j || {})) {
      const key = k.toLowerCase();
      if (!Object.hasOwn(ROLE_DEFAULTS, key)) bad.push(k + " (unknown role)"); else if (!HEX.test(String(v))) bad.push(k + " (not #RRGGBB)"); else roles[key] = v;
    }
  } else {
    const cols = specLockColors(text); typo = specLockTypography(text);
    if (!Object.keys(cols).length) return { roles: {}, note: "palette: no '## colors' lines like '- primary: #00143A' in " + name + ": default colors are used" };
    for (const [role, names] of Object.entries(SPEC_LOCK_MAP)) { const n = names.find(x => cols[x]); if (n) roles[role] = cols[n]; }
    // 대응표에 없는 이름도 알린다(그림에 쓰이지 않는 덱 색)
    const used = new Set(Object.values(SPEC_LOCK_MAP).flat());
    bad.push(...cols.bad, ...Object.keys(cols).filter(k => !used.has(k) && k !== "bg").map(k => k + " (no role)"));
  }
  const kept = Object.keys(ROLE_DEFAULTS).filter(k => !Object.hasOwn(roles, k));
  const note = "palette: " + name + " (" + Object.keys(roles).length + " of " + Object.keys(ROLE_DEFAULTS).length + " roles" + (kept.length ? "; default kept: " + kept.join(", ") : "") + ")" + (bad.length ? "; ignored: " + bad.join(", ") : "");
  return { roles, note, typo };
}
