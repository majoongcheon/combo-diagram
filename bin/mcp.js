#!/usr/bin/env node
// MCP server (stdio, JSON-RPC 2.0, one message per line). Tools: render_diagram, diagram_guide.
import fs from "fs"; import path from "path"; import readline from "readline";
import { render, nameInputs, minPtOf } from "../src/index.js";
const VERSION = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url))).version;
const GUIDE = fs.readFileSync(new URL("../src/guide.md", import.meta.url), "utf8");
const TOOLS = [
  { name: "render_diagram",
    description: "Draw use case, sequence, architecture or decision-flow diagrams from PlantUML text. Writes SVG + PNG per diagram and one editable PowerPoint file (one slide per diagram, shapes with glued connectors). Returns file paths and a check report (fill ratio, small text, overflow, label overlap). Also accepts an SVG exported by PlantUML (-tsvg) for diagram types this tool cannot lay out (class, state, ERD, mindmap, activity with loops or swimlanes): the PlantUML layout is kept and redrawn as editable shapes. SVG from Graphviz, Mermaid, draw.io (with its embedded source) and SVG carrying abc:diagram data is accepted too; other SVG is guessed from shapes or placed as a picture, and the report says so. Call diagram_guide first if unsure of the syntax.",
    inputSchema: { type: "object", required: ["out_dir"], properties: {
      diagrams: { type: "array", description: "Diagrams to draw, in slide order.", items: { type: "object", required: ["name"], properties: { name: { type: "string", description: "File name without extension" }, puml: { type: "string", description: "PlantUML text" }, svg: { type: "string", description: "Instead of puml: SVG text exported by PlantUML (-tsvg), Graphviz, Mermaid, draw.io, or SVG carrying abc:diagram data" }, slide: { type: "number", description: "With deck: slide number (1 = first) to put this diagram on" }, slot: { type: "string", description: "With deck: where on the slide - a shape name, 'diagram:<name>', a slide-master slot id ('<id>-slot') or a placeholder idx. The diagram is fitted to that shape's size." } } } },
      files: { type: "array", items: { type: "string" }, description: "Paths of .puml files, or .svg files exported by PlantUML, Graphviz, Mermaid, draw.io, or SVG carrying abc:diagram data (alternative to diagrams)" },
      out_dir: { type: "string", description: "Absolute output folder" },
      pptx: { type: "string", description: "PowerPoint file name or absolute path (default: diagrams.pptx in out_dir; empty string = no pptx)" },
      header: { type: "string", description: "Small header line on every slide" },
      size: { type: "string", enum: ["fit", "grow"], description: "fit (default) shrinks to a 16:9 slide; grow enlarges the slide so text keeps min_pt" },
      min_pt: { type: "number", description: "grow only: minimum pt per drawing px (default 1.0)" },
      font: { type: "string", description: "Font name (default: the system UI font of this PC)" },
      font_file: { type: "string", description: "Path of a font file that is not installed" },
      color: { type: "string", enum: ["rich", "plain"], description: "rich (default) colors boxes by role" },
      splines: { type: "string", enum: ["auto", "ortho", "spline", "polyline"], description: "Line style for graph diagrams (default auto: right-angle for use case / decision, curves for architecture)" },
      fold: { type: "string", enum: ["auto", "off"], description: "auto (default): a long one-line flow whose text would be under 7 pt is folded into several rows (left to right) or columns (top to bottom); off keeps one line. Built-in layout only; not used with size grow." },
      layout: { type: "string", enum: ["builtin", "plantuml"], description: "Who places the boxes. plantuml: PlantUML installed on this PC lays out every non-sequence diagram (any PlantUML syntax), then it is redrawn as editable shapes; falls back to builtin if PlantUML is missing or fails. Default: env COMBO_LAYOUT, else builtin." },
      deck: { type: "string", description: "Absolute path of an existing .pptx to put the diagrams into (each diagram needs slide and slot; for files use places). Writes a new pptx (pptx, default <deck>-combo.pptx in out_dir); the input deck is not changed. Masters, layouts and other slides are kept as they are." },
      places: { type: "array", description: "With deck and files: where each file goes", items: { type: "object", required: ["name", "slide", "slot"], properties: { name: { type: "string", description: "File name without extension" }, slide: { type: "number" }, slot: { type: "string" } } } },
      palette: { type: "string", description: "Path of a color table to use instead of the built-in colors: a slide-master spec_lock.md (its '## colors' lines) or a .json of role colors (see README). Default: env COMBO_PALETTE, else built-in colors." } } } },
  { name: "diagram_guide", description: "Short syntax guide and drawing rules for render_diagram.", inputSchema: { type: "object", properties: {} } },
];
const send = m => process.stdout.write(JSON.stringify(m) + "\n");
const text = (t, isError) => ({ content: [{ type: "text", text: t }], ...(isError ? { isError: true } : {}) });
async function call(name, a = {}) {
  if (name === "diagram_guide") return text(GUIDE);
  if (name !== "render_diagram") throw Object.assign(new Error("unknown tool " + name), { code: -32602 });
  const minPt = a.min_pt == null ? 1.0 : minPtOf(a.min_pt, "min_pt"), places = [...(a.places || [])];
  let inputs = (a.diagrams || []).map(d => ({ name: String(d.name).replace(/[\\/:*?"<>|]/g, "_"), source: d.puml ?? d.svg ?? "", svg: d.puml == null && d.svg != null, slide: d.slide, slot: d.slot }));
  for (const f of a.files || []) { const name = path.basename(f).replace(/\.[^.]+$/, ""), at = places.findIndex(p => p.name === name), pl = at < 0 ? {} : places.splice(at, 1)[0]; inputs.push({ name, source: fs.readFileSync(f, "utf8"), path: f, svg: /\.svg$/i.test(f), slide: pl.slide, slot: pl.slot }); }
  if (!inputs.length) return text("Give diagrams or files.", true);
  if (!a.out_dir) return text("out_dir is required.", true);
  const pptx = a.pptx === "" ? null : a.deck && !a.pptx ? null : path.resolve(a.out_dir, a.pptx || "diagrams.pptx");
  fs.mkdirSync(a.out_dir, { recursive: true }); inputs = nameInputs(inputs, a.out_dir); const notes = [];
  for (const i of inputs) {
    const to = path.join(a.out_dir, i.name + (i.svg ? ".plantuml.svg" : ".puml"));
    if (!i.path) fs.writeFileSync(to, i.source);   // 글로 준 것은 고쳐 다시 그리는 흐름이라 덮어쓴다
    else if (!i.svg) {   // 파일로 준 것은 사본만 남긴다: out_dir 에 있던 다른 내용의 파일은 덮어쓰지 않는다(v0.9.1)
      const raw = fs.readFileSync(i.path);
      if (!fs.existsSync(to)) fs.writeFileSync(to, raw); else if (!raw.equals(fs.readFileSync(to))) notes.push("[" + i.name + "] " + to + " has other content and was not overwritten; the diagram is drawn from " + i.path);
    }
  }
  const r = await render(inputs, { outDir: a.out_dir, pptx, header: a.header, size: a.size || "fit", minPt, notes, font: a.font, fontFile: a.font_file, color: a.color || "rich", splines: a.splines || "auto", fold: a.fold, layout: a.layout, palette: a.palette, deck: a.deck });
  return text(r.report);
}
const rl = readline.createInterface({ input: process.stdin });
rl.on("line", async line => {
  if (!line.trim()) return; let m;
  try { m = JSON.parse(line); } catch { return send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "parse error" } }); }
  const { id, method, params } = m;
  if (id === undefined) return;
  try {
    let result;
    if (method === "initialize") result = { protocolVersion: params?.protocolVersion || "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "combo-diagram", version: VERSION }, instructions: "Draw diagrams for slides: write PlantUML text, call render_diagram, read its check report, fix the .puml and call again until the report is clean. diagram_guide has the syntax." };
    else if (method === "tools/list") result = { tools: TOOLS };
    else if (method === "tools/call") { try { result = await call(params.name, params.arguments); } catch (e) { if (typeof e.code === "number") throw e;  /* 파일 오류의 code 는 글자("ENOENT")라 도구 결과로 알린다 */ result = text("Error: " + e.message, true); } }
    else if (method === "ping") result = {};
    else return send({ jsonrpc: "2.0", id, error: { code: -32601, message: "method not found: " + method } });
    send({ jsonrpc: "2.0", id, result });
  } catch (e) { send({ jsonrpc: "2.0", id, error: { code: e.code || -32603, message: e.message } }); }
});
