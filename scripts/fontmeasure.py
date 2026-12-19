# 구조에서의 위치: combo.py 가 부른다(setup_font · 글자 폭). main 브랜치 Node 판 src/font.js 와 같은 규칙. 그림에 쓸 글꼴을 정하고, 그 글꼴 파일에서 글자 폭을 읽는다.
# 기본은 받은 PC 의 기본 글꼴(Windows 메시지 글꼴, 그 밖은 fontconfig 의 sans-serif) — 글꼴 파일을 저장소에 넣지 않으려고(2026-12-19).
# 외부 라이브러리 없이 OpenType 표(name · cmap · hmtx · hhea · head)만 읽는다. 글꼴에 없는 글자는 어림값(한글 · 한자 1.0, 그 밖 0.58 em)으로 센다.
import os, sys, struct, subprocess, shutil

def _read(f, off, n):
    f.seek(off); return f.read(n)

def _faces(path):
    # 파일 안 글꼴들의 시작 위치(.ttc 는 여러 개)
    with open(path, 'rb') as f:
        h = f.read(12)
        if h[:4] == b'ttcf':
            n = struct.unpack('>I', h[8:12])[0]
            return list(struct.unpack('>%dI' % n, _read(f, 12, 4 * n)))
    return [0]

def _dir(f, off):
    n = struct.unpack('>H', _read(f, off + 4, 2))[0]
    raw = _read(f, off + 12, 16 * n); t = {}
    for i in range(n):
        tag, _, o, ln = struct.unpack('>4sIII', raw[16 * i:16 * i + 16]); t[tag.decode('latin-1')] = (o, ln)
    return t

def _names(f, t):
    # (nameID, 언어, 글) 목록. Windows 표(플랫폼 3)는 UTF-16, Mac 표(1)는 latin-1
    if 'name' not in t: return []
    o, ln = t['name']; d = _read(f, o, ln)
    cnt, so = struct.unpack('>HH', d[2:6]); out = []
    for i in range(cnt):
        p, e, lang, nid, l, so2 = struct.unpack('>HHHHHH', d[6 + 12 * i:18 + 12 * i])
        if nid not in (1, 2, 16, 17): continue
        s = d[so + so2:so + so2 + l]
        try: out.append((nid, lang if p == 3 else -1, s.decode('utf-16-be') if p in (0, 3) else s.decode('latin-1')))
        except Exception: pass
    return out

def font_info(path, off):
    # 영문 글꼴 이름 · 스타일 이름 · 모든 언어의 이름
    with open(path, 'rb') as f:
        nm = _names(f, _dir(f, off))
    def pick(ids):
        for nid in ids:
            for n, lang, s in nm:
                if n == nid and lang in (0x409, -1): return s
        for nid in ids:
            for n, lang, s in nm:
                if n == nid: return s
        return ''
    return pick((16, 1)), pick((17, 2)), {s.casefold() for n, l, s in nm if n in (1, 16)}

class Face:
    # 글자 → 폭(em). cmap 4 · 12 형식만 읽는다(OpenType 글꼴은 대부분 이 둘이 있다)
    def __init__(self, path, off):
        self.path, self.off = path, off
        with open(path, 'rb') as f:
            t = _dir(f, off)
            self.upm = struct.unpack('>H', _read(f, t['head'][0] + 18, 2))[0]
            nh = struct.unpack('>H', _read(f, t['hhea'][0] + 34, 2))[0]
            hm = _read(f, t['hmtx'][0], 4 * nh)
            self.adv = [struct.unpack('>H', hm[4 * i:4 * i + 2])[0] for i in range(nh)]
            co, cl = t['cmap']; cm = _read(f, co, cl)
        n = struct.unpack('>H', cm[2:4])[0]; best = None
        for i in range(n):
            p, e, so = struct.unpack('>HHI', cm[4 + 8 * i:12 + 8 * i])
            fmt = struct.unpack('>H', cm[so:so + 2])[0]
            if fmt == 12 and (p, e) in ((3, 10), (0, 4), (0, 6)): best = (12, so); break
            if fmt == 4 and (p, e) in ((3, 1), (0, 3)) and not best: best = (4, so)
        self.cm, self.fmt = cm, best
    def gid(self, cp):
        if not self.fmt: return 0
        fmt, so = self.fmt; cm = self.cm
        if fmt == 12:
            ng = struct.unpack('>I', cm[so + 12:so + 16])[0]; lo, hi = 0, ng - 1
            while lo <= hi:
                m = (lo + hi) // 2; s, e, g = struct.unpack('>III', cm[so + 16 + 12 * m:so + 28 + 12 * m])
                if cp < s: hi = m - 1
                elif cp > e: lo = m + 1
                else: return g + cp - s
            return 0
        if cp > 0xFFFF: return 0
        seg = struct.unpack('>H', cm[so + 6:so + 8])[0] // 2
        ends = so + 14; starts = ends + 2 * seg + 2; deltas = starts + 2 * seg; ranges = deltas + 2 * seg
        for i in range(seg):
            if struct.unpack('>H', cm[ends + 2 * i:ends + 2 * i + 2])[0] >= cp:
                st = struct.unpack('>H', cm[starts + 2 * i:starts + 2 * i + 2])[0]
                if st > cp: return 0
                dl = struct.unpack('>h', cm[deltas + 2 * i:deltas + 2 * i + 2])[0]
                ro = struct.unpack('>H', cm[ranges + 2 * i:ranges + 2 * i + 2])[0]
                if ro == 0: return (cp + dl) & 0xFFFF
                p = ranges + 2 * i + ro + 2 * (cp - st)
                g = struct.unpack('>H', cm[p:p + 2])[0]
                return (g + dl) & 0xFFFF if g else 0
        return 0
    def em(self, ch):
        g = self.gid(ord(ch))
        if g == 0: return None
        return (self.adv[g] if g < len(self.adv) else self.adv[-1]) / self.upm

def _font_files():
    # 이 PC 의 글꼴 파일 목록
    fs = []
    if sys.platform == 'win32':
        import winreg
        for root, base in ((winreg.HKEY_LOCAL_MACHINE, os.path.join(os.environ.get('WINDIR', r'C:\Windows'), 'Fonts')), (winreg.HKEY_CURRENT_USER, '')):
            try: k = winreg.OpenKey(root, r'SOFTWARE\Microsoft\Windows NT\CurrentVersion\Fonts')
            except OSError: continue
            i = 0
            while True:
                try: _, v, _ = winreg.EnumValue(k, i)
                except OSError: break
                i += 1
                p = v if os.path.isabs(v) else os.path.join(base, v)
                if p.lower().endswith(('.ttf', '.otf', '.ttc')): fs.append(p)
    else:
        for d in ('/System/Library/Fonts', '/Library/Fonts', os.path.expanduser('~/Library/Fonts'), '/usr/share/fonts', '/usr/local/share/fonts', os.path.expanduser('~/.local/share/fonts'), os.path.expanduser('~/.fonts')):
            for r, _, names in os.walk(d):
                fs += [os.path.join(r, n) for n in names if n.lower().endswith(('.ttf', '.otf', '.ttc'))]
    return [p for p in fs if os.path.isfile(p)]

def default_font_name():
    # 받은 PC 의 기본 글꼴 이름(한글 글꼴을 따로 찾지 않는다)
    if sys.platform == 'win32':
        try:
            import ctypes, ctypes.wintypes as w
            class LF(ctypes.Structure):
                _fields_ = [('a', w.LONG * 5), ('b', w.BYTE * 8), ('lfFaceName', w.WCHAR * 32)]
            class NCM(ctypes.Structure):
                _fields_ = [('cbSize', w.UINT), ('i', ctypes.c_int * 5), ('cap', LF), ('j', ctypes.c_int * 2), ('scap', LF), ('k', ctypes.c_int * 2), ('menu', LF), ('status', LF), ('msg', LF), ('pad', ctypes.c_int)]
            n = NCM(); n.cbSize = ctypes.sizeof(NCM)
            if ctypes.windll.user32.SystemParametersInfoW(0x29, n.cbSize, ctypes.byref(n), 0) and n.msg.lfFaceName: return n.msg.lfFaceName
        except Exception: pass
        return 'Segoe UI'
    if shutil.which('fc-match'):
        r = subprocess.run(['fc-match', '-f', '%{family[0]}', 'sans-serif'], capture_output=True, text=True)
        if r.returncode == 0 and r.stdout.strip(): return r.stdout.strip()
    return 'Helvetica' if sys.platform == 'darwin' else 'DejaVu Sans'

def find_faces(name):
    # 이름이 같은 글꼴의 보통 · 굵게 (path, off). 이름은 모든 언어의 이름과 비교한다(Windows 는 「맑은 고딕」처럼 현지 이름을 돌려준다)
    key = name.casefold(); reg = bold = None; eng = name
    for p in _font_files():
        try: offs = _faces(p)
        except Exception: continue
        for off in offs:
            try: fam, sub, alln = font_info(p, off)
            except Exception: continue
            if key not in alln: continue
            eng = fam or eng; s = sub.casefold()
            if s in ('regular', 'normal', 'book', 'roman') and not reg: reg = (p, off)
            elif s == 'bold' and not bold: bold = (p, off)
            elif not reg and 'italic' not in s and 'bold' not in s: reg = (p, off)
        if reg and bold: break
    return eng, reg, bold

def est(ch):
    # 글꼴에 없는 글자의 어림 폭(em): 한글 · 한자 등 1.0, 그 밖(기호 U+2000 ~ U+2E7F 포함) 0.58
    c = ord(ch)
    return 1.0 if c >= 0x1100 and not (0x2000 <= c < 0x2E80) else 0.58

def resolve(name=None, file=None):
    # → {name: 그림에 쓸 영문 글꼴 이름, cw: 글자 폭 함수(em), files: PNG 에 넘길 파일, src: 설명, missing: 글꼴에 없던 글자}
    reg = bold = None
    if file:
        offs = _faces(file); fam, _, _ = font_info(file, offs[0]); reg = (file, offs[0]); name = name or fam
    else:
        name, reg, bold = find_faces(name or default_font_name())
    fr = Face(*reg) if reg else None
    fb = Face(*bold) if bold else None
    cache = {}; missing = set()
    def cw(ch):
        # 굵게(상자 글)를 기준으로 잰다: 굵은 글꼴이 없으면 보통 폭 x 1.07 (맑은 고딕 · Noto Sans KR 측정값). 렌더러 차이 몫으로 3% 더한다
        if ch in cache: return cache[ch]
        v = fb.em(ch) if fb else None
        if v is None and fr:
            v = fr.em(ch)
            if v is not None: v *= 1.07
        if v is None:
            if ch.strip(): missing.add(ch)
            v = est(ch)
        else: v *= 1.03
        cache[ch] = v; return v
    files = [x[0] for x in (reg, bold) if x]
    src = (reg[0] + (' + ' + bold[0] if bold else '')) if reg else 'not found (estimated widths)'
    return {'name': name, 'cw': cw, 'files': files, 'src': src, 'missing': missing}
