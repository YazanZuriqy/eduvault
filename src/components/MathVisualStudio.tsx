"use client";

import { useEffect, useRef, useState } from "react";
import type { MathfieldElement } from "mathlive";
import { latexToExpression } from "@/utils/mathParser";
import {
  CANVAS_H,
  CANVAS_W,
  CURVE_COLORS,
  renderAreaUnderCurve,
  renderExtraMathTool,
  renderFunctionsPlot,
  renderGeometry2D,
  renderGeometry3D,
  renderSolidOfRevolution,
  type FunctionPieceSpec,
  type RiemannMode,
  type Shape2DKind,
  type Shape3DKind,
} from "@/utils/mathCanvasRenderers";
import {
  renderBusinessTool,
  renderComplexPlane,
  renderCurriculum2D,
  renderRelated3D,
  renderVector3D,
  type BusinessToolKind,
  type Curriculum2DKind,
  type Related3DKind,
} from "@/utils/mathCurriculumRenderers";
import { IconCheckCircle, IconPlus, IconTrash } from "@/components/Icons";

export type StudioModule =
  | "functions"
  | "area"
  | "revolution"
  | "geo2d"
  | "geo3d"
  | "business"
  | "algebra";

type Combined2DKind = Shape2DKind | Curriculum2DKind;
type Combined3DKind = Shape3DKind | Related3DKind;
type BusinessSubTab = BusinessToolKind | "bar-chart";
type AlgebraSubTab = "sign-chart" | "number-line" | "vectors-2d" | "vectors-3d" | "complex";

const CURRICULUM_2D_KINDS = new Set<string>([
  "inscribed-angle",
  "two-tangents",
  "elevation-angle",
  "inscribed-rect",
  "open-box-net",
  "conic-parabola",
  "conic-ellipse",
  "conic-hyperbola",
]);

const RELATED_3D_KINDS = new Set<string>([
  "conical-tank",
  "sliding-ladder",
  "lamp-shadow",
  "cylinder-in-cone",
]);

interface MathVisualStudioProps {
  onInsert: (dataUrl: string, label?: string) => void;
  insertButtonLabel?: string;
  initialModule?: StudioModule;
}

const createPiece = (expr = "x^2"): FunctionPieceSpec => ({
  key: crypto.randomUUID(),
  expression: expr,
  domainMin: "",
  domainMax: "",
  minClosed: true,
  maxClosed: true,
});

const SYMBOL_GROUPS: { label: string; tokens: { label: string; token: string }[] }[] = [
  {
    label: "أساسي",
    tokens: [
      { label: "x", token: "x" },
      { label: "+", token: "+" },
      { label: "−", token: "-" },
      { label: "×", token: "*" },
      { label: "÷", token: "/" },
      { label: "^", token: "^" },
      { label: "(", token: "(" },
      { label: ")", token: ")" },
    ],
  },
  {
    label: "جذور وأسس",
    tokens: [
      { label: "√x", token: "sqrt(" },
      { label: "∛x", token: "cbrt(" },
      { label: "eˣ", token: "exp(" },
      { label: "|x|", token: "abs(" },
      { label: "ln", token: "ln(" },
      { label: "log", token: "log(" },
    ],
  },
  {
    label: "مثلثات",
    tokens: [
      { label: "sin", token: "sin(" },
      { label: "cos", token: "cos(" },
      { label: "tan", token: "tan(" },
      { label: "sec", token: "sec(" },
      { label: "π", token: "pi" },
      { label: "e", token: "e" },
    ],
  },
];

const MathVisualStudio = ({
  onInsert,
  insertButtonLabel = "إدراج الشكل في السؤال",
  initialModule = "functions",
}: MathVisualStudioProps) => {
  const [activeModule, setActiveModule] = useState<StudioModule>(initialModule);
  const [error, setError] = useState<string | null>(null);
  const [insertedFlash, setInsertedFlash] = useState(false);

  // 1. Functions
  const [pieces, setPieces] = useState<FunctionPieceSpec[]>([createPiece("x^2 - 2")]);
  const [activePieceKey, setActivePieceKey] = useState<string | null>(null);
  const [xMin, setXMin] = useState("-6");
  const [xMax, setXMax] = useState("6");
  const [yMin, setYMin] = useState("-6");
  const [yMax, setYMax] = useState("6");
  const [vAsymptotes, setVAsymptotes] = useState("");
  const [hAsymptotes, setHAsymptotes] = useState("");
  const [tangentX, setTangentX] = useState("");
  const [customPoints, setCustomPoints] = useState("");
  const [showLegend, setShowLegend] = useState(true);
  const [activeSymbolGroup, setActiveSymbolGroup] = useState(SYMBOL_GROUPS[0].label);
  const [isMathKeyboardOpen, setIsMathKeyboardOpen] = useState(false);

  // 2. Area Under Curve
  const [areaF, setAreaF] = useState("4 - x^2");
  const [areaG, setAreaG] = useState("0");
  const [areaA, setAreaA] = useState("-2");
  const [areaB, setAreaB] = useState("2");
  const [areaXMin, setAreaXMin] = useState("-4");
  const [areaXMax, setAreaXMax] = useState("4");
  const [areaYMin, setAreaYMin] = useState("-2");
  const [areaYMax, setAreaYMax] = useState("6");
  const [riemannMode, setRiemannMode] = useState<RiemannMode>("none");
  const [riemannN, setRiemannN] = useState("6");
  const [showAreaValue, setShowAreaValue] = useState(false);
  const [areaStats, setAreaStats] = useState({ signed: 0, area: 0 });

  // 3. 3D Solids of Revolution
  const [revOuter, setRevOuter] = useState("sqrt(x)");
  const [revInner, setRevInner] = useState("");
  const [revA, setRevA] = useState("0");
  const [revB, setRevB] = useState("4");
  const [revAxis, setRevAxis] = useState<"x" | "y" | "y=k" | "x=k">("x");
  const [revAxisK, setRevAxisK] = useState("0");
  const [revTilt, setRevTilt] = useState(24);
  const [revSliceT, setRevSliceT] = useState(0.55);
  const [revShowSlice, setRevShowSlice] = useState(true);
  const [revShowVolume, setRevShowVolume] = useState(false);
  const [revStats, setRevStats] = useState({ vol: 0, overPi: 0 });

  // 4. 2D Geometry, Circles, Conics & Optimization
  const [geo2Kind, setGeo2Kind] = useState<Combined2DKind>("right-triangle");
  const [geo2A, setGeo2A] = useState("8");
  const [geo2B, setGeo2B] = useState("6");
  const [geo2Angle, setGeo2Angle] = useState("60");
  const [geo2LabelA, setGeo2LabelA] = useState("8 cm");
  const [geo2LabelB, setGeo2LabelB] = useState("6 cm");
  const [geo2LabelC, setGeo2LabelC] = useState("x");
  const [geo2ShowFormulas, setGeo2ShowFormulas] = useState(false);
  const [geo2ShowAux, setGeo2ShowAux] = useState(true);

  // 5. 3D Geometry & Related Rates
  const [geo3Kind, setGeo3Kind] = useState<Combined3DKind>("conical-tank");
  const [geo3D1, setGeo3D1] = useState("6");
  const [geo3D2, setGeo3D2] = useState("12");
  const [geo3D3, setGeo3D3] = useState("60");
  const [geo3Label1, setGeo3Label1] = useState("6 m");
  const [geo3Label2, setGeo3Label2] = useState("12 m");
  const [geo3Label3, setGeo3Label3] = useState("r");
  const [geo3ShowMetrics, setGeo3ShowMetrics] = useState(false);
  const [geo3ShowAxis, setGeo3ShowAxis] = useState(true);

  // 6. Business Math & Statistics
  const [bizKind, setBizKind] = useState<BusinessSubTab>("linear-programming");
  const [lpConstraints, setLpConstraints] = useState("1,1,8; 2,1,12");
  const [lpShowCorners, setLpShowCorners] = useState(true);
  const [beFixed, setBeFixed] = useState("1200");
  const [beVarCost, setBeVarCost] = useState("20");
  const [bePrice, setBePrice] = useState("50");
  const [beShowPoint, setBeShowPoint] = useState(true);
  const [normMean, setNormMean] = useState("0");
  const [normSd, setNormSd] = useState("1");
  const [normA, setNormA] = useState("-1");
  const [normB, setNormB] = useState("1.5");
  const [normShowProb, setNormShowProb] = useState(false);
  const [vennLabelA, setVennLabelA] = useState("A");
  const [vennLabelB, setVennLabelB] = useState("B");
  const [vennOnlyA, setVennOnlyA] = useState("0.30");
  const [vennBoth, setVennBoth] = useState("0.20");
  const [vennOnlyB, setVennOnlyB] = useState("0.35");
  const [vennOutside, setVennOutside] = useState("0.15");
  const [boxValues, setBoxValues] = useState("10, 22, 35, 48, 60");
  const [boxTitle, setBoxTitle] = useState("مخطط الصندوق ذو العارضتين");
  const [barTitle, setBarTitle] = useState("التوزيع التكراري للدرجات");
  const [barLabels, setBarLabels] = useState("60-69, 70-79, 80-89, 90-100");
  const [barValues, setBarValues] = useState("5, 12, 18, 9");

  // 7. Algebra, Sign Charts, Vectors (2D/3D) & Complex Numbers
  const [algKind, setAlgKind] = useState<AlgebraSubTab>("sign-chart");
  const [scLabel, setScLabel] = useState("f'(x)");
  const [scPoints, setScPoints] = useState("-2, 1, 4");
  const [scSigns, setScSigns] = useState("+, -, +, +");
  const [scShowArrows, setScShowArrows] = useState(true);
  const [nlMin, setNlMin] = useState("-6");
  const [nlMax, setNlMax] = useState("6");
  const [nlIntervals, setNlIntervals] = useState("[-3, 2); (4, inf)");
  const [ux, setUx] = useState("4");
  const [uy, setUy] = useState("2");
  const [vx, setVx] = useState("-1");
  const [vy, setVy] = useState("3");
  const [showVecSum, setShowVecSum] = useState(true);
  const [v3x, setV3x] = useState("3");
  const [v3y, setV3y] = useState("4");
  const [v3z, setV3z] = useState("5");
  const [v3Label, setV3Label] = useState("v");
  const [cplxRe, setCplxRe] = useState("3");
  const [cplxIm, setCplxIm] = useState("4");
  const [cplxRadius, setCplxRadius] = useState("2");
  const [cplxShowLocus, setCplxShowLocus] = useState(true);
  const [cplxShowConj, setCplxShowConj] = useState(true);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mathContainerRef = useRef<HTMLDivElement | null>(null);
  const mathFieldRef = useRef<MathfieldElement | null>(null);

  useEffect(() => {
    if (!isMathKeyboardOpen || activeModule !== "functions") return;
    let cancelled = false;
    const setup = async () => {
      const { MathfieldElement: MathfieldElementCtor } = await import("mathlive");
      if (cancelled || !mathContainerRef.current) return;
      const field = new MathfieldElementCtor();
      field.setAttribute("math-virtual-keyboard-policy", "manual");
      field.style.width = "100%";
      field.style.direction = "ltr";
      field.style.minHeight = "44px";
      mathContainerRef.current.innerHTML = "";
      mathContainerRef.current.appendChild(field);
      mathFieldRef.current = field;
    };
    void setup();
    return () => {
      cancelled = true;
      window.mathVirtualKeyboard?.hide();
      mathFieldRef.current?.remove();
      mathFieldRef.current = null;
    };
  }, [isMathKeyboardOpen, activeModule]);

  // حراسة شاملة (try/catch) تمنع أي انهيار في الواجهة أثناء كتابة تعبير غير مكتمل مثل x^ أو sin(
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setError(null);

    try {
      if (activeModule === "functions") {
        const err = renderFunctionsPlot(canvas, {
          xMin: Number(xMin),
          xMax: Number(xMax),
          yMin: Number(yMin),
          yMax: Number(yMax),
          pieces,
          vAsymptotes,
          hAsymptotes,
          tangentX,
          customPoints,
          showLegend,
        });
        if (err) setError(err);
      } else if (activeModule === "area") {
        const res = renderAreaUnderCurve(canvas, {
          xMin: Number(areaXMin),
          xMax: Number(areaXMax),
          yMin: Number(areaYMin),
          yMax: Number(areaYMax),
          fExpr: areaF,
          gExpr: areaG,
          a: Number(areaA),
          b: Number(areaB),
          riemannMode,
          riemannN: Number(riemannN) || 6,
          showNumericValue: showAreaValue,
        });
        setAreaStats({ signed: res.signedIntegral, area: res.geometricArea });
        if (res.error) setError(res.error);
      } else if (activeModule === "revolution") {
        const res = renderSolidOfRevolution(canvas, {
          outerExpr: revOuter,
          innerExpr: revInner,
          a: Number(revA),
          b: Number(revB),
          axis: revAxis,
          axisK: Number(revAxisK) || 0,
          tiltDeg: revTilt,
          sliceT: revSliceT,
          showSlice: revShowSlice,
          showVolume: revShowVolume,
        });
        setRevStats({ vol: res.volume, overPi: res.volumeOverPi });
        if (res.error) setError(res.error);
      } else if (activeModule === "geo2d") {
        if (CURRICULUM_2D_KINDS.has(geo2Kind)) {
          renderCurriculum2D(canvas, {
            kind: geo2Kind as Curriculum2DKind,
            param1: Number(geo2A) || 6,
            param2: Number(geo2B) || 4,
            param3: Number(geo2Angle) || 60,
            label1: geo2LabelA,
            label2: geo2LabelB,
            label3: geo2LabelC,
            showMetrics: geo2ShowFormulas,
          });
        } else {
          renderGeometry2D(canvas, {
            kind: geo2Kind as Shape2DKind,
            a: Number(geo2A) || 6,
            b: Number(geo2B) || 4,
            angleDeg: Number(geo2Angle) || 60,
            labelA: geo2LabelA,
            labelB: geo2LabelB,
            labelC: geo2LabelC,
            showFormulas: geo2ShowFormulas,
            showAuxiliary: geo2ShowAux,
          });
        }
      } else if (activeModule === "geo3d") {
        if (RELATED_3D_KINDS.has(geo3Kind)) {
          renderRelated3D(canvas, {
            kind: geo3Kind as Related3DKind,
            dim1: Number(geo3D1) || 6,
            dim2: Number(geo3D2) || 12,
            dim3: Number(geo3D3) || 60,
            label1: geo3Label1,
            label2: geo3Label2,
            label3: geo3Label3,
            showMetrics: geo3ShowMetrics,
          });
        } else {
          renderGeometry3D(canvas, {
            kind: geo3Kind as Shape3DKind,
            dim1: Number(geo3D1) || 4,
            dim2: Number(geo3D2) || 8,
            dim3: Number(geo3D3) || 3,
            label1: geo3Label1,
            label2: geo3Label2,
            label3: geo3Label3,
            showMetrics: geo3ShowMetrics,
            showAxis: geo3ShowAxis,
          });
        }
      } else if (activeModule === "business") {
        if (bizKind === "bar-chart") {
          const err = renderExtraMathTool(canvas, {
            kind: "bar-chart",
            nlMin: -6,
            nlMax: 6,
            nlIntervals: "",
            scLabel: "",
            scPoints: "",
            scSigns: "",
            scShowArrows: false,
            ux: 0,
            uy: 0,
            vx: 0,
            vy: 0,
            showSum: false,
            barTitle,
            barLabels,
            barValues,
          });
          if (err) setError(err);
        } else {
          const err = renderBusinessTool(canvas, {
            kind: bizKind,
            lpConstraints,
            lpShowCorners,
            beFixed: Number(beFixed) || 0,
            beVarCost: Number(beVarCost) || 0,
            bePrice: Number(bePrice) || 1,
            beShowPoint,
            normMean: Number(normMean) || 0,
            normSd: Number(normSd) || 1,
            normA: Number(normA),
            normB: Number(normB),
            normShowProb,
            vennLabelA,
            vennLabelB,
            vennOnlyA,
            vennBoth,
            vennOnlyB,
            vennOutside,
            boxValues,
            boxTitle,
          });
          if (err) setError(err);
        }
      } else if (activeModule === "algebra") {
        if (algKind === "vectors-3d") {
          renderVector3D(canvas, {
            vx: Number(v3x) || 0,
            vy: Number(v3y) || 0,
            vz: Number(v3z) || 0,
            label: v3Label,
          });
        } else if (algKind === "complex") {
          renderComplexPlane(canvas, {
            re: Number(cplxRe) || 0,
            im: Number(cplxIm) || 0,
            locusRadius: Number(cplxRadius) || 2,
            showLocusCircle: cplxShowLocus,
            showConjugate: cplxShowConj,
          });
        } else {
          const err = renderExtraMathTool(canvas, {
            kind: algKind === "vectors-2d" ? "vectors" : algKind,
            nlMin: Number(nlMin),
            nlMax: Number(nlMax),
            nlIntervals,
            scLabel,
            scPoints,
            scSigns,
            scShowArrows,
            ux: Number(ux) || 0,
            uy: Number(uy) || 0,
            vx: Number(vx) || 0,
            vy: Number(vy) || 0,
            showSum: showVecSum,
            barTitle: "",
            barLabels: "",
            barValues: "",
          });
          if (err) setError(err);
        }
      }
    } catch {
      setError("أكمل كتابة التعبير الرياضي بشكل صحيح ليظهر الرسم فورًا.");
    }
  }, [
    activeModule,
    pieces,
    xMin,
    xMax,
    yMin,
    yMax,
    vAsymptotes,
    hAsymptotes,
    tangentX,
    customPoints,
    showLegend,
    areaF,
    areaG,
    areaA,
    areaB,
    areaXMin,
    areaXMax,
    areaYMin,
    areaYMax,
    riemannMode,
    riemannN,
    showAreaValue,
    revOuter,
    revInner,
    revA,
    revB,
    revAxis,
    revAxisK,
    revTilt,
    revSliceT,
    revShowSlice,
    revShowVolume,
    geo2Kind,
    geo2A,
    geo2B,
    geo2Angle,
    geo2LabelA,
    geo2LabelB,
    geo2LabelC,
    geo2ShowFormulas,
    geo2ShowAux,
    geo3Kind,
    geo3D1,
    geo3D2,
    geo3D3,
    geo3Label1,
    geo3Label2,
    geo3Label3,
    geo3ShowMetrics,
    geo3ShowAxis,
    bizKind,
    lpConstraints,
    lpShowCorners,
    beFixed,
    beVarCost,
    bePrice,
    beShowPoint,
    normMean,
    normSd,
    normA,
    normB,
    normShowProb,
    vennLabelA,
    vennLabelB,
    vennOnlyA,
    vennBoth,
    vennOnlyB,
    vennOutside,
    boxValues,
    boxTitle,
    barTitle,
    barLabels,
    barValues,
    algKind,
    scLabel,
    scPoints,
    scSigns,
    scShowArrows,
    nlMin,
    nlMax,
    nlIntervals,
    ux,
    uy,
    vx,
    vy,
    showVecSum,
    v3x,
    v3y,
    v3z,
    v3Label,
    cplxRe,
    cplxIm,
    cplxRadius,
    cplxShowLocus,
    cplxShowConj,
  ]);

  const updatePiece = (key: string, patch: Partial<FunctionPieceSpec>) => {
    setPieces((prev) => prev.map((p) => (p.key === key ? { ...p, ...patch } : p)));
  };

  const insertTokenToPiece = (token: string) => {
    const key = activePieceKey ?? pieces[0]?.key;
    if (!key) return;
    const found = pieces.find((p) => p.key === key);
    if (found) updatePiece(key, { expression: `${found.expression}${token}` });
  };

  const handleInsertCanvas = () => {
    if (error || !canvasRef.current) return;
    const dataUrl = canvasRef.current.toDataURL("image/png");
    onInsert(dataUrl, activeModule);
    setInsertedFlash(true);
    window.setTimeout(() => setInsertedFlash(false), 1800);
  };

  return (
    <div className="math-studio">
      <div className="math-studio-tabs" role="tablist" aria-label="أقسام استوديو الرسوم والهندسة">
        <button
          type="button"
          role="tab"
          aria-selected={activeModule === "functions"}
          className={activeModule === "functions" ? "math-studio-tab active" : "math-studio-tab"}
          onClick={() => setActiveModule("functions")}
        >
          الاقترانات والمنحنيات
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeModule === "area"}
          className={activeModule === "area" ? "math-studio-tab active" : "math-studio-tab"}
          onClick={() => setActiveModule("area")}
        >
          المساحة والتكامل
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeModule === "revolution"}
          className={activeModule === "revolution" ? "math-studio-tab active" : "math-studio-tab"}
          onClick={() => setActiveModule("revolution")}
        >
          الحجوم الدورانية 3D
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeModule === "geo2d"}
          className={activeModule === "geo2d" ? "math-studio-tab active" : "math-studio-tab"}
          onClick={() => setActiveModule("geo2d")}
        >
          هندسة 2D وقطوع وقيم قصوى
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeModule === "geo3d"}
          className={activeModule === "geo3d" ? "math-studio-tab active" : "math-studio-tab"}
          onClick={() => setActiveModule("geo3d")}
        >
          مجسمات 3D ومعدلات مرتبطة
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeModule === "business"}
          className={activeModule === "business" ? "math-studio-tab active" : "math-studio-tab"}
          onClick={() => setActiveModule("business")}
        >
          رياضيات الأعمال والإحصاء
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeModule === "algebra"}
          className={activeModule === "algebra" ? "math-studio-tab active" : "math-studio-tab"}
          onClick={() => setActiveModule("algebra")}
        >
          إشارة / متجهات 3D / مركبة
        </button>
      </div>

      <div className="math-studio-layout">
        <div className="math-studio-controls">
          {/* ── 1. FUNCTIONS ── */}
          {activeModule === "functions" && (
            <>
              <div className="studio-presets-row">
                <span className="math-inline-label">قوالب المنهج:</span>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => {
                    setPieces([createPiece("x^3 - 3x")]);
                    setXMin("-4");
                    setXMax("4");
                    setYMin("-5");
                    setYMax("5");
                    setVAsymptotes("");
                    setHAsymptotes("");
                    setTangentX("1");
                    setCustomPoints("A(-1, 2); B(1, -2)");
                  }}
                >
                  متقدم: تكعيبي + مماس
                </button>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => {
                    setPieces([
                      { key: crypto.randomUUID(), expression: "x + 2", domainMin: "-6", domainMax: "1", minClosed: true, maxClosed: false },
                      { key: crypto.randomUUID(), expression: "x^2", domainMin: "1", domainMax: "5", minClosed: true, maxClosed: true },
                    ]);
                    setVAsymptotes("");
                    setHAsymptotes("");
                    setTangentX("");
                    setCustomPoints("");
                  }}
                >
                  حادي عشر: متشعّب
                </button>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => {
                    setPieces([createPiece("(2x + 1)/(x - 1)")]);
                    setVAsymptotes("1");
                    setHAsymptotes("2");
                    setTangentX("");
                    setCustomPoints("");
                  }}
                >
                  حادي عشر: نسبي + تقارب
                </button>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => {
                    setPieces([createPiece("exp(0.5x)"), createPiece("ln(x)")]);
                    setXMin("-2");
                    setXMax("6");
                    setYMin("-3");
                    setYMax("6");
                    setVAsymptotes("0");
                    setHAsymptotes("");
                    setTangentX("");
                    setCustomPoints("P(0, 1); Q(1, 0)");
                  }}
                >
                  أعمال/متقدم: أسي ولوغاريتمي
                </button>
              </div>

              <div className="graph-bounds">
                <label className="field">
                  <span>x من</span>
                  <input value={xMin} onChange={(e) => setXMin(e.target.value)} dir="ltr" />
                </label>
                <label className="field">
                  <span>x إلى</span>
                  <input value={xMax} onChange={(e) => setXMax(e.target.value)} dir="ltr" />
                </label>
                <label className="field">
                  <span>y من</span>
                  <input value={yMin} onChange={(e) => setYMin(e.target.value)} dir="ltr" />
                </label>
                <label className="field">
                  <span>y إلى</span>
                  <input value={yMax} onChange={(e) => setYMax(e.target.value)} dir="ltr" />
                </label>
              </div>

              <div className="math-popover-groups">
                {SYMBOL_GROUPS.map((g) => (
                  <button
                    key={g.label}
                    type="button"
                    className={activeSymbolGroup === g.label ? "math-toolbar-tab active" : "math-toolbar-tab"}
                    onClick={() => setActiveSymbolGroup(g.label)}
                  >
                    {g.label}
                  </button>
                ))}
                <button
                  type="button"
                  className={isMathKeyboardOpen ? "math-toolbar-tab active" : "math-toolbar-tab"}
                  onClick={() => setIsMathKeyboardOpen((prev) => !prev)}
                >
                  لوحة المعادلات المرئية
                </button>
              </div>

              <div className="graph-symbols">
                {SYMBOL_GROUPS.find((g) => g.label === activeSymbolGroup)?.tokens.map((t) => (
                  <button key={t.label} type="button" onClick={() => insertTokenToPiece(t.token)}>
                    {t.label}
                  </button>
                ))}
              </div>

              {isMathKeyboardOpen && (
                <div className="math-popover">
                  <div className="math-field-shell" ref={mathContainerRef} />
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => {
                      const ltx = mathFieldRef.current?.value;
                      if (ltx) {
                        insertTokenToPiece(latexToExpression(ltx));
                        mathFieldRef.current!.value = "";
                      }
                    }}
                  >
                    إدراج الصيغة في الاقتران النشط
                  </button>
                </div>
              )}

              {pieces.map((piece, idx) => (
                <div key={piece.key} className="graph-piece">
                  <label className="field">
                    <span>
                      <span
                        className="graph-piece-swatch"
                        style={{ background: CURVE_COLORS[idx % CURVE_COLORS.length] }}
                        aria-hidden="true"
                      />
                      اقتران f{pieces.length > 1 ? idx + 1 : ""}(x)
                    </span>
                    <input
                      value={piece.expression}
                      onFocus={() => setActivePieceKey(piece.key)}
                      onChange={(e) => updatePiece(piece.key, { expression: e.target.value })}
                      placeholder="مثال: x^2 - 3x + 2"
                      dir="ltr"
                    />
                  </label>
                  <div className="graph-domain-row">
                    <label className="field">
                      <span>مجال من</span>
                      <input
                        value={piece.domainMin}
                        onChange={(e) => updatePiece(piece.key, { domainMin: e.target.value })}
                        placeholder="تلقائي"
                        dir="ltr"
                      />
                    </label>
                    <label className="checkbox-field">
                      <input
                        type="checkbox"
                        checked={piece.minClosed}
                        onChange={(e) => updatePiece(piece.key, { minClosed: e.target.checked })}
                      />
                      <span>مغلقة ●</span>
                    </label>
                    <label className="field">
                      <span>إلى</span>
                      <input
                        value={piece.domainMax}
                        onChange={(e) => updatePiece(piece.key, { domainMax: e.target.value })}
                        placeholder="تلقائي"
                        dir="ltr"
                      />
                    </label>
                    <label className="checkbox-field">
                      <input
                        type="checkbox"
                        checked={piece.maxClosed}
                        onChange={(e) => updatePiece(piece.key, { maxClosed: e.target.checked })}
                      />
                      <span>مغلقة ●</span>
                    </label>
                  </div>
                  {pieces.length > 1 && (
                    <button
                      type="button"
                      className="btn-danger btn-sm"
                      onClick={() => setPieces((prev) => prev.filter((p) => p.key !== piece.key))}
                    >
                      <IconTrash size={13} />
                      <span>حذف الاقتران</span>
                    </button>
                  )}
                </div>
              ))}

              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => setPieces((prev) => [...prev, createPiece("x")])}
              >
                <IconPlus size={14} />
                <span>إضافة اقتران / فرع جديد</span>
              </button>

              <div className="form-grid-2">
                <label className="field">
                  <span>خطوط تقارب رأسية x =</span>
                  <input value={vAsymptotes} onChange={(e) => setVAsymptotes(e.target.value)} placeholder="1, -2" dir="ltr" />
                </label>
                <label className="field">
                  <span>خطوط تقارب أفقية y =</span>
                  <input value={hAsymptotes} onChange={(e) => setHAsymptotes(e.target.value)} placeholder="2" dir="ltr" />
                </label>
                <label className="field">
                  <span>رسم مماس عند x₀ =</span>
                  <input value={tangentX} onChange={(e) => setTangentX(e.target.value)} placeholder="اختياري" dir="ltr" />
                </label>
                <label className="field">
                  <span>نقاط مميزة مسمّاة</span>
                  <input value={customPoints} onChange={(e) => setCustomPoints(e.target.value)} placeholder="A(1,2); B(-1,0)" dir="ltr" />
                </label>
              </div>

              <label className="checkbox-field">
                <input type="checkbox" checked={showLegend} onChange={(e) => setShowLegend(e.target.checked)} />
                <span>إظهار أسماء الاقترانات على الرسم</span>
              </label>
            </>
          )}

          {/* ── 2. AREA UNDER CURVE ── */}
          {activeModule === "area" && (
            <>
              <div className="studio-presets-row">
                <span className="math-inline-label">قوالب التكامل (متقدم ف2):</span>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => {
                    setAreaF("4 - x^2");
                    setAreaG("0");
                    setAreaA("-2");
                    setAreaB("2");
                    setAreaXMin("-4");
                    setAreaXMax("4");
                    setAreaYMin("-2");
                    setAreaYMax("6");
                    setRiemannMode("none");
                  }}
                >
                  تحت منحنى تربيعي
                </button>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => {
                    setAreaF("x + 2");
                    setAreaG("x^2");
                    setAreaA("-1");
                    setAreaB("2");
                    setAreaXMin("-3");
                    setAreaXMax("4");
                    setAreaYMin("-1");
                    setAreaYMax("6");
                    setRiemannMode("none");
                  }}
                >
                  بين منحنيين (توجيهي)
                </button>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => {
                    setAreaF("sin(x)");
                    setAreaG("cos(x)");
                    setAreaA("0.785");
                    setAreaB("3.927");
                    setAreaXMin("0");
                    setAreaXMax("5");
                    setAreaYMin("-1.5");
                    setAreaYMax("1.5");
                    setRiemannMode("none");
                  }}
                >
                  بين sin(x) و cos(x)
                </button>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => {
                    setAreaF("x^2 + 1");
                    setAreaG("0");
                    setAreaA("0");
                    setAreaB("3");
                    setAreaXMin("-1");
                    setAreaXMax("4");
                    setAreaYMin("-1");
                    setAreaYMax("11");
                    setRiemannMode("trapezoid");
                    setRiemannN("6");
                  }}
                >
                  قاعدة شبه المنحرف
                </button>
              </div>

              <div className="form-grid-2">
                <label className="field">
                  <span>الاقتران العلوي f(x)</span>
                  <input value={areaF} onChange={(e) => setAreaF(e.target.value)} dir="ltr" />
                </label>
                <label className="field">
                  <span>الاقتران السفلي g(x) (0 لمحور x)</span>
                  <input value={areaG} onChange={(e) => setAreaG(e.target.value)} dir="ltr" />
                </label>
                <label className="field">
                  <span>الحد السفلي للتكامل a</span>
                  <input value={areaA} onChange={(e) => setAreaA(e.target.value)} dir="ltr" />
                </label>
                <label className="field">
                  <span>الحد العلوي للتكامل b</span>
                  <input value={areaB} onChange={(e) => setAreaB(e.target.value)} dir="ltr" />
                </label>
              </div>

              <div className="graph-bounds">
                <label className="field"><span>x من</span><input value={areaXMin} onChange={(e) => setAreaXMin(e.target.value)} dir="ltr" /></label>
                <label className="field"><span>x إلى</span><input value={areaXMax} onChange={(e) => setAreaXMax(e.target.value)} dir="ltr" /></label>
                <label className="field"><span>y من</span><input value={areaYMin} onChange={(e) => setAreaYMin(e.target.value)} dir="ltr" /></label>
                <label className="field"><span>y إلى</span><input value={areaYMax} onChange={(e) => setAreaYMax(e.target.value)} dir="ltr" /></label>
              </div>

              <div className="form-grid-2">
                <label className="field">
                  <span>مجاميع ريمان / شبه المنحرف</span>
                  <select value={riemannMode} onChange={(e) => setRiemannMode(e.target.value as RiemannMode)}>
                    <option value="none">تظليل المساحة فقط</option>
                    <option value="left">مستطيلات يسارية (Left)</option>
                    <option value="right">مستطيلات يمينية (Right)</option>
                    <option value="midpoint">نقطة المنتصف (Midpoint)</option>
                    <option value="trapezoid">شبه المنحرف (Trapezoidal)</option>
                  </select>
                </label>
                {riemannMode !== "none" && (
                  <label className="field">
                    <span>عدد الفترات الجزئية n</span>
                    <input type="number" min={2} max={30} value={riemannN} onChange={(e) => setRiemannN(e.target.value)} dir="ltr" />
                  </label>
                )}
              </div>

              <label className="checkbox-field">
                <input type="checkbox" checked={showAreaValue} onChange={(e) => setShowAreaValue(e.target.checked)} />
                <span>إظهار قيمة المساحة والتكامل على الرسم (أخفِها في الاختبار)</span>
              </label>

              <p className="linked-student-context">
                القيمة المحسوبة لك: المساحة الهندسية ≈ <strong dir="ltr">{areaStats.area.toFixed(3)}</strong> · التكامل المحدود ≈{" "}
                <strong dir="ltr">{areaStats.signed.toFixed(3)}</strong>
              </p>
            </>
          )}

          {/* ── 3. 3D SOLIDS OF REVOLUTION ── */}
          {activeModule === "revolution" && (
            <>
              <div className="studio-presets-row">
                <span className="math-inline-label">قوالب الحجوم (متقدم ف2):</span>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => {
                    setRevOuter("sqrt(x)");
                    setRevInner("");
                    setRevA("0");
                    setRevB("4");
                    setRevAxis("x");
                  }}
                >
                  أقراص (√x حول x)
                </button>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => {
                    setRevOuter("sqrt(x)");
                    setRevInner("x^2");
                    setRevA("0");
                    setRevB("1");
                    setRevAxis("x");
                  }}
                >
                  حلقات (√x و x²)
                </button>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => {
                    setRevOuter("sqrt(9 - x^2)");
                    setRevInner("");
                    setRevA("-3");
                    setRevB("3");
                    setRevAxis("x");
                  }}
                >
                  دوران نصف دائرة (كرة)
                </button>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => {
                    setRevOuter("x^2 + 1");
                    setRevInner("1");
                    setRevA("0");
                    setRevB("2");
                    setRevAxis("y=k");
                    setRevAxisK("1");
                  }}
                >
                  حول مستقيم y = 1
                </button>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => {
                    setRevOuter("4 - x^2");
                    setRevInner("0");
                    setRevA("0");
                    setRevB("2");
                    setRevAxis("x=k");
                    setRevAxisK("-1");
                  }}
                >
                  حول مستقيم x = -1
                </button>
              </div>

              <div className="form-grid-2">
                <label className="field">
                  <span>الاقتران الخارجي R(x)</span>
                  <input value={revOuter} onChange={(e) => setRevOuter(e.target.value)} dir="ltr" />
                </label>
                <label className="field">
                  <span>الاقتران الداخلي r(x) (اختياري للحلقات)</span>
                  <input value={revInner} onChange={(e) => setRevInner(e.target.value)} placeholder="فارغ لطريقة الأقراص" dir="ltr" />
                </label>
                <label className="field"><span>من a</span><input value={revA} onChange={(e) => setRevA(e.target.value)} dir="ltr" /></label>
                <label className="field"><span>إلى b</span><input value={revB} onChange={(e) => setRevB(e.target.value)} dir="ltr" /></label>
              </div>

              <div className="form-grid-2">
                <label className="field">
                  <span>محور الدوران</span>
                  <select value={revAxis} onChange={(e) => setRevAxis(e.target.value as "x" | "y" | "y=k" | "x=k")}>
                    <option value="x">محور السينات (y = 0)</option>
                    <option value="y=k">مستقيم أفقي (y = k)</option>
                    <option value="y">محور الصادات (x = 0)</option>
                    <option value="x=k">مستقيم رأسي (x = k)</option>
                  </select>
                </label>
                {(revAxis === "y=k" || revAxis === "x=k") && (
                  <label className="field">
                    <span>قيمة المستقيم k</span>
                    <input value={revAxisK} onChange={(e) => setRevAxisK(e.target.value)} dir="ltr" />
                  </label>
                )}
              </div>

              <div className="form-grid-2">
                <label className="field">
                  <span>زاوية المنظور الثلاثي ({revTilt}°)</span>
                  <input type="range" min={12} max={38} value={revTilt} onChange={(e) => setRevTilt(Number(e.target.value))} />
                </label>
                {revAxis !== "y" && revAxis !== "x=k" && revShowSlice && (
                  <label className="field">
                    <span>موضع القرص/الحلقة النموذجية</span>
                    <input
                      type="range"
                      min={15}
                      max={85}
                      value={Math.round(revSliceT * 100)}
                      onChange={(e) => setRevSliceT(Number(e.target.value) / 100)}
                    />
                  </label>
                )}
              </div>

              <div className="form-actions-row">
                <label className="checkbox-field">
                  <input type="checkbox" checked={revShowSlice} onChange={(e) => setRevShowSlice(e.target.checked)} />
                  <span>إبراز شريحة القرص / الحلقة</span>
                </label>
                <label className="checkbox-field">
                  <input type="checkbox" checked={revShowVolume} onChange={(e) => setRevShowVolume(e.target.checked)} />
                  <span>إظهار قيمة الحجم على الرسم</span>
                </label>
              </div>

              <p className="linked-student-context">
                الحجم المحسوب لك: <strong dir="ltr">V = {revStats.overPi.toFixed(2)}π</strong> ≈{" "}
                <strong dir="ltr">{revStats.vol.toFixed(2)}</strong> وحدة مكعبة
              </p>
            </>
          )}

          {/* ── 4. 2D GEOMETRY, CIRCLES, CONICS & OPTIMIZATION ── */}
          {activeModule === "geo2d" && (
            <>
              <label className="field">
                <span>اختر الشكل (هندسة 2D / الدائرة / القطوع المخروطية / القيم القصوى)</span>
                <select value={geo2Kind} onChange={(e) => setGeo2Kind(e.target.value as Combined2DKind)}>
                  <optgroup label="الهندسة والمثلثات الأساسية">
                    <option value="right-triangle">مثلث قائم الزاوية (فيثاغورس والنسب المثلثية)</option>
                    <option value="triangle">مثلث عام مع الارتفاع</option>
                    <option value="elevation-angle">زاوية الارتفاع والانخفاض (الحادي عشر / المتقدم)</option>
                    <option value="unit-circle">دائرة الوحدة والزاوية في الوضع القياسي θ</option>
                    <option value="rectangle">مستطيل / مربع مع القطر</option>
                    <option value="parallelogram">متوازي أضلاع / معيّن مع الارتفاع</option>
                    <option value="trapezoid">شبه منحرف</option>
                    <option value="polygon">مضلع منتظم (خماسي / سداسي / ثماني)</option>
                  </optgroup>
                  <optgroup label="نظريات الدائرة (الحادي عشر الأكاديمي)">
                    <option value="circle-sector">دائرة وقطاع دائري ومماس</option>
                    <option value="inscribed-angle">الزاوية المركزية والمحيطية (2θ و θ)</option>
                    <option value="two-tangents">مماسان من نقطة خارجية للدائرة</option>
                  </optgroup>
                  <optgroup label="تطبيقات القيم القصوى (المتقدم ف1)">
                    <option value="inscribed-rect">مستطيل محصور داخل نصف دائرة (قيم قصوى)</option>
                    <option value="open-box-net">مخطط قص مربعات x لصنع صندوق مفتوح (قيم قصوى)</option>
                  </optgroup>
                  <optgroup label="القطوع المخروطية (الحادي عشر الأكاديمي)">
                    <option value="conic-parabola">القطع المكافئ (مع البؤرة والدليل)</option>
                    <option value="conic-ellipse">القطع الناقص (مع البؤرتين والرأسين)</option>
                    <option value="conic-hyperbola">القطع الزائد (مع خطي التقارب والبؤرتين)</option>
                  </optgroup>
                </select>
              </label>

              <div className="form-grid-3">
                <label className="field">
                  <span>
                    {geo2Kind === "inscribed-angle"
                      ? "الزاوية المركزية (°)"
                      : geo2Kind === "conic-parabola"
                        ? "البعد البؤري p"
                        : "البُعد 1 (a / r / R)"}
                  </span>
                  <input type="number" value={geo2A} onChange={(e) => setGeo2A(e.target.value)} dir="ltr" />
                </label>
                <label className="field">
                  <span>البُعد 2 (b / h / W)</span>
                  <input type="number" value={geo2B} onChange={(e) => setGeo2B(e.target.value)} dir="ltr" />
                </label>
                <label className="field">
                  <span>
                    {geo2Kind === "polygon"
                      ? "عدد الأضلاع n"
                      : geo2Kind === "inscribed-rect"
                        ? "نسبة العرض %"
                        : "الزاوية θ / الارتفاع"}
                  </span>
                  <input type="number" value={geo2Angle} onChange={(e) => setGeo2Angle(e.target.value)} dir="ltr" />
                </label>
              </div>

              <div className="form-grid-3">
                <label className="field">
                  <span>تسمية البُعد 1 (أو رمز مثل 2x)</span>
                  <input value={geo2LabelA} onChange={(e) => setGeo2LabelA(e.target.value)} dir="ltr" />
                </label>
                <label className="field">
                  <span>تسمية البُعد 2</span>
                  <input value={geo2LabelB} onChange={(e) => setGeo2LabelB(e.target.value)} dir="ltr" />
                </label>
                <label className="field">
                  <span>تسمية البُعد 3 / المتغير</span>
                  <input value={geo2LabelC} onChange={(e) => setGeo2LabelC(e.target.value)} dir="ltr" />
                </label>
              </div>

              <div className="form-actions-row">
                {!CURRICULUM_2D_KINDS.has(geo2Kind) && (
                  <label className="checkbox-field">
                    <input type="checkbox" checked={geo2ShowAux} onChange={(e) => setGeo2ShowAux(e.target.checked)} />
                    <span>إظهار الخطوط المساعدة (الارتفاع / القطر / المماس)</span>
                  </label>
                )}
                <label className="checkbox-field">
                  <input
                    type="checkbox"
                    checked={geo2ShowFormulas}
                    onChange={(e) => setGeo2ShowFormulas(e.target.checked)}
                  />
                  <span>إظهار العلاقة / المساحة المحسوبة على الرسم</span>
                </label>
              </div>
            </>
          )}

          {/* ── 5. 3D GEOMETRY & RELATED RATES ── */}
          {activeModule === "geo3d" && (
            <>
              <label className="field">
                <span>اختر المجسم الثلاثي أو مسألة المعدلات المرتبطة / القيم القصوى</span>
                <select value={geo3Kind} onChange={(e) => setGeo3Kind(e.target.value as Combined3DKind)}>
                  <optgroup label="المعدلات المرتبطة والقيم القصوى 3D (المتقدم ف1)">
                    <option value="conical-tank">خزان مخروطي مملوء بالماء (معدلات مرتبطة)</option>
                    <option value="sliding-ladder">سلّم ينزلق على حائط عمودي (معدلات مرتبطة)</option>
                    <option value="lamp-shadow">مصباح شارع وظل شخص (تشابه ومعدلات مرتبطة)</option>
                    <option value="cylinder-in-cone">أسطوانة محصورة داخل مخروط (قيم قصوى 3D)</option>
                  </optgroup>
                  <optgroup label="المجسمات الهندسية ثلاثية الأبعاد (متقدم وحادي عشر)">
                    <option value="cylinder">أسطوانة دائرية قائمة</option>
                    <option value="cone">مخروط دائري قائم</option>
                    <option value="sphere">كرة</option>
                    <option value="prism">مكعب / متوازي مستطيلات</option>
                    <option value="pyramid">هرم رباعي قائم</option>
                    <option value="triangular-prism">منشور ثلاثي</option>
                    <option value="frustum">مخروط ناقص</option>
                  </optgroup>
                </select>
              </label>

              <div className="form-grid-3">
                <label className="field">
                  <span>{geo3Kind === "sliding-ladder" ? "طول السلّم L" : "البُعد 1 (R / الطول)"}</span>
                  <input type="number" value={geo3D1} onChange={(e) => setGeo3D1(e.target.value)} dir="ltr" />
                </label>
                <label className="field">
                  <span>البُعد 2 (الارتفاع H / h)</span>
                  <input type="number" value={geo3D2} onChange={(e) => setGeo3D2(e.target.value)} dir="ltr" />
                </label>
                <label className="field">
                  <span>
                    {geo3Kind === "conical-tank" || geo3Kind === "cylinder-in-cone"
                      ? "نسبة الامتلاء / الارتفاع %"
                      : geo3Kind === "sliding-ladder"
                        ? "زاوية الميل (°)"
                        : "البُعد 3 (العرض / r)"}
                  </span>
                  <input type="number" value={geo3D3} onChange={(e) => setGeo3D3(e.target.value)} dir="ltr" />
                </label>
              </div>

              <div className="form-grid-3">
                <label className="field">
                  <span>تسمية البُعد 1 (أو رمز مثل R)</span>
                  <input value={geo3Label1} onChange={(e) => setGeo3Label1(e.target.value)} dir="ltr" />
                </label>
                <label className="field">
                  <span>تسمية البُعد 2</span>
                  <input value={geo3Label2} onChange={(e) => setGeo3Label2(e.target.value)} dir="ltr" />
                </label>
                <label className="field">
                  <span>تسمية البُعد 3 / المتغير</span>
                  <input value={geo3Label3} onChange={(e) => setGeo3Label3(e.target.value)} dir="ltr" />
                </label>
              </div>

              <div className="form-actions-row">
                {!RELATED_3D_KINDS.has(geo3Kind) && (
                  <label className="checkbox-field">
                    <input type="checkbox" checked={geo3ShowAxis} onChange={(e) => setGeo3ShowAxis(e.target.checked)} />
                    <span>إظهار محور الارتفاع / نصف القطر / القطر الفراغي</span>
                  </label>
                )}
                <label className="checkbox-field">
                  <input
                    type="checkbox"
                    checked={geo3ShowMetrics}
                    onChange={(e) => setGeo3ShowMetrics(e.target.checked)}
                  />
                  <span>إظهار القانون / الحجم المحسوب على الرسم</span>
                </label>
              </div>
            </>
          )}

          {/* ── 6. BUSINESS MATH & STATISTICS ── */}
          {activeModule === "business" && (
            <>
              <div className="segmented-control" role="tablist">
                <button
                  type="button"
                  className={bizKind === "linear-programming" ? "segmented-btn active" : "segmented-btn"}
                  onClick={() => setBizKind("linear-programming")}
                >
                  البرمجة الخطية
                </button>
                <button
                  type="button"
                  className={bizKind === "break-even" ? "segmented-btn active" : "segmented-btn"}
                  onClick={() => setBizKind("break-even")}
                >
                  نقطة التعادل
                </button>
                <button
                  type="button"
                  className={bizKind === "normal-dist" ? "segmented-btn active" : "segmented-btn"}
                  onClick={() => setBizKind("normal-dist")}
                >
                  التوزيع الطبيعي
                </button>
                <button
                  type="button"
                  className={bizKind === "venn-diagram" ? "segmented-btn active" : "segmented-btn"}
                  onClick={() => setBizKind("venn-diagram")}
                >
                  مخطط فن
                </button>
                <button
                  type="button"
                  className={bizKind === "box-plot" ? "segmented-btn active" : "segmented-btn"}
                  onClick={() => setBizKind("box-plot")}
                >
                  الصندوق والعارضتين
                </button>
                <button
                  type="button"
                  className={bizKind === "bar-chart" ? "segmented-btn active" : "segmented-btn"}
                  onClick={() => setBizKind("bar-chart")}
                >
                  أعمدة بيانية
                </button>
              </div>

              {bizKind === "linear-programming" && (
                <>
                  <label className="field">
                    <span>القيود الخطية ax + by ≤ c (افصل كل قيد بـ ; مع x≥0, y≥0 تلقائيًا)</span>
                    <input
                      value={lpConstraints}
                      onChange={(e) => setLpConstraints(e.target.value)}
                      placeholder="1,1,8; 2,1,12"
                      dir="ltr"
                    />
                  </label>
                  <p className="quiz-hint">
                    مثال: <code>1,1,8; 2,1,12</code> تعني القيدين x + y ≤ 8 و 2x + y ≤ 12، ويُظلّل النظام منطقة الحلول الممكنة ويحسب رؤوسها تلقائيًا.
                  </p>
                  <label className="checkbox-field">
                    <input type="checkbox" checked={lpShowCorners} onChange={(e) => setLpShowCorners(e.target.checked)} />
                    <span>إظهار إحداثيات رؤوس منطقة الحلول الممكنة</span>
                  </label>
                </>
              )}

              {bizKind === "break-even" && (
                <>
                  <div className="form-grid-3">
                    <label className="field">
                      <span>التكلفة الثابتة F</span>
                      <input type="number" value={beFixed} onChange={(e) => setBeFixed(e.target.value)} dir="ltr" />
                    </label>
                    <label className="field">
                      <span>التكلفة المتغيرة للوحدة v</span>
                      <input type="number" value={beVarCost} onChange={(e) => setBeVarCost(e.target.value)} dir="ltr" />
                    </label>
                    <label className="field">
                      <span>سعر بيع الوحدة p</span>
                      <input type="number" value={bePrice} onChange={(e) => setBePrice(e.target.value)} dir="ltr" />
                    </label>
                  </div>
                  <label className="checkbox-field">
                    <input type="checkbox" checked={beShowPoint} onChange={(e) => setBeShowPoint(e.target.checked)} />
                    <span>إظهار إحداثيات نقطة التعادل (أخفِها إذا كان السؤال يطلب حسابها)</span>
                  </label>
                </>
              )}

              {bizKind === "normal-dist" && (
                <>
                  <div className="graph-bounds">
                    <label className="field"><span>الوسط μ</span><input type="number" value={normMean} onChange={(e) => setNormMean(e.target.value)} dir="ltr" /></label>
                    <label className="field"><span>الانحراف σ</span><input type="number" step="0.1" value={normSd} onChange={(e) => setNormSd(e.target.value)} dir="ltr" /></label>
                    <label className="field"><span>التظليل من a</span><input type="number" step="0.1" value={normA} onChange={(e) => setNormA(e.target.value)} dir="ltr" /></label>
                    <label className="field"><span>إلى b</span><input type="number" step="0.1" value={normB} onChange={(e) => setNormB(e.target.value)} dir="ltr" /></label>
                  </div>
                  <label className="checkbox-field">
                    <input type="checkbox" checked={normShowProb} onChange={(e) => setNormShowProb(e.target.checked)} />
                    <span>إظهار قيمة الاحتمال P(a ≤ X ≤ b) على الرسم</span>
                  </label>
                </>
              )}

              {bizKind === "venn-diagram" && (
                <div className="form-grid-3">
                  <label className="field"><span>اسم الحادث 1</span><input value={vennLabelA} onChange={(e) => setVennLabelA(e.target.value)} dir="ltr" /></label>
                  <label className="field"><span>اسم الحادث 2</span><input value={vennLabelB} onChange={(e) => setVennLabelB(e.target.value)} dir="ltr" /></label>
                  <label className="field"><span>خارج المجموعتين</span><input value={vennOutside} onChange={(e) => setVennOutside(e.target.value)} dir="ltr" /></label>
                  <label className="field"><span>A فقط</span><input value={vennOnlyA} onChange={(e) => setVennOnlyA(e.target.value)} dir="ltr" /></label>
                  <label className="field"><span>التقاطع A ∩ B</span><input value={vennBoth} onChange={(e) => setVennBoth(e.target.value)} dir="ltr" /></label>
                  <label className="field"><span>B فقط</span><input value={vennOnlyB} onChange={(e) => setVennOnlyB(e.target.value)} dir="ltr" /></label>
                </div>
              )}

              {bizKind === "box-plot" && (
                <>
                  <label className="field"><span>عنوان المخطط</span><input value={boxTitle} onChange={(e) => setBoxTitle(e.target.value)} /></label>
                  <label className="field">
                    <span>القيم الخمس بالترتيب: Min, Q1, Median, Q3, Max</span>
                    <input value={boxValues} onChange={(e) => setBoxValues(e.target.value)} dir="ltr" />
                  </label>
                </>
              )}

              {bizKind === "bar-chart" && (
                <>
                  <label className="field"><span>عنوان الرسم الإحصائي</span><input value={barTitle} onChange={(e) => setBarTitle(e.target.value)} /></label>
                  <div className="form-grid-2">
                    <label className="field"><span>الفئات (مفصولة بفاصلة)</span><input value={barLabels} onChange={(e) => setBarLabels(e.target.value)} /></label>
                    <label className="field"><span>التكرارات / القيم</span><input value={barValues} onChange={(e) => setBarValues(e.target.value)} dir="ltr" /></label>
                  </div>
                </>
              )}
            </>
          )}

          {/* ── 7. ALGEBRA, VECTORS (2D/3D) & COMPLEX NUMBERS ── */}
          {activeModule === "algebra" && (
            <>
              <div className="segmented-control" role="tablist">
                <button
                  type="button"
                  className={algKind === "sign-chart" ? "segmented-btn active" : "segmented-btn"}
                  onClick={() => setAlgKind("sign-chart")}
                >
                  جدول الإشارة
                </button>
                <button
                  type="button"
                  className={algKind === "number-line" ? "segmented-btn active" : "segmented-btn"}
                  onClick={() => setAlgKind("number-line")}
                >
                  خط الأعداد والفترات
                </button>
                <button
                  type="button"
                  className={algKind === "vectors-2d" ? "segmented-btn active" : "segmented-btn"}
                  onClick={() => setAlgKind("vectors-2d")}
                >
                  متجهات 2D
                </button>
                <button
                  type="button"
                  className={algKind === "vectors-3d" ? "segmented-btn active" : "segmented-btn"}
                  onClick={() => setAlgKind("vectors-3d")}
                >
                  متجهات في الفضاء 3D
                </button>
                <button
                  type="button"
                  className={algKind === "complex" ? "segmented-btn active" : "segmented-btn"}
                  onClick={() => setAlgKind("complex")}
                >
                  الأعداد المركبة Argand
                </button>
              </div>

              {algKind === "sign-chart" && (
                <>
                  <div className="form-grid-3">
                    <label className="field"><span>الاقتران / المشتقة</span><input value={scLabel} onChange={(e) => setScLabel(e.target.value)} dir="ltr" /></label>
                    <label className="field"><span>النقاط الحرجة</span><input value={scPoints} onChange={(e) => setScPoints(e.target.value)} dir="ltr" /></label>
                    <label className="field"><span>الإشارات (يسار ← يمين)</span><input value={scSigns} onChange={(e) => setScSigns(e.target.value)} dir="ltr" /></label>
                  </div>
                  <label className="checkbox-field">
                    <input type="checkbox" checked={scShowArrows} onChange={(e) => setScShowArrows(e.target.checked)} />
                    <span>إظهار صف أسهم التزايد والتناقص للاقتران f(x)</span>
                  </label>
                </>
              )}

              {algKind === "number-line" && (
                <>
                  <div className="form-grid-2">
                    <label className="field"><span>بداية خط الأعداد</span><input type="number" value={nlMin} onChange={(e) => setNlMin(e.target.value)} dir="ltr" /></label>
                    <label className="field"><span>نهاية خط الأعداد</span><input type="number" value={nlMax} onChange={(e) => setNlMax(e.target.value)} dir="ltr" /></label>
                  </div>
                  <label className="field">
                    <span>الفترات (مفصولة بـ ; مع inf و -inf)</span>
                    <input value={nlIntervals} onChange={(e) => setNlIntervals(e.target.value)} dir="ltr" />
                  </label>
                </>
              )}

              {algKind === "vectors-2d" && (
                <>
                  <div className="graph-bounds">
                    <label className="field"><span>uₓ</span><input type="number" value={ux} onChange={(e) => setUx(e.target.value)} dir="ltr" /></label>
                    <label className="field"><span>uᵧ</span><input type="number" value={uy} onChange={(e) => setUy(e.target.value)} dir="ltr" /></label>
                    <label className="field"><span>vₓ</span><input type="number" value={vx} onChange={(e) => setVx(e.target.value)} dir="ltr" /></label>
                    <label className="field"><span>vᵧ</span><input type="number" value={vy} onChange={(e) => setVy(e.target.value)} dir="ltr" /></label>
                  </div>
                  <label className="checkbox-field">
                    <input type="checkbox" checked={showVecSum} onChange={(e) => setShowVecSum(e.target.checked)} />
                    <span>إظهار المحصلة u + v ومتوازي الأضلاع</span>
                  </label>
                </>
              )}

              {algKind === "vectors-3d" && (
                <div className="graph-bounds">
                  <label className="field"><span>x</span><input type="number" value={v3x} onChange={(e) => setV3x(e.target.value)} dir="ltr" /></label>
                  <label className="field"><span>y</span><input type="number" value={v3y} onChange={(e) => setV3y(e.target.value)} dir="ltr" /></label>
                  <label className="field"><span>z</span><input type="number" value={v3z} onChange={(e) => setV3z(e.target.value)} dir="ltr" /></label>
                  <label className="field"><span>رمز المتجه</span><input value={v3Label} onChange={(e) => setV3Label(e.target.value)} dir="ltr" /></label>
                </div>
              )}

              {algKind === "complex" && (
                <>
                  <div className="form-grid-3">
                    <label className="field"><span>الجزء الحقيقي Re(z)</span><input type="number" value={cplxRe} onChange={(e) => setCplxRe(e.target.value)} dir="ltr" /></label>
                    <label className="field"><span>الجزء التخيلي Im(z)</span><input type="number" value={cplxIm} onChange={(e) => setCplxIm(e.target.value)} dir="ltr" /></label>
                    <label className="field"><span>نصف قطر المحل الهندسي r</span><input type="number" value={cplxRadius} onChange={(e) => setCplxRadius(e.target.value)} dir="ltr" /></label>
                  </div>
                  <div className="form-actions-row">
                    <label className="checkbox-field">
                      <input type="checkbox" checked={cplxShowLocus} onChange={(e) => setCplxShowLocus(e.target.checked)} />
                      <span>إظهار دائرة المحل الهندسي |z - z₀| = r</span>
                    </label>
                    <label className="checkbox-field">
                      <input type="checkbox" checked={cplxShowConj} onChange={(e) => setCplxShowConj(e.target.checked)} />
                      <span>إظهار المرافق z̄</span>
                    </label>
                  </div>
                </>
              )}
            </>
          )}
        </div>

        <div className="math-studio-preview-col">
          <div className="math-studio-canvas-frame">
            <canvas
              ref={canvasRef}
              style={{ width: "100%", maxWidth: CANVAS_W, height: "auto", aspectRatio: `${CANVAS_W} / ${CANVAS_H}` }}
              className="graph-canvas"
              aria-label="معاينة الشكل الرياضي"
            />
          </div>

          {error && <p className="auth-error">{error}</p>}

          <div className="form-actions-row">
            <button type="button" className="primary-button" disabled={Boolean(error)} onClick={handleInsertCanvas}>
              {insertedFlash ? <IconCheckCircle size={16} /> : <IconPlus size={16} />}
              <span>{insertedFlash ? "تم إدراج الشكل بنجاح!" : insertButtonLabel}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MathVisualStudio;
