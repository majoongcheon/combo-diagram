// 구조에서의 위치: layout.js 의 graphDiagram 이 부른다. Graphviz 가 놓은 긴 한 줄 그림을 잘라 여러 줄(가로 흐름) · 여러 단(세로 흐름)으로 쌓는 계획을 돌려준다. 저장하는 것은 없다.
// 자르는 곳은 앞으로 가는 선 하나만 지나는 틈뿐이다: 묶음(zone)은 자르지 않고, 줄 사이를 잇는 선은 언제나 하나라 읽는 순서가 분명하다.
// 줄마다 왼쪽(위)에서 다시 시작한다. 줄 사이 선은 붙는 연결선을 먼저 쓰고, 다른 상자를 지나면 상자 밖으로 도는 선으로 둔다.
import { connPoints, site } from "./draw.js";
const M = 24, OUT = 14;          // 그림 바깥 여백, 도는 선이 상자에서 떨어지는 거리
export const FOLD_PT = 7, FOLD_FILL = 0.55, FOLD_GAIN = 1.25;  // 접는 조건: 글자가 7pt 미만이고 채움이 0.55 미만일 때, 1.25배 넘게 커질 때만

// rect: {이름: {x,y,w,h}}, zones: [{x,y,w,h}], edges: [{a, b, poly, lw(선 글 폭)}], box: 그림 자리 [w, h] pt, minPx: 가장 작은 글자
export function planFold({ rect, zones, edges, isDiamond, lr, box, minPx, w, h, crosses, pathMid }) {
  const scale = (W, H) => Math.min(box[0] / W, box[1] / H), s0 = scale(w, h);
  if (minPx * s0 >= FOLD_PT || (w * s0) * (h * s0) / (box[0] * box[1]) >= FOLD_FILL) return null;
  // m = 흐름 방향, c = 줄을 쌓는 방향
  const m = lr ? 0 : 1, c = 1 - m, pt = (a, b) => lr ? [a, b] : [b, a];
  const lo = r => [r.x, r.y], hi = r => [r.x + r.w, r.y + r.h], mid = r => [r.x + r.w / 2, r.y + r.h / 2];
  const boxes = [...Object.values(rect), ...zones].map(r => [lo(r)[m], hi(r)[m]]).sort((a, b) => a[0] - b[0]);
  const cuts = []; let end = boxes.length ? boxes[0][1] : 0;
  for (const [a, b] of boxes) {
    if (a > end + 4) { const at = (a + end) / 2, over = edges.map((e, i) => [e, i]).filter(([e]) => (mid(rect[e.a])[m] < at) !== (mid(rect[e.b])[m] < at));
      if (over.length === 1 && mid(rect[over[0][0].a])[m] < at) cuts.push({ at, link: over[0][1] }); }
    end = Math.max(end, b);
  }
  if (!cuts.length) return null;
  const segOf = (v, cs) => cs.filter(k => k.at < v).length;
  // 자르지 않은 조각마다 차지하는 범위를 미리 구해 두고, 고른 자리에 따라 합친다
  const none = () => [[Infinity, Infinity], [-Infinity, -Infinity]];
  const grow = (e, x0, y0, x1, y1) => { e[0][0] = Math.min(e[0][0], x0); e[0][1] = Math.min(e[0][1], y0); e[1][0] = Math.max(e[1][0], x1); e[1][1] = Math.max(e[1][1], y1); };
  const block = cuts.map(none).concat([none()]), bridge = cuts.map(none);
  const blockN = block.map(() => 0);  // 조각마다 상자 수
  for (const r of Object.values(rect)) { const i = segOf(mid(r)[m], cuts); blockN[i]++; grow(block[i], r.x, r.y, r.x + r.w, r.y + r.h); }
  for (const z of zones) grow(block[segOf(mid(z)[m], cuts)], z.x, z.y - 10, z.x + z.w, z.y + z.h);  // 묶음 이름은 윗변에 걸친다
  for (const e of edges) {
    const i = segOf(mid(rect[e.a])[m], cuts), j = segOf(mid(rect[e.b])[m], cuts);
    const into = i === j ? [block[i]] : bridge.slice(Math.min(i, j), Math.max(i, j));
    for (const t of into) { for (const [x, y] of e.poly) grow(t, x, y, x, y); if (e.lw) { const [x, y] = pathMid(e.poly); grow(t, x - e.lw / 2, y - 10, x + e.lw / 2, y + 8); } }
  }
  const plans = [], pick = (from, chosen) => {
    if (chosen.length) plans.push(measure(chosen));
    if (chosen.length < (cuts.length > 40 ? 3 : 4)) for (let i = from; i < cuts.length; i++) pick(i + 1, [...chosen, i]);
  };
  const measure = chosen => {
    const ext = []; let cur = none();
    for (let i = 0; i <= cuts.length; i++) { grow(cur, ...block[i][0], ...block[i][1]); if (i === cuts.length || chosen.includes(i)) { ext.push(cur); cur = none(); } else grow(cur, ...bridge[i][0], ...bridge[i][1]); }
    const gaps = chosen.map(i => lr ? 48 : Math.max(56, edges[cuts[i].link].lw + 36));
    const long = Math.max(...ext.map(e => e[1][m] - e[0][m])) + OUT, stack = ext.reduce((a, e) => a + e[1][c] - e[0][c], 0) + gaps.reduce((a, g) => a + g, 0);
    const [W, H] = pt(long + 2 * M, stack + 2 * M), sc = scale(W, H);
    // 판정에서 나가는 선은 되도록 자르지 않는다(물음과 답을 한 줄에), 줄 수는 적을수록 좋다
    // 상자 하나만 있는 줄도 되도록 만들지 않는다
    const count = [...chosen, cuts.length].map((k, j) => blockN.slice(j ? chosen[j - 1] + 1 : 0, k + 1).reduce((a, n) => a + n, 0));
    const score = sc * 0.97 ** chosen.length * 0.93 ** chosen.filter(i => isDiamond(edges[cuts[i].link].a)).length * 0.9 ** count.filter(n => n === 1).length;
    return { chosen, ext, gaps, W, H, sc, score };
  };
  pick(0, []);
  plans.sort((a, b) => b.score - a.score);
  for (const p of plans.slice(0, 200)) {
    if (p.sc < s0 * FOLD_GAIN) continue;
    const cs = p.chosen.map(i => cuts[i]), off = [], top = []; let at = M;
    p.ext.forEach((e, i) => { top.push(at); off.push(pt(M - e[0][m], at - e[0][c])); at += e[1][c] - e[0][c] + (p.gaps[i] || 0); });
    const seg = r => segOf(mid(r)[m], cs), move = r => { const [dx, dy] = off[seg(r)]; return { ...r, x: r.x + dx, y: r.y + dy }; };
    const now = Object.fromEntries(Object.entries(rect).map(([k, r]) => [k, move(r)]));
    const links = {};
    const ok = cs.every((k, i) => {
      const e = edges[k.link]; if (seg(rect[e.a]) !== i || seg(rect[e.b]) !== i + 1) return false;
      const A = now[e.a], B = now[e.b], g = top[i + 1] - p.gaps[i] / 2, others = Object.entries(now).filter(([n]) => n !== e.a && n !== e.b).map(([, r]) => r);
      // 1) 붙는 연결선: 줄 쪽 변에서 나와 틈에서 꺾어 다음 줄 첫 상자로
      const sa = lr ? 2 : 3, sb = lr ? 0 : 1, S = site(A, sa), E = site(B, sb), orient = lr ? "v" : "h";
      const type = Math.abs(S[m] - E[m]) < 1.5 ? "straight" : "bent", adj = (g - S[c]) / (E[c] - S[c]), pts = connPoints(S, E, orient, type, 12, adj);
      if (!crosses(pts, others)) { links[k.link] = { conn: { sa, sb, S, E, orient, type, adj, pts }, pts }; return true; }
      // 2) 흐름 방향으로 나가 줄 끝을 돌아 틈으로, 다음 줄 첫 상자의 줄 쪽 변 또는 앞 변으로
      const S2 = site(A, lr ? 3 : 2), far = M + p.ext[i][1][m] - p.ext[i][0][m] + OUT, E2 = site(B, lr ? 1 : 0);
      for (const tail of [[pt(E[m], g), E], [pt(M - OUT, g), pt(M - OUT, E2[c]), E2]]) {
        const free = [S2, pt(far, S2[c]), pt(far, g), ...tail];
        if (!crosses(free, [...others, A, B])) { links[k.link] = { pts: free }; return true; }
      }
      return false;
    });
    if (ok) return { rows: cs.length + 1, w: p.W, h: p.H, move, shift: e => off[seg(rect[e.a])], links, from: minPx * s0, to: minPx * p.sc };
  }
  return null;
}
