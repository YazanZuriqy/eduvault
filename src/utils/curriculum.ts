import type {
  CurriculumTemplateDoc,
  CurriculumUnitTemplate,
  QuizDoc,
  QuizMedia,
  QuizQuestion,
  SessionDoc,
} from "@/types";

export type CurriculumTemplateWithId = CurriculumTemplateDoc & { id: string };

export const TERM_1_LABEL = "الفصل الأول";
export const TERM_2_LABEL = "الفصل الثاني";
export const FOUNDATION_LABEL = "التأسيس";
export const UNCLASSIFIED_LABEL = "حصص سابقة (غير مصنّفة)";

// القوالب الافتراضية الرسمية المستخرجة حرفياً من الكتب الستة المعتمدة في المنهاج الأردني
export const DEFAULT_CURRICULUM_TEMPLATES: CurriculumTemplateWithId[] = [
  {
    id: "default-g11-academic",
    name: "الأول الثانوي الأكاديمي (الحادي عشر)",
    order: 1,
    createdAt: 1700000001000,
    foundationUnits: [
      {
        id: "g11-f1",
        title: "تأسيس الجبر والتحليل",
        order: 1,
        lessons: [
          "أساسيات العمليات والإشارات والكسور",
          "تحليل المقادير الجبرية",
          "حل المعادلات والمتباينات",
        ],
      },
      {
        id: "g11-f2",
        title: "تأسيس الاقترانات والمثلثات",
        order: 2,
        lessons: [
          "الاقترانات والتمثيل البياني",
          "قواعد الأسس والجذور",
          "النسب المثلثية الأساسية",
        ],
      },
    ],
    term1Units: [
      {
        id: "g11-u1",
        title: "الوحدة 1: الاقترانات والمقادير الجبرية",
        order: 1,
        lessons: [
          "الاقترانات المتشعّبة",
          "حل معادلات القيمة المطلقة ومتبايناتها",
          "نظريتا الباقي والعوامل",
          "الكسور الجزئية",
        ],
      },
      {
        id: "g11-u2",
        title: "الوحدة 2: الاقترانات المثلثية",
        order: 2,
        lessons: [
          "قياس الزاوية بالراديان",
          "الاقترانات المثلثية",
          "تمثيل الاقترانات الجيبية بيانياً",
        ],
      },
      {
        id: "g11-u3",
        title: "الوحدة 3: النهايات والمشتقّات",
        order: 3,
        lessons: [
          "النهايات والاتّصال",
          "الاشتقاق",
          "القيم العظمى والصغرى",
          "المشتقّة الثانية وتطبيقاتها",
          "تطبيقات القيم القصوى",
          "قاعدة السلسلة",
        ],
      },
    ],
    term2Units: [
      {
        id: "g11-u4",
        title: "الوحدة 4: التكامل",
        order: 4,
        lessons: [
          "التكامل غير المحدود",
          "الشرط الأوّلي",
          "التكامل المحدود",
          "المساحات والحجوم",
        ],
      },
      {
        id: "g11-u5",
        title: "الوحدة 5: الاقترانات الأُسّية واللوغاريتمية",
        order: 5,
        lessons: [
          "الاقترانات الأُسّية",
          "النمو والاضمحلال الأُسّي",
          "الاقترانات اللوغاريتمية",
          "قوانين اللوغاريتمات",
          "المعادلات الأُسّية واللوغاريتمية",
        ],
      },
      {
        id: "g11-u6",
        title: "الوحدة 6: المتتاليات والمتسلسلات",
        order: 6,
        lessons: [
          "المتتاليات والمتسلسلات",
          "المتتاليات والمتسلسلات الحسابية",
        ],
      },
      {
        id: "g11-u7",
        title: "الوحدة 7: الاحتمالات",
        order: 7,
        lessons: [
          "التباديل والتوافيق",
          "المُتغيّرات العشوائية",
        ],
      },
    ],
  },
  {
    id: "default-g12-advanced",
    name: "الثاني عشر — الرياضيات المتقدم",
    order: 2,
    createdAt: 1700000002000,
    foundationUnits: [
      {
        id: "g12a-f1",
        title: "تأسيس الجبر والاقترانات",
        order: 1,
        lessons: [
          "التحليل والمقادير النسبية",
          "الاقترانات الأُسّية واللوغاريتمية",
          "النسب والمتطابقات المثلثية الأساسية",
        ],
      },
      {
        id: "g12a-f2",
        title: "تأسيس التفاضل والتكامل",
        order: 2,
        lessons: [
          "قواعد الاشتقاق الأساسية",
          "قواعد التكامل الأساسية",
        ],
      },
    ],
    term1Units: [
      {
        id: "g12a-u1",
        title: "الوحدة 1: الاقترانات والمقادير الجبرية",
        order: 1,
        lessons: [
          "نظريتا الباقي والعوامل",
          "الكسور الجزئية",
        ],
      },
      {
        id: "g12a-u2",
        title: "الوحدة 2: المتطابقات والمعادلات المثلثية",
        order: 2,
        lessons: [
          "المتطابقات المثلثية 1",
          "المتطابقات المثلثية 2",
          "حل المعادلات المثلثية",
        ],
      },
      {
        id: "g12a-u3",
        title: "الوحدة 3: التفاضل وتطبيقاته",
        order: 3,
        lessons: [
          "مشتقة اقترانات خاصة",
          "مشتقتا الضرب والقسمة والمشتقات العليا",
          "قاعدة السلسلة",
          "الاشتقاق الضمني",
          "المعدلات المرتبطة",
        ],
      },
      {
        id: "g12a-u4",
        title: "الوحدة 4: الأعداد المركبة",
        order: 4,
        lessons: [
          "الأعداد المركبة",
          "العمليات على الأعداد المركبة",
          "المحل الهندسي في المستوى المركب",
        ],
      },
    ],
    term2Units: [
      {
        id: "g12a-u5",
        title: "الوحدة 5: التكامل",
        order: 5,
        lessons: [
          "تكامل اقترانات خاصة",
          "التكامل بالتعويض",
          "التكامل بالكسور الجزئية",
          "التكامل بالأجزاء",
          "المساحات والحجوم",
          "المعادلات التفاضلية",
        ],
      },
      {
        id: "g12a-u6",
        title: "الوحدة 6: المتجهات",
        order: 6,
        lessons: [
          "المتجهات في الفضاء",
          "المستقيمات في الفضاء",
          "الضرب القياسي",
        ],
      },
      {
        id: "g12a-u7",
        title: "الوحدة 7: الإحصاء والاحتمالات",
        order: 7,
        lessons: [
          "التوزيع الهندسي وتوزيع ذي الحدين",
          "التوزيع الطبيعي",
        ],
      },
    ],
  },
  {
    id: "default-g12-business",
    name: "الثاني عشر — رياضيات الأعمال",
    order: 3,
    createdAt: 1700000003000,
    foundationUnits: [
      {
        id: "g12b-f1",
        title: "تأسيس الجبر والأنظمة الخطية",
        order: 1,
        lessons: [
          "العمليات الحسابية والكسور والنسب المئوية",
          "حل المعادلات والمتباينات الخطية",
          "تمثيل المستقيمات والأنظمة الخطية",
        ],
      },
      {
        id: "g12b-f2",
        title: "تأسيس الإحصاء والاحتمالات",
        order: 2,
        lessons: [
          "مقاييس النزعة المركزية والتشتت",
          "مبادئ الاحتمالات الأساسية",
        ],
      },
    ],
    term1Units: [
      {
        id: "g12b-u1",
        title: "الوحدة 1: المصفوفات",
        order: 1,
        lessons: [
          "مقدمة في المصفوفات",
          "العمليات على المصفوفات",
          "ضرب المصفوفات",
          "المحددات وقاعدة كريمر",
        ],
      },
      {
        id: "g12b-u2",
        title: "الوحدة 2: الخوارزميات ونظرية المخططات",
        order: 2,
        lessons: [
          "الخوارزميات",
          "خوارزميات تعبئة الصندوق",
          "المخططات",
          "أنواع خاصة من المخططات",
          "مخططات أويلر",
        ],
      },
      {
        id: "g12b-u3",
        title: "الوحدة 3: البرمجة الخطية",
        order: 3,
        lessons: [
          "حل نظام متباينات خطية بمتغيرين بيانياً",
          "البرمجة الخطية",
        ],
      },
    ],
    term2Units: [
      {
        id: "g12b-u4",
        title: "الوحدة 4: أشكال الانتشار والسلاسل الزمنية",
        order: 4,
        lessons: [
          "الارتباط والانحدار",
          "السلاسل الزمنية",
          "التباين في السلاسل الزمنية",
        ],
      },
      {
        id: "g12b-u5",
        title: "الوحدة 5: التوزيعات الاحتمالية",
        order: 5,
        lessons: [
          "التوزيع الهندسي",
          "توزيع ذي الحدّين",
          "التوزيع الطبيعي",
          "التوزيع الطبيعي المعياري",
          "احتمال المُتغيّر العشوائي الطبيعي باستعمال الجدول",
        ],
      },
      {
        id: "g12b-u6",
        title: "الوحدة 6: الإحصاء الاستدلالي",
        order: 6,
        lessons: [
          "توزيع الأوساط الحسابية للعيّنات",
          "التقريب الاحتمالي باستعمال التوزيع الطبيعي",
          "فترات الثقة",
        ],
      },
    ],
  },
];

export const resolveActiveTemplates = (
  savedTemplates: CurriculumTemplateWithId[],
): CurriculumTemplateWithId[] => {
  if (savedTemplates.length > 0) {
    return [...savedTemplates].sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || a.createdAt - b.createdAt);
  }
  return DEFAULT_CURRICULUM_TEMPLATES;
};

const normalizeArabicSearch = (value: string): string =>
  value
    .trim()
    .toLowerCase()
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[\u064B-\u065F]/g, "");

export const findTemplateForGrade = (
  templates: CurriculumTemplateWithId[],
  gradeLevel?: string,
): CurriculumTemplateWithId | null => {
  if (!gradeLevel?.trim() || templates.length === 0) return null;
  const exact = templates.find((t) => t.name.trim() === gradeLevel.trim());
  if (exact) return exact;

  const norm = normalizeArabicSearch(gradeLevel);
  const partial = templates.find((t) => {
    const tn = normalizeArabicSearch(t.name);
    return tn.includes(norm) || norm.includes(tn);
  });
  if (partial) return partial;

  if (norm.includes("اعمال")) {
    return templates.find((t) => normalizeArabicSearch(t.name).includes("اعمال")) ?? null;
  }
  if (norm.includes("متقدم") || norm.includes("علمي") || norm.includes("ثاني عشر") || norm.includes("توجيهي")) {
    return templates.find((t) => normalizeArabicSearch(t.name).includes("متقدم")) ?? null;
  }
  if (norm.includes("حادي عشر") || norm.includes("اول ثانوي") || norm.includes("اكاديمي")) {
    return templates.find((t) => normalizeArabicSearch(t.name).includes("اول ثانوي") || normalizeArabicSearch(t.name).includes("حادي عشر")) ?? null;
  }
  return null;
};

export const getUnitsForSelection = (
  template: CurriculumTemplateWithId | null,
  track: "foundation" | "term",
  term?: string,
): CurriculumUnitTemplate[] => {
  if (!template) return [];
  const raw =
    track === "foundation"
      ? template.foundationUnits
      : term === TERM_2_LABEL
        ? template.term2Units
        : template.term1Units;
  return [...(raw ?? [])].sort((a, b) => a.order - b.order);
};

export const formatUnifiedSessionTitle = (lesson: string, partNumber: number): string => {
  const cleanLesson = lesson.trim();
  if (!cleanLesson) return `الحصة ${partNumber}`;
  return `${cleanLesson} — الحصة ${partNumber}`;
};

export const computeCurriculumOrderCode = (
  template: CurriculumTemplateWithId | null,
  track: "foundation" | "term",
  term: string | undefined,
  unitTitle: string,
  lessonTitle: string,
  partNumber: number,
): number => {
  const trackBase = track === "foundation" ? 0 : term === TERM_2_LABEL ? 2000 : 1000;
  const units = getUnitsForSelection(template, track, term);
  const unitIdx = units.findIndex((u) => u.title.trim() === unitTitle.trim());
  const unitNum = unitIdx >= 0 ? unitIdx + 1 : 99;
  const lessons = unitIdx >= 0 ? units[unitIdx].lessons : [];
  const lessonIdx = lessons.findIndex((l) => l.trim() === lessonTitle.trim());
  const lessonNum = lessonIdx >= 0 ? lessonIdx + 1 : 99;
  return trackBase + unitNum * 100 + lessonNum * 10 + Math.max(1, partNumber);
};

export interface AutoNumberSuggestion {
  existingCount: number;
  nextPart: number;
  suggestedTitle: string;
  suggestedOrder: number;
}

export const computeNextLessonSessionMeta = (
  sessions: (SessionDoc & { id?: string })[],
  targetStudentIds: string[],
  template: CurriculumTemplateWithId | null,
  track: "foundation" | "term",
  term: string | undefined,
  unitTitle: string,
  lessonTitle: string,
): AutoNumberSuggestion => {
  const cleanUnit = unitTitle.trim();
  const cleanLesson = lessonTitle.trim();
  const normalizedTargetIds = targetStudentIds.filter(Boolean);

  let maxExistingForTarget = 0;

  if (cleanLesson && normalizedTargetIds.length > 0) {
    normalizedTargetIds.forEach((studentId) => {
      const matching = sessions.filter((s) => {
        if (s.studentId !== studentId) return false;
        const c = s.curriculum;
        if (!c) return false;
        if (c.track !== track) return false;
        if (track === "term" && (c.term?.trim() || TERM_1_LABEL) !== (term?.trim() || TERM_1_LABEL)) {
          return false;
        }
        if (cleanUnit && (c.unit?.trim() || "") !== cleanUnit) return false;
        return (c.lesson?.trim() || "") === cleanLesson;
      });

      const maxPart = matching.reduce((acc, s, idx) => {
        const partVal = typeof s.lessonPart === "number" && s.lessonPart > 0 ? s.lessonPart : idx + 1;
        return Math.max(acc, partVal);
      }, 0);
      maxExistingForTarget = Math.max(maxExistingForTarget, matching.length, maxPart);
    });
  }

  const nextPart = maxExistingForTarget + 1;
  const suggestedTitle = formatUnifiedSessionTitle(cleanLesson, nextPart);
  const suggestedOrder = computeCurriculumOrderCode(template, track, term, cleanUnit, cleanLesson, nextPart);

  return {
    existingCount: maxExistingForTarget,
    nextPart,
    suggestedTitle,
    suggestedOrder,
  };
};

export const isSessionClassified = (session: SessionDoc): boolean =>
  Boolean(session.curriculum?.unit?.trim() && session.curriculum?.lesson?.trim());

export const getTermSortRank = (termLabel: string): number => {
  if (termLabel === FOUNDATION_LABEL) return 0;
  if (termLabel === TERM_1_LABEL) return 1;
  if (termLabel === TERM_2_LABEL) return 2;
  if (termLabel === UNCLASSIFIED_LABEL || termLabel === "الحصص العامة") return 99;
  return 50;
};

export const getUnitSortRank = (
  template: CurriculumTemplateWithId | null,
  termLabel: string,
  unitLabel: string,
): number => {
  if (!template) return 999;
  const track = termLabel === FOUNDATION_LABEL ? "foundation" : "term";
  const units = getUnitsForSelection(template, track, termLabel);
  const idx = units.findIndex((u) => u.title.trim() === unitLabel.trim());
  return idx >= 0 ? idx : 999;
};

// =========================================================================
// LOCAL QUIZ JSON IMPORT / EXPORT VALIDATOR (100% DRAFT-SAFE)
// =========================================================================
export interface NormalizedImportedQuiz {
  title: string;
  description?: string;
  modelSolution?: string;
  gradeLevel?: string;
  type: "daily" | "comprehensive";
  curriculum?: {
    track: "foundation" | "term";
    term?: string;
    unit?: string;
    lesson?: string;
  };
  passThreshold: number;
  shuffleOptions: boolean;
  shuffleQuestions: boolean;
  questions: QuizQuestion[];
}

export interface QuizImportResult {
  quizzes: NormalizedImportedQuiz[];
  errors: string[];
}

const sanitizeMediaList = (raw: unknown): QuizMedia[] | undefined => {
  if (!Array.isArray(raw)) return undefined;
  const cleaned: QuizMedia[] = [];
  raw.forEach((item) => {
    if (!item || typeof item !== "object") return;
    const obj = item as Record<string, unknown>;
    if (typeof obj.url !== "string" || !obj.url.trim()) return;
    const kind = obj.kind === "graph" ? "graph" : "image";
    cleaned.push({
      url: obj.url.trim(),
      kind,
      ...(typeof obj.label === "string" && obj.label.trim() ? { label: obj.label.trim() } : {}),
    });
  });
  return cleaned.length > 0 ? cleaned : undefined;
};

const normalizeSingleQuiz = (raw: unknown, idx: number): { quiz?: NormalizedImportedQuiz; error?: string } => {
  if (!raw || typeof raw !== "object") {
    return { error: `الاختبار رقم ${idx + 1}: صيغة كائن غير صالحة.` };
  }
  const obj = raw as Record<string, unknown>;
  const title = typeof obj.title === "string" ? obj.title.trim() : "";
  if (!title) {
    return { error: `الاختبار رقم ${idx + 1}: حقل العنوان (title) مطلوب.` };
  }
  if (!Array.isArray(obj.questions) || obj.questions.length === 0) {
    return { error: `الاختبار «${title}»: يجب أن يحتوي على سؤال واحد على الأقل في questions.` };
  }

  const questions: QuizQuestion[] = [];
  for (let qIdx = 0; qIdx < obj.questions.length; qIdx += 1) {
    const rawQ = obj.questions[qIdx];
    if (!rawQ || typeof rawQ !== "object") {
      return { error: `الاختبار «${title}» — سؤال ${qIdx + 1}: صيغة السؤال غير صالحة.` };
    }
    const q = rawQ as Record<string, unknown>;
    const prompt = typeof q.question === "string" ? q.question.trim() : "";
    const options = Array.isArray(q.options)
      ? q.options.map((o) => (typeof o === "string" ? o.trim() : "")).filter(Boolean)
      : [];
    if (!prompt) {
      return { error: `الاختبار «${title}» — سؤال ${qIdx + 1}: نص السؤال فارغ.` };
    }
    if (options.length < 2) {
      return { error: `الاختبار «${title}» — سؤال ${qIdx + 1}: يجب توفير خيارين على الأقل.` };
    }

    let correctAnswer = typeof q.correctAnswer === "string" ? q.correctAnswer.trim() : "";
    if (!correctAnswer && typeof q.correctIndex === "number" && q.correctIndex >= 0 && q.correctIndex < options.length) {
      correctAnswer = options[q.correctIndex];
    }
    if (!correctAnswer || !options.includes(correctAnswer)) {
      return {
        error: `الاختبار «${title}» — سؤال ${qIdx + 1}: الإجابة الصحيحة (correctAnswer) غير مطابقة لأي خيار.`,
      };
    }

    const points = typeof q.points === "number" && q.points > 0 ? Math.min(100, Math.round(q.points)) : 1;
    const questionMedia = sanitizeMediaList(q.questionMedia);

    let optionMedia: Record<string, QuizMedia[]> | undefined;
    if (q.optionMedia && typeof q.optionMedia === "object" && !Array.isArray(q.optionMedia)) {
      const cleanedMap: Record<string, QuizMedia[]> = {};
      Object.entries(q.optionMedia as Record<string, unknown>).forEach(([k, val]) => {
        const list = sanitizeMediaList(val);
        if (list) cleanedMap[k] = list;
      });
      if (Object.keys(cleanedMap).length > 0) optionMedia = cleanedMap;
    }

    const explanation = typeof q.explanation === "string" && q.explanation.trim() ? q.explanation.trim() : undefined;
    const explanationMedia = sanitizeMediaList(q.explanationMedia);

    questions.push({
      question: prompt,
      options,
      correctAnswer,
      points,
      ...(explanation ? { explanation } : {}),
      ...(explanationMedia ? { explanationMedia } : {}),
      ...(questionMedia ? { questionMedia } : {}),
      ...(optionMedia ? { optionMedia } : {}),
    });
  }

  let curriculum: NormalizedImportedQuiz["curriculum"];
  if (obj.curriculum && typeof obj.curriculum === "object") {
    const c = obj.curriculum as Record<string, unknown>;
    const track = c.track === "foundation" ? "foundation" : "term";
    const term = track === "term" && typeof c.term === "string" && c.term.trim() ? c.term.trim() : track === "term" ? TERM_1_LABEL : undefined;
    const unit = typeof c.unit === "string" && c.unit.trim() ? c.unit.trim() : undefined;
    const lesson = typeof c.lesson === "string" && c.lesson.trim() ? c.lesson.trim() : undefined;
    curriculum = {
      track,
      ...(term ? { term } : {}),
      ...(unit ? { unit } : {}),
      ...(lesson ? { lesson } : {}),
    };
  }

  const passThreshold =
    typeof obj.passThreshold === "number" && obj.passThreshold >= 10 && obj.passThreshold <= 100
      ? Math.round(obj.passThreshold)
      : 80;

  return {
    quiz: {
      title,
      ...(typeof obj.description === "string" && obj.description.trim() ? { description: obj.description.trim() } : {}),
      ...(typeof obj.modelSolution === "string" && obj.modelSolution.trim()
        ? { modelSolution: obj.modelSolution.trim() }
        : {}),
      ...(typeof obj.gradeLevel === "string" && obj.gradeLevel.trim() ? { gradeLevel: obj.gradeLevel.trim() } : {}),
      type: obj.type === "comprehensive" ? "comprehensive" : "daily",
      ...(curriculum ? { curriculum } : {}),
      passThreshold,
      shuffleOptions: Boolean(obj.shuffleOptions),
      shuffleQuestions: Boolean(obj.shuffleQuestions),
      questions,
    },
  };
};

export const parseQuizImportJson = (rawText: string): QuizImportResult => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { quizzes: [], errors: ["ملف JSON غير صالح. تأكد من سلامة الأقواس والفواصل داخل الملف."] };
  }

  const list: unknown[] = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === "object" && Array.isArray((parsed as Record<string, unknown>).quizzes)
      ? ((parsed as Record<string, unknown>).quizzes as unknown[])
      : [parsed];

  const quizzes: NormalizedImportedQuiz[] = [];
  const errors: string[] = [];

  list.forEach((entry, idx) => {
    const res = normalizeSingleQuiz(entry, idx);
    if (res.quiz) quizzes.push(res.quiz);
    if (res.error) errors.push(res.error);
  });

  return { quizzes, errors };
};

export const serializeQuizForExport = (quiz: Partial<QuizDoc>) => ({
  schemaVersion: 1,
  title: quiz.title ?? "اختبار EduVault",
  description: quiz.description ?? "",
  ...(quiz.modelSolution?.trim() ? { modelSolution: quiz.modelSolution.trim() } : {}),
  gradeLevel: quiz.gradeLevel ?? "",
  type: quiz.type ?? "daily",
  curriculum: quiz.curriculum ?? {
    track: "term",
    term: TERM_1_LABEL,
    unit: "",
    lesson: "",
  },
  passThreshold: quiz.passThreshold ?? 80,
  shuffleOptions: Boolean(quiz.shuffleOptions),
  shuffleQuestions: Boolean(quiz.shuffleQuestions),
  questions: (quiz.questions ?? []).map((q) => ({
    question: q.question,
    options: q.options,
    correctAnswer: q.correctAnswer,
    points: q.points ?? 1,
    ...(q.explanation?.trim() ? { explanation: q.explanation.trim() } : {}),
    ...(q.explanationMedia?.length ? { explanationMedia: q.explanationMedia } : {}),
    ...(q.questionMedia?.length ? { questionMedia: q.questionMedia } : {}),
    ...(q.optionMedia && Object.keys(q.optionMedia).length > 0 ? { optionMedia: q.optionMedia } : {}),
  })),
});

export const SAMPLE_QUIZ_PACK_JSON = {
  schemaVersion: 1,
  quizzes: [
    {
      title: "اختبار الدرس 1: قاعدة السلسلة",
      description: "اختبار يومي لقياس إتقان مشتقة الاقترانات المركّبة.",
      gradeLevel: "الثاني عشر — الرياضيات المتقدم",
      type: "daily",
      curriculum: {
        track: "term",
        term: "الفصل الأول",
        unit: "الوحدة 3: التفاضل وتطبيقاته",
        lesson: "قاعدة السلسلة",
      },
      passThreshold: 80,
      shuffleOptions: false,
      shuffleQuestions: false,
      questions: [
        {
          question: "إذا كان $f(x) = (3x^2 - 1)^4$، فما قيمة $f'(x)$؟",
          options: [
            "$24x(3x^2 - 1)^3$",
            "$4(3x^2 - 1)^3$",
            "$12x(3x^2 - 1)^3$",
            "$24(3x^2 - 1)^3$",
          ],
          correctAnswer: "$24x(3x^2 - 1)^3$",
          points: 2,
        },
        {
          question: "إذا كان $y = \\sqrt{5x + 4}$، فما قيمة $\\frac{dy}{dx}$ عندما $x = 1$؟",
          options: [
            "$\\frac{5}{6}$",
            "$\\frac{1}{6}$",
            "$\\frac{5}{3}$",
            "$\\frac{3}{5}$",
          ],
          correctAnswer: "$\\frac{5}{6}$",
          points: 2,
        },
      ],
    },
  ],
};
