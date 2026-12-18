#!/usr/bin/env bash
# combo-diagram 설치 도우미 (Linux · macOS)
# 하는 일: 필요한 도구가 있는지 보고, 없는 것만 설치한 뒤 예시 그림을 하나 그려 설치를 확인한다.
#   1. Python 3 확인 (없으면 설치 명령만 알려 주고 멈춘다)
#   2. Graphviz(dot) 확인, 없으면 apt-get · dnf · brew 로 설치 (root 가 아니면 sudo)
#   3. python-pptx 확인, 없으면 pip 로 설치
#      시스템 Python 이 pip 를 막으면(PEP 668, Ubuntu 24.04 등) --user --break-system-packages 로 내 계정에만 설치
#   4. Node.js 가 있으면 tools 폴더에서 npm ci (PNG 변환용)
#   4-1. 기본 글꼴 Noto Sans KR 이 없으면 내 계정 글꼴 폴더에 설치 (pptx 를 같은 글꼴로 보려고, sudo 필요 없음)
#   5. examples/gate.puml 을 그려 svg · pptx 가 생기는지 확인
# 실행: 이 파일이 있는 스킬 폴더에서  bash install.sh
# 실행 전에 이 파일 내용을 먼저 읽어 보세요.
# 종료 코드: 0 = 설치 완료, 1 = 빠진 것이 있음(화면 안내를 따른다)
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"
PROBLEMS=()
say() { printf '[%s] %s\n' "$1" "$2"; }
has() { command -v "$1" >/dev/null 2>&1; }
SUDO=""
if [ "$(id -u)" != "0" ] && has sudo; then SUDO="sudo"; fi
pkg_install() {  # 패키지 관리자 이름 하나로 설치 (apt 이름, brew 이름)
  if has apt-get; then $SUDO apt-get update -qq && $SUDO env DEBIAN_FRONTEND=noninteractive apt-get install -y -qq "$1" >/dev/null
  elif has dnf; then $SUDO dnf install -y -q "$1"
  elif has brew; then brew install "${2:-$1}"
  else return 1; fi
}

echo "== combo-diagram 설치 확인 =="

# 1. Python 3
PY=""
for c in python3 python; do
  if has "$c" && "$c" -c 'import sys; sys.exit(0 if sys.version_info[0]==3 else 1)' 2>/dev/null; then PY="$c"; break; fi
done
if [ -z "$PY" ]; then
  say "없음" "Python 3 이 없습니다. 설치한 뒤 이 스크립트를 다시 실행하세요."
  echo "       Ubuntu · Debian: sudo apt-get install -y python3 python3-pip"
  echo "       macOS: brew install python"
  exit 1
fi
say "있음" "Python $("$PY" -c 'import platform; print(platform.python_version())') ($PY)"

# 2. Graphviz
if has dot; then say "있음" "Graphviz"
else
  say "설치" "Graphviz"
  if pkg_install graphviz graphviz && has dot; then say "완료" "Graphviz"
  else PROBLEMS+=("Graphviz 설치 실패 — https://graphviz.org/download/ 에서 설치"); fi
fi

# 3. python-pptx
if "$PY" -c 'import pptx' 2>/dev/null; then say "있음" "python-pptx"
else
  say "설치" "python-pptx (pip)"
  if ! "$PY" -m pip --version >/dev/null 2>&1; then pkg_install python3-pip python >/dev/null 2>&1 || true; fi
  "$PY" -m pip install -q python-pptx 2>/dev/null \
    || "$PY" -m pip install -q --user python-pptx 2>/dev/null \
    || { say "알림" "시스템 Python 이 pip 를 막아(PEP 668) 내 계정에만 설치합니다 (--user --break-system-packages)"; "$PY" -m pip install -q --user --break-system-packages python-pptx; }
  if "$PY" -c 'import pptx' 2>/dev/null; then say "완료" "python-pptx"
  else PROBLEMS+=("python-pptx 설치 실패 — 위 pip 오류를 확인"); fi
fi

# 4. Node.js + resvg (PNG, 선택) + 한글 글꼴
HAS_PNG=false
if has node && has npm; then
  if [ -d "$HERE/tools/node_modules/@resvg" ]; then say "있음" "PNG 변환(resvg)"; HAS_PNG=true
  else
    say "설치" "PNG 변환(resvg, npm ci)"
    if (cd "$HERE/tools" && npm ci --silent); then say "완료" "PNG 변환"; HAS_PNG=true
    else PROBLEMS+=("npm ci 실패 — PNG 만 빠지고 svg · pptx 는 만들어짐"); fi
  fi
else
  say "건너뜀" "Node.js 없음 — PNG 만 빠지고 svg · pptx 는 만들어집니다"
fi

# 4-1. 기본 글꼴 Noto Sans KR — pptx 를 같은 글꼴로 보려고 내 계정 글꼴 폴더에 설치 (PNG 는 fonts/ 를 바로 읽어 시스템 글꼴이 없어도 된다)
if [ "$(uname)" = "Darwin" ]; then FDIR="$HOME/Library/Fonts"; else FDIR="${XDG_DATA_HOME:-$HOME/.local/share}/fonts"; fi
if ls "$FDIR"/NotoSansKR-* >/dev/null 2>&1 || { has fc-list && fc-list | grep -q "Noto Sans KR"; }; then say "있음" "글꼴 Noto Sans KR"
else
  say "설치" "글꼴 Noto Sans KR (내 계정에만, $FDIR)"
  if mkdir -p "$FDIR" && cp "$HERE"/fonts/*.otf "$FDIR"/; then
    if has fc-cache; then fc-cache -f "$FDIR" >/dev/null 2>&1 || true; fi
    say "완료" "글꼴 Noto Sans KR"
  else PROBLEMS+=("글꼴 설치 실패 — fonts 폴더의 .otf 를 직접 설치"); fi
fi

# 5. 시험 그림
OUT="${TMPDIR:-/tmp}/combo-diagram-test"
rm -rf "$OUT"
say "시험" "examples/gate.puml -> $OUT"
"$PY" -X utf8 "$HERE/scripts/combo_diagram.py" "$HERE/examples/gate.puml" --out "$OUT" --pptx "$OUT/test.pptx"
SVG=false; PPTX=false; PNG=false
[ -f "$OUT/gate.svg" ] && SVG=true
[ -f "$OUT/test.pptx" ] && PPTX=true
[ -f "$OUT/gate.png" ] && PNG=true
if ! $SVG || ! $PPTX; then PROBLEMS+=("시험 그림 실패 — 위 오류를 확인"); fi

echo
if [ ${#PROBLEMS[@]} -eq 0 ]; then
  say "설치 완료" "svg $SVG · pptx $PPTX · png $PNG  (결과: $OUT)"
  echo "Claude Code 를 다시 열면 combo-diagram 스킬을 쓸 수 있습니다."
  exit 0
fi
say "확인 필요" "아래를 처리한 뒤 다시 실행하세요."
for p in "${PROBLEMS[@]}"; do echo "  - $p"; done
exit 1
