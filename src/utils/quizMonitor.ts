import { addDoc, collection, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from "firebase/firestore";
import { getFirebaseDb } from "@/utils/firebase";
import type { QuizAttemptDoc, QuizQuestionAttemptResult, QuizSolutionViewDoc } from "@/types";

export interface RecordQuizAttemptInput {
  studentId: string;
  quizId: string;
  quizTitle?: string;
  sessionId?: string;
  scorePercent: number;
  earnedPoints: number;
  totalPoints: number;
  passed: boolean;
  passThreshold?: number;
  questionResults: QuizQuestionAttemptResult[];
  securityViolationsCount?: number;
  securityEvents?: string[];
}

// يوثّق محاولة الطالب بشكل دائم وغير قابل للتعديل في مجموعة quizAttempts مع حساب رقم المحاولة تلقائيًا.
export const recordQuizAttempt = async (input: RecordQuizAttemptInput): Promise<QuizAttemptDoc> => {
  const db = getFirebaseDb();

  let existingCount = 0;
  try {
    const existingSnap = await getDocs(
      query(
        collection(db, "quizAttempts"),
        where("studentId", "==", input.studentId),
        where("quizId", "==", input.quizId),
      ),
    );
    existingCount = existingSnap.size;
  } catch {
    existingCount = 0;
  }

  const wrongQuestionIndices = input.questionResults
    .filter((r) => !r.isCorrect)
    .map((r) => r.questionIndex);

  const sanitizedResults: QuizQuestionAttemptResult[] = input.questionResults.map((r) => ({
    questionIndex: r.questionIndex,
    question: r.question.slice(0, 600),
    chosenAnswer: r.chosenAnswer.slice(0, 400),
    correctAnswer: r.correctAnswer.slice(0, 400),
    isCorrect: r.isCorrect,
    points: r.points,
    earnedPoints: r.earnedPoints,
    ...(r.explanation?.trim() ? { explanation: r.explanation.trim().slice(0, 800) } : {}),
  }));

  const payload: Omit<QuizAttemptDoc, "id"> = {
    studentId: input.studentId,
    quizId: input.quizId,
    ...(input.quizTitle?.trim() ? { quizTitle: input.quizTitle.trim().slice(0, 300) } : {}),
    ...(input.sessionId ? { sessionId: input.sessionId } : {}),
    attemptNumber: existingCount + 1,
    scorePercent: Math.max(0, Math.min(100, Math.round(input.scorePercent))),
    earnedPoints: input.earnedPoints,
    totalPoints: input.totalPoints,
    passed: input.passed,
    ...(typeof input.passThreshold === "number" ? { passThreshold: input.passThreshold } : {}),
    wrongQuestionIndices,
    questionResults: sanitizedResults,
    submittedAt: Date.now(),
    ...(typeof input.securityViolationsCount === "number"
      ? { securityViolationsCount: Math.max(0, Math.min(500, Math.round(input.securityViolationsCount))) }
      : {}),
    ...(Array.isArray(input.securityEvents) && input.securityEvents.length > 0
      ? { securityEvents: input.securityEvents.slice(0, 50).map((e) => String(e).slice(0, 160)) }
      : {}),
  };

  const ref = await addDoc(collection(db, "quizAttempts"), payload);
  return { ...payload, id: ref.id };
};

// يسجّل فتح الطالب للحل النموذجي بعد إنهاء الاختبار ويزيد عدّاد الفتح بمقدار 1 مع حفظ الطوابع الزمنية.
export const recordQuizSolutionOpen = async (
  studentId: string,
  quizId: string,
  quizTitle?: string,
): Promise<QuizSolutionViewDoc | null> => {
  if (!studentId || !quizId) return null;
  const db = getFirebaseDb();
  const viewId = `${studentId}_${quizId}`;
  const ref = doc(db, "quizSolutionViews", viewId);
  const now = Date.now();

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const created: Omit<QuizSolutionViewDoc, "id"> = {
        studentId,
        quizId,
        ...(quizTitle?.trim() ? { quizTitle: quizTitle.trim().slice(0, 300) } : {}),
        openCount: 1,
        firstOpenedAt: now,
        lastOpenedAt: now,
        openedTimestamps: [now],
      };
      await setDoc(ref, created);
      return { ...created, id: viewId };
    }

    const prev = snap.data() as QuizSolutionViewDoc;
    const prevTimestamps = Array.isArray(prev.openedTimestamps) ? prev.openedTimestamps : [];
    const nextTimestamps = [...prevTimestamps.slice(-49), now];
    const nextOpenCount = (typeof prev.openCount === "number" ? prev.openCount : 0) + 1;

    const updated: Omit<QuizSolutionViewDoc, "id"> = {
      studentId: prev.studentId,
      quizId: prev.quizId,
      ...(quizTitle?.trim() || prev.quizTitle
        ? { quizTitle: (quizTitle?.trim() || prev.quizTitle || "").slice(0, 300) }
        : {}),
      openCount: nextOpenCount,
      firstOpenedAt: prev.firstOpenedAt || now,
      lastOpenedAt: Math.max(now, prev.lastOpenedAt || 0),
      openedTimestamps: nextTimestamps,
    };

    await updateDoc(ref, updated);
    return { ...updated, id: viewId };
  } catch {
    return null;
  }
};
