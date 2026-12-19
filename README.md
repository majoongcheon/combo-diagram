# combo-diagram

PlantUML-style text → **editable PowerPoint diagrams** (plus SVG / PNG), as an **MCP server** for AI assistants and a CLI.
PlantUML 문법으로 내용만 쓰면 배치는 자동으로 하고, **PowerPoint 에서 고칠 수 있는 도형 pptx** 와 SVG · PNG 를 만듭니다. AI 도우미가 쓰는 **MCP 서버**와 명령줄(CLI)로 씁니다.

| Use case · 유스케이스 | Architecture · 구성 |
|---|---|
| ![use case](examples/output/usecase_overview.png) | ![architecture](examples/output/arch.png) |
| **Sequence · 순서** | **Decision flow · 판정** |
| ![sequence](examples/output/seq_order.png) | ![decision](examples/output/gate.png) |

## What you get · 특징

- **Editable slides** — every box is a PowerPoint shape and arrows are connectors glued to the boxes, so moving a box keeps its arrows. Text uses the theme font (Design › Fonts changes all of it) and shrinks to fit when edited.
  **고칠 수 있는 슬라이드** — 상자는 PowerPoint 도형, 화살표는 상자에 붙은 연결선이라 상자를 옮기면 선이 따라옵니다. 글은 테마 글꼴(디자인 › 글꼴로 한 번에 바꿈)이고, 고쳐서 길어지면 상자에 맞게 줄어듭니다.
- **Automatic layout** — sequence diagrams are spaced by text length; other diagrams are laid out by Graphviz (bundled as WebAssembly, nothing else to install).
  **자동 배치** — 순서 그림은 글 길이로 간격을 정하고, 나머지는 Graphviz(WebAssembly 로 함께 들어 있어 따로 설치하지 않음)가 배치합니다.
- **Self-check report** — each render returns fill ratio, small text, overflow, label overlap and ignored syntax, so an AI can fix the text and render again without looking at images.
  **스스로 검사** — 그릴 때마다 채움 비율 · 작은 글자 · 넘침 · 글 겹침 · 무시한 문법을 글로 돌려줘, AI 가 그림을 보지 않고도 고쳐 다시 그립니다.
- **Small install** — Node.js 18+ and about 5.5 MB of packages. Uses this PC's default UI font; no font files are bundled.
  **가벼운 설치** — Node.js 18 이상과 패키지 약 5.5MB. 글꼴은 이 PC 의 기본 글꼴을 쓰고, 글꼴 파일을 함께 넣지 않습니다.

## Install · 설치

Requires [Node.js](https://nodejs.org) 18 or later. · [Node.js](https://nodejs.org) 18 이상이 필요합니다.

```
git clone --depth 1 https://github.com/majoongcheon/combo-diagram.git
cd combo-diagram
npm ci
```

`--depth 1` skips the history (older versions bundled font files). You can also download the ZIP from GitHub and run `npm ci` in the folder.
`--depth 1` 은 이력을 받지 않습니다(옛 판은 글꼴 파일을 담고 있었음). GitHub 에서 ZIP 으로 받아 그 폴더에서 `npm ci` 를 해도 됩니다.

Check · 확인 (writes 5 diagrams to `out/` · `out/` 에 그림 5개):

```
node bin/cli.js examples/usecase_overview.puml examples/seq_order.puml examples/arch.puml --out out --pptx out/test.pptx
```

The last lines list the files and any warnings. · 마지막 줄에 만든 파일과 경고가 나옵니다.

## Connect to your AI · AI 에 연결 (MCP)

Replace `/path/to/combo-diagram` with the folder you cloned (Windows: `C:/Users/me/combo-diagram`).
`/path/to/combo-diagram` 은 받은 폴더 경로로 바꿉니다(Windows 예: `C:/Users/me/combo-diagram`).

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

**Other MCP clients** (Cursor, VS Code, Codex, …) — add a stdio server with command `node` and argument `/path/to/combo-diagram/bin/mcp.js`.
**다른 MCP 프로그램** — stdio 서버로 명령 `node`, 인자 `/path/to/combo-diagram/bin/mcp.js` 를 등록합니다.

Then ask, for example: *"Draw the order flow in this document as a sequence diagram and save the slides to C:/work/figs."*
그다음 이렇게 부탁합니다: *"이 문서의 주문 흐름을 순서 그림으로 그려서 C:/work/figs 에 슬라이드로 저장해줘."*

Tools · 도구:

| Tool | What it does · 하는 일 |
|---|---|
| `render_diagram` | PlantUML text or .puml files → SVG, PNG, one pptx (one slide per diagram) + check report · 그림 그리기와 검사 보고 |
| `diagram_guide` | Short syntax guide and drawing rules (read on demand) · 문법과 그리기 규칙 (필요할 때만 읽음) |

## CLI · 명령줄

```
node bin/cli.js a.puml [b.puml ...] --out DIR [--pptx FILE] [--header TEXT]
  [--size fit|grow] [--min-pt 1.0] [--font NAME] [--font-file PATH]
  [--color rich|plain] [--splines auto|ortho|spline|polyline] [--lines connector|route] [--no-png]
```

| Option | Meaning · 뜻 |
|---|---|
| `--size fit` (default) | Fit each diagram to a 16:9 slide · 슬라이드에 맞춰 줄임 |
| `--size grow` | Enlarge the slide so 1 px ≥ `--min-pt` pt (for big diagrams, e.g. [fit](examples/output/size/fit/big_admin.png) vs [grow](examples/output/size/grow/big_admin.png)) · 큰 그림은 슬라이드를 키움 |
| `--color plain` | One color instead of role colors · 역할별 색 대신 단색 |
| `--lines route` | Keep Graphviz routes instead of glued connectors · 붙는 연결선 대신 Graphviz 경로 |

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
- If the font lacks some characters (e.g. Korean in Segoe UI), the report says so and the PNG uses another installed font for them.
  글꼴에 없는 글자(예: Segoe UI 의 한글)가 있으면 보고에 나오고, PNG 는 그 글자만 다른 설치된 글꼴로 그립니다.
- A pptx stores only the font name. If the recipient lacks it, PowerPoint substitutes; change it once with Design › Fonts.
  pptx 에는 글꼴 이름만 들어갑니다. 받는 PC 에 없으면 PowerPoint 가 다른 글꼴로 보여 주며, 디자인 › 글꼴에서 한 번에 바꿀 수 있습니다.
- Need a free font that covers Korean / CJK? · 한글을 담은 무료 글꼴이 필요하면: [Noto Sans KR](https://fonts.google.com/noto/specimen/Noto+Sans+KR) (SIL OFL). Install — Windows: right-click the .otf/.ttf › Install · macOS: double-click › Install Font · Linux: copy to `~/.local/share/fonts` and run `fc-cache -f`.
  설치 — Windows: 글꼴 파일 오른쪽 클릭 › 설치 · macOS: 두 번 눌러 › 서체 설치 · Linux: `~/.local/share/fonts` 에 복사 후 `fc-cache -f`.

## Previous version · 이전 판 (Python skill)

The earlier Claude Code skill (Python + Graphviz + python-pptx, Noto Sans KR bundled) is kept as tag [`v0.1-python`](https://github.com/majoongcheon/combo-diagram/tree/v0.1-python) and branch [`python`](https://github.com/majoongcheon/combo-diagram/tree/python):
이전 Claude Code 스킬 판(Python · Graphviz · python-pptx, Noto Sans KR 포함)은 태그 `v0.1-python` 과 브랜치 `python` 에 남겨 두었습니다:

```
git clone -b python https://github.com/majoongcheon/combo-diagram.git ~/.claude/skills/combo-diagram
```

## Use as a Claude Code skill · 스킬로 쓰기 (optional · 선택)

[SKILL.md](SKILL.md) is a short skill that tells Claude when to use the MCP tools (and the CLI if MCP is not connected). Copy it to `~/.claude/skills/combo-diagram/SKILL.md`.
[SKILL.md](SKILL.md) 는 언제 MCP 도구를 쓰는지(연결이 없으면 CLI) 알려 주는 짧은 스킬입니다. `~/.claude/skills/combo-diagram/SKILL.md` 로 복사해 씁니다.

## Tested · 시험한 것 (2026-12-19)

- Windows 11, Node.js 26: examples above, MCP over stdio (initialize, tools/list, repeated tools/call), pptx opened with python-pptx and rendered with IeumOffice.
- Not yet tested: macOS, Linux, opening in PowerPoint itself, Claude Desktop. · 아직 시험하지 않음: macOS · Linux · PowerPoint 에서 직접 열기 · Claude Desktop.

## Credits · 출처

- Colors and box style follow [diagram-design](https://github.com/cathrynlavery/diagram-design) (MIT, Cathryn Lavery).
- Layout: [Graphviz](https://graphviz.org) via [@hpcc-js/wasm-graphviz](https://github.com/hpcc-systems/hpcc-js-wasm) · PNG: [resvg](https://github.com/linebender/resvg) via @resvg/resvg-wasm · zip: [fflate](https://github.com/101arrowz/fflate).
- License: MIT ([LICENSE](LICENSE)).
