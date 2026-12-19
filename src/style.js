// 구조에서의 위치: draw.js · layout.js · pptx.js 가 부른다. 색 · 역할(사람 · 저장소 · 모델 등) 판단을 한곳에 둔다.
// 색 · 상자 스타일은 diagram-design(MIT, Cathryn Lavery)을 참고했다. Python 판 combo.py 와 같은 값.
export const C = { INK: "#00143A", MUTED: "#4f5d75", SOFT: "#5a6580", ACC: "#C2410C", LINK: "#2e5aa8", ACC_T: "#F9ECE7", EXT_T: "#ECEEF1", ZONE_F: "#FAFAFB", ZONE_S: "#DADDE3", WHITE: "#FFFFFF", GRID: "#9AA3B2" };
export const NODE_COL = { accent: [C.ACC_T, C.ACC], ext: [C.EXT_T, C.SOFT], user: ["#DCE7F8", "#2E5AA8"], svc: [C.WHITE, C.INK], store: ["#E7F4EC", "#2F7D4F"], ai: ["#F0EBFA", "#6B4FA8"] };
export const ZONE_TONES = [["#F3F7FD", "#C9D8F0"], ["#F2F9F4", "#C4E2CF"], ["#F6F3FC", "#D6CCEE"], ["#FDF8EE", "#EED9AE"]];
export const NODE_W = { user: 2.2, accent: 2.2 };
export const nodeCol = k => NODE_COL[k] || [C.WHITE, C.INK];
export const zoneCol = tone => tone == null ? [C.ZONE_F, C.ZONE_S] : ZONE_TONES[tone % ZONE_TONES.length];
export const DIAMOND = { plain: [C.WHITE, C.INK], rich: ["#FFF6E0", "#B7791F"] };
// 사람이 아닌 액터 · 저장소 · 모델을 이름 낱말로 가린다. 한국어 · 영어 낱말을 함께 본다(2026-12-19 영어 낱말 추가)
const NONHUMAN = /api|타이머|시각|서비스|정보|\bai\b|mcp|서버|시스템|bot|github|actions|cron|외부|앱|지도|service|server|system|\bapp\b|timer|clock|schedul|external|gateway|webhook|worker|\bjob\b|batch|cloud|sensor|device|platform|engine|portal|third.?party|\bmap\b|\bsdk\b|backend|frontend|browser|client|robot/i;
const STORE = /\bdb\b|database|버킷|bucket|저장|storage|\bstore\b|\bs3\b|mariadb|mysql|postgres|redis|sqlite|mongo|기록|이력|\blogs?\b|history|archive|cache|warehouse|jsonl|파일|\bfiles?\b|\btable\b|ledger/i;
const AI = /모델|model|\bai\b|onnx|llm|학습|\bml\b|training|inference|predict|neural|gpt|claude/i;
export const isHuman = p => !NONHUMAN.test((p.name || "") + " " + (p.sub || ""));
export function roleKind(p, rich) {
  // 색 보강: 사람=파랑 · 외부=회색, 강조=주황, 저장소=초록, 모델 · AI=보라, 나머지 시스템=흰색
  const k = p.kind || "";
  if (k === "actor") return rich && isHuman(p) ? "user" : "ext";
  if (p.accent) return "accent";
  if (!rich) return "";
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
