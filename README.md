# combo-diagram 스킬 — 설치 · 사용 안내

PlantUML 문법(.puml)으로 그림 내용만 쓰면 배치는 자동으로 하고, SVG · PNG · **PowerPoint 에서 고칠 수 있는 도형 pptx** 를 만드는 Claude Code 스킬입니다.
유스케이스 · 순서(sequence) · 구성(architecture) · 판정(flow) 그림을 그립니다. 자세한 규칙은 `SKILL.md` 에 있습니다.

## 예시 그림

| 유스케이스 | 구성 |
|---|---|
| ![유스케이스](examples/output/usecase_overview.png) | ![구성](examples/output/arch.png) |
| **순서** | **판정** |
| ![순서](examples/output/seq_order.png) | ![판정](examples/output/gate.png) |

## 들어 있는 것

| 경로 | 내용 |
|---|---|
| `install.ps1` | 필요한 도구 설치 · 확인 (Windows) |
| `install.sh` | 필요한 도구 설치 · 확인 (Linux · macOS) |
| `fonts/` | 기본 글꼴 Noto Sans KR (보통 · 굵게, SIL OFL `OFL.txt`) |
| `tests/` | 설치 스크립트 컨테이너 시험 스크립트 · 결과 |
| `SKILL.md` | 스킬 본문(Claude 가 읽는 규칙 · 순서 · 문법) |
| `scripts/combo_diagram.py` | 생성기(.puml → svg · png · pptx) |
| `scripts/combo.py` | 색 · 상자 스타일 |
| `tools/` | SVG → PNG 변환(resvg, Node) |
| `examples/` | 예시 .puml (유스케이스 · 순서 · 구성 · 판정) |

## 1. 설치

### Windows

1. 이 저장소를 Claude Code 스킬 폴더에 받습니다(Git Bash):
   `git clone <이 저장소 주소> ~/.claude/skills/combo-diagram`
   (zip 으로 받았다면 풀어서 `combo-diagram` 폴더를 `%USERPROFILE%\.claude\skills\` 아래에 둡니다.)
   결과: `C:\Users\<내 계정>\.claude\skills\combo-diagram\SKILL.md`
2. 필요한 프로그램을 설치합니다. 둘 중 하나를 고르세요.
   - **한 번에 (추천)** — 스킬 폴더에서 PowerShell 로:
     `powershell -ExecutionPolicy Bypass -File install.ps1`
     있는 것은 건너뛰고 없는 것만 설치한 뒤 예시 그림을 그려 확인합니다. 끝에 `[설치 완료]` 가 나오면 정상, `[확인 필요]` 면 안내대로 처리하고 다시 실행합니다. 실행 전에 `install.ps1` 내용을 먼저 읽어 보세요.
   - **명령 모음 (직접)** — 한 줄씩 실행:
     ```
     winget install --id Graphviz.Graphviz -e --source winget
     python -m pip install python-pptx
     cd ~/.claude/skills/combo-diagram/tools
     npm ci
     ```
     Graphviz 설치 뒤에는 터미널을 새로 엽니다. `npm ci` 는 PNG 가 필요할 때만(Node.js 필요), 없으면 PNG 만 건너뜁니다.
     Python 이 없으면 먼저 `winget install --id Python.Python.3.12 -e --source winget`.
   - (선택) PlantUML 대조 그림 · 활동/ERD 그림: `%LOCALAPPDATA%\Programs\PlantUML\` 에 `plantuml.jar` 와 Java 실행 환경(`jre\`). 자세한 것은 SKILL.md 1절.
3. Claude Code 를 다시 열면 스킬 목록에 `combo-diagram` 이 보입니다.

### Linux · macOS

1. 스킬 폴더에 받습니다:
   `git clone https://github.com/majoongcheon/combo-diagram.git ~/.claude/skills/combo-diagram`
2. 필요한 프로그램을 설치합니다. 둘 중 하나를 고르세요.
   - **한 번에 (추천)**:
     ```
     cd ~/.claude/skills/combo-diagram
     bash install.sh
     ```
     있는 것은 건너뛰고 없는 것만 설치(Graphviz · python-pptx · 기본 글꼴, Node.js 가 있으면 PNG 변환)한 뒤 예시 그림을 그려 확인합니다. 끝에 `[설치 완료]` 가 나오면 정상, `[확인 필요]` 면 안내대로 처리하고 다시 실행합니다. 패키지 설치에 `sudo` 비밀번호를 물을 수 있습니다. 실행 전에 `install.sh` 내용을 먼저 읽어 보세요.
   - **명령 모음 (직접)** — Ubuntu · Debian:
     ```
     sudo apt-get install -y python3 python3-pip graphviz
     python3 -m pip install --user python-pptx
     mkdir -p ~/.local/share/fonts && cp ~/.claude/skills/combo-diagram/fonts/*.otf ~/.local/share/fonts/
     cd ~/.claude/skills/combo-diagram/tools
     npm ci
     ```
     macOS(Homebrew):
     ```
     brew install python graphviz
     python3 -m pip install --user python-pptx
     cp ~/.claude/skills/combo-diagram/fonts/*.otf ~/Library/Fonts/
     cd ~/.claude/skills/combo-diagram/tools
     npm ci
     ```
     pip 가 `externally-managed-environment` 오류로 막히면(Ubuntu 24.04 등) `python3 -m pip install --user --break-system-packages python-pptx`. 글꼴 복사는 pptx 를 같은 글꼴로 보기 위한 것이고(PNG 는 `fonts/` 를 바로 읽음), `npm ci` 는 PNG 가 필요할 때만(Node.js 필요)입니다.
3. Claude Code 를 다시 열면 스킬 목록에 `combo-diagram` 이 보입니다.

> **시험 결과:** `install.sh` 는 아무것도 없는 Linux 컨테이너(`python:3.12-slim` · `ubuntu:24.04`) 네 가지 상태에서 돌려 확인했습니다(2026-12-18). 모두 기대대로 설치 · 그림 생성(또는 Python 없음 안내)이 됐고, 로그와 결과 그림은 [tests/install_container_test.md](tests/install_container_test.md) 에 있습니다. macOS(`brew` 경로)와 `sudo` 를 쓰는 일반 계정 경로는 아직 시험하지 않았습니다. 기본 글꼴을 바꾼 뒤에는 네 가지 중 두 가지(A · C)만 다시 확인했고 나머지는 다시 시험할 예정입니다.

## 2. 쓰는 법

- Claude Code 에서 「로그인 유스케이스 그림 그려줘」처럼 부탁하면 Claude 가 이 스킬을 읽고 .puml 을 쓴 뒤 생성기를 돌립니다.
- 직접 돌릴 때 (Git Bash 또는 PowerShell, 스킬 폴더에서):

```
python -X utf8 scripts/combo_diagram.py examples/seq_order.puml examples/arch.puml --out out --pptx out/test.pptx --header "예시 — 그림"
```

정상이면 `out/` 에 `seq_order.svg` · `arch.svg` (Node 준비 시 .png) 와 `out/test.pptx` 가 생기고, 그림마다 「채움」 값이 출력됩니다.

- 내용이 많아 글자가 작아지면 `--size grow` 를 붙입니다. 기본(`fit`)은 16:9 슬라이드에 맞춰 줄이고, `grow` 는 글자를 12pt 쯤으로 두고 슬라이드를 키웁니다. 예: `examples/big_admin.puml` 을 fit 으로 그리면 글자 약 4pt(13.3 × 7.5 in), grow 로 그리면 12pt(13.3 × 18.2 in) — 결과는 `examples/output/size/`.

## 3. 알아 둘 것

- **글꼴:** 모든 OS 에 기본으로 깔린 한글 글꼴이 없어서, 무료 글꼴 Noto Sans KR 을 `fonts/` 에 함께 넣어 기본으로 씁니다.
  - PNG 는 이 파일로 그려 Windows · macOS · Linux 어디서나 같은 모양입니다(시스템 글꼴이 없어도 됨).
  - 다른 글꼴: `--font "Malgun Gothic"` 처럼 이름을 줍니다. 시스템에 없는 글꼴이면 `--font-file <글꼴 파일>` 도 줍니다.
  - pptx 에는 글꼴 이름만 들어갑니다(파일은 넣지 못함). 받는 PC 에 그 글꼴이 없으면 PowerPoint 가 다른 글꼴로 보여 줍니다. 설치 스크립트가 내 계정에 Noto Sans KR 을 설치하고, 받는 사람은 `fonts/` 의 .otf 를 설치하면 같게 보입니다(Windows 11 에는 이미 들어 있는 경우가 있음).
  - 상자 크기는 글자 폭 어림값(한글 1.0 · 영문 0.58 × 글자 크기)으로 정합니다. Noto Sans KR · 맑은 고딕 모두 실제 폭이 이보다 좁아 글자가 상자를 넘지 않습니다(굵게 측정: 한글 0.92 · 0.99). 폭이 넓은 글꼴을 쓰면 PNG 로 확인하세요.
- 예시는 가상의 온라인 쇼핑몰입니다. 그린 결과는 `examples/output/` 에 있습니다. 자기 그림은 가까운 예시를 복사해 고쳐 쓰면 됩니다.
- 외부 서비스로 자료를 보내지 않습니다(Graphviz · PlantUML 모두 내 PC 에서 실행).
- Windows 11 과 Linux 컨테이너에서 시험했습니다(macOS 는 시험하지 않음).

## 4. 라이선스 · 출처

- 이 저장소: MIT (`LICENSE`).
- 색 · 상자 스타일은 [diagram-design](https://github.com/cathrynlavery/diagram-design) (MIT, Cathryn Lavery) 을 참고했습니다. 코드는 가져오지 않았습니다.
- 함께 쓰는 도구(이 저장소에 들어 있지 않음, 각자 설치): python-pptx (MIT), lxml (BSD), Graphviz (EPL), PlantUML, @resvg/resvg-js (MPL-2.0).
- 글꼴: [Noto Sans KR](https://github.com/notofonts/noto-cjk) (SIL Open Font License 1.1, `fonts/OFL.txt`). 원본 그대로 넣었고 고치지 않았습니다.
- 코드와 문서는 Claude Code 와 함께 작성했습니다.
