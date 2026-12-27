"use client";

import { useEffect, useRef, useState } from "react";
import type { MathfieldElement } from "mathlive";
import { latexToExpression } from "@/utils/mathParser";
import {
  CANVAS_H,
  CANVAS_W,
  CURVE_COLORS,
  lri,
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
  renderCurriculum2D,
  renderRelated3D,
  renderVector3D,
  type BusinessToolKind,
  type Curriculum2DKind,
  type Related3DKind,
} from "@/utils/mathCurriculumRenderers";
import {
  renderBinomialDist,
  renderBinPacking,
  renderComplexLoci,
  renderExtraTextbookShape,
  renderGraphTheory,
  renderScatterRegression,
  renderTimeSeries,
  type ComplexLocusMode,
  type ExtraTextbookShapeKind,
} from "@/utils/mathAdvancedTextbookRenderers";
import { IconCheckCircle, IconPlus, IconTrash } from "@/components/Icons";

export type StudioModule =
  | "functions"
  | "area"
  | "revolution"
  | "geo2d"
  | "geo3d"
  | "business"
  | "algebra";

type Combined2DKind = Shape2DKind | Curriculum2DKind | "fence-wall" | "norman-window";
type Combined3DKind = Shape3DKind | Related3DKind | "perpendicular-cars" | "concentric-ripples";
type BusinessSubTab =
  | BusinessToolKind
  | "graph-theory"
  | "bin-packing"
  | "scatter"
  | "time-series"
  | "binomial"
  | "bar-chart";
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

const EXTRA_TEXTBOOK_2D_KINDS = new Set<string>(["fence-wall", "norman-window"]);
const EXTRA_TEXTBOOK_3D_KINDS = new Set<string>(["perpendicular-cars", "concentric-ripples"]);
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
  const [openHoles, setOpenHoles] = useState("");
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

  // 6. Business Math, Algorithms, Graphs & Statistics
  const [bizKind, setBizKind] = useState<BusinessSubTab>("graph-theory");
  const [gtVertices, setGtVertices] = useState("A, B, C, D, E");
  const [gtEdges, setGtEdges] = useState("A-B:4, B-C:7, C-D:3, D-E:5, E-A:6, A-C:8, B-D:2");
  const [gtLayout, setGtLayout] = useState<"circle" | "bipartite" | "tree">("circle");
  const [gtShowDegrees, setGtShowDegrees] = useState(true);
  const [gtShowWeights, setGtShowWeights] = useState(true);

  const [bpCapacity, setBpCapacity] = useState("10");
  const [bpItems, setBpItems] = useState("6, 4, 5, 3, 7, 2, 4");
  const [bpAlgo, setBpAlgo] = useState<"first-fit" | "first-fit-decreasing">("first-fit-decreasing");
  const [bpShowRem, setBpShowRem] = useState(true);

  const [scPtsText, setScPtsText] = useState("1,2; 2,3.5; 3,5; 4,6.2; 5,8; 6,9.5");
  const [scShowReg, setScShowReg] = useState(true);
  const [scShowEqR, setScShowEqR] = useState(true);

  const [tsTitle, setTsTitle] = useState("المبيعات الفصلية والأوساط المتحركة");
  const [tsLabels, setTsLabels] = useState("ر1, ر2, ر3, ر4, ر5, ر6, ر7, ر8");
  const [tsValues, setTsValues] = useState("12, 18, 15, 22, 16, 24, 20, 28");
  const [tsWindow, setTsWindow] = useState("3");
  const [tsShowTrend, setTsShowTrend] = useState(true);

  const [binKind, setBinKind] = useState<"binomial" | "geometric">("binomial");
  const [binN, setBinN] = useState("10");
  const [binP, setBinP] = useState("0.4");
  const [binHiMin, setBinHiMin] = useState("3");
  const [binHiMax, setBinHiMax] = useState("6");
  const [binShowStats, setBinShowStats] = useState(true);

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
  const [normShowEmpirical, setNormShowEmpirical] = useState(false);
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

  // 7. Algebra, Sign Charts, Vectors (2D/3D) & Complex Loci
  const [algKind, setAlgKind] = useState<AlgebraSubTab>("complex");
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
  const [v3ShowSecond, setV3ShowSecond] = useState(true);
  const [u3x, setU3x] = useState("-2");
  const [u3y, setU3y] = useState("3");
  const [u3z, setU3z] = useState("2");
  const [v3Label, setV3Label] = useState("v");

  const [cplxMode, setCplxMode] = useState<ComplexLocusMode>("circle");
  const [cplxRe1, setCplxRe1] = useState("2");
  const [cplxIm1, setCplxIm1] = useState("1");
  const [cplxRe2, setCplxRe2] = useState("-2");
  const [cplxIm2, setCplxIm2] = useState("3");
  const [cplxRadius, setCplxRadius] = useState("3");
  const [cplxAng1, setCplxAng1] = useState("30");
  const [cplxAng2, setCplxAng2] = useState("120");
  const [cplxShade, setCplxShade] = useState(true);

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
          openHoles,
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
        if (EXTRA_TEXTBOOK_2D_KINDS.has(geo2Kind)) {
          renderExtraTextbookShape(canvas, {
            kind: geo2Kind as ExtraTextbookShapeKind,
            p1: Number(geo2A) || 10,
            p2: Number(geo2B) || 6,
            label1: geo2LabelA,
            label2: geo2LabelB,
            label3: geo2LabelC,
            showFormula: geo2ShowFormulas,
          });
        } else if (CURRICULUM_2D_KINDS.has(geo2Kind)) {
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
        if (EXTRA_TEXTBOOK_3D_KINDS.has(geo3Kind)) {
          renderExtraTextbookShape(canvas, {
            kind: geo3Kind as ExtraTextbookShapeKind,
            p1: Number(geo3D1) || 6,
            p2: Number(geo3D2) || 8,
            label1: geo3Label1,
            label2: geo3Label2,
            label3: geo3Label3,
            showFormula: geo3ShowMetrics,
          });
        } else if (RELATED_3D_KINDS.has(geo3Kind)) {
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
        if (bizKind === "graph-theory") {
          const err = renderGraphTheory(canvas, {
            verticesText: gtVertices,
            edgesText: gtEdges,
            layout: gtLayout,
            showDegrees: gtShowDegrees,
            showWeights: gtShowWeights,
          });
          if (err) setError(err);
        } else if (bizKind === "bin-packing") {
          const err = renderBinPacking(canvas, {
            binCapacity: Number(bpCapacity) || 10,
            itemsText: bpItems,
            algorithm: bpAlgo,
            showRemaining: bpShowRem,
          });
          if (err) setError(err);
        } else if (bizKind === "scatter") {
          const err = renderScatterRegression(canvas, {
            pointsText: scPtsText,
            xLabel: "x",
            yLabel: "y",
            showRegressionLine: scShowReg,
            showEquationAndR: scShowEqR,
          });
          if (err) setError(err);
        } else if (bizKind === "time-series") {
          const err = renderTimeSeries(canvas, {
            labelsText: tsLabels,
            valuesText: tsValues,
            movingWindow: Number(tsWindow) || 0,
            showTrendLine: tsShowTrend,
            title: tsTitle,
          });
          if (err) setError(err);
        } else if (bizKind === "binomial") {
          const err = renderBinomialDist(canvas, {
            distKind: binKind,
            n: Number(binN) || 10,
            p: Number(binP) || 0.4,
            highlightMin: Number(binHiMin) || 0,
            highlightMax: Number(binHiMax) || 0,
            showStats: binShowStats,
          });
          if (err) setError(err);
        } else if (bizKind === "bar-chart") {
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
            normShowEmpirical,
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
            showSecond: v3ShowSecond,
            ux: Number(u3x) || 0,
            uy: Number(u3y) || 0,
            uz: Number(u3z) || 0,
          });
        } else if (algKind === "complex") {
          renderComplexLoci(canvas, {
            mode: cplxMode,
            re1: Number(cplxRe1) || 0,
            im1: Number(cplxIm1) || 0,
            re2: Number(cplxRe2) || 0,
            im2: Number(cplxIm2) || 0,
            radius: Math.max(0.5, Number(cplxRadius) || 2),
            angleDeg1: Number(cplxAng1) || 45,
            angleDeg2: Number(cplxAng2) || 120,
            shadeRegion: cplxShade,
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
    openHoles,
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
    gtVertices,
    gtEdges,
    gtLayout,
    gtShowDegrees,
    gtShowWeights,
    bpCapacity,
    bpItems,
    bpAlgo,
    bpShowRem,
    scPtsText,
    scShowReg,
    scShowEqR,
    tsTitle,
    tsLabels,
    tsValues,
    tsWindow,
    tsShowTrend,
    binKind,
    binN,
    binP,
    binHiMin,
    binHiMax,
    binShowStats,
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
    normShowEmpirical,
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
    v3ShowSecond,
    u3x,
    u3y,
    u3z,
    v3Label,
    cplxMode,
    cplxRe1,
    cplxIm1,
    cplxRe2,
    cplxIm2,
    cplxRadius,
    cplxAng1,
    cplxAng2,
    cplxShade,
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
          الاقترانات والنهايات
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
          الأعمال والمخططات والإحصاء
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeModule === "algebra"}
          className={activeModule === "algebra" ? "math-studio-tab active" : "math-studio-tab"}
          onClick={() => setActiveModule("algebra")}
        >
          إشارة / متجهات 3D / المحل المركب
        </button>
      </div>

      <div className="math-studio-layout">
        <div className="math-studio-controls">
          {/* ── 1. FUNCTIONS & LIMITS ── */}
          {activeModule === "functions" && (
            <>
              <div className="studio-presets-row">
                <span className="math-inline-label">قوالب الكتب:</span>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => {
                    setPieces([
                      { key: crypto.randomUUID(), expression: "x + 2", domainMin: "-6", domainMax: "1", minClosed: true, maxClosed: false },
                      { key: crypto.randomUUID(), expression: "x^2 - 1", domainMin: "1", domainMax: "5", minClosed: false, maxClosed: true },
                    ]);
                    setOpenHoles("(1, 3)");
                    setCustomPoints("P(1, 2)");
                    setVAsymptotes("");
                    setHAsymptotes("");
                    setTangentX("");
                  }}
                >
                  حادي عشر: نهايات واتصال (قفزة وثغرة)
                </button>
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
                    setOpenHoles("");
                    setCustomPoints("A(-1, 2); B(1, -2)");
                  }}
                >
                  متقدم: تكعيبي + مماس
                </button>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => {
                    setPieces([createPiece("(2x + 1)/(x - 1)")]);
                    setVAsymptotes("1");
                    setHAsymptotes("2");
                    setOpenHoles("");
                    setTangentX("");
                    setCustomPoints("");
                  }}
                >
                  نسبي + خطوط تقارب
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
                    setOpenHoles("");
                    setTangentX("");
                    setCustomPoints("P(0, 1); Q(1, 0)");
                  }}
                >
                  أسي ولوغاريتمي
                </button>
              </div>

              <div className="graph-bounds">
                <label className="field"><span>x من</span><input value={xMin} onChange={(e) => setXMin(e.target.value)} dir="ltr" /></label>
                <label className="field"><span>x إلى</span><input value={xMax} onChange={(e) => setXMax(e.target.value)} dir="ltr" /></label>
                <label className="field"><span>y من</span><input value={yMin} onChange={(e) => setYMin(e.target.value)} dir="ltr" /></label>
                <label className="field"><span>y إلى</span><input value={yMax} onChange={(e) => setYMax(e.target.value)} dir="ltr" /></label>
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
                  <button key={t.label} type="button" dir="ltr" onClick={() => insertTokenToPiece(t.token)}>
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
                      <span className="graph-piece-swatch" style={{ background: CURVE_COLORS[idx % CURVE_COLORS.length] }} aria-hidden="true" />
                      اقتران <bdi dir="ltr">f{pieces.length > 1 ? idx + 1 : ""}(x)</bdi>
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
                    <label className="field"><span>مجال من</span><input value={piece.domainMin} onChange={(e) => updatePiece(piece.key, { domainMin: e.target.value })} placeholder="تلقائي" dir="ltr" /></label>
                    <label className="checkbox-field"><input type="checkbox" checked={piece.minClosed} onChange={(e) => updatePiece(piece.key, { minClosed: e.target.checked })} /><span>مغلقة ●</span></label>
                    <label className="field"><span>إلى</span><input value={piece.domainMax} onChange={(e) => updatePiece(piece.key, { domainMax: e.target.value })} placeholder="تلقائي" dir="ltr" /></label>
                    <label className="checkbox-field"><input type="checkbox" checked={piece.maxClosed} onChange={(e) => updatePiece(piece.key, { maxClosed: e.target.checked })} /><span>مغلقة ●</span></label>
                  </div>
                  {pieces.length > 1 && (
                    <button type="button" className="btn-danger btn-sm" onClick={() => setPieces((prev) => prev.filter((p) => p.key !== piece.key))}>
                      <IconTrash size={13} />
                      <span>حذف الاقتران</span>
                    </button>
                  )}
                </div>
              ))}

              <button type="button" className="btn-secondary btn-sm" onClick={() => setPieces((prev) => [...prev, createPiece("x")])}>
                <IconPlus size={14} />
                <span>إضافة اقتران / فرع جديد</span>
              </button>

              <div className="form-grid-2">
                <label className="field"><span>خطوط تقارب رأسية <bdi dir="ltr">x =</bdi></span><input value={vAsymptotes} onChange={(e) => setVAsymptotes(e.target.value)} placeholder="1, -2" dir="ltr" /></label>
                <label className="field"><span>خطوط تقارب أفقية <bdi dir="ltr">y =</bdi></span><input value={hAsymptotes} onChange={(e) => setHAsymptotes(e.target.value)} placeholder="2" dir="ltr" /></label>
                <label className="field"><span>مماس عند <bdi dir="ltr">x₀ =</bdi></span><input value={tangentX} onChange={(e) => setTangentX(e.target.value)} placeholder="اختياري" dir="ltr" /></label>
                <label className="field"><span>ثغرات مفتوحة ○ (للنهايات)</span><input value={openHoles} onChange={(e) => setOpenHoles(e.target.value)} placeholder="(1,3); (-2,0)" dir="ltr" /></label>
              </div>
              <label className="field"><span>نقاط ممتلئة مسمّاة ●</span><input value={customPoints} onChange={(e) => setCustomPoints(e.target.value)} placeholder="A(1,2); B(-1,0)" dir="ltr" /></label>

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
                <span className="math-inline-label">قوالب التكامل (حادي عشر ف2 ومتقدم ف2):</span>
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
                  حادي عشر: كثير حدود مع محور x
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
                  متقدم: بين منحنيين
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
                  بين <bdi dir="ltr">sin(x)</bdi> و <bdi dir="ltr">cos(x)</bdi>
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
                <label className="field"><span>الاقتران العلوي <bdi dir="ltr">f(x)</bdi></span><input value={areaF} onChange={(e) => setAreaF(e.target.value)} dir="ltr" /></label>
                <label className="field"><span>الاقتران السفلي <bdi dir="ltr">g(x)</bdi> (<bdi dir="ltr">0</bdi> لمحور <bdi dir="ltr">x</bdi>)</span><input value={areaG} onChange={(e) => setAreaG(e.target.value)} dir="ltr" /></label>
                <label className="field"><span>الحد السفلي للتكامل <bdi dir="ltr">a</bdi></span><input value={areaA} onChange={(e) => setAreaA(e.target.value)} dir="ltr" /></label>
                <label className="field"><span>الحد العلوي للتكامل <bdi dir="ltr">b</bdi></span><input value={areaB} onChange={(e) => setAreaB(e.target.value)} dir="ltr" /></label>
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
                  <label className="field"><span>عدد الفترات الجزئية n</span><input type="number" min={2} max={30} value={riemannN} onChange={(e) => setRiemannN(e.target.value)} dir="ltr" /></label>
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
                <span className="math-inline-label">قوالب الحجوم (حادي عشر ف2 ومتقدم ف2):</span>
                <button type="button" className="btn-secondary btn-sm" onClick={() => { setRevOuter("sqrt(x)"); setRevInner(""); setRevA("0"); setRevB("4"); setRevAxis("x"); }}>أقراص (<bdi dir="ltr">√x</bdi> حول <bdi dir="ltr">x</bdi>)</button>
                <button type="button" className="btn-secondary btn-sm" onClick={() => { setRevOuter("sqrt(x)"); setRevInner("x^2"); setRevA("0"); setRevB("1"); setRevAxis("x"); }}>حلقات (<bdi dir="ltr">√x</bdi> و <bdi dir="ltr">x²</bdi>)</button>
                <button type="button" className="btn-secondary btn-sm" onClick={() => { setRevOuter("sqrt(9 - x^2)"); setRevInner(""); setRevA("-3"); setRevB("3"); setRevAxis("x"); }}>نصف دائرة (كرة)</button>
                <button type="button" className="btn-secondary btn-sm" onClick={() => { setRevOuter("x^2 + 1"); setRevInner("1"); setRevA("0"); setRevB("2"); setRevAxis("y=k"); setRevAxisK("1"); }}>حول <bdi dir="ltr">y = 1</bdi></button>
                <button type="button" className="btn-secondary btn-sm" onClick={() => { setRevOuter("4 - x^2"); setRevInner("0"); setRevA("0"); setRevB("2"); setRevAxis("x=k"); setRevAxisK("-1"); }}>حول <bdi dir="ltr">x = -1</bdi></button>
              </div>

              <div className="form-grid-2">
                <label className="field"><span>الاقتران الخارجي <bdi dir="ltr">R(x)</bdi></span><input value={revOuter} onChange={(e) => setRevOuter(e.target.value)} dir="ltr" /></label>
                <label className="field"><span>الاقتران الداخلي <bdi dir="ltr">r(x)</bdi> (اختياري)</span><input value={revInner} onChange={(e) => setRevInner(e.target.value)} placeholder="فارغ للأقراص" dir="ltr" /></label>
                <label className="field"><span>من <bdi dir="ltr">a</bdi></span><input value={revA} onChange={(e) => setRevA(e.target.value)} dir="ltr" /></label>
                <label className="field"><span>إلى <bdi dir="ltr">b</bdi></span><input value={revB} onChange={(e) => setRevB(e.target.value)} dir="ltr" /></label>
              </div>

              <div className="form-grid-2">
                <label className="field">
                  <span>محور الدوران</span>
                  <select value={revAxis} onChange={(e) => setRevAxis(e.target.value as "x" | "y" | "y=k" | "x=k")}>
                    <option value="x">{`محور السينات ${lri("(y = 0)")}`}</option>
                    <option value="y=k">{`مستقيم أفقي ${lri("(y = k)")}`}</option>
                    <option value="y">{`محور الصادات ${lri("(x = 0)")}`}</option>
                    <option value="x=k">{`مستقيم رأسي ${lri("(x = k)")}`}</option>
                  </select>
                </label>
                {(revAxis === "y=k" || revAxis === "x=k") && (
                  <label className="field"><span>قيمة المستقيم k</span><input value={revAxisK} onChange={(e) => setRevAxisK(e.target.value)} dir="ltr" /></label>
                )}
              </div>

              <div className="form-grid-2">
                <label className="field"><span>زاوية المنظور ({revTilt}°)</span><input type="range" min={12} max={38} value={revTilt} onChange={(e) => setRevTilt(Number(e.target.value))} /></label>
                {revAxis !== "y" && revAxis !== "x=k" && revShowSlice && (
                  <label className="field"><span>موضع الشريحة النموذجية</span><input type="range" min={15} max={85} value={Math.round(revSliceT * 100)} onChange={(e) => setRevSliceT(Number(e.target.value) / 100)} /></label>
                )}
              </div>

              <div className="form-actions-row">
                <label className="checkbox-field"><input type="checkbox" checked={revShowSlice} onChange={(e) => setRevShowSlice(e.target.checked)} /><span>إبراز الشريحة</span></label>
                <label className="checkbox-field"><input type="checkbox" checked={revShowVolume} onChange={(e) => setRevShowVolume(e.target.checked)} /><span>إظهار الحجم على الرسم</span></label>
              </div>

              <p className="linked-student-context">
                الحجم المحسوب لك: <strong dir="ltr">V = {revStats.overPi.toFixed(2)}π</strong> ≈ <strong dir="ltr">{revStats.vol.toFixed(2)}</strong>
              </p>
            </>
          )}

          {/* ── 4. 2D GEOMETRY, CIRCLES, CONICS & OPTIMIZATION ── */}
          {activeModule === "geo2d" && (
            <>
              <label className="field">
                <span>اختر الشكل (هندسة 2D / الدائرة / القيم القصوى / القطوع المخروطية)</span>
                <select value={geo2Kind} onChange={(e) => setGeo2Kind(e.target.value as Combined2DKind)}>
                  <optgroup label="تطبيقات القيم القصوى (حادي عشر ف1 ومتقدم ف1)">
                    <option value="inscribed-rect">مستطيل محصور داخل نصف دائرة</option>
                    <option value="open-box-net">مخطط قص مربعات x لصنع صندوق مفتوح</option>
                    <option value="fence-wall">سياج مستطيل بجانب حائط / نهر (3 أضلاع)</option>
                    <option value="norman-window">نافذة نورمان (مستطيل تعلوه نصف دائرة)</option>
                  </optgroup>
                  <optgroup label="الهندسة والمثلثات الأساسية">
                    <option value="right-triangle">مثلث قائم الزاوية (فيثاغورس والمثلثات)</option>
                    <option value="triangle">مثلث عام مع الارتفاع</option>
                    <option value="elevation-angle">زاوية الارتفاع والانخفاض (مثال الصاروخ ص137)</option>
                    <option value="unit-circle">دائرة الوحدة والزاوية في الوضع القياسي θ</option>
                    <option value="rectangle">مستطيل / مربع مع القطر</option>
                    <option value="parallelogram">متوازي أضلاع / معيّن مع الارتفاع</option>
                    <option value="trapezoid">شبه منحرف</option>
                    <option value="polygon">مضلع منتظم</option>
                  </optgroup>
                  <optgroup label="نظريات الدائرة (الحادي عشر الأكاديمي)">
                    <option value="circle-sector">دائرة وقطاع دائري ومماس</option>
                    <option value="inscribed-angle">{`الزاوية المركزية والمحيطية ${lri("(2θ, θ)")}`}</option>
                    <option value="two-tangents">مماسان من نقطة خارجية للدائرة</option>
                  </optgroup>
                  <optgroup label="القطوع المخروطية">
                    <option value="conic-parabola">القطع المكافئ (مع البؤرة والدليل)</option>
                    <option value="conic-ellipse">القطع الناقص (مع البؤرتين والرأسين)</option>
                    <option value="conic-hyperbola">القطع الزائد (مع خطي التقارب والبؤرتين)</option>
                  </optgroup>
                </select>
              </label>

              <div className="form-grid-3">
                <label className="field"><span>البُعد 1 (a / r / R / الزاوية)</span><input type="number" value={geo2A} onChange={(e) => setGeo2A(e.target.value)} dir="ltr" /></label>
                <label className="field"><span>البُعد 2 (b / h / W)</span><input type="number" value={geo2B} onChange={(e) => setGeo2B(e.target.value)} dir="ltr" /></label>
                <label className="field"><span>الزاوية θ / الارتفاع / n</span><input type="number" value={geo2Angle} onChange={(e) => setGeo2Angle(e.target.value)} dir="ltr" /></label>
              </div>

              <div className="form-grid-3">
                <label className="field"><span>تسمية البُعد 1 (مثل 2x أو 8 cm)</span><input value={geo2LabelA} onChange={(e) => setGeo2LabelA(e.target.value)} dir="ltr" /></label>
                <label className="field"><span>تسمية البُعد 2</span><input value={geo2LabelB} onChange={(e) => setGeo2LabelB(e.target.value)} dir="ltr" /></label>
                <label className="field"><span>تسمية البُعد 3 / المتغير</span><input value={geo2LabelC} onChange={(e) => setGeo2LabelC(e.target.value)} dir="ltr" /></label>
              </div>

              <div className="form-actions-row">
                {!CURRICULUM_2D_KINDS.has(geo2Kind) && !EXTRA_TEXTBOOK_2D_KINDS.has(geo2Kind) && (
                  <label className="checkbox-field"><input type="checkbox" checked={geo2ShowAux} onChange={(e) => setGeo2ShowAux(e.target.checked)} /><span>إظهار الخطوط المساعدة</span></label>
                )}
                <label className="checkbox-field"><input type="checkbox" checked={geo2ShowFormulas} onChange={(e) => setGeo2ShowFormulas(e.target.checked)} /><span>إظهار القانون / المساحة على الرسم</span></label>
              </div>
            </>
          )}

          {/* ── 5. 3D GEOMETRY & RELATED RATES ── */}
          {activeModule === "geo3d" && (
            <>
              <label className="field">
                <span>اختر المجسم الثلاثي أو مسألة المعدلات المرتبطة (كتاب المتقدم ف1)</span>
                <select value={geo3Kind} onChange={(e) => setGeo3Kind(e.target.value as Combined3DKind)}>
                  <optgroup label="المعدلات المرتبطة والقيم القصوى (2026_MT12_SE1)">
                    <option value="conical-tank">خزان مخروطي مقلوب مملوء بالماء</option>
                    <option value="sliding-ladder">سلّم ينزلق على حائط عمودي</option>
                    <option value="perpendicular-cars">حركة سيارتين نحو تقاطع C (مثال 2 ص136)</option>
                    <option value="concentric-ripples">موجات دائرية متحدة المركز (مثال 1 ص134)</option>
                    <option value="lamp-shadow">مصباح شارع وظل شخص (تشابه المثلثات)</option>
                    <option value="cylinder-in-cone">أسطوانة محصورة داخل مخروط (قيم قصوى 3D)</option>
                  </optgroup>
                  <optgroup label="المجسمات الهندسية ثلاثية الأبعاد">
                    <option value="cylinder">أسطوانة دائرية قائمة</option>
                    <option value="cone">مخروط دائري قائم</option>
                    <option value="sphere">كرة (بالون كروي ص135)</option>
                    <option value="prism">مكعب / متوازي مستطيلات</option>
                    <option value="pyramid">هرم رباعي قائم</option>
                    <option value="triangular-prism">منشور ثلاثي</option>
                    <option value="frustum">مخروط ناقص</option>
                  </optgroup>
                </select>
              </label>

              <div className="form-grid-3">
                <label className="field"><span>البُعد 1 (R / L / x)</span><input type="number" value={geo3D1} onChange={(e) => setGeo3D1(e.target.value)} dir="ltr" /></label>
                <label className="field"><span>البُعد 2 (H / h / y)</span><input type="number" value={geo3D2} onChange={(e) => setGeo3D2(e.target.value)} dir="ltr" /></label>
                <label className="field"><span>نسبة الامتلاء % / الزاوية / r</span><input type="number" value={geo3D3} onChange={(e) => setGeo3D3(e.target.value)} dir="ltr" /></label>
              </div>

              <div className="form-grid-3">
                <label className="field"><span>تسمية البُعد 1</span><input value={geo3Label1} onChange={(e) => setGeo3Label1(e.target.value)} dir="ltr" /></label>
                <label className="field"><span>تسمية البُعد 2</span><input value={geo3Label2} onChange={(e) => setGeo3Label2(e.target.value)} dir="ltr" /></label>
                <label className="field"><span>تسمية البُعد 3 / المتغير</span><input value={geo3Label3} onChange={(e) => setGeo3Label3(e.target.value)} dir="ltr" /></label>
              </div>

              <div className="form-actions-row">
                {!RELATED_3D_KINDS.has(geo3Kind) && !EXTRA_TEXTBOOK_3D_KINDS.has(geo3Kind) && (
                  <label className="checkbox-field"><input type="checkbox" checked={geo3ShowAxis} onChange={(e) => setGeo3ShowAxis(e.target.checked)} /><span>إظهار المحور / القطر</span></label>
                )}
                <label className="checkbox-field"><input type="checkbox" checked={geo3ShowMetrics} onChange={(e) => setGeo3ShowMetrics(e.target.checked)} /><span>إظهار القانون / الحجم على الرسم</span></label>
              </div>
            </>
          )}

          {/* ── 6. BUSINESS MATH, ALGORITHMS, GRAPH THEORY & STATS ── */}
          {activeModule === "business" && (
            <>
              <div className="segmented-control" role="tablist">
                <button type="button" className={bizKind === "graph-theory" ? "segmented-btn active" : "segmented-btn"} onClick={() => setBizKind("graph-theory")}>المخططات وأويلر</button>
                <button type="button" className={bizKind === "bin-packing" ? "segmented-btn active" : "segmented-btn"} onClick={() => setBizKind("bin-packing")}>تعبئة الصناديق</button>
                <button type="button" className={bizKind === "linear-programming" ? "segmented-btn active" : "segmented-btn"} onClick={() => setBizKind("linear-programming")}>البرمجة الخطية</button>
                <button type="button" className={bizKind === "scatter" ? "segmented-btn active" : "segmented-btn"} onClick={() => setBizKind("scatter")}>الانتشار والانحدار</button>
                <button type="button" className={bizKind === "time-series" ? "segmented-btn active" : "segmented-btn"} onClick={() => setBizKind("time-series")}>السلاسل الزمنية</button>
                <button type="button" className={bizKind === "binomial" ? "segmented-btn active" : "segmented-btn"} onClick={() => setBizKind("binomial")}>ذو الحدين والهندسي</button>
                <button type="button" className={bizKind === "normal-dist" ? "segmented-btn active" : "segmented-btn"} onClick={() => setBizKind("normal-dist")}>التوزيع الطبيعي</button>
                <button type="button" className={bizKind === "break-even" ? "segmented-btn active" : "segmented-btn"} onClick={() => setBizKind("break-even")}>نقطة التعادل</button>
                <button type="button" className={bizKind === "venn-diagram" ? "segmented-btn active" : "segmented-btn"} onClick={() => setBizKind("venn-diagram")}>مخطط فن</button>
                <button type="button" className={bizKind === "box-plot" ? "segmented-btn active" : "segmented-btn"} onClick={() => setBizKind("box-plot")}>الصندوق والعارضتين</button>
                <button type="button" className={bizKind === "bar-chart" ? "segmented-btn active" : "segmented-btn"} onClick={() => setBizKind("bar-chart")}>أعمدة بيانية</button>
              </div>

              {bizKind === "graph-theory" && (
                <>
                  <div className="studio-presets-row">
                    <span className="math-inline-label">قوالب كتاب الأعمال ف1:</span>
                    <button type="button" className="btn-secondary btn-sm" onClick={() => { setGtVertices("A, B, C, D"); setGtEdges("A-B, B-C, C-D, D-A, A-C, B-D"); setGtLayout("circle"); setGtShowWeights(false); }}>مخطط تام <bdi dir="ltr">K₄</bdi></button>
                    <button type="button" className="btn-secondary btn-sm" onClick={() => { setGtVertices("A, B, C, X, Y, Z"); setGtEdges("A-X, A-Y, A-Z, B-X, B-Y, B-Z, C-X, C-Y, C-Z"); setGtLayout("bipartite"); setGtShowWeights(false); }}>ثنائي التجزئة <bdi dir="ltr">K₃,₃</bdi></button>
                    <button type="button" className="btn-secondary btn-sm" onClick={() => { setGtVertices("A, B, C, D, E"); setGtEdges("A-B:4, B-C:7, C-D:3, D-E:5, E-A:6, A-C:8, B-D:2"); setGtLayout("circle"); setGtShowWeights(true); }}>شبكة موزونة</button>
                    <button type="button" className="btn-secondary btn-sm" onClick={() => { setGtVertices("A, B, C, D, E, F"); setGtEdges("A-B, A-C, B-D, B-E, C-F"); setGtLayout("tree"); setGtShowWeights(false); }}>شجرة (<bdi dir="ltr">Tree</bdi>)</button>
                  </div>
                  <div className="form-grid-2">
                    <label className="field"><span>الرؤوس (مفصولة بفاصلة)</span><input value={gtVertices} onChange={(e) => setGtVertices(e.target.value)} dir="ltr" /></label>
                    <label className="field">
                      <span>توزيع الرؤوس</span>
                      <select value={gtLayout} onChange={(e) => setGtLayout(e.target.value as "circle" | "bipartite" | "tree")}>
                        <option value="circle">دائري (مخطط عام / تام / أويلر)</option>
                        <option value="bipartite">{`عمودان (ثنائي التجزئة ${lri("Bipartite")})`}</option>
                        <option value="tree">{`هرمي (شجرة ${lri("Tree")})`}</option>
                      </select>
                    </label>
                  </div>
                  <label className="field">
                    <span>الحواف (مثل <bdi dir="ltr">A-B</bdi> أو <bdi dir="ltr">A-B:5</bdi> للوزن أو <bdi dir="ltr">A-&gt;B</bdi> للموجّه)</span>
                    <input value={gtEdges} onChange={(e) => setGtEdges(e.target.value)} dir="ltr" />
                  </label>
                  <div className="form-actions-row">
                    <label className="checkbox-field"><input type="checkbox" checked={gtShowDegrees} onChange={(e) => setGtShowDegrees(e.target.checked)} /><span>إظهار درجة كل رأس</span></label>
                    <label className="checkbox-field"><input type="checkbox" checked={gtShowWeights} onChange={(e) => setGtShowWeights(e.target.checked)} /><span>إظهار أوزان الحواف</span></label>
                  </div>
                </>
              )}

              {bizKind === "bin-packing" && (
                <>
                  <div className="form-grid-2">
                    <label className="field"><span>سعة الصندوق الواحد</span><input type="number" value={bpCapacity} onChange={(e) => setBpCapacity(e.target.value)} dir="ltr" /></label>
                    <label className="field">
                      <span>الخوارزمية (الأعمال ف1)</span>
                      <select value={bpAlgo} onChange={(e) => setBpAlgo(e.target.value as "first-fit" | "first-fit-decreasing")}>
                        <option value="first-fit">الملاءمة الأولى (First Fit)</option>
                        <option value="first-fit-decreasing">الملاءمة الأولى التنازلية (First Fit Decreasing)</option>
                      </select>
                    </label>
                  </div>
                  <label className="field"><span>أوزان العناصر بالترتيب (مفصولة بفاصلة)</span><input value={bpItems} onChange={(e) => setBpItems(e.target.value)} dir="ltr" /></label>
                  <label className="checkbox-field"><input type="checkbox" checked={bpShowRem} onChange={(e) => setBpShowRem(e.target.checked)} /><span>إظهار المساحة المتبقية فوق كل صندوق</span></label>
                </>
              )}

              {bizKind === "scatter" && (
                <>
                  <label className="field"><span>نقاط الانتشار (<bdi dir="ltr">x, y</bdi> مفصولة بـ <bdi dir="ltr">;</bdi>) — الأعمال ف2</span><input value={scPtsText} onChange={(e) => setScPtsText(e.target.value)} dir="ltr" /></label>
                  <div className="form-actions-row">
                    <label className="checkbox-field"><input type="checkbox" checked={scShowReg} onChange={(e) => setScShowReg(e.target.checked)} /><span>رسم خط الانحدار ذو المربعات الصغرى</span></label>
                    <label className="checkbox-field"><input type="checkbox" checked={scShowEqR} onChange={(e) => setScShowEqR(e.target.checked)} /><span>إظهار معادلة خط الانحدار ومعامل بيرسون <bdi dir="ltr">r</bdi></span></label>
                  </div>
                </>
              )}

              {bizKind === "time-series" && (
                <>
                  <label className="field"><span>عنوان السلسلة الزمنية (الأعمال ف2)</span><input value={tsTitle} onChange={(e) => setTsTitle(e.target.value)} /></label>
                  <div className="form-grid-2">
                    <label className="field"><span>الفترات الزمنية</span><input value={tsLabels} onChange={(e) => setTsLabels(e.target.value)} /></label>
                    <label className="field"><span>القيم</span><input value={tsValues} onChange={(e) => setTsValues(e.target.value)} dir="ltr" /></label>
                  </div>
                  <div className="form-grid-2">
                    <label className="field">
                      <span>الأوساط المتحركة (Moving Average)</span>
                      <select value={tsWindow} onChange={(e) => setTsWindow(e.target.value)}>
                        <option value="0">بدون أوساط متحركة</option>
                        <option value="3">أوساط متحركة ثلاثية (3 نقاط)</option>
                        <option value="4">أوساط متحركة رباعية (4 نقاط)</option>
                      </select>
                    </label>
                    <label className="checkbox-field" style={{ alignSelf: "end", paddingBottom: 8 }}>
                      <input type="checkbox" checked={tsShowTrend} onChange={(e) => setTsShowTrend(e.target.checked)} />
                      <span>إظهار خط الاتجاه العام</span>
                    </label>
                  </div>
                </>
              )}

              {bizKind === "binomial" && (
                <>
                  <div className="form-grid-3">
                    <label className="field">
                      <span>نوع التوزيع</span>
                      <select value={binKind} onChange={(e) => setBinKind(e.target.value as "binomial" | "geometric")}>
                        <option value="binomial">{`ذو الحدين ${lri("B(n, p)")}`}</option>
                        <option value="geometric">{`الهندسي ${lri("Geo(p)")}`}</option>
                      </select>
                    </label>
                    <label className="field"><span><bdi dir="ltr">n</bdi> (عدد المحاولات)</span><input type="number" min={2} max={20} value={binN} onChange={(e) => setBinN(e.target.value)} dir="ltr" /></label>
                    <label className="field"><span>احتمال النجاح <bdi dir="ltr">p</bdi></span><input type="number" step="0.05" min={0.05} max={0.95} value={binP} onChange={(e) => setBinP(e.target.value)} dir="ltr" /></label>
                  </div>
                  <div className="form-grid-2">
                    <label className="field"><span>تظليل الأعمدة من <bdi dir="ltr">k =</bdi></span><input type="number" value={binHiMin} onChange={(e) => setBinHiMin(e.target.value)} dir="ltr" /></label>
                    <label className="field"><span>إلى <bdi dir="ltr">k =</bdi></span><input type="number" value={binHiMax} onChange={(e) => setBinHiMax(e.target.value)} dir="ltr" /></label>
                  </div>
                  <label className="checkbox-field"><input type="checkbox" checked={binShowStats} onChange={(e) => setBinShowStats(e.target.checked)} /><span>إظهار التوقع <bdi dir="ltr">E(X)</bdi> والتباين <bdi dir="ltr">Var(X)</bdi> والاحتمال المظلل</span></label>
                </>
              )}

              {bizKind === "linear-programming" && (
                <>
                  <label className="field"><span>القيود الخطية <bdi dir="ltr">ax + by ≤ c</bdi> (افصل بـ <bdi dir="ltr">;</bdi>)</span><input value={lpConstraints} onChange={(e) => setLpConstraints(e.target.value)} dir="ltr" /></label>
                  <label className="checkbox-field"><input type="checkbox" checked={lpShowCorners} onChange={(e) => setLpShowCorners(e.target.checked)} /><span>إظهار إحداثيات رؤوس منطقة الحلول الممكنة</span></label>
                </>
              )}

              {bizKind === "break-even" && (
                <>
                  <div className="form-grid-3">
                    <label className="field"><span>التكلفة الثابتة F</span><input type="number" value={beFixed} onChange={(e) => setBeFixed(e.target.value)} dir="ltr" /></label>
                    <label className="field"><span>التكلفة المتغيرة v</span><input type="number" value={beVarCost} onChange={(e) => setBeVarCost(e.target.value)} dir="ltr" /></label>
                    <label className="field"><span>سعر البيع p</span><input type="number" value={bePrice} onChange={(e) => setBePrice(e.target.value)} dir="ltr" /></label>
                  </div>
                  <label className="checkbox-field"><input type="checkbox" checked={beShowPoint} onChange={(e) => setBeShowPoint(e.target.checked)} /><span>إظهار نقطة التعادل</span></label>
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
                  <div className="form-actions-row">
                    <label className="checkbox-field"><input type="checkbox" checked={normShowProb} onChange={(e) => setNormShowProb(e.target.checked)} /><span>إظهار قيمة الاحتمال <bdi dir="ltr">P(a ≤ X ≤ b)</bdi></span></label>
                    <label className="checkbox-field"><input type="checkbox" checked={normShowEmpirical} onChange={(e) => setNormShowEmpirical(e.target.checked)} /><span>إظهار القاعدة التجريبية (<bdi dir="ltr">68% – 95% – 99.7%</bdi>)</span></label>
                  </div>
                </>
              )}

              {bizKind === "venn-diagram" && (
                <div className="form-grid-3">
                  <label className="field"><span>اسم الحادث 1</span><input value={vennLabelA} onChange={(e) => setVennLabelA(e.target.value)} dir="ltr" /></label>
                  <label className="field"><span>اسم الحادث 2</span><input value={vennLabelB} onChange={(e) => setVennLabelB(e.target.value)} dir="ltr" /></label>
                  <label className="field"><span>خارج المجموعتين</span><input value={vennOutside} onChange={(e) => setVennOutside(e.target.value)} dir="ltr" /></label>
                  <label className="field"><span><bdi dir="ltr">A</bdi> فقط</span><input value={vennOnlyA} onChange={(e) => setVennOnlyA(e.target.value)} dir="ltr" /></label>
                  <label className="field"><span>التقاطع <bdi dir="ltr">A ∩ B</bdi></span><input value={vennBoth} onChange={(e) => setVennBoth(e.target.value)} dir="ltr" /></label>
                  <label className="field"><span><bdi dir="ltr">B</bdi> فقط</span><input value={vennOnlyB} onChange={(e) => setVennOnlyB(e.target.value)} dir="ltr" /></label>
                </div>
              )}

              {bizKind === "box-plot" && (
                <>
                  <label className="field"><span>عنوان المخطط</span><input value={boxTitle} onChange={(e) => setBoxTitle(e.target.value)} /></label>
                  <label className="field"><span>Min, Q1, Median, Q3, Max</span><input value={boxValues} onChange={(e) => setBoxValues(e.target.value)} dir="ltr" /></label>
                </>
              )}

              {bizKind === "bar-chart" && (
                <>
                  <label className="field"><span>عنوان الرسم الإحصائي</span><input value={barTitle} onChange={(e) => setBarTitle(e.target.value)} /></label>
                  <div className="form-grid-2">
                    <label className="field"><span>الفئات</span><input value={barLabels} onChange={(e) => setBarLabels(e.target.value)} /></label>
                    <label className="field"><span>التكرارات</span><input value={barValues} onChange={(e) => setBarValues(e.target.value)} dir="ltr" /></label>
                  </div>
                </>
              )}
            </>
          )}

          {/* ── 7. ALGEBRA, VECTORS (2D/3D) & COMPLEX LOCI ── */}
          {activeModule === "algebra" && (
            <>
              <div className="segmented-control" role="tablist">
                <button type="button" className={algKind === "complex" ? "segmented-btn active" : "segmented-btn"} onClick={() => setAlgKind("complex")}>المحل الهندسي المركب</button>
                <button type="button" className={algKind === "vectors-3d" ? "segmented-btn active" : "segmented-btn"} onClick={() => setAlgKind("vectors-3d")}>متجهات الفضاء 3D</button>
                <button type="button" className={algKind === "sign-chart" ? "segmented-btn active" : "segmented-btn"} onClick={() => setAlgKind("sign-chart")}>جدول الإشارة</button>
                <button type="button" className={algKind === "number-line" ? "segmented-btn active" : "segmented-btn"} onClick={() => setAlgKind("number-line")}>خط الأعداد والفترات</button>
                <button type="button" className={algKind === "vectors-2d" ? "segmented-btn active" : "segmented-btn"} onClick={() => setAlgKind("vectors-2d")}>متجهات 2D</button>
              </div>

              {algKind === "complex" && (
                <>
                  <label className="field">
                    <span>نوع المحل الهندسي في المستوى المركب (المتقدم ف1 — الوحدة 4)</span>
                    <select value={cplxMode} onChange={(e) => setCplxMode(e.target.value as ComplexLocusMode)}>
                      <option value="circle">{`دائرة أو قرص: ${lri("|z - z₀| = r")} أو ${lri("|z - z₀| ≤ r")}`}</option>
                      <option value="bisector">{`منصف عمودي بين نقطتين: ${lri("|z - z₁| = |z - z₂|")}`}</option>
                      <option value="ray">{`شعاع أو قطاع بسعة: ${lri("Arg(z - z₀) = θ")}`}</option>
                    </select>
                  </label>
                  <div className="graph-bounds">
                    <label className="field"><span><bdi dir="ltr">Re(z₁)</bdi></span><input type="number" value={cplxRe1} onChange={(e) => setCplxRe1(e.target.value)} dir="ltr" /></label>
                    <label className="field"><span><bdi dir="ltr">Im(z₁)</bdi></span><input type="number" value={cplxIm1} onChange={(e) => setCplxIm1(e.target.value)} dir="ltr" /></label>
                    {cplxMode === "circle" && (
                      <label className="field"><span>نصف القطر <bdi dir="ltr">r</bdi></span><input type="number" value={cplxRadius} onChange={(e) => setCplxRadius(e.target.value)} dir="ltr" /></label>
                    )}
                    {cplxMode === "bisector" && (
                      <>
                        <label className="field"><span><bdi dir="ltr">Re(z₂)</bdi></span><input type="number" value={cplxRe2} onChange={(e) => setCplxRe2(e.target.value)} dir="ltr" /></label>
                        <label className="field"><span><bdi dir="ltr">Im(z₂)</bdi></span><input type="number" value={cplxIm2} onChange={(e) => setCplxIm2(e.target.value)} dir="ltr" /></label>
                      </>
                    )}
                    {cplxMode === "ray" && (
                      <>
                        <label className="field"><span>الزاوية <bdi dir="ltr">θ₁ (°)</bdi></span><input type="number" value={cplxAng1} onChange={(e) => setCplxAng1(e.target.value)} dir="ltr" /></label>
                        <label className="field"><span>الزاوية <bdi dir="ltr">θ₂ (°)</bdi></span><input type="number" value={cplxAng2} onChange={(e) => setCplxAng2(e.target.value)} dir="ltr" /></label>
                      </>
                    )}
                  </div>
                  <label className="checkbox-field">
                    <input type="checkbox" checked={cplxShade} onChange={(e) => setCplxShade(e.target.checked)} />
                    <span>تظليل منطقة المتباينة المحددة بالمحل الهندسي</span>
                  </label>
                </>
              )}

              {algKind === "vectors-3d" && (
                <>
                  <div className="graph-bounds">
                    <label className="field"><span><bdi dir="ltr">v<sub>x</sub></bdi></span><input type="number" value={v3x} onChange={(e) => setV3x(e.target.value)} dir="ltr" /></label>
                    <label className="field"><span><bdi dir="ltr">v<sub>y</sub></bdi></span><input type="number" value={v3y} onChange={(e) => setV3y(e.target.value)} dir="ltr" /></label>
                    <label className="field"><span><bdi dir="ltr">v<sub>z</sub></bdi></span><input type="number" value={v3z} onChange={(e) => setV3z(e.target.value)} dir="ltr" /></label>
                    <label className="field"><span>الرمز</span><input value={v3Label} onChange={(e) => setV3Label(e.target.value)} dir="ltr" /></label>
                  </div>
                  <label className="checkbox-field">
                    <input type="checkbox" checked={v3ShowSecond} onChange={(e) => setV3ShowSecond(e.target.checked)} />
                    <span>إضافة متجه ثانٍ <bdi dir="ltr">u</bdi> وحساب الضرب القياسي <bdi dir="ltr">u·v</bdi> والزاوية <bdi dir="ltr">θ</bdi> بينهما</span>
                  </label>
                  {v3ShowSecond && (
                    <div className="form-grid-3">
                      <label className="field"><span><bdi dir="ltr">u<sub>x</sub></bdi></span><input type="number" value={u3x} onChange={(e) => setU3x(e.target.value)} dir="ltr" /></label>
                      <label className="field"><span><bdi dir="ltr">u<sub>y</sub></bdi></span><input type="number" value={u3y} onChange={(e) => setU3y(e.target.value)} dir="ltr" /></label>
                      <label className="field"><span><bdi dir="ltr">u<sub>z</sub></bdi></span><input type="number" value={u3z} onChange={(e) => setU3z(e.target.value)} dir="ltr" /></label>
                    </div>
                  )}
                </>
              )}

              {algKind === "sign-chart" && (
                <>
                  <div className="form-grid-3">
                    <label className="field"><span>الاقتران / المشتقة</span><input value={scLabel} onChange={(e) => setScLabel(e.target.value)} dir="ltr" /></label>
                    <label className="field"><span>النقاط الحرجة</span><input value={scPoints} onChange={(e) => setScPoints(e.target.value)} dir="ltr" /></label>
                    <label className="field"><span>الإشارات</span><input value={scSigns} onChange={(e) => setScSigns(e.target.value)} dir="ltr" /></label>
                  </div>
                  <label className="checkbox-field"><input type="checkbox" checked={scShowArrows} onChange={(e) => setScShowArrows(e.target.checked)} /><span>إظهار صف أسهم التزايد والتناقص</span></label>
                </>
              )}

              {algKind === "number-line" && (
                <>
                  <div className="form-grid-2">
                    <label className="field"><span>بداية خط الأعداد</span><input type="number" value={nlMin} onChange={(e) => setNlMin(e.target.value)} dir="ltr" /></label>
                    <label className="field"><span>نهاية خط الأعداد</span><input type="number" value={nlMax} onChange={(e) => setNlMax(e.target.value)} dir="ltr" /></label>
                  </div>
                  <label className="field"><span>الفترات (مفصولة بـ ;)</span><input value={nlIntervals} onChange={(e) => setNlIntervals(e.target.value)} dir="ltr" /></label>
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
                  <label className="checkbox-field"><input type="checkbox" checked={showVecSum} onChange={(e) => setShowVecSum(e.target.checked)} /><span>إظهار المحصلة <bdi dir="ltr">u + v</bdi></span></label>
                </>
              )}
            </>
          )}
        </div>

        <div className="math-studio-preview-col">
          <div className="math-studio-canvas-frame">
            <canvas
              ref={canvasRef}
              dir="ltr"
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
