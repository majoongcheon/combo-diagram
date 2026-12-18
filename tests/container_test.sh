#!/usr/bin/env bash
# 목적: combo-diagram 의 install.sh 를 아무것도 없는 Linux 컨테이너에서 시험한다 (2026-12-18)
# 결과 기록: tests/install_container_test.md
# 실행: bash container_test.sh <스킬 폴더> <결과 폴더> [B]   (B 만 다시 돌릴 때 세 번째 인자)   (Docker Desktop · Linux 컨테이너, Git Bash)
# 결과: <결과 폴더>/<시험>/ 에 로그 · 시험 그림, 끝에 시험별 종료 코드 요약
set -u
SKILL="$1"; OUT="$2"; mkdir -p "$OUT"
run() {  # 이름 이미지 준비명령
  local name="$1" img="$2" prep="$3"; mkdir -p "$OUT/$name"
  MSYS_NO_PATHCONV=1 docker run --rm -v "$SKILL:/src:ro" -v "$OUT/$name:/out" "$img" bash -c "
    { $prep ; } > /out/prep.txt 2>&1
    cp -r /src /skill && cd /skill && rm -rf tools/node_modules
    bash install.sh > /out/log.txt 2>&1; code=\$?
    cp -r \${TMPDIR:-/tmp}/combo-diagram-test/. /out/ 2>/dev/null
    echo \$code > /out/exit.txt"
  echo "$name exit=$(cat "$OUT/$name/exit.txt")"
}
case "${3:-all}" in
  B) run B python:3.12-slim "apt-get update -qq && apt-get install -y -qq nodejs npm" ;;
  *)
run A python:3.12-slim "true"
run B python:3.12-slim "apt-get update -qq && apt-get install -y -qq nodejs npm"
run C ubuntu:24.04 "true"
run D ubuntu:24.04 "apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq python3 python3-pip" ;;
esac
