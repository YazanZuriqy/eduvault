import type { QuizAttemptDoc, QuizDoc, QuizSolutionViewDoc, SessionDoc } from "@/types";

export type SessionWithId = SessionDoc & { id: string };

export interface StudentProgressSummary {
  totalSessions: number;
  watchedCount: number;
  completedCount: number;
  quizPassedCount: number;
  quizzesLinkedCount: number;
  remainingCount: number;
  progressPct: number;
  watchPct: number;
  averageQuizScore: number | null;
}

export type SessionVisualStatus = "completed" | "watched_needs_quiz" | "unwatched";

export const buildQuizSessionSet = (quizzes?: QuizDoc[]): Set<string> => {
  const set = new Set<string>();
  if (!quizzes) return set;

  quizzes.forEach((quiz) => {
    if (quiz.status === "draft") return;
    if (quiz.sessionId) set.add(quiz.sessionId);
    quiz.sessionIds?.forEach((id) => {
      if (id) set.add(id);
    });
    if (quiz.studentSessionMap) {
      Object.values(quiz.studentSessionMap).forEach((id) => {
        if (id) set.add(id);
      });
    }
  });

  return set;
};

export const getSessionCredit = (session: SessionWithId, quizSessionIds?: Set<string>): number => {
  const hasLinkedQuiz = quizSessionIds ? quizSessionIds.has(session.id) : false;

  if (session.quizPassed) return 1;

  if (hasLinkedQuiz) {
    // حصة مرتبطة باختبار: مشاهدة الفيديو تمنح 50% من إنجاز الحصة، واجتياز الاختبار يكملها إلى 100%.
    return session.watchedAt ? 0.5 : 0;
  }

  // حصة فيديو بدون اختبار مرتبط: مشاهدتها أو تأكيد إتمامها يحسبها مكتملة 100%.
  return session.completedAt || session.watchedAt ? 1 : 0;
};

export const getSessionVisualStatus = (
  session: SessionWithId,
  quizSessionIds?: Set<string>,
): SessionVisualStatus => {
  const hasLinkedQuiz = quizSessionIds ? quizSessionIds.has(session.id) : false;

  if (session.quizPassed) return "completed";
  if (hasLinkedQuiz) {
    return session.watchedAt ? "watched_needs_quiz" : "unwatched";
  }
  return session.completedAt || session.watchedAt ? "completed" : "unwatched";
};

export const computeStudentProgress = (
  sessions: SessionWithId[],
  quizzes?: QuizDoc[],
): StudentProgressSummary => {
  const totalSessions = sessions.length;
  if (totalSessions === 0) {
    return {
      totalSessions: 0,
      watchedCount: 0,
      completedCount: 0,
      quizPassedCount: 0,
      quizzesLinkedCount: 0,
      remainingCount: 0,
      progressPct: 0,
      watchPct: 0,
      averageQuizScore: null,
    };
  }

  const quizSessionIds = quizzes ? buildQuizSessionSet(quizzes) : undefined;

  let totalCredits = 0;
  let watchedCount = 0;
  let completedCount = 0;
  let quizPassedCount = 0;
  let quizzesLinkedCount = 0;
  const scores: number[] = [];

  sessions.forEach((session) => {
    const hasQuiz = quizSessionIds ? quizSessionIds.has(session.id) : false;
    if (hasQuiz) quizzesLinkedCount += 1;

    const isWatched = Boolean(session.watchedAt || session.completedAt || session.quizPassed);
    if (isWatched) watchedCount += 1;
    if (session.quizPassed) quizPassedCount += 1;

    const credit = getSessionCredit(session, quizSessionIds);
    totalCredits += credit;
    if (credit >= 1) completedCount += 1;

    if (typeof session.quizScore === "number" && Number.isFinite(session.quizScore)) {
      scores.push(session.quizScore);
    }
  });

  const progressPct = Math.round((totalCredits / totalSessions) * 100);
  const watchPct = Math.round((watchedCount / totalSessions) * 100);
  const averageQuizScore =
    scores.length > 0 ? Math.round(scores.reduce((sum, val) => sum + val, 0) / scores.length) : null;

  return {
    totalSessions,
    watchedCount,
    completedCount,
    quizPassedCount,
    quizzesLinkedCount,
    remainingCount: Math.max(0, totalSessions - completedCount),
    progressPct,
    watchPct,
    averageQuizScore,
  };
};

// =========================================================================
// SEPARATE QUIZ PROGRESS & DETAILED ANALYTICS SUMMARY
// =========================================================================
export type QuizAttemptWithId = QuizAttemptDoc & { id: string };
export type QuizSolutionViewWithId = QuizSolutionViewDoc & { id: string };
export type QuizWithId = QuizDoc & { id: string };

export interface PerQuizMonitorSummary {
  quizId: string;
  title: string;
  type: "daily" | "comprehensive";
  passThreshold: number;
  attemptsCount: number;
  bestScore: number | null;
  latestScore: number | null;
  firstScore: number | null;
  passed: boolean;
  attempts: QuizAttemptWithId[];
  latestAttempt: QuizAttemptWithId | null;
  wrongCountLatest: number;
  solutionOpenCount: number;
  solutionFirstOpenedAt: number | null;
  solutionLastOpenedAt: number | null;
  curriculumLabel?: string;
}

export interface QuizAnalyticsSummary {
  totalQuizzes: number;
  attemptedQuizzesCount: number;
  passedQuizzesCount: number;
  needsImprovementCount: number;
  unattemptedCount: number;
  // نسبة إنجاز الاختبارات المستقلة عن نسبة إنجاز الحصص (0..100).
  quizProgressPct: number;
  averageBestScore: number | null;
  totalAttempts: number;
  totalModelSolutionOpens: number;
  quizzesWithSolutionOpened: number;
  perQuiz: PerQuizMonitorSummary[];
  // سلسلة المحاولات مرتّبة زمنياً لرسم منحنى تطور العلامات.
  trendPoints: {
    attemptId: string;
    quizTitle: string;
    attemptNumber: number;
    scorePercent: number;
    passed: boolean;
    submittedAt: number;
  }[];
}

export const computeQuizAnalyticsSummary = (
  assignedQuizzes: QuizWithId[],
  attempts: QuizAttemptWithId[],
  solutionViews: QuizSolutionViewWithId[],
): QuizAnalyticsSummary => {
  const publishedAssigned = assignedQuizzes.filter((q) => q.status !== "draft");
  const viewsByQuiz = new Map<string, QuizSolutionViewWithId>();
  solutionViews.forEach((v) => {
    if (v.quizId) viewsByQuiz.set(v.quizId, v);
  });

  const attemptsByQuiz = new Map<string, QuizAttemptWithId[]>();
  attempts.forEach((att) => {
    const list = attemptsByQuiz.get(att.quizId) ?? [];
    list.push(att);
    attemptsByQuiz.set(att.quizId, list);
  });

  // Sort each quiz's attempts chronologically (oldest -> newest)
  attemptsByQuiz.forEach((list) => {
    list.sort((a, b) => a.submittedAt - b.submittedAt || a.attemptNumber - b.attemptNumber);
  });

  // Collect union of all assigned quizzes + any quizIds present in attempts (critical for Parent Portal where quizzes collection isn't queried)
  const quizOrderIds: string[] = [];
  const quizMetaMap = new Map<string, QuizWithId>();
  publishedAssigned.forEach((q) => {
    quizMetaMap.set(q.id, q);
    quizOrderIds.push(q.id);
  });
  attemptsByQuiz.forEach((_list, qId) => {
    if (!quizMetaMap.has(qId)) {
      quizOrderIds.push(qId);
    }
  });

  const perQuiz: PerQuizMonitorSummary[] = quizOrderIds.map((qId) => {
    const meta = quizMetaMap.get(qId);
    const list = attemptsByQuiz.get(qId) ?? [];
    const view = viewsByQuiz.get(qId);
    const first = list[0] ?? null;
    const latest = list[list.length - 1] ?? null;
    const bestScore = list.length > 0 ? Math.max(...list.map((a) => a.scorePercent)) : null;
    const passed = list.some((a) => a.passed);
    const title = meta?.title || latest?.quizTitle || "اختبار مكلّف";
    const passThreshold = meta?.passThreshold ?? latest?.passThreshold ?? 80;
    const curriculumParts = meta?.curriculum
      ? [meta.curriculum.track === "foundation" ? "التأسيس" : meta.curriculum.term, meta.curriculum.unit, meta.curriculum.lesson].filter(Boolean)
      : [];

    return {
      quizId: qId,
      title,
      type: meta?.type ?? "daily",
      passThreshold,
      attemptsCount: list.length,
      bestScore,
      latestScore: latest ? latest.scorePercent : null,
      firstScore: first ? first.scorePercent : null,
      passed,
      attempts: list,
      latestAttempt: latest,
      wrongCountLatest: latest ? latest.wrongQuestionIndices.length : 0,
      solutionOpenCount: view?.openCount ?? 0,
      solutionFirstOpenedAt: view?.firstOpenedAt ?? null,
      solutionLastOpenedAt: view?.lastOpenedAt ?? null,
      ...(curriculumParts.length > 0 ? { curriculumLabel: curriculumParts.join(" › ") } : {}),
    };
  });

  const totalQuizzes = perQuiz.length;
  const passedQuizzesCount = perQuiz.filter((q) => q.passed).length;
  const attemptedQuizzesCount = perQuiz.filter((q) => q.attemptsCount > 0).length;
  const needsImprovementCount = perQuiz.filter((q) => q.attemptsCount > 0 && !q.passed).length;
  const unattemptedCount = Math.max(0, totalQuizzes - attemptedQuizzesCount);

  const quizProgressPct =
    totalQuizzes > 0 ? Math.round((passedQuizzesCount / totalQuizzes) * 100) : 0;

  const bestScores = perQuiz.map((q) => q.bestScore).filter((s): s is number => s !== null);
  const averageBestScore =
    bestScores.length > 0
      ? Math.round(bestScores.reduce((sum, v) => sum + v, 0) / bestScores.length)
      : null;

  const totalAttempts = attempts.length;
  const totalModelSolutionOpens = solutionViews.reduce((sum, v) => sum + (v.openCount || 0), 0);
  const quizzesWithSolutionOpened = solutionViews.filter((v) => (v.openCount || 0) > 0).length;

  const trendPoints = [...attempts]
    .sort((a, b) => a.submittedAt - b.submittedAt)
    .map((a) => ({
      attemptId: a.id,
      quizTitle: quizMetaMap.get(a.quizId)?.title || a.quizTitle || "اختبار",
      attemptNumber: a.attemptNumber,
      scorePercent: a.scorePercent,
      passed: a.passed,
      submittedAt: a.submittedAt,
    }));

  return {
    totalQuizzes,
    attemptedQuizzesCount,
    passedQuizzesCount,
    needsImprovementCount,
    unattemptedCount,
    quizProgressPct,
    averageBestScore,
    totalAttempts,
    totalModelSolutionOpens,
    quizzesWithSolutionOpened,
    perQuiz,
    trendPoints,
  };
};
