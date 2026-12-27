import {
  CANVAS_H,
  CANVAS_W,
  CURVE_COLORS,
  drawArabicText,
  drawCoordinateGrid,
  drawLabelBadge,
  lri,
  rli,
  setupCrispCanvas,
} from "@/utils/mathCanvasRenderers";

// =========================================================================
// 1. GRAPH THEORY (A3mal_ST1_2026 Unit 2: Graphs, Weighted, Euler, K_n, K_{m,n}, Trees)
// =========================================================================
export type GraphPresetKind = "custom" | "K4" | "K5" | "K23" | "K33" | "euler" | "weighted" | "tree";

export interface GraphTheorySpec {
  verticesText: string; // e.g. "A, B, C, D, E"
  edgesText: string; // e.g. "A-B:4, B-C:7, C-D:3, D-A:5, A-C:6" (optional :weight, optional -> for directed)
  layout: "circle" | "bipartite" | "tree";
  showDegrees: boolean;
  showWeights: boolean;
}

export const renderGraphTheory = (canvas: HTMLCanvasElement, spec: GraphTheorySpec): string | null => {
  const ctx = setupCrispCanvas(canvas);
  if (!ctx) return "تعذر تهيئة اللوحة.";

  const vertices = spec.verticesText
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (vertices.length < 2) return "أدخل رأسين على الأقل مفصولين بفاصلة (مثل: A, B, C, D).";

  interface EdgeItem {
    u: string;
    v: string;
    weight?: string;
    directed: boolean;
  }

  const edges: EdgeItem[] = spec.edgesText
    .split(",")
    .map((raw) => raw.trim())
    .filter(Boolean)
    .map((raw): EdgeItem | null => {
      const [pairPart, weightPart] = raw.split(":").map((s) => s.trim());
      const directed = pairPart.includes("->");
      const [u, v] = pairPart.split(directed ? "->" : "-").map((s) => s.trim());
      if (!u || !v) return null;
      return { u, v, weight: weightPart || undefined, directed };
    })
    .filter((item): item is EdgeItem => item !== null);

  // Position vertices cleanly by layout
  const pos = new Map<string, { x: number; y: number }>();
  const cx = CANVAS_W / 2;
  const cy = CANVAS_H / 2 + 6;

  if (spec.layout === "bipartite") {
    const split = Math.ceil(vertices.length / 2);
    const leftGroup = vertices.slice(0, split);
    const rightGroup = vertices.slice(split);
    leftGroup.forEach((v, i) => {
      const y = 76 + ((CANVAS_H - 152) * (i + 0.5)) / Math.max(1, leftGroup.length);
      pos.set(v, { x: 148, y });
    });
    rightGroup.forEach((v, i) => {
      const y = 76 + ((CANVAS_H - 152) * (i + 0.5)) / Math.max(1, rightGroup.length);
      pos.set(v, { x: CANVAS_W - 148, y });
    });
  } else if (spec.layout === "tree") {
    // Simple BFS layered tree layout starting from vertices[0]
    const adj = new Map<string, string[]>();
    vertices.forEach((v) => adj.set(v, []));
    edges.forEach((e) => {
      adj.get(e.u)?.push(e.v);
      adj.get(e.v)?.push(e.u);
    });
    const levels: string[][] = [];
    const visited = new Set<string>([vertices[0]]);
    let queue = [vertices[0]];
    while (queue.length > 0) {
      levels.push(queue);
      const next: string[] = [];
      queue.forEach((node) => {
        (adj.get(node) ?? []).forEach((nb) => {
          if (!visited.has(nb)) {
            visited.add(nb);
            next.push(nb);
          }
        });
      });
      queue = next;
    }
    const leftovers = vertices.filter((v) => !visited.has(v));
    if (leftovers.length > 0) levels.push(leftovers);

    levels.forEach((lvl, depth) => {
      const y = 64 + (depth * (CANVAS_H - 128)) / Math.max(1, levels.length - 1);
      lvl.forEach((node, idx) => {
        const x = 72 + ((CANVAS_W - 144) * (idx + 0.5)) / Math.max(1, lvl.length);
        pos.set(node, { x, y });
      });
    });
  } else {
    const r = Math.min(150, 115 + vertices.length * 6);
    vertices.forEach((v, i) => {
      const angle = -Math.PI / 2 + (i * 2 * Math.PI) / vertices.length;
      pos.set(v, { x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) });
    });
  }

  // Degree count + parallel edge tracking
  const degrees = new Map<string, number>();
  vertices.forEach((v) => degrees.set(v, 0));
  const pairCount = new Map<string, number>();

  edges.forEach((e) => {
    const p1 = pos.get(e.u);
    const p2 = pos.get(e.v);
    if (!p1 || !p2) return;

    degrees.set(e.u, (degrees.get(e.u) ?? 0) + 1);
    degrees.set(e.v, (degrees.get(e.v) ?? 0) + 1);

    ctx.save();
    ctx.strokeStyle = "#0f766e";
    ctx.lineWidth = 2.3;

    if (e.u === e.v) {
      // Self-loop
      ctx.beginPath();
      ctx.arc(p1.x, p1.y - 26, 20, 0, Math.PI * 2);
      ctx.stroke();
      if (spec.showWeights && e.weight) drawLabelBadge(ctx, e.weight, p1.x, p1.y - 52, "#e05d44");
      ctx.restore();
      return;
    }

    const pairKey = [e.u, e.v].sort().join("|");
    const multIdx = pairCount.get(pairKey) ?? 0;
    pairCount.set(pairKey, multIdx + 1);

    if (multIdx === 0) {
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();

      if (e.directed) {
        const ang = Math.atan2(p2.y - p1.y, p2.x - p1.x);
        const ax = p2.x - 22 * Math.cos(ang);
        const ay = p2.y - 22 * Math.sin(ang);
        ctx.fillStyle = "#0f766e";
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(ax - 10 * Math.cos(ang - 0.4), ay - 10 * Math.sin(ang - 0.4));
        ctx.lineTo(ax - 10 * Math.cos(ang + 0.4), ay - 10 * Math.sin(ang + 0.4));
        ctx.closePath();
        ctx.fill();
      }

      if (spec.showWeights && e.weight) {
        drawLabelBadge(ctx, e.weight, (p1.x + p2.x) / 2, (p1.y + p2.y) / 2, "#e05d44");
      }
    } else {
      // Curved parallel edge
      const mx = (p1.x + p2.x) / 2;
      const my = (p1.y + p2.y) / 2;
      const nx = -(p2.y - p1.y);
      const ny = p2.x - p1.x;
      const len = Math.hypot(nx, ny) || 1;
      const bend = (multIdx % 2 === 1 ? 1 : -1) * (34 * Math.ceil(multIdx / 2));
      const cpx = mx + (nx / len) * bend;
      const cpy = my + (ny / len) * bend;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.quadraticCurveTo(cpx, cpy, p2.x, p2.y);
      ctx.stroke();
      if (spec.showWeights && e.weight) {
        drawLabelBadge(ctx, e.weight, (mx + cpx) / 2, (my + cpy) / 2, "#e05d44");
      }
    }
    ctx.restore();
  });

  // Draw vertices on top
  vertices.forEach((v) => {
    const p = pos.get(v);
    if (!p) return;
    ctx.save();
    ctx.beginPath();
    ctx.arc(p.x, p.y, 17, 0, Math.PI * 2);
    ctx.fillStyle = "#0f231f";
    ctx.fill();
    ctx.strokeStyle = "#d4ef58";
    ctx.lineWidth = 2.4;
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 13.5px 'Space Grotesk', 'Cairo', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(v, p.x, p.y);

    if (spec.showDegrees) {
      const deg = degrees.get(v) ?? 0;
      drawLabelBadge(ctx, `d=${deg}`, p.x + 24, p.y - 20, deg % 2 === 0 ? "#0f766e" : "#e05d44");
    }
    ctx.restore();
  });

  const oddCount = [...degrees.values()].filter((d) => d % 2 === 1).length;
  const eulerLabel =
    oddCount === 0
      ? "مخطط أويلر (جميع الدرجات زوجية)"
      : oddCount === 2
        ? "شبه أويلري (رأسان فرديان)"
        : `عدد الرؤوس الفردية: ${oddCount}`;
  drawLabelBadge(ctx, `V = ${vertices.length}  |  E = ${edges.length}  |  ${rli(eulerLabel)}`, CANVAS_W / 2, 22, "#0f231f");
  return null;
};

// =========================================================================
// 2. BIN PACKING ALGORITHMS (A3mal_ST1_2026 Unit 2 Lesson 2: First Fit / FFD)
// =========================================================================
export interface BinPackingSpec {
  binCapacity: number;
  itemsText: string; // e.g. "6, 4, 5, 3, 7, 2, 4"
  algorithm: "first-fit" | "first-fit-decreasing";
  showRemaining: boolean;
}

export const renderBinPacking = (canvas: HTMLCanvasElement, spec: BinPackingSpec): string | null => {
  const ctx = setupCrispCanvas(canvas);
  if (!ctx) return "تعذر تهيئة اللوحة.";

  const cap = Math.max(1, spec.binCapacity);
  const rawItems = spec.itemsText
    .split(",")
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n) && n > 0);
  if (rawItems.length === 0) return "أدخل أوزان العناصر مفصولة بفاصلة (مثل: 6, 4, 5, 3, 7, 2).";
  if (rawItems.some((v) => v > cap)) return `يوجد عنصر أكبر من سعة الصندوق (${cap}).`;

  const items = spec.algorithm === "first-fit-decreasing" ? [...rawItems].sort((a, b) => b - a) : rawItems;

  const bins: number[][] = [];
  items.forEach((weight) => {
    let placed = false;
    for (const bin of bins) {
      const used = bin.reduce((s, w) => s + w, 0);
      if (used + weight <= cap + 1e-9) {
        bin.push(weight);
        placed = true;
        break;
      }
    }
    if (!placed) bins.push([weight]);
  });

  const title =
    spec.algorithm === "first-fit-decreasing"
      ? `تعبئة الصناديق التنازلية ${lri("(First Fit Decreasing)")} — السعة ${lri(String(cap))}`
      : `تعبئة الصناديق ${lri("(First Fit)")} — السعة ${lri(String(cap))}`;
  ctx.fillStyle = "#0f231f";
  ctx.font = "bold 14.5px 'Cairo', sans-serif";
  ctx.textAlign = "center";
  drawArabicText(ctx, title, CANVAS_W / 2, 30);

  const left = 54;
  const right = CANVAS_W - 34;
  const topY = 74;
  const botY = CANVAS_H - 56;
  const binH = botY - topY;
  const slotW = (right - left) / Math.max(1, bins.length);
  const binW = Math.min(72, slotW * 0.72);

  // Capacity line on left
  ctx.strokeStyle = "#cbd5e1";
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(left - 14, topY);
  ctx.lineTo(right, topY);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = "#4b645d";
  ctx.font = "bold 11px 'Space Grotesk', sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(String(cap), left - 18, topY + 4);
  ctx.fillText("0", left - 18, botY + 4);

  bins.forEach((bin, bIdx) => {
    const bx = left + bIdx * slotW + (slotW - binW) / 2;
    ctx.strokeStyle = "#0f231f";
    ctx.lineWidth = 2.2;
    ctx.fillStyle = "#f8faf8";
    ctx.fillRect(bx, topY, binW, binH);
    ctx.strokeRect(bx, topY, binW, binH);

    let yCursor = botY;
    let usedTotal = 0;
    bin.forEach((w, wIdx) => {
      const h = (w / cap) * binH;
      yCursor -= h;
      usedTotal += w;
      ctx.fillStyle = CURVE_COLORS[(bIdx + wIdx) % CURVE_COLORS.length];
      ctx.fillRect(bx + 2, yCursor + 1, binW - 4, Math.max(4, h - 2));
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 12px 'Space Grotesk', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      if (h > 16) ctx.fillText(String(w), bx + binW / 2, yCursor + h / 2);
    });

    ctx.fillStyle = "#0f231f";
    ctx.font = "bold 12px 'Cairo', sans-serif";
    ctx.textAlign = "center";
    drawArabicText(ctx, `صندوق ${bIdx + 1}`, bx + binW / 2, botY + 20);
    if (spec.showRemaining) {
      const rem = cap - usedTotal;
      ctx.fillStyle = rem === 0 ? "#0f766e" : "#4b645d";
      ctx.font = "600 10.5px 'Cairo', 'Space Grotesk', sans-serif";
      drawArabicText(ctx, rem === 0 ? "ممتلئ" : `متبقٍ ${rem}`, bx + binW / 2, topY - 12);
    }
  });

  return null;
};

// =========================================================================
// 3. SCATTER PLOT & REGRESSION LINE + PEARSON r (G12 A3mal s Unit 4)
// =========================================================================
export interface ScatterRegressionSpec {
  pointsText: string; // e.g. "1,2; 2,4; 3,5; 4,7; 5,9; 6,10"
  xLabel: string;
  yLabel: string;
  showRegressionLine: boolean;
  showEquationAndR: boolean;
}

export const renderScatterRegression = (canvas: HTMLCanvasElement, spec: ScatterRegressionSpec): string | null => {
  const ctx = setupCrispCanvas(canvas);
  if (!ctx) return "تعذر تهيئة اللوحة.";

  const pts = spec.pointsText
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const [x, y] = s.split(",").map((v) => Number(v.trim()));
      return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
    })
    .filter((p): p is { x: number; y: number } => Boolean(p));

  if (pts.length < 2) return "أدخل نقطتين على الأقل بصيغة: 1,2; 2,4; 3,6";

  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const minX = Math.min(0, ...xs);
  const maxX = Math.max(...xs) * 1.15 + 1;
  const minY = Math.min(0, ...ys);
  const maxY = Math.max(...ys) * 1.15 + 1;

  const { toPxX, toPxY, plotLeft, plotRight, plotTop, plotBottom } = drawCoordinateGrid(
    ctx,
    Math.floor(minX),
    Math.ceil(maxX),
    Math.floor(minY),
    Math.ceil(maxY),
  );

  // Compute least-squares line y = a + b*x and Pearson r
  const n = pts.length;
  const meanX = xs.reduce((s, v) => s + v, 0) / n;
  const meanY = ys.reduce((s, v) => s + v, 0) / n;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  pts.forEach(({ x, y }) => {
    sxx += (x - meanX) ** 2;
    syy += (y - meanY) ** 2;
    sxy += (x - meanX) * (y - meanY);
  });
  const b = sxx > 0 ? sxy / sxx : 0;
  const a = meanY - b * meanX;
  const r = sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : 0;

  ctx.save();
  ctx.beginPath();
  ctx.rect(plotLeft, plotTop, plotRight - plotLeft, plotBottom - plotTop);
  ctx.clip();

  if (spec.showRegressionLine && sxx > 0) {
    ctx.strokeStyle = "#e05d44";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(toPxX(Math.floor(minX)), toPxY(a + b * Math.floor(minX)));
    ctx.lineTo(toPxX(Math.ceil(maxX)), toPxY(a + b * Math.ceil(maxX)));
    ctx.stroke();
  }

  pts.forEach(({ x, y }) => {
    ctx.beginPath();
    ctx.arc(toPxX(x), toPxY(y), 5.2, 0, Math.PI * 2);
    ctx.fillStyle = "#0f766e";
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.6;
    ctx.stroke();
  });
  ctx.restore();

  if (spec.showEquationAndR) {
    const sign = b >= 0 ? "+" : "-";
    const eq = `ŷ = ${a.toFixed(2)} ${sign} ${Math.abs(b).toFixed(2)}x   |   r = ${r.toFixed(3)}`;
    drawLabelBadge(ctx, eq, CANVAS_W / 2, 18, "#0f231f");
  }
  return null;
};

// =========================================================================
// 4. TIME SERIES & MOVING AVERAGES (G12 A3mal s Unit 4 Lessons 2 & 3)
// =========================================================================
export interface TimeSeriesSpec {
  labelsText: string; // e.g. "ر1, ر2, ر3, ر4, ر5, ر6, ر7, ر8"
  valuesText: string; // e.g. "12, 18, 15, 22, 16, 24, 20, 28"
  movingWindow: number; // 0 = off, 3 or 4
  showTrendLine: boolean;
  title: string;
}

export const renderTimeSeries = (canvas: HTMLCanvasElement, spec: TimeSeriesSpec): string | null => {
  const ctx = setupCrispCanvas(canvas);
  if (!ctx) return "تعذر تهيئة اللوحة.";

  const labels = spec.labelsText
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const values = spec.valuesText
    .split(",")
    .map((s) => Number(s.trim()))
    .filter(Number.isFinite);
  const count = Math.min(labels.length, values.length);
  if (count < 3) return "أدخل 3 فترات زمنية وقيمها على الأقل مفصولة بفاصلة.";

  const minV = Math.max(0, Math.floor(Math.min(...values.slice(0, count)) * 0.8));
  const maxV = Math.ceil(Math.max(...values.slice(0, count)) * 1.15);

  const left = 56;
  const right = CANVAS_W - 28;
  const top = 58;
  const bottom = CANVAS_H - 54;
  const toX = (i: number) => left + (i / (count - 1)) * (right - left);
  const toY = (v: number) => bottom - ((v - minV) / Math.max(1, maxV - minV)) * (bottom - top);

  ctx.fillStyle = "#0f231f";
  ctx.font = "bold 15px 'Cairo', sans-serif";
  ctx.textAlign = "center";
  drawArabicText(ctx, spec.title || "السلسلة الزمنية والأوساط المتحركة", CANVAS_W / 2, 26);

  // Horizontal grid
  for (let i = 0; i <= 5; i += 1) {
    const val = minV + ((maxV - minV) * i) / 5;
    const py = toY(val);
    ctx.strokeStyle = "#e4ebe7";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(left, py);
    ctx.lineTo(right, py);
    ctx.stroke();
    ctx.fillStyle = "#4b645d";
    ctx.font = "600 11px 'Space Grotesk', sans-serif";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText(val.toFixed(0), left - 8, py);
  }

  // Axes
  ctx.strokeStyle = "#0f231f";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(left, top);
  ctx.lineTo(left, bottom);
  ctx.lineTo(right, bottom);
  ctx.stroke();

  // Raw time-series polyline
  ctx.strokeStyle = "#0f766e";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  for (let i = 0; i < count; i += 1) {
    const px = toX(i);
    const py = toY(values[i]);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();

  for (let i = 0; i < count; i += 1) {
    const px = toX(i);
    const py = toY(values[i]);
    ctx.beginPath();
    ctx.arc(px, py, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = "#0f766e";
    ctx.fill();
    ctx.fillStyle = "#4b645d";
    ctx.font = "600 11px 'Cairo', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(labels[i], px, bottom + 18);
  }

  // Moving average curve
  if (spec.movingWindow >= 2 && spec.movingWindow <= count) {
    const w = spec.movingWindow;
    ctx.strokeStyle = "#e05d44";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    let started = false;
    for (let i = 0; i <= count - w; i += 1) {
      let sum = 0;
      for (let j = 0; j < w; j += 1) sum += values[i + j];
      const avg = sum / w;
      const centerIdx = i + (w - 1) / 2;
      const px = toX(centerIdx);
      const py = toY(avg);
      if (!started) {
        ctx.moveTo(px, py);
        started = true;
      } else {
        ctx.lineTo(px, py);
      }
    }
    ctx.stroke();
  }

  // Linear Trend line
  if (spec.showTrendLine) {
    const meanX = (count - 1) / 2;
    const meanY = values.slice(0, count).reduce((s, v) => s + v, 0) / count;
    let sxx = 0;
    let sxy = 0;
    for (let i = 0; i < count; i += 1) {
      sxx += (i - meanX) ** 2;
      sxy += (i - meanX) * (values[i] - meanY);
    }
    const slope = sxx > 0 ? sxy / sxx : 0;
    const intercept = meanY - slope * meanX;
    ctx.save();
    ctx.strokeStyle = "#7c3aed";
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(toX(0), toY(intercept));
    ctx.lineTo(toX(count - 1), toY(intercept + slope * (count - 1)));
    ctx.stroke();
    ctx.restore();
  }

  return null;
};

// =========================================================================
// 5. BINOMIAL & GEOMETRIC PROBABILITY DISTRIBUTIONS (G12 A3mal & Advanced)
// =========================================================================
export interface BinomialSpec {
  distKind: "binomial" | "geometric";
  n: number;
  p: number;
  highlightMin: number;
  highlightMax: number;
  showStats: boolean;
}

const nCr = (n: number, r: number): number => {
  if (r < 0 || r > n) return 0;
  let res = 1;
  for (let i = 1; i <= Math.min(r, n - r); i += 1) {
    res = (res * (n - i + 1)) / i;
  }
  return res;
};

export const renderBinomialDist = (canvas: HTMLCanvasElement, spec: BinomialSpec): string | null => {
  const ctx = setupCrispCanvas(canvas);
  if (!ctx) return "تعذر تهيئة اللوحة.";

  const p = Math.max(0.02, Math.min(0.98, spec.p));
  const n = Math.max(2, Math.min(20, Math.round(spec.n)));

  const xs: number[] = [];
  const probs: number[] = [];

  if (spec.distKind === "binomial") {
    for (let k = 0; k <= n; k += 1) {
      xs.push(k);
      probs.push(nCr(n, k) * p ** k * (1 - p) ** (n - k));
    }
  } else {
    for (let k = 1; k <= n; k += 1) {
      xs.push(k);
      probs.push((1 - p) ** (k - 1) * p);
    }
  }

  const maxP = Math.max(0.05, ...probs) * 1.18;
  const left = 56;
  const right = CANVAS_W - 26;
  const top = 62;
  const bottom = CANVAS_H - 52;
  const slotW = (right - left) / xs.length;
  const barW = Math.min(40, slotW * 0.72);

  const title =
    spec.distKind === "binomial"
      ? `توزيع ذي الحدين  ${lri(`X ~ B(${n}, ${p.toFixed(2)})`)}`
      : `التوزيع الهندسي  ${lri(`X ~ Geo(${p.toFixed(2)})`)}`;
  ctx.fillStyle = "#0f231f";
  ctx.font = "bold 14.5px 'Space Grotesk', 'Cairo', sans-serif";
  ctx.textAlign = "center";
  drawArabicText(ctx, title, CANVAS_W / 2, 24);

  // Y grid
  for (let i = 0; i <= 4; i += 1) {
    const val = (maxP * i) / 4;
    const py = bottom - (i / 4) * (bottom - top);
    ctx.strokeStyle = "#e4ebe7";
    ctx.beginPath();
    ctx.moveTo(left, py);
    ctx.lineTo(right, py);
    ctx.stroke();
    ctx.fillStyle = "#4b645d";
    ctx.font = "600 10.5px 'Space Grotesk', sans-serif";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText(val.toFixed(2), left - 6, py);
  }

  ctx.strokeStyle = "#0f231f";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(left, top);
  ctx.lineTo(left, bottom);
  ctx.lineTo(right, bottom);
  ctx.stroke();

  let highlightedProb = 0;
  xs.forEach((k, idx) => {
    const prob = probs[idx];
    const bh = (prob / maxP) * (bottom - top);
    const bx = left + idx * slotW + (slotW - barW) / 2;
    const by = bottom - bh;
    const isHit = k >= spec.highlightMin && k <= spec.highlightMax;
    if (isHit) highlightedProb += prob;

    ctx.fillStyle = isHit ? "#e05d44" : "#0f766e";
    ctx.fillRect(bx, by, barW, bh);

    ctx.fillStyle = "#0f231f";
    ctx.font = "600 10.5px 'Space Grotesk', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(String(k), bx + barW / 2, bottom + 16);
  });

  if (spec.showStats) {
    const mean = spec.distKind === "binomial" ? n * p : 1 / p;
    const variance = spec.distKind === "binomial" ? n * p * (1 - p) : (1 - p) / (p * p);
    drawLabelBadge(
      ctx,
      `E(X)=${mean.toFixed(2)}  |  Var=${variance.toFixed(2)}  |  P(${spec.highlightMin}≤X≤${spec.highlightMax})=${highlightedProb.toFixed(3)}`,
      CANVAS_W / 2,
      46,
      "#0f766e",
    );
  }
  return null;
};

// =========================================================================
// 6. FULL COMPLEX LOCI (2026_MT12_SE1 Unit 4: Circle, Bisector, Ray/Sector)
// =========================================================================
export type ComplexLocusMode = "circle" | "bisector" | "ray";

export interface ComplexLociSpec {
  mode: ComplexLocusMode;
  re1: number;
  im1: number;
  re2: number;
  im2: number;
  radius: number;
  angleDeg1: number;
  angleDeg2: number;
  shadeRegion: boolean;
}

export const renderComplexLoci = (canvas: HTMLCanvasElement, spec: ComplexLociSpec): void => {
  const ctx = setupCrispCanvas(canvas);
  if (!ctx) return;

  const span = Math.max(
    6,
    Math.ceil(
      Math.max(
        Math.abs(spec.re1) + spec.radius,
        Math.abs(spec.im1) + spec.radius,
        Math.abs(spec.re2),
        Math.abs(spec.im2),
      ) + 2,
    ),
  );
  const { toPxX, toPxY, plotLeft, plotRight, plotTop, plotBottom } = drawCoordinateGrid(
    ctx,
    -span,
    span,
    -span,
    span,
  );
  drawLabelBadge(ctx, "Re", CANVAS_W - 22, toPxY(0) - 16, "#0f766e");
  drawLabelBadge(ctx, "Im", toPxX(0) + 22, 22, "#0f766e");

  ctx.save();
  ctx.beginPath();
  ctx.rect(plotLeft, plotTop, plotRight - plotLeft, plotBottom - plotTop);
  ctx.clip();

  const p1x = toPxX(spec.re1);
  const p1y = toPxY(spec.im1);

  if (spec.mode === "circle") {
    const rx = Math.abs(toPxX(spec.re1 + spec.radius) - p1x);
    const ry = Math.abs(toPxY(spec.im1 + spec.radius) - p1y);
    ctx.fillStyle = spec.shadeRegion ? "rgba(15, 118, 110, 0.24)" : "transparent";
    ctx.strokeStyle = "#0f766e";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(p1x, p1y, rx, ry, 0, 0, Math.PI * 2);
    if (spec.shadeRegion) ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(p1x, p1y, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = "#e05d44";
    ctx.fill();
    drawLabelBadge(ctx, `(${spec.re1}, ${spec.im1})`, p1x + 30, p1y - 14, "#e05d44");
  } else if (spec.mode === "bisector") {
    // Perpendicular bisector of z1 and z2: |z - z1| = |z - z2|
    const p2x = toPxX(spec.re2);
    const p2y = toPxY(spec.im2);
    const mx = (spec.re1 + spec.re2) / 2;
    const my = (spec.im1 + spec.im2) / 2;
    const dx = spec.re2 - spec.re1;
    const dy = spec.im2 - spec.im1;

    // Direction of perpendicular bisector: (-dy, dx)
    const dirX = -dy;
    const dirY = dx;
    const t = span * 3;
    const b1x = toPxX(mx - dirX * t);
    const b1y = toPxY(my - dirY * t);
    const b2x = toPxX(mx + dirX * t);
    const b2y = toPxY(my + dirY * t);

    if (spec.shadeRegion) {
      // Shade half-plane closer to z1
      const shiftX = toPxX(mx - dx * t) - toPxX(mx);
      const shiftY = toPxY(my - dy * t) - toPxY(my);
      ctx.fillStyle = "rgba(15, 118, 110, 0.22)";
      ctx.beginPath();
      ctx.moveTo(b1x, b1y);
      ctx.lineTo(b2x, b2y);
      ctx.lineTo(b2x + shiftX, b2y + shiftY);
      ctx.lineTo(b1x + shiftX, b1y + shiftY);
      ctx.closePath();
      ctx.fill();
    }

    // Segment connecting z1 and z2 (dashed)
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(p1x, p1y);
    ctx.lineTo(p2x, p2y);
    ctx.stroke();
    ctx.setLineDash([]);

    // Perpendicular bisector line
    ctx.strokeStyle = "#0f766e";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(b1x, b1y);
    ctx.lineTo(b2x, b2y);
    ctx.stroke();

    [
      { x: p1x, y: p1y, lbl: `z₁(${spec.re1},${spec.im1})` },
      { x: p2x, y: p2y, lbl: `z₂(${spec.re2},${spec.im2})` },
    ].forEach((pt) => {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 5, 0, Math.PI * 2);
      ctx.fillStyle = "#e05d44";
      ctx.fill();
      drawLabelBadge(ctx, pt.lbl, pt.x + 28, pt.y - 14, "#e05d44");
    });
  } else {
    // Ray or Sector: Arg(z - z0) = theta1 (or between theta1 and theta2)
    const rad1 = (spec.angleDeg1 * Math.PI) / 180;
    const rad2 = (spec.angleDeg2 * Math.PI) / 180;
    const lenPx = 560;

    if (spec.shadeRegion && Math.abs(spec.angleDeg2 - spec.angleDeg1) > 1) {
      ctx.fillStyle = "rgba(15, 118, 110, 0.24)";
      ctx.beginPath();
      ctx.moveTo(p1x, p1y);
      ctx.lineTo(p1x + lenPx * Math.cos(rad1), p1y - lenPx * Math.sin(rad1));
      ctx.arc(p1x, p1y, lenPx, -rad1, -rad2, spec.angleDeg2 > spec.angleDeg1);
      ctx.closePath();
      ctx.fill();
    }

    // Horizontal reference ray
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 1.4;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(p1x, p1y);
    ctx.lineTo(p1x + 120, p1y);
    ctx.stroke();
    ctx.setLineDash([]);

    // Ray 1
    ctx.strokeStyle = "#0f766e";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(p1x, p1y);
    ctx.lineTo(p1x + lenPx * Math.cos(rad1), p1y - lenPx * Math.sin(rad1));
    ctx.stroke();

    if (spec.shadeRegion) {
      ctx.strokeStyle = "#e05d44";
      ctx.beginPath();
      ctx.moveTo(p1x, p1y);
      ctx.lineTo(p1x + lenPx * Math.cos(rad2), p1y - lenPx * Math.sin(rad2));
      ctx.stroke();
    }

    // Open circle at starting point z0 (textbook convention!)
    ctx.beginPath();
    ctx.arc(p1x, p1y, 5.2, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.strokeStyle = "#0f766e";
    ctx.lineWidth = 2.2;
    ctx.stroke();

    drawLabelBadge(ctx, `θ₁ = ${spec.angleDeg1}°`, p1x + 48, p1y - 24, "#0f766e");
  }

  ctx.restore();

  // Draw the locus equation cleanly in the top-left header margin (outside plot clip, never overlapping the Im axis)
  const fmtComplex = (re: number, im: number) => {
    if (im === 0) return String(re);
    const imPart = Math.abs(im) === 1 ? "i" : `${Math.abs(im)}i`;
    if (re === 0) return im < 0 ? `-${imPart}` : imPart;
    return `${re} ${im < 0 ? "-" : "+"} ${imPart}`;
  };
  const fmtShift = (re: number, im: number) => {
    if (re === 0 && im === 0) return "z";
    if (im === 0 && re > 0) return `z - ${re}`;
    if (im === 0 && re < 0) return `z + ${Math.abs(re)}`;
    return `z - (${fmtComplex(re, im)})`;
  };
  const locusFormula =
    spec.mode === "circle"
      ? `|${fmtShift(spec.re1, spec.im1)}| ${spec.shadeRegion ? "≤" : "="} ${spec.radius}`
      : spec.mode === "bisector"
        ? `|${fmtShift(spec.re1, spec.im1)}| ${spec.shadeRegion ? "≤" : "="} |${fmtShift(spec.re2, spec.im2)}|`
        : spec.shadeRegion
          ? `${spec.angleDeg1}° ≤ Arg(${fmtShift(spec.re1, spec.im1)}) ≤ ${spec.angleDeg2}°`
          : `Arg(${fmtShift(spec.re1, spec.im1)}) = ${spec.angleDeg1}°`;

  ctx.save();
  ctx.direction = "ltr";
  ctx.font = "bold 12px 'Space Grotesk', 'Segoe UI Symbol', sans-serif";
  const pillW = ctx.measureText(locusFormula).width + 18;
  ctx.fillStyle = "#0f231f";
  ctx.fillRect(plotLeft, 6, pillW, 24);
  ctx.fillStyle = "#d4ef58";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(locusFormula, plotLeft + pillW / 2, 18);
  ctx.restore();
};

// =========================================================================
// 7. EXTRA TEXTBOOK OPTIMIZATION / RELATED RATES 2D (FENCE, NORMAN WINDOW, CARS, RIPPLES)
// =========================================================================
export type ExtraTextbookShapeKind = "fence-wall" | "norman-window" | "perpendicular-cars" | "concentric-ripples";

export interface ExtraTextbookShapeSpec {
  kind: ExtraTextbookShapeKind;
  p1: number;
  p2: number;
  label1: string;
  label2: string;
  label3: string;
  showFormula: boolean;
}

export const renderExtraTextbookShape = (canvas: HTMLCanvasElement, spec: ExtraTextbookShapeSpec): void => {
  const ctx = setupCrispCanvas(canvas);
  if (!ctx) return;

  const cx = CANVAS_W / 2;
  const cy = CANVAS_H / 2 + 8;
  const l1 = spec.label1.trim() || String(spec.p1);
  const l2 = spec.label2.trim() || String(spec.p2);
  const l3 = spec.label3.trim();
  let formula = "";

  if (spec.kind === "fence-wall") {
    // سياج مستطيل محاذٍ لحائط أو نهر (3 أضلاع: x, y, x) — القيم القصوى حادي عشر ومتقدم
    const w = 290;
    const h = 165;
    const x0 = cx - w / 2;
    const yTop = cy - h / 2;

    // Wall / River bank at top
    ctx.fillStyle = "rgba(56, 189, 248, 0.25)";
    ctx.fillRect(x0 - 45, yTop - 32, w + 90, 32);
    ctx.strokeStyle = "#0284c7";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x0 - 45, yTop);
    ctx.lineTo(x0 + w + 45, yTop);
    ctx.stroke();

    // 3-sided fence
    ctx.fillStyle = "rgba(15, 118, 110, 0.14)";
    ctx.fillRect(x0, yTop, w, h);
    ctx.strokeStyle = "#0f766e";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x0, yTop);
    ctx.lineTo(x0, yTop + h);
    ctx.lineTo(x0 + w, yTop + h);
    ctx.lineTo(x0 + w, yTop);
    ctx.stroke();

    drawLabelBadge(ctx, "حائط / ضفة نهر (بدون سياج)", cx, yTop - 16, "#0284c7");
    drawLabelBadge(ctx, l1 || "y", cx, yTop + h + 20, "#0f766e");
    drawLabelBadge(ctx, l2 || "x", x0 - 22, yTop + h / 2, "#0f766e");
    drawLabelBadge(ctx, l2 || "x", x0 + w + 22, yTop + h / 2, "#0f766e");
    formula = `P = 2x + y   |   A = x · y`;
  } else if (spec.kind === "norman-window") {
    // نافذة نورمان: مستطيل تعلوه نصف دائرة (القيم القصوى)
    const r = 92;
    const w = r * 2;
    const rectH = 148;
    const yMid = cy - 12;
    const yBot = yMid + rectH;

    ctx.fillStyle = "rgba(15, 118, 110, 0.14)";
    ctx.strokeStyle = "#0f231f";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx - r, yBot);
    ctx.lineTo(cx + r, yBot);
    ctx.lineTo(cx + r, yMid);
    ctx.arc(cx, yMid, r, 0, Math.PI, true);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = "#e05d44";
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(cx - r, yMid);
    ctx.lineTo(cx + r, yMid);
    ctx.moveTo(cx, yMid);
    ctx.lineTo(cx, yMid - r);
    ctx.stroke();
    ctx.setLineDash([]);

    drawLabelBadge(ctx, l1 || "2r", cx, yBot + 20);
    drawLabelBadge(ctx, l2 || "h", cx + r + 24, (yMid + yBot) / 2);
    drawLabelBadge(ctx, l3 || "r", cx + 16, yMid - r / 2, "#e05d44");
    formula = `A = 2rh + (1/2)πr²   |   P = 2r + 2h + πr`;
  } else if (spec.kind === "perpendicular-cars") {
    // حركتا سيارتين نحو تقاطع C (مثال 2 ص136 في 2026_MT12_SE1)
    const cPt = { x: 138, y: 112 };
    const aPt = { x: 430, y: 112 };
    const bPt = { x: 138, y: 332 };

    ctx.strokeStyle = "#0f231f";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(aPt.x, aPt.y);
    ctx.lineTo(cPt.x, cPt.y);
    ctx.lineTo(bPt.x, bPt.y);
    ctx.stroke();

    ctx.strokeStyle = "#0f766e";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(aPt.x, aPt.y);
    ctx.lineTo(bPt.x, bPt.y);
    ctx.stroke();

    // Right angle at C
    ctx.strokeStyle = "#e05d44";
    ctx.lineWidth = 1.8;
    ctx.strokeRect(cPt.x, cPt.y, 16, 16);

    [
      { p: cPt, lbl: "C (تقاطع)" },
      { p: aPt, lbl: "A" },
      { p: bPt, lbl: "B" },
    ].forEach(({ p, lbl }) => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
      ctx.fillStyle = "#e05d44";
      ctx.fill();
      drawLabelBadge(ctx, lbl, p.x, p.y - 18);
    });

    drawLabelBadge(ctx, l1 || "x", (cPt.x + aPt.x) / 2, cPt.y - 18);
    drawLabelBadge(ctx, l2 || "y", cPt.x - 26, (cPt.y + bPt.y) / 2);
    drawLabelBadge(ctx, l3 || "z", (aPt.x + bPt.x) / 2 + 18, (aPt.y + bPt.y) / 2 + 16, "#0f766e");
    formula = `z² = x² + y²   |   z(dz/dt) = x(dx/dt) + y(dy/dt)`;
  } else {
    // دوائر متحدة المركز (مثال الموجات الدائرية ص134 في 2026_MT12_SE1)
    [44, 82, 124].forEach((rad, i) => {
      ctx.strokeStyle = i === 2 ? "#0f766e" : "rgba(15, 118, 110, 0.55)";
      ctx.lineWidth = i === 2 ? 2.6 : 1.8;
      ctx.setLineDash(i === 2 ? [] : [5, 4]);
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.stroke();
    });
    ctx.setLineDash([]);
    ctx.strokeStyle = "#e05d44";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + 124, cy);
    ctx.stroke();
    drawLabelBadge(ctx, `r = ${l1}`, cx + 62, cy - 16, "#e05d44");
    drawLabelBadge(ctx, l2 ? `dr/dt = ${l2}` : "dr/dt", cx + 158, cy, "#0f766e");
    formula = `C = 2πr   |   A = πr²   |   dA/dt = 2πr(dr/dt)`;
  }

  if (spec.showFormula && formula) {
    drawLabelBadge(ctx, formula, CANVAS_W / 2, 22, "#0f231f");
  }
};
