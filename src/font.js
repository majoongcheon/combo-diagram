// 구조에서의 위치: index.js 가 부른다(resolveFont · fontsCovering). 그림에 쓸 글꼴을 정하고, 그 글꼴 파일에서 글자 폭을 읽는다.
// 기본은 받은 PC 의 기본 글꼴(Windows 메시지 글꼴, 그 밖은 fontconfig 의 sans-serif) — 글꼴 파일을 저장소에 넣지 않으려고(2026-12-19).
// 외부 라이브러리 없이 OpenType 표(name · cmap · hmtx · hhea · head)만 읽는다. 글꼴에 없는 글자는 어림값(한글 · 한자 1.0, 그 밖 0.58 em).
import fs from "fs"; import os from "os"; import path from "path"; import { execFileSync } from "child_process";

function rd(fd, off, n) { const b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, off); return b; }
function faces(file) {
  const fd = fs.openSync(file, "r");
  try { const h = rd(fd, 0, 12); if (h.toString("latin1", 0, 4) === "ttcf") { const n = h.readUInt32BE(8); const b = rd(fd, 12, 4 * n); return [...Array(n)].map((_, i) => b.readUInt32BE(4 * i)); } return [0]; }
  finally { fs.closeSync(fd); }
}
function dir(fd, off) {
  const n = rd(fd, off + 4, 2).readUInt16BE(0); const raw = rd(fd, off + 12, 16 * n); const t = {};
  for (let i = 0; i < n; i++) t[raw.toString("latin1", 16 * i, 16 * i + 4)] = [raw.readUInt32BE(16 * i + 8), raw.readUInt32BE(16 * i + 12)];
  return t;
}
function names(fd, t) {
  // (nameID, 언어, 글). Windows 표(플랫폼 3)와 유니코드 표(0)는 UTF-16BE, Mac 표(1)는 latin-1
  if (!t.name) return [];
  const [o, ln] = t.name; const d = rd(fd, o, ln); const cnt = d.readUInt16BE(2), so = d.readUInt16BE(4); const out = [];
  for (let i = 0; i < cnt; i++) {
    const b = 6 + 12 * i; const p = d.readUInt16BE(b), lang = d.readUInt16BE(b + 4), nid = d.readUInt16BE(b + 6), l = d.readUInt16BE(b + 8), so2 = d.readUInt16BE(b + 10);
    if (![1, 2, 16, 17].includes(nid)) continue;
    const s = d.subarray(so + so2, so + so2 + l);
    let txt;
    if (p === 0 || p === 3) { const sw = Buffer.from(s); sw.swap16(); txt = sw.toString("utf16le"); } else txt = s.toString("latin1");
    out.push([nid, p === 3 ? lang : -1, txt]);
  }
  return out;
}
export function fontInfo(file, off) {
  const fd = fs.openSync(file, "r"); let nm;
  try { nm = names(fd, dir(fd, off)); } finally { fs.closeSync(fd); }
  const pick = ids => { for (const id of ids) for (const [n, lang, s] of nm) if (n === id && (lang === 0x409 || lang === -1)) return s;
    for (const id of ids) for (const [n, , s] of nm) if (n === id) return s; return ""; };
  return { family: pick([16, 1]), style: pick([17, 2]), all: new Set(nm.filter(x => x[0] === 1 || x[0] === 16).map(x => x[2].toLowerCase())) };
}
export class Face {
  // 글자 → 폭(em). cmap 4 · 12 형식만 읽는다(OpenType 글꼴은 대부분 이 둘이 있다)
  constructor(file, off) {
    this.file = file; this.off = off; const fd = fs.openSync(file, "r");
    try {
      const t = dir(fd, off); this.upm = rd(fd, t.head[0] + 18, 2).readUInt16BE(0);
      const nh = rd(fd, t.hhea[0] + 34, 2).readUInt16BE(0); const hm = rd(fd, t.hmtx[0], 4 * nh);
      this.adv = [...Array(nh)].map((_, i) => hm.readUInt16BE(4 * i));
      this.cm = rd(fd, t.cmap[0], t.cmap[1]);
    } finally { fs.closeSync(fd); }
    const cm = this.cm, n = cm.readUInt16BE(2); this.fmt = null;
    for (let i = 0; i < n; i++) {
      const p = cm.readUInt16BE(4 + 8 * i), e = cm.readUInt16BE(6 + 8 * i), so = cm.readUInt32BE(8 + 8 * i), f = cm.readUInt16BE(so);
      if (f === 12 && ((p === 3 && e === 10) || (p === 0 && (e === 4 || e === 6)))) { this.fmt = [12, so]; break; }
      if (f === 4 && ((p === 3 && e === 1) || (p === 0 && e === 3)) && !this.fmt) this.fmt = [4, so];
    }
  }
  gid(cp) {
    if (!this.fmt) return 0; const [f, so] = this.fmt, cm = this.cm;
    if (f === 12) {
      let lo = 0, hi = cm.readUInt32BE(so + 12) - 1;
      while (lo <= hi) { const m = (lo + hi) >> 1, b = so + 16 + 12 * m, s = cm.readUInt32BE(b), e = cm.readUInt32BE(b + 4);
        if (cp < s) hi = m - 1; else if (cp > e) lo = m + 1; else return cm.readUInt32BE(b + 8) + cp - s; }
      return 0;
    }
    if (cp > 0xffff) return 0;
    const seg = cm.readUInt16BE(so + 6) / 2, ends = so + 14, starts = ends + 2 * seg + 2, deltas = starts + 2 * seg, ranges = deltas + 2 * seg;
    for (let i = 0; i < seg; i++) {
      if (cm.readUInt16BE(ends + 2 * i) >= cp) {
        const st = cm.readUInt16BE(starts + 2 * i); if (st > cp) return 0;
        const dl = cm.readInt16BE(deltas + 2 * i), ro = cm.readUInt16BE(ranges + 2 * i);
        if (ro === 0) return (cp + dl) & 0xffff;
        const g = cm.readUInt16BE(ranges + 2 * i + ro + 2 * (cp - st)); return g ? (g + dl) & 0xffff : 0;
      }
    }
    return 0;
  }
  em(ch) { const g = this.gid(ch.codePointAt(0)); if (!g) return null; return (g < this.adv.length ? this.adv[g] : this.adv[this.adv.length - 1]) / this.upm; }
}

let FILES = null;
export function fontFiles() {
  // 이 PC 의 글꼴 파일 목록(한 번만 모은다)
  if (FILES) return FILES; const fs_ = [];
  if (process.platform === "win32") {
    const win = process.env.WINDIR || "C:\\Windows";
    for (const [key, base] of [["HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Fonts", path.join(win, "Fonts")], ["HKCU\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Fonts", ""]]) {
      let out = ""; try { out = execFileSync("reg", ["query", key], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); } catch { continue; }
      for (const line of out.split(/\r?\n/)) { const m = line.match(/^\s+(.+?)\s+REG_(?:SZ|EXPAND_SZ)\s+(.+)$/); if (!m) continue;
        const v = m[2].trim(); const p = path.isAbsolute(v) ? v : path.join(base || path.join(win, "Fonts"), v); if (/\.(ttf|otf|ttc)$/i.test(p)) fs_.push(p); }
    }
  } else {
    const walk = d => { let es; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
      for (const e of es) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.(ttf|otf|ttc)$/i.test(e.name)) fs_.push(p); } };
    for (const d of ["/System/Library/Fonts", "/Library/Fonts", path.join(os.homedir(), "Library/Fonts"), "/usr/share/fonts", "/usr/local/share/fonts", path.join(os.homedir(), ".local/share/fonts"), path.join(os.homedir(), ".fonts")]) walk(d);
  }
  FILES = fs_.filter(p => { try { return fs.statSync(p).isFile(); } catch { return false; } });
  return FILES;
}
export function defaultFontName() {
  // 받은 PC 의 기본 글꼴 이름(언어별 글꼴을 따로 찾지 않는다)
  if (process.platform === "win32") {
    try {
      const out = execFileSync("reg", ["query", "HKCU\\Control Panel\\Desktop\\WindowMetrics", "/v", "MessageFont"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
      const hex = (out.match(/REG_BINARY\s+([0-9A-F]+)/i) || [])[1];
      if (hex) { const b = Buffer.from(hex, "hex").subarray(28, 92); const s = b.toString("utf16le").split("\0")[0].trim(); if (s) return s; }
    } catch {}
    return "Segoe UI";
  }
  try { const s = execFileSync("fc-match", ["-f", "%{family[0]}", "sans-serif"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); if (s) return s; } catch {}
  return process.platform === "darwin" ? "Helvetica" : "DejaVu Sans";
}
export function findFaces(name) {
  // 이름이 같은 글꼴의 보통 · 굵게 [file, off]. 이름은 모든 언어의 이름과 비교한다(Windows 는 「맑은 고딕」처럼 현지 이름을 돌려준다)
  // 보통 굵기를 먼저 고른다: 이름에 굵기가 없는 다른 굵기(ExtraLight 등)는 보통이 없을 때만 쓴다(ubuntu 에서 DejaVuSans-ExtraLight 를 고르던 것, 2026-12-19)
  const key = name.toLowerCase(); let reg = null, bold = null, eng = name, exact = false;
  for (const f of fontFiles()) {
    let offs; try { offs = faces(f); } catch { continue; }
    for (const off of offs) {
      let fi; try { fi = fontInfo(f, off); } catch { continue; }
      if (!fi.all.has(key)) continue;
      eng = fi.family || eng; const s = fi.style.toLowerCase();
      if (["regular", "normal", "book", "roman"].includes(s) && !exact) { reg = [f, off]; exact = true; }
      else if (s === "bold" && !bold) bold = [f, off];
      else if (!reg && !s.includes("italic") && !s.includes("bold")) reg = [f, off];
    }
    if (exact && bold) break;
  }
  return { name: eng, reg, bold };
}
const est = ch => { const c = ch.codePointAt(0); return (c >= 0x1100 && !(c >= 0x2000 && c < 0x2e80)) ? 1.0 : 0.58; };
// 그림에 한글이 있는데 기본 글꼴에 한글이 없을 때(Linux 의 DejaVu Sans · macOS 의 Helvetica) 차례로 찾는 한글 글꼴
const HANGUL_FONTS = ["Noto Sans CJK KR", "Noto Sans KR", "Apple SD Gothic Neo", "NanumGothic", "Nanum Gothic", "Malgun Gothic", "Source Han Sans KR", "UnDotum", "Baekmuk Gulim"];
const hasHangul = r => { try { return !!(r.reg && new Face(...r.reg).gid(0xAC00)); } catch { return false; } };
function hangulDefault() {
  // fontconfig 가 있으면 한국어 sans-serif 를 먼저 묻고, 없거나 한글이 없으면 이름 목록을 본다
  const names = [];
  try { const s = execFileSync("fc-match", ["-f", "%{family[0]}", "sans-serif:lang=ko"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); if (s) names.push(s); } catch {}
  for (const n of [...names, ...HANGUL_FONTS]) { const r = findFaces(n); if (hasHangul(r)) return r; }
  return null;
}
export function resolveFont(name, file, sample = "") {
  // → { name: 그림에 쓸 영문 글꼴 이름, cw: 글자 폭 함수(em), files: PNG 에 넘길 파일, src: 설명, missing: 글꼴에 없던 글자 }
  // sample: 그림 글 전체. 글꼴을 정하지 않았고 한글이 있는데 기본 글꼴에 한글이 없으면 한글 글꼴을 고른다(Linux · macOS 시험, 2026-12-19)
  let reg = null, bold = null;
  if (file) { const off = faces(file)[0]; reg = [file, off]; name = name || fontInfo(file, off).family; }
  else {
    let r = findFaces(name || defaultFontName());
    if (!name && /[가-힣]/.test(sample) && !hasHangul(r)) r = hangulDefault() || r;
    name = r.name; reg = r.reg; bold = r.bold;
  }
  const fr = reg ? new Face(...reg) : null, fb = bold ? new Face(...bold) : null;
  const cache = new Map(), missing = new Set();
  const cw = ch => {
    // 굵게(상자 글)를 기준으로 잰다: 굵은 글꼴이 없으면 보통 폭 x 1.07 (맑은 고딕 · Noto Sans KR 측정값). 렌더러 차이 몫으로 3% 더한다
    if (cache.has(ch)) return cache.get(ch);
    let v = fb ? fb.em(ch) : null;
    if (v == null && fr) { v = fr.em(ch); if (v != null) v *= 1.07; }
    if (v == null) { if (ch.trim()) missing.add(ch); v = est(ch); } else v *= 1.03;
    cache.set(ch, v); return v;
  };
  const files = [reg, bold].filter(Boolean).map(x => x[0]);
  return { name, cw, files, src: reg ? reg[0] + (bold ? " + " + bold[0] : "") : "not found (estimated widths)", missing };
}
export function fontsCovering(chars, have = []) {
  // PNG 용: 고른 글꼴에 없는 글자를 가진 글꼴 파일을 찾는다(resvg-wasm 은 시스템 글꼴을 스스로 읽지 못한다)
  const need = [...chars]; const out = []; if (!need.length) return out;
  for (const f of fontFiles()) {
    if (have.includes(f)) continue;
    let offs; try { offs = faces(f); } catch { continue; }
    let face; try { face = new Face(f, offs[0]); } catch { continue; }
    const got = need.filter(c => face.gid(c.codePointAt(0)));
    if (got.length) { out.push(f); for (const c of got) need.splice(need.indexOf(c), 1); }
    if (!need.length || out.length >= 3) break;
  }
  return out;
}
