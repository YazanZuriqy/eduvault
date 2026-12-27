import {
  compileExpression,
  computeTicks,
  computeTickStep,
  integrateSimpson,
  numericalDerivative,
} from "@/utils/mathParser";

export const CANVAS_W = 560;
export const CANVAS_H = 420;
const PAD = 42;

export const CURVE_COLORS = ["#0f766e", "#e05d44", "#2563eb", "#7c3aed", "#d97706", "#db2777"];

// Unicode Bidirectional Isolate helpers for mixed Arabic + Math strings
export const lri = (text: string): string => `\u2066${text}\u2069`;
export const rli = (text: string): string => `\u2067${text}\u2069`;

export const drawArabicText = (
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
): void => {
  ctx.save();
  ctx.direction = "rtl";
  ctx.fillText(text, x, y);
  ctx.restore();
};

export const setupCrispCanvas = (
  canvas: HTMLCanvasElement,
  w = CANVAS_W,
  h = CANVAS_H,
): CanvasRenderingContext2D | null => {
  const dpr = Math.min(window.devicePixelRatio || 2, 2);
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // Always default canvas text to LTR so mathematical symbols (|, <, >, ≤, ≥, ⟨⟩, -) never mirror or reorder on RTL pages.
  ctx.direction = "ltr";
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  return ctx;
};

interface CoordTransform {
  toPxX: (x: number) => number;
  toPxY: (y: number) => number;
  plotLeft: number;
  plotRight: number;
  plotTop: number;
  plotBottom: number;
}

export const drawCoordinateGrid = (
  ctx: CanvasRenderingContext2D,
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
  w = CANVAS_W,
  h = CANVAS_H,
): CoordTransform => {
  const plotLeft = PAD;
  const plotRight = w - PAD;
  const plotTop = PAD - 6;
  const plotBottom = h - PAD + 4;
  const plotW = plotRight - plotLeft;
  const plotH = plotBottom - plotTop;

  const toPxX = (x: number) => plotLeft + ((x - xMin) / (xMax - xMin)) * plotW;
  const toPxY = (y: number) => plotBottom - ((y - yMin) / (yMax - yMin)) * plotH;

  const xStep = computeTickStep(xMin, xMax);
  const yStep = computeTickStep(yMin, yMax);
  const xTicks = computeTicks(xMin, xMax, xStep);
  const yTicks = computeTicks(yMin, yMax, yStep);

  // Grid lines
  ctx.save();
  ctx.strokeStyle = "#e4ebe7";
  ctx.lineWidth = 1;
  xTicks.forEach((xv) => {
    const px = toPxX(xv);
    ctx.beginPath();
    ctx.moveTo(px, plotTop);
    ctx.lineTo(px, plotBottom);
    ctx.stroke();
  });
  yTicks.forEach((yv) => {
    const py = toPxY(yv);
    ctx.beginPath();
    ctx.moveTo(plotLeft, py);
    ctx.lineTo(plotRight, py);
    ctx.stroke();
  });

  // Outer border
  ctx.strokeStyle = "#cbd7d1";
  ctx.strokeRect(plotLeft, plotTop, plotW, plotH);
  ctx.restore();

  const hasXAxis = yMin <= 0 && yMax >= 0;
  const hasYAxis = xMin <= 0 && xMax >= 0;
  const zeroX = toPxX(0);
  const zeroY = toPxY(0);
  const labelBaseY = hasXAxis ? zeroY : plotBottom;
  const labelBaseX = hasYAxis ? zeroX : plotLeft;

  // Principal axes
  ctx.save();
  ctx.strokeStyle = "#0f231f";
  ctx.lineWidth = 1.8;
  if (hasXAxis) {
    ctx.beginPath();
    ctx.moveTo(plotLeft, zeroY);
    ctx.lineTo(plotRight, zeroY);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(plotRight - 7, zeroY - 4);
    ctx.lineTo(plotRight, zeroY);
    ctx.lineTo(plotRight - 7, zeroY + 4);
    ctx.stroke();
  }
  if (hasYAxis) {
    ctx.beginPath();
    ctx.moveTo(zeroX, plotBottom);
    ctx.lineTo(zeroX, plotTop);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(zeroX - 4, plotTop + 7);
    ctx.lineTo(zeroX, plotTop);
    ctx.lineTo(zeroX + 4, plotTop + 7);
    ctx.stroke();
  }

  // Axis letters
  ctx.fillStyle = "#0f231f";
  ctx.font = "italic bold 13px Georgia, serif";
  if (hasXAxis) {
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("x", plotRight + 7, zeroY);
  }
  if (hasYAxis) {
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText("y", zeroX, plotTop - 5);
  }

  // Tick labels
  ctx.fillStyle = "#4b645d";
  ctx.font = "600 10.5px 'Space Grotesk', system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  xTicks.forEach((xv) => {
    if (Math.abs(xv) < 1e-9 && hasYAxis) return;
    const px = toPxX(xv);
    ctx.strokeStyle = "#6c827b";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px, labelBaseY - 3);
    ctx.lineTo(px, labelBaseY + 3);
    ctx.stroke();
    ctx.fillText(Number.isInteger(xv) ? String(xv) : xv.toFixed(1), px, labelBaseY + 5);
  });

  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  yTicks.forEach((yv) => {
    if (Math.abs(yv) < 1e-9 && hasXAxis) return;
    const py = toPxY(yv);
    ctx.strokeStyle = "#6c827b";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(labelBaseX - 3, py);
    ctx.lineTo(labelBaseX + 3, py);
    ctx.stroke();
    ctx.fillText(Number.isInteger(yv) ? String(yv) : yv.toFixed(1), labelBaseX - 6, py);
  });

  if (hasXAxis && hasYAxis) {
    ctx.textAlign = "right";
    ctx.textBaseline = "top";
    ctx.fillText("0", zeroX - 5, zeroY + 4);
  }
  ctx.restore();

  return { toPxX, toPxY, plotLeft, plotRight, plotTop, plotBottom };
};

// =========================================================================
// 1. FUNCTIONS, PIECEWISE, ASYMPTOTES & TANGENT LINE
// =========================================================================
export interface FunctionPieceSpec {
  key: string;
  expression: string;
  domainMin: string;
  domainMax: string;
  minClosed: boolean;
  maxClosed: boolean;
}

export interface FunctionsPlotSpec {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  pieces: FunctionPieceSpec[];
  vAsymptotes: string; // comma-separated numbers
  hAsymptotes: string;
  tangentX: string;
  customPoints: string; // format: A(1,2); B(-1,0)
  openHoles?: string; // format: (1,2); (-2,0) — ثغرات مفتوحة لأسئلة النهايات والاتصال
  showLegend: boolean;
}

export const renderFunctionsPlot = (canvas: HTMLCanvasElement, spec: FunctionsPlotSpec): string | null => {
  const ctx = setupCrispCanvas(canvas);
  if (!ctx) return "تعذر تهيئة لوحة الرسم.";
  if (spec.xMin >= spec.xMax || spec.yMin >= spec.yMax) return "تأكد أن الحد الأدنى للمحاور أقل من الحد الأعلى.";

  const { toPxX, toPxY, plotLeft, plotRight, plotTop, plotBottom } = drawCoordinateGrid(
    ctx,
    spec.xMin,
    spec.xMax,
    spec.yMin,
    spec.yMax,
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(plotLeft, plotTop, plotRight - plotLeft, plotBottom - plotTop);
  ctx.clip();

  // Asymptotes
  const parseNumList = (raw: string) =>
    raw
      .split(",")
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n));

  ctx.save();
  ctx.strokeStyle = "#dc2626";
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 5]);
  parseNumList(spec.vAsymptotes).forEach((vx) => {
    const px = toPxX(vx);
    ctx.beginPath();
    ctx.moveTo(px, plotTop);
    ctx.lineTo(px, plotBottom);
    ctx.stroke();
    ctx.fillStyle = "#dc2626";
    ctx.font = "bold 11px 'Space Grotesk', sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(`x = ${vx}`, px + 4, plotTop + 14);
  });
  parseNumList(spec.hAsymptotes).forEach((hy) => {
    const py = toPxY(hy);
    ctx.beginPath();
    ctx.moveTo(plotLeft, py);
    ctx.lineTo(plotRight, py);
    ctx.stroke();
    ctx.fillStyle = "#dc2626";
    ctx.font = "bold 11px 'Space Grotesk', sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(`y = ${hy}`, plotLeft + 6, py - 6);
  });
  ctx.restore();

  // Plot curves
  const compiledFns: ((x: number) => number)[] = [];
  const ySpan = spec.yMax - spec.yMin;

  try {
    spec.pieces.forEach((piece, idx) => {
      if (!piece.expression.trim()) return;
      const fn = compileExpression(piece.expression);
      compiledFns.push(fn);
      const color = CURVE_COLORS[idx % CURVE_COLORS.length];

      const dMin = piece.domainMin.trim() ? Number(piece.domainMin) : spec.xMin;
      const dMax = piece.domainMax.trim() ? Number(piece.domainMax) : spec.xMax;
      if (Number.isNaN(dMin) || Number.isNaN(dMax) || dMin >= dMax) return;

      const samples = 520;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.6;
      let drawing = false;
      let prevY: number | null = null;

      for (let i = 0; i <= samples; i += 1) {
        const x = dMin + (i / samples) * (dMax - dMin);
        const y = fn(x);
        const isJump = prevY !== null && Math.abs(y - prevY) > ySpan * 0.9;

        if (!Number.isFinite(y) || y < spec.yMin - ySpan * 2 || y > spec.yMax + ySpan * 2 || isJump) {
          if (drawing) ctx.stroke();
          drawing = false;
          prevY = Number.isFinite(y) ? y : null;
          continue;
        }

        const px = toPxX(x);
        const py = toPxY(y);
        if (!drawing) {
          ctx.beginPath();
          ctx.moveTo(px, py);
          drawing = true;
        } else {
          ctx.lineTo(px, py);
        }
        prevY = y;
      }
      if (drawing) ctx.stroke();

      // Open/Closed endpoints when explicit domain is provided
      const endpoints: { x: number; closed: boolean }[] = [];
      if (piece.domainMin.trim()) endpoints.push({ x: dMin, closed: piece.minClosed });
      if (piece.domainMax.trim()) endpoints.push({ x: dMax, closed: piece.maxClosed });

      endpoints.forEach(({ x, closed }) => {
        const y = fn(x);
        if (!Number.isFinite(y)) return;
        const px = toPxX(x);
        const py = toPxY(y);
        ctx.beginPath();
        ctx.arc(px, py, 4.6, 0, Math.PI * 2);
        ctx.fillStyle = closed ? color : "#ffffff";
        ctx.fill();
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = color;
        ctx.stroke();
      });
    });

    // Tangent line on first curve at x0
    if (spec.tangentX.trim() && compiledFns[0]) {
      const x0 = Number(spec.tangentX);
      if (Number.isFinite(x0)) {
        const y0 = compiledFns[0](x0);
        const slope = numericalDerivative(compiledFns[0], x0);
        if (Number.isFinite(y0) && Number.isFinite(slope)) {
          const tY1 = y0 + slope * (spec.xMin - x0);
          const tY2 = y0 + slope * (spec.xMax - x0);
          ctx.save();
          ctx.strokeStyle = "#d97706";
          ctx.lineWidth = 2;
          ctx.setLineDash([7, 4]);
          ctx.beginPath();
          ctx.moveTo(toPxX(spec.xMin), toPxY(tY1));
          ctx.lineTo(toPxX(spec.xMax), toPxY(tY2));
          ctx.stroke();
          ctx.restore();

          ctx.beginPath();
          ctx.arc(toPxX(x0), toPxY(y0), 5, 0, Math.PI * 2);
          ctx.fillStyle = "#d97706";
          ctx.fill();
          ctx.fillStyle = "#92400e";
          ctx.font = "bold 11px 'Space Grotesk', sans-serif";
          ctx.textAlign = "left";
          ctx.fillText(`m = ${slope.toFixed(2)}`, toPxX(x0) + 8, toPxY(y0) - 8);
        }
      }
    }

    // Custom labeled points: e.g. A(1,2); B(-2,3)
    if (spec.customPoints.trim()) {
      const pointRegex = /([A-Za-z0-9_]*)\s*\(\s*(-?\d*\.?\d+)\s*,\s*(-?\d*\.?\d+)\s*\)/g;
      for (const match of spec.customPoints.matchAll(pointRegex)) {
        const label = match[1] || "";
        const pxVal = Number(match[2]);
        const pyVal = Number(match[3]);
        if (!Number.isFinite(pxVal) || !Number.isFinite(pyVal)) continue;
        const px = toPxX(pxVal);
        const py = toPxY(pyVal);
        ctx.beginPath();
        ctx.arc(px, py, 4.8, 0, Math.PI * 2);
        ctx.fillStyle = "#0f231f";
        ctx.fill();
        ctx.fillStyle = "#0f231f";
        ctx.font = "bold 11.5px 'Space Grotesk', sans-serif";
        ctx.textAlign = "left";
        ctx.fillText(`${label}(${pxVal}, ${pyVal})`, px + 7, py - 7);
      }
    }
    // Open Holes for Limits & Continuity questions (Grade 11 Academic)
    if (spec.openHoles?.trim()) {
      const holeRegex = /\(\s*(-?\d*\.?\d+)\s*,\s*(-?\d*\.?\d+)\s*\)/g;
      for (const match of spec.openHoles.matchAll(holeRegex)) {
        const hx = Number(match[1]);
        const hy = Number(match[2]);
        if (!Number.isFinite(hx) || !Number.isFinite(hy)) continue;
        const px = toPxX(hx);
        const py = toPxY(hy);
        ctx.beginPath();
        ctx.arc(px, py, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = "#ffffff";
        ctx.fill();
        ctx.strokeStyle = "#e05d44";
        ctx.lineWidth = 2.4;
        ctx.stroke();
      }
    }
  } catch {
    ctx.restore();
    return "تعذر تفسير أحد التعابير الرياضية. تأكد من صحة الأقواس والدوال.";
  }

  ctx.restore();

  // Legend box
  if (spec.showLegend && spec.pieces.some((p) => p.expression.trim())) {
    ctx.save();
    let yCursor = plotTop + 14;
    spec.pieces.forEach((piece, idx) => {
      if (!piece.expression.trim()) return;
      const color = CURVE_COLORS[idx % CURVE_COLORS.length];
      const text = `f${spec.pieces.length > 1 ? idx + 1 : ""}(x) = ${piece.expression}`;
      ctx.font = "bold 11.5px 'Space Grotesk', sans-serif";
      const metrics = ctx.measureText(text);
      ctx.fillStyle = "rgba(255,255,255,0.92)";
      ctx.fillRect(plotRight - metrics.width - 28, yCursor - 10, metrics.width + 22, 18);
      ctx.fillStyle = color;
      ctx.fillRect(plotRight - metrics.width - 24, yCursor - 4, 10, 4);
      ctx.fillStyle = "#0f231f";
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillText(text, plotRight - 10, yCursor - 1);
      yCursor += 20;
    });
    ctx.restore();
  }

  return null;
};

// =========================================================================
// 2. AREA UNDER CURVE & BETWEEN TWO CURVES (DEFINITE INTEGRAL + RIEMANN)
// =========================================================================
export type RiemannMode = "none" | "left" | "right" | "midpoint" | "trapezoid";

export interface AreaUnderCurveSpec {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  fExpr: string;
  gExpr: string; // default "0"
  a: number;
  b: number;
  riemannMode: RiemannMode;
  riemannN: number;
  showNumericValue: boolean;
}

export interface AreaResult {
  signedIntegral: number;
  geometricArea: number;
  error: string | null;
}

export const renderAreaUnderCurve = (canvas: HTMLCanvasElement, spec: AreaUnderCurveSpec): AreaResult => {
  const ctx = setupCrispCanvas(canvas);
  if (!ctx) return { signedIntegral: 0, geometricArea: 0, error: "تعذر تهيئة اللوحة." };
  if (spec.xMin >= spec.xMax || spec.yMin >= spec.yMax) {
    return { signedIntegral: 0, geometricArea: 0, error: "حدود المحاور غير صالحة." };
  }
  if (spec.a >= spec.b) {
    return { signedIntegral: 0, geometricArea: 0, error: "الحد السفلي a يجب أن يكون أقل من الحد العلوي b." };
  }

  const { toPxX, toPxY, plotLeft, plotRight, plotTop, plotBottom } = drawCoordinateGrid(
    ctx,
    spec.xMin,
    spec.xMax,
    spec.yMin,
    spec.yMax,
  );

  let f: (x: number) => number;
  let g: (x: number) => number;
  try {
    f = compileExpression(spec.fExpr);
    g = compileExpression(spec.gExpr.trim() || "0");
  } catch {
    return { signedIntegral: 0, geometricArea: 0, error: "تحقق من صيغة الاقتران f(x) أو g(x)." };
  }

  const signedIntegral = integrateSimpson((x) => f(x) - g(x), spec.a, spec.b, 400);
  const geometricArea = integrateSimpson((x) => Math.abs(f(x) - g(x)), spec.a, spec.b, 400);

  ctx.save();
  ctx.beginPath();
  ctx.rect(plotLeft, plotTop, plotRight - plotLeft, plotBottom - plotTop);
  ctx.clip();

  // Shaded area polygon
  const fillSteps = 260;
  for (let i = 0; i < fillSteps; i += 1) {
    const x1 = spec.a + (i / fillSteps) * (spec.b - spec.a);
    const x2 = spec.a + ((i + 1) / fillSteps) * (spec.b - spec.a);
    const f1 = f(x1);
    const f2 = f(x2);
    const g1 = g(x1);
    const g2 = g(x2);
    if (![f1, f2, g1, g2].every(Number.isFinite)) continue;

    const positive = (f1 + f2) / 2 >= (g1 + g2) / 2;
    ctx.fillStyle = positive ? "rgba(15, 118, 110, 0.28)" : "rgba(224, 93, 68, 0.26)";
    ctx.beginPath();
    ctx.moveTo(toPxX(x1), toPxY(f1));
    ctx.lineTo(toPxX(x2), toPxY(f2));
    ctx.lineTo(toPxX(x2), toPxY(g2));
    ctx.lineTo(toPxX(x1), toPxY(g1));
    ctx.closePath();
    ctx.fill();
  }

  // Optional Riemann rectangles / trapezoids
  if (spec.riemannMode !== "none") {
    const n = Math.min(40, Math.max(2, Math.round(spec.riemannN)));
    const dx = (spec.b - spec.a) / n;
    ctx.strokeStyle = "#0b5d57";
    ctx.fillStyle = "rgba(212, 239, 88, 0.34)";
    ctx.lineWidth = 1.4;

    for (let i = 0; i < n; i += 1) {
      const xl = spec.a + i * dx;
      const xr = xl + dx;
      if (spec.riemannMode === "trapezoid") {
        const yl = f(xl);
        const yr = f(xr);
        const gl = g(xl);
        const gr = g(xr);
        if (![yl, yr, gl, gr].every(Number.isFinite)) continue;
        ctx.beginPath();
        ctx.moveTo(toPxX(xl), toPxY(gl));
        ctx.lineTo(toPxX(xl), toPxY(yl));
        ctx.lineTo(toPxX(xr), toPxY(yr));
        ctx.lineTo(toPxX(xr), toPxY(gr));
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        const sampleX =
          spec.riemannMode === "left" ? xl : spec.riemannMode === "right" ? xr : (xl + xr) / 2;
        const yTop = f(sampleX);
        const yBot = g(sampleX);
        if (!Number.isFinite(yTop) || !Number.isFinite(yBot)) continue;
        const pxL = toPxX(xl);
        const pxR = toPxX(xr);
        const pyTop = toPxY(yTop);
        const pyBot = toPxY(yBot);
        ctx.fillRect(pxL, Math.min(pyTop, pyBot), pxR - pxL, Math.abs(pyBot - pyTop));
        ctx.strokeRect(pxL, Math.min(pyTop, pyBot), pxR - pxL, Math.abs(pyBot - pyTop));
      }
    }
  }

  // Boundary vertical lines x=a and x=b
  ctx.save();
  ctx.strokeStyle = "#0f231f";
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 4]);
  [spec.a, spec.b].forEach((bound) => {
    const px = toPxX(bound);
    const yA = f(bound);
    const yB = g(bound);
    if (Number.isFinite(yA) && Number.isFinite(yB)) {
      ctx.beginPath();
      ctx.moveTo(px, toPxY(Math.min(0, yA, yB)));
      ctx.lineTo(px, toPxY(Math.max(0, yA, yB)));
      ctx.stroke();
    }
  });
  ctx.restore();

  // Draw f(x) and g(x) curves
  const drawCurve = (fn: (x: number) => number, color: string, dashed = false) => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.6;
    if (dashed) ctx.setLineDash([6, 4]);
    let drawing = false;
    const samples = 460;
    for (let i = 0; i <= samples; i += 1) {
      const x = spec.xMin + (i / samples) * (spec.xMax - spec.xMin);
      const y = fn(x);
      if (!Number.isFinite(y) || Math.abs(y) > (spec.yMax - spec.yMin) * 4) {
        if (drawing) ctx.stroke();
        drawing = false;
        continue;
      }
      const px = toPxX(x);
      const py = toPxY(y);
      if (!drawing) {
        ctx.beginPath();
        ctx.moveTo(px, py);
        drawing = true;
      } else {
        ctx.lineTo(px, py);
      }
    }
    if (drawing) ctx.stroke();
    ctx.restore();
  };

  drawCurve(f, "#0f766e");
  if (spec.gExpr.trim() && spec.gExpr.trim() !== "0") {
    drawCurve(g, "#e05d44");
  }

  // Highlight a and b labels on x-axis
  ctx.fillStyle = "#0f231f";
  ctx.font = "bold 12px 'Space Grotesk', sans-serif";
  ctx.textAlign = "center";
  const axisY = spec.yMin <= 0 && spec.yMax >= 0 ? toPxY(0) : plotBottom;
  ctx.fillText(`a = ${spec.a}`, toPxX(spec.a), Math.min(plotBottom - 8, axisY + 22));
  ctx.fillText(`b = ${spec.b}`, toPxX(spec.b), Math.min(plotBottom - 8, axisY + 22));

  ctx.restore();

  // Top badge with equations and optional numeric result
  ctx.save();
  const labelText =
    spec.gExpr.trim() && spec.gExpr.trim() !== "0"
      ? `f(x) = ${spec.fExpr}   |   g(x) = ${spec.gExpr}   |   [${spec.a}, ${spec.b}]`
      : `f(x) = ${spec.fExpr}   |   [${spec.a}, ${spec.b}]`;
  ctx.font = "bold 11.5px 'Space Grotesk', sans-serif";
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.fillRect(plotLeft + 8, plotTop + 6, Math.min(plotRight - plotLeft - 16, ctx.measureText(labelText).width + 18), 22);
  ctx.fillStyle = "#0f231f";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(labelText, plotLeft + 16, plotTop + 17);

  if (spec.showNumericValue) {
    const resText = `Area = ${geometricArea.toFixed(3)}   |   Integral = ${signedIntegral.toFixed(3)}`;
    const rw = ctx.measureText(resText).width + 18;
    ctx.fillStyle = "#0f231f";
    ctx.fillRect(plotRight - rw - 8, plotTop + 6, rw, 22);
    ctx.fillStyle = "#d4ef58";
    ctx.textAlign = "right";
    ctx.fillText(resText, plotRight - 16, plotTop + 17);
  }
  ctx.restore();

  return { signedIntegral, geometricArea, error: null };
};

// =========================================================================
// 3. 3D SOLIDS OF REVOLUTION (DISK & WASHER METHOD)
// =========================================================================
export interface SolidRevolutionSpec {
  outerExpr: string;
  innerExpr: string; // empty or "0" for disk method
  a: number;
  b: number;
  axis: "x" | "y" | "y=k" | "x=k";
  axisK: number;
  tiltDeg: number; // 12..45
  sliceT: number; // 0.1..0.9 position of highlighted disk/washer
  showSlice: boolean;
  showVolume: boolean;
}

export interface RevolutionResult {
  volume: number;
  volumeOverPi: number;
  error: string | null;
}

export const renderSolidOfRevolution = (
  canvas: HTMLCanvasElement,
  spec: SolidRevolutionSpec,
): RevolutionResult => {
  const ctx = setupCrispCanvas(canvas);
  if (!ctx) return { volume: 0, volumeOverPi: 0, error: "تعذر تهيئة اللوحة." };
  if (spec.a >= spec.b) {
    return { volume: 0, volumeOverPi: 0, error: "يجب أن يكون a أقل من b." };
  }

  let f: (x: number) => number;
  let g: (x: number) => number;
  try {
    f = compileExpression(spec.outerExpr);
    g = compileExpression(spec.innerExpr.trim() || "0");
  } catch {
    return { volume: 0, volumeOverPi: 0, error: "تحقق من صيغة الاقتران الخارجي أو الداخلي." };
  }

  const k = spec.axis === "y=k" || spec.axis === "x=k" ? spec.axisK : 0;
  const hasInner = Boolean(spec.innerExpr.trim() && spec.innerExpr.trim() !== "0");
  const isVerticalAxis = spec.axis === "y" || spec.axis === "x=k";

  // Compute Volume
  let volumeOverPi = 0;
  if (isVerticalAxis) {
    // Cylindrical Shells around x = k: V = 2π ∫ |x - k| |f(x) - g(x)| dx
    volumeOverPi =
      2 * integrateSimpson((x) => Math.abs(x - k) * Math.abs(f(x) - g(x)), spec.a, spec.b, 360);
  } else {
    // Disk / Washer around y = k: V = π ∫ |R^2 - r^2| dx
    volumeOverPi = integrateSimpson(
      (x) => {
        const R = Math.abs(f(x) - k);
        const r = hasInner ? Math.abs(g(x) - k) : 0;
        return Math.abs(R * R - r * r);
      },
      spec.a,
      spec.b,
      360,
    );
  }
  const volume = Math.PI * volumeOverPi;

  // Sample profile to auto-fit viewport
  const N = 48;
  const xs: number[] = [];
  const Rs: number[] = [];
  const rs: number[] = [];
  let maxR = 0.5;

  for (let i = 0; i <= N; i += 1) {
    const x = spec.a + (i / N) * (spec.b - spec.a);
    const R = isVerticalAxis ? Math.abs(f(x)) : Math.abs(f(x) - k);
    const r = hasInner ? (isVerticalAxis ? Math.abs(g(x)) : Math.abs(g(x) - k)) : 0;
    const safeR = Number.isFinite(R) ? Math.min(R, 30) : 0;
    const safeRIn = Number.isFinite(r) ? Math.min(r, 30) : 0;
    xs.push(x);
    Rs.push(safeR);
    rs.push(safeRIn);
    maxR = Math.max(maxR, safeR, safeRIn);
  }

  const tilt = Math.max(0.18, Math.min(0.55, Math.sin((spec.tiltDeg * Math.PI) / 180)));

  if (!isVerticalAxis) {
    // Horizontal revolution around x-axis or y = k
    const leftX = 76;
    const rightX = CANVAS_W - 76;
    const centerY = CANVAS_H / 2 + 10;
    const maxRadiusPx = 128;
    const scaleY = maxRadiusPx / maxR;
    const toScreenX = (x: number) => leftX + ((x - spec.a) / (spec.b - spec.a)) * (rightX - leftX);

    // Axis of rotation line
    ctx.save();
    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 1.4;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(32, centerY);
    ctx.lineTo(CANVAS_W - 28, centerY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#0f231f";
    ctx.font = "italic bold 12.5px Georgia, serif";
    ctx.textAlign = "right";
    ctx.fillText(spec.axis === "x" ? "axis: y = 0" : `axis: y = ${k}`, CANVAS_W - 18, centerY - 8);
    ctx.restore();

    // Shaded silhouette body
    ctx.save();
    const grad = ctx.createLinearGradient(0, centerY - maxRadiusPx, 0, centerY + maxRadiusPx);
    grad.addColorStop(0, "rgba(15, 118, 110, 0.34)");
    grad.addColorStop(0.45, "rgba(92, 181, 191, 0.16)");
    grad.addColorStop(1, "rgba(15, 35, 31, 0.30)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    for (let i = 0; i <= N; i += 1) {
      const px = toScreenX(xs[i]);
      const py = centerY - Rs[i] * scaleY;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    for (let i = N; i >= 0; i -= 1) {
      const px = toPxSafe(toScreenX(xs[i]));
      const py = centerY + Rs[i] * scaleY;
      ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Cross-section ellipses (back to front)
    const ringCount = 9;
    for (let m = 0; m <= ringCount; m += 1) {
      const idx = Math.round((m / ringCount) * N);
      const px = toScreenX(xs[idx]);
      const ry = Rs[idx] * scaleY;
      const rx = ry * tilt;

      if (ry > 1) {
        ctx.save();
        ctx.strokeStyle = m === 0 || m === ringCount ? "#0f766e" : "rgba(15, 118, 110, 0.45)";
        ctx.lineWidth = m === 0 || m === ringCount ? 2.1 : 1.15;
        ctx.beginPath();
        ctx.ellipse(px, centerY, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (hasInner && rs[idx] * scaleY > 1) {
        const iry = rs[idx] * scaleY;
        const irx = iry * tilt;
        ctx.save();
        ctx.strokeStyle = "rgba(224, 93, 68, 0.72)";
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.ellipse(px, centerY, irx, iry, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Highlighted Disk / Washer slice
    if (spec.showSlice) {
      const sliceIdx = Math.max(1, Math.min(N - 1, Math.round(spec.sliceT * N)));
      const sx = toScreenX(xs[sliceIdx]);
      const outerRy = Rs[sliceIdx] * scaleY;
      const outerRx = outerRy * tilt;
      const innerRy = hasInner ? rs[sliceIdx] * scaleY : 0;
      const innerRx = innerRy * tilt;

      ctx.save();
      ctx.fillStyle = "rgba(212, 239, 88, 0.48)";
      ctx.strokeStyle = "#b45309";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(sx, centerY, outerRx, outerRy, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (hasInner && innerRy > 1) {
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = "#e05d44";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(sx, centerY, innerRx, innerRy, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Radius indicator arrow
      ctx.strokeStyle = "#0f231f";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(sx, centerY);
      ctx.lineTo(sx, centerY - outerRy);
      ctx.stroke();
      ctx.fillStyle = "#0f231f";
      ctx.font = "bold 11.5px 'Space Grotesk', sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("R(x)", sx + 5, centerY - outerRy / 2);
      ctx.restore();
    }

    // Upper & lower profile outlines
    ctx.save();
    ctx.strokeStyle = "#0f231f";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let i = 0; i <= N; i += 1) {
      const px = toScreenX(xs[i]);
      const py = centerY - Rs[i] * scaleY;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    ctx.strokeStyle = "rgba(15, 35, 31, 0.65)";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let i = 0; i <= N; i += 1) {
      const px = toScreenX(xs[i]);
      const py = centerY + Rs[i] * scaleY;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();

    // Bounds markers a and b
    ctx.fillStyle = "#4b645d";
    ctx.font = "bold 12px 'Space Grotesk', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`x = ${spec.a}`, leftX, CANVAS_H - 18);
    ctx.fillText(`x = ${spec.b}`, rightX, CANVAS_H - 18);
  } else {
    // Vertical revolution around y-axis or x = k (Cylindrical Shells)
    const centerX = CANVAS_W / 2;
    const baseY = CANVAS_H - 64;
    const topY = 74;
    const maxDistX = Math.max(Math.abs(spec.a - k), Math.abs(spec.b - k), 0.5);
    const scaleX = 165 / maxDistX;
    const scaleY = (baseY - topY) / maxR;

    // Vertical axis
    ctx.save();
    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(centerX, 34);
    ctx.lineTo(centerX, CANVAS_H - 22);
    ctx.stroke();
    ctx.fillStyle = "#0f231f";
    ctx.font = "italic bold 13px Georgia, serif";
    ctx.textAlign = "left";
    ctx.fillText(spec.axis === "y" ? "axis: x = 0" : `axis: x = ${k}`, centerX + 8, 44);
    ctx.restore();

    // Concentric shell rings
    const shells = 7;
    for (let m = shells; m >= 1; m -= 1) {
      const idx = Math.round((m / shells) * N);
      const radiusPx = Math.abs(xs[idx] - k) * scaleX;
      const heightPx = Math.max(0, (Rs[idx] - rs[idx]) * scaleY);
      const yBottom = baseY - rs[idx] * scaleY;
      const yTop = yBottom - heightPx;
      const ry = radiusPx * tilt;
      if (radiusPx < 2) continue;

      ctx.save();
      ctx.fillStyle = m % 2 === 0 ? "rgba(15, 118, 110, 0.14)" : "rgba(92, 181, 191, 0.14)";
      ctx.strokeStyle = "rgba(15, 118, 110, 0.55)";
      ctx.lineWidth = 1.4;
      ctx.fillRect(centerX - radiusPx, yTop, radiusPx * 2, heightPx);
      ctx.beginPath();
      ctx.ellipse(centerX, yTop, radiusPx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(centerX, yBottom, radiusPx, ry, 0, 0, Math.PI);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Header & optional volume badge
  ctx.save();
  ctx.font = "bold 11.5px 'Space Grotesk', sans-serif";
  const eqTitle = hasInner
    ? `R(x) = ${spec.outerExpr}  |  r(x) = ${spec.innerExpr}  |  [${spec.a}, ${spec.b}]`
    : `f(x) = ${spec.outerExpr}  |  [${spec.a}, ${spec.b}]`;
  ctx.fillStyle = "#0f231f";
  ctx.textAlign = "left";
  ctx.fillText(eqTitle, 18, 22);

  if (spec.showVolume) {
    const volText = `V = ${volumeOverPi.toFixed(2)}π ≈ ${volume.toFixed(2)}`;
    const vw = ctx.measureText(volText).width + 18;
    ctx.fillStyle = "#0f231f";
    ctx.fillRect(CANVAS_W - vw - 14, 8, vw, 24);
    ctx.fillStyle = "#d4ef58";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText(volText, CANVAS_W - 23, 20);
  }
  ctx.restore();

  return { volume, volumeOverPi, error: null };
};

const toPxSafe = (v: number) => (Number.isFinite(v) ? v : 0);

// =========================================================================
// 4. 2D GEOMETRY & TRIGONOMETRY SHAPES
// =========================================================================
export type Shape2DKind =
  | "right-triangle"
  | "triangle"
  | "circle-sector"
  | "rectangle"
  | "parallelogram"
  | "trapezoid"
  | "polygon"
  | "unit-circle";

export interface Geometry2DSpec {
  kind: Shape2DKind;
  a: number; // base / radius / width
  b: number; // height / second base / side
  angleDeg: number; // theta / central angle / polygon sides
  labelA: string;
  labelB: string;
  labelC: string;
  showFormulas: boolean;
  showAuxiliary: boolean; // altitude / diagonal / tangent
}

export const drawLabelBadge = (
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color = "#0f231f",
) => {
  if (!text.trim()) return;
  ctx.save();
  const isArabicLead = /^[\s\u0600-\u06FF]/.test(text) && /[\u0600-\u06FF]/.test(text);
  ctx.direction = isArabicLead ? "rtl" : "ltr";
  ctx.font = "bold 13px 'Space Grotesk', 'Segoe UI Symbol', 'Cairo', sans-serif";
  const w = ctx.measureText(text).width + 14;
  ctx.fillStyle = "rgba(255,255,255,0.94)";
  ctx.fillRect(x - w / 2, y - 11, w, 22);
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, y);
  ctx.restore();
};

export const renderGeometry2D = (canvas: HTMLCanvasElement, spec: Geometry2DSpec): void => {
  const ctx = setupCrispCanvas(canvas);
  if (!ctx) return;

  const cx = CANVAS_W / 2;
  const cy = CANVAS_H / 2 + 12;
  const a = Math.max(1, spec.a);
  const b = Math.max(1, spec.b);
  const lA = spec.labelA.trim() || String(a);
  const lB = spec.labelB.trim() || String(b);

  ctx.save();
  ctx.strokeStyle = "#0f231f";
  ctx.lineWidth = 2.4;
  ctx.fillStyle = "rgba(15, 118, 110, 0.14)";

  let summaryText = "";

  if (spec.kind === "right-triangle") {
    const scale = Math.min(280 / a, 210 / b);
    const w = a * scale;
    const h = b * scale;
    const x0 = cx - w / 2;
    const y0 = cy + h / 2;

    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + w, y0);
    ctx.lineTo(x0, y0 - h);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Right angle square
    ctx.strokeStyle = "#e05d44";
    ctx.lineWidth = 1.8;
    ctx.strokeRect(x0, y0 - 18, 18, 18);

    // Angle arc at bottom-right
    ctx.beginPath();
    ctx.arc(x0 + w, y0, 30, Math.PI, Math.PI + Math.atan2(h, w));
    ctx.stroke();

    const hyp = Math.hypot(a, b);
    drawLabelBadge(ctx, lA, x0 + w / 2, y0 + 20);
    drawLabelBadge(ctx, lB, x0 - 24, y0 - h / 2);
    drawLabelBadge(ctx, spec.labelC.trim() || hyp.toFixed(2), x0 + w / 2 + 22, y0 - h / 2 - 14, "#0f766e");
    drawLabelBadge(ctx, "θ", x0 + w - 42, y0 - 12, "#e05d44");
    summaryText = `Area = ${((a * b) / 2).toFixed(2)}   |   c = ${hyp.toFixed(2)}`;
  } else if (spec.kind === "triangle") {
    const w = 290;
    const h = 210;
    const x1 = cx - w / 2;
    const y1 = cy + h / 2;
    const x2 = cx + w / 2;
    const y2 = y1;
    const apexX = cx - w * 0.12;
    const apexY = cy - h / 2;

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineTo(apexX, apexY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (spec.showAuxiliary) {
      ctx.save();
      ctx.strokeStyle = "#e05d44";
      ctx.lineWidth = 1.8;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(apexX, apexY);
      ctx.lineTo(apexX, y1);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeRect(apexX, y1 - 14, 14, 14);
      ctx.restore();
      drawLabelBadge(ctx, `h = ${lB}`, apexX + 28, (apexY + y1) / 2, "#e05d44");
    }

    drawLabelBadge(ctx, lA, cx, y1 + 20);
    if (spec.labelC.trim()) drawLabelBadge(ctx, spec.labelC.trim(), (x2 + apexX) / 2 + 18, (y2 + apexY) / 2);
    summaryText = `Area = ${((a * b) / 2).toFixed(2)}`;
  } else if (spec.kind === "circle-sector") {
    const rPx = 132;
    const thetaRad = (Math.max(10, Math.min(350, spec.angleDeg)) * Math.PI) / 180;

    // Full circle outline
    ctx.beginPath();
    ctx.arc(cx, cy, rPx, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(15, 118, 110, 0.06)";
    ctx.fill();
    ctx.stroke();

    // Highlighted sector
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, rPx, -thetaRad, 0);
    ctx.closePath();
    ctx.fillStyle = "rgba(212, 239, 88, 0.45)";
    ctx.fill();
    ctx.strokeStyle = "#0f766e";
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Optional tangent line at (cx+rPx, cy)
    if (spec.showAuxiliary) {
      ctx.save();
      ctx.strokeStyle = "#e05d44";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx + rPx, cy - 115);
      ctx.lineTo(cx + rPx, cy + 115);
      ctx.stroke();
      ctx.strokeRect(cx + rPx - 14, cy - 14, 14, 14);
      ctx.restore();
    }

    // Center dot
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fillStyle = "#0f231f";
    ctx.fill();

    drawLabelBadge(ctx, `r = ${lA}`, cx + rPx / 2, cy + 16);
    drawLabelBadge(ctx, `${spec.angleDeg}°`, cx + 38, cy - 18, "#0f766e");
    const sectorArea = 0.5 * a * a * thetaRad;
    const arcLen = a * thetaRad;
    summaryText = `Sector Area = ${sectorArea.toFixed(2)}   |   Arc = ${arcLen.toFixed(2)}`;
  } else if (spec.kind === "rectangle") {
    const scale = Math.min(310 / a, 210 / b);
    const w = a * scale;
    const h = b * scale;
    const x0 = cx - w / 2;
    const y0 = cy - h / 2;

    ctx.fillRect(x0, y0, w, h);
    ctx.strokeRect(x0, y0, w, h);

    ctx.strokeStyle = "#e05d44";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x0, y0 + h - 14, 14, 14);

    if (spec.showAuxiliary) {
      ctx.save();
      ctx.strokeStyle = "#0f766e";
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x0, y0 + h);
      ctx.lineTo(x0 + w, y0);
      ctx.stroke();
      ctx.restore();
      drawLabelBadge(ctx, spec.labelC.trim() || `d = ${Math.hypot(a, b).toFixed(2)}`, cx, cy - 14, "#0f766e");
    }

    drawLabelBadge(ctx, lA, cx, y0 + h + 20);
    drawLabelBadge(ctx, lB, x0 - 24, cy);
    summaryText = `Area = ${(a * b).toFixed(2)}   |   Perimeter = ${(2 * (a + b)).toFixed(2)}`;
  } else if (spec.kind === "parallelogram") {
    const w = 260;
    const h = 175;
    const skew = 58;
    const x0 = cx - w / 2 - skew / 2;
    const y0 = cy + h / 2;

    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + w, y0);
    ctx.lineTo(x0 + w + skew, y0 - h);
    ctx.lineTo(x0 + skew, y0 - h);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (spec.showAuxiliary) {
      ctx.save();
      ctx.strokeStyle = "#e05d44";
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(x0 + skew, y0 - h);
      ctx.lineTo(x0 + skew, y0);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeRect(x0 + skew, y0 - 14, 14, 14);
      ctx.restore();
      drawLabelBadge(ctx, `h = ${lB}`, x0 + skew + 28, cy, "#e05d44");
    }

    drawLabelBadge(ctx, lA, x0 + w / 2, y0 + 20);
    summaryText = `Area = ${(a * b).toFixed(2)}`;
  } else if (spec.kind === "trapezoid") {
    const botW = 300;
    const topW = 170;
    const h = 185;
    const yBot = cy + h / 2;
    const yTop = cy - h / 2;

    ctx.beginPath();
    ctx.moveTo(cx - botW / 2, yBot);
    ctx.lineTo(cx + botW / 2, yBot);
    ctx.lineTo(cx + topW / 2, yTop);
    ctx.lineTo(cx - topW / 2, yTop);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (spec.showAuxiliary) {
      ctx.save();
      ctx.strokeStyle = "#e05d44";
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(cx - topW / 2, yTop);
      ctx.lineTo(cx - topW / 2, yBot);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeRect(cx - topW / 2, yBot - 14, 14, 14);
      ctx.restore();
      drawLabelBadge(ctx, spec.labelC.trim() || `h = ${spec.angleDeg}`, cx - topW / 2 + 28, cy, "#e05d44");
    }

    drawLabelBadge(ctx, `b₁ = ${lA}`, cx, yBot + 20);
    drawLabelBadge(ctx, `b₂ = ${lB}`, cx, yTop - 18);
    const trapArea = ((a + b) / 2) * Math.max(1, spec.angleDeg);
    summaryText = `Area = ${trapArea.toFixed(2)}`;
  } else if (spec.kind === "polygon") {
    const sides = Math.max(3, Math.min(12, Math.round(spec.angleDeg || 6)));
    const rPx = 128;
    ctx.beginPath();
    for (let i = 0; i < sides; i += 1) {
      const ang = -Math.PI / 2 + (i * 2 * Math.PI) / sides;
      const px = cx + rPx * Math.cos(ang);
      const py = cy + rPx * Math.sin(ang);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (spec.showAuxiliary) {
      const ang0 = -Math.PI / 2;
      const ang1 = -Math.PI / 2 + (2 * Math.PI) / sides;
      const mx = cx + (rPx * (Math.cos(ang0) + Math.cos(ang1))) / 2;
      const my = cy + (rPx * (Math.sin(ang0) + Math.sin(ang1))) / 2;
      ctx.save();
      ctx.strokeStyle = "#e05d44";
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(mx, my);
      ctx.stroke();
      ctx.restore();
      drawLabelBadge(ctx, "a", (cx + mx) / 2 + 12, (cy + my) / 2, "#e05d44");
    }

    drawLabelBadge(ctx, `s = ${lA} (n = ${sides})`, cx, cy + rPx + 22);
    const polyArea = (sides * a * a) / (4 * Math.tan(Math.PI / sides));
    summaryText = `Area = ${polyArea.toFixed(2)}   |   Perimeter = ${(sides * a).toFixed(2)}`;
  } else if (spec.kind === "unit-circle") {
    const rPx = 128;
    const rad = (spec.angleDeg * Math.PI) / 180;
    const cosV = Math.cos(rad);
    const sinV = Math.sin(rad);
    const px = cx + rPx * cosV;
    const py = cy - rPx * sinV;

    // Axes
    ctx.save();
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx - rPx - 36, cy);
    ctx.lineTo(cx + rPx + 36, cy);
    ctx.moveTo(cx, cy - rPx - 32);
    ctx.lineTo(cx, cy + rPx + 32);
    ctx.stroke();
    ctx.restore();

    // Unit circle
    ctx.beginPath();
    ctx.arc(cx, cy, rPx, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(15, 118, 110, 0.05)";
    ctx.fill();
    ctx.stroke();

    // Projections cos & sin
    ctx.save();
    ctx.strokeStyle = "#2563eb";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(px, cy);
    ctx.stroke();

    ctx.strokeStyle = "#e05d44";
    ctx.beginPath();
    ctx.moveTo(px, cy);
    ctx.lineTo(px, py);
    ctx.stroke();

    // Terminal ray
    ctx.strokeStyle = "#0f766e";
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(px, py);
    ctx.stroke();

    // Angle arc
    ctx.strokeStyle = "#d97706";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 32, -rad, 0, rad < 0);
    ctx.stroke();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(px, py, 5, 0, Math.PI * 2);
    ctx.fillStyle = "#0f231f";
    ctx.fill();

    drawLabelBadge(ctx, `(${cosV.toFixed(2)}, ${sinV.toFixed(2)})`, px + (cosV >= 0 ? 48 : -48), py - 14);
    drawLabelBadge(ctx, `θ = ${spec.angleDeg}°`, cx + 46, cy - 22, "#d97706");
    summaryText = `cos(${spec.angleDeg}°) = ${cosV.toFixed(3)}   |   sin(${spec.angleDeg}°) = ${sinV.toFixed(3)}`;
  }

  ctx.restore();

  if (spec.showFormulas && summaryText) {
    ctx.save();
    ctx.font = "bold 12px 'Space Grotesk', sans-serif";
    const w = ctx.measureText(summaryText).width + 20;
    ctx.fillStyle = "#0f231f";
    ctx.fillRect(CANVAS_W - w - 14, 10, w, 24);
    ctx.fillStyle = "#d4ef58";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText(summaryText, CANVAS_W - 24, 22);
    ctx.restore();
  }
};

// =========================================================================
// 5. 3D GEOMETRY SOLIDS (SOLID FRONT + DASHED BACK EDGES)
// =========================================================================
export type Shape3DKind =
  | "prism"
  | "cylinder"
  | "cone"
  | "sphere"
  | "pyramid"
  | "triangular-prism"
  | "frustum";

export interface Geometry3DSpec {
  kind: Shape3DKind;
  dim1: number; // length / radius / base
  dim2: number; // height
  dim3: number; // width / top radius
  label1: string;
  label2: string;
  label3: string;
  showMetrics: boolean;
  showAxis: boolean;
}

export const renderGeometry3D = (canvas: HTMLCanvasElement, spec: Geometry3DSpec): void => {
  const ctx = setupCrispCanvas(canvas);
  if (!ctx) return;

  const cx = CANVAS_W / 2;
  const cy = CANVAS_H / 2 + 16;
  const d1 = Math.max(1, spec.dim1);
  const d2 = Math.max(1, spec.dim2);
  const d3 = Math.max(0.5, spec.dim3);
  const l1 = spec.label1.trim() || String(d1);
  const l2 = spec.label2.trim() || String(d2);
  const l3 = spec.label3.trim() || String(d3);

  let metricsText = "";

  ctx.save();
  ctx.lineJoin = "round";

  if (spec.kind === "prism") {
    const w = 185;
    const h = 150;
    const dx = 72;
    const dy = -48;
    const x0 = cx - w / 2 - dx / 2;
    const y0 = cy + h / 2 - dy / 2;

    // Front face
    ctx.fillStyle = "rgba(15, 118, 110, 0.14)";
    ctx.fillRect(x0, y0 - h, w, h);

    // Top face
    ctx.fillStyle = "rgba(212, 239, 88, 0.25)";
    ctx.beginPath();
    ctx.moveTo(x0, y0 - h);
    ctx.lineTo(x0 + dx, y0 - h + dy);
    ctx.lineTo(x0 + w + dx, y0 - h + dy);
    ctx.lineTo(x0 + w, y0 - h);
    ctx.closePath();
    ctx.fill();

    // Right face
    ctx.fillStyle = "rgba(15, 35, 31, 0.14)";
    ctx.beginPath();
    ctx.moveTo(x0 + w, y0 - h);
    ctx.lineTo(x0 + w + dx, y0 - h + dy);
    ctx.lineTo(x0 + w + dx, y0 + dy);
    ctx.lineTo(x0 + w, y0);
    ctx.closePath();
    ctx.fill();

    // Hidden back edges (dashed)
    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + dx, y0 + dy);
    ctx.lineTo(x0 + w + dx, y0 + dy);
    ctx.moveTo(x0 + dx, y0 + dy);
    ctx.lineTo(x0 + dx, y0 - h + dy);
    ctx.stroke();

    // Optional space diagonal
    if (spec.showAxis) {
      ctx.strokeStyle = "#e05d44";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 + w + dx, y0 - h + dy);
      ctx.stroke();
    }

    // Visible edges (solid)
    ctx.setLineDash([]);
    ctx.strokeStyle = "#0f231f";
    ctx.lineWidth = 2.3;
    ctx.strokeRect(x0, y0 - h, w, h);
    ctx.beginPath();
    ctx.moveTo(x0, y0 - h);
    ctx.lineTo(x0 + dx, y0 - h + dy);
    ctx.lineTo(x0 + w + dx, y0 - h + dy);
    ctx.lineTo(x0 + w, y0 - h);
    ctx.moveTo(x0 + w + dx, y0 - h + dy);
    ctx.lineTo(x0 + w + dx, y0 + dy);
    ctx.lineTo(x0 + w, y0);
    ctx.stroke();

    drawLabelBadge(ctx, `L = ${l1}`, x0 + w / 2, y0 + 20);
    drawLabelBadge(ctx, `H = ${l2}`, x0 - 24, y0 - h / 2);
    drawLabelBadge(ctx, `W = ${l3}`, x0 + w + dx / 2 + 20, y0 + dy / 2 + 12);
    const vol = d1 * d2 * d3;
    const sa = 2 * (d1 * d2 + d1 * d3 + d2 * d3);
    metricsText = `V = ${vol.toFixed(1)}   |   SA = ${sa.toFixed(1)}`;
  } else if (spec.kind === "cylinder") {
    const rx = 105;
    const ry = 32;
    const h = 190;
    const yTop = cy - h / 2;
    const yBot = cy + h / 2;

    // Body shading
    const grad = ctx.createLinearGradient(cx - rx, 0, cx + rx, 0);
    grad.addColorStop(0, "rgba(15, 118, 110, 0.28)");
    grad.addColorStop(0.45, "rgba(92, 181, 191, 0.10)");
    grad.addColorStop(1, "rgba(15, 35, 31, 0.24)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx - rx, yTop);
    ctx.lineTo(cx - rx, yBot);
    ctx.ellipse(cx, yBot, rx, ry, 0, Math.PI, 0, true);
    ctx.lineTo(cx + rx, yTop);
    ctx.ellipse(cx, yTop, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Dashed back half of bottom ellipse
    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.ellipse(cx, yBot, rx, ry, 0, Math.PI, Math.PI * 2);
    ctx.stroke();

    // Axis & radius
    if (spec.showAxis) {
      ctx.strokeStyle = "#e05d44";
      ctx.beginPath();
      ctx.moveTo(cx, yTop);
      ctx.lineTo(cx, yBot);
      ctx.moveTo(cx, yTop);
      ctx.lineTo(cx + rx, yTop);
      ctx.stroke();
    }

    // Solid outer contours
    ctx.setLineDash([]);
    ctx.strokeStyle = "#0f231f";
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    ctx.ellipse(cx, yTop, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - rx, yTop);
    ctx.lineTo(cx - rx, yBot);
    ctx.ellipse(cx, yBot, rx, ry, 0, Math.PI, 0, true);
    ctx.lineTo(cx + rx, yTop);
    ctx.stroke();

    drawLabelBadge(ctx, `r = ${l1}`, cx + rx / 2, yTop - 16, "#e05d44");
    drawLabelBadge(ctx, `h = ${l2}`, cx + rx + 28, cy);
    const vol = Math.PI * d1 * d1 * d2;
    const sa = 2 * Math.PI * d1 * (d1 + d2);
    metricsText = `V = ${(d1 * d1 * d2).toFixed(1)}π ≈ ${vol.toFixed(1)}   |   SA ≈ ${sa.toFixed(1)}`;
  } else if (spec.kind === "cone") {
    const rx = 112;
    const ry = 32;
    const h = 215;
    const yApex = cy - h / 2 - 8;
    const yBase = cy + h / 2 - 8;

    const grad = ctx.createLinearGradient(cx - rx, 0, cx + rx, 0);
    grad.addColorStop(0, "rgba(15, 118, 110, 0.28)");
    grad.addColorStop(0.5, "rgba(212, 239, 88, 0.16)");
    grad.addColorStop(1, "rgba(15, 35, 31, 0.25)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx, yApex);
    ctx.lineTo(cx - rx, yBase);
    ctx.ellipse(cx, yBase, rx, ry, 0, Math.PI, 0, true);
    ctx.closePath();
    ctx.fill();

    // Dashed back ellipse & height
    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.ellipse(cx, yBase, rx, ry, 0, Math.PI, Math.PI * 2);
    ctx.stroke();

    if (spec.showAxis) {
      ctx.strokeStyle = "#e05d44";
      ctx.beginPath();
      ctx.moveTo(cx, yApex);
      ctx.lineTo(cx, yBase);
      ctx.lineTo(cx + rx, yBase);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeRect(cx, yBase - 12, 12, 12);
    }

    // Solid contours
    ctx.setLineDash([]);
    ctx.strokeStyle = "#0f231f";
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    ctx.moveTo(cx, yApex);
    ctx.lineTo(cx - rx, yBase);
    ctx.ellipse(cx, yBase, rx, ry, 0, Math.PI, 0, true);
    ctx.lineTo(cx, yApex);
    ctx.stroke();

    const slant = Math.hypot(d1, d2);
    drawLabelBadge(ctx, `r = ${l1}`, cx + rx / 2, yBase + 16);
    drawLabelBadge(ctx, `h = ${l2}`, cx - 22, (yApex + yBase) / 2, "#e05d44");
    drawLabelBadge(ctx, `l = ${spec.label3.trim() || slant.toFixed(1)}`, cx + rx / 2 + 24, (yApex + yBase) / 2 - 10, "#0f766e");
    const vol = (Math.PI * d1 * d1 * d2) / 3;
    metricsText = `V = ${((d1 * d1 * d2) / 3).toFixed(2)}π ≈ ${vol.toFixed(1)}`;
  } else if (spec.kind === "sphere") {
    const rPx = 128;
    const grad = ctx.createRadialGradient(cx - 42, cy - 42, 14, cx, cy, rPx);
    grad.addColorStop(0, "rgba(255, 255, 255, 0.95)");
    grad.addColorStop(0.55, "rgba(92, 181, 191, 0.25)");
    grad.addColorStop(1, "rgba(15, 118, 110, 0.42)");

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, rPx, 0, Math.PI * 2);
    ctx.fill();

    // Equator back (dashed) & front (solid)
    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.ellipse(cx, cy, rPx, rPx * 0.3, 0, Math.PI, Math.PI * 2);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.strokeStyle = "#0f766e";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rPx, rPx * 0.3, 0, 0, Math.PI);
    ctx.stroke();

    // Outer sphere
    ctx.strokeStyle = "#0f231f";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx, cy, rPx, 0, Math.PI * 2);
    ctx.stroke();

    // Radius line
    if (spec.showAxis) {
      ctx.strokeStyle = "#e05d44";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + rPx, cy);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 4, 0, Math.PI * 2);
      ctx.fillStyle = "#e05d44";
      ctx.fill();
    }

    drawLabelBadge(ctx, `r = ${l1}`, cx + rPx / 2, cy - 16, "#e05d44");
    const vol = (4 / 3) * Math.PI * d1 ** 3;
    const sa = 4 * Math.PI * d1 * d1;
    metricsText = `V = ${((4 / 3) * d1 ** 3).toFixed(1)}π ≈ ${vol.toFixed(1)}   |   SA ≈ ${sa.toFixed(1)}`;
  } else if (spec.kind === "pyramid") {
    const apex = { x: cx, y: cy - 122 };
    const fl = { x: cx - 125, y: cy + 88 };
    const fr = { x: cx + 75, y: cy + 108 };
    const br = { x: cx + 145, y: cy + 44 };
    const bl = { x: cx - 55, y: cy + 28 };
    const baseCenter = { x: (fl.x + br.x) / 2, y: (fl.y + br.y) / 2 };

    // Front faces
    ctx.fillStyle = "rgba(15, 118, 110, 0.16)";
    ctx.beginPath();
    ctx.moveTo(apex.x, apex.y);
    ctx.lineTo(fl.x, fl.y);
    ctx.lineTo(fr.x, fr.y);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "rgba(15, 35, 31, 0.18)";
    ctx.beginPath();
    ctx.moveTo(apex.x, apex.y);
    ctx.lineTo(fr.x, fr.y);
    ctx.lineTo(br.x, br.y);
    ctx.closePath();
    ctx.fill();

    // Hidden edges
    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(fl.x, fl.y);
    ctx.lineTo(bl.x, bl.y);
    ctx.lineTo(br.x, br.y);
    ctx.moveTo(apex.x, apex.y);
    ctx.lineTo(bl.x, bl.y);
    ctx.stroke();

    if (spec.showAxis) {
      ctx.strokeStyle = "#e05d44";
      ctx.beginPath();
      ctx.moveTo(apex.x, apex.y);
      ctx.lineTo(baseCenter.x, baseCenter.y);
      ctx.stroke();
    }

    // Visible edges
    ctx.setLineDash([]);
    ctx.strokeStyle = "#0f231f";
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    ctx.moveTo(apex.x, apex.y);
    ctx.lineTo(fl.x, fl.y);
    ctx.lineTo(fr.x, fr.y);
    ctx.lineTo(br.x, br.y);
    ctx.lineTo(apex.x, apex.y);
    ctx.moveTo(apex.x, apex.y);
    ctx.lineTo(fr.x, fr.y);
    ctx.stroke();

    drawLabelBadge(ctx, `a = ${l1}`, (fl.x + fr.x) / 2, (fl.y + fr.y) / 2 + 20);
    drawLabelBadge(ctx, `h = ${l2}`, baseCenter.x - 26, (apex.y + baseCenter.y) / 2, "#e05d44");
    const vol = (d1 * d1 * d2) / 3;
    metricsText = `V = ${vol.toFixed(1)}`;
  } else if (spec.kind === "triangular-prism") {
    const dx = 115;
    const dy = -48;
    const f1 = { x: cx - 135, y: cy + 88 };
    const f2 = { x: cx + 25, y: cy + 88 };
    const f3 = { x: cx - 55, y: cy - 68 };
    const b1 = { x: f1.x + dx, y: f1.y + dy };
    const b2 = { x: f2.x + dx, y: f2.y + dy };
    const b3 = { x: f3.x + dx, y: f3.y + dy };

    ctx.fillStyle = "rgba(15, 118, 110, 0.16)";
    ctx.beginPath();
    ctx.moveTo(f1.x, f1.y);
    ctx.lineTo(f2.x, f2.y);
    ctx.lineTo(f3.x, f3.y);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "rgba(15, 35, 31, 0.14)";
    ctx.beginPath();
    ctx.moveTo(f2.x, f2.y);
    ctx.lineTo(b2.x, b2.y);
    ctx.lineTo(b3.x, b3.y);
    ctx.lineTo(f3.x, f3.y);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(f1.x, f1.y);
    ctx.lineTo(b1.x, b1.y);
    ctx.lineTo(b2.x, b2.y);
    ctx.moveTo(b1.x, b1.y);
    ctx.lineTo(b3.x, b3.y);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.strokeStyle = "#0f231f";
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    ctx.moveTo(f1.x, f1.y);
    ctx.lineTo(f2.x, f2.y);
    ctx.lineTo(f3.x, f3.y);
    ctx.closePath();
    ctx.moveTo(f2.x, f2.y);
    ctx.lineTo(b2.x, b2.y);
    ctx.lineTo(b3.x, b3.y);
    ctx.lineTo(f3.x, f3.y);
    ctx.stroke();

    drawLabelBadge(ctx, `b = ${l1}`, (f1.x + f2.x) / 2, f1.y + 20);
    drawLabelBadge(ctx, `h = ${l2}`, f3.x - 36, (f3.y + f1.y) / 2);
    drawLabelBadge(ctx, `L = ${l3}`, (f2.x + b2.x) / 2 + 22, (f2.y + b2.y) / 2 + 12);
    const vol = 0.5 * d1 * d2 * d3;
    metricsText = `V = ${vol.toFixed(1)}`;
  } else if (spec.kind === "frustum") {
    const rBot = 118;
    const rTop = Math.max(36, Math.min(95, (d3 / d1) * rBot));
    const h = 180;
    const yTop = cy - h / 2;
    const yBot = cy + h / 2;

    const grad = ctx.createLinearGradient(cx - rBot, 0, cx + rBot, 0);
    grad.addColorStop(0, "rgba(15, 118, 110, 0.28)");
    grad.addColorStop(0.5, "rgba(212, 239, 88, 0.16)");
    grad.addColorStop(1, "rgba(15, 35, 31, 0.24)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx - rTop, yTop);
    ctx.lineTo(cx - rBot, yBot);
    ctx.ellipse(cx, yBot, rBot, 30, 0, Math.PI, 0, true);
    ctx.lineTo(cx + rTop, yTop);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.ellipse(cx, yBot, rBot, 30, 0, Math.PI, Math.PI * 2);
    ctx.stroke();

    if (spec.showAxis) {
      ctx.strokeStyle = "#e05d44";
      ctx.beginPath();
      ctx.moveTo(cx, yTop);
      ctx.lineTo(cx, yBot);
      ctx.stroke();
    }

    ctx.setLineDash([]);
    ctx.strokeStyle = "#0f231f";
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    ctx.ellipse(cx, yTop, rTop, 20, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - rTop, yTop);
    ctx.lineTo(cx - rBot, yBot);
    ctx.ellipse(cx, yBot, rBot, 30, 0, Math.PI, 0, true);
    ctx.lineTo(cx + rTop, yTop);
    ctx.stroke();

    drawLabelBadge(ctx, `R = ${l1}`, cx + rBot / 2, yBot + 16);
    drawLabelBadge(ctx, `r = ${l3}`, cx + rTop / 2, yTop - 16);
    drawLabelBadge(ctx, `h = ${l2}`, cx - 22, cy, "#e05d44");
    const vol = (Math.PI * d2 * (d1 * d1 + d1 * d3 + d3 * d3)) / 3;
    metricsText = `V ≈ ${vol.toFixed(1)}`;
  }

  ctx.restore();

  if (spec.showMetrics && metricsText) {
    ctx.save();
    ctx.font = "bold 12px 'Space Grotesk', sans-serif";
    const w = ctx.measureText(metricsText).width + 20;
    ctx.fillStyle = "#0f231f";
    ctx.fillRect(CANVAS_W - w - 14, 10, w, 24);
    ctx.fillStyle = "#d4ef58";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText(metricsText, CANVAS_W - 24, 22);
    ctx.restore();
  }
};

// =========================================================================
// 6. COMPREHENSIVE MATH TOOLS: NUMBER LINE, SIGN CHART, VECTORS, STATS
// =========================================================================
export type ExtraToolKind = "number-line" | "sign-chart" | "vectors" | "bar-chart";

export interface ExtraMathSpec {
  kind: ExtraToolKind;
  // Number line: min, max, intervals text like "[-3, 2); (4, inf)"
  nlMin: number;
  nlMax: number;
  nlIntervals: string;
  // Sign chart: function label, critical points "-2, 1, 4", signs "+, -, +, +"
  scLabel: string;
  scPoints: string;
  scSigns: string;
  scShowArrows: boolean;
  // Vectors: u=(ux,uy), v=(vx,vy), showSum
  ux: number;
  uy: number;
  vx: number;
  vy: number;
  showSum: boolean;
  // Bar chart: labels "أ, ب, ج, د", values "12, 25, 18, 30"
  barTitle: string;
  barLabels: string;
  barValues: string;
}

export const renderExtraMathTool = (canvas: HTMLCanvasElement, spec: ExtraMathSpec): string | null => {
  const ctx = setupCrispCanvas(canvas);
  if (!ctx) return "تعذر تهيئة اللوحة.";

  if (spec.kind === "number-line") {
    const min = spec.nlMin;
    const max = spec.nlMax;
    if (min >= max) return "تأكد أن بداية خط الأعداد أقل من نهايته.";

    const y = CANVAS_H / 2 + 12;
    const left = 52;
    const right = CANVAS_W - 52;
    const toX = (val: number) => left + ((val - min) / (max - min)) * (right - left);

    // Main horizontal line + arrowheads
    ctx.strokeStyle = "#0f231f";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(left - 18, y);
    ctx.lineTo(right + 18, y);
    ctx.stroke();

    // Arrows
    ctx.beginPath();
    ctx.moveTo(right + 10, y - 6);
    ctx.lineTo(right + 18, y);
    ctx.lineTo(right + 10, y + 6);
    ctx.moveTo(left - 10, y - 6);
    ctx.lineTo(left - 18, y);
    ctx.lineTo(left - 10, y + 6);
    ctx.stroke();

    // Ticks
    const step = computeTickStep(min, max);
    const ticks = computeTicks(min, max, step);
    ctx.font = "600 12px 'Space Grotesk', sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#4b645d";
    ticks.forEach((t) => {
      const px = toX(t);
      ctx.beginPath();
      ctx.moveTo(px, y - 7);
      ctx.lineTo(px, y + 7);
      ctx.stroke();
      ctx.fillText(String(t), px, y + 24);
    });

    // Parse intervals e.g. [-3, 2); (4, inf)
    const parts = spec.nlIntervals
      .split(";")
      .map((s) => s.trim())
      .filter(Boolean);

    parts.forEach((part, idx) => {
      const match = /^([(\[])\s*([^,]+)\s*,\s*([^)\]]+)\s*([)\]])$/.exec(part);
      if (!match) return;
      const leftClosed = match[1] === "[";
      const rightClosed = match[4] === "]";
      const rawA = match[2].trim().toLowerCase();
      const rawB = match[3].trim().toLowerCase();
      const isNegInf = rawA === "-inf" || rawA === "-∞";
      const isPosInf = rawB === "inf" || rawB === "+inf" || rawB === "∞";
      const a = isNegInf ? min : Number(rawA);
      const b = isPosInf ? max : Number(rawB);
      if (!Number.isFinite(a) || !Number.isFinite(b) || a > b) return;

      const color = CURVE_COLORS[idx % CURVE_COLORS.length];
      const pxA = isNegInf ? left - 14 : Math.max(left, Math.min(right, toX(a)));
      const pxB = isPosInf ? right + 14 : Math.max(left, Math.min(right, toX(b)));
      const barY = y - 16 - idx * 24;

      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(pxA, barY);
      ctx.lineTo(pxB, barY);
      ctx.stroke();

      // Dashed drops to axis
      ctx.lineWidth = 1.3;
      ctx.setLineDash([4, 3]);
      if (!isNegInf) {
        ctx.beginPath();
        ctx.moveTo(pxA, barY);
        ctx.lineTo(pxA, y);
        ctx.stroke();
      }
      if (!isPosInf) {
        ctx.beginPath();
        ctx.moveTo(pxB, barY);
        ctx.lineTo(pxB, y);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // Endpoints circles
      if (!isNegInf) {
        ctx.beginPath();
        ctx.arc(pxA, barY, 6, 0, Math.PI * 2);
        ctx.fillStyle = leftClosed ? color : "#ffffff";
        ctx.fill();
        ctx.lineWidth = 2.4;
        ctx.stroke();
      }
      if (!isPosInf) {
        ctx.beginPath();
        ctx.arc(pxB, barY, 6, 0, Math.PI * 2);
        ctx.fillStyle = rightClosed ? color : "#ffffff";
        ctx.fill();
        ctx.lineWidth = 2.4;
        ctx.stroke();
      }

      drawLabelBadge(ctx, part, (pxA + pxB) / 2, barY - 18, color);
      ctx.restore();
    });

    return null;
  }

  if (spec.kind === "sign-chart") {
    const pts = spec.scPoints
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const signs = spec.scSigns
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const left = 96;
    const right = CANVAS_W - 42;
    const topY = 115;
    const rowH = spec.scShowArrows ? 72 : 84;
    const intervals = pts.length + 1;
    const colW = (right - left) / intervals;

    // Header title
    ctx.fillStyle = "#0f231f";
    ctx.font = "bold 16px 'Space Grotesk', 'Cairo', sans-serif";
    ctx.textAlign = "center";
    drawArabicText(ctx, `جدول دراسة إشارة ${lri(spec.scLabel || "f'(x)")}`, CANVAS_W / 2, 46);

    // Table frame
    const totalH = spec.scShowArrows ? 46 + rowH * 2 : 46 + rowH;
    ctx.strokeStyle = "#0f231f";
    ctx.lineWidth = 2;
    ctx.strokeRect(24, topY, right - 24, totalH);

    // Horizontal dividers
    ctx.beginPath();
    ctx.moveTo(24, topY + 46);
    ctx.lineTo(right, topY + 46);
    if (spec.scShowArrows) {
      ctx.moveTo(24, topY + 46 + rowH);
      ctx.lineTo(right, topY + 46 + rowH);
    }
    ctx.stroke();

    // Left column divider
    ctx.beginPath();
    ctx.moveTo(left, topY);
    ctx.lineTo(left, topY + totalH);
    ctx.stroke();

    // Row labels
    ctx.font = "bold 14px 'Space Grotesk', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("x", (24 + left) / 2, topY + 23);
    ctx.fillText(spec.scLabel || "f'(x)", (24 + left) / 2, topY + 46 + rowH / 2);
    if (spec.scShowArrows) {
      ctx.fillText("f(x)", (24 + left) / 2, topY + 46 + rowH * 1.5);
    }

    // -inf and +inf
    ctx.fillStyle = "#4b645d";
    ctx.font = "bold 13px 'Space Grotesk', sans-serif";
    ctx.fillText("-∞", left + 18, topY + 23);
    ctx.fillText("+∞", right - 18, topY + 23);

    // Critical point vertical dividers & zeros
    pts.forEach((pt, idx) => {
      const px = left + (idx + 1) * colW;
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(px, topY + 46);
      ctx.lineTo(px, topY + totalH);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = "#0f231f";
      ctx.font = "bold 14px 'Space Grotesk', sans-serif";
      ctx.fillText(pt, px, topY + 23);

      // Zero marker on sign line
      ctx.beginPath();
      ctx.arc(px, topY + 46 + rowH / 2, 11, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.strokeStyle = "#0f231f";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = "#0f231f";
      ctx.font = "bold 12px 'Space Grotesk', sans-serif";
      ctx.fillText("0", px, topY + 46 + rowH / 2);
    });

    // Signs & monotonicity arrows
    for (let i = 0; i < intervals; i += 1) {
      const cxCell = left + (i + 0.5) * colW;
      const sign = signs[i] || "+";
      const isPos = sign.includes("+");
      const isNeg = sign.includes("-");

      ctx.fillStyle = isPos ? "#0f766e" : isNeg ? "#dc2626" : "#4b645d";
      ctx.font = "bold 22px 'Space Grotesk', sans-serif";
      ctx.fillText(isPos ? "+  +  +" : isNeg ? "−  −  −" : sign, cxCell, topY + 46 + rowH / 2);

      if (spec.scShowArrows && (isPos || isNeg)) {
        const ay = topY + 46 + rowH * 1.5;
        const dx = Math.min(28, colW * 0.28);
        const dy = 16;
        ctx.save();
        ctx.strokeStyle = isPos ? "#0f766e" : "#dc2626";
        ctx.lineWidth = 2.6;
        const x1 = cxCell - dx;
        const y1 = isPos ? ay + dy : ay - dy;
        const x2 = cxCell + dx;
        const y2 = isPos ? ay - dy : ay + dy;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        // Arrowhead at (x2, y2)
        const ang = Math.atan2(y2 - y1, x2 - x1);
        ctx.beginPath();
        ctx.moveTo(x2 - 9 * Math.cos(ang - 0.5), y2 - 9 * Math.sin(ang - 0.5));
        ctx.lineTo(x2, y2);
        ctx.lineTo(x2 - 9 * Math.cos(ang + 0.5), y2 - 9 * Math.sin(ang + 0.5));
        ctx.stroke();
        ctx.restore();
      }
    }

    return null;
  }

  if (spec.kind === "vectors") {
    const sx = spec.ux + spec.vx;
    const sy = spec.uy + spec.vy;
    const maxCoord = Math.max(
      5,
      Math.ceil(Math.max(Math.abs(spec.ux), Math.abs(spec.uy), Math.abs(spec.vx), Math.abs(spec.vy), Math.abs(sx), Math.abs(sy)) + 1.5),
    );
    const { toPxX, toPxY } = drawCoordinateGrid(ctx, -maxCoord, maxCoord, -maxCoord, maxCoord);

    const drawVector = (x1: number, y1: number, x2: number, y2: number, color: string, label: string, dashed = false) => {
      const px1 = toPxX(x1);
      const py1 = toPxY(y1);
      const px2 = toPxX(x2);
      const py2 = toPxY(y2);
      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = dashed ? 1.7 : 2.8;
      if (dashed) ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(px1, py1);
      ctx.lineTo(px2, py2);
      ctx.stroke();
      ctx.setLineDash([]);

      if (!dashed) {
        const ang = Math.atan2(py2 - py1, px2 - px1);
        ctx.beginPath();
        ctx.moveTo(px2, py2);
        ctx.lineTo(px2 - 11 * Math.cos(ang - 0.4), py2 - 11 * Math.sin(ang - 0.4));
        ctx.lineTo(px2 - 11 * Math.cos(ang + 0.4), py2 - 11 * Math.sin(ang + 0.4));
        ctx.closePath();
        ctx.fill();
      }
      if (label) drawLabelBadge(ctx, label, (px1 + px2) / 2 + 12, (py1 + py2) / 2 - 12, color);
      ctx.restore();
    };

    if (spec.showSum) {
      drawVector(spec.ux, spec.uy, sx, sy, "#94a3b8", "", true);
      drawVector(spec.vx, spec.vy, sx, sy, "#94a3b8", "", true);
      drawVector(0, 0, sx, sy, "#7c3aed", `u + v = <${sx}, ${sy}>`);
    }
    drawVector(0, 0, spec.ux, spec.uy, "#0f766e", `u = <${spec.ux}, ${spec.uy}>`);
    drawVector(0, 0, spec.vx, spec.vy, "#e05d44", `v = <${spec.vx}, ${spec.vy}>`);

    return null;
  }

  // Bar Chart / Histogram
  const labels = spec.barLabels
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const values = spec.barValues
    .split(",")
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n));

  if (labels.length === 0 || values.length === 0) {
    return "أدخل أسماء الفئات وقيمها مفصولة بفواصل.";
  }

  const count = Math.min(labels.length, values.length);
  const maxVal = Math.max(1, ...values.slice(0, count)) * 1.15;
  const left = 56;
  const right = CANVAS_W - 28;
  const top = 56;
  const bottom = CANVAS_H - 54;
  const chartW = right - left;
  const chartH = bottom - top;

  // Title
  ctx.fillStyle = "#0f231f";
  ctx.font = "bold 15px 'Cairo', sans-serif";
  ctx.textAlign = "center";
  drawArabicText(ctx, spec.barTitle || "التمثيل بالأعمدة البيانية", CANVAS_W / 2, 28);

  // Horizontal grid + Y ticks
  const steps = 5;
  ctx.font = "600 11px 'Space Grotesk', sans-serif";
  for (let i = 0; i <= steps; i += 1) {
    const val = (maxVal * i) / steps;
    const py = bottom - (i / steps) * chartH;
    ctx.strokeStyle = "#e4ebe7";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(left, py);
    ctx.lineTo(right, py);
    ctx.stroke();

    ctx.fillStyle = "#4b645d";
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

  // Bars
  const slotW = chartW / count;
  const barW = Math.min(64, slotW * 0.62);
  for (let i = 0; i < count; i += 1) {
    const val = Math.max(0, values[i]);
    const bh = (val / maxVal) * chartH;
    const bx = left + i * slotW + (slotW - barW) / 2;
    const by = bottom - bh;

    ctx.fillStyle = CURVE_COLORS[i % CURVE_COLORS.length];
    ctx.fillRect(bx, by, barW, bh);

    ctx.fillStyle = "#0f231f";
    ctx.font = "bold 12px 'Space Grotesk', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(String(val), bx + barW / 2, by - 10);

    ctx.font = "600 12px 'Cairo', sans-serif";
    ctx.fillText(labels[i], bx + barW / 2, bottom + 20);
  }

  return null;
};
