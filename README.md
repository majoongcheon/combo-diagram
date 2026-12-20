# combo-diagram

PlantUML-style text → **editable PowerPoint diagrams** (plus SVG / PNG), as an **MCP server** for AI assistants and a CLI.
PlantUML 문법으로 내용만 쓰면 배치는 자동으로 하고, **PowerPoint 에서 고칠 수 있는 도형 pptx** 와 SVG · PNG 를 만듭니다. AI 도우미가 쓰는 **MCP 서버**와 명령줄(CLI)로 씁니다.

| Use case · 유스케이스 | Architecture · 구성 |
|---|---|
| ![use case](examples/output/usecase_overview.png) | ![architecture](examples/output/arch.png) |
| **Sequence · 순서** | **Decision flow · 판정** |
| ![sequence](examples/output/seq_order.png) | ![decision](examples/output/gate.png) |

## Quick start · 이렇게 부탁하면 됩니다

You do not need to know the syntax: after [connecting](#connect-to-your-ai--ai-에-연결-mcp), ask your AI assistant in plain words. · 문법을 몰라도 됩니다. [AI 에 연결](#connect-to-your-ai--ai-에-연결-mcp)한 뒤 말로 부탁합니다.

- 「고객이 주문하면 주문 API 가 결제 서비스에 승인을 받고 DB 에 저장하는 흐름을 **순서 그림**으로 슬라이드에 그려 줘」
- 「쇼핑몰에서 고객 · 판매자 · 관리자가 하는 일을 **유스케이스 그림**으로 그려 줘. 결제 서비스는 외부 시스템이야」
- 「새 판 배포 전에 시험 통과 → 관리자 승인 → 배포로 가는 **판정 흐름**을 그려 줘. 탈락하는 길은 회색으로」

After checking the picture, ask for changes the same way · 그림을 본 뒤 고칠 것도 말로 부탁합니다:
- too tall or too wide · 세로(가로)로 길면: 「**가로로 바꿔 줘**」(`left to right direction`) · 「**두 장으로 나눠 줘**」 · 「**슬라이드를 키워 줘**」(`size: grow`)
- 「이 상자는 강조색으로」 · 「화살표 방향이 반대야」 — the AI edits the text and renders again · AI 가 글을 고쳐 다시 그립니다.

Fonts · 글꼴: the pptx stores only the font name. If text looks wrong on another PC, change it once in PowerPoint (Design › Fonts); on Linux install a Korean font such as Noto Sans KR ([Fonts](#fonts--글꼴)).
pptx 에는 글꼴 이름만 들어갑니다. 다른 PC 에서 글자가 이상하면 PowerPoint 디자인 › 글꼴에서 한 번에 바꾸고, Linux 는 Noto Sans KR 같은 한글 글꼴을 설치합니다.

A general-user review (students · office workers) is in [docs/reviews](docs/reviews/general-user-ux-evaluation-20261219.md). · 일반 사용자 관점 평가는 docs/reviews 에 있습니다.

## What you get · 특징

- **Editable slides** — every box is a PowerPoint shape and arrows are connectors glued to the boxes, so moving a box keeps its arrows. Text uses the theme font (Design › Fonts changes all of it) and shrinks to fit when edited.
  **고칠 수 있는 슬라이드** — 상자는 PowerPoint 도형, 화살표는 상자에 붙은 연결선이라 상자를 옮기면 선이 따라옵니다. 글은 테마 글꼴(디자인 › 글꼴로 한 번에 바꿈)이고, 고쳐서 길어지면 상자에 맞게 줄어듭니다.
- **Automatic layout** — sequence diagrams are spaced by text length; other diagrams are laid out by Graphviz (bundled as WebAssembly, nothing else to install).
  **자동 배치** — 순서 그림은 글 길이로 간격을 정하고, 나머지는 Graphviz(WebAssembly 로 함께 들어 있어 따로 설치하지 않음)가 배치합니다.
- **Self-check report** — each render returns fill ratio, small text, overflow, label overlap and ignored syntax, so an AI can fix the text and render again without looking at images.
  **스스로 검사** — 그릴 때마다 채움 비율 · 작은 글자 · 넘침 · 글 겹침 · 무시한 문법을 글로 돌려줘, AI 가 그림을 보지 않고도 고쳐 다시 그립니다.
- **Small install** — Node.js 20+ and about 5.5 MB of packages. Uses this PC's default UI font; no font files are bundled.
  **가벼운 설치** — Node.js 20 이상과 패키지 약 5.5MB. 글꼴은 이 PC 의 기본 글꼴을 쓰고, 글꼴 파일을 함께 넣지 않습니다.

## Install · 설치

Requires [Node.js](https://nodejs.org) 20 or later (Node 18 stops with a clear error). · [Node.js](https://nodejs.org) 20 이상이 필요합니다(18 에서는 알림을 내고 멈춥니다).

**1) Release package · 배포 파일 받기 (recommended · 권장)**

Download `combo-diagram-v0.6.0.zip` (or the latest version) from [Releases](https://github.com/majoongcheon/combo-diagram/releases) and extract it to a folder such as `C:\combo-diagram` or `~/combo-diagram` — it is ready to use. The dependencies (`node_modules`) are inside the zip, so there is no `git`, no `npm ci` and no download during install.
[Releases](https://github.com/majoongcheon/combo-diagram/releases) 에서 `combo-diagram-v0.6.0.zip`(또는 최신 판)을 받아 `C:\combo-diagram` · `~/combo-diagram` 같은 폴더에 풀면 바로 씁니다. 의존성(`node_modules`)이 함께 들어 있어 `git` · `npm ci` · 설치 중 내려받기가 필요 없습니다.

The release zip is published from the first `v*` tag after the release workflow is merged (planned: v0.6.0). If the Releases page has no zip yet, use 2) or 3) below.
배포 zip 은 릴리스 워크플로가 들어간 뒤 첫 `v*` 태그(예정: v0.6.0)부터 올라옵니다. Releases 페이지에 아직 zip 이 없으면 아래 2) · 3) 을 씁니다.

Check · 확인 (makes SVG · PNG in `out/` and a pptx · `out/` 에 SVG · PNG 와 pptx 를 만듭니다):

```
cd combo-diagram
node bin/cli.js examples/usecase_overview.puml examples/seq_order.puml examples/arch.puml --out out --pptx out/test.pptx
```

The last lines list the files and any warnings. · 마지막 줄에 만든 파일과 경고가 나옵니다.
In the extracted folder, `node test/bundle.mjs` runs the CLI and the MCP server once to show they work offline; `node test/smoke.mjs` runs the full test. · 푼 폴더에서 `node test/bundle.mjs` 는 CLI 와 MCP 서버가 오프라인으로 도는지 한 번 돌려 보고, `node test/smoke.mjs` 는 전체 시험을 돌립니다.

Check the download · 받은 파일 확인 (optional but recommended · 선택이지만 권장): the Release also has `SHA256SUMS.txt`. Compare it with the zip's SHA-256 (run in the folder that holds both files). · Release 에 함께 올라오는 `SHA256SUMS.txt` 와 zip 의 SHA-256 을 맞춰 봅니다(두 파일이 있는 폴더에서 실행).

Windows PowerShell:
```
Get-FileHash .\combo-diagram-v0.6.0.zip -Algorithm SHA256
```
macOS · Linux:
```
shasum -a 256 -c SHA256SUMS.txt    # macOS (Linux: sha256sum -c SHA256SUMS.txt)
```
PowerShell shows the hash in upper case; letter case does not matter. · PowerShell 은 대문자로 보여 주며 대소문자는 상관없습니다.

The zip was built by this repository's GitHub Actions from the tagged commit and has a signed build provenance (SLSA). With [GitHub CLI](https://cli.github.com) you can check who built it · 이 zip 은 이 저장소의 GitHub Actions 가 태그된 커밋에서 만들었고 서명된 빌드 출처 증명(SLSA)이 붙어 있습니다. [GitHub CLI](https://cli.github.com) 로 확인합니다:
```
gh attestation verify combo-diagram-v0.6.0.zip --repo majoongcheon/combo-diagram
```

**Why a .zip and not an .exe · 왜 .exe 가 아니라 .zip 인가**

- An unsigned `.exe` triggers Windows SmartScreen and antivirus warnings and is blocked by macOS Gatekeeper; a code-signing certificate costs money, and bundling Node.js (about 90 MB more) means shipping Node security updates again with every release.
  서명하지 않은 `.exe` 는 Windows SmartScreen · 백신 오탐이 나고 macOS Gatekeeper 가 막습니다. 코드 서명 인증서는 비용이 들고, Node.js 를 함께 묶으면 약 90 MB 가 더 커지며 Node 보안 패치를 릴리스마다 다시 내야 합니다.
- The dependencies are only three pure JS/WASM packages with no native add-ons, so the same `.zip` runs on Windows, macOS and Linux with the Node.js you already have. GitHub Actions builds it from the tagged commit and publishes it with `SHA256SUMS.txt` and a build-provenance attestation; no binary is committed to git, and no third-party action is used (the release is published with the official GitHub CLI).
  의존성은 네이티브 애드온이 없는 순수 JS/WASM 3개뿐이라 같은 `.zip` 이 Windows · macOS · Linux 에서 이미 있는 Node.js 로 그대로 돕니다. GitHub Actions 가 태그된 커밋에서 만들어 `SHA256SUMS.txt` 와 빌드 출처 증명을 함께 올리며, git 에 바이너리를 넣지 않고 서드파티 액션도 쓰지 않습니다(릴리스 게시는 공식 GitHub CLI).

**2) Install from git · git 으로 받기**

```
git clone --depth 1 https://github.com/majoongcheon/combo-diagram.git
cd combo-diagram
npm ci
```

`--depth 1` skips the history (older versions bundled font files). You can also download the source ZIP from GitHub and run `npm ci` in the folder.
`--depth 1` 은 이력을 받지 않습니다(옛 판은 글꼴 파일을 담고 있었음). GitHub 에서 소스 ZIP 을 받아 그 폴더에서 `npm ci` 를 해도 됩니다.

**3) No download · 받지 않고 npx** — needs Git; npx downloads and caches the package (see [Connect to your AI](#connect-to-your-ai--ai-에-연결-mcp)). · Git 이 필요하고 npx 가 받아 둡니다([AI 에 연결](#connect-to-your-ai--ai-에-연결-mcp)).

## Connect to your AI · AI 에 연결 (MCP)

Replace `/path/to/combo-diagram` with the folder you extracted from the release package or cloned (Windows: `C:/Users/me/combo-diagram`).
`/path/to/combo-diagram` 은 배포 zip 을 풀거나 clone 한 폴더 경로로 바꿉니다(Windows 예: `C:/Users/me/combo-diagram`).

**Claude Code**
```
claude mcp add --scope user combo-diagram -- node /path/to/combo-diagram/bin/mcp.js
```

No clone (needs Git; npx downloads and caches it) · 받지 않고 바로 쓰기(Git 필요, npx 가 받아 둠):
```
claude mcp add --scope user combo-diagram -- npx -y -p github:majoongcheon/combo-diagram combo-diagram-mcp
```

**Claude Desktop** — Settings › Developer › Edit Config (`claude_desktop_config.json`), then restart:
```json
{ "mcpServers": { "combo-diagram": { "command": "node", "args": ["/path/to/combo-diagram/bin/mcp.js"] } } }
```
To lay out with PlantUML by default, add `"env": { "COMBO_LAYOUT": "plantuml" }` next to `"args"` (see [PlantUML layout](#plantuml-layout--svg-input--plantuml-배치--svg-입력-class--state--erd--mindmap--activity)). · PlantUML 배치를 기본으로 하려면 `"args"` 옆에 `"env"` 를 더합니다.

**Other MCP clients** (Cursor, VS Code, Codex, …) — add a stdio server with command `node` and argument `/path/to/combo-diagram/bin/mcp.js`.
**다른 MCP 프로그램** — stdio 서버로 명령 `node`, 인자 `/path/to/combo-diagram/bin/mcp.js` 를 등록합니다.

Then ask, for example: *"Draw the order flow in this document as a sequence diagram and save the slides to C:/work/figs."*
그다음 이렇게 부탁합니다: *"이 문서의 주문 흐름을 순서 그림으로 그려서 C:/work/figs 에 슬라이드로 저장해줘."*

Tools · 도구:

| Tool | What it does · 하는 일 |
|---|---|
| `render_diagram` | PlantUML text, .puml files or PlantUML-exported .svg → SVG, PNG, one pptx (one slide per diagram) + check report · 그림 그리기와 검사 보고 |
| `diagram_guide` | Short syntax guide and drawing rules (read on demand) · 문법과 그리기 규칙 (필요할 때만 읽음) |

## CLI · 명령줄

```
node bin/cli.js a.puml|a.svg [b.puml ...] --out DIR [--pptx FILE] [--header TEXT]
  [--size fit|grow] [--min-pt 1.0] [--font NAME] [--font-file PATH]
  [--color rich|plain] [--splines auto|ortho|spline|polyline] [--lines connector|route] [--layout builtin|plantuml] [--palette spec_lock.md|colors.json] [--no-png]
```

| Option | Meaning · 뜻 |
|---|---|
| `--size fit` (default) | Fit each diagram to a 16:9 slide · 슬라이드에 맞춰 줄임 |
| `--size grow` | Enlarge the slide so 1 px ≥ `--min-pt` pt (for big diagrams, e.g. [fit](examples/output/size/fit/big_admin.png) vs [grow](examples/output/size/grow/big_admin.png)) · 큰 그림은 슬라이드를 키움 |
| `--color plain` | One color instead of role colors · 역할별 색 대신 단색 |
| `--lines route` | Keep Graphviz routes instead of glued connectors · 붙는 연결선 대신 Graphviz 경로 |
| `--palette FILE` | Colors from a slide-master `spec_lock.md` or a `.json` (see below) · 덱 색표 쓰기(아래) |

## Syntax · 문법

See [src/guide.md](src/guide.md) (the same text the `diagram_guide` tool returns) and the [examples](examples/).
[src/guide.md](src/guide.md)(`diagram_guide` 도구가 돌려주는 글)와 [예시](examples/)를 봅니다.

| Diagram · 그림 | Detected when · 알아보는 조건 | Main lines · 주요 줄 |
|---|---|---|
| Sequence · 순서 | `participant`, or `alt` / `opt` | `A -> B : 1. text`, `A --> B` (reply), `alt / else / end`, `note over A, B : text` |
| Use case · architecture | otherwise | `actor`, `usecase`, `rectangle`, `database`, `rectangle "zone" { … }`, `A ..> B : <<include>>`, `left to right direction` |
| Decision flow · 판정 | `:text;` or `if (…)` | `:step;`, `if (question ?) then (no) … endif`, `:text; <<#EEEEEE>>` |

## Fonts · 글꼴

- Default: this PC's UI font (Windows message font such as Segoe UI or Malgun Gothic; fontconfig `sans-serif` on Linux; Helvetica on macOS). Box sizes are measured from that font file.
  기본은 이 PC 의 기본 글꼴입니다(Windows 는 시스템 메시지 글꼴, 예: 맑은 고딕 · Segoe UI / Linux 는 fontconfig sans-serif / macOS 는 Helvetica). 상자 크기는 그 글꼴 파일에서 잰 글자 폭으로 정합니다.
- Another font: `--font "Noto Sans KR"` (MCP: `font`). A font file that is not installed: `--font-file path.otf` (MCP: `font_file`).
  다른 글꼴: `--font "Noto Sans KR"`(MCP 는 `font`). 설치하지 않은 글꼴 파일: `--font-file 파일.otf`(MCP 는 `font_file`).
- Linux / macOS: if the diagram has Korean and the default font has none (DejaVu Sans, Helvetica), an installed Korean font is used instead (fontconfig `sans-serif:lang=ko`, then Noto Sans CJK KR, Noto Sans KR, Apple SD Gothic Neo, NanumGothic …).
  Linux · macOS: 그림에 한글이 있는데 기본 글꼴에 한글이 없으면 설치된 한글 글꼴을 대신 씁니다.
- If the font lacks some characters (e.g. Korean in Segoe UI), the report says so and the PNG uses another installed font for them.
  글꼴에 없는 글자(예: Segoe UI 의 한글)가 있으면 보고에 나오고, PNG 는 그 글자만 다른 설치된 글꼴로 그립니다.
- A pptx stores only the font name. If the recipient lacks it, PowerPoint substitutes; change it once with Design › Fonts.
  pptx 에는 글꼴 이름만 들어갑니다. 받는 PC 에 없으면 PowerPoint 가 다른 글꼴로 보여 주며, 디자인 › 글꼴에서 한 번에 바꿀 수 있습니다.
- Need a free font that covers Korean / CJK? · 한글을 담은 무료 글꼴이 필요하면: [Noto Sans KR](https://fonts.google.com/noto/specimen/Noto+Sans+KR) (SIL OFL). Install — Windows: right-click the .otf/.ttf › Install · macOS: double-click › Install Font · Linux: copy to `~/.local/share/fonts` and run `fc-cache -f`.
  설치 — Windows: 글꼴 파일 오른쪽 클릭 › 설치 · macOS: 두 번 눌러 › 서체 설치 · Linux: `~/.local/share/fonts` 에 복사 후 `fc-cache -f`.

## Colors from your deck · 덱 색표 쓰기 — v0.5.0

To match the slides around the diagrams, give a color table instead of the built-in colors. Accepted: a slide-master `spec_lock.md` (its `## colors` lines such as `- primary: #00143A`) or a `.json` of role colors.
그림 둘레 슬라이드와 색을 맞추려면 내장 색 대신 색표를 줍니다. slide-master 의 `spec_lock.md`(`## colors` 절의 `- primary: #00143A` 같은 줄) 또는 역할 색을 적은 `.json` 을 받습니다.

| Setting · 설정 | Where · 어디에 |
|---|---|
| `--palette path/spec_lock.md` | CLI |
| `palette: "/abs/spec_lock.md"` | MCP `render_diagram` |
| `COMBO_PALETTE=/abs/colors.json` | environment variable · 환경 변수 (MCP: `-e COMBO_PALETTE=…`) |

- SVG, PNG and pptx use the same colors; the pptx theme colors are set too, so PowerPoint's color picker offers them. Each call starts again from the built-in colors (the MCP server keeps running).
  SVG · PNG · pptx 가 같은 색을 쓰고, pptx 테마 색도 바꿔 PowerPoint 색 고르기 칸에 나옵니다. 호출마다 내장 색에서 다시 시작합니다.
- The report says how many roles came from the table and which kept the built-in color, e.g. `palette: spec_lock.md (24 of 26 roles; default kept: ai_fill, ai_line)`. An unreadable file, bad JSON, unknown role or a value that is not `#RRGGBB` is reported and the built-in color is used.
  보고에 가져온 역할 수와 내장 색으로 남은 역할이 나옵니다. 읽지 못한 파일 · 깨진 JSON · 모르는 역할 · `#RRGGBB` 가 아닌 값은 보고에 적고 내장 색을 씁니다.

| Role · 역할 (JSON key) | From spec_lock.md (first found) · spec_lock.md 에서 | Used for · 쓰는 곳 |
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
| `ai_fill` / `ai_line` | (none · 없음) | 모델 · AI |
| `zone1_fill` / `zone1_line` … `zone4_fill` / `zone4_line` | blue_soft / blue_line, green_…, teal_…, orange_… | 영역 색 4가지 |
| `decision_fill` / `decision_line` | orange_soft / orange_ink | 판정 마름모 |

JSON example · JSON 예: `{ "ink": "#00143A", "link": "#1457A8", "accent": "#C2410C", "user_fill": "#EEF3FA" }` — roles not given keep the built-in color · 주지 않은 역할은 내장 색.

## Put diagrams into your deck · 덱에 그림 넣기 — v0.6.0

Give an existing pptx and say which slide and which shape each diagram goes to. The diagram is laid out for that shape's size (not shrunk afterwards) and put there as one group of editable shapes; connectors stay glued to the boxes. A new pptx is written; the input deck is not changed, and its masters, layouts, theme and other slides stay byte-identical.
이미 있는 pptx 를 주고 그림마다 쪽과 자리(도형)를 정하면, 그 자리 크기에 맞춰 배치해 편집 가능한 도형 묶음으로 넣습니다(나중에 줄이지 않음). 연결선은 상자에 붙은 채로 남습니다. 새 pptx 로 쓰고 원본 덱은 바꾸지 않으며, 마스터 · 레이아웃 · 테마 · 다른 쪽은 바이트 그대로입니다.

| Setting · 설정 | Where · 어디에 |
|---|---|
| `--deck in.pptx --place NAME=SLIDE:SLOT --pptx out.pptx` | CLI (`--place` once per file · 파일마다 한 번) |
| `deck: "/abs/in.pptx"`, `diagrams: [{name, puml, slide, slot}]` (or `files` + `places: [{name, slide, slot}]`) | MCP `render_diagram` (output: `pptx`, default `<deck>-combo.pptx` in `out_dir`) |

The slot is found on the slide, in this order · 자리 찾는 순서:
1. a shape whose name is exactly SLOT · 이름이 SLOT 인 도형
2. a shape named `diagram:SLOT` (put a rectangle there in PowerPoint and rename it in the Selection Pane) · 이름이 `diagram:SLOT` 인 도형(PowerPoint 에서 사각형을 두고 선택 창에서 이름을 바꿈)
3. a slide-master structured slot: `SLOT-slot …` (e.g. `primary-exhibit` → `primary-exhibit-slot Proxy Content`) · slide-master structured 자리
4. a number: the placeholder idx · 숫자면 자리표시자 idx

A placeholder with no size on the slide takes the size from its layout, then from the slide master. The slot shape is replaced (a hidden one is kept). If nothing matches, the report lists the shape names on that slide.
쪽에 크기가 없는 자리표시자는 레이아웃, 그다음 슬라이드 마스터의 크기를 씁니다. 자리 도형은 그림으로 바뀌고(숨긴 도형은 남김), 찾지 못하면 그 쪽의 도형 이름을 보고에 적습니다.

- Font · 글꼴: `font` option → `font_family` in the palette's `spec_lock.md` → the deck's theme body font → this PC's default. The text names that font so widths match what was measured.
  `font` 옵션 → 색표 spec_lock.md 의 `font_family` → 덱 테마 본문 글꼴 → 이 PC 기본. 잰 글꼴 이름을 글자에 적어 너비가 맞습니다.
- Text size · 글자 크기: if `spec_lock.md` has `## typography` lines `diagram_xs` … `diagram_xxl` (pt), the largest is the upper limit and the smallest is the lower limit for the warning (otherwise 7 pt); sub text, card rows and tags count too. In deck mode the 16:9 slide checks (low fill, small text on the stand-alone slide) are skipped. If the deck cannot be opened or the output is the input deck (also in another letter case on Windows · macOS), nothing is written and the report ends with the fix line, not "All checks passed". The report gives the size per diagram, e.g. `deck: [flow] slide 2 'diagram:flow' (replaced), 5.12 x 4.80 in, text 8.1-10.4 pt - OK`.
  spec_lock.md 의 `diagram_xs` ~ `diagram_xxl` 중 큰 값은 상한, 작은 값은 경고 기준(없으면 7 pt). 보고에 그림마다 크기와 글자 pt 가 나옵니다.
- Colors: give `palette` (above) so the diagram uses the deck colors. · 색은 위 `palette` 로 덱과 맞춥니다.

## PlantUML layout · SVG input · PlantUML 배치 · SVG 입력 (class · state · ERD · mindmap · activity)

combo-diagram lays out only sequence, use case / architecture and simple decision diagrams. For other diagram types, let **PlantUML** do the layout, export an SVG, and give that SVG to combo-diagram: the PlantUML positions are kept and redrawn in the combo style as editable PowerPoint shapes with glued connectors.
combo-diagram 이 직접 배치하는 그림은 순서 · 유스케이스 · 구성 · 단순 판정 그림입니다. 그 밖의 그림은 **PlantUML** 이 배치해 SVG 로 내보내고, 그 SVG 를 combo-diagram 에 줍니다. PlantUML 의 위치는 그대로 두고 combo 스타일의 고칠 수 있는 PowerPoint 도형 · 붙는 연결선으로 다시 그립니다.

**Why this way · 이렇게 하는 이유**

Why PlantUML can draw what combo-diagram cannot · combo-diagram 이 못 그리는 것을 PlantUML 이 그리는 까닭:

| | combo-diagram | PlantUML |
|---|---|---|
| Syntax · 읽는 문법 | A small subset (`src/parse.js`, ~60 lines): 12 declaration words, `A -> B` arrows, `alt / opt / note over`, `:step;` and `if / else / endif` · 선언 낱말 12개 · 화살표 · alt/opt/note · 판정 줄만 | A full parser per diagram type (class, state, ERD, activity, mindmap, gantt, salt, …) · 그림 종류마다 문법 읽기가 따로 있음 |
| Layout · 배치 | Two methods: text-width spacing for sequence, and Graphviz for everything else as plain boxes and arrows · 순서 그림은 글자 길이, 나머지는 Graphviz 에 「상자와 화살표」로만 | A layout per type: class compartments and nested states on top of Graphviz, a dedicated activity engine (loop-back lines, swimlane columns, fork / join bars), mindmap and gantt engines · 그림마다 전용 배치(활동 그림은 Graphviz 가 아닌 전용 엔진) |
| Output · 결과 | Editable PowerPoint shapes, glued connectors, role colors, check report · 고칠 수 있는 도형 · 붙는 연결선 · 역할 색 · 검사 보고 | Image only (SVG / PNG); boxes cannot be edited in PowerPoint · 그림 파일뿐, PowerPoint 에서 상자를 고칠 수 없음 |

So each does the part it is good at: **PlantUML lays out, combo-diagram turns the result into editable, styled, checked slides.**
그래서 잘하는 일을 나눕니다: **배치는 PlantUML, 고칠 수 있는 도형 · 스타일 · 검사는 combo-diagram.**

- Adding these diagram types to combo-diagram directly would differ in cost: `package {}`, `cloud`, reverse arrows are small syntax additions; class compartments need a new box shape; activity loops, swimlanes and fork need a new layout engine — rebuilding PlantUML. Reading PlantUML's SVG reuses that work instead.
  combo-diagram 에 직접 더하면 비용이 다릅니다: `package {}` · `cloud` · 역방향 화살표는 문법만, class 속성 칸은 새 상자 모양, 활동 그림의 반복 · 칸 · fork 는 새 배치 엔진(= PlantUML 을 다시 만드는 일)이 필요합니다. SVG 를 읽으면 PlantUML 이 이미 한 일을 그대로 씁니다.
- combo-diagram stays install-free (Node only). PlantUML needs Java (~150 MB with a JRE); only people who need these diagram types install it.
  combo-diagram 은 설치할 것 없이(Node 만) 그대로 둡니다. PlantUML 은 Java 가 필요해(JRE 포함 약 150 MB) 이 그림들이 필요한 사람만 설치합니다.
- The SVG can come from any PC (or a colleague): the PC that makes slides needs no Java. Nothing is sent to a server — use a local PlantUML, not the public online server, for private diagrams.
  SVG 는 다른 PC(동료)에서 만들어도 됩니다. 슬라이드를 만드는 PC 에는 Java 가 없어도 됩니다. 아무것도 서버로 보내지 않습니다. 공개하면 안 되는 그림은 공개 온라인 서버가 아니라 내 PC 의 PlantUML 로 만드세요.
- PlantUML SVG marks boxes (`entity`) and arrows (`link`, with both end boxes) for class, state, ERD, use case and component diagrams, so arrows become glued connectors. Activity and mindmap SVGs have no such marks; boxes are recognised by shape and line ends are matched to box edges.
  PlantUML SVG 는 class · 상태 · ERD · 유스케이스 · 구성 그림에서 상자(`entity`)와 화살표(`link`, 양 끝 상자 포함)를 표시해 두어 붙는 연결선으로 옮겨집니다. 활동 · 마인드맵 SVG 에는 이 표시가 없어 모양으로 상자를 찾고 선 끝을 상자 가장자리에 맞춥니다.

**What combo-diagram checks · combo-diagram 이 검사하는 것** (same for .puml and SVG input · 두 입력 모두)
- low fill (< 0.55 of the slide area) · small text (< 7 pt on the slide) · text overflow (text wider than its box, measured from the font file) · tag overlap · label overlap / label on a box · lines kept as free paths · ignored lines (unsupported syntax) · glyphs missing in the font · `approximation` (SVG input).
  채움 0.55 미만 · 7pt 미만 글자 · 상자를 넘는 글(글꼴 파일로 잼) · 꼬리표 겹침 · 선 글 겹침 · 붙지 않은 선 · 읽지 못한 줄 · 글꼴에 없는 글자 · 근사(SVG 입력).
- Not checked: whether arrows and content match your source, and whether word-based colors are right — open the PNG once and compare with the source.
  검사하지 않는 것: 화살표 · 내용이 원본과 맞는지, 낱말로 고른 색이 맞는지 — PNG 를 한 번 보고 원본과 대조합니다.

**Design with PlantUML first (setting) · PlantUML 로 먼저 설계 (설정)** — v0.4.0

PlantUML places related boxes better (relations, groups, loops), so people who have it installed can make it the default: combo-diagram sends each .puml to PlantUML on the same PC, then redraws PlantUML's layout as editable shapes. Without PlantUML nothing changes.
PlantUML 이 관계(연결 · 묶음 · 반복)를 더 잘 배치하므로, 설치한 사람은 이것을 기본으로 정할 수 있습니다. combo-diagram 이 .puml 을 같은 PC 의 PlantUML 에 보내 배치하고, 그 배치를 고칠 수 있는 도형으로 다시 그립니다. PlantUML 이 없으면 지금과 같습니다.

| Setting · 설정 | Where · 어디에 |
|---|---|
| `COMBO_LAYOUT=plantuml` | environment variable (MCP: `claude mcp add combo-diagram -s user -e COMBO_LAYOUT=plantuml -- node /path/to/combo-diagram/bin/mcp.js`) · 환경 변수(MCP 등록 때 `-e`) |
| `--layout plantuml` | CLI, one run · 명령줄 한 번 |
| `layout: "plantuml"` | MCP `render_diagram`, one call · MCP 한 번 |

- Default stays `builtin` · 기본값은 `builtin`(내장 배치) 그대로입니다.
- Sequence diagrams keep the built-in layout (same look, tuned text spacing). Every other diagram goes to PlantUML, so any PlantUML syntax works (class, state, package, loops, swimlanes …).
  순서 그림은 내장 배치를 씁니다(모양이 같고 글자 간격을 맞춰 둠). 나머지는 모두 PlantUML 로 보내 PlantUML 문법을 다 쓸 수 있습니다.
- PlantUML is found by `PLANTUML_JAR` → `PLANTUML_HOME/plantuml.jar` → `%LOCALAPPDATA%/Programs/PlantUML/plantuml.jar` → `/usr/share/plantuml/plantuml.jar`, `/usr/share/java/plantuml.jar` (Linux packages) → `/opt/homebrew` or `/usr/local` `opt/plantuml/libexec/plantuml.jar` (macOS Homebrew); Java by `JAVA` → `jre/` next to the jar → `JAVA_HOME` → `java` on PATH; then a `plantuml` command on PATH (old versions that exit non-zero on `-version`, such as Debian's 1.2020, are accepted). Graphviz: `GRAPHVIZ_DOT` (Windows default path is tried).
  PlantUML · Java · Graphviz 를 위 순서로 찾습니다.
- If PlantUML is missing or reports an error, the built-in layout is used and the report says why (with the PlantUML error line). The first report line shows the version and which layout ran (`combo-diagram 0.6.0 · layout: plantuml`).
  PlantUML 이 없거나 오류를 내면 내장 배치로 그리고 보고에 까닭(오류 줄 번호)을 적습니다. 보고 첫 줄에 판 번호와 어떤 배치를 썼는지 나옵니다.
- The PlantUML SVG is kept as `<name>.plantuml.svg` next to the output. `title` becomes the slide title, not part of the picture. Colors given in the .puml (`#FBEAE5`, `<<#EEEEEE>>`) map to combo's accent / gray styles.
  PlantUML SVG 는 `<이름>.plantuml.svg` 로 남깁니다. `title` 은 그림이 아니라 슬라이드 제목이 됩니다. .puml 에 준 색은 combo 의 강조 · 회색 스타일로 옮깁니다.
- Nothing is sent outside the PC (PlantUML runs locally; online servers are not used). · PC 밖으로 아무것도 보내지 않습니다(온라인 서버를 쓰지 않음).

**Use · 쓰는 법**
```
java -jar plantuml.jar -tsvg -charset UTF-8 a.puml          # PlantUML → a.svg
node bin/cli.js a.svg --out DIR --pptx slides.pptx          # combo-diagram → editable pptx
```
MCP: `render_diagram` with `files: ["/abs/a.svg"]` or `diagrams: [{name, svg: "<svg…"}]`. · MCP 는 `files` 에 .svg 경로를 주거나 `diagrams` 항목에 `svg` 글을 줍니다.

The report lists `approximation:` lines — hollow arrowheads (inheritance, aggregation) are filled in PowerPoint, ERD crow's-foot ends are not kept, and lines that make a round trip or loop keep the PlantUML path instead of a glued connector. Low fill means PlantUML made a tall or wide layout: add `left to right direction` (or remove it) and export again.
보고의 `approximation:` 줄은 근사한 것입니다 — 속 빈 화살촉(상속 · 집합)은 PowerPoint 에서 채워진 촉, ERD 까마귀발 끝은 빠짐, 왕복 · 반복 선은 붙는 연결선 대신 PlantUML 경로. fill 이 낮으면 PlantUML 배치가 길쭉한 것이니 `left to right direction` 을 넣거나 빼고 다시 내보냅니다.

**Install PlantUML · PlantUML 설치** (official: [plantuml.com/starting](https://plantuml.com/starting), [download](https://plantuml.com/download))
1. Java 11 or newer · Java 11 이상 — Windows: `winget install EclipseAdoptium.Temurin.21.JRE` · macOS: `brew install --cask temurin` · Ubuntu: `sudo apt install default-jre`. Check · 확인: `java -version`.
2. `plantuml.jar` from [GitHub releases](https://github.com/plantuml/plantuml/releases/latest) (e.g. `plantuml-1.2026.10.jar`, save as `plantuml.jar`). · GitHub 릴리스에서 받아 `plantuml.jar` 로 저장합니다.
3. Graphviz — needed for use case, class, component, deployment, state and object diagrams; not for activity, sequence, mindmap. Windows: PlantUML includes a minimal `dot` (since 1.2020.21) — or `winget install Graphviz.Graphviz`. macOS: `brew install graphviz` · Ubuntu: `sudo apt install graphviz`. Check · 확인: `java -jar plantuml.jar -testdot`.
   Graphviz 는 유스케이스 · class · 구성 · 배치 · 상태 · 객체 그림에만 필요하고 활동 · 순서 · 마인드맵에는 필요 없습니다.
4. Test · 시험: `java -jar plantuml.jar -tsvg -charset UTF-8 a.puml` writes `a.svg` next to `a.puml` (exit code 0; a syntax error gives exit code 200 and the line number). For Korean text add `skinparam defaultFontName "Malgun Gothic"` (or another installed font) to the .puml.
   `a.svg` 가 생기고 종료 코드 0 이면 정상, 문법이 틀리면 200 과 줄 번호가 나옵니다. 한글은 .puml 에 `skinparam defaultFontName "Malgun Gothic"`(설치된 글꼴)을 넣습니다.
- Docker instead of Java · Java 대신 Docker: `docker run -d -p 127.0.0.1:8080:8080 plantuml/plantuml-server:jetty` and open http://127.0.0.1:8080 to export SVG.

## Previous version · 이전 판 (Python skill)

The earlier Claude Code skill (Python + Graphviz + python-pptx) is kept on branch [`python`](https://github.com/majoongcheon/combo-diagram/tree/python):
이전 Claude Code 스킬 판(Python · Graphviz · python-pptx)은 브랜치 `python` 에 남겨 두었습니다:

| Tag · 태그 | What it is · 내용 |
|---|---|
| [`v0.2-python`](https://github.com/majoongcheon/combo-diagram/tree/v0.2-python) (= branch `python`) | Same SVG and pptx as the Node edition v0.2.0 for the same input; uses this PC's default font, no bundled font files. PlantUML layout · SVG input, deck palette and deck insert (v0.3.0 and later) are main only. · Node 판 v0.2.0 과 같은 입력이면 같은 SVG · pptx. 글꼴은 이 PC 기본 글꼴(글꼴 파일 없음). PlantUML 배치 · SVG 입력 · 덱 색표 · 덱에 넣기(v0.3.0 이후)는 main 에만 있음 |
| [`v0.1-python`](https://github.com/majoongcheon/combo-diagram/tree/v0.1-python) | First public skill, Noto Sans KR bundled · 처음 공개한 스킬, Noto Sans KR 포함 |

```
git clone -b python https://github.com/majoongcheon/combo-diagram.git ~/.claude/skills/combo-diagram
```

## Use as a Claude Code skill · 스킬로 쓰기 (optional · 선택)

[SKILL.md](SKILL.md) is a short skill that tells Claude when to use the MCP tools (and the CLI if MCP is not connected). Copy it to `~/.claude/skills/combo-diagram/SKILL.md`.
[SKILL.md](SKILL.md) 는 언제 MCP 도구를 쓰는지(연결이 없으면 CLI) 알려 주는 짧은 스킬입니다. `~/.claude/skills/combo-diagram/SKILL.md` 로 복사해 씁니다.

## Tested · 시험한 것 (2026-12-19)

- v0.4.0 `--layout plantuml` (PlantUML 1.2026.10, Windows 11): the 6 examples — 4 laid out by PlantUML, 2 sequence by built-in; missing PlantUML → built-in with a report line; PlantUML syntax error → built-in with the error line; default (`builtin`) output byte-identical to v0.3.0 for 20 inputs (71 files).
  v0.4.0 `--layout plantuml`: 예제 6개(PlantUML 배치 4 · 순서 그림 내장 2), PlantUML 없음 → 내장 배치 + 보고, 문법 오류 → 내장 배치 + 오류 줄, 기본값 출력은 v0.3.0 과 20개 입력(71 파일) 바이트 동일.
- Windows 11, Node.js 26: examples above, MCP over stdio (initialize, tools/list, repeated tools/call), pptx opened with python-pptx and rendered with IeumOffice.
- PlantUML SVG input (PlantUML 1.2026.10): class, state, ERD, activity with swimlanes / while / fork, mindmap — boxes and glued lines counted against the .puml, pptx rendered with IeumOffice; existing .puml outputs byte-identical to v0.2.0.
- v0.5.0 `npm test` (test/smoke.mjs — report first line, files, pptx, PlantUML syntax error, palette spec_lock.md / JSON / broken file / reset between calls, Korean font, MCP):
  Windows 11 Node 26 (PlantUML 1.2026.10) · Docker `node:20-bookworm-slim` (no PlantUML, no fonts: builtin and missing) · `node:22-bookworm-slim` + Debian `plantuml` 1.2020 + `fonts-noto-cjk` (PlantUML layout, Noto Sans CJK KR chosen) · `node:18` stops with the Node 20 message. Default output on Windows byte-identical to v0.4.1 (6 examples, builtin and plantuml). macOS · Linux · Windows × Node 20 · 22 also run in GitHub Actions (`.github/workflows/test.yml`).
- v0.6.0 deck insert (`npm test` builds a new 2-slide test deck — a structured slide with a layout placeholder and a flat slide with a `diagram:flow` shape): only the two slide xml files change, masters / layouts / theme byte-identical, every connector points at a shape on its slide, no duplicate ids, the group stays inside the slot, the input deck is not overwritten; the checker also catches a broken connector. Also put into a slide-master structured export (slot `primary-exhibit`) and rendered with IeumOffice. Windows 11 Node 26 and Docker `node:20-bookworm-slim`. Default output (no `deck`) identical to v0.5.0 inside the pptx (zip time stamps differ, as before).
  v0.6.0 덱에 넣기: 새로 만든 시험 덱(structured 쪽 · flat 쪽)에 넣어 바뀐 파일은 두 쪽 xml 뿐, 마스터 · 레이아웃 · 테마 바이트 동일, 연결선이 같은 쪽 도형을 가리킴, id 겹침 없음, 자리 안에 들어감, 원본 덱을 덮어쓰지 않음.
- Not yet tested: opening in PowerPoint itself, Claude Desktop. · 아직 시험하지 않음: PowerPoint 에서 직접 열기 · Claude Desktop.

## Credits · 출처

- Colors and box style follow [diagram-design](https://github.com/cathrynlavery/diagram-design) (MIT, Cathryn Lavery).
- Layout: [Graphviz](https://graphviz.org) via [@hpcc-js/wasm-graphviz](https://github.com/hpcc-systems/hpcc-js-wasm) · PNG: [resvg](https://github.com/linebender/resvg) via @resvg/resvg-wasm · zip: [fflate](https://github.com/101arrowz/fflate).
- License: MIT ([LICENSE](LICENSE)).
