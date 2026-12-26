# combo-diagram

[English](README.md) | **한국어**

PlantUML 문법으로 내용만 쓰면 배치는 자동으로 하고, **PowerPoint 에서 고칠 수 있는 도형 pptx** 와 SVG · PNG 를 만듭니다. AI 도우미가 쓰는 **MCP 서버**와 명령줄(CLI)로 씁니다.

| 유스케이스 | 구성(아키텍처) |
|---|---|
| ![유스케이스](examples/output/usecase_overview.png) | ![구성](examples/output/arch.png) |
| **순서** | **판정 흐름** |
| ![순서](examples/output/seq_order.png) | ![판정](examples/output/gate.png) |

## 이렇게 부탁하면 됩니다

문법을 몰라도 됩니다. [AI 에 연결](#ai-에-연결-mcp)한 뒤 말로 부탁합니다.

- 「고객이 주문하면 주문 API 가 결제 서비스에 승인을 받고 DB 에 저장하는 흐름을 **순서 그림**으로 슬라이드에 그려 줘」
- 「쇼핑몰에서 고객 · 판매자 · 관리자가 하는 일을 **유스케이스 그림**으로 그려 줘. 결제 서비스는 외부 시스템이야」
- 「새 판 배포 전에 시험 통과 → 관리자 승인 → 배포로 가는 **판정 흐름**을 그려 줘. 탈락하는 길은 회색으로」

그림을 본 뒤 고칠 것도 말로 부탁합니다.
- 세로(가로)로 길면: 「가로로 바꿔 줘」(`left to right direction`) · 「두 장으로 나눠 줘」 · 「슬라이드를 키워 줘」(`size: grow`)
- 「이 상자는 강조색으로」 · 「화살표 방향이 반대야」 — AI 가 글을 고쳐 다시 그립니다.

글꼴: pptx 에는 글꼴 이름만 들어갑니다. 다른 PC 에서 글자가 이상하면 PowerPoint 디자인 › 글꼴에서 한 번에 바꾸고, Linux 는 Noto Sans KR 같은 한글 글꼴을 설치합니다([글꼴](#글꼴)).

AI 검토자 피클이 학생 · 직장인이 쓴다고 보고 v0.4.0 의 문서를 평가한 글(설치 · 실행은 하지 않음)은 [docs/reviews](docs/reviews/general-user-ux-evaluation-20261219.md) 에 있습니다.

## 특징

- **고칠 수 있는 슬라이드** — 상자는 PowerPoint 도형, 화살표는 상자에 붙은 연결선이라 상자를 옮기면 선이 따라옵니다. 글은 테마 글꼴(디자인 › 글꼴로 한 번에 바꿈)이고, 고쳐서 길어지면 상자에 맞게 줄어듭니다.
- **자동 배치** — 순서 그림은 글 길이로 간격을 정하고, 나머지는 Graphviz(WebAssembly 로 함께 들어 있어 따로 설치하지 않음)가 배치합니다.
- **스스로 검사** — 그릴 때마다 채움 비율 · 작은 글자 · 넘침 · 글 겹침 · 무시한 문법을 글로 돌려줘, AI 가 그림을 보지 않고도 고쳐 다시 그립니다.
- **가벼운 설치** — Node.js 20 이상과 패키지 약 5.5MB. 글꼴은 이 PC 의 기본 글꼴을 쓰고, 글꼴 파일을 함께 넣지 않습니다.

## 설치

[Node.js](https://nodejs.org) 20 이상이 필요합니다(18 에서는 알림을 내고 멈춥니다). 기본 배치에는 Java · PlantUML · Graphviz 가 필요 없습니다. 이 셋은 선택 기능인 [PlantUML 배치](#plantuml-배치와-svg-입력)를 쓸 때만 설치합니다.

**1) 배포 zip (권장)**

[Releases](https://github.com/majoongcheon/combo-diagram/releases) 에서 `combo-diagram-v<판 번호>.zip` 을 받아 `C:\combo-diagram` · `~/combo-diagram` 같은 폴더에 풀면 바로 씁니다. 의존성이 들어 있어 Git · `npm ci` · 추가 내려받기가 필요 없습니다. Releases 에 아직 zip 이 없으면 2) 를 씁니다.

푼 폴더에서 확인합니다(`out/` 에 그림을 만들고, 마지막 줄에 만든 파일과 경고가 나옵니다):

```
node bin/cli.js examples/usecase_overview.puml examples/seq_order.puml examples/arch.puml --out out --pptx out/test.pptx
```

`node test/bundle.mjs` 는 CLI 와 MCP 서버를 한 번씩 돌려 봅니다. 「all checks passed」로 끝나면 정상입니다.

받은 파일 확인(선택). `SHA256SUMS.txt` 는 Releases 의 zip 옆에 있습니다:

```
Get-FileHash .\combo-diagram-v*.zip          # Windows PowerShell: SHA256SUMS.txt 와 견줌(대소문자는 상관없음)
shasum -a 256 -c SHA256SUMS.txt              # macOS · Linux
gh attestation verify <받은 zip> --repo majoongcheon/combo-diagram    # 이 저장소의 GitHub Actions 가 만든 것인지
```

`.exe` 가 아니라 zip 인 까닭: 서명하지 않은 `.exe` 는 Windows SmartScreen · macOS Gatekeeper 가 경고하거나 막고, zip 은 이미 있는 Node.js 로 세 운영체제에서 똑같이 돕니다.

**2) Git**

```
git clone --depth 1 https://github.com/majoongcheon/combo-diagram.git
cd combo-diagram
npm ci
```

`--depth 1` 은 이력을 받지 않습니다(옛 판은 글꼴 파일을 담고 있었음). GitHub 에서 ZIP 으로 받아 그 폴더에서 `npm ci` 를 해도 됩니다. 확인은 1) 과 같은 명령으로 합니다.

## AI 에 연결 (MCP)

`/path/to/combo-diagram` 은 zip 을 풀거나 받은 폴더 경로로 바꿉니다(Windows 예: `C:/Users/me/combo-diagram`).

**Claude Code**
```
claude mcp add --scope user combo-diagram -- node /path/to/combo-diagram/bin/mcp.js
```

받지 않고 바로 쓰기(Git 필요, npx 가 받아 둠):
```
claude mcp add --scope user combo-diagram -- npx -y -p github:majoongcheon/combo-diagram combo-diagram-mcp
```

**Claude Desktop** — Settings › Developer › Edit Config(`claude_desktop_config.json`)에 넣고 다시 시작합니다.
```json
{ "mcpServers": { "combo-diagram": { "command": "node", "args": ["/path/to/combo-diagram/bin/mcp.js"] } } }
```
PlantUML 배치를 기본으로 하려면 `"args"` 옆에 `"env": { "COMBO_LAYOUT": "plantuml" }` 를 더합니다([PlantUML 배치](#plantuml-배치와-svg-입력)).

**다른 MCP 프로그램**(Cursor · VS Code · Codex 등) — stdio 서버로 명령 `node`, 인자 `/path/to/combo-diagram/bin/mcp.js` 를 등록합니다.

그다음 이렇게 부탁합니다: *「이 문서의 주문 흐름을 순서 그림으로 그려서 C:/work/figs 에 슬라이드로 저장해줘.」*

| 도구 | 하는 일 |
|---|---|
| `render_diagram` | PlantUML 글 · .puml 파일 · .svg 파일(PlantUML · Graphviz · Mermaid · draw.io · `abc:diagram` SVG) → SVG · PNG · pptx 하나(그림마다 한 쪽)와 검사 보고 |
| `diagram_guide` | 짧은 문법과 그리기 규칙(필요할 때만 읽음) |

## 명령줄 (CLI)

```
node bin/cli.js a.puml|a.svg [b.puml ...] --out DIR [--pptx FILE] [--header TEXT]
  [--size fit|grow] [--min-pt 1.0] [--font NAME] [--font-file PATH]
  [--color rich|plain] [--splines auto|ortho|spline|polyline] [--lines connector|route] [--fold auto|off] [--layout builtin|plantuml] [--palette spec_lock.md|colors.json] [--no-png]
```

| 옵션 | 뜻 |
|---|---|
| `--size fit` (기본) | 그림을 16:9 슬라이드에 맞춤 |
| `--size grow` | 1 px 이 `--min-pt` pt 이상이 되게 슬라이드를 키움(큰 그림용, 예: [fit](examples/output/size/fit/big_admin.png) 와 [grow](examples/output/size/grow/big_admin.png)) |
| `--color plain` | 역할별 색 대신 단색 |
| `--lines route` | 붙는 연결선 대신 Graphviz 경로 |
| `--fold auto` (기본) | 글자가 7pt 보다 작아질 만큼 긴 한 줄 흐름을 여러 줄(가로 흐름) · 여러 단(세로 흐름)으로 접음. 선 하나만 지나는 곳에서만 자르고 묶음은 자르지 않음. 접으면 보고에 `folded` 줄이 나옴. 내장 배치만, `--size grow` 에서는 접지 않음. `off` 는 한 줄 그대로 |
| `--palette FILE` | slide-master 의 `spec_lock.md` 나 `.json` 의 색을 씀([아래](#덱-색표-쓰기)) |

## 문법

[src/guide.md](src/guide.md)(`diagram_guide` 도구가 돌려주는 글)와 [예시](examples/)를 봅니다.

| 그림 | 알아보는 조건 | 주요 줄 |
|---|---|---|
| 순서 | `participant`, 또는 `alt` / `opt` / `loop` 같은 틀 낱말 | `A -> B : 1. text`, `A --> B`(응답), `A <-> B`(양쪽 화살표), `alt / else / end`(`opt` · `loop` · `par` · `group` · `critical` · `break` 도 되고, 틀에 그 낱말이 나옴. 안이 빈 틀은 첫 참여자 자리에 그리고, 참여자가 하나도 없으면 틀을 그리지 못함), `note over A, B : text` |
| 유스케이스 · 구성 | 그 밖 | `actor`, `usecase`, `rectangle`, `database`, `rectangle "zone" as Z { … }`(`package` · `folder` · `frame` · `cloud` · `storage` · `card` · `artifact` · `file` · `stack` · `hexagon` · `process` · `action` · `node` · `component` · `database` 도 됨, 구역 안에 구역을 둘 수 있고, `A --> Z` 는 구역 테두리에서 끝남), `A ..> B : <<include>>`, `A <--> B`(양쪽 화살표), `left to right direction` |
| 판정 흐름 | `:text;` 또는 `if (…)` | `:step;`, `if (question ?) then (no) … endif`, `:text; <<#EEEEEE>>` |

## 글꼴

- 기본은 이 PC 의 기본 글꼴입니다(Windows 는 시스템 메시지 글꼴, 예: 맑은 고딕 · Segoe UI / Linux 는 fontconfig `sans-serif` / macOS 는 Helvetica). 상자 크기는 그 글꼴 파일에서 잰 글자 폭으로 정합니다.
- 다른 글꼴: `--font "Noto Sans KR"`(MCP 는 `font`). 설치하지 않은 글꼴 파일: `--font-file 파일.otf`(MCP 는 `font_file`).
- Linux · macOS: 그림에 한글이 있는데 기본 글꼴(DejaVu Sans · Helvetica)에 한글이 없으면 설치된 한글 글꼴을 대신 씁니다(fontconfig `sans-serif:lang=ko`, 그다음 Noto Sans CJK KR · Noto Sans KR · Apple SD Gothic Neo · 나눔고딕 등).
- 글꼴에 없는 글자(예: Segoe UI 의 한글)가 있으면 보고에 나오고, PNG 는 그 글자만 다른 설치된 글꼴로 그립니다.
- pptx 에는 글꼴 이름만 들어갑니다. 받는 PC 에 없으면 PowerPoint 가 다른 글꼴로 보여 주며, 디자인 › 글꼴에서 한 번에 바꿀 수 있습니다.
- 설치된 한글 글꼴이 하나도 없으면(주로 Linux) 위 목록의 글꼴 중 아무거나 설치합니다. 예: [Noto Sans KR](https://fonts.google.com/noto/specimen/Noto+Sans+KR) · [나눔고딕](https://fonts.google.com/specimen/Nanum+Gothic)(무료, SIL OFL). 설치 — Windows: 글꼴 파일 오른쪽 클릭 › 설치. macOS: 두 번 눌러 › 서체 설치. Linux: `~/.local/share/fonts` 에 복사 후 `fc-cache -f`.

## 덱 색표 쓰기

*v0.5.0 부터.* 그림 둘레 슬라이드와 색을 맞추려면 내장 색 대신 색표를 줍니다. slide-master 의 `spec_lock.md`(`## colors` 절의 `- primary: #00143A` 같은 줄) 또는 역할 색을 적은 `.json` 을 받습니다.

| 설정 | 어디에 |
|---|---|
| `--palette path/spec_lock.md` | CLI |
| `palette: "/abs/spec_lock.md"` | MCP `render_diagram` |
| `COMBO_PALETTE=/abs/colors.json` | 환경 변수(MCP 는 `-e COMBO_PALETTE=…`) |

- SVG · PNG · pptx 가 같은 색을 쓰고, pptx 테마 색도 바꿔 PowerPoint 색 고르기 칸에 나옵니다. 호출마다 내장 색에서 다시 시작합니다(MCP 서버는 계속 켜져 있음).
- 보고에 가져온 역할 수와 내장 색으로 남은 역할이 나옵니다. 예: `palette: spec_lock.md (24 of 26 roles; default kept: ai_fill, ai_line)`. 읽지 못한 파일 · 깨진 JSON · 모르는 역할 · `#RRGGBB` 가 아닌 값은 보고에 적고 내장 색을 씁니다.

| 역할 (JSON key) | spec_lock.md 에서(먼저 찾은 것) | 쓰는 곳 |
|---|---|---|
| `ink` | text → primary | 글자 · 선 · 상자 테두리 |
| `muted` | text_secondary | 흐린 글자 |
| `soft` | text_secondary | 외부 액터 선 |
| `accent` | warn → orange_ink | 강조 상자 선 · 붉은 계열 선 |
| `link` | accent | 파란 계열 선 |
| `accent_fill` | warn_soft → orange_soft | 강조 상자 채움 |
| `ext_fill` | secondary_bg | 외부 액터 채움 |
| `zone_fill` / `zone_line` | secondary_bg / border | 영역 기본 |
| `grid` | border_strong | 보조선 |
| `user_fill` / `user_line` | blue_soft / accent | 사람 |
| `store_fill` / `store_line` | green_soft / green | 저장소 |
| `ai_fill` / `ai_line` | (없음) | 모델 · AI |
| `zone1_fill` / `zone1_line` … `zone4_fill` / `zone4_line` | blue_soft / blue_line, green_…, teal_…, orange_… | 영역 색 4가지 |
| `decision_fill` / `decision_line` | orange_soft / orange_ink | 판정 마름모 |

JSON 예: `{ "ink": "#00143A", "link": "#1457A8", "accent": "#C2410C", "user_fill": "#EEF3FA" }` — 주지 않은 역할은 내장 색을 씁니다.

## 덱에 그림 넣기

*v0.6.0 부터.* 이미 있는 pptx 를 주고 그림마다 쪽과 자리(도형)를 정하면, 그 자리 크기에 맞춰 배치해 편집 가능한 도형 묶음으로 넣습니다(나중에 줄이지 않음). 묶음의 짜임은 아래 「PowerPoint 에서 고치기」와 같습니다. 연결선은 상자에 붙은 채로 남습니다. 새 pptx 로 쓰고 원본 덱은 바꾸지 않으며, 마스터 · 레이아웃 · 테마 · 다른 쪽은 바이트 그대로입니다.

| 설정 | 어디에 |
|---|---|
| `--deck in.pptx --place NAME=SLIDE:SLOT --pptx out.pptx` | CLI(`--place` 는 파일마다 한 번, 이름이 같은 파일은 준 차례대로) |
| `deck: "/abs/in.pptx"`, `diagrams: [{name, puml, slide, slot}]` (또는 `files` + `places: [{name, slide, slot}]`) | MCP `render_diagram`(결과: `pptx`, 기본은 `out_dir` 의 `<deck>-combo.pptx`) |

자리는 그 쪽에서 이 순서로 찾습니다.
1. 이름이 SLOT 과 똑같은 도형
2. 이름이 `diagram:SLOT` 인 도형(PowerPoint 에서 사각형을 두고 선택 창에서 이름을 바꿈)
3. slide-master structured 자리: `SLOT-slot …`(예: `primary-exhibit` → `primary-exhibit-slot Proxy Content`)
4. 숫자면 자리표시자 idx

쪽에 크기가 없는 자리표시자는 레이아웃, 그다음 슬라이드 마스터의 크기를 씁니다. 자리 도형은 그림으로 바뀌고(숨긴 도형은 남김), 찾지 못하면 그 쪽의 도형 이름을 보고에 적습니다.

- 글꼴: `font` 옵션 → 색표 `spec_lock.md` 의 `font_family` → 덱 테마 본문 글꼴 → 이 PC 기본. 잰 글꼴 이름을 글자에 적어 너비가 맞습니다.
- 글자 크기: `spec_lock.md` 의 `## typography` 에 `diagram_xs` … `diagram_xxl`(pt) 줄이 있으면 큰 값은 상한, 작은 값은 경고 기준입니다(없으면 7 pt). 작은 글 · 카드 행 · 꼬리표도 셉니다. 보고에 그림마다 크기와 글자 pt 가 나옵니다. 예: `deck: [flow] slide 2 'diagram:flow' (replaced), 5.12 x 4.80 in, text 8.1-10.4 pt - OK`.
- 덱에 넣을 때는 16:9 단독 쪽 검사(채움 비율 · 작은 글자)를 하지 않습니다.
- 덱을 열 수 없거나 결과 경로가 원본 덱과 같으면(Windows · macOS 는 대소문자만 다른 것도) 아무것도 쓰지 않고, 보고가 「All checks passed」 대신 고칠 줄로 끝납니다.
- 색: `palette`([위](#덱-색표-쓰기))를 주면 덱 색과 맞습니다.

### PowerPoint 에서 고치기

*v0.8.0 부터.* 그림 하나는 전체 묶음 하나이고, 그 안에 상자마다 단위 묶음이 있습니다(상자 · 칸 목록 · `DB` 꼬리표 · 그 상자 쪽의 관계 수). 딸린 글이 없는 상자는 묶지 않은 도형 하나입니다.
- 묶음째로 고르면 그림 전체를 옮기거나 글꼴 · 글자 크기를 한 번에 바꿀 수 있습니다.
- 상자를 옮기려면 먼저 **그룹 해제를 한 번** 합니다. 그 뒤 상자를 끌면 딸린 글과 붙은 선이 함께 옵니다. 해제하지 않고 안을 끌면 도형 하나만 떨어져 나옵니다.
- 선 가운데의 글과 구역 이름은 따로 놓인 글이라 따라오지 않습니다.
- **SVG 입력에서 한 변에 선이 여럿 닿는 상자**는 안 보이는 밑받침(`Anchor …`, 연결점을 더한 도형)과 보이는 상자를 묶은 것입니다. 선은 밑받침에 붙어 있으니 묶음째 옮깁니다. 묶음 안의 상자만 끌면 상자가 선에서 떨어집니다(`Ctrl+Z`). PlantUML 배치에서 선이 붙은 구역도 같은 묶음입니다.
- **원 그래프**(SVG 입력)는 조각이 PowerPoint 원형 도형이라 각도를 끌어 비율을 바꿀 수 있습니다. 퍼센트 글은 따로라 직접 고칩니다.

## PlantUML 배치와 SVG 입력

combo-diagram 이 직접 배치하는 그림은 순서 · 유스케이스 · 구성 · 단순 판정 그림입니다. 그 밖의 그림(class · 상태 · ERD · 마인드맵 · 활동 등)은 **PlantUML** 이 배치해 SVG 로 내보내고, 그 SVG 를 combo-diagram 에 줍니다. PlantUML 의 위치는 그대로 두고 combo 스타일의 고칠 수 있는 PowerPoint 도형 · 붙는 연결선으로 다시 그립니다.

### 이렇게 하는 이유

| | combo-diagram | PlantUML |
|---|---|---|
| 읽는 문법 | 일부만(`src/parse.js`): 선언 낱말 12개와 구역 낱말 12개, `A -> B` 화살표, `alt / opt / note over`, `:step;` 과 `if / else / endif` | 그림 종류마다 문법 읽기가 따로 있음(class · 상태 · ERD · 활동 · 마인드맵 · 간트 · salt 등) |
| 배치 | 두 가지: 순서 그림은 글자 길이, 나머지는 Graphviz 에 「상자와 화살표」로만 | 그림마다 전용 배치: Graphviz 위에 class 칸 · 겹친 상태, 활동 그림 전용 엔진(되돌아가는 선 · 구획 칸 · fork / join 막대), 마인드맵 · 간트 엔진 |
| 결과 | 고칠 수 있는 PowerPoint 도형 · 붙는 연결선 · 역할 색 · 검사 보고 | 그림 파일뿐(SVG / PNG), PowerPoint 에서 상자를 고칠 수 없음 |

그래서 잘하는 일을 나눕니다: **배치는 PlantUML, 고칠 수 있는 도형 · 스타일 · 검사는 combo-diagram.**

- combo-diagram 에 직접 더하면 비용이 다릅니다. `{}` 없는 `cloud` 상자 · 역방향 화살표는 문법만, class 속성 칸은 새 상자 모양, 활동 그림의 반복 · 칸 · fork 는 새 배치 엔진(= PlantUML 을 다시 만드는 일)이 필요합니다. SVG 를 읽으면 PlantUML 이 이미 한 일을 그대로 씁니다.
- combo-diagram 은 설치할 것 없이(Node 만) 그대로 둡니다. PlantUML 은 Java 가 필요해(JRE 포함 약 150 MB) 이 그림들이 필요한 사람만 설치합니다.
- SVG 는 다른 PC(동료)에서 만들어도 됩니다. 슬라이드를 만드는 PC 에는 Java 가 없어도 됩니다. 아무것도 서버로 보내지 않습니다. 공개하면 안 되는 그림은 공개 온라인 서버가 아니라 내 PC 의 PlantUML 로 만드세요.
- PlantUML SVG 는 class · 상태 · ERD · 유스케이스 · 구성 그림에서 상자(`entity`)와 화살표(`link`, 양 끝 상자 포함)를 표시해 두어 붙는 연결선으로 옮겨집니다. 활동 · 마인드맵 SVG 에는 이 표시가 없어 모양으로 상자를 찾고 선 끝을 상자 가장자리에 맞춥니다.

### combo-diagram 이 검사하는 것

.puml 과 SVG 입력 모두 같습니다.
- 슬라이드 면적의 0.55 미만인 채움 · 7pt 미만 글자 · 상자를 넘는 글(글꼴 파일로 잼) · 꼬리표 겹침 · 선 글 겹침 · 상자를 덮는 선 글 · 붙지 않은 선 · 읽지 못한 줄(지원하지 않는 문법, 짝이 없는 `end` · `else`) · `end` 가 없는 틀 · 참여자가 없는 틀 · `}` 가 없는 구역 · 그리지 않은 빈 구역 · 순서 그림 안의 구역 · 묶음 · 화살표 · 글꼴에 없는 글자 · 근사 · 짐작 · 그림(`approximation` · `guessed` · `picture`, SVG 입력).
- 검사하지 않는 것: 화살표 · 내용이 원본과 맞는지, 낱말로 고른 색이 맞는지 — PNG 를 한 번 보고 원본과 대조합니다.

### PlantUML 로 먼저 설계 (설정)

*v0.4.0 부터.* PlantUML 이 관계(연결 · 묶음 · 반복)를 더 잘 배치하므로, 설치한 사람은 이것을 기본으로 정할 수 있습니다. combo-diagram 이 .puml 을 같은 PC 의 PlantUML 에 보내 배치하고, 그 배치를 고칠 수 있는 도형으로 다시 그립니다. PlantUML 이 없으면 지금과 같습니다.

| 설정 | 어디에 |
|---|---|
| `COMBO_LAYOUT=plantuml` | 환경 변수(MCP: `claude mcp add combo-diagram -s user -e COMBO_LAYOUT=plantuml -- node /path/to/combo-diagram/bin/mcp.js`) |
| `--layout plantuml` | CLI, 한 번만 |
| `layout: "plantuml"` | MCP `render_diagram`, 한 번만 |

- 기본값은 `builtin`(내장 배치) 그대로입니다.
- 순서 그림은 내장 배치를 씁니다(모양이 같고 글자 간격을 맞춰 둠). 나머지는 모두 PlantUML 로 보내 PlantUML 문법을 다 쓸 수 있습니다(class · 상태 · package · 반복 · 구획 등).
- PlantUML 을 찾는 순서: `PLANTUML_JAR` → `PLANTUML_HOME/plantuml.jar` → `%LOCALAPPDATA%/Programs/PlantUML/plantuml.jar` → `/usr/share/plantuml/plantuml.jar`, `/usr/share/java/plantuml.jar`(Linux 패키지) → `/opt/homebrew` 또는 `/usr/local` 의 `opt/plantuml/libexec/plantuml.jar`(macOS Homebrew) → PATH 의 `plantuml` 명령(Debian 의 1.2020 처럼 `-version` 이 0 이 아닌 코드로 끝나는 옛 판도 받음).
- Java 를 찾는 순서: `JAVA` → jar 옆의 `jre/` → `JAVA_HOME` → PATH 의 `java`. Graphviz 는 `GRAPHVIZ_DOT`(Windows 는 기본 설치 경로도 봄).
- PlantUML 이 없거나 오류를 내면 내장 배치로 그리고 보고에 까닭(PlantUML 오류 줄)을 적습니다. 보고 첫 줄에 판 번호와 어떤 배치를 썼는지 나옵니다(`combo-diagram 0.9.2 · layout: plantuml`).
- PlantUML SVG 는 결과 옆에 `<이름>.plantuml.svg` 로 남깁니다. `title` 은 그림이 아니라 슬라이드 제목이 됩니다. .puml 에 준 색(`#FBEAE5`, `<<#EEEEEE>>`)은 combo 스타일로 옮깁니다.
- PC 밖으로 아무것도 보내지 않습니다(PlantUML 은 PC 안에서 실행, 온라인 서버를 쓰지 않음).

### ERD

*v0.8.0 부터.* `entity "정류장\nstop" as stop { … }` 처럼 쓰면 첫 줄은 크게, 둘째 줄은 작게 그립니다. 칸 앞의 `#` · `*` 표시와 `→ stop_id` 같은 글은 그대로 남습니다. 관계 `stop ||--o{ arrival` 의 까마귀발은 선 끝의 글자로 바꿉니다: `||` = 1, `|o` = 0..1, `o{` = N, `|{` = 1..N. `"1" -- "N"` 처럼 직접 적은 수가 있으면 그것을 씁니다.

### 내보낸 SVG 쓰기

```
java -jar plantuml.jar -tsvg -charset UTF-8 a.puml          # PlantUML → a.svg
node bin/cli.js a.svg --out DIR --pptx slides.pptx          # combo-diagram → 고칠 수 있는 pptx
```
MCP 는 `render_diagram` 의 `files: ["/abs/a.svg"]` 에 경로를 주거나 `diagrams: [{name, svg: "<svg…"}]` 에 글을 줍니다.

보고의 `approximation:` 줄은 근사한 것입니다 — 속 빈 화살촉(상속 · 집합)은 PowerPoint 에서 채워진 촉, 왕복 · 반복 선은 붙는 연결선 대신 PlantUML 경로. 채움이 낮으면 PlantUML 배치가 길쭉한 것이니 `left to right direction` 을 넣거나 빼고 다시 내보냅니다.

### 다른 도구의 SVG

*v0.9.0 부터.* SVG 는 그림의 표준이라 「이 선이 A 와 B 를 잇는다」를 적는 정해진 자리가 없습니다. 도구마다 다른 곳에 적으므로, 도구별로 읽은 뒤 모두 같은 스타일로 다시 그립니다.

| SVG 를 만든 도구 | 관계를 읽는 곳 | 참고 |
|---|---|---|
| PlantUML | 선의 `data-entity-1/2` | 전과 같음 |
| Graphviz(`dot -Tsvg`) | 선마다의 `<title>a->b</title>` | |
| Mermaid(10.9 · 11.17 · 13.0 으로 시험) | 선 id · `data-ast` | 흐름 · class · 상태 · ERD. 순서 그림은 짐작, 원 그래프는 조각 · 범례 · 글자가 따로인 도형. 그 밖의 차트는 그림 그대로 넣거나, 상자 · 선으로 보이면 짐작해 그림 |
| draw.io | SVG 안에 든 원본 자료 | 내보낼 때 **Include a copy of my diagram(내 다이어그램 사본 포함)** 을 켭니다. 첫 쪽만 읽고 아이콘은 빠짐 |
| `abc:diagram` 자료가 든 SVG | SVG 안의 `abc:diagram` 자료 | |
| Visual Paradigm Desktop | 없음(SVG 에 도형만 있음) | `guessed:`. 1건 시험(Community Edition 18.1, 유스케이스): 선 3개 중 1개만 상자에 붙고, «extend» 점선 화살표가 깨지고, 워터마크 글이 상자 안에 섞임 |
| 그 밖 | 도형 모양만 | 보고에 `guessed:` 로 나오니 PNG 를 원본과 견줍니다. 상자와 선을 못 찾으면 `picture:` 로 그림 그대로 넣고, 이때는 도형으로 고칠 수 없습니다 |

위치와 선의 길은 SVG 에 있으면 원본대로 둡니다. 원본에서 상자에 붙지 않은 선은 보고에 적습니다(draw.io · `abc:diagram` SVG 는 끝이 상자에서 약 12px 안이면 위치로 붙입니다).

#### 바로 그릴 수 있는 SVG 와 그렇지 않은 SVG

**SVG 파일을 그대로 가져와 상자 · 선 · 조각을 읽는 경우**

- PlantUML(`-tsvg`), Graphviz(`dot -Tsvg`)
- Mermaid 의 흐름 · class · 상태 · ERD · 원 그래프
- draw.io: **Include a copy of my diagram** 을 켜고 내보낸 SVG
- `abc:diagram` 자료가 든 SVG
- 그 밖의 도구: 호(arc)로 그린 부채꼴 원 그래프

**그 밖의 방식은 제대로 읽지 못할 수 있습니다.** 도형 모양으로 짐작(`guessed:`)하거나 그림 한 장(`picture:`)으로 넣으며, 이름 · 선 끝이 틀리거나 빠질 수 있습니다. 원본 PNG 와 꼭 견주어 보세요.

- 원본 자료 없이 내보낸 draw.io(또는 `abc:diagram` 을 쓰는 도구)의 SVG(보고의 `source missing:` 줄에 다시 내보내는 방법이 나옵니다)
- 곡선(Bezier)으로 그린 원 그래프, 도넛 그래프, 막대 · 선 등 다른 차트
- Visio · Figma 등 표본이 없어 시험하지 못한 도구
- Visual Paradigm Desktop 이 내보낸 SVG: 1건 시험에서 관계를 읽지 못함(위 표). XML 내보내기 · PNG 그림은 입력으로 받지 않음
- 글자를 윤곽선(path)으로 바꿔 저장한 SVG 는 글을 읽을 수 없습니다

### 알려진 한계와 오류 (고치려는 사람 · AI 용)

아래는 2026-12-25 기준입니다. 고칠 때는 `test/smoke.mjs` 에 기대값을 손으로 센 작은 SVG 를 먼저 더하고 `npm test` 로 확인합니다.

| 나타나는 일 | 까닭 | 코드 |
|---|---|---|
| `guessed:` — 이름 · 선 끝이 틀림, 글이 상자를 넘음 | 모르는 도구(Mermaid 순서 그림 포함)는 도형 모양만 보고 읽음 | `src/svg-import.js` `guess` |
| `picture:` — 도형으로 고칠 수 없음. HTML 글(`foreignObject`)이 PNG · pptx 에서 빠짐 | 상자 · 선을 못 찾음 | `fromSvg` |
| `source missing:` | 원본 자료 없이 내보낸 draw.io(또는 `abc:diagram` 을 쓰는 도구)의 SVG. 흔적으로 알아보므로 못 알아보는 판이 있을 수 있음 | `missingSource` |
| draw.io · `abc:diagram` SVG 의 둘째 쪽부터 없음, draw.io 아이콘 없음 | 첫 쪽의 상자 · 선만 읽음 | `drawio` · `ddbm` |
| 선끼리 가로지름 | 원본 배치를 그대로 씀 | — |
| 마름모 · 타원에 닿는 여러 선이 한 점에 모임 | 연결점 더하기는 사각 상자 · 칸 상자만 | `src/plantuml-svg.js` `finish` |
| 붙지 않고 선 모양만 남은 선(상자를 옮겨도 안 따라옴) | 같은 두 상자 사이에 선이 둘 이상, 자기에게 돌아오는 선, 붙이면 상자를 가로지르는 선, 원본에서 상자에서 떨어져 있던 선(draw.io · `abc:diagram` SVG 는 약 12px 안이면 붙임) | `finish` · `src/layout.js` `connector` |
| 상속 · 집합의 속 빈 화살촉이 채워짐 | PowerPoint 선 끝 모양의 한계 | `src/pptx.js` |
| 원 그래프가 짐작 · 그림이 됨 | 곡선(Bezier)으로 그림, 도넛, 부채꼴 밖의 다른 도형이 섞임 | `pie` · `sector` |
| 원 그래프 색이 원본보다 진함 | 조각의 투명도(`opacity`)는 옮기지 않음 | `pie` |
| 색이 빠지거나 다름 | `hsl()` 등 읽지 않는 색 표기, `color-mix()` 는 그림 · 원 그래프에서만 풂 | `color` · `plain` |

PlantUML SVG 는 전부터의 결과를 바꾸지 않으려고 연결점 더하기 대상에서 뺐습니다(`opt.ports` · `opt.generic`). Visio · Figma 의 SVG 는 표본이 없어 시험하지 않았습니다.

### PlantUML 설치

PlantUML 배치나 내보낸 SVG 를 쓸 때만 설치합니다. 공식 안내: [plantuml.com/starting](https://plantuml.com/starting), [download](https://plantuml.com/download).

1. **Java** 11 이상. 확인: `java -version`.
   - Windows: `winget install EclipseAdoptium.Temurin.21.JRE`
   - macOS: `brew install --cask temurin`
   - Ubuntu: `sudo apt install default-jre`
2. **PlantUML**: [GitHub 릴리스](https://github.com/plantuml/plantuml/releases/latest)에서 받아(예: `plantuml-1.2026.10.jar`) `plantuml.jar` 로 저장합니다.
   macOS 는 `brew install plantuml` 로 받으면 Java 와 Graphviz 도 함께 설치됩니다. Ubuntu · Debian 패키지(`apt install plantuml`)는 옛 판(1.2020)입니다.
3. **Graphviz** — 유스케이스 · class · 구성 · 배치 · 상태 · 객체 그림용이고, 활동 · 순서 · 마인드맵에는 필요 없습니다. 확인: `java -jar plantuml.jar -testdot`.
   - Windows: PlantUML 에 작은 `dot` 이 들어 있어 할 일이 없습니다(또는 `winget install Graphviz.Graphviz`)
   - macOS: `brew install graphviz`
   - Ubuntu: `sudo apt install graphviz`
   - 옛 1.2020 패키지에는 꼭 필요합니다. 없으면 PlantUML 이 그림 대신 「Cannot find Graphviz」 그림을 냅니다. 1.2026.10 은 Graphviz 없이도 시험한 유스케이스 · 구성 · class 그림을 그렸고, 위치만 조금 달랐습니다.
4. **시험**: `java -jar plantuml.jar -tsvg -charset UTF-8 a.puml` 을 실행해 `a.puml` 옆에 `a.svg` 가 생기고 종료 코드가 0 이면 정상입니다. 문법이 틀리면 200 과 줄 번호가 나옵니다. 한글은 .puml 에 `skinparam defaultFontName "Malgun Gothic"`(설치된 글꼴)을 넣습니다.

Java 대신 Docker: `docker run -d -p 127.0.0.1:8080:8080 plantuml/plantuml-server:jetty` 를 실행하고 http://127.0.0.1:8080 을 열어 SVG 로 내보냅니다.

## 이전 판 (Python 스킬)

이전 Claude Code 스킬 판(Python · Graphviz · python-pptx)은 브랜치 [`python`](https://github.com/majoongcheon/combo-diagram/tree/python) 에 남겨 두었습니다.

| 태그 | 내용 |
|---|---|
| [`v0.2-python`](https://github.com/majoongcheon/combo-diagram/tree/v0.2-python) (= 브랜치 `python`) | Node 판 v0.2.0 과 같은 입력이면 같은 SVG · pptx. 글꼴은 이 PC 기본 글꼴(글꼴 파일 없음). PlantUML 배치 · SVG 입력 · 덱 색표 · 덱에 넣기(v0.3.0 이후)는 main 에만 있음 |
| [`v0.1-python`](https://github.com/majoongcheon/combo-diagram/tree/v0.1-python) | 처음 공개한 스킬, Noto Sans KR 포함 |

```
git clone -b python https://github.com/majoongcheon/combo-diagram.git ~/.claude/skills/combo-diagram
```

## 스킬로 쓰기 (선택)

[SKILL.md](SKILL.md) 는 언제 MCP 도구를 쓰는지(연결이 없으면 CLI) 알려 주는 짧은 스킬입니다. `~/.claude/skills/combo-diagram/SKILL.md` 로 복사해 씁니다.

## 시험한 것

PR 마다 Linux · Windows 와 Node 20 · 22 에서(`.github/workflows/test.yml`) `npm test` 를 돌립니다. macOS 는 v0.9.1 까지 GitHub 실행기에서 통과했고, 그 뒤로는 판마다 시험하지 않습니다(`.github/workflows/macos.yml` 은 손으로만 돌림). macOS 에서 문제가 있으면 이슈로 알려 주세요.

- **v0.9.2** (2026-12-26): 결함 7건을 고쳤습니다. 구역 안의 `package` · `folder` · `cloud` 등의 `{ }` 가 바깥 구역을 닫지 않고 자기 구역이 됩니다. 선언하지 않은 참여자의 `note over` 는 그 참여자를 그립니다. 순서 그림 안의 구역과 `}` 가 없는 구역은 이름을 알립니다. 참여자가 없는 순서 그림의 틀은 좌표가 NaN 인 그림을 만들지 않고 이름을 알리며, 안이 빈 틀도 그립니다. PlantUML 배치와 PlantUML SVG 입력에서 구역에 닿는 화살표는 화살촉이 있고 구역 테두리에서 끝나며 구역에 붙습니다(곧게 펴면 글이 선에서 멀어지는 화살표는 PlantUML 경로를 그대로 쓰고 붙이지 않으며, 보고에 알립니다). 양쪽 화살표(`A <--> B`)는 두 끝에 화살촉이 모두 있습니다(전에는 내장 배치가 선을 뺐고, PlantUML 배치와 SVG 입력은 하나만 남겼습니다). 결함마다 고치기 전에 실패하는 시험을 넣었습니다. Windows 11 Node 26 과 Linux 컨테이너 Node 20 · 22 에서 내장 배치 · PlantUML 없음 · PlantUML 배치로 `npm test`, 예시 SVG 6개는 v0.9.1 과 바이트까지 같음. PlantUML 1.2020(Debian)의 SVG 에는 구역과 화살표 표시가 없어 구역 테두리와 구역에 닿는 화살표를 알아보지 못합니다. 만든 pptx 를 PowerPoint 에서 열어 상자를 옮기고 저장했을 때, 붙은 선이 따라오고 양쪽 화살촉이 그대로인 것을 확인했습니다.
- **v0.9.1** (2026-12-26): 결함 14건을 고쳤습니다. 원본이나 이름이 같은 결과를 덮어쓰지 않고, 구역 안에 구역을 그리고 화살표를 구역에 붙이며, 순서 그림의 틀에 원래 낱말을 쓰고, 잘못된 입력은 멈추거나 OK 라고 하지 않고 알립니다. 결함마다 고치기 전에 실패하는 시험을 넣었습니다. Windows 11 Node 26 과 Linux 컨테이너 Node 20 · 22 에서 내장 배치 · PlantUML 없음 · PlantUML 배치로 `npm test`, 예시 SVG 6개는 v0.9.0 과 바이트까지 같음. 만든 pptx 를 PowerPoint 에서 열어 그림이 제대로 그려진 것을 확인했습니다.
- **v0.9.0** 다른 도구의 SVG (2026-12-25): Windows 11 Node 26 과 Linux 컨테이너 Node 22 에서 `npm test`. Graphviz · Mermaid(10.9 · 11.17 · 13.0) · draw.io · `abc:diagram` SVG 표본 38장을 그리고, PlantUML 그림 25개(내장 배치)는 v0.8.0 과 같고 SVG 입력 16개 중 14개가 같음(다른 2개는 그리는 순서만). PowerPoint 에서 열어 상자를 옮기면 선이 따라오고, 그룹을 한 번 풀어도 유지되고, 더한 연결점에 선을 다시 붙이고, 원 그래프 각도를 바꿀 수 있음을 확인.
- **v0.9.0** 칸 상자 · 순서 그림 모양 (2026-12-25): SVG · PlantUML 배치 입력에서 내용 줄이 있는 칸 상자(class · ERD · 상태 · 객체)는 제목칸에만 색을 넣고, `abc:diagram` 순서 그림의 생명선에는 아래쪽에도 이름 상자를 그립니다. 시험 입력 59개 중 달라진 것은 이 두 종류의 14개입니다.
- **v0.8.0** (2026-12-23): pptx 묶음을 「전체 묶음 안에 상자 단위 묶음」으로 바꾸고, ERD 의 관계 수 · 키 표시 · 두 줄 이름을 그립니다. 시험용 ERD 에서 관계 수를 원문과 맞춰 보고, 실제 그림을 v0.7.0 과 견줬습니다. 만든 pptx(ERD 3쪽 · 구성 그림 1쪽)를 PowerPoint 에서 열어 전체 묶음을 풀고 상자를 끌었을 때 딸린 글과 선이 함께 오는 것을 확인했습니다.
- **v0.7.0** (2026-12-23): 긴 흐름 접기를 더하고, 판정에서 나온 선이 마름모에서 떨어져 시작하던 것과 한글 그림에서 `yes` 갈래가 옆으로 가던 것을 고쳤습니다. 실제 그림 106개를 v0.6.1 과 견줘 달라진 그림이 접은 것과 선 끝을 고친 것뿐인지 확인했습니다. PowerPoint 에서 직접 열어 보지는 않았습니다.
- **v0.6.1** (2026-12-23): 판정 그림 · 유스케이스 · 선 글의 「\n」 이 글자로 찍히거나 빠지던 것, .puml 에서 상자에 준 색이 무시되던 것을 두 배치 모두에서 고쳤습니다(붉은 · 주황 · 노란 계열 = 강조, 흰 · 회 · 파랑 · 초록 · 보라 = 그 색). 실제 그림 81개를 v0.6.0 과 견줘 「\n」 이나 그런 색을 쓴 그림만 달라진 것을 확인했습니다. 위 안내대로 Java · PlantUML · Graphviz 를 설치한 깨끗한 Linux 컨테이너에서도 시험했습니다.
- **v0.6.0** 덱에 넣기: 새로 만든 2쪽 시험 덱(레이아웃 자리표시자가 있는 structured 쪽, `diagram:flow` 도형이 있는 flat 쪽). 바뀐 파일은 두 쪽 xml 뿐이고 마스터 · 레이아웃 · 테마는 바이트까지 같음, 연결선이 모두 같은 쪽 도형을 가리킴, id 겹침 없음, 자리 안에 들어감, 원본 덱을 덮어쓰지 않음. slide-master structured 덱(자리 `primary-exhibit`)에도 넣어 IeumOffice 로 렌더했습니다. `deck` 없이 만든 pptx 는 v0.5.0 과 내용이 같습니다(zip 시각만 다름).
- **v0.5.0**: Windows 11 Node 26(PlantUML 1.2026.10), Docker `node:20-bookworm-slim`(PlantUML · 글꼴 없음), `node:22-bookworm-slim` + Debian `plantuml` 1.2020 + `fonts-noto-cjk`(Noto Sans CJK KR 을 고름), `node:18` 은 Node 20 알림을 내고 멈춤. Windows 기본 출력은 v0.4.1 과 바이트까지 같음(예제 6개, 두 배치).
- **v0.4.0** `--layout plantuml`(PlantUML 1.2026.10, Windows 11): 예제 6개(PlantUML 배치 4 · 순서 그림 내장 2). PlantUML 이 없거나 문법 오류면 내장 배치로 그리고 보고에 적음. 기본 출력은 v0.3.0 과 20개 입력(71 파일) 바이트까지 같음.
- **PlantUML SVG 입력**(1.2026.10): class · 상태 · ERD · 활동(구획 · while · fork) · 마인드맵 — 상자와 붙은 선의 수를 .puml 과 견주고 pptx 를 IeumOffice 로 렌더했습니다.
- **MCP(stdio)**(Windows 11, Node 26): initialize · tools/list · tools/call 반복, pptx 를 python-pptx 로 열기.
- **아직 시험하지 않음**: Claude Desktop, macOS 의 PowerPoint.

## 출처

- 색과 상자 스타일은 [diagram-design](https://github.com/cathrynlavery/diagram-design)(MIT, Cathryn Lavery)을 따릅니다.
- 배치: [Graphviz](https://graphviz.org)([@hpcc-js/wasm-graphviz](https://github.com/hpcc-systems/hpcc-js-wasm)). PNG: [resvg](https://github.com/linebender/resvg)(@resvg/resvg-wasm). zip: [fflate](https://github.com/101arrowz/fflate).
- 라이선스: MIT([LICENSE](LICENSE)).
