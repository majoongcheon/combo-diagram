---
name: combo-diagram
description: Draw use case, sequence, architecture or decision-flow diagrams as editable PowerPoint slides (plus SVG/PNG) from PlantUML text. Use when the user asks for a diagram, UML, flowchart or architecture picture. 유스케이스 · 순서 · 구성 · 판정 그림을 고칠 수 있는 pptx 로 그릴 때 쓴다.
---

# combo-diagram

1. Write each diagram as PlantUML text. Take every arrow's direction, sender and receiver from the source (code, document, earlier figure); add nothing that is not there. Read `diagram_guide` once if unsure of the syntax.
2. Call the MCP tool `render_diagram` with `diagrams: [{name, puml}]` (slide order), an absolute `out_dir`, and `header` if the user named a project. If the MCP server is not connected, run `node <repo>/bin/cli.js a.puml ... --out DIR --pptx FILE`.
3. Read the report. Fix every warning by editing the PlantUML (change direction, shorten text, split the diagram, or `size: "grow"`) and render again.
4. The report's first line shows the version and layout (`combo-diagram <version> · layout: …`). If it says `layout: plantuml`, PlantUML on this PC lays out the diagrams (full PlantUML syntax; fix "PlantUML layout failed" lines first). To choose per call, pass `layout: "plantuml"` or `"builtin"`.
5. If the report lists ignored lines that cannot be rewritten (class, state, ERD, mindmap, activity loops or swimlanes), draw that diagram with PlantUML (`java -jar plantuml.jar -tsvg -charset UTF-8 a.puml`) and pass the SVG (`files: ["/abs/a.svg"]`) instead; the PlantUML layout is kept as editable shapes. SVG files from Graphviz, Mermaid, draw.io (exported with a copy of the diagram) and SVG that carries `abc:diagram` data work the same way. SVG exported by Visual Paradigm Desktop has no relation data: it is only guessed. If the report says `guessed:` or `picture:`, compare the PNG with the original and tell the user.
6. If the user has a slide deck made with slide-master (or a color table), pass `palette: "/abs/spec_lock.md"` (or a `.json`) so the diagram uses the deck colors; the report says how many colors were taken.
7. To put a diagram into an existing deck, pass `deck: "/abs/in.pptx"` and give each diagram `slide` and `slot` (a shape name, `diagram:<name>`, a slide-master slot id such as `primary-exhibit`, or a placeholder idx). The diagram is fitted to that shape; the report gives the text size and lists the shape names if the slot is not found. Pass `palette` too so colors and font match the deck.
8. Open one PNG to confirm arrow directions, then give the user the pptx path. Mention that colors are guessed from words and can be changed in the .puml or in PowerPoint.
