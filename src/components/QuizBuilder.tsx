"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { addDoc, collection, deleteDoc, deleteField, doc, onSnapshot, updateDoc } from "firebase/firestore";
import { getFirebaseDb } from "@/utils/firebase";
import { formatArabicDate, formatSessionDate } from "@/utils/dates";
import { normalizeDriveImageUrl } from "@/utils/media";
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
  assignedStudentId,
  initialGroupId,
  initialEditQuizId,
}: QuizBuilderProps) => {
  const [questions, setQuestions] = useState<QuestionDraft[]>([createEmptyQuestion()]);
  const [quizType, setQuizType] = useState<"daily" | "comprehensive">("daily");
  const [track, setTrack] = useState<"foundation" | "term">("term");
  const [term, setTerm] = useState("الفصل الأول");
  const [unit, setUnit] = useState("");
  const [lesson, setLesson] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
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
  const [previewOverride, setPreviewOverride] = useState<{
    title: string;
    description?: string;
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

  const loadQuizIntoEditor = (quiz: QuizWithId, asDuplicate = false) => {
    setEditingQuizId(asDuplicate ? null : quiz.id);
    setEditingCreatedAt(asDuplicate ? null : quiz.createdAt ?? null);
    setTitle(asDuplicate ? `${quiz.title || "اختبار"} (نسخة)` : quiz.title ?? "");
    setDescription(quiz.description ?? "");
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
        ({ question, options, correctAnswer, questionMedia, optionMedia, points }) => {
          const cleanQuestionMedia = (questionMedia ?? [])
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

      <div className="curriculum-grid">
        <label className="field">
          <span>المسار</span>
          <select value={track} onChange={(event) => setTrack(event.target.value as "foundation" | "term")}>
            <option value="foundation">التأسيس</option>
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
