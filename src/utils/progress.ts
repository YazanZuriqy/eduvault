import type { QuizDoc, SessionDoc } from "@/types";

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
