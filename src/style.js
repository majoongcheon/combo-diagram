// 구조에서의 위치: draw.js · layout.js · pptx.js 가 부른다. 색 · 역할(사람 · 저장소 · 모델 등) 판단을 한곳에 둔다.
// 색 · 상자 스타일은 diagram-design(MIT, Cathryn Lavery)을 참고했다. Python 판 combo.py 와 같은 값.
// 역할 색 기본값. 외부 색표(palette.js)를 받으면 그림마다 applyPalette 로 바꿔 끼운다(MCP 서버는 오래 떠 있으므로 매번 기본값에서 다시 시작)
export const ROLE_DEFAULTS = {
  ink: "#00143A", muted: "#4f5d75", soft: "#5a6580", accent: "#C2410C", link: "#2e5aa8", accent_fill: "#F9ECE7", ext_fill: "#ECEEF1",
  zone_fill: "#FAFAFB", zone_line: "#DADDE3", grid: "#9AA3B2", user_fill: "#DCE7F8", user_line: "#2E5AA8", store_fill: "#E7F4EC", store_line: "#2F7D4F",
  ai_fill: "#F0EBFA", ai_line: "#6B4FA8", zone1_fill: "#F3F7FD", zone1_line: "#C9D8F0", zone2_fill: "#F2F9F4", zone2_line: "#C4E2CF",
  zone3_fill: "#F6F3FC", zone3_line: "#D6CCEE", zone4_fill: "#FDF8EE", zone4_line: "#EED9AE", decision_fill: "#FFF6E0", decision_line: "#B7791F",
};
export const C = {}, NODE_COL = {}, ZONE_TONES = [], DIAMOND = {};
export function applyPalette(roles = {}) {
  // 받은 역할만 덮어쓰고 나머지는 기본값. 다른 파일은 C · NODE_COL 등을 그릴 때 읽으므로 객체를 바꾸지 않고 내용만 바꾼다
  const r = { ...ROLE_DEFAULTS, ...roles };
  Object.assign(C, { INK: r.ink, MUTED: r.muted, SOFT: r.soft, ACC: r.accent, LINK: r.link, ACC_T: r.accent_fill, EXT_T: r.ext_fill, ZONE_F: r.zone_fill, ZONE_S: r.zone_line, WHITE: "#FFFFFF", GRID: r.grid });
  Object.assign(NODE_COL, { accent: [C.ACC_T, C.ACC], ext: [C.EXT_T, C.SOFT], user: [r.user_fill, r.user_line], blue: [r.user_fill, r.user_line], svc: [C.WHITE, C.INK], store: [r.store_fill, r.store_line], ai: [r.ai_fill, r.ai_line] });
  ZONE_TONES.splice(0, ZONE_TONES.length, ...[1, 2, 3, 4].map(i => [r["zone" + i + "_fill"], r["zone" + i + "_line"]]));
  Object.assign(DIAMOND, { plain: [C.WHITE, C.INK], rich: [r.decision_fill, r.decision_line] });
}
applyPalette();
export const NODE_W = { user: 2.2, accent: 2.2 };
export const nodeCol = k => NODE_COL[k] || [C.WHITE, C.INK];
export const zoneCol = tone => tone == null ? [C.ZONE_F, C.ZONE_S] : ZONE_TONES[tone % ZONE_TONES.length];
// 사람이 아닌 액터 · 저장소 · 모델을 이름 낱말로 가린다. 한국어 · 영어 낱말을 함께 본다(2026-12-19 영어 낱말 추가)
const NONHUMAN = /api|타이머|시각|서비스|정보|\bai\b|mcp|서버|시스템|bot|github|actions|cron|외부|앱|지도|service|server|system|\bapp\b|timer|clock|schedul|external|gateway|webhook|worker|\bjob\b|batch|cloud|sensor|device|platform|engine|portal|third.?party|\bmap\b|\bsdk\b|backend|frontend|browser|client|robot/i;
const STORE = /\bdb\b|database|버킷|bucket|저장|storage|\bstore\b|\bs3\b|mariadb|mysql|postgres|redis|sqlite|mongo|기록|이력|\blogs?\b|history|archive|cache|warehouse|jsonl|파일|\bfiles?\b|\btable\b|ledger/i;
const AI = /모델|model|\bai\b|onnx|llm|학습|\bml\b|training|inference|predict|neural|gpt|claude/i;
export const isHuman = p => !NONHUMAN.test((p.name || "") + " " + (p.sub || ""));
// .puml 에서 준 채움색 → 상자 종류. 색을 준 것은 모두 강조로 그리던 것을 고침(2026-12-23): 흰색 = 흰 상자, 회색 = 회색, 붉은 · 노란 계열 = 강조, 파랑 · 초록 · 보라 = 그 색 상자
// 단색 판(plain)은 강조와 회색만 구분한다. 색이 없으면 ""(이름 낱말로 고름)
export function fillKind(col, rich = true) {
  if (!col) return "";
  let h = String(col).toLowerCase().replace(/^#/, ""), k;
  if (/^[0-9a-f]{3}$/.test(h)) h = [...h].map(c => c + c).join("");
  if (/^[0-9a-f]{8}$/.test(h)) h = h.slice(0, 6);  // #RRGGBBAA: 투명도는 버리고 색만 본다
  if (/^[0-9a-f]{6}$/.test(h)) {
    const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)), hi = Math.max(r, g, b), lo = Math.min(r, g, b);
    if (hi - lo <= 8) k = lo >= 250 ? "svc" : "ext";
    else if (r >= g && r > b) k = "accent";
    else if (g >= b) k = "store";
    else k = r > g ? "ai" : "blue";
  } else k = /white|snow/.test(h) ? "svc" : /gr[ae]y|silver|^black$/.test(h) ? "ext" : /blue|navy|cyan|aqua/.test(h) ? "blue" : /green|lime|olive|teal/.test(h) ? "store" : /purple|violet|indigo/.test(h) ? "ai" : "accent";
  return rich || k === "accent" || k === "ext" ? k : "";
}
export function roleKind(p, rich) {
  // 색 보강: 사람=파랑 · 외부=회색, 강조=주황, 저장소=초록, 모델 · AI=보라, 나머지 시스템=흰색
  const k = p.kind || "";
  if (k === "actor") return rich && isHuman(p) ? "user" : "ext";
  const f = fillKind(p.col, rich);
  if (f) return f;
  if (!rich || k === "action" || k === "start") return "";
  if (["database", "collections", "queue"].includes(k)) return "store";
  const t = ((p.name || "") + " " + (p.sub || "")).toLowerCase();
  if (AI.test(t)) return "ai";
  if (STORE.test(t)) return "store";
  return "svc";
}
export function colorOf(h, dflt) {
  // .puml 의 #RRGGBB 를 세 가지 선 색으로: 붉은 계열=강조(주황), 푸른 계열=파랑, 그 밖=회색
  if (!h) return dflt; h = h.toLowerCase().replace(/^#/, "");
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  if ([r, g, b].some(Number.isNaN)) return dflt;
  if (r > g && r > b) return C.ACC; if (b > r) return C.LINK; return C.MUTED;
}
