"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { addDoc, collection, deleteDoc, deleteField, doc, onSnapshot, updateDoc, writeBatch } from "firebase/firestore";
import { getFirebaseDb } from "@/utils/firebase";
import { formatArabicDate, formatSessionDate } from "@/utils/dates";
import { normalizeDriveImageUrl } from "@/utils/media";
import {
  FOUNDATION_LABEL,
  SAMPLE_QUIZ_PACK_JSON,
  TERM_1_LABEL,
  TERM_2_LABEL,
  findTemplateForGrade,
  getUnitsForSelection,
  parseQuizImportJson,
  serializeQuizForExport,
  type CurriculumTemplateWithId,
  type NormalizedImportedQuiz,
} from "@/utils/curriculum";
import {
  IconAlert,
  IconCalendar,
  IconCheckCircle,
  IconCopy,
  IconEdit,
  IconEye,
  IconLayers,
  IconPlus,
  IconSearch,
  IconTrash,
  IconTrendingUp,
} from "@/components/Icons";
import MathInlineField from "@/components/MathInlineField";
import MathVisualStudio from "@/components/MathVisualStudio";
import QuizPreviewModal from "@/components/QuizPreviewModal";
import type { GroupWithId } from "@/components/GroupManager";
import type { QuizDoc, QuizMedia, QuizQuestion, UserDoc } from "@/types";

interface SessionOption {
  id: string;
  videoTitle: string;
  studentId: string;
  sessionDate?: string;
  createdAt: number;
  batchId?: string;
  groupId?: string;
}

interface QuizBuilderProps {
  sessions: SessionOption[];
  students: UserDoc[];
  groups?: GroupWithId[];
  curriculumTemplates?: CurriculumTemplateWithId[];
  assignedStudentId?: string;
  initialGroupId?: string;
  initialEditQuizId?: string;
}

interface QuestionDraft extends QuizQuestion {
  key: string;
}

type QuizWithId = QuizDoc & { id: string };

const createEmptyQuestion = (): QuestionDraft => ({
  key: crypto.randomUUID(),
  question: "",
  options: ["", "", "", ""],
  correctAnswer: "",
  points: 1,
});

const cloneQuestion = (source: QuestionDraft): QuestionDraft => ({
  key: crypto.randomUUID(),
  question: source.question,
  options: [...source.options],
  correctAnswer: source.correctAnswer,
  points: source.points ?? 1,
  ...(source.explanation ? { explanation: source.explanation } : {}),
  ...(source.explanationMedia ? { explanationMedia: source.explanationMedia.map((m) => ({ ...m })) } : {}),
  ...(source.questionMedia ? { questionMedia: source.questionMedia.map((m) => ({ ...m })) } : {}),
  ...(source.optionMedia
    ? {
        optionMedia: Object.fromEntries(
          Object.entries(source.optionMedia).map(([k, list]) => [k, list.map((m) => ({ ...m }))]),
        ),
      }
    : {}),
});

const isQuestionReady = (item: QuestionDraft): boolean => {
  const nonEmptyOptions = item.options.filter((opt) => opt.trim().length > 0);
  return (
    item.question.trim().length > 0 &&
    nonEmptyOptions.length >= 2 &&
    item.options.every((opt) => opt.trim().length > 0) &&
    item.correctAnswer.trim().length > 0 &&
    item.options.includes(item.correctAnswer)
  );
};

const QuizBuilder = ({
  sessions,
  students,
  groups = [],
  curriculumTemplates = [],
  assignedStudentId,
  initialGroupId,
  initialEditQuizId,
}: QuizBuilderProps) => {
  const [questions, setQuestions] = useState<QuestionDraft[]>([createEmptyQuestion()]);
  const [quizType, setQuizType] = useState<"daily" | "comprehensive">("daily");
  const [gradeLevel, setGradeLevel] = useState(curriculumTemplates[0]?.name ?? "");
  const [useManualCurriculum, setUseManualCurriculum] = useState(false);
  const [track, setTrack] = useState<"foundation" | "term">("term");
  const [term, setTerm] = useState("الفصل الأول");
  const [unit, setUnit] = useState("");
  const [lesson, setLesson] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [modelSolution, setModelSolution] = useState("");
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>(assignedStudentId ? [assignedStudentId] : []);
  const [studentSessionMap, setStudentSessionMap] = useState<Record<string, string>>({});
  const [passThreshold, setPassThreshold] = useState(80);
  const [shuffleOptions, setShuffleOptions] = useState(false);
  const [shuffleQuestions, setShuffleQuestions] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorFeedback, setErrorFeedback] = useState<string | null>(null);
  const [editingQuizId, setEditingQuizId] = useState<string | null>(null);
  const [editingCreatedAt, setEditingCreatedAt] = useState<number | null>(null);
  const [allQuizzes, setAllQuizzes] = useState<QuizWithId[]>([]);
  const [libraryTab, setLibraryTab] = useState<"published" | "draft">("published");
  const [librarySearch, setLibrarySearch] = useState("");
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isTopStudioOpen, setIsTopStudioOpen] = useState(false);
  const [studioTargetIdx, setStudioTargetIdx] = useState(0);
  const [isJsonDrawerOpen, setIsJsonDrawerOpen] = useState(false);
  const [importJsonText, setImportJsonText] = useState("");
  const [importParsedQuizzes, setImportParsedQuizzes] = useState<NormalizedImportedQuiz[]>([]);
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [isImportingJson, setIsImportingJson] = useState(false);
  const [previewOverride, setPreviewOverride] = useState<{
    title: string;
    description?: string;
    modelSolution?: string;
    passThreshold?: number;
    questions: QuizQuestion[];
  } | null>(null);
  const loadedInitialIdRef = useRef<string | null>(null);
  const loadedGroupIdRef = useRef<string | null>(null);

  const selectGroupMembers = (group: GroupWithId) => {
    const validIds = group.studentIds.filter((uid) => students.some((s) => s.uid === uid));
    setSelectedStudentIds((prev) => [...new Set([...prev, ...validIds])]);
  };

  useEffect(() => {
    if (!initialGroupId || groups.length === 0) return;
    if (loadedGroupIdRef.current === initialGroupId) return;
    const found = groups.find((g) => g.id === initialGroupId);
    if (found) {
      loadedGroupIdRef.current = initialGroupId;
      selectGroupMembers(found);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialGroupId, groups]);

  const sharedLectureOptions = useMemo(() => {
    const map = new Map<string, { key: string; label: string; batchId?: string; title: string }>();
    sessions.forEach((s) => {
      if (!selectedStudentIds.includes(s.studentId)) return;
      const key = s.batchId ? `batch:${s.batchId}` : `title:${s.videoTitle.trim()}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          label: `${s.videoTitle} (${formatSessionDate(s)})`,
          batchId: s.batchId,
          title: s.videoTitle.trim(),
        });
      }
    });
    return [...map.values()];
  }, [sessions, selectedStudentIds]);

  const handleAutoMatchLecture = (optionKey: string) => {
    if (!optionKey) return;
    const picked = sharedLectureOptions.find((o) => o.key === optionKey);
    if (!picked) return;

    setStudentSessionMap((prev) => {
      const next = { ...prev };
      selectedStudentIds.forEach((uid) => {
        const studentSessions = sessions.filter((s) => s.studentId === uid);
        const matched =
          (picked.batchId ? studentSessions.find((s) => s.batchId === picked.batchId) : undefined) ??
          studentSessions.find((s) => s.videoTitle.trim() === picked.title);
        if (matched) next[uid] = matched.id;
      });
      return next;
    });
  };

  const activeStudentDriveFolderId =
    selectedStudentIds.length === 1
      ? students.find((student) => student.uid === selectedStudentIds[0])?.driveFolderId
      : undefined;

  useEffect(() => {
    const unsubscribe = onSnapshot(collection(getFirebaseDb(), "quizzes"), (snapshot) => {
      const loaded = snapshot.docs
        .map((entry) => ({ ...(entry.data() as QuizDoc), id: entry.id }))
        .sort((a, b) => (b.updatedAt ?? b.createdAt ?? 0) - (a.updatedAt ?? a.createdAt ?? 0));
      setAllQuizzes(loaded);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (assignedStudentId) {
      setSelectedStudentIds((prev) => (prev.includes(assignedStudentId) ? prev : [...prev, assignedStudentId]));
    }
  }, [assignedStudentId]);

  const activeQuizTemplate = useMemo(
    () => findTemplateForGrade(curriculumTemplates, gradeLevel) ?? curriculumTemplates[0] ?? null,
    [curriculumTemplates, gradeLevel],
  );
  const availableQuizUnits = useMemo(
    () => getUnitsForSelection(activeQuizTemplate, track, term),
    [activeQuizTemplate, track, term],
  );
  const availableQuizLessons = useMemo(() => {
    const found = availableQuizUnits.find((u) => u.title === unit);
    return found ? found.lessons : [];
  }, [availableQuizUnits, unit]);

  const handleParseImportText = (raw: string) => {
    setImportJsonText(raw);
    if (!raw.trim()) {
      setImportParsedQuizzes([]);
      setImportErrors([]);
      return;
    }
    const res = parseQuizImportJson(raw);
    setImportParsedQuizzes(res.quizzes);
    setImportErrors(res.errors);
  };

  const handleJsonFileUpload = async (file: File | null) => {
    if (!file) return;
    const text = await file.text();
    handleParseImportText(text);
  };

  const handleImportDraftsToFirestore = async () => {
    if (importParsedQuizzes.length === 0) return;
    setIsImportingJson(true);
    setErrorFeedback(null);
    setFeedback(null);
    try {
      const db = getFirebaseDb();
      const batch = writeBatch(db);
      const colRef = collection(db, "quizzes");
      const now = Date.now();

      importParsedQuizzes.forEach((item, idx) => {
        const ref = doc(colRef);
        batch.set(ref, {
          studentIds: [],
          sessionIds: [],
          studentSessionMap: {},
          draftStudentIds: [],
          title: item.title,
          ...(item.description ? { description: item.description } : {}),
          ...(item.modelSolution ? { modelSolution: item.modelSolution } : {}),
          ...(item.gradeLevel ? { gradeLevel: item.gradeLevel } : {}),
          type: item.type,
          status: "draft",
          ...(item.curriculum ? { curriculum: item.curriculum } : {}),
          createdAt: now + idx,
          updatedAt: now + idx,
          passThreshold: item.passThreshold,
          shuffleOptions: item.shuffleOptions,
          shuffleQuestions: item.shuffleQuestions,
          questions: item.questions,
        });
      });

      await batch.commit();
      const count = importParsedQuizzes.length;
      setImportJsonText("");
      setImportParsedQuizzes([]);
      setImportErrors([]);
      setLibraryTab("draft");
      setIsJsonDrawerOpen(false);
      setFeedback(
        `تم استيراد ${count} اختبار بنجاح إلى قسم «المسودات» بأمان تام (لا يراها أي طالب حتى تراجعها وتنشرها).`,
      );
    } catch {
      setErrorFeedback("تعذر استيراد ملف الاختبارات. تحقق من الاتصال وحاول مجددًا.");
    } finally {
      setIsImportingJson(false);
    }
  };

  const downloadJsonFile = (filename: string, data: unknown) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleExportCurrentQuizJson = () => {
    const exported = serializeQuizForExport({
      title: title.trim() || "اختبار EduVault",
      description: description.trim(),
      modelSolution: modelSolution.trim(),
      gradeLevel: gradeLevel || activeQuizTemplate?.name,
      type: quizType,
      curriculum: {
        track,
        ...(track === "term" ? { term: term.trim() || TERM_1_LABEL } : {}),
        ...(unit.trim() ? { unit: unit.trim() } : {}),
        ...(lesson.trim() ? { lesson: lesson.trim() } : {}),
      },
      passThreshold,
      shuffleOptions,
      shuffleQuestions,
      questions: questions.map(({ key: _k, ...rest }) => rest),
    });
    const safeName = (title.trim() || "eduvault-quiz").replace(/[\\/:*?"<>|]/g, "-");
    downloadJsonFile(`${safeName}.json`, exported);
  };

  const loadQuizIntoEditor = (quiz: QuizWithId, asDuplicate = false) => {
    setEditingQuizId(asDuplicate ? null : quiz.id);
    setEditingCreatedAt(asDuplicate ? null : quiz.createdAt ?? null);
    setTitle(asDuplicate ? `${quiz.title || "اختبار"} (نسخة)` : quiz.title ?? "");
    setDescription(quiz.description ?? "");
    setModelSolution(quiz.modelSolution ?? "");
    setGradeLevel(quiz.gradeLevel ?? curriculumTemplates[0]?.name ?? "");
    setQuizType(quiz.type ?? "daily");
    setTrack(quiz.curriculum?.track ?? "term");
    setTerm(quiz.curriculum?.term ?? "الفصل الأول");
    setUnit(quiz.curriculum?.unit ?? "");
    setLesson(quiz.curriculum?.lesson ?? "");

    const restoredStudents = quiz.draftStudentIds?.length
      ? quiz.draftStudentIds
      : quiz.studentIds ?? [];
    setSelectedStudentIds(restoredStudents);

    const restoredMap: Record<string, string> = {};
    if (quiz.studentSessionMap) {
      Object.assign(restoredMap, quiz.studentSessionMap);
    } else if (quiz.sessionIds?.length) {
      quiz.sessionIds.forEach((sessionId) => {
        const matched = sessions.find((s) => s.id === sessionId);
        if (matched) restoredMap[matched.studentId] = sessionId;
      });
    } else if (quiz.sessionId) {
      const matched = sessions.find((s) => s.id === quiz.sessionId);
      if (matched) restoredMap[matched.studentId] = matched.id;
    }
    setStudentSessionMap(restoredMap);

    setPassThreshold(quiz.passThreshold ?? 100);
    setShuffleOptions(quiz.shuffleOptions ?? false);
    setShuffleQuestions(quiz.shuffleQuestions ?? false);
    setQuestions(
      quiz.questions.length > 0
        ? quiz.questions.map((item) => ({
            ...item,
            key: crypto.randomUUID(),
            options: [...item.options],
            points: item.points ?? 1,
            ...(item.explanationMedia
              ? {
                  explanationMedia: item.explanationMedia.map((m) => ({
                    ...m,
                    url: normalizeDriveImageUrl(m.url),
                  })),
                }
              : {}),
            ...(item.questionMedia
              ? { questionMedia: item.questionMedia.map((m) => ({ ...m, url: normalizeDriveImageUrl(m.url) })) }
              : {}),
            ...(item.optionMedia
              ? {
                  optionMedia: Object.fromEntries(
                    Object.entries(item.optionMedia).map(([k, list]) => [
                      k,
                      list.map((m) => ({ ...m, url: normalizeDriveImageUrl(m.url) })),
                    ]),
                  ),
                }
              : {}),
          }))
        : [createEmptyQuestion()],
    );
    setErrorFeedback(null);
    setFeedback(
      asDuplicate
        ? "تم نسخ الاختبار إلى المحرر — عدّل ما تشاء ثم احفظ أو انشر."
        : "تم تحميل الاختبار للتحرير — عدّل ما تشاء ثم احفظ أو انشر.",
    );
  };

  useEffect(() => {
    if (!initialEditQuizId || allQuizzes.length === 0) return;
    if (loadedInitialIdRef.current === initialEditQuizId) return;
    const found = allQuizzes.find((q) => q.id === initialEditQuizId);
    if (found) {
      loadedInitialIdRef.current = initialEditQuizId;
      loadQuizIntoEditor(found, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialEditQuizId, allQuizzes]);

  const updateQuestion = (key: string, patch: Partial<QuestionDraft>) => {
    setQuestions((prev) => prev.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  };

  const handleAddQuestion = () => {
    setQuestions((prev) => [...prev, createEmptyQuestion()]);
  };

  const handleRemoveQuestion = (key: string) => {
    setQuestions((prev) => prev.filter((item) => item.key !== key));
  };

  const handleDuplicateQuestion = (key: string) => {
    setQuestions((prev) => {
      const index = prev.findIndex((item) => item.key === key);
      if (index === -1) return prev;
      const clone = cloneQuestion(prev[index]);
      return [...prev.slice(0, index + 1), clone, ...prev.slice(index + 1)];
    });
  };

  const handleMoveQuestion = (index: number, direction: -1 | 1) => {
    setQuestions((prev) => {
      const targetIndex = index + direction;
      if (targetIndex < 0 || targetIndex >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[targetIndex]] = [next[targetIndex], next[index]];
      return next;
    });
  };

  const handleAddOption = (key: string) => {
    const current = questions.find((item) => item.key === key);
    if (current) updateQuestion(key, { options: [...current.options, ""] });
  };

  const handleChangeOption = (key: string, optionIndex: number, nextValue: string) => {
    setQuestions((prev) =>
      prev.map((item) => {
        if (item.key !== key) return item;
        const previousValue = item.options[optionIndex];
        const nextOptions = [...item.options];
        nextOptions[optionIndex] = nextValue;
        // الحفاظ على تزامن الإجابة الصحيحة إذا عدّل المعلّم نص الخيار المحدد كإجابة صحيحة.
        const nextCorrect =
          previousValue && item.correctAnswer === previousValue ? nextValue : item.correctAnswer;
        return { ...item, options: nextOptions, correctAnswer: nextCorrect };
      }),
    );
  };

  const handleRemoveOption = (key: string, optionIndex: number) => {
    const current = questions.find((item) => item.key === key);
    if (!current || current.options.length <= 2) return;
    const removedOption = current.options[optionIndex];
    const nextOptions = current.options.filter((_, index) => index !== optionIndex);

    // إعادة فهرسة صور الخيارات بعد الحذف حتى لا ترتبط الصور بخيارات خاطئة.
    const nextOptionMedia: Record<string, QuizMedia[]> = {};
    if (current.optionMedia) {
      Object.entries(current.optionMedia).forEach(([rawIdx, mediaList]) => {
        const numericIdx = Number(rawIdx);
        if (Number.isNaN(numericIdx) || numericIdx === optionIndex) return;
        const shiftedIdx = numericIdx > optionIndex ? numericIdx - 1 : numericIdx;
        if (mediaList.length > 0) nextOptionMedia[String(shiftedIdx)] = mediaList;
      });
    }

    updateQuestion(key, {
      options: nextOptions,
      correctAnswer: current.correctAnswer === removedOption ? "" : current.correctAnswer,
      optionMedia: nextOptionMedia,
    });
  };

  const toggleStudent = (studentId: string, checked: boolean) => {
    setSelectedStudentIds((previous) =>
      checked ? (previous.includes(studentId) ? previous : [...previous, studentId]) : previous.filter((id) => id !== studentId),
    );
    if (!checked) {
      setStudentSessionMap((previous) => {
        const next = { ...previous };
        delete next[studentId];
        return next;
      });
    }
  };

  const resetForm = () => {
    setQuestions([createEmptyQuestion()]);
    setTitle("");
    setDescription("");
    setModelSolution("");
    setSelectedStudentIds([]);
    setStudentSessionMap({});
    setUnit("");
    setLesson("");
    setPassThreshold(80);
    setShuffleOptions(false);
    setShuffleQuestions(false);
    setEditingQuizId(null);
    setEditingCreatedAt(null);
  };

  const handleDeleteQuiz = async (quizId: string) => {
    if (!window.confirm("حذف هذا الاختبار نهائيًا؟")) return;
    await deleteDoc(doc(getFirebaseDb(), "quizzes", quizId));
    if (editingQuizId === quizId) resetForm();
  };

  const handleSave = async (status: "draft" | "published") => {
    setFeedback(null);
    setErrorFeedback(null);

    if (status === "published") {
      if (selectedStudentIds.length === 0) {
        setErrorFeedback("حدّد طالبًا واحدًا على الأقل لتكليفه بهذا الاختبار قبل النشر.");
        return;
      }

      if (quizType === "daily" && selectedStudentIds.some((studentId) => !studentSessionMap[studentId])) {
        setErrorFeedback("للاختبار اليومي، يرجى اختيار الحصة المرتبطة لكل طالب محدد قبل النشر.");
        return;
      }

      const firstInvalidIndex = questions.findIndex((item) => !isQuestionReady(item));
      if (firstInvalidIndex !== -1) {
        setErrorFeedback(
          `السؤال رقم ${firstInvalidIndex + 1} غير مكتمل: تأكد من كتابة نص السؤال وتعبئة كل الخيارات وتحديد الإجابة الصحيحة.`,
        );
        return;
      }
    }

    setIsSaving(true);

    try {
      const cleanedSessionMap: Record<string, string> = {};
      selectedStudentIds.forEach((studentId) => {
        const mapped = studentSessionMap[studentId];
        if (mapped) cleanedSessionMap[studentId] = mapped;
      });
      const sessionIds = Object.values(cleanedSessionMap);

      const cleanedQuestions: QuizQuestion[] = questions.map(
        ({ question, options, correctAnswer, questionMedia, optionMedia, points, explanation, explanationMedia }) => {
          const cleanQuestionMedia = (questionMedia ?? [])
            .map((m) => ({ ...m, url: normalizeDriveImageUrl(m.url) }))
            .filter((m) => Boolean(m.url));

          const cleanExplanationMedia = (explanationMedia ?? [])
            .map((m) => ({ ...m, url: normalizeDriveImageUrl(m.url) }))
            .filter((m) => Boolean(m.url));

          const cleanOptionMedia: Record<string, QuizMedia[]> = {};
          if (optionMedia) {
            Object.entries(optionMedia).forEach(([idxKey, list]) => {
              const cleanedList = (list ?? [])
                .map((m) => ({ ...m, url: normalizeDriveImageUrl(m.url) }))
                .filter((m) => Boolean(m.url));
              if (cleanedList.length > 0) cleanOptionMedia[idxKey] = cleanedList;
            });
          }

          return {
            question,
            options,
            correctAnswer,
            points: points ?? 1,
            ...(explanation?.trim() ? { explanation: explanation.trim() } : {}),
            ...(cleanExplanationMedia.length > 0 ? { explanationMedia: cleanExplanationMedia } : {}),
            ...(cleanQuestionMedia.length > 0 ? { questionMedia: cleanQuestionMedia } : {}),
            ...(Object.keys(cleanOptionMedia).length > 0 ? { optionMedia: cleanOptionMedia } : {}),
          };
        },
      );

      const now = Date.now();
      const quizPayload: Omit<QuizDoc, "quizId"> = {
        // في المسودة نُبقي studentIds و sessionIds فارغين ونخزّن الاختيارات في draftStudentIds
        // حتى لا تتصادم المسودات مع استعلامات الطلاب وقواعد Firestore الأمنية.
        studentIds: status === "published" ? selectedStudentIds : [],
        sessionIds: status === "published" ? sessionIds : [],
        studentSessionMap: cleanedSessionMap,
        ...(status === "draft" ? { draftStudentIds: selectedStudentIds } : { draftStudentIds: [] }),
        ...(title.trim() ? { title: title.trim() } : {}),
        ...(description.trim() ? { description: description.trim() } : {}),
        ...(modelSolution.trim() ? { modelSolution: modelSolution.trim() } : {}),
        ...(gradeLevel.trim() ? { gradeLevel: gradeLevel.trim() } : {}),
        type: quizType,
        status,
        curriculum: {
          track,
          ...(track === "term" ? { term: term.trim() || "الفصل الأول" } : {}),
          ...(unit.trim() ? { unit: unit.trim() } : {}),
          ...(lesson.trim() ? { lesson: lesson.trim() } : {}),
        },
        createdAt: editingCreatedAt ?? now,
        updatedAt: now,
        passThreshold,
        shuffleOptions,
        shuffleQuestions,
        questions: cleanedQuestions,
      };

      if (editingQuizId) {
        await updateDoc(doc(getFirebaseDb(), "quizzes", editingQuizId), {
          ...quizPayload,
          title: title.trim() ? title.trim() : deleteField(),
          description: description.trim() ? description.trim() : deleteField(),
          modelSolution: modelSolution.trim() ? modelSolution.trim() : deleteField(),
          gradeLevel: gradeLevel.trim() ? gradeLevel.trim() : deleteField(),
        });
      } else {
        const reference = await addDoc(collection(getFirebaseDb(), "quizzes"), quizPayload);
        if (status === "draft") {
          setEditingQuizId(reference.id);
          setEditingCreatedAt(now);
        }
      }

      if (status === "published") {
        resetForm();
        setFeedback("تم نشر الاختبار بنجاح وأصبح متاحًا للطلاب المكلّفين.");
      } else {
        setFeedback("تم حفظ المسودة بنجاح. يمكنك متابعة تحريرها من مكتبة الاختبارات أعلاه.");
      }
    } catch {
      setErrorFeedback("تعذر حفظ الاختبار. تحقق من الاتصال وحاول مرة أخرى.");
    } finally {
      setIsSaving(false);
    }
  };

  const publishedQuizzes = useMemo(
    () => allQuizzes.filter((q) => q.status !== "draft"),
    [allQuizzes],
  );
  const draftQuizzes = useMemo(
    () => allQuizzes.filter((q) => q.status === "draft"),
    [allQuizzes],
  );

  const visibleLibraryQuizzes = useMemo(() => {
    const source = libraryTab === "published" ? publishedQuizzes : draftQuizzes;
    const needle = librarySearch.trim().toLowerCase();
    if (!needle) return source;
    return source.filter(
      (q) =>
        (q.title ?? "").toLowerCase().includes(needle) ||
        (q.curriculum?.unit ?? "").toLowerCase().includes(needle) ||
        (q.curriculum?.lesson ?? "").toLowerCase().includes(needle),
    );
  }, [libraryTab, publishedQuizzes, draftQuizzes, librarySearch]);

  const totalPoints = questions.reduce((sum, item) => sum + (item.points ?? 1), 0);
  const readyCount = questions.filter(isQuestionReady).length;

  return (
    <div className="quiz-builder">
      {allQuizzes.length > 0 && (
        <section className="quiz-library-card" aria-label="مكتبة الاختبارات">
          <div className="quiz-library-header">
            <h3>مكتبة الاختبارات ({allQuizzes.length})</h3>
            <div className="segmented-control" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={libraryTab === "published"}
                className={libraryTab === "published" ? "segmented-btn active" : "segmented-btn"}
                onClick={() => setLibraryTab("published")}
              >
                <span>المنشورة ({publishedQuizzes.length})</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={libraryTab === "draft"}
                className={libraryTab === "draft" ? "segmented-btn active" : "segmented-btn"}
                onClick={() => setLibraryTab("draft")}
              >
                <span>المسودات ({draftQuizzes.length})</span>
              </button>
            </div>
          </div>

          <div className="search-input-wrap" style={{ marginBottom: 12 }}>
            <IconSearch size={15} className="search-input-icon" />
            <input
              type="search"
              value={librarySearch}
              onChange={(event) => setLibrarySearch(event.target.value)}
              placeholder="ابحث في الاختبارات بالعنوان أو الوحدة أو الدرس..."
              style={{
                background: "var(--surface)",
                border: "1px solid var(--border-strong)",
                borderRadius: "8px",
                padding: "9px 12px",
                paddingInlineStart: "36px",
                width: "100%",
              }}
            />
          </div>

          <ul className="student-list" style={{ maxHeight: 260, overflowY: "auto" }}>
            {visibleLibraryQuizzes.map((item) => {
              const assignedCount = item.draftStudentIds?.length || item.studentIds?.length || 0;
              return (
                <li key={item.id} className="list-row">
                  <div className="list-row-info">
                    <span className="student-name">{item.title || "اختبار بلا عنوان"}</span>
                    <span className={item.status === "draft" ? "status-pill badge-draft" : "status-pill badge-pass"}>
                      {item.status === "draft" ? "مسودة" : "منشور"}
                    </span>
                    <span className="student-email">
                      {item.type === "comprehensive" ? "شامل" : "يومي"} · {item.questions.length} سؤال ·{" "}
                      {assignedCount} طالب
                    </span>
                    {item.createdAt && (
                      <span className="date-chip">
                        <IconCalendar size={12} />
                        <span>{formatArabicDate(item.createdAt)}</span>
                      </span>
                    )}
                  </div>
                  <div className="list-row-actions">
                    <button
                      type="button"
                      className="btn-secondary btn-sm"
                      onClick={() => {
                        setPreviewOverride({
                          title: item.title || "اختبار بلا عنوان",
                          description: item.description,
                          modelSolution: item.modelSolution,
                          passThreshold: item.passThreshold,
                          questions: item.questions,
                        });
                        setIsPreviewOpen(true);
                      }}
                    >
                      <IconEye size={13} />
                      <span>معاينة</span>
                    </button>
                    <button
                      type="button"
                      className="btn-secondary btn-sm"
                      onClick={() => loadQuizIntoEditor(item, false)}
                    >
                      <IconEdit size={13} />
                      <span>تحرير</span>
                    </button>
                    <button
                      type="button"
                      className="btn-secondary btn-sm"
                      onClick={() => loadQuizIntoEditor(item, true)}
                    >
                      <IconCopy size={13} />
                      <span>نسخ</span>
                    </button>
                    <button
                      type="button"
                      className="btn-danger btn-sm"
                      onClick={() => void handleDeleteQuiz(item.id)}
                    >
                      <IconTrash size={13} />
                    </button>
                  </div>
                </li>
              );
            })}
            {visibleLibraryQuizzes.length === 0 && (
              <li className="empty-state">
                {libraryTab === "published" ? "لا توجد اختبارات منشورة مطابقة." : "لا توجد مسودات محفوظة."}
              </li>
            )}
          </ul>
        </section>
      )}

      {editingQuizId && (
        <div className="edit-mode-banner">
          <strong>أنت تحرّر اختبارًا محفوظًا حاليًا — يمكنك حفظه كمسودة أو تحديثه ونشره للطلاب.</strong>
          <button type="button" className="btn-secondary btn-sm" onClick={resetForm}>
            بدء اختبار جديد
          </button>
        </div>
      )}

      <div className="quiz-json-bar">
        <div className="quiz-json-bar-info">
          <strong>بنك الاختبارات المحلي (JSON)</strong>
          <span>استورد اختبارات جاهزة لدروس أو وحدات كاملة كمسودات آمنة، أو صدّر أي اختبار لحفظه على جهازك.</span>
        </div>
        <div className="form-actions-row">
          <button
            type="button"
            className={isJsonDrawerOpen ? "primary-button btn-sm" : "btn-secondary btn-sm"}
            onClick={() => setIsJsonDrawerOpen((prev) => !prev)}
          >
            <IconPlus size={14} />
            <span>{isJsonDrawerOpen ? "إغلاق نافذة الاستيراد" : "استيراد اختبارات من JSON"}</span>
          </button>
          <button type="button" className="btn-secondary btn-sm" onClick={handleExportCurrentQuizJson}>
            <span>تصدير الاختبار الحالي JSON</span>
          </button>
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={() => downloadJsonFile("eduvault-quiz-template.json", SAMPLE_QUIZ_PACK_JSON)}
          >
            <span>تحميل قالب JSON نموذجي</span>
          </button>
        </div>
      </div>

      {isJsonDrawerOpen && (
        <section className="quiz-json-drawer" aria-label="استيراد اختبارات محلية">
          <div className="form-grid-2">
            <label className="field">
              <span>اختر ملف JSON من جهازك (اختبار واحد أو حزمة وحدة كاملة)</span>
              <input
                type="file"
                accept=".json,application/json"
                onChange={(e) => void handleJsonFileUpload(e.target.files?.[0] ?? null)}
              />
            </label>
            <div className="quiz-hint" style={{ alignSelf: "end", paddingBottom: 6 }}>
              كل اختبار مستورد يُحفَظ تلقائياً كـ <strong>مسودة (Draft)</strong> غير مرئية للطلبة حتى تراجعه وتنشره
              بنفسك.
            </div>
          </div>

          <label className="field" style={{ marginTop: 10 }}>
            <span>أو الصق محتوى JSON مباشرة هنا</span>
            <textarea
              rows={5}
              dir="ltr"
              value={importJsonText}
              onChange={(e) => handleParseImportText(e.target.value)}
              placeholder='{"quizzes": [{"title": "اختبار الدرس 1...", "questions": [...]}]}'
              style={{
                fontFamily: "ui-monospace, Consolas, monospace",
                fontSize: "0.84rem",
                padding: "10px 12px",
                borderRadius: "8px",
                border: "1px solid var(--border-strong)",
                background: "var(--surface)",
              }}
            />
          </label>

          {importErrors.length > 0 && (
            <div className="auth-error" style={{ marginTop: 10 }}>
              {importErrors.map((err, i) => (
                <div key={i}>{err}</div>
              ))}
            </div>
          )}

          {importParsedQuizzes.length > 0 && (
            <div className="quiz-import-preview">
              <strong>جاهز للاستيراد إلى المسودات ({importParsedQuizzes.length} اختبار):</strong>
              <ul>
                {importParsedQuizzes.map((q, idx) => (
                  <li key={idx}>
                    <span>
                      <strong>{q.title}</strong> ({q.questions.length} سؤال ·{" "}
                      {q.type === "comprehensive" ? "شامل" : "يومي"})
                      {q.curriculum?.unit ? ` — ${q.curriculum.unit}` : ""}
                      {q.curriculum?.lesson ? ` / ${q.curriculum.lesson}` : ""}
                    </span>
                    <button
                      type="button"
                      className="btn-secondary btn-sm"
                      onClick={() => {
                        setPreviewOverride({
                          title: q.title,
                          description: q.description,
                          modelSolution: q.modelSolution,
                          passThreshold: q.passThreshold,
                          questions: q.questions,
                        });
                        setIsPreviewOpen(true);
                      }}
                    >
                      <IconEye size={13} />
                      <span>معاينة</span>
                    </button>
                  </li>
                ))}
              </ul>
              <div className="form-actions-row" style={{ marginTop: 10 }}>
                <button
                  type="button"
                  className="primary-button"
                  disabled={isImportingJson}
                  onClick={() => void handleImportDraftsToFirestore()}
                >
                  <IconCheckCircle size={15} />
                  <span>
                    {isImportingJson
                      ? "جارٍ الاستيراد..."
                      : `استيراد (${importParsedQuizzes.length}) اختبار كمسودات آمنة`}
                  </span>
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      <div className="quiz-type-tabs" aria-label="نوع الاختبار">
        <div className="segmented-control" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={quizType === "daily"}
            className={quizType === "daily" ? "segmented-btn active" : "segmented-btn"}
            onClick={() => setQuizType("daily")}
          >
            اختبار يومي (مرتبط بحصة)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={quizType === "comprehensive"}
            className={quizType === "comprehensive" ? "segmented-btn active" : "segmented-btn"}
            onClick={() => setQuizType("comprehensive")}
          >
            اختبار شامل (وحدة أو فصل)
          </button>
        </div>

        <span className="quiz-summary-stats">
          <span>الأسئلة الجاهزة: {readyCount} / {questions.length}</span>
          <span>مجموع الدرجات: {totalPoints}</span>
        </span>
      </div>

      <div className="form-grid-2">
        <label className="field">
          <span>{quizType === "comprehensive" ? "عنوان الاختبار الشامل" : "عنوان الاختبار اليومي"}</span>
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="مثال: اختبار الاقترانات المتشعّبة"
            dir="rtl"
            lang="ar"
            className="arabic-text-field"
          />
        </label>

        <label className="field">
          <span>تعليمات للطلاب قبل البدء (اختياري)</span>
          <input
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="مثال: راجع القوانين قبل الحل، يمكنك استخدام الورقة والقلم"
            dir="rtl"
            lang="ar"
            className="arabic-text-field"
          />
        </label>
      </div>

      <label className="field">
        <span>ملخص / ملاحظات الحل النموذجي العام (تظهر للطالب فقط بعد إنهاء الاختبار — اختياري)</span>
        <input
          value={modelSolution}
          onChange={(event) => setModelSolution(event.target.value)}
          placeholder="مثال: تذكّر قاعدة السلسلة عند اشتقاق الاقتران المركّب..."
          dir="rtl"
          lang="ar"
          className="arabic-text-field"
        />
      </label>

      <div className="curriculum-picker-box">
        <div className="card-header-row" style={{ marginBottom: 8 }}>
          <strong>ربط الاختبار بشجرة المنهاج</strong>
          <label className="checkbox-field">
            <input
              type="checkbox"
              checked={useManualCurriculum}
              onChange={(e) => setUseManualCurriculum(e.target.checked)}
            />
            <span>إدخال يدوي مخصص</span>
          </label>
        </div>

        {!useManualCurriculum && curriculumTemplates.length > 0 ? (
          <div className="curriculum-grid">
            <label className="field">
              <span>المرحلة / المادة</span>
              <select
                value={gradeLevel}
                onChange={(e) => {
                  setGradeLevel(e.target.value);
                  setUnit("");
                  setLesson("");
                }}
              >
                <option value="">اختر المرحلة...</option>
                {gradeLevel && !curriculumTemplates.some((t) => t.name === gradeLevel) && (
                  <option value={gradeLevel}>{gradeLevel}</option>
                )}
                {curriculumTemplates.map((tpl) => (
                  <option key={tpl.id} value={tpl.name}>
                    {tpl.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>المسار / الفصل</span>
              <select
                value={track === "foundation" ? "foundation" : term}
                onChange={(e) => {
                  if (e.target.value === "foundation") {
                    setTrack("foundation");
                  } else {
                    setTrack("term");
                    setTerm(e.target.value);
                  }
                  setUnit("");
                  setLesson("");
                }}
              >
                <option value="foundation">{FOUNDATION_LABEL}</option>
                <option value={TERM_1_LABEL}>{TERM_1_LABEL}</option>
                <option value={TERM_2_LABEL}>{TERM_2_LABEL}</option>
              </select>
            </label>
            <label className="field">
              <span>الوحدة</span>
              <select
                value={unit}
                onChange={(e) => {
                  setUnit(e.target.value);
                  setLesson("");
                }}
              >
                <option value="">اختر الوحدة...</option>
                {unit && !availableQuizUnits.some((u) => u.title === unit) && (
                  <option value={unit}>{unit}</option>
                )}
                {availableQuizUnits.map((u) => (
                  <option key={u.id} value={u.title}>
                    {u.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>الدرس {quizType === "comprehensive" ? "(اختياري للشامل)" : ""}</span>
              <select value={lesson} disabled={!unit} onChange={(e) => setLesson(e.target.value)}>
                <option value="">{quizType === "comprehensive" ? "كل دروس الوحدة" : "اختر الدرس..."}</option>
                {lesson && !availableQuizLessons.includes(lesson) && <option value={lesson}>{lesson}</option>}
                {availableQuizLessons.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
          </div>
        ) : (
          <div className="curriculum-grid">
            <label className="field">
              <span>المسار</span>
              <select value={track} onChange={(event) => setTrack(event.target.value as "foundation" | "term")}>
                <option value="foundation">{FOUNDATION_LABEL}</option>
                <option value="term">الفصول الدراسية</option>
              </select>
            </label>
            {track === "term" && (
              <label className="field">
                <span>الفصل</span>
                <input value={term} onChange={(event) => setTerm(event.target.value)} />
              </label>
            )}
            <label className="field">
              <span>الوحدة</span>
              <input
                value={unit}
                onChange={(event) => setUnit(event.target.value)}
                placeholder="الوحدة الأولى"
                dir="rtl"
                lang="ar"
                className="arabic-text-field"
              />
            </label>
            <label className="field">
              <span>الدرس</span>
              <input
                value={lesson}
                onChange={(event) => setLesson(event.target.value)}
                placeholder="اسم الدرس"
                dir="rtl"
                lang="ar"
                className="arabic-text-field"
              />
            </label>
          </div>
        )}
      </div>

      <div className="quiz-settings-grid">
        <label className="field">
          <span>نسبة النجاح المطلوبة %</span>
          <input
            type="number"
            min={1}
            max={100}
            value={passThreshold}
            onChange={(event) => setPassThreshold(Math.min(100, Math.max(1, Number(event.target.value) || 80)))}
            dir="ltr"
          />
        </label>
        <label className="checkbox-field">
          <input
            type="checkbox"
            checked={shuffleQuestions}
            onChange={(event) => setShuffleQuestions(event.target.checked)}
          />
          <span>ترتيب عشوائي للأسئلة لكل طالب</span>
        </label>
        <label className="checkbox-field">
          <input
            type="checkbox"
            checked={shuffleOptions}
            onChange={(event) => setShuffleOptions(event.target.checked)}
          />
          <span>ترتيب عشوائي للخيارات لكل طالب</span>
        </label>
      </div>

      <fieldset className="student-assignment">
        <legend>الطلاب المكلّفون ({selectedStudentIds.length} محدد)</legend>
        <p className="quiz-hint">
          {quizType === "daily"
            ? "حدّد الطلاب أو اختر مجموعة كاملة، ثم اربط كل طالب بحصته الخاصة (أو استخدم الربط التلقائي للحصة الجماعية)."
            : "حدّد الطلاب أو اختر مجموعة كاملة للاختبار الشامل. ربطه بحصة فيديو اختياري وسيظهر مباشرةً في قسم اختبارات الطالب."}
        </p>

        {groups.length > 0 && (
          <div className="form-actions-row">
            <span className="math-inline-label">تحديد سريع لمجموعة:</span>
            {groups.map((group) => (
              <button
                key={group.id}
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => selectGroupMembers(group)}
              >
                <IconLayers size={13} />
                <span>{group.name} ({group.studentIds.length})</span>
              </button>
            ))}
          </div>
        )}

        {selectedStudentIds.length > 1 && sharedLectureOptions.length > 0 && (
          <label className="field">
            <span>ربط تلقائي لنفس الحصة لجميع الطلاب المحددين</span>
            <select defaultValue="" onChange={(event) => handleAutoMatchLecture(event.target.value)}>
              <option value="">اختر حصة جماعية لربط كل طالب بنسخته منها تلقائيًا...</option>
              {sharedLectureOptions.map((item) => (
                <option key={item.key} value={item.key}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
        )}

        <div className="student-assignment-grid">
          {students.map((student) => {
            const studentSessions = sessions.filter((session) => session.studentId === student.uid);
            const isSelected = selectedStudentIds.includes(student.uid);

            return (
              <div
                key={student.uid}
                className={isSelected ? "student-assignment-row assigned" : "student-assignment-row"}
              >
                <label className="checkbox-field">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={(event) => toggleStudent(student.uid, event.target.checked)}
                  />
                  <span>
                    <strong>{student.displayName}</strong>
                    {student.gradeLevel ? ` · ${student.gradeLevel}` : ""}
                  </span>
                </label>

                {isSelected && studentSessions.length > 0 && (
                  <select
                    value={studentSessionMap[student.uid] ?? ""}
                    onChange={(event) =>
                      setStudentSessionMap((previous) => ({ ...previous, [student.uid]: event.target.value }))
                    }
                  >
                    <option value="">
                      {quizType === "daily" ? "اختر حصة هذا الطالب (مطلوب)" : "بدون ربط بحصة محددة (اختياري)"}
                    </option>
                    {studentSessions.map((session) => (
                      <option key={session.id} value={session.id}>
                        {session.videoTitle} ({formatSessionDate(session)})
                      </option>
                    ))}
                  </select>
                )}

                {isSelected && studentSessions.length === 0 && (
                  <span className="quiz-hint">
                    {quizType === "daily"
                      ? "لا توجد حصص لهذا الطالب بعد — أضف حصة أولاً أو حوّل الاختبار إلى شامل."
                      : "سيظهر في قسم اختبارات الطالب مباشرة."}
                  </span>
                )}
              </div>
            );
          })}
        </div>
        {students.length === 0 && <p className="empty-state">لا يوجد طلاب مسجّلون بعد.</p>}
      </fieldset>

      <section className="studio-launcher-banner" aria-label="استوديو الرسوم البيانية والهندسة">
        <div className="studio-launcher-top">
          <div>
            <h3>استوديو الرسوم البيانية والهندسة والرياضيات الشامل</h3>
            <p className="quiz-hint">
              اقترانات ومنحنيات متشعبة وتقارب ومماسات · المساحة تحت المنحنى ومجاميع ريمان · الحجوم الدورانية 3D · أشكال هندسية 2D ومجسمات 3D · جداول الإشارة والفترات والمتجهات والإحصاء.
            </p>
          </div>
          <button
            type="button"
            className={isTopStudioOpen ? "btn-secondary" : "btn-emerald"}
            onClick={() => setIsTopStudioOpen((prev) => !prev)}
          >
            <IconTrendingUp size={16} />
            <span>{isTopStudioOpen ? "إخفاء الاستوديو" : "فتح استوديو الرسوم والهندسة"}</span>
          </button>
        </div>

        {isTopStudioOpen && (
          <div style={{ marginTop: 14 }}>
            <div className="form-actions-row" style={{ marginBottom: 12 }}>
              <label className="field" style={{ minWidth: 220 }}>
                <span>إدراج الشكل الناتج مباشرةً في:</span>
                <select
                  value={Math.min(studioTargetIdx, Math.max(0, questions.length - 1))}
                  onChange={(event) => setStudioTargetIdx(Number(event.target.value))}
                >
                  {questions.map((_, idx) => (
                    <option key={idx} value={idx}>
                      سؤال {idx + 1}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <MathVisualStudio
              insertButtonLabel={`إدراج الشكل في سؤال ${Math.min(studioTargetIdx, Math.max(0, questions.length - 1)) + 1}`}
              onInsert={(url) => {
                const safeIdx = Math.min(studioTargetIdx, Math.max(0, questions.length - 1));
                const target = questions[safeIdx];
                if (!target) return;
                updateQuestion(target.key, {
                  questionMedia: [...(target.questionMedia ?? []), { url, kind: "graph" }],
                });
                setFeedback(`تم إدراج الشكل الرياضي في السؤال رقم ${safeIdx + 1} بنجاح.`);
              }}
            />
          </div>
        )}
      </section>

      <div className="quiz-question-stream">
        {questions.map((question, questionIndex) => {
          const ready = isQuestionReady(question);
          return (
            <article
              key={question.key}
              className={
                ready
                  ? "quiz-question-card quiz-question-card--ready"
                  : "quiz-question-card quiz-question-card--incomplete"
              }
            >
              <div className="quiz-question-card-header">
                <div className="session-card-title-row">
                  <span className="quiz-question-number">سؤال {questionIndex + 1}</span>
                  {ready ? (
                    <span className="status-pill badge-pass">
                      <IconCheckCircle size={12} />
                      <span>جاهز</span>
                    </span>
                  ) : (
                    <span className="status-pill badge-draft">
                      <IconAlert size={12} />
                      <span>بحاجة لإكمال</span>
                    </span>
                  )}
                </div>

                <div className="quiz-question-card-tools">
                  <label className="quiz-points-field">
                    <span>الدرجة</span>
                    <input
                      type="number"
                      min={1}
                      value={question.points ?? 1}
                      onChange={(event) =>
                        updateQuestion(question.key, { points: Math.max(1, Number(event.target.value) || 1) })
                      }
                      dir="ltr"
                    />
                  </label>
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    disabled={questionIndex === 0}
                    onClick={() => handleMoveQuestion(questionIndex, -1)}
                    title="نقل لأعلى"
                  >
                    أعلى
                  </button>
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    disabled={questionIndex === questions.length - 1}
                    onClick={() => handleMoveQuestion(questionIndex, 1)}
                    title="نقل لأسفل"
                  >
                    أسفل
                  </button>
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => handleDuplicateQuestion(question.key)}
                  >
                    <IconCopy size={13} />
                    <span>نسخ</span>
                  </button>
                  {questions.length > 1 && (
                    <button
                      type="button"
                      className="btn-danger btn-sm"
                      onClick={() => handleRemoveQuestion(question.key)}
                    >
                      <IconTrash size={13} />
                      <span>حذف</span>
                    </button>
                  )}
                </div>
              </div>

              <MathInlineField
                label="نص السؤال"
                value={question.question}
                onChange={(value) => updateQuestion(question.key, { question: value })}
                media={question.questionMedia ?? []}
                onAddMedia={(media) =>
                  updateQuestion(question.key, { questionMedia: [...(question.questionMedia ?? []), media] })
                }
                onRemoveMedia={(index) =>
                  updateQuestion(question.key, {
                    questionMedia: (question.questionMedia ?? []).filter((_, itemIndex) => itemIndex !== index),
                  })
                }
                placeholder="اكتب نص السؤال، أو استخدم زر المعادلات لإدراج رموز رياضية"
                driveFolderId={activeStudentDriveFolderId}
              />

              <div className="quiz-options">
                {question.options.map((option, optionIndex) => (
                  <div key={optionIndex} className="quiz-option-row">
                    <MathInlineField
                      label={`خيار ${optionIndex + 1}`}
                      value={option}
                      onChange={(value) => handleChangeOption(question.key, optionIndex, value)}
                      media={question.optionMedia?.[String(optionIndex)] ?? []}
                      onAddMedia={(media) => {
                        const optionMedia = { ...(question.optionMedia ?? {}) };
                        optionMedia[String(optionIndex)] = [...(optionMedia[String(optionIndex)] ?? []), media];
                        updateQuestion(question.key, { optionMedia });
                      }}
                      onRemoveMedia={(index) => {
                        const optionMedia = { ...(question.optionMedia ?? {}) };
                        optionMedia[String(optionIndex)] = (optionMedia[String(optionIndex)] ?? []).filter(
                          (_, itemIndex) => itemIndex !== index,
                        );
                        updateQuestion(question.key, { optionMedia });
                      }}
                      placeholder={`اكتب نص الخيار ${optionIndex + 1}`}
                      driveFolderId={activeStudentDriveFolderId}
                    />
                    <label
                      className={
                        Boolean(option.trim()) && question.correctAnswer === option
                          ? "role-option selected-option quiz-option-correct"
                          : "role-option quiz-option-correct"
                      }
                    >
                      <input
                        type="radio"
                        name={`correct-${question.key}`}
                        checked={Boolean(option.trim()) && question.correctAnswer === option}
                        disabled={!option.trim()}
                        onChange={() => updateQuestion(question.key, { correctAnswer: option })}
                      />
                      <span>إجابة صحيحة</span>
                    </label>
                    {question.options.length > 2 && (
                      <button
                        type="button"
                        className="btn-danger btn-sm"
                        style={{ marginTop: 26 }}
                        onClick={() => handleRemoveOption(question.key, optionIndex)}
                        aria-label="حذف الخيار"
                      >
                        <IconTrash size={13} />
                      </button>
                    )}
                  </div>
                ))}

                <div>
                  <button type="button" className="btn-secondary btn-sm" onClick={() => handleAddOption(question.key)}>
                    <IconPlus size={14} />
                    <span>خيار إضافي</span>
                  </button>
                </div>
              </div>

              <div style={{ marginTop: 10 }}>
                <MathInlineField
                  label="الحل النموذجي وخطوات الحل (معادلات / جداول / أشكال — يظهر للطالب بعد إنهاء الاختبار)"
                  value={question.explanation ?? ""}
                  onChange={(value) => updateQuestion(question.key, { explanation: value })}
                  media={question.explanationMedia ?? []}
                  onAddMedia={(media) =>
                    updateQuestion(question.key, {
                      explanationMedia: [...(question.explanationMedia ?? []), media],
                    })
                  }
                  onRemoveMedia={(index) =>
                    updateQuestion(question.key, {
                      explanationMedia: (question.explanationMedia ?? []).filter(
                        (_, itemIndex) => itemIndex !== index,
                      ),
                    })
                  }
                  placeholder="مثال: الخطوة 1: نشتق باستخدام قاعدة القوة $f'(x)=3x^2-2$ ..."
                  driveFolderId={activeStudentDriveFolderId}
                />
              </div>
            </article>
          );
        })}
      </div>

      <button type="button" className="quiz-tab quiz-tab-add" onClick={handleAddQuestion}>
        <IconPlus size={15} />
        <span>إضافة سؤال جديد</span>
      </button>

      {errorFeedback && <p className="auth-error">{errorFeedback}</p>}
      {feedback && <p className="form-feedback">{feedback}</p>}

      <div className="quiz-builder-actions">
        <div className="quiz-summary-stats">
          <span>إجمالي الأسئلة: {questions.length}</span>
          <span>مجموع الدرجات: {totalPoints}</span>
          <span>نسبة النجاح: {passThreshold}%</span>
        </div>

        <div className="form-actions-row">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              setPreviewOverride(null);
              setIsPreviewOpen(true);
            }}
          >
            <IconEye size={15} />
            <span>معاينة الاختبار</span>
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => void handleSave("draft")}
            disabled={isSaving}
          >
            {isSaving ? "جارٍ الحفظ..." : "حفظ كمسودة"}
          </button>
          <button
            type="button"
            className="primary-button"
            onClick={() => void handleSave("published")}
            disabled={isSaving}
          >
            {isSaving ? "جارٍ النشر..." : editingQuizId ? "تحديث ونشر الاختبار" : "نشر الاختبار للطلاب"}
          </button>
        </div>
      </div>

      {isPreviewOpen && (
        <QuizPreviewModal
          title={previewOverride?.title ?? title}
          description={previewOverride?.description ?? description}
          modelSolution={previewOverride?.modelSolution ?? modelSolution}
          passThreshold={previewOverride?.passThreshold ?? passThreshold}
          questions={previewOverride?.questions ?? questions}
          onClose={() => {
            setIsPreviewOpen(false);
            setPreviewOverride(null);
          }}
        />
      )}
    </div>
  );
};

export default QuizBuilder;
