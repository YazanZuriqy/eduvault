import { integrateSimpson } from "@/utils/mathParser";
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
// A. ADVANCED & 11TH ACADEMIC 2D SHAPES (OPTIMIZATION, CIRCLES, CONICS)
// =========================================================================
export type Curriculum2DKind =
  | "inscribed-angle"
  | "two-tangents"
  | "elevation-angle"
  | "inscribed-rect"
  | "open-box-net"
  | "conic-parabola"
  | "conic-ellipse"
  | "conic-hyperbola";

export interface Curriculum2DSpec {
  kind: Curriculum2DKind;
  param1: number; // a / r / L / central angle
  param2: number; // b / W / height
  param3: number; // x / angle / c
  label1: string;
  label2: string;
  label3: string;
  showMetrics: boolean;
}

export const renderCurriculum2D = (canvas: HTMLCanvasElement, spec: Curriculum2DSpec): void => {
  const ctx = setupCrispCanvas(canvas);
  if (!ctx) return;

  const cx = CANVAS_W / 2;
  const cy = CANVAS_H / 2 + 10;
  const p1 = Math.max(1, spec.param1);
  const p2 = Math.max(1, spec.param2);
  const l1 = spec.label1.trim() || String(p1);
  const l2 = spec.label2.trim() || String(p2);
  const l3 = spec.label3.trim();

  let summary = "";

  if (spec.kind === "inscribed-angle") {
    // الزاوية المركزية والمحيطية في الدائرة (الحادي عشر الأكاديمي)
    const r = 132;
    const centralDeg = Math.max(30, Math.min(160, spec.param1 || 100));
    const halfRad = ((centralDeg / 2) * Math.PI) / 180;
    const pA = { x: cx - r * Math.sin(halfRad), y: cy + r * Math.cos(halfRad) };
    const pB = { x: cx + r * Math.sin(halfRad), y: cy + r * Math.cos(halfRad) };
    const pC = { x: cx - r * 0.25, y: cy - Math.sqrt(r * r - (r * 0.25) ** 2) };

    ctx.strokeStyle = "#0f231f";
    ctx.lineWidth = 2.4;
    ctx.fillStyle = "rgba(15, 118, 110, 0.06)";
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Central angle lines OA, OB
    ctx.strokeStyle = "#e05d44";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(pA.x, pA.y);
    ctx.lineTo(cx, cy);
    ctx.lineTo(pB.x, pB.y);
    ctx.stroke();

    // Inscribed angle lines CA, CB
    ctx.strokeStyle = "#0f766e";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(pA.x, pA.y);
    ctx.lineTo(pC.x, pC.y);
    ctx.lineTo(pB.x, pB.y);
    ctx.stroke();

    // Points O, A, B, C
    [
      { p: { x: cx, y: cy }, name: "O" },
      { p: pA, name: "A" },
      { p: pB, name: "B" },
      { p: pC, name: "C" },
    ].forEach(({ p, name }) => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = "#0f231f";
      ctx.fill();
      drawLabelBadge(ctx, name, p.x + (p.x >= cx ? 14 : -14), p.y + (p.y >= cy ? 14 : -14));
    });

    drawLabelBadge(ctx, spec.label1.trim() || `${centralDeg}°`, cx, cy + 32, "#e05d44");
    drawLabelBadge(ctx, spec.label2.trim() || `${(centralDeg / 2).toFixed(0)}°`, pC.x + 8, pC.y + 34, "#0f766e");
    summary = `المركزية = ${lri(`${centralDeg}°`)}   |   المحيطية = ${lri(`${(centralDeg / 2).toFixed(1)}°`)}`;
  } else if (spec.kind === "two-tangents") {
    // مماسان من نقطة خارجية للدائرة (الحادي عشر الأكاديمي)
    const r = 104;
    const oX = cx - 72;
    const oY = cy;
    const dist = 235;
    const pX = oX + dist;
    const pY = oY;
    const alpha = Math.acos(r / dist);
    const t1 = { x: oX + r * Math.cos(alpha), y: oY - r * Math.sin(alpha) };
    const t2 = { x: oX + r * Math.cos(alpha), y: oY + r * Math.sin(alpha) };

    ctx.strokeStyle = "#0f231f";
    ctx.lineWidth = 2.4;
    ctx.fillStyle = "rgba(15, 118, 110, 0.08)";
    ctx.beginPath();
    ctx.arc(oX, oY, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Radii to tangency points
    ctx.strokeStyle = "#e05d44";
    ctx.lineWidth = 1.9;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(oX, oY);
    ctx.lineTo(t1.x, t1.y);
    ctx.moveTo(oX, oY);
    ctx.lineTo(t2.x, t2.y);
    ctx.moveTo(oX, oY);
    ctx.lineTo(pX, pY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Two tangent segments
    ctx.strokeStyle = "#0f766e";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(pX, pY);
    ctx.lineTo(t1.x, t1.y);
    ctx.moveTo(pX, pY);
    ctx.lineTo(t2.x, t2.y);
    ctx.stroke();

    drawLabelBadge(ctx, "O", oX - 16, oY);
    drawLabelBadge(ctx, "P", pX + 16, pY);
    drawLabelBadge(ctx, "A", t1.x, t1.y - 16);
    drawLabelBadge(ctx, "B", t2.x, t2.y + 16);
    drawLabelBadge(ctx, `r = ${l1}`, (oX + t1.x) / 2 - 14, (oY + t1.y) / 2, "#e05d44");
    drawLabelBadge(ctx, l2, (pX + t1.x) / 2 + 12, (pY + t1.y) / 2 - 14, "#0f766e");
    summary = `PA = PB = ${l2}   |   ∠OAP = ∠OBP = 90°`;
  } else if (spec.kind === "elevation-angle") {
    // زاوية الارتفاع والانخفاض (تطبيقات المثلثات - الحادي عشر والمتقدم)
    const groundY = cy + 100;
    const xObs = 95;
    const xBldg = CANVAS_W - 125;
    const topY = cy - 105;

    // Ground & Tower
    ctx.strokeStyle = "#0f231f";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(54, groundY);
    ctx.lineTo(CANVAS_W - 54, groundY);
    ctx.stroke();

    ctx.fillStyle = "rgba(15, 118, 110, 0.16)";
    ctx.fillRect(xBldg, topY, 44, groundY - topY);
    ctx.strokeRect(xBldg, topY, 44, groundY - topY);

    // Line of sight + top horizontal for depression angle
    ctx.strokeStyle = "#0f766e";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(xObs, groundY);
    ctx.lineTo(xBldg, topY);
    ctx.stroke();

    ctx.strokeStyle = "#64748b";
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(xBldg, topY);
    ctx.lineTo(xObs + 40, topY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Right angle square
    ctx.strokeStyle = "#e05d44";
    ctx.strokeRect(xBldg - 15, groundY - 15, 15, 15);

    // Angle arc
    const ang = Math.atan2(groundY - topY, xBldg - xObs);
    ctx.beginPath();
    ctx.arc(xObs, groundY, 44, -ang, 0);
    ctx.stroke();

    const deg = Math.max(5, Math.min(85, spec.param3 || 35));
    drawLabelBadge(ctx, `θ = ${deg}°`, xObs + 68, groundY - 16, "#e05d44");
    drawLabelBadge(ctx, `d = ${l1}`, (xObs + xBldg) / 2, groundY + 22);
    drawLabelBadge(ctx, `h = ${l2}`, xBldg + 22, (topY + groundY) / 2, "#0f766e");
    summary = `tan(${deg}°) = h / d   |   h ≈ ${(p1 * Math.tan((deg * Math.PI) / 180)).toFixed(2)}`;
  } else if (spec.kind === "inscribed-rect") {
    // مستطيل محصور داخل نصف دائرة (تطبيقات القيم القصوى - المتقدم ف1)
    const rPx = 165;
    const baseY = cy + 78;
    const frac = Math.max(0.25, Math.min(0.85, (spec.param3 || 65) / 100));
    const rectHalfW = rPx * frac;
    const rectH = Math.sqrt(rPx * rPx - rectHalfW * rectHalfW);

    // Semicircle
    ctx.fillStyle = "rgba(92, 181, 191, 0.14)";
    ctx.strokeStyle = "#0f231f";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx, baseY, rPx, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inscribed rectangle
    ctx.fillStyle = "rgba(212, 239, 88, 0.42)";
    ctx.strokeStyle = "#0f766e";
    ctx.lineWidth = 2.4;
    ctx.fillRect(cx - rectHalfW, baseY - rectH, rectHalfW * 2, rectH);
    ctx.strokeRect(cx - rectHalfW, baseY - rectH, rectHalfW * 2, rectH);

    // Radius dashed to top-right corner
    ctx.strokeStyle = "#e05d44";
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(cx, baseY);
    ctx.lineTo(cx + rectHalfW, baseY - rectH);
    ctx.stroke();
    ctx.setLineDash([]);

    drawLabelBadge(ctx, `R = ${l1}`, cx + rectHalfW / 2 - 10, baseY - rectH / 2 - 12, "#e05d44");
    drawLabelBadge(ctx, l2 === String(p2) ? "2x" : l2, cx, baseY + 20);
    drawLabelBadge(ctx, l3 || "y", cx + rectHalfW + 18, baseY - rectH / 2, "#0f766e");
    summary = `A(x) = 2x√(R² - x²)   |   A_max = R² = ${(p1 * p1).toFixed(1)}`;
  } else if (spec.kind === "open-box-net") {
    // مخطط قص مربعات x من زوايا ورقة لصنع صندوق مفتوح (قيم قصوى - المتقدم ف1)
    const sheetW = 300;
    const sheetH = 210;
    const cut = 46;
    const x0 = cx - sheetW / 2;
    const y0 = cy - sheetH / 2;

    // Outer sheet
    ctx.fillStyle = "rgba(15, 118, 110, 0.12)";
    ctx.strokeStyle = "#0f231f";
    ctx.lineWidth = 2.2;
    ctx.fillRect(x0, y0, sheetW, sheetH);
    ctx.strokeRect(x0, y0, sheetW, sheetH);

    // 4 Corner cutouts
    const corners = [
      { x: x0, y: y0 },
      { x: x0 + sheetW - cut, y: y0 },
      { x: x0, y: y0 + sheetH - cut },
      { x: x0 + sheetW - cut, y: y0 + sheetH - cut },
    ];
    corners.forEach((c) => {
      ctx.fillStyle = "rgba(224, 93, 68, 0.25)";
      ctx.fillRect(c.x, c.y, cut, cut);
      ctx.strokeStyle = "#e05d44";
      ctx.lineWidth = 1.6;
      ctx.strokeRect(c.x, c.y, cut, cut);
    });

    // Fold lines (dashed inner base)
    ctx.strokeStyle = "#0f766e";
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(x0 + cut, y0 + cut, sheetW - 2 * cut, sheetH - 2 * cut);
    ctx.setLineDash([]);

    drawLabelBadge(ctx, `L = ${l1}`, cx, y0 + sheetH + 22);
    drawLabelBadge(ctx, `W = ${l2}`, x0 - 26, cy);
    drawLabelBadge(ctx, l3 || "x", x0 + cut / 2, y0 + cut / 2, "#e05d44");
    drawLabelBadge(ctx, "قاعدة الصندوق", cx, cy, "#0f766e");
    summary = `V(x) = x(${l1} - 2x)(${l2} - 2x)`;
  } else if (spec.kind === "conic-parabola") {
    // القطع المكافئ مع البؤرة والدليل (الحادي عشر الأكاديمي)
    const p = Math.max(0.5, Math.min(4, spec.param1 || 2));
    const span = Math.max(6, p * 3.5);
    const { toPxX, toPxY, plotLeft, plotRight, plotTop, plotBottom } = drawCoordinateGrid(
      ctx,
      -span,
      span,
      -span,
      span,
    );

    ctx.save();
    ctx.beginPath();
    ctx.rect(plotLeft, plotTop, plotRight - plotLeft, plotBottom - plotTop);
    ctx.clip();

    // Parabola y = x^2 / (4p)
    ctx.strokeStyle = "#0f766e";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let i = 0; i <= 300; i += 1) {
      const x = -span + (i / 300) * (2 * span);
      const y = (x * x) / (4 * p);
      if (i === 0) ctx.moveTo(toPxX(x), toPxY(y));
      else ctx.lineTo(toPxX(x), toPxY(y));
    }
    ctx.stroke();

    // Directrix y = -p
    ctx.strokeStyle = "#e05d44";
    ctx.lineWidth = 1.8;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(plotLeft, toPxY(-p));
    ctx.lineTo(plotRight, toPxY(-p));
    ctx.stroke();
    ctx.setLineDash([]);

    // Focus F(0, p) & Vertex V(0, 0)
    ctx.beginPath();
    ctx.arc(toPxX(0), toPxY(p), 5, 0, Math.PI * 2);
    ctx.fillStyle = "#e05d44";
    ctx.fill();
    drawLabelBadge(ctx, `F(0, ${p})`, toPxX(0) + 38, toPxY(p), "#e05d44");
    drawLabelBadge(ctx, `y = -${p}`, plotLeft + 44, toPxY(-p) - 12, "#e05d44");
    ctx.restore();

    summary = `x² = ${(4 * p).toFixed(1)}y   |   Focus (0, ${p})`;
  } else if (spec.kind === "conic-ellipse") {
    // القطع الناقص مع البؤرتين والرأسين (الحادي عشر الأكاديمي)
    const a = Math.max(2, spec.param1 || 5);
    const b = Math.max(1, Math.min(a - 0.1, spec.param2 || 3));
    const c = Math.sqrt(Math.max(0, a * a - b * b));
    const span = Math.ceil(Math.max(a, b) + 2);
    const { toPxX, toPxY } = drawCoordinateGrid(ctx, -span, span, -span, span);

    const rx = toPxX(a) - toPxX(0);
    const ry = toPxY(0) - toPxY(b);

    ctx.strokeStyle = "#0f766e";
    ctx.fillStyle = "rgba(15, 118, 110, 0.12)";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(toPxX(0), toPxY(0), rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Foci F1(-c,0), F2(c,0)
    [-c, c].forEach((fx, i) => {
      ctx.beginPath();
      ctx.arc(toPxX(fx), toPxY(0), 5, 0, Math.PI * 2);
      ctx.fillStyle = "#e05d44";
      ctx.fill();
      drawLabelBadge(ctx, i === 0 ? "F₁" : "F₂", toPxX(fx), toPxY(0) - 16, "#e05d44");
    });

    summary = `x²/${(a * a).toFixed(0)} + y²/${(b * b).toFixed(0)} = 1   |   c = ${c.toFixed(2)}`;
  } else if (spec.kind === "conic-hyperbola") {
    // القطع الزائد مع خطي التقارب والبؤرتين (الحادي عشر الأكاديمي)
    const a = Math.max(1, spec.param1 || 3);
    const b = Math.max(1, spec.param2 || 2);
    const c = Math.hypot(a, b);
    const span = Math.ceil(Math.max(a, b, c) + 3);
    const { toPxX, toPxY, plotLeft, plotRight, plotTop, plotBottom } = drawCoordinateGrid(
      ctx,
      -span,
      span,
      -span,
      span,
    );

    ctx.save();
    ctx.beginPath();
    ctx.rect(plotLeft, plotTop, plotRight - plotLeft, plotBottom - plotTop);
    ctx.clip();

    // Asymptotes y = ±(b/a)x
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 1.6;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(toPxX(-span), toPxY((-b / a) * span));
    ctx.lineTo(toPxX(span), toPxY((b / a) * span));
    ctx.moveTo(toPxX(-span), toPxY((b / a) * span));
    ctx.lineTo(toPxX(span), toPxY((-b / a) * span));
    ctx.stroke();
    ctx.setLineDash([]);

    // Right and left branches: x = ±a cosh(t), y = b sinh(t)
    ctx.strokeStyle = "#0f766e";
    ctx.lineWidth = 2.6;
    [-1, 1].forEach((dir) => {
      ctx.beginPath();
      for (let i = 0; i <= 160; i += 1) {
        const t = -2.2 + (i / 160) * 4.4;
        const x = dir * a * Math.cosh(t);
        const y = b * Math.sinh(t);
        if (i === 0) ctx.moveTo(toPxX(x), toPxY(y));
        else ctx.lineTo(toPxX(x), toPxY(y));
      }
      ctx.stroke();
    });

    // Foci
    [-c, c].forEach((fx, i) => {
      ctx.beginPath();
      ctx.arc(toPxX(fx), toPxY(0), 4.5, 0, Math.PI * 2);
      ctx.fillStyle = "#e05d44";
      ctx.fill();
      drawLabelBadge(ctx, i === 0 ? "F₁" : "F₂", toPxX(fx), toPxY(0) - 16, "#e05d44");
    });
    ctx.restore();

    summary = `x²/${(a * a).toFixed(0)} - y²/${(b * b).toFixed(0)} = 1   |   c = ${c.toFixed(2)}`;
  }

  if (spec.showMetrics && summary) {
    ctx.save();
    ctx.direction = /[\u0600-\u06FF]/.test(summary) ? "rtl" : "ltr";
    ctx.font = "bold 12px 'Space Grotesk', 'Cairo', sans-serif";
    const w = ctx.measureText(summary).width + 20;
    ctx.fillStyle = "#0f231f";
    ctx.fillRect(CANVAS_W - w - 14, 10, w, 24);
    ctx.fillStyle = "#d4ef58";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(summary, CANVAS_W - 14 - w / 2, 22);
    ctx.restore();
  }
};

// =========================================================================
// B. RELATED RATES & 3D OPTIMIZATION (ADVANCED MATH SEM 1 & 2)
// =========================================================================
export type Related3DKind = "conical-tank" | "sliding-ladder" | "lamp-shadow" | "cylinder-in-cone";

export interface Related3DSpec {
  kind: Related3DKind;
  dim1: number; // R / L / H_lamp
  dim2: number; // H / x / h_person
  dim3: number; // fillRatio% / s
  label1: string;
  label2: string;
  label3: string;
  showMetrics: boolean;
}

export const renderRelated3D = (canvas: HTMLCanvasElement, spec: Related3DSpec): void => {
  const ctx = setupCrispCanvas(canvas);
  if (!ctx) return;

  const cx = CANVAS_W / 2;
  const cy = CANVAS_H / 2 + 10;
  const d1 = Math.max(1, spec.dim1);
  const d2 = Math.max(1, spec.dim2);
  const ratio = Math.max(0.2, Math.min(0.9, (spec.dim3 || 60) / 100));
  const l1 = spec.label1.trim() || String(d1);
  const l2 = spec.label2.trim() || String(d2);
  const l3 = spec.label3.trim();

  let summary = "";

  if (spec.kind === "conical-tank") {
    // خزان مخروطي مقلوب مملوء بالماء حتى ارتفاع h (المعدلات المرتبطة بالزمن)
    const rx = 115;
    const ry = 28;
    const H = 225;
    const yTop = cy - H / 2 - 6;
    const yBot = cy + H / 2 - 6;

    const waterH = H * ratio;
    const yWater = yBot - waterH;
    const waterRx = rx * ratio;
    const waterRy = ry * ratio;

    // Water fill
    ctx.fillStyle = "rgba(56, 189, 248, 0.35)";
    ctx.beginPath();
    ctx.moveTo(cx, yBot);
    ctx.lineTo(cx - waterRx, yWater);
    ctx.ellipse(cx, yWater, waterRx, waterRy, 0, Math.PI, 0, false);
    ctx.closePath();
    ctx.fill();

    // Water surface ellipse
    ctx.strokeStyle = "#0284c7";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(cx, yWater, waterRx, waterRy, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Outer cone
    ctx.strokeStyle = "#0f231f";
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    ctx.ellipse(cx, yTop, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - rx, yTop);
    ctx.lineTo(cx, yBot);
    ctx.lineTo(cx + rx, yTop);
    ctx.stroke();

    // Height & radii dashed
    ctx.strokeStyle = "#e05d44";
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(cx, yTop);
    ctx.lineTo(cx, yBot);
    ctx.moveTo(cx, yTop);
    ctx.lineTo(cx + rx, yTop);
    ctx.moveTo(cx, yWater);
    ctx.lineTo(cx + waterRx, yWater);
    ctx.stroke();
    ctx.setLineDash([]);

    drawLabelBadge(ctx, `R = ${l1}`, cx + rx / 2, yTop - 16, "#e05d44");
    drawLabelBadge(ctx, `H = ${l2}`, cx - rx - 24, cy);
    drawLabelBadge(ctx, l3 || "r", cx + waterRx / 2, yWater - 12, "#0284c7");
    drawLabelBadge(ctx, "h", cx - 18, (yWater + yBot) / 2, "#0284c7");
    summary = `r / h = ${l1} / ${l2}   |   V = (1/3)πr²h`;
  } else if (spec.kind === "sliding-ladder") {
    // سلّم بطول L ينزلق على حائط عمودي (المعدلات المرتبطة بالزمن)
    const wallX = 135;
    const floorY = CANVAS_H - 72;
    const ladderPx = 250;
    const angle = (Math.max(18, Math.min(72, spec.dim3 || 52)) * Math.PI) / 180;
    const xPx = ladderPx * Math.cos(angle);
    const yPx = ladderPx * Math.sin(angle);

    // Wall & Floor
    ctx.strokeStyle = "#0f231f";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(wallX, 58);
    ctx.lineTo(wallX, floorY);
    ctx.lineTo(CANVAS_W - 60, floorY);
    ctx.stroke();

    // Wall hatching
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 1.2;
    for (let y = 70; y < floorY; y += 18) {
      ctx.beginPath();
      ctx.moveTo(wallX - 14, y + 10);
      ctx.lineTo(wallX, y);
      ctx.stroke();
    }

    // Ladder beam
    ctx.strokeStyle = "#0f766e";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(wallX, floorY - yPx);
    ctx.lineTo(wallX + xPx, floorY);
    ctx.stroke();

    // Motion arrows dx/dt and dy/dt
    ctx.strokeStyle = "#e05d44";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(wallX + xPx + 14, floorY - 12);
    ctx.lineTo(wallX + xPx + 52, floorY - 12);
    ctx.lineTo(wallX + xPx + 44, floorY - 17);
    ctx.moveTo(wallX + xPx + 52, floorY - 12);
    ctx.lineTo(wallX + xPx + 44, floorY - 7);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(wallX + 14, floorY - yPx + 10);
    ctx.lineTo(wallX + 14, floorY - yPx + 46);
    ctx.lineTo(wallX + 9, floorY - yPx + 38);
    ctx.moveTo(wallX + 14, floorY - yPx + 46);
    ctx.lineTo(wallX + 19, floorY - yPx + 38);
    ctx.stroke();

    drawLabelBadge(ctx, `L = ${l1}`, wallX + xPx / 2 + 18, floorY - yPx / 2 - 14, "#0f766e");
    drawLabelBadge(ctx, l2 === String(d2) ? "x" : l2, wallX + xPx / 2, floorY + 22);
    drawLabelBadge(ctx, l3 || "y", wallX - 28, floorY - yPx / 2);
    drawLabelBadge(ctx, "dx/dt", wallX + xPx + 34, floorY - 28, "#e05d44");
    drawLabelBadge(ctx, "dy/dt", wallX + 38, floorY - yPx + 28, "#e05d44");
    summary = `x² + y² = (${l1})²   |   x(dx/dt) + y(dy/dt) = 0`;
  } else if (spec.kind === "lamp-shadow") {
    // مصباح شارع وظل شخص يبتعد عنه (تشابه المثلثات - المعدلات المرتبطة)
    const groundY = CANVAS_H - 72;
    const lampX = 92;
    const lampTopY = 74;
    const personX = 278;
    const personH = 92;
    const lampH = groundY - lampTopY;
    const shadowTipX = lampX + ((personX - lampX) * lampH) / (lampH - personH);

    // Ground
    ctx.strokeStyle = "#0f231f";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(46, groundY);
    ctx.lineTo(CANVAS_W - 40, groundY);
    ctx.stroke();

    // Lamp post
    ctx.strokeStyle = "#0f231f";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(lampX, groundY);
    ctx.lineTo(lampX, lampTopY);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(lampX, lampTopY, 8, 0, Math.PI * 2);
    ctx.fillStyle = "#facc15";
    ctx.fill();
    ctx.stroke();

    // Person
    ctx.strokeStyle = "#0f766e";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(personX, groundY);
    ctx.lineTo(personX, groundY - personH);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(personX, groundY - personH - 7, 7, 0, Math.PI * 2);
    ctx.fillStyle = "#0f766e";
    ctx.fill();

    // Light ray & shadow highlight
    ctx.strokeStyle = "#e05d44";
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(lampX, lampTopY);
    ctx.lineTo(Math.min(CANVAS_W - 44, shadowTipX), groundY);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(personX, groundY);
    ctx.lineTo(Math.min(CANVAS_W - 44, shadowTipX), groundY);
    ctx.stroke();

    drawLabelBadge(ctx, `H = ${l1}`, lampX - 28, (lampTopY + groundY) / 2);
    drawLabelBadge(ctx, `h = ${l2}`, personX - 24, groundY - personH / 2, "#0f766e");
    drawLabelBadge(ctx, "x", (lampX + personX) / 2, groundY + 22);
    drawLabelBadge(ctx, l3 || `s ${rli("(الظل)")}`, (personX + Math.min(CANVAS_W - 44, shadowTipX)) / 2, groundY + 22, "#e05d44");
    summary = `s / ${l2} = (x + s) / ${l1}`;
  } else if (spec.kind === "cylinder-in-cone") {
    // أسطوانة محصورة داخل مخروط (تطبيقات القيم القصوى ثلاثية الأبعاد)
    const rx = 128;
    const ry = 30;
    const H = 235;
    const yApex = cy - H / 2 - 6;
    const yBase = cy + H / 2 - 6;

    const cylH = H * ratio;
    const cylR = rx * (1 - ratio);
    const cylRy = ry * (1 - ratio);
    const yCylTop = yBase - cylH;

    // Outer cone
    ctx.strokeStyle = "#0f231f";
    ctx.lineWidth = 2.2;
    ctx.fillStyle = "rgba(15, 118, 110, 0.08)";
    ctx.beginPath();
    ctx.moveTo(cx, yApex);
    ctx.lineTo(cx - rx, yBase);
    ctx.ellipse(cx, yBase, rx, ry, 0, Math.PI, 0, true);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner cylinder
    ctx.fillStyle = "rgba(212, 239, 88, 0.36)";
    ctx.strokeStyle = "#0f766e";
    ctx.lineWidth = 2.2;
    ctx.fillRect(cx - cylR, yCylTop, cylR * 2, cylH);
    ctx.beginPath();
    ctx.ellipse(cx, yCylTop, cylR, cylRy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - cylR, yCylTop);
    ctx.lineTo(cx - cylR, yBase);
    ctx.moveTo(cx + cylR, yCylTop);
    ctx.lineTo(cx + cylR, yBase);
    ctx.stroke();

    drawLabelBadge(ctx, `R = ${l1}`, cx + rx / 2, yBase + 22);
    drawLabelBadge(ctx, `H = ${l2}`, cx - rx - 22, cy);
    drawLabelBadge(ctx, "r", cx + cylR / 2, yCylTop - 12, "#0f766e");
    drawLabelBadge(ctx, l3 || "h", cx + cylR + 18, (yCylTop + yBase) / 2, "#0f766e");
    summary = `r / R = (H - h) / H   |   V_cyl = πr²h`;
  }

  if (spec.showMetrics && summary) {
    ctx.save();
    ctx.direction = /[\u0600-\u06FF]/.test(summary) ? "rtl" : "ltr";
    ctx.font = "bold 12px 'Space Grotesk', 'Cairo', sans-serif";
    const w = ctx.measureText(summary).width + 20;
    ctx.fillStyle = "#0f231f";
    ctx.fillRect(CANVAS_W - w - 14, 10, w, 24);
    ctx.fillStyle = "#d4ef58";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(summary, CANVAS_W - 14 - w / 2, 22);
    ctx.restore();
  }
};

// =========================================================================
// C. BUSINESS MATH & STATISTICS (LINEAR PROGRAMMING, BREAK-EVEN, NORMAL, VENN, BOX PLOT)
// =========================================================================
export type BusinessToolKind =
  | "linear-programming"
  | "break-even"
  | "normal-dist"
  | "venn-diagram"
  | "box-plot";

export interface BusinessSpec {
  kind: BusinessToolKind;
  // Linear Programming: constraints formatted as "a,b,c" meaning a*x + b*y <= c (x>=0, y>=0)
  lpConstraints: string; // e.g. "1,1,8; 2,1,12"
  lpShowCorners: boolean;
  // Break-Even: C(x) = fixed + varCost * x, R(x) = price * x
  beFixed: number;
  beVarCost: number;
  bePrice: number;
  beShowPoint: boolean;
  // Normal Distribution: mean, sd, z1, z2, shadeMode
  normMean: number;
  normSd: number;
  normA: number;
  normB: number;
  normShowProb: boolean;
  normShowEmpirical?: boolean;
  // Venn diagram
  vennLabelA: string;
  vennLabelB: string;
  vennOnlyA: string;
  vennBoth: string;
  vennOnlyB: string;
  vennOutside: string;
  // Box plot: Min, Q1, Med, Q3, Max
  boxValues: string;
  boxTitle: string;
}

export const renderBusinessTool = (canvas: HTMLCanvasElement, spec: BusinessSpec): string | null => {
  const ctx = setupCrispCanvas(canvas);
  if (!ctx) return "تعذر تهيئة اللوحة.";

  if (spec.kind === "linear-programming") {
    // البرمجة الخطية ومنطقة الحلول الممكنة (رياضيات الأعمال)
    const constraints = spec.lpConstraints
      .split(";")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const nums = line.split(",").map((s) => Number(s.trim()));
        return nums.length === 3 && nums.every(Number.isFinite)
          ? { a: nums[0], b: nums[1], c: nums[2] }
          : null;
      })
      .filter((item): item is { a: number; b: number; c: number } => Boolean(item));

    if (constraints.length === 0) return "أدخل قيدًا واحدًا على الأقل بصيغة: a,b,c (مثل 1,1,8; 2,1,12)";

    let maxX = 8;
    let maxY = 8;
    constraints.forEach(({ a, b, c }) => {
      if (a > 0 && c > 0) maxX = Math.max(maxX, Math.ceil((c / a) * 1.15));
      if (b > 0 && c > 0) maxY = Math.max(maxY, Math.ceil((c / b) * 1.15));
    });

    const { toPxX, toPxY, plotLeft, plotRight, plotTop, plotBottom } = drawCoordinateGrid(
      ctx,
      0,
      maxX,
      0,
      maxY,
    );

    // Find all feasible corner points (intersections of constraints + axes)
    const lines = [
      { a: 1, b: 0, c: 0 }, // x = 0
      { a: 0, b: 1, c: 0 }, // y = 0
      ...constraints,
    ];

    const isFeasible = (x: number, y: number) =>
      x >= -1e-6 &&
      y >= -1e-6 &&
      constraints.every(({ a, b, c }) => a * x + b * y <= c + 1e-6);

    const corners: { x: number; y: number }[] = [];
    for (let i = 0; i < lines.length; i += 1) {
      for (let j = i + 1; j < lines.length; j += 1) {
        const det = lines[i].a * lines[j].b - lines[j].a * lines[i].b;
        if (Math.abs(det) < 1e-9) continue;
        const x = (lines[i].c * lines[j].b - lines[j].c * lines[i].b) / det;
        const y = (lines[i].a * lines[j].c - lines[j].a * lines[i].c) / det;
        if (isFeasible(x, y) && !corners.some((p) => Math.hypot(p.x - x, p.y - y) < 1e-4)) {
          corners.push({ x: Math.max(0, x), y: Math.max(0, y) });
        }
      }
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(plotLeft, plotTop, plotRight - plotLeft, plotBottom - plotTop);
    ctx.clip();

    // Shade feasible polygon by sorting corners around centroid
    if (corners.length >= 3) {
      const cxPoly = corners.reduce((s, p) => s + p.x, 0) / corners.length;
      const cyPoly = corners.reduce((s, p) => s + p.y, 0) / corners.length;
      const sorted = [...corners].sort(
        (p1, p2) => Math.atan2(p1.y - cyPoly, p1.x - cxPoly) - Math.atan2(p2.y - cyPoly, p2.x - cxPoly),
      );
      ctx.fillStyle = "rgba(15, 118, 110, 0.25)";
      ctx.beginPath();
      sorted.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(toPxX(pt.x), toPxY(pt.y));
        else ctx.lineTo(toPxX(pt.x), toPxY(pt.y));
      });
      ctx.closePath();
      ctx.fill();
    }

    // Draw constraint lines
    constraints.forEach(({ a, b, c }, idx) => {
      const color = CURVE_COLORS[idx % CURVE_COLORS.length];
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      if (Math.abs(b) > 1e-9) {
        ctx.moveTo(toPxX(0), toPxY(c / b));
        ctx.lineTo(toPxX(maxX), toPxY((c - a * maxX) / b));
      } else if (Math.abs(a) > 1e-9) {
        ctx.moveTo(toPxX(c / a), toPxY(0));
        ctx.lineTo(toPxX(c / a), toPxY(maxY));
      }
      ctx.stroke();
    });

    // Plot corners
    if (spec.lpShowCorners) {
      corners.forEach((pt) => {
        const px = toPxX(pt.x);
        const py = toPxY(pt.y);
        ctx.beginPath();
        ctx.arc(px, py, 5, 0, Math.PI * 2);
        ctx.fillStyle = "#e05d44";
        ctx.fill();
        drawLabelBadge(ctx, `(${pt.x.toFixed(1).replace(/\.0$/, "")}, ${pt.y.toFixed(1).replace(/\.0$/, "")})`, px + 26, py - 14, "#0f231f");
      });
    }
    ctx.restore();
    return null;
  }

  if (spec.kind === "break-even") {
    // تحليل نقطة التعادل: الإيراد R(x) والتكلفة C(x) (رياضيات الأعمال)
    const F = Math.max(0, spec.beFixed);
    const v = Math.max(0, spec.beVarCost);
    const p = Math.max(0.1, spec.bePrice);
    if (p <= v) return "سعر البيع p يجب أن يكون أكبر من التكلفة المتغيرة v لتحقيق نقطة تعادل.";

    const xStar = F / (p - v);
    const yStar = p * xStar;
    const xMax = Math.max(10, Math.ceil(xStar * 1.8));
    const yMax = Math.max(100, Math.ceil(p * xMax * 1.1));

    const { toPxX, toPxY, plotLeft, plotRight, plotTop, plotBottom } = drawCoordinateGrid(
      ctx,
      0,
      xMax,
      0,
      yMax,
    );

    ctx.save();
    ctx.beginPath();
    ctx.rect(plotLeft, plotTop, plotRight - plotLeft, plotBottom - plotTop);
    ctx.clip();

    // Loss zone (red tint) left of xStar
    ctx.fillStyle = "rgba(220, 38, 38, 0.14)";
    ctx.beginPath();
    ctx.moveTo(toPxX(0), toPxY(0));
    ctx.lineTo(toPxX(0), toPxY(F));
    ctx.lineTo(toPxX(xStar), toPxY(yStar));
    ctx.closePath();
    ctx.fill();

    // Profit zone (emerald tint) right of xStar
    ctx.fillStyle = "rgba(15, 118, 110, 0.18)";
    ctx.beginPath();
    ctx.moveTo(toPxX(xStar), toPxY(yStar));
    ctx.lineTo(toPxX(xMax), toPxY(p * xMax));
    ctx.lineTo(toPxX(xMax), toPxY(F + v * xMax));
    ctx.closePath();
    ctx.fill();

    // Revenue R(x) = p*x
    ctx.strokeStyle = "#0f766e";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(toPxX(0), toPxY(0));
    ctx.lineTo(toPxX(xMax), toPxY(p * xMax));
    ctx.stroke();

    // Cost C(x) = F + v*x
    ctx.strokeStyle = "#e05d44";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(toPxX(0), toPxY(F));
    ctx.lineTo(toPxX(xMax), toPxY(F + v * xMax));
    ctx.stroke();

    // Break-even point
    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 1.4;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(toPxX(xStar), toPxY(0));
    ctx.lineTo(toPxX(xStar), toPxY(yStar));
    ctx.lineTo(toPxX(0), toPxY(yStar));
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.beginPath();
    ctx.arc(toPxX(xStar), toPxY(yStar), 5.5, 0, Math.PI * 2);
    ctx.fillStyle = "#0f231f";
    ctx.fill();

    drawLabelBadge(ctx, "منطقة الربح", toPxX(xStar * 1.45), toPxY(yStar * 1.38), "#0f766e");
    drawLabelBadge(ctx, "خسارة", toPxX(xStar * 0.35), toPxY(F * 0.72), "#dc2626");
    if (spec.beShowPoint) {
      drawLabelBadge(ctx, `التعادل ${lri(`(${xStar.toFixed(1)}, ${yStar.toFixed(0)})`)}`, toPxX(xStar), toPxY(yStar) - 20);
    }
    ctx.restore();
    return null;
  }

  if (spec.kind === "normal-dist") {
    // منحنى التوزيع الطبيعي (مشترك للمتقدم ف2 والأعمال ف2)
    const mu = spec.normMean;
    const sigma = Math.max(0.1, spec.normSd);
    const a = spec.normA;
    const b = spec.normB;
    if (a >= b) return "يجب أن يكون الحد الأدنى a أقل من الحد الأعلى b.";

    const pdf = (x: number) =>
      Math.exp(-0.5 * ((x - mu) / sigma) ** 2) / (sigma * Math.sqrt(2 * Math.PI));

    const xMin = mu - 3.6 * sigma;
    const xMax = mu + 3.6 * sigma;
    const maxPdf = pdf(mu);
    const prob = integrateSimpson(pdf, a, b, 300);

    const left = 46;
    const right = CANVAS_W - 46;
    const baseY = CANVAS_H - 68;
    const topY = 64;
    const toX = (x: number) => left + ((x - xMin) / (xMax - xMin)) * (right - left);
    const toY = (y: number) => baseY - (y / (maxPdf * 1.12)) * (baseY - topY);

    // Shaded area between a and b
    ctx.fillStyle = "rgba(15, 118, 110, 0.32)";
    ctx.beginPath();
    const clampedA = Math.max(xMin, a);
    const clampedB = Math.min(xMax, b);
    ctx.moveTo(toX(clampedA), baseY);
    for (let i = 0; i <= 180; i += 1) {
      const x = clampedA + (i / 180) * (clampedB - clampedA);
      ctx.lineTo(toX(x), toY(pdf(x)));
    }
    ctx.lineTo(toX(clampedB), baseY);
    ctx.closePath();
    ctx.fill();

    // Bell curve
    ctx.strokeStyle = "#0f231f";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let i = 0; i <= 300; i += 1) {
      const x = xMin + (i / 300) * (xMax - xMin);
      const px = toX(x);
      const py = toY(pdf(x));
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Axis
    ctx.strokeStyle = "#0f231f";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(left - 10, baseY);
    ctx.lineTo(right + 10, baseY);
    ctx.stroke();

    // Mean line dashed
    ctx.strokeStyle = "#94a3b8";
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(toX(mu), baseY);
    ctx.lineTo(toX(mu), toY(maxPdf));
    ctx.stroke();
    ctx.setLineDash([]);

    // Standard deviation ticks
    ctx.fillStyle = "#4b645d";
    ctx.font = "600 11px 'Space Grotesk', sans-serif";
    ctx.textAlign = "center";
    [-3, -2, -1, 0, 1, 2, 3].forEach((k) => {
      const val = mu + k * sigma;
      const px = toX(val);
      ctx.beginPath();
      ctx.moveTo(px, baseY - 4);
      ctx.lineTo(px, baseY + 4);
      ctx.stroke();
      ctx.fillText(Number.isInteger(val) ? String(val) : val.toFixed(1), px, baseY + 18);
    });

    // Shaded boundary labels
    drawLabelBadge(ctx, `a=${a}`, toX(clampedA), baseY + 38, "#0f766e");
    drawLabelBadge(ctx, `b=${b}`, toX(clampedB), baseY + 38, "#0f766e");

    // Empirical Rule (68% - 95% - 99.7%) bands (G12 A3mal p.71-72)
    if (spec.normShowEmpirical) {
      [
        { k: 1, label: "68%", yOff: 38, color: "#0f766e" },
        { k: 2, label: "95%", yOff: 18, color: "#2563eb" },
        { k: 3, label: "99.7%", yOff: -2, color: "#7c3aed" },
      ].forEach(({ k, label, yOff, color }) => {
        const x1 = toX(mu - k * sigma);
        const x2 = toX(mu + k * sigma);
        const yy = topY + yOff;
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(x1, yy);
        ctx.lineTo(x2, yy);
        ctx.moveTo(x1, yy - 4);
        ctx.lineTo(x1, yy + 4);
        ctx.moveTo(x2, yy - 4);
        ctx.lineTo(x2, yy + 4);
        ctx.stroke();
        drawLabelBadge(ctx, label, (x1 + x2) / 2, yy, color);
        ctx.restore();
      });
    }

    if (spec.normShowProb) {
      const text = `P(${a} ≤ X ≤ ${b}) ≈ ${prob.toFixed(4)} (${(prob * 100).toFixed(1)}%)`;
      ctx.font = "bold 12px 'Space Grotesk', sans-serif";
      const w = ctx.measureText(text).width + 20;
      ctx.fillStyle = "#0f231f";
      ctx.fillRect(CANVAS_W - w - 14, 12, w, 24);
      ctx.fillStyle = "#d4ef58";
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillText(text, CANVAS_W - 24, 24);
    }
    return null;
  }

  if (spec.kind === "venn-diagram") {
    // مخطط فن للاحتمالات (الأعمال والحادي عشر)
    const pad = 42;
    ctx.strokeStyle = "#0f231f";
    ctx.lineWidth = 2.2;
    ctx.fillStyle = "#f8faf8";
    ctx.fillRect(pad, pad, CANVAS_W - 2 * pad, CANVAS_H - 2 * pad);
    ctx.strokeRect(pad, pad, CANVAS_W - 2 * pad, CANVAS_H - 2 * pad);

    const cy = CANVAS_H / 2 + 6;
    const r = 112;
    const c1 = { x: CANVAS_W / 2 - 66, y: cy };
    const c2 = { x: CANVAS_W / 2 + 66, y: cy };

    ctx.fillStyle = "rgba(15, 118, 110, 0.22)";
    ctx.strokeStyle = "#0f766e";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(c1.x, c1.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "rgba(224, 93, 68, 0.22)";
    ctx.strokeStyle = "#e05d44";
    ctx.beginPath();
    ctx.arc(c2.x, c2.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    drawLabelBadge(ctx, "Ω", pad + 22, pad + 20);
    drawLabelBadge(ctx, spec.vennLabelA || "A", c1.x - 42, c1.y - r - 14, "#0f766e");
    drawLabelBadge(ctx, spec.vennLabelB || "B", c2.x + 42, c2.y - r - 14, "#e05d44");
    drawLabelBadge(ctx, spec.vennOnlyA || "0.3", c1.x - 42, cy, "#0f231f");
    drawLabelBadge(ctx, spec.vennBoth || "0.2", CANVAS_W / 2, cy, "#0f231f");
    drawLabelBadge(ctx, spec.vennOnlyB || "0.35", c2.x + 42, cy, "#0f231f");
    drawLabelBadge(ctx, spec.vennOutside || "0.15", CANVAS_W - pad - 44, CANVAS_H - pad - 24, "#4b645d");
    return null;
  }

  // Box & Whisker Plot (الصندوق ذو العارضتين)
  const nums = spec.boxValues
    .split(",")
    .map((s) => Number(s.trim()))
    .filter(Number.isFinite);
  if (nums.length !== 5) return "أدخل 5 قيم بالترتيب: Min, Q1, Median, Q3, Max";
  const [minV, q1, med, q3, maxV] = nums;
  if (!(minV <= q1 && q1 <= med && med <= q3 && q3 <= maxV) || minV === maxV) {
    return "تأكد أن القيم مرتبة تصاعديًا: Min ≤ Q1 ≤ Median ≤ Q3 ≤ Max";
  }

  const left = 54;
  const right = CANVAS_W - 54;
  const padRange = (maxV - minV) * 0.12;
  const lo = minV - padRange;
  const hi = maxV + padRange;
  const toX = (v: number) => left + ((v - lo) / (hi - lo)) * (right - left);

  ctx.fillStyle = "#0f231f";
  ctx.font = "bold 16px 'Cairo', sans-serif";
  ctx.textAlign = "center";
  drawArabicText(ctx, spec.boxTitle || "مخطط الصندوق ذو العارضتين", CANVAS_W / 2, 42);

  const boxY = 175;
  const boxH = 84;
  const axisY = 316;

  // Whiskers
  ctx.strokeStyle = "#0f231f";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(toX(minV), boxY + boxH / 2);
  ctx.lineTo(toX(q1), boxY + boxH / 2);
  ctx.moveTo(toX(q3), boxY + boxH / 2);
  ctx.lineTo(toX(maxV), boxY + boxH / 2);
  // End caps
  ctx.moveTo(toX(minV), boxY + 16);
  ctx.lineTo(toX(minV), boxY + boxH - 16);
  ctx.moveTo(toX(maxV), boxY + 16);
  ctx.lineTo(toX(maxV), boxY + boxH - 16);
  ctx.stroke();

  // Box Q1..Q3
  ctx.fillStyle = "rgba(15, 118, 110, 0.22)";
  ctx.strokeStyle = "#0f766e";
  ctx.lineWidth = 2.6;
  ctx.fillRect(toX(q1), boxY, toX(q3) - toX(q1), boxH);
  ctx.strokeRect(toX(q1), boxY, toX(q3) - toX(q1), boxH);

  // Median line
  ctx.strokeStyle = "#e05d44";
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(toX(med), boxY);
  ctx.lineTo(toX(med), boxY + boxH);
  ctx.stroke();

  // Axis
  ctx.strokeStyle = "#4b645d";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(left, axisY);
  ctx.lineTo(right, axisY);
  ctx.stroke();

  [
    { v: minV, lbl: `Min=${minV}` },
    { v: q1, lbl: `Q1=${q1}` },
    { v: med, lbl: `Med=${med}` },
    { v: q3, lbl: `Q3=${q3}` },
    { v: maxV, lbl: `Max=${maxV}` },
  ].forEach(({ v, lbl }, i) => {
    const px = toX(v);
    ctx.beginPath();
    ctx.moveTo(px, axisY - 5);
    ctx.lineTo(px, axisY + 5);
    ctx.stroke();
    drawLabelBadge(ctx, lbl, px, i % 2 === 0 ? boxY - 22 : boxY + boxH + 24, i === 2 ? "#e05d44" : "#0f231f");
  });

  return null;
};

// =========================================================================
// D. 3D VECTORS IN R^3 & COMPLEX ARGAND PLANE (ADVANCED MATH)
// =========================================================================
export interface Vector3DSpec {
  vx: number;
  vy: number;
  vz: number;
  label: string;
  showSecond?: boolean;
  ux?: number;
  uy?: number;
  uz?: number;
}

export const renderVector3D = (canvas: HTMLCanvasElement, spec: Vector3DSpec): void => {
  const ctx = setupCrispCanvas(canvas);
  if (!ctx) return;

  const ox = CANVAS_W / 2 - 12;
  const oy = CANVAS_H / 2 + 28;
  const u2x = spec.ux ?? 0;
  const u2y = spec.uy ?? 0;
  const u2z = spec.uz ?? 0;
  const maxC =
    Math.max(
      4,
      Math.abs(spec.vx),
      Math.abs(spec.vy),
      Math.abs(spec.vz),
      spec.showSecond ? Math.abs(u2x) : 0,
      spec.showSecond ? Math.abs(u2y) : 0,
      spec.showSecond ? Math.abs(u2z) : 0,
    ) + 1;
  const scale = 135 / maxC;

  // Isometric-like 3D projection: x forward-left, y right, z up
  const proj = (x: number, y: number, z: number) => ({
    px: ox + (y - x * 0.65) * scale,
    py: oy + (x * 0.45 - z) * scale,
  });

  const drawAxis = (x: number, y: number, z: number, lbl: string) => {
    const end = proj(x, y, z);
    const neg = proj(-x * 0.35, -y * 0.35, -z * 0.35);
    ctx.save();
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1.3;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(neg.px, neg.py);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = "#0f231f";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(end.px, end.py);
    ctx.stroke();
    drawLabelBadge(ctx, lbl, end.px + (lbl === "y" ? 14 : 0), end.py + (lbl === "z" ? -14 : 14));
    ctx.restore();
  };

  drawAxis(maxC, 0, 0, "x");
  drawAxis(0, maxC, 0, "y");
  drawAxis(0, 0, maxC, "z");

  const drawArrow3D = (x: number, y: number, z: number, color: string, name: string, withBox: boolean) => {
    const pV = proj(x, y, z);
    if (withBox) {
      const pX = proj(x, 0, 0);
      const pY = proj(0, y, 0);
      const pXY = proj(x, y, 0);
      const pZ = proj(0, 0, z);
      ctx.save();
      ctx.strokeStyle = "#0f766e";
      ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(pX.px, pX.py);
      ctx.lineTo(pXY.px, pXY.py);
      ctx.lineTo(pY.px, pY.py);
      ctx.moveTo(pXY.px, pXY.py);
      ctx.lineTo(pV.px, pV.py);
      ctx.lineTo(pZ.px, pZ.py);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(pV.px, pV.py);
    ctx.stroke();
    const ang = Math.atan2(pV.py - oy, pV.px - ox);
    ctx.beginPath();
    ctx.moveTo(pV.px, pV.py);
    ctx.lineTo(pV.px - 11 * Math.cos(ang - 0.4), pV.py - 11 * Math.sin(ang - 0.4));
    ctx.lineTo(pV.px - 11 * Math.cos(ang + 0.4), pV.py - 11 * Math.sin(ang + 0.4));
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    drawLabelBadge(ctx, `${name} = ⟨${x}, ${y}, ${z}⟩`, pV.px + 14, pV.py - 16, color);
  };

  drawArrow3D(spec.vx, spec.vy, spec.vz, "#e05d44", spec.label || "v", true);

  const magV = Math.hypot(spec.vx, spec.vy, spec.vz);
  if (spec.showSecond) {
    drawArrow3D(u2x, u2y, u2z, "#2563eb", "u", false);
    const magU = Math.hypot(u2x, u2y, u2z);
    const dot = spec.vx * u2x + spec.vy * u2y + spec.vz * u2z;
    const cosTheta = magV > 0 && magU > 0 ? Math.max(-1, Math.min(1, dot / (magV * magU))) : 1;
    const deg = (Math.acos(cosTheta) * 180) / Math.PI;
    drawLabelBadge(ctx, `u·v = ${dot.toFixed(1)}  |  θ = ${deg.toFixed(1)}°`, CANVAS_W - 118, 22, "#0f231f");
  } else {
    drawLabelBadge(
      ctx,
      `|v| = √${(spec.vx ** 2 + spec.vy ** 2 + spec.vz ** 2).toFixed(0)} ≈ ${magV.toFixed(2)}`,
      CANVAS_W - 105,
      22,
      "#0f766e",
    );
  }
};

export interface ComplexPlaneSpec {
  re: number;
  im: number;
  locusRadius: number;
  showLocusCircle: boolean;
  showConjugate: boolean;
}

export const renderComplexPlane = (canvas: HTMLCanvasElement, spec: ComplexPlaneSpec): void => {
  const ctx = setupCrispCanvas(canvas);
  if (!ctx) return;

  const maxCoord = Math.max(
    5,
    Math.ceil(Math.max(Math.abs(spec.re) + (spec.showLocusCircle ? spec.locusRadius : 0), Math.abs(spec.im) + (spec.showLocusCircle ? spec.locusRadius : 0)) + 1.5),
  );
  const { toPxX, toPxY } = drawCoordinateGrid(ctx, -maxCoord, maxCoord, -maxCoord, maxCoord);

  // Override axis captions for Re & Im
  drawLabelBadge(ctx, "Re", CANVAS_W - 22, toPxY(0) - 16, "#0f766e");
  drawLabelBadge(ctx, "Im", toPxX(0) + 22, 24, "#0f766e");

  const zPx = toPxX(spec.re);
  const zPy = toPxY(spec.im);

  // Optional Locus Circle |z - z0| = r
  if (spec.showLocusCircle && spec.locusRadius > 0) {
    const rPxX = Math.abs(toPxX(spec.re + spec.locusRadius) - zPx);
    const rPxY = Math.abs(toPxY(spec.im + spec.locusRadius) - zPy);
    ctx.save();
    ctx.fillStyle = "rgba(15, 118, 110, 0.12)";
    ctx.strokeStyle = "#0f766e";
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.ellipse(zPx, zPy, rPxX, rPxY, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Vector from origin to z = a + bi
  ctx.strokeStyle = "#e05d44";
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(toPxX(0), toPxY(0));
  ctx.lineTo(zPx, zPy);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(zPx, zPy, 5.5, 0, Math.PI * 2);
  ctx.fillStyle = "#e05d44";
  ctx.fill();

  const mod = Math.hypot(spec.re, spec.im);
  const argDeg = (Math.atan2(spec.im, spec.re) * 180) / Math.PI;
  const sign = spec.im >= 0 ? "+" : "-";
  drawLabelBadge(ctx, `z = ${spec.re} ${sign} ${Math.abs(spec.im)}i`, zPx + 42, zPy - 14, "#e05d44");

  if (spec.showConjugate) {
    const conjPy = toPxY(-spec.im);
    ctx.strokeStyle = "#7c3aed";
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(toPxX(0), toPxY(0));
    ctx.lineTo(zPx, conjPy);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(zPx, conjPy, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = "#7c3aed";
    ctx.fill();
    drawLabelBadge(ctx, "z̄", zPx + 18, conjPy + 12, "#7c3aed");
  }

  drawLabelBadge(ctx, `|z| = ${mod.toFixed(2)}  |  Arg(z) = ${argDeg.toFixed(1)}°`, CANVAS_W - 122, 22, "#0f231f");
};
