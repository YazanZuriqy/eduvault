"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { collection, doc, getDoc, getDocs, limit, query, updateDoc, where } from "firebase/firestore";
import { getFirebaseDb } from "@/utils/firebase";
import { normalizeDriveImageUrl } from "@/utils/media";
import { recordQuizAttempt, recordQuizSolutionOpen } from "@/utils/quizMonitor";
import { useContentSecurityShield } from "@/utils/contentSecurity";
import { IconAlert, IconBook, IconCheckCircle, IconEye } from "@/components/Icons";
import MathText from "@/components/MathText";
import type { QuizDoc, QuizQuestionAttemptResult } from "@/types";

interface QuizModalProps {
  sessionId?: string;
  quizId?: string;
  studentId?: string;
  studentEmail?: string;
  studentPhone?: string;
  initialViewMode?: "take" | "solution";
  onClose: () => void;
}

interface QuizResult {
  earnedPoints: number;
  totalPoints: number;
  scorePercent: number;
  passed: boolean;
  perQuestionCorrect: boolean[];
  attemptNumber?: number;
  autoTerminatedBySecurity?: boolean;
}

const MAX_EXAM_STRIKES = 2;

interface ShuffledOptionEntry {
  option: string;
  originalIndex: number;
}

const shuffle = <T,>(items: T[]): T[] => {
  const array = [...items];
  for (let i = array.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
};

const QuizModal = ({
  sessionId,
  quizId,
  studentId,
  studentEmail,
  studentPhone,
  initialViewMode = "take",
  onClose,
}: QuizModalProps) => {
  const modalRef = useRef<HTMLDivElement | null>(null);
  const [quiz, setQuiz] = useState<(QuizDoc & { id: string }) | null>(null);
  const [answers, setAnswers] = useState<string[]>([]);
  const [result, setResult] = useState<QuizResult | null>(null);
  const [showModelSolution, setShowModelSolution] = useState(initialViewMode === "solution");
  const [solutionOpenCount, setSolutionOpenCount] = useState<number | null>(null);
  const [isOpeningSolution, setIsOpeningSolution] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [examStarted, setExamStarted] = useState(false);
  const [currentDisplayIdx, setCurrentDisplayIdx] = useState(0);
  const autoSubmittedRef = useRef(false);

  const isActiveExam = Boolean(quiz && !result && initialViewMode !== "solution" && examStarted);
  const shield = useContentSecurityShield({
    enabled: isActiveExam,
    mode: "exam",
    allowIframeFocus: false,
    blockCopy: true,
    detectSplitScreen: true,
  });

  useEffect(() => {
    let isCancelled = false;

    const loadQuiz = async () => {
      setIsLoading(true);
      setErrorMessage(null);
      const db = getFirebaseDb();

      try {
        let foundQuiz: (QuizDoc & { id: string }) | null = null;

        if (quizId) {
          const snap = await getDoc(doc(db, "quizzes", quizId));
          if (snap.exists()) {
            const candidate = snap.data() as QuizDoc;
            if (candidate.status !== "draft") foundQuiz = { ...candidate, id: snap.id };
          }
        } else if (sessionId) {
          // 1) البحث الآمن في اختبارات الطالب المنشورة ثم مطابقة الجلسة محليًا (متوافق مع قواعد Firestore الأمنية).
          if (studentId) {
            try {
              const studentQuizzesSnap = await getDocs(
                query(collection(db, "quizzes"), where("studentIds", "array-contains", studentId)),
              );
              const matchedDoc = studentQuizzesSnap.docs
                .map((d) => ({ ...(d.data() as QuizDoc), id: d.id }))
                .find(
                  (q) =>
                    q.status !== "draft" &&
                    (q.sessionIds?.includes(sessionId) ||
                      q.sessionId === sessionId ||
                      q.studentSessionMap?.[studentId] === sessionId),
                );
              if (matchedDoc) foundQuiz = matchedDoc;
            } catch {
              // لو فشلت القراءة بسبب مسودة قديمة تحوي studentIds ننتقل تلقائيًا للبحث المباشر بالجلسة.
            }
          }

          // 2) بديل احتياطي للاختبارات القديمة المرتبطة بحقل sessionId مباشرة.
          if (!foundQuiz) {
            try {
              const legacySnap = await getDocs(
                query(collection(db, "quizzes"), where("sessionId", "==", sessionId), limit(1)),
              );
              if (!legacySnap.empty) {
                const candidate = legacySnap.docs[0].data() as QuizDoc;
                if (candidate.status !== "draft") foundQuiz = { ...candidate, id: legacySnap.docs[0].id };
              }
            } catch {
              // تجاهل والسماح برسالة عدم وجود اختبار متاح.
            }
          }

          if (!foundQuiz) {
            try {
              const bySessionIdsSnap = await getDocs(
                query(collection(db, "quizzes"), where("sessionIds", "array-contains", sessionId), limit(1)),
              );
              if (!bySessionIdsSnap.empty) {
                const candidate = bySessionIdsSnap.docs[0].data() as QuizDoc;
                if (candidate.status !== "draft") {
                  foundQuiz = { ...candidate, id: bySessionIdsSnap.docs[0].id };
                }
              }
            } catch {
              // لا يوجد اختبار متاح لهذه الجلسة.
            }
          }
        }

        if (isCancelled) return;

        if (!foundQuiz) {
          setErrorMessage("لا يوجد اختبار منشور متاح لهذه الجلسة بعد.");
          return;
        }

        setQuiz(foundQuiz);
        setAnswers(new Array(foundQuiz.questions.length).fill(""));

        if (initialViewMode === "solution" && studentId) {
          const tracked = await recordQuizSolutionOpen(studentId, foundQuiz.id, foundQuiz.title);
          if (!isCancelled && tracked) {
            setSolutionOpenCount(tracked.openCount);
          }
        }
      } catch {
        if (!isCancelled) setErrorMessage("تعذر تحميل الاختبار حاليًا. حاول مرة أخرى.");
      } finally {
        if (!isCancelled) setIsLoading(false);
      }
    };

    void loadQuiz();
    return () => {
      isCancelled = true;
    };
  }, [sessionId, quizId, studentId, initialViewMode]);

  const questionOrder = useMemo(() => {
    if (!quiz) return [];
    const order = quiz.questions.map((_, index) => index);
    return quiz.shuffleQuestions ? shuffle(order) : order;
  }, [quiz]);

  const shuffledOptionsByQuestion = useMemo<ShuffledOptionEntry[][]>(() => {
    if (!quiz) return [];
    return quiz.questions.map((question) => {
      const entries: ShuffledOptionEntry[] = question.options.map((option, originalIndex) => ({
        option,
        originalIndex,
      }));
      return quiz.shuffleOptions ? shuffle(entries) : entries;
    });
  }, [quiz]);

  const handleSelect = (questionIndex: number, option: string) => {
    setAnswers((prev) => prev.map((value, index) => (index === questionIndex ? option : value)));
  };

  const handleSubmit = async (autoTerminatedBySecurity = false) => {
    if (!quiz || isSubmitting) return;

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const totalPoints = quiz.questions.reduce((sum, question) => sum + (question.points ?? 1), 0);
      const perQuestionCorrect = quiz.questions.map(
        (question, index) => answers[index] === question.correctAnswer,
      );
      const earnedPoints = quiz.questions.reduce(
        (sum, question, index) => sum + (perQuestionCorrect[index] ? question.points ?? 1 : 0),
        0,
      );
      const scorePercent = totalPoints > 0 ? Math.round((earnedPoints / totalPoints) * 100) : 0;
      const passed = !autoTerminatedBySecurity && scorePercent >= (quiz.passThreshold ?? 100);

      const envBadge = shield.isSecureNativeApp
        ? "البيئة: تطبيق EduVault الآمن (FLAG_SECURE)"
        : "البيئة: متصفح ويب خارجي";
      const baseEvents = shield.violationEvents.length > 0 || !shield.isSecureNativeApp
        ? [envBadge, ...shield.violationEvents]
        : [envBadge];
      const finalSecurityEvents = autoTerminatedBySecurity
        ? [...baseEvents, `تم إنهاء وتسليم الاختبار تلقائياً لتجاوز ${MAX_EXAM_STRIKES} مخالفات أمان`]
        : baseEvents;

      const questionResults: QuizQuestionAttemptResult[] = quiz.questions.map((question, index) => ({
        questionIndex: index,
        question: question.question,
        chosenAnswer: answers[index] || "",
        correctAnswer: question.correctAnswer,
        isCorrect: perQuestionCorrect[index],
        points: question.points ?? 1,
        earnedPoints: perQuestionCorrect[index] ? question.points ?? 1 : 0,
        ...(question.explanation ? { explanation: question.explanation } : {}),
      }));

      // توثيق المحاولة الكاملة مع سجل أمان الاختبار في مراقب الاختبارات (quizAttempts) دون أي تأثير على جلسات الطالب.
      let attemptNumber: number | undefined;
      if (studentId) {
        try {
          const recorded = await recordQuizAttempt({
            studentId,
            quizId: quiz.id,
            quizTitle: quiz.title,
            sessionId,
            scorePercent,
            earnedPoints,
            totalPoints,
            passed,
            passThreshold: quiz.passThreshold ?? 100,
            questionResults,
            securityViolationsCount: shield.violationCount,
            securityEvents: finalSecurityEvents,
          });
          attemptNumber = recorded.attemptNumber;
        } catch {
          // بديل احتياطي يضمن عدم فقدان المحاولة لو كانت قواعد الحقول الإضافية قيد التحديث.
          try {
            const fallbackRecorded = await recordQuizAttempt({
              studentId,
              quizId: quiz.id,
              quizTitle: quiz.title,
              sessionId,
              scorePercent,
              earnedPoints,
              totalPoints,
              passed,
              passThreshold: quiz.passThreshold ?? 100,
              questionResults,
            });
            attemptNumber = fallbackRecorded.attemptNumber;
          } catch {
            // عدم حجب عرض النتيجة للطالب.
          }
        }
      }
      await shield.exitFullscreen();

      if (sessionId) {
        const now = Date.now();
        const sessionRef = doc(getFirebaseDb(), "sessions", sessionId);
        if (passed) {
          try {
            await updateDoc(sessionRef, {
              quizPassed: true,
              quizScore: scorePercent,
              quizCompletedAt: now,
              completedAt: now,
            });
          } catch {
            await updateDoc(sessionRef, { quizPassed: true });
          }
        } else {
          try {
            await updateDoc(sessionRef, {
              quizScore: scorePercent,
              quizCompletedAt: now,
            });
          } catch {
            // تجاهل بهدوء إذا كانت القواعد لا تسمح بتسجيل درجة المحاولة غير المجتازة.
          }
        }
      }

      setResult({
        earnedPoints,
        totalPoints,
        scorePercent,
        passed,
        perQuestionCorrect,
        attemptNumber,
        autoTerminatedBySecurity,
      });
      setExamStarted(false);
      setShowModelSolution(false);
    } catch {
      setErrorMessage("تعذر حفظ نتيجة الاختبار. حاول مرة أخرى.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // الإنهاء والتسليم التلقائي الفوري عند بلوغ 3 مخالفات أمان أثناء الاختبار النشط
  useEffect(() => {
    if (!isActiveExam || result || autoSubmittedRef.current) return;
    if (shield.violationCount >= MAX_EXAM_STRIKES) {
      autoSubmittedRef.current = true;
      void handleSubmit(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isActiveExam, result, shield.violationCount]);

  const handleOpenModelSolution = async () => {
    if (!quiz) return;
    setShowModelSolution(true);
    if (!studentId) return;
    setIsOpeningSolution(true);
    try {
      const tracked = await recordQuizSolutionOpen(studentId, quiz.id, quiz.title);
      if (tracked) setSolutionOpenCount(tracked.openCount);
    } finally {
      setIsOpeningSolution(false);
    }
  };

  const handleRetry = () => {
    setResult(null);
    setShowModelSolution(false);
    setAnswers(quiz ? new Array(quiz.questions.length).fill("") : []);
    setCurrentDisplayIdx(0);
    setExamStarted(false);
    autoSubmittedRef.current = false;
    shield.resetViolations();
  };

  const handleStartSecuredExam = async () => {
    autoSubmittedRef.current = false;
    shield.resetViolations();
    setCurrentDisplayIdx(0);
    await shield.enterFullscreen(modalRef.current);
    setExamStarted(true);
  };

  const handleCloseModal = () => {
    void shield.exitFullscreen();
    onClose();
  };

  const answeredCount = answers.filter(Boolean).length;
  const totalQuestions = quiz?.questions.length ?? 0;
  const progressWidth = totalQuestions > 0 ? Math.round((answeredCount / totalQuestions) * 100) : 0;
  const totalPoints = quiz?.questions.reduce((sum, q) => sum + (q.points ?? 1), 0) ?? 0;

  const watermarkIdentity = [studentEmail, studentPhone].filter((v) => v && v !== "—").join(" · ") || studentId || "EduVault";

  return (
    <div
      className={isActiveExam ? "quiz-modal-backdrop no-print-protected" : "quiz-modal-backdrop"}
      role="dialog"
      aria-modal="true"
      aria-label="نافذة الاختبار"
    >
      <div
        ref={modalRef}
        className={isActiveExam ? "quiz-modal quiz-modal--secured" : "quiz-modal"}
        onContextMenu={isActiveExam ? (event) => event.preventDefault() : undefined}
        onCopy={isActiveExam ? (event) => event.preventDefault() : undefined}
        onCut={isActiveExam ? (event) => event.preventDefault() : undefined}
        onDragStart={isActiveExam ? (event) => event.preventDefault() : undefined}
      >
        <header className="quiz-modal-header">
          <div>
            <h2>{quiz?.title || "اختبار الجلسة"}</h2>
            {quiz && (
              <div className="quiz-modal-meta">
                <span>{totalQuestions} سؤال</span>
                <span>مجموع الدرجات: {totalPoints}</span>
                <span>نسبة النجاح: {quiz.passThreshold ?? 100}%</span>
              </div>
            )}
          </div>
          <button type="button" className="btn-secondary btn-sm" onClick={handleCloseModal}>
            إغلاق
          </button>
        </header>

        {quiz?.description && !result && (
          <p className="linked-student-context" style={{ marginBottom: 16 }}>
            {quiz.description}
          </p>
        )}

        {errorMessage && <p className="auth-error">{errorMessage}</p>}
        {isLoading && <p className="empty-state">جارٍ تحميل الاختبار...</p>}

        {quiz && !result && initialViewMode !== "solution" && !examStarted && (
          <div className="exam-gate-card">
            <div className="exam-gate-icon">
              <IconEye size={26} />
            </div>
            <h3>بوابة الدخول الآمن للاختبار</h3>
            <p className="exam-gate-lead">
              حرصاً على نزاهة الاختبار وتقييم مستواك الحقيقي، يعمل هذا الاختبار بنظام المراقبة المشدّدة:
            </p>
            <ul className="exam-gate-rules">
              <li>سيفتح الاختبار في <strong>وضع ملء الشاشة الإجباري</strong>، ويُعرض <strong>سؤال واحد فقط</strong> في كل شاشة.</li>
              <li>يُمنع التقاط لقطات الشاشة أو النسخ أو تقسيم الشاشة أو فتح نوافذ خارجية أو برامج ذكاء اصطناعي.</li>
              <li>
                تُسجَّل أي مخالفة أمان تلقائياً لدى المعلّم وولي الأمر، وعند بلوغ <strong>{MAX_EXAM_STRIKES} مخالفات</strong> يُنهى الاختبار ويُسلَّم تلقائياً فوراً.
              </li>
              <li>بعد تسليم الاختبار سيُفتح لك الحل النموذجي التفصيلي بالكامل للمراجعة بأريحية.</li>
            </ul>
            <button type="button" className="primary-button" onClick={() => void handleStartSecuredExam()}>
              أوافق — ابدأ الاختبار بوضع ملء الشاشة الآمن
            </button>
          </div>
        )}

        {quiz && !result && initialViewMode !== "solution" && examStarted && (
          <div className="exam-protected-wrap">
            <div className="exam-security-bar" role="status">
              <div className="exam-security-info">
                <IconEye size={14} />
                <span>
                  الحماية المشدّدة مفعّلة (سؤال واحد بالشاشة · إغلاق تلقائي عند {MAX_EXAM_STRIKES} مخالفات).
                </span>
              </div>
              <div className="exam-security-actions">
                <span
                  className={
                    shield.violationCount > 0 ? "status-pill security-badge-warn" : "status-pill security-badge-ok"
                  }
                >
                  <IconAlert size={12} />
                  <span>
                    المخالفات: {shield.violationCount} / {MAX_EXAM_STRIKES}
                  </span>
                </span>
                <button
                  type="button"
                  className={shield.isFullscreen ? "status-pill security-badge-ok" : "btn-secondary btn-sm"}
                  onClick={() => void shield.enterFullscreen(modalRef.current)}
                >
                  {shield.isFullscreen ? "ملء الشاشة مفعّل" : "إعادة ملء الشاشة"}
                </button>
              </div>
            </div>

            <div className="exam-watermark-overlay" aria-hidden="true">
              {Array.from({ length: 8 }).map((_, idx) => (
                <span key={idx} className="exam-watermark-tile" dir="ltr">
                  {watermarkIdentity}
                </span>
              ))}
            </div>

            <div className={shield.isShielded ? "exam-protected-body exam-protected-body--blurred" : "exam-protected-body"}>
            <div className="quiz-progress-bar-wrap">
              <div className="quiz-progress-label">
                <span>
                  السؤال {currentDisplayIdx + 1} من {totalQuestions}
                </span>
                <span>
                  أجبت عن {answeredCount} من {totalQuestions}
                </span>
              </div>
              <div className="quiz-progress-track">
                <div className="quiz-progress-fill" style={{ width: `${progressWidth}%` }} />
              </div>
            </div>

            {/* شريط التنقل بين أرقام الأسئلة */}
            <div className="exam-q-nav-pills" aria-label="التنقل بين الأسئلة">
              {questionOrder.map((origIdx, dispIdx) => {
                const isDone = Boolean(answers[origIdx]);
                const isCurrent = dispIdx === currentDisplayIdx;
                return (
                  <button
                    key={origIdx}
                    type="button"
                    className={
                      isCurrent
                        ? "exam-q-pill active"
                        : isDone
                          ? "exam-q-pill answered"
                          : "exam-q-pill"
                    }
                    onClick={() => setCurrentDisplayIdx(dispIdx)}
                  >
                    {dispIdx + 1}
                  </button>
                );
              })}
            </div>

            <form
              className="quiz-form"
              onSubmit={(event) => {
                event.preventDefault();
                void handleSubmit(false);
              }}
            >
              {(() => {
                const originalIndex = questionOrder[currentDisplayIdx];
                if (originalIndex === undefined) return null;
                const question = quiz.questions[originalIndex];
                const displayOptions = shuffledOptionsByQuestion[originalIndex] ?? [];
                return (
                  <fieldset key={originalIndex} className="quiz-question">
                    <legend>
                      <span className="quiz-question-number">{currentDisplayIdx + 1}.</span>
                      <MathText content={question.question} className="quiz-question-math" />
                      {(question.points ?? 1) !== 1 && (
                        <span className="quiz-question-points">
                          {question.points === 2 ? "علامتان" : `${question.points} نقاط`}
                        </span>
                      )}
                    </legend>
                    {(question.questionMedia ?? []).length > 0 && (
                      <div className={(question.questionMedia ?? []).length > 1 ? "quiz-media-grid" : ""}>
                        {(question.questionMedia ?? []).map((media, mediaIndex) => (
                          <img
                            key={`${media.url}-${mediaIndex}`}
                            src={normalizeDriveImageUrl(media.url)}
                            alt={media.label || "شكل توضيحي للسؤال"}
                            className="quiz-media"
                          />
                        ))}
                      </div>
                    )}
                    {displayOptions.map(({ option, originalIndex: optOrigIdx }, displayOptIdx) => {
                      const isChecked = answers[originalIndex] === option;
                      const optLetter = String.fromCharCode(97 + displayOptIdx);
                      return (
                        <label
                          key={`${originalIndex}-${optOrigIdx}`}
                          className={isChecked ? "role-option selected-option" : "role-option"}
                        >
                          <input
                            type="radio"
                            name={`question-${originalIndex}`}
                            value={option}
                            checked={isChecked}
                            onChange={() => handleSelect(originalIndex, option)}
                          />
                          <span className="quiz-option-letter" dir="ltr">
                            {optLetter})
                          </span>
                          <span className="quiz-option-content">
                            <MathText content={option} />
                            {(question.optionMedia?.[String(optOrigIdx)] ?? []).map((media, mediaIndex) => (
                              <img
                                key={`${media.url}-${mediaIndex}`}
                                src={normalizeDriveImageUrl(media.url)}
                                alt="شكل توضيحي للخيار"
                                className="quiz-option-media"
                              />
                            ))}
                          </span>
                        </label>
                      );
                    })}
                  </fieldset>
                );
              })()}

              <div className="exam-single-nav-row">
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={currentDisplayIdx <= 0}
                  onClick={() => setCurrentDisplayIdx((i) => Math.max(0, i - 1))}
                >
                  السؤال السابق
                </button>

                {currentDisplayIdx < totalQuestions - 1 ? (
                  <button
                    type="button"
                    className="primary-button"
                    onClick={() => setCurrentDisplayIdx((i) => Math.min(totalQuestions - 1, i + 1))}
                  >
                    السؤال التالي
                  </button>
                ) : (
                  <button
                    type="submit"
                    className="primary-button"
                    disabled={isSubmitting || answers.some((value) => !value)}
                  >
                    {isSubmitting ? "جارٍ التصحيح..." : "تسليم الإجابات وعرض النتيجة"}
                  </button>
                )}
              </div>

              {answeredCount === totalQuestions && currentDisplayIdx < totalQuestions - 1 && (
                <button
                  type="submit"
                  className="btn-emerald"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? "جارٍ التصحيح..." : "أجبت على جميع الأسئلة — تسليم الاختبار الآن"}
                </button>
              )}
            </form>
            </div>

            {shield.isShielded && (
              <div className="privacy-curtain privacy-curtain--exam" role="alert" aria-live="assertive">
                <div className="privacy-curtain-card">
                  <IconAlert size={28} />
                  <strong>
                    تحذير أمان ({shield.violationCount} من {MAX_EXAM_STRIKES})
                  </strong>
                  <p>{shield.shieldReason || "تم رصد مغادرة نافذة الاختبار أو محاولة التقاط/مشاركة الشاشة."}</p>
                  <p className="privacy-curtain-sub">
                    {shield.violationCount >= MAX_EXAM_STRIKES - 1
                      ? "تحذير أخير! المخالفة القادمة ستؤدي إلى إنهاء وتسليم الاختبار تلقائياً فوراً."
                      : `تم توثيق المخالفة تلقائياً لدى المعلّم (${shield.violationCount} من ${MAX_EXAM_STRIKES}).`}
                  </p>
                  <button
                    type="button"
                    className="primary-button btn-sm"
                    onClick={() => {
                      void (async () => {
                        await shield.enterFullscreen(modalRef.current);
                        shield.dismissShield();
                      })();
                    }}
                  >
                    {shield.sidePanelBlocked
                      ? "أغلق الشريط الجانبي أولاً ثم اضغط للتحقق"
                      : "العودة لوضع ملء الشاشة واستكمال الاختبار"}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {quiz && (result || initialViewMode === "solution") && (
          <div className="quiz-result">
            {result && (
              <>
                <div className="quiz-result-score-card">
                  <strong>{result.scorePercent}%</strong>
                  <span>
                    حصلت على {result.earnedPoints} من {result.totalPoints} نقطة (المطلوب:{" "}
                    {quiz.passThreshold ?? 100}%)
                    {result.attemptNumber ? ` · المحاولة رقم ${result.attemptNumber}` : ""}
                  </span>
                </div>

                {result.autoTerminatedBySecurity ? (
                  <p className="auth-error">
                    <IconAlert size={15} /> تم إنهاء وتسليم الاختبار تلقائياً بسبب تجاوز الحد الأقصى لمخالفات الأمان ({MAX_EXAM_STRIKES} مخالفات)، وتم توثيق السجل في تقرير المعلّم وولي الأمر.
                  </p>
                ) : result.passed ? (
                  <p className="form-feedback">
                    <IconCheckCircle size={15} /> أحسنت! لقد اجتزت الاختبار بنجاح وتم توثيق المحاولة في ملفك.
                  </p>
                ) : (
                  <p className="auth-error">
                    لم تصل بعد إلى نسبة النجاح المطلوبة. راجع الأسئلة التي أخطأت بها أدناه أو افتح الحل النموذجي ثم أعد المحاولة.
                  </p>
                )}
              </>
            )}

            {!showModelSolution && result && (
              <>
                <div className="quiz-review-list">
                  {questionOrder.map((originalIndex, displayIndex) => {
                    const question = quiz.questions[originalIndex];
                    const isCorrect = result.perQuestionCorrect[originalIndex];
                    return (
                      <div
                        key={originalIndex}
                        className={
                          isCorrect
                            ? "quiz-review-item quiz-review-item--correct"
                            : "quiz-review-item quiz-review-item--wrong"
                        }
                      >
                        <div className="list-row">
                          <span>
                            <strong>سؤال {displayIndex + 1}:</strong>{" "}
                            <MathText content={question.question} />
                          </span>
                          <span className={isCorrect ? "status-pill badge-pass" : "status-pill badge-draft"}>
                            {isCorrect ? "إجابة صحيحة" : "أخطأت في هذا السؤال"}
                          </span>
                        </div>
                        {!isCorrect && answers[originalIndex] && (
                          <div className="quiz-review-sub">
                            <span>إجابتك: </span>
                            <MathText content={answers[originalIndex]} />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="model-solution-cta">
                  <div>
                    <strong>هل ترغب في مراجعة الحل النموذجي الكامل؟</strong>
                    <span>يُوثّق فتح الحل النموذجي تلقائيًا لدى المعلّم لمتابعة تقدّمك.</span>
                  </div>
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={isOpeningSolution}
                    onClick={() => void handleOpenModelSolution()}
                  >
                    <IconBook size={15} />
                    <span>{isOpeningSolution ? "جارٍ الفتح..." : "عرض الحل النموذجي"}</span>
                  </button>
                </div>
              </>
            )}

            {showModelSolution && (
              <div className="model-solution-panel">
                <div className="model-solution-header">
                  <div>
                    <h3>
                      <IconBook size={16} /> الحل النموذجي للاختبار
                    </h3>
                    {solutionOpenCount !== null && (
                      <span className="status-pill badge-watched">
                        <IconEye size={12} />
                        <span>تم توثيق الفتح (عدد مرات الفتح: {solutionOpenCount})</span>
                      </span>
                    )}
                  </div>
                </div>

                {quiz.modelSolution && (
                  <div className="model-solution-general">
                    <strong>ملاحظة الحل النموذجي:</strong>
                    <MathText content={quiz.modelSolution} />
                  </div>
                )}

                <div className="quiz-review-list">
                  {questionOrder.map((originalIndex, displayIndex) => {
                    const question = quiz.questions[originalIndex];
                    const chosen = result ? answers[originalIndex] : "";
                    const isCorrect = result ? result.perQuestionCorrect[originalIndex] : null;
                    const correctOptIdx = question.options.findIndex((o) => o === question.correctAnswer);
                    const correctMedia =
                      correctOptIdx >= 0 ? question.optionMedia?.[String(correctOptIdx)] ?? [] : [];

                    return (
                      <div
                        key={originalIndex}
                        className={
                          isCorrect === true
                            ? "quiz-review-item quiz-review-item--correct"
                            : isCorrect === false
                              ? "quiz-review-item quiz-review-item--wrong"
                              : "quiz-review-item"
                        }
                      >
                        <div className="list-row">
                          <span>
                            <strong>سؤال {displayIndex + 1}:</strong>{" "}
                            <MathText content={question.question} />
                          </span>
                          {isCorrect !== null && (
                            <span className={isCorrect ? "status-pill badge-pass" : "status-pill badge-draft"}>
                              {isCorrect ? "صحيحة" : "خاطئة"}
                            </span>
                          )}
                        </div>

                        {(question.questionMedia ?? []).map((media, mIdx) => (
                          <img
                            key={`${media.url}-${mIdx}`}
                            src={normalizeDriveImageUrl(media.url)}
                            alt="شكل السؤال"
                            className="quiz-media"
                            style={{ maxHeight: 200 }}
                          />
                        ))}

                        {isCorrect === false && chosen && (
                          <div className="model-solution-answer model-solution-answer--wrong">
                            <strong>إجابتك:</strong> <MathText content={chosen} />
                          </div>
                        )}

                        <div className="model-solution-answer model-solution-answer--correct">
                          <strong>الإجابة النموذجية الصحيحة:</strong>{" "}
                          <MathText content={question.correctAnswer} />
                          {correctMedia.map((media, mIdx) => (
                            <img
                              key={`${media.url}-${mIdx}`}
                              src={normalizeDriveImageUrl(media.url)}
                              alt="الشكل الصحيح"
                              className="quiz-option-media"
                            />
                          ))}
                        </div>

                        {(question.explanation || (question.explanationMedia && question.explanationMedia.length > 0)) && (
                          <div className="model-solution-explanation">
                            <strong>خطوات الحل النموذجي:</strong>
                            {question.explanation && (
                              <div className="model-solution-steps">
                                {question.explanation
                                  .split("\n")
                                  .map((line) => line.trim())
                                  .filter(Boolean)
                                  .map((line, lineIdx) => (
                                    <div key={lineIdx} className="model-solution-step-line">
                                      <MathText content={line} />
                                    </div>
                                  ))}
                              </div>
                            )}
                            {(question.explanationMedia ?? []).map((media, mIdx) => (
                              <img
                                key={`${media.url}-${mIdx}`}
                                src={normalizeDriveImageUrl(media.url)}
                                alt={media.label || "شكل أو جدول توضيحي للحل النموذجي"}
                                className="quiz-media model-solution-media"
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="form-actions-row">
              {result && !result.passed && (
                <button type="button" className="primary-button" onClick={handleRetry}>
                  إعادة المحاولة
                </button>
              )}
              {initialViewMode === "solution" && (
                <button type="button" className="primary-button" onClick={handleRetry}>
                  إجراء محاولة جديدة
                </button>
              )}
              <button type="button" className="btn-secondary" onClick={handleCloseModal}>
                إغلاق
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default QuizModal;
