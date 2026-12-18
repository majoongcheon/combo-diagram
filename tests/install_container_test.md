# 설치 스크립트 컨테이너 시험 (Linux)

`install.sh` 가 아무것도 깔리지 않은 Linux 에서 필요한 것만 설치하고 그림을 만드는지 Docker 컨테이너로 확인한 기록입니다.

- 날짜: 2026-12-18 · Docker 29.10.2 (Linux 컨테이너, Windows 11 호스트)
- 방법: 스킬 폴더를 읽기 전용으로 넣고 컨테이너 안에서 복사본으로 `bash install.sh` 를 실행 (`tests/container_test.sh`, 컨테이너는 `--rm` 으로 시험 뒤 지움)
- 시험 그림: `examples/gate.puml` → svg · pptx (Node 가 있으면 png)
- 컨테이너는 root 로 돌아서 `sudo` 없이 설치했습니다.

## 결과

| 시험 | 이미지 · 준비 | 기대 | 결과 | 로그 |
|---|---|---|---|---|
| A | `python:3.12-slim` (Python 만 있음) | Graphviz · python-pptx 설치, PNG 건너뜀, 종료 0 | 같음 — svg · pptx 생성, 종료 0 | [A_log.txt](results/A_log.txt) |
| B | `python:3.12-slim` + Node.js 20 (apt) | 위 + `npm ci` · 나눔 글꼴 설치, PNG 생성, 종료 0 | 같음 — svg · pptx · png 생성, 한글 정상, 종료 0 | [B_log.txt](results/B_log.txt) · [B_gate.png](results/B_gate.png) |
| C | `ubuntu:24.04` (Python 없음) | 「Python 없음」 안내 뒤 종료 1 | 같음 — 종료 1 | [C_log.txt](results/C_log.txt) |
| D | `ubuntu:24.04` + python3 · pip (apt) | pip 가 막혀도(PEP 668) 내 계정에 설치, 종료 0 | 같음 — `--user --break-system-packages` 로 설치, svg · pptx 생성, 종료 0 | [D_log.txt](results/D_log.txt) |

B 는 처음 돌렸을 때 준비 단계의 Node 설치가 되지 않아 A 와 같은 결과가 나왔습니다(준비 단계 출력을 버려 원인은 확인하지 못함, 네트워크 문제로 추정). 준비 로그를 남기게 고친 뒤 다시 돌린 결과를 실었습니다.

## 글꼴 변경 뒤 (2026-12-18 저녁)

위 결과 뒤에 기본 글꼴을 Noto Sans KR(`fonts/`)로 바꾸고, `install.sh` 의 나눔 글꼴 설치를 「Noto Sans KR 을 내 계정 글꼴 폴더에 복사」로 바꿨습니다. 그래서 위 로그 중 B 의 「한글 글꼴(나눔)」 줄은 지금 스크립트와 다릅니다.

바뀐 스크립트로 다시 돌린 것:
- A: 통과(글꼴 설치 포함, 종료 0)
- C: 통과(Python 없음 안내, 종료 1)
- B: 준비 단계에서 Node 설치가 되지 않아 PNG 경로를 확인하지 못함
- D: 도중에 멈춤

B · D 는 나중에 다시 시험합니다.

## 시험하지 않은 것

- macOS (`brew` 로 설치하는 경로)
- root 가 아닌 계정에서 `sudo` 로 설치하는 경로
- Windows `install.ps1` 의 실제 설치(winget · pip · npm ci). Windows 는 도구가 모두 있는 PC 에서 「건너뛰기 · 시험 그림」 경로와, Python 이 없을 때 멈추는 경로만 확인했습니다.

## 다시 돌리기 (Docker, Git Bash · Linux · macOS)

```
bash tests/container_test.sh "$(pwd)" /tmp/combo-test
```

`/tmp/combo-test/<시험>/` 에 로그 · 시험 그림이 생기고, 시험마다 `exit=` 가 출력됩니다. 위 표의 기대 종료 코드(A · B · D 는 0, C 는 1)가 나오면 정상입니다.
