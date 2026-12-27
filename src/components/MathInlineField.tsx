"use client";

import { useEffect, useRef, useState } from "react";
import ImageUploader from "@/components/ImageUploader";
import MathVisualStudio from "@/components/MathVisualStudio";
import MathText from "@/components/MathText";
import { IconImage, IconSigma, IconTrendingUp } from "@/components/Icons";
import { requestGoogleDriveToken, uploadDriveImage } from "@/utils/googleDrive";
import { normalizeDriveImageUrl } from "@/utils/media";
import type { MathfieldElement } from "mathlive";
import type { QuizMedia } from "@/types";

interface MathToolGroup {
  label: string;
  tools: { label: string; latex?: string; generate?: () => string | null }[];
}

// يبني مصفوفة LaTeX بأي عدد صفوف/أعمدة يطلبه المعلّم (بلا حد أقصى)، باستخدام \placeholder{}
// بدل #0-#9 التي تقتصر على عشرة مواضع فقط.
const generateMatrixLatex = (): string | null => {
  const rowsInput = window.prompt("عدد الصفوف؟", "2");
  if (!rowsInput) return null;
  const colsInput = window.prompt("عدد الأعمدة؟", "2");
  if (!colsInput) return null;
  const envInput = window.prompt("نوع الأقواس: pmatrix (قوسان) / bmatrix (مربّعة) / vmatrix (خطّان)", "pmatrix");

  const rows = Math.max(1, Math.round(Number(rowsInput)) || 0);
  const cols = Math.max(1, Math.round(Number(colsInput)) || 0);
  const env = envInput && ["pmatrix", "bmatrix", "vmatrix"].includes(envInput.trim()) ? envInput.trim() : "pmatrix";

  const rowLatex = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => "\\placeholder{}").join(" & "),
  ).join(" \\\\ ");

  return `\\begin{${env}}${rowLatex}\\end{${env}}`;
};

// يبني اقترانًا متشعّبًا بأي عدد حالات يطلبه المعلّم.
const generatePiecewiseLatex = (): string | null => {
  const casesInput = window.prompt("عدد الحالات (cases)؟", "2");
  if (!casesInput) return null;

  const cases = Math.max(1, Math.round(Number(casesInput)) || 0);
  const rowLatex = Array.from({ length: cases }, () => "\\placeholder{} & \\placeholder{}").join(" \\\\ ");

  return `\\begin{cases} ${rowLatex} \\end{cases}`;
};

// سبع مجموعات رموز ثابتة حسب الطلب: التفاضل والتكامل، المثلثات، الحروف اليونانية، المصفوفات،
// الكسور والقوى، النهايات (وتضم أيضًا رموز المقارنة)، والمتجهات.
const MATH_TOOL_GROUPS: MathToolGroup[] = [
  {
    label: "التفاضل والتكامل",
    tools: [
      { label: "تكامل", latex: "\\int #0\\,d#1" },
      { label: "تكامل محدد", latex: "\\int_{#0}^{#1} #2\\,d#3" },
      { label: "مشتقة", latex: "\\frac{d#0}{d#1}" },
      { label: "مشتقة جزئية", latex: "\\frac{\\partial #0}{\\partial #1}" },
      { label: "مجموع \u2066Σ\u2069", latex: "\\sum_{#0}^{#1} #2" },
      { label: "جداء \u2066Π\u2069", latex: "\\prod_{#0}^{#1} #2" },
      { label: "دالة عامة \u2066f(x)\u2069", latex: "f(#0)" },
      { label: "أسي \u2066eˣ\u2069", latex: "e^{#0}" },
      { label: "لوغاريتم \u2066ln\u2069", latex: "\\ln(#0)" },
      { label: "لوغاريتم بأساس", latex: "\\log_{#0}(#1)" },
    ],
  },
  {
    label: "المثلثات",
    tools: [
      { label: "جا \u2066sin\u2069", latex: "\\sin(#0)" },
      { label: "جتا \u2066cos\u2069", latex: "\\cos(#0)" },
      { label: "ظا \u2066tan\u2069", latex: "\\tan(#0)" },
      { label: "قتا \u2066csc\u2069", latex: "\\csc(#0)" },
      { label: "قا \u2066sec\u2069", latex: "\\sec(#0)" },
      { label: "ظتا \u2066cot\u2069", latex: "\\cot(#0)" },
      { label: "sin⁻¹", latex: "\\sin^{-1}(#0)" },
    ],
  },
  {
    label: "الحروف اليونانية",
    tools: [
      { label: "α", latex: "\\alpha" },
      { label: "β", latex: "\\beta" },
      { label: "θ", latex: "\\theta" },
      { label: "π", latex: "\\pi" },
      { label: "λ", latex: "\\lambda" },
      { label: "μ", latex: "\\mu" },
      { label: "σ", latex: "\\sigma" },
      { label: "Δ", latex: "\\Delta" },
      { label: "Ω", latex: "\\Omega" },
    ],
  },
  {
    label: "المصفوفات",
    tools: [
      { label: "مصفوفة (أي عدد صفوف/أعمدة)", generate: generateMatrixLatex },
      { label: "محدّد", latex: "\\begin{vmatrix}#0&#1\\\\#2&#3\\end{vmatrix}" },
    ],
  },
  {
    label: "الكسور والقوى",
    tools: [
      { label: "كسر \u2066a⁄b\u2069", latex: "\\frac{#0}{#1}" },
      { label: "أُس \u2066xⁿ\u2069", latex: "#0^{#1}" },
      { label: "دليل سفلي", latex: "#0_{#1}" },
      { label: "جذر تربيعي", latex: "\\sqrt{#0}" },
      { label: "جذر من الرتبة \u2066n\u2069", latex: "\\sqrt[#0]{#1}" },
      { label: "قيمة مطلقة", latex: "\\left|#0\\right|" },
    ],
  },
  {
    label: "النهايات",
    tools: [
      { label: "نهاية", latex: "\\lim_{#0 \\to #1} #2" },
      { label: "اقتران متشعّب", generate: generatePiecewiseLatex },
      { label: "≤", latex: "\\leq" },
      { label: "≥", latex: "\\geq" },
      { label: "<", latex: "<" },
      { label: ">", latex: ">" },
      { label: "≠", latex: "\\neq" },
      { label: "≈", latex: "\\approx" },
      { label: "∞", latex: "\\infty" },
    ],
  },
  {
    label: "المتجهات",
    tools: [
      { label: "متجه", latex: "\\vec{#0}" },
      { label: "±", latex: "\\pm" },
      { label: "∈", latex: "\\in" },
      { label: "نص / Text", latex: "\\text{#0}" },
    ],
  },
];

interface MathInlineFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  media: QuizMedia[];
  onAddMedia: (media: QuizMedia) => void;
  onRemoveMedia: (index: number) => void;
  placeholder?: string;
  driveFolderId?: string;
}

// حقل نصي موحّد يجمع الكتابة المباشرة + لوحة رموز رياضية + درج وسائط (صور/رسوم بيانية)، كلاهما
// يظهر فورًا ملاصقًا لنفس الصندوق الذي يعمل عليه المعلّم (سؤال أو خيار)، بلا تنقّل بين تبويبات منفصلة.
const MathInlineField = ({ label, value, onChange, media, onAddMedia, onRemoveMedia, placeholder, driveFolderId }: MathInlineFieldProps) => {
  const [isMathOpen, setIsMathOpen] = useState(false);
  const [isStudioOpen, setIsStudioOpen] = useState(false);
  const [isMediaOpen, setIsMediaOpen] = useState(false);
  const [activeGroup, setActiveGroup] = useState(MATH_TOOL_GROUPS[0].label);
  const [driveId, setDriveId] = useState("");
  const [isUploading, setIsUploading] = useState(false);

  const mathContainerRef = useRef<HTMLDivElement | null>(null);
  const mathFieldRef = useRef<MathfieldElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const insertionIndexRef = useRef<number | null>(null);
  const rowRef = useRef<HTMLDivElement | null>(null);

  // لوحة MathLive مساحة تأليف معزولة تبدأ فارغة دومًا — لا تُحمَّل بقيمة الحقل الكاملة ولا تكتبها
  // حرفيًا بحرف، فلا يتحول النص العربي المحيط إلى معادلة LaTeX ويفقد تشكيله وتباعده الطبيعي.
  useEffect(() => {
    if (!isMathOpen) return;
    let isCancelled = false;

    const setup = async () => {
      const { MathfieldElement: MathfieldElementCtor } = await import("mathlive");
      if (isCancelled || !mathContainerRef.current) return;

      const field = new MathfieldElementCtor();
      field.setAttribute("math-virtual-keyboard-policy", "manual");
      field.style.width = "100%";
      field.style.direction = "ltr";
      field.style.minHeight = "48px";

      mathContainerRef.current.innerHTML = "";
      mathContainerRef.current.appendChild(field);
      mathFieldRef.current = field;
    };

    void setup();

    return () => {
      isCancelled = true;
      window.mathVirtualKeyboard?.hide();
      mathFieldRef.current?.remove();
      mathFieldRef.current = null;
    };
  }, [isMathOpen]);

  // إغلاق لوحة الرموز عند النقر خارج هذا الصندوق تحديدًا (لا يؤثر على الصناديق الأخرى المفتوحة).
  useEffect(() => {
    if (!isMathOpen) return;

    const handleOutsideClick = (event: MouseEvent) => {
      if (rowRef.current && !rowRef.current.contains(event.target as Node)) {
        window.mathVirtualKeyboard?.hide();
        setIsMathOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [isMathOpen]);

  const handleToolClick = (tool: { latex?: string; generate?: () => string | null }) => {
    const latex = tool.generate ? tool.generate() : tool.latex;
    if (!latex) return;
    mathFieldRef.current?.insert(latex, { focus: true });
  };

  // يُدرج معادلة المسوّدة كمقطع $...$ عند مؤشر النص المحفوظ لحظة فتح اللوحة (أو في النهاية إن لم
  // يُحفظ)، بدل استبدال النص العربي المحيط كاملاً — هذا ما يصون تشكيل الحروف العربية وتباعد الكلمات.
  const handleInsertLatexSnippet = () => {
    const latex = mathFieldRef.current?.value.trim();
    if (!latex) return;

    const index = insertionIndexRef.current ?? value.length;
    const snippet = `$${latex}$`;
    const nextValue = `${value.slice(0, index)}${snippet}${value.slice(index)}`;
    onChange(nextValue);
    insertionIndexRef.current = index + snippet.length;

    mathFieldRef.current!.value = "";
  };

  const handleMediaFromUploader = async (url: string, kind: QuizMedia["kind"]) => {
    if (driveFolderId && url.startsWith("data:")) {
      setIsUploading(true);
      try {
        const token = await requestGoogleDriveToken();
        const uploadedUrl = await uploadDriveImage(token, driveFolderId, url, `${kind}-${Date.now()}.png`);
        onAddMedia({ url: uploadedUrl, kind });
        return;
      } catch {
        // فشل الرفع إلى Drive لا يمنع إدراج الوسيط محليًا داخل الاختبار كخطة بديلة.
      } finally {
        setIsUploading(false);
      }
    }
    onAddMedia({ url, kind });
  };

  const handleInsertDriveLink = () => {
    const url = normalizeDriveImageUrl(driveId);
    if (!url) return;
    onAddMedia({ url, kind: "image" });
    setDriveId("");
  };

  const activeTools = MATH_TOOL_GROUPS.find((group) => group.label === activeGroup)?.tools ?? [];

  return (
    <div className="math-inline-field" ref={rowRef}>
      <span className="math-inline-label">{label}</span>

      <div className="math-inline-row">
                <input
          ref={inputRef}
          type="text"
          className="math-inline-input arabic-text-field"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          dir="rtl"
          lang="ar"
          style={{
            direction: "rtl",
            textAlign: "right",
            whiteSpace: "pre-wrap",
            wordSpacing: "0.1rem",
            unicodeBidi: "plaintext",
          }}
        />
        <div className="math-inline-actions">
          <button
            type="button"
            className={isMathOpen ? "math-inline-pill active" : "math-inline-pill"}
            title="لوحة المعادلات والرموز الرياضية"
            onClick={() => {
              insertionIndexRef.current = inputRef.current?.selectionStart ?? value.length;
              setIsMediaOpen(false);
              setIsStudioOpen(false);
              setIsMathOpen((previous) => !previous);
            }}
          >
            <IconSigma size={15} />
            <span>معادلة</span>
          </button>
          <button
            type="button"
            className={isStudioOpen ? "math-inline-pill active" : "math-inline-pill"}
            title="استوديو الرسوم البيانية والتكامل والأشكال 2D و3D"
            onClick={() => {
              setIsMathOpen(false);
              setIsMediaOpen(false);
              setIsStudioOpen((previous) => !previous);
            }}
          >
            <IconTrendingUp size={15} />
            <span>رسوم وهندسة</span>
          </button>
          <button
            type="button"
            className={isMediaOpen ? "math-inline-pill active" : "math-inline-pill"}
            title="إدراج صورة من جهازك أو Google Drive"
            onClick={() => {
              setIsMathOpen(false);
              setIsStudioOpen(false);
              setIsMediaOpen((previous) => !previous);
            }}
          >
            <IconImage size={15} />
            <span>صورة</span>
          </button>
        </div>
      </div>

      {value.trim() && <MathText content={value} className="option-preview" />}

      {media.length > 0 && (
        <div className="media-thumb-strip">
          {media.map((item, index) => (
            <div key={`${item.url}-${index}`} className="media-thumb">
              <img src={normalizeDriveImageUrl(item.url)} alt="وسيط مرفق" />
              <button type="button" onClick={() => onRemoveMedia(index)} aria-label="حذف الوسيط">✕</button>
            </div>
          ))}
        </div>
      )}

      {isMathOpen && (
        <div className="math-popover">
          <div className="math-popover-groups">
            {MATH_TOOL_GROUPS.map((group) => (
              <button
                key={group.label}
                type="button"
                className={group.label === activeGroup ? "math-toolbar-tab active" : "math-toolbar-tab"}
                onClick={() => setActiveGroup(group.label)}
              >
                {group.label}
              </button>
            ))}
          </div>
          <div className="math-toolbar-buttons">
            {activeTools.map((tool) => (
              <button
                key={tool.label}
                type="button"
                className="math-tool-button"
                dir={/[\u0600-\u06FF]/.test(tool.label) ? "rtl" : "ltr"}
                onClick={() => handleToolClick(tool)}
              >
                {tool.label}
              </button>
            ))}
          </div>
          <div className="math-field-shell" ref={mathContainerRef} />
          <div className="inline-editor-actions">
            <button type="button" className="primary-button" onClick={handleInsertLatexSnippet}>
              إدراج في النص
            </button>
            <button type="button" className="logout-button" onClick={() => window.mathVirtualKeyboard?.hide()}>
              إخفاء لوحة المفاتيح
            </button>
          </div>
          <p className="quiz-hint">اكتب المعادلة هنا فقط، ثم اضغط «إدراج في النص» لإضافتها عند موضع المؤشر بلا المساس ببقية النص العربي.</p>
        </div>
      )}

      {isStudioOpen && (
        <div className="media-drawer">
          <MathVisualStudio
            onInsert={(url) => void handleMediaFromUploader(url, "graph")}
            insertButtonLabel="إدراج الشكل في هذا الحقل"
          />
          {isUploading && <p className="quiz-hint">جارٍ الرفع إلى Drive...</p>}
        </div>
      )}

      {isMediaOpen && (
        <div className="media-drawer">
          <div className="drive-quick-link">
            <label className="field">
              <span>معرّف ملف Google Drive أو رابط مباشر</span>
              <input value={driveId} onChange={(event) => setDriveId(event.target.value)} dir="ltr" placeholder="Drive File ID أو رابط" />
            </label>
            <button type="button" className="btn-secondary btn-sm" onClick={handleInsertDriveLink}>إدراج</button>
          </div>
          <ImageUploader onUploaded={(url) => void handleMediaFromUploader(url, "image")} />
          {isUploading && <p className="quiz-hint">جارٍ الرفع إلى Drive...</p>}
        </div>
      )}
    </div>
  );
};

export default MathInlineField;
