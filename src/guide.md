# combo-diagram guide (PlantUML subset)
Write diagram content as PlantUML text; layout is automatic. One diagram per item; "title" becomes the slide title.

Sequence (any "participant", or a frame word such as alt/opt/loop):
  actor "Customer" as C
  participant "Order API\nmain service" as A #FBEAE5     (#red-ish color = accent; "\n" adds a subtitle)
  C -> A : 1. place order        ("1." becomes a circled number)
  A --> C : order id             (-- = reply, dashed)
  A -[#C2410C]> B : key call     (orange accent arrow; #2e5aa8 = blue)
  A -> A : self call
  A <-> B : both ways            (<--> = dashed)
  alt approved / else rejected / end ; opt ... end ; also loop, par, group, critical, break (the frame shows that word; a frame needs at least one participant)
  note over A, B : text      (a name not declared before becomes a participant)
  zones ({ }) are not drawn here: the report names them, what is in them is drawn

Text and color (all built-in diagrams):
  "\n" = new line: boxes and actions show the first line as title and the rest as a small subtitle; use cases, start and decisions show every line; arrow labels, notes and zone names stay on one line
  fill color: red / orange / yellow = accent, #FFFFFF = plain white, #EEEEEE = gray, blue / green / purple = that tint (color: "plain" keeps only accent and gray); no color = picked from the words in the name

Use case / architecture (no participant, no ":text;" lines):
  left to right direction
  actor "Seller" as S
  usecase "UC1 Search" as U1
  rectangle "Order API" as API #FBEAE5
  database "Orders DB" as DB
  rectangle "Cloud" as Z { ...nodes... }   (group / zone, also package / folder / frame / cloud / storage / card / artifact / file / stack / hexagon / process / action / node / component / database { }; zones can be nested; an empty zone is not drawn; S --> Z ends on the zone border, but not from a box inside Z)
  S --> U1 : label ;  U3 ..> U2 : <<include>>   (.. = dashed) ;  A <--> B   (arrowheads at both ends)

Decision flow (":text;" or "if (...)"):
  :New build ready;               (first action = rounded start)
  if (Tests pass ?) then (no)
    :Stop release; <<#EEEEEE>>    (gray = rejected path; <<#FFF1E6>> = orange result)
  endif
  :Deploy; <<#FFF1E6>>

Rules
- Check every arrow's direction, sender and receiver against the source material; add nothing that is not in it.
- Accent (red/orange) only the one or two key items per diagram.
- Keep to about 12 boxes per architecture diagram and 7 participants per sequence diagram; split larger ones.
- Colors are picked from words (person, service, storage, model/AI). If a color is wrong, give the color in the .puml or fix it in PowerPoint.
- Diagrams with the same name in one call: the later ones are saved as name_2, name_3 (see the report).
- Read the returned check report. Fix "low fill", "text overflow", "label overlap" by editing the .puml (change direction, shorten text, split) and render again.
- Close every zone with its own "}" line; the report names a zone without it. Groups that are not drawn (together { }, a zone without a name or with a <<stereotype>>) are named too; their boxes are drawn.
- Unsupported here: "note left of", loops in activity diagrams, swimlanes, class / state / ERD / mindmap. Ignored lines are listed in the report.
- For those, draw with PlantUML (java -jar plantuml.jar -tsvg -charset UTF-8 a.puml) and pass the SVG: files: ["/abs/a.svg"] or diagrams: [{name, svg}]. The PlantUML layout is kept and redrawn as editable shapes; "approximation" lines in the report are information only. SVG from Graphviz, Mermaid, draw.io (exported with a copy of the diagram) and SVG carrying abc:diagram data is read too. SVG exported by Visual Paradigm Desktop has no relation data: it is only guessed. "guessed:" = unknown tool, read from shapes only: compare the PNG with the original. "picture:" = placed as an image, not editable. "source missing:" = draw.io or abc:diagram-tool SVG without its data: tell the user how to export it again (the line says how). Pie charts (Mermaid, or arc slices) become editable slices.
- Tall or wide picture: the user may ask to turn it, split it or enlarge it. Turn = add or remove "left to right direction" (a decision flow with it is drawn by the built-in layout, since PlantUML activity diagrams have no direction); split = two diagrams, one slide each; enlarge = size: "grow".
- Long one-line flows: when the text would be under 7 pt, the built-in layout folds the flow into rows or columns by itself (report line "folded"). fold: "off" keeps one line.
- ERD (needs PlantUML, or an SVG from it): entity "Korean or long name\ntable_name" as t { # id (key), → other_id (foreign key) }; relations a ||--o{ b. Crow's feet are drawn as 1 / N / 0..1 / 1..N next to each table.
- pptx: the whole diagram is one group. Ungroup it once in PowerPoint to move a box together with its texts; glued lines follow.
- Layout setting: if the report's first line says "combo-diagram <version> · layout: plantuml (PlantUML: ...)", PlantUML on this PC lays out every non-sequence diagram, so full PlantUML syntax works (class, state, package, loops, swimlanes) and no SVG step is needed. Set per call with layout: "plantuml" | "builtin"; the default comes from env COMBO_LAYOUT. If PlantUML fails, the report says "PlantUML layout failed" with the line number: fix the .puml and render again.
