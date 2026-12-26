# combo-diagram

**English** | [한국어](README.ko.md)

PlantUML-style text → **editable PowerPoint diagrams** (plus SVG / PNG), as an **MCP server** for AI assistants and a CLI.

| Use case | Architecture |
|---|---|
| ![use case](examples/output/usecase_overview.png) | ![architecture](examples/output/arch.png) |
| **Sequence** | **Decision flow** |
| ![sequence](examples/output/seq_order.png) | ![decision](examples/output/gate.png) |

## Quick start

You do not need to know the syntax: after [connecting](#connect-to-your-ai-mcp), ask your AI assistant in plain words.

- "Draw a **sequence diagram** on a slide: the customer orders, the order API gets approval from the payment service and saves to the DB."
- "Draw a **use case diagram** of what customers, sellers and admins do in a shop. The payment service is an external system."
- "Draw the **decision flow** before a release: tests pass → admin approves → deploy. Make the rejected paths gray."

After checking the picture, ask for changes the same way:
- too tall or too wide: "make it horizontal" (`left to right direction`), "split it into two slides", "enlarge the slide" (`size: grow`)
- "use the accent color for this box", "this arrow points the wrong way" — the AI edits the text and renders again.

Fonts: the pptx stores only the font name. If text looks wrong on another PC, change it once in PowerPoint (Design › Fonts); on Linux install a Korean font such as Noto Sans KR ([Fonts](#fonts)).

[docs/reviews](docs/reviews/general-user-ux-evaluation-20261219.md) has a review by Pickle (피클), an AI reviewer, of the v0.4.0 documents, written from the viewpoint of students and office workers (in Korean; nothing was installed or run).

## What you get

- **Editable slides** — every box is a PowerPoint shape and arrows are connectors glued to the boxes, so moving a box keeps its arrows. Text uses the theme font (Design › Fonts changes all of it) and shrinks to fit when edited.
- **Automatic layout** — sequence diagrams are spaced by text length; other diagrams are laid out by Graphviz (bundled as WebAssembly, nothing else to install).
- **Self-check report** — each render returns fill ratio, small text, overflow, label overlap and ignored syntax, so an AI can fix the text and render again without looking at images.
- **Small install** — Node.js 20+ and about 5.5 MB of packages. Uses this PC's default UI font; no font files are bundled.

## Install

Requires [Node.js](https://nodejs.org) 20 or later (Node 18 stops with a clear error). Java, PlantUML and Graphviz are not needed for the default layout; they are only for the optional [PlantUML layout](#plantuml-layout-and-svg-input).

**1) Release zip (recommended)**

Download `combo-diagram-v<version>.zip` from [Releases](https://github.com/majoongcheon/combo-diagram/releases) and extract it to a folder such as `C:\combo-diagram` or `~/combo-diagram`. It is ready to use: the dependencies are inside, so no Git, no `npm ci` and no further download. If the Releases page has no zip yet, use 2).

Check it in the extracted folder (writes the diagrams to `out/`; the last lines list the files and any warnings):

```
node bin/cli.js examples/usecase_overview.puml examples/seq_order.puml examples/arch.puml --out out --pptx out/test.pptx
```

`node test/bundle.mjs` runs the CLI and the MCP server once and should end with "all checks passed".

Check the download (optional). `SHA256SUMS.txt` is next to the zip on the Releases page:

```
Get-FileHash .\combo-diagram-v*.zip          # Windows PowerShell: compare with SHA256SUMS.txt (letter case does not matter)
shasum -a 256 -c SHA256SUMS.txt              # macOS, Linux
gh attestation verify <the zip> --repo majoongcheon/combo-diagram    # built by this repository's GitHub Actions
```

It is a zip, not an `.exe`: an unsigned `.exe` is flagged by Windows SmartScreen and macOS Gatekeeper, and the same zip runs on all three systems with the Node.js you already have.

**2) Git**

```
git clone --depth 1 https://github.com/majoongcheon/combo-diagram.git
cd combo-diagram
npm ci
```

`--depth 1` skips the history (older versions bundled font files). You can also download the ZIP from GitHub and run `npm ci` in the folder. Check it with the same command as in 1).

## Connect to your AI (MCP)

Replace `/path/to/combo-diagram` with the folder you extracted or cloned (Windows: `C:/Users/me/combo-diagram`).

**Claude Code**
```
claude mcp add --scope user combo-diagram -- node /path/to/combo-diagram/bin/mcp.js
```

No clone (needs Git; npx downloads and caches it):
```
claude mcp add --scope user combo-diagram -- npx -y -p github:majoongcheon/combo-diagram combo-diagram-mcp
```

**Claude Desktop** — Settings › Developer › Edit Config (`claude_desktop_config.json`), then restart:
```json
{ "mcpServers": { "combo-diagram": { "command": "node", "args": ["/path/to/combo-diagram/bin/mcp.js"] } } }
```
To lay out with PlantUML by default, add `"env": { "COMBO_LAYOUT": "plantuml" }` next to `"args"` (see [PlantUML layout](#plantuml-layout-and-svg-input)).

**Other MCP clients** (Cursor, VS Code, Codex, …) — add a stdio server with command `node` and argument `/path/to/combo-diagram/bin/mcp.js`.

Then ask, for example: *"Draw the order flow in this document as a sequence diagram and save the slides to C:/work/figs."*

| Tool | What it does |
|---|---|
| `render_diagram` | PlantUML text, .puml files or .svg files (PlantUML, Graphviz, Mermaid, draw.io, `abc:diagram` SVG) → SVG, PNG, one pptx (one slide per diagram) + check report |
| `diagram_guide` | Short syntax guide and drawing rules (read on demand) |

## CLI

```
node bin/cli.js a.puml|a.svg [b.puml ...] --out DIR [--pptx FILE] [--header TEXT]
  [--size fit|grow] [--min-pt 1.0] [--font NAME] [--font-file PATH]
  [--color rich|plain] [--splines auto|ortho|spline|polyline] [--lines connector|route] [--fold auto|off] [--layout builtin|plantuml] [--palette spec_lock.md|colors.json] [--no-png]
```

| Option | Meaning |
|---|---|
| `--size fit` (default) | Fit each diagram to a 16:9 slide |
| `--size grow` | Enlarge the slide so 1 px ≥ `--min-pt` pt (for big diagrams, e.g. [fit](examples/output/size/fit/big_admin.png) vs [grow](examples/output/size/grow/big_admin.png)) |
| `--color plain` | One color instead of role colors |
| `--lines route` | Keep Graphviz routes instead of glued connectors |
| `--fold auto` (default) | Fold a long one-line flow into rows (left to right) or columns (top to bottom) when its text would be under 7 pt. Cuts only where a single arrow passes, never through a zone. The report then has a `folded` line. Built-in layout only; not used with `--size grow`. `off` keeps one line |
| `--palette FILE` | Colors from a slide-master `spec_lock.md` or a `.json` ([below](#colors-from-your-deck)) |

## Syntax

See [src/guide.md](src/guide.md) (the same text the `diagram_guide` tool returns) and the [examples](examples/).

| Diagram | Detected when | Main lines |
|---|---|---|
| Sequence | `participant`, or a frame word such as `alt` / `opt` / `loop` | `A -> B : 1. text`, `A --> B` (reply), `A <-> B` (both ways), `alt / else / end` (also `opt`, `loop`, `par`, `group`, `critical`, `break`; the frame shows that word; an empty frame is drawn at the first participant, and a frame needs at least one participant), `note over A, B : text` |
| Use case, architecture | otherwise | `actor`, `usecase`, `rectangle`, `database`, `rectangle "zone" as Z { … }` (also `package`, `folder`, `frame`, `cloud`, `storage`, `card`, `artifact`, `file`, `stack`, `hexagon`, `process`, `action`, `node`, `component`, `database`; zones can be nested, and `A --> Z` ends on the zone border), `A ..> B : <<include>>`, `A <--> B` (both ends), `left to right direction` |
| Decision flow | `:text;` or `if (…)` | `:step;`, `if (question ?) then (no) … endif`, `:text; <<#EEEEEE>>` |

## Fonts

- Default: this PC's UI font (Windows message font such as Segoe UI or Malgun Gothic; fontconfig `sans-serif` on Linux; Helvetica on macOS). Box sizes are measured from that font file.
- Another font: `--font "Noto Sans KR"` (MCP: `font`). A font file that is not installed: `--font-file path.otf` (MCP: `font_file`).
- Linux / macOS: if the diagram has Korean and the default font has none (DejaVu Sans, Helvetica), an installed Korean font is used instead (fontconfig `sans-serif:lang=ko`, then Noto Sans CJK KR, Noto Sans KR, Apple SD Gothic Neo, NanumGothic …).
- If the font lacks some characters (e.g. Korean in Segoe UI), the report says so and the PNG uses another installed font for them.
- A pptx stores only the font name. If the recipient lacks it, PowerPoint substitutes; change it once with Design › Fonts.
- No Korean font installed at all (mostly Linux)? Install any font from the list above, for example [Noto Sans KR](https://fonts.google.com/noto/specimen/Noto+Sans+KR) or [Nanum Gothic](https://fonts.google.com/specimen/Nanum+Gothic) (free, SIL OFL). Install — Windows: right-click the .otf/.ttf › Install. macOS: double-click › Install Font. Linux: copy to `~/.local/share/fonts` and run `fc-cache -f`.

## Colors from your deck

*Since v0.5.0.* To match the slides around the diagrams, give a color table instead of the built-in colors. Accepted: a slide-master `spec_lock.md` (its `## colors` lines such as `- primary: #00143A`) or a `.json` of role colors.

| Setting | Where |
|---|---|
| `--palette path/spec_lock.md` | CLI |
| `palette: "/abs/spec_lock.md"` | MCP `render_diagram` |
| `COMBO_PALETTE=/abs/colors.json` | environment variable (MCP: `-e COMBO_PALETTE=…`) |

- SVG, PNG and pptx use the same colors; the pptx theme colors are set too, so PowerPoint's color picker offers them. Each call starts again from the built-in colors (the MCP server keeps running).
- The report says how many roles came from the table and which kept the built-in color, e.g. `palette: spec_lock.md (24 of 26 roles; default kept: ai_fill, ai_line)`. An unreadable file, bad JSON, unknown role or a value that is not `#RRGGBB` is reported and the built-in color is used.

| Role (JSON key) | From spec_lock.md (first found) | Used for |
|---|---|---|
| `ink` | text → primary | text, lines, box borders |
| `muted` | text_secondary | faint text |
| `soft` | text_secondary | external actor lines |
| `accent` | warn → orange_ink | accent box borders, red lines |
| `link` | accent | blue lines |
| `accent_fill` | warn_soft → orange_soft | accent box fill |
| `ext_fill` | secondary_bg | external actor fill |
| `zone_fill` / `zone_line` | secondary_bg / border | default zone |
| `grid` | border_strong | guide lines |
| `user_fill` / `user_line` | blue_soft / accent | people |
| `store_fill` / `store_line` | green_soft / green | data stores |
| `ai_fill` / `ai_line` | (none) | models, AI |
| `zone1_fill` / `zone1_line` … `zone4_fill` / `zone4_line` | blue_soft / blue_line, green_…, teal_…, orange_… | four zone colors |
| `decision_fill` / `decision_line` | orange_soft / orange_ink | decision diamonds |

JSON example: `{ "ink": "#00143A", "link": "#1457A8", "accent": "#C2410C", "user_fill": "#EEF3FA" }` — roles not given keep the built-in color.

## Put diagrams into your deck

*Since v0.6.0.* Give an existing pptx and say which slide and which shape each diagram goes to. The diagram is laid out for that shape's size (not shrunk afterwards) and put there as one group of editable shapes (see "Editing in PowerPoint" below for how it is built); connectors stay glued to the boxes. A new pptx is written; the input deck is not changed, and its masters, layouts, theme and other slides stay byte-identical.

| Setting | Where |
|---|---|
| `--deck in.pptx --place NAME=SLIDE:SLOT --pptx out.pptx` | CLI (`--place` once per file; for files with the same name, in file order) |
| `deck: "/abs/in.pptx"`, `diagrams: [{name, puml, slide, slot}]` (or `files` + `places: [{name, slide, slot}]`) | MCP `render_diagram` (output: `pptx`, default `<deck>-combo.pptx` in `out_dir`) |

The slot is found on the slide, in this order:
1. a shape whose name is exactly SLOT
2. a shape named `diagram:SLOT` (put a rectangle there in PowerPoint and rename it in the Selection Pane)
3. a slide-master structured slot: `SLOT-slot …` (e.g. `primary-exhibit` → `primary-exhibit-slot Proxy Content`)
4. a number: the placeholder idx

A placeholder with no size on the slide takes the size from its layout, then from the slide master. The slot shape is replaced (a hidden one is kept). If nothing matches, the report lists the shape names on that slide.

- Font: `font` option → `font_family` in the palette's `spec_lock.md` → the deck's theme body font → this PC's default. The text names that font so widths match what was measured.
- Text size: if `spec_lock.md` has `## typography` lines `diagram_xs` … `diagram_xxl` (pt), the largest is the upper limit and the smallest is the lower limit for the warning (otherwise 7 pt); sub text, card rows and tags count too. The report gives the size per diagram, e.g. `deck: [flow] slide 2 'diagram:flow' (replaced), 5.12 x 4.80 in, text 8.1-10.4 pt - OK`.
- In deck mode the 16:9 slide checks (low fill, small text on the stand-alone slide) are skipped.
- If the deck cannot be opened or the output is the input deck (also in another letter case on Windows and macOS), nothing is written and the report ends with the fix line, not "All checks passed".
- Colors: give `palette` ([above](#colors-from-your-deck)) so the diagram uses the deck colors.

### Editing in PowerPoint

*Since v0.8.0.* Each diagram is one outer group, and inside it every box is a unit group (the box, its rows, its `DB` tag and the cardinalities on its side). A box with no such texts is a single shape.
- Select the outer group to move the whole diagram or change the font and text size at once.
- To move a box, **ungroup once** first. Then a dragged box takes its texts and glued lines along. If you drag inside the outer group without ungrouping, only a single shape moves.
- Text in the middle of a line and zone names are separate texts, so they do not follow.
- **SVG input, a box with several lines on one side**: it is a group of an invisible base (`Anchor …`, a shape with extra connection points) and the visible box. Lines are glued to the base, so move the group. Dragging only the box inside the group leaves it apart from its lines (`Ctrl+Z`). A zone with a line glued to it is the same kind of group in the PlantUML layout.
- **Pie charts** (SVG input): slices are PowerPoint pie shapes, so you can drag their angles. The percentage texts are separate and are edited by hand.

## PlantUML layout and SVG input

combo-diagram lays out only sequence, use case / architecture and simple decision diagrams. For other diagram types (class, state, ERD, mindmap, activity …), let **PlantUML** do the layout, export an SVG, and give that SVG to combo-diagram: the PlantUML positions are kept and redrawn in the combo style as editable PowerPoint shapes with glued connectors.

### Why this way

| | combo-diagram | PlantUML |
|---|---|---|
| Syntax | A small subset (`src/parse.js`): 12 declaration words, 12 more for zones, `A -> B` arrows, `alt / opt / note over`, `:step;` and `if / else / endif` | A full parser per diagram type (class, state, ERD, activity, mindmap, gantt, salt, …) |
| Layout | Two methods: text-width spacing for sequence, and Graphviz for everything else as plain boxes and arrows | A layout per type: class compartments and nested states on top of Graphviz, a dedicated activity engine (loop-back lines, swimlane columns, fork / join bars), mindmap and gantt engines |
| Output | Editable PowerPoint shapes, glued connectors, role colors, check report | Image only (SVG / PNG); boxes cannot be edited in PowerPoint |

So each does the part it is good at: **PlantUML lays out, combo-diagram turns the result into editable, styled, checked slides.**

- Adding these diagram types to combo-diagram directly would differ in cost: a `cloud` box without `{}`, reverse arrows are small syntax additions; class compartments need a new box shape; activity loops, swimlanes and fork need a new layout engine — rebuilding PlantUML. Reading PlantUML's SVG reuses that work instead.
- combo-diagram stays install-free (Node only). PlantUML needs Java (~150 MB with a JRE); only people who need these diagram types install it.
- The SVG can come from any PC (or a colleague): the PC that makes slides needs no Java. Nothing is sent to a server — use a local PlantUML, not the public online server, for private diagrams.
- PlantUML SVG marks boxes (`entity`) and arrows (`link`, with both end boxes) for class, state, ERD, use case and component diagrams, so arrows become glued connectors. Activity and mindmap SVGs have no such marks; boxes are recognised by shape and line ends are matched to box edges.

### What combo-diagram checks

The same for .puml and SVG input:
- low fill (< 0.55 of the slide area), small text (< 7 pt on the slide), text overflow (text wider than its box, measured from the font file), tag overlap, label overlap, label on a box, lines kept as free paths, ignored lines (unsupported syntax, or `end` / `else` without a frame), frames without `end`, frames without any participant, zones without `}`, empty zones, zones in a sequence diagram, groups and arrows that are not drawn, glyphs missing in the font, `approximation`, `guessed`, `picture` (SVG input).
- Not checked: whether arrows and content match your source, and whether word-based colors are right — open the PNG once and compare with the source.

### Design with PlantUML first (setting)

*Since v0.4.0.* PlantUML places related boxes better (relations, groups, loops), so people who have it installed can make it the default: combo-diagram sends each .puml to PlantUML on the same PC, then redraws PlantUML's layout as editable shapes. Without PlantUML nothing changes.

| Setting | Where |
|---|---|
| `COMBO_LAYOUT=plantuml` | environment variable (MCP: `claude mcp add combo-diagram -s user -e COMBO_LAYOUT=plantuml -- node /path/to/combo-diagram/bin/mcp.js`) |
| `--layout plantuml` | CLI, one run |
| `layout: "plantuml"` | MCP `render_diagram`, one call |

- Default stays `builtin`.
- Sequence diagrams keep the built-in layout (same look, tuned text spacing). Every other diagram goes to PlantUML, so any PlantUML syntax works (class, state, package, loops, swimlanes …).
- PlantUML is found by `PLANTUML_JAR` → `PLANTUML_HOME/plantuml.jar` → `%LOCALAPPDATA%/Programs/PlantUML/plantuml.jar` → `/usr/share/plantuml/plantuml.jar`, `/usr/share/java/plantuml.jar` (Linux packages) → `/opt/homebrew` or `/usr/local` `opt/plantuml/libexec/plantuml.jar` (macOS Homebrew), then a `plantuml` command on PATH (old versions that exit non-zero on `-version`, such as Debian's 1.2020, are accepted).
- Java is found by `JAVA` → `jre/` next to the jar → `JAVA_HOME` → `java` on PATH. Graphviz: `GRAPHVIZ_DOT` (Windows default path is tried).
- If PlantUML is missing or reports an error, the built-in layout is used and the report says why (with the PlantUML error line). The first report line shows the version and which layout ran (`combo-diagram 0.9.2 · layout: plantuml`).
- The PlantUML SVG is kept as `<name>.plantuml.svg` next to the output. `title` becomes the slide title, not part of the picture. Colors given in the .puml (`#FBEAE5`, `<<#EEEEEE>>`) map to combo's styles.
- Nothing is sent outside the PC (PlantUML runs locally; online servers are not used).

### ERD

*Since v0.8.0.* With `entity "Bus stop\nstop" as stop { … }` the first line is drawn large and the second small. Marks before a field (`#`, `*`) and text such as `→ stop_id` are kept. Crow's feet in `stop ||--o{ arrival` become text at the line ends: `||` = 1, `|o` = 0..1, `o{` = N, `|{` = 1..N. Quantities written as `"1" -- "N"` are used as they are.

### Use an exported SVG

```
java -jar plantuml.jar -tsvg -charset UTF-8 a.puml          # PlantUML → a.svg
node bin/cli.js a.svg --out DIR --pptx slides.pptx          # combo-diagram → editable pptx
```
MCP: `render_diagram` with `files: ["/abs/a.svg"]` or `diagrams: [{name, svg: "<svg…"}]`.

The report lists `approximation:` lines — hollow arrowheads (inheritance, aggregation) are filled in PowerPoint, and lines that make a round trip or loop keep the PlantUML path instead of a glued connector. Low fill means PlantUML made a tall or wide layout: add `left to right direction` (or remove it) and export again.

### SVG from other tools

*Since v0.9.0.* SVG is a drawing format: it has no standard place for "this line connects A and B". Each tool writes that elsewhere, so combo-diagram reads each one in its own way and redraws all of them in the same style.

| SVG from | Where the relations are read | Notes |
|---|---|---|
| PlantUML | `data-entity-1/2` on the links | as before |
| Graphviz (`dot -Tsvg`) | `<title>a->b</title>` of each edge | |
| Mermaid (tested with 10.9, 11.17, 13.0) | edge ids / `data-ast` | flowchart, class, state, ERD. Sequence is guessed; pie charts become editable slices, legend and text; other charts become a picture, or are guessed when they look like boxes and lines |
| draw.io | the diagram source inside the SVG | export with **Include a copy of my diagram** on. First page only; icons are not kept |
| SVG with `abc:diagram` data | the `abc:diagram` data inside the SVG | |
| Visual Paradigm Desktop | nothing: the SVG holds shapes only | `guessed:`. Tested once (Community Edition 18.1, a use case diagram): only 1 of 3 lines was glued, the dashed «extend» arrow broke and the watermark text ended up inside a box |
| anything else | shapes only | `guessed:` in the report — compare the PNG with the original. If no boxes and lines are found, the SVG is placed as a `picture:` that cannot be edited as shapes |

The positions and line paths of the original are kept where the SVG has them. Lines that the source does not attach to a box are reported (draw.io / `abc:diagram` SVG ends within about 12 px of a box are glued by position).

#### Which SVG files can be drawn directly

**Boxes, lines and slices are read from the file itself**

- PlantUML (`-tsvg`), Graphviz (`dot -Tsvg`)
- Mermaid flowchart, class, state, ERD and pie
- draw.io: exported with **Include a copy of my diagram** on
- SVG that carries the `abc:diagram` data
- other tools: pie charts whose slices are drawn with arcs

**Anything else may not be read correctly.** It is guessed from shapes (`guessed:`) or placed as one image (`picture:`); names and line ends can be wrong or missing, so compare the PNG with your original.

- draw.io (or a tool that writes `abc:diagram`) exported without the diagram data (the `source missing:` line in the report says how to export again)
- pie charts drawn with Bezier curves, donut, bar, line and other charts
- tools we have no sample of and have not tested, such as Visio and Figma
- SVG exported by Visual Paradigm Desktop: tested once, relations are not read (see the table above). Its XML export and PNG images are not inputs
- SVG whose text was converted to outlines (paths): the words cannot be read

### Known limits and errors (for people and AI agents who fix this)

As of 2026-12-25. Before changing code, add a small SVG with hand-counted expectations to `test/smoke.mjs` and run `npm test`.

| What you see | Why | Code |
|---|---|---|
| `guessed:` — wrong names or line ends, text overflowing boxes | unknown tools (and Mermaid sequence diagrams) are read from shapes only | `guess` in `src/svg-import.js` |
| `picture:` — not editable as shapes; HTML text (`foreignObject`) is missing in PNG and pptx | no boxes and lines found | `fromSvg` |
| `source missing:` | draw.io (or a tool that writes `abc:diagram`) exported without its data. Detected by traces in the file, so some versions may go unnoticed | `missingSource` |
| draw.io / `abc:diagram` SVG pages after the first are missing; draw.io icons are missing | only boxes and lines of the first page are read | `drawio`, `ddbm` |
| lines cross each other | the original layout is kept | — |
| several lines meet at one point of a diamond or oval | extra connection points are added to rectangles and cards only | `finish` in `src/plantuml-svg.js` |
| a line is drawn as a path and does not follow its boxes | two or more lines between the same boxes, self loops, a glued connector would cross a box, or the source line is away from every box (draw.io / `abc:diagram` SVG glue ends within about 12 px) | `finish`, `connector` in `src/layout.js` |
| hollow arrowheads (inheritance, aggregation) are filled | PowerPoint line-end shapes | `src/pptx.js` |
| a pie chart is guessed or placed as a picture | drawn with Bezier curves, a donut, or mixed with other shapes | `pie`, `sector` |
| pie colors look stronger than the original | slice `opacity` is not carried over | `pie` |
| a color is missing or different | notations such as `hsl()` are not read; `color-mix()` is resolved for pictures and pies only | `color`, `plain` |

PlantUML SVG is left out of the extra connection points so its output does not change (`opt.ports`, `opt.generic`). SVG from Visio and Figma is untested (no samples).

### Install PlantUML

Only for the PlantUML layout or exported SVGs. Official: [plantuml.com/starting](https://plantuml.com/starting), [download](https://plantuml.com/download).

1. **Java** 11 or newer. Check: `java -version`.
   - Windows: `winget install EclipseAdoptium.Temurin.21.JRE`
   - macOS: `brew install --cask temurin`
   - Ubuntu: `sudo apt install default-jre`
2. **PlantUML**: `plantuml.jar` from [GitHub releases](https://github.com/plantuml/plantuml/releases/latest) (e.g. `plantuml-1.2026.10.jar`, save as `plantuml.jar`).
   On macOS `brew install plantuml` also installs Java and Graphviz. The Ubuntu and Debian package (`apt install plantuml`) is an old version (1.2020).
3. **Graphviz** — for use case, class, component, deployment, state and object diagrams; not for activity, sequence, mindmap. Check: `java -jar plantuml.jar -testdot`.
   - Windows: nothing to do, PlantUML includes a minimal `dot` (or `winget install Graphviz.Graphviz`)
   - macOS: `brew install graphviz`
   - Ubuntu: `sudo apt install graphviz`
   - Required with the old 1.2020 package: without it PlantUML returns a "Cannot find Graphviz" picture instead of your diagram. 1.2026.10 also drew our use case, component and class tests without Graphviz, with slightly different positions.
4. **Test**: `java -jar plantuml.jar -tsvg -charset UTF-8 a.puml` writes `a.svg` next to `a.puml` (exit code 0; a syntax error gives exit code 200 and the line number). For Korean text add `skinparam defaultFontName "Malgun Gothic"` (or another installed font) to the .puml.

Docker instead of Java: `docker run -d -p 127.0.0.1:8080:8080 plantuml/plantuml-server:jetty` and open http://127.0.0.1:8080 to export SVG.

## Previous version (Python skill)

The earlier Claude Code skill (Python + Graphviz + python-pptx) is kept on branch [`python`](https://github.com/majoongcheon/combo-diagram/tree/python):

| Tag | What it is |
|---|---|
| [`v0.2-python`](https://github.com/majoongcheon/combo-diagram/tree/v0.2-python) (= branch `python`) | Same SVG and pptx as the Node edition v0.2.0 for the same input; uses this PC's default font, no bundled font files. PlantUML layout, SVG input, deck palette and deck insert (v0.3.0 and later) are main only. |
| [`v0.1-python`](https://github.com/majoongcheon/combo-diagram/tree/v0.1-python) | First public skill, Noto Sans KR bundled |

```
git clone -b python https://github.com/majoongcheon/combo-diagram.git ~/.claude/skills/combo-diagram
```

## Use as a Claude Code skill (optional)

[SKILL.md](SKILL.md) is a short skill that tells Claude when to use the MCP tools (and the CLI if MCP is not connected). Copy it to `~/.claude/skills/combo-diagram/SKILL.md`.

## Tested

Every pull request runs `npm test` on Linux and Windows with Node 20 and 22 (`.github/workflows/test.yml`). macOS passed on GitHub's runners up to v0.9.1 and is not checked for each release after that (`.github/workflows/macos.yml` is run by hand). If something goes wrong on macOS, please open an issue.

- **v0.9.2** (2026-12-26): 7 defects fixed. `package`, `folder`, `cloud` … `{ }` inside a zone are zones of their own instead of closing the outer one; `note over` a participant that was not declared draws it; zones in a sequence diagram and zones without `}` are reported by name; sequence frames without any participant are reported instead of giving a drawing with NaN, and empty frames are drawn; in the PlantUML layout and PlantUML SVG input, arrows to and from a zone keep their arrowhead, end on the zone border and are glued to it (an arrow whose label would be left behind keeps the PlantUML path and is not glued; the report says so); an arrow with heads at both ends (`A <--> B`) keeps both, where the built-in layout dropped the line and the PlantUML layout and SVG input kept one head. Each has a test that failed before the fix. `npm test` on Windows 11 Node 26 and in Linux containers with Node 20 and 22, each with the built-in layout, with PlantUML missing and with PlantUML; the six example SVGs are byte-identical to v0.9.1. PlantUML 1.2020 (Debian) writes no zone and arrow marks in its SVG, so zone borders and arrows to zones are not recognised there. A generated pptx was opened in PowerPoint: after moving boxes and saving, glued lines followed and arrowheads at both ends were kept.
- **v0.9.1** (2026-12-26): 14 defects fixed: originals and same-name results are no longer overwritten, zones can be nested and arrows can end on a zone, sequence frames show their own word, and wrong input is reported instead of stopping or passing as OK. Each has a test that failed before the fix. `npm test` on Windows 11 Node 26 and in Linux containers with Node 20 and 22, each with the built-in layout, with PlantUML missing and with PlantUML; the six example SVGs are byte-identical to v0.9.0. A generated pptx was opened in PowerPoint and the drawings looked right.
- **v0.9.0** SVG from other tools (2026-12-25): `npm test` on Windows 11 Node 26 and in a Linux container with Node 22. 38 sample SVGs from Graphviz, Mermaid (10.9, 11.17, 13.0), draw.io and `abc:diagram` SVG; 25 PlantUML sources in the built-in layout are identical to v0.8.0 and 14 of 16 SVG inputs are identical (the other 2 differ only in drawing order). Opened in PowerPoint: boxes move with their lines, also after ungrouping once, lines can be re-attached to the added connection points, and pie angles can be edited.
- **v0.9.0** compartment boxes and sequence diagrams (2026-12-25): in SVG / PlantUML-layout input, boxes with rows (class, ERD, state, object) are now colored in the title compartment only, and lifelines of `abc:diagram` sequence diagrams get a name box at the bottom too. Of 59 sample inputs, 14 (those two kinds) render differently from before.
- **v0.8.0** (2026-12-23): pptx diagrams are one outer group holding one unit group per box, and ERDs keep cardinalities, key marks and two-line names. Cardinalities checked against the source of a test ERD, and real diagrams compared with v0.7.0. A generated pptx (three ERDs, one architecture diagram) was opened in PowerPoint: after ungrouping once, a dragged box took its texts and lines along.
- **v0.7.0** (2026-12-23): folds long flows, and fixes decision arrows that started away from the diamond and `yes` branches drawn to the side in Korean diagrams. 106 real diagrams compared with v0.6.1: only folded diagrams and corrected line ends differ. Not opened in PowerPoint itself.
- **v0.6.1** (2026-12-23): "\n" in decision flows, use cases and labels is no longer printed as characters or dropped, and a fill color given in the .puml is honored (red / orange / yellow = accent, white, gray, blue, green and purple = that color) in both layouts. 81 real diagrams were compared with v0.6.0: only those using "\n" or such colors changed. Also run after installing Java, PlantUML and Graphviz as above on clean Linux containers.
- **v0.6.0** deck insert: a new 2-slide test deck (a structured slide with a layout placeholder and a flat slide with a `diagram:flow` shape). Only the two slide xml files change; masters, layouts and theme are byte-identical; every connector points at a shape on its slide; no duplicate ids; the group stays inside the slot; the input deck is not overwritten. Also put into a slide-master structured export (slot `primary-exhibit`) and rendered with IeumOffice. Output without `deck` is identical to v0.5.0 inside the pptx (zip time stamps differ).
- **v0.5.0**: Windows 11 Node 26 (PlantUML 1.2026.10); Docker `node:20-bookworm-slim` (no PlantUML, no fonts); `node:22-bookworm-slim` + Debian `plantuml` 1.2020 + `fonts-noto-cjk` (Noto Sans CJK KR chosen); `node:18` stops with the Node 20 message. Default output on Windows byte-identical to v0.4.1 (6 examples, both layouts).
- **v0.4.0** `--layout plantuml` (PlantUML 1.2026.10, Windows 11): 6 examples (4 by PlantUML, 2 sequence by built-in); missing PlantUML and a syntax error both fall back to the built-in layout with a report line; default output byte-identical to v0.3.0 for 20 inputs (71 files).
- **PlantUML SVG input** (1.2026.10): class, state, ERD, activity with swimlanes / while / fork, mindmap — boxes and glued lines counted against the .puml, pptx rendered with IeumOffice.
- **MCP over stdio** (Windows 11, Node 26): initialize, tools/list, repeated tools/call; pptx opened with python-pptx.
- **Not yet tested**: Claude Desktop, PowerPoint for macOS.

## Credits

- Colors and box style follow [diagram-design](https://github.com/cathrynlavery/diagram-design) (MIT, Cathryn Lavery).
- Layout: [Graphviz](https://graphviz.org) via [@hpcc-js/wasm-graphviz](https://github.com/hpcc-systems/hpcc-js-wasm). PNG: [resvg](https://github.com/linebender/resvg) via @resvg/resvg-wasm. Zip: [fflate](https://github.com/101arrowz/fflate).
- License: MIT ([LICENSE](LICENSE)).
