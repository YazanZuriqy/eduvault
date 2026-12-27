"use client";

import { useEffect, useMemo, useState } from "react";
import { collection, doc, getDoc, getDocs, limit, query, updateDoc, where } from "firebase/firestore";
import { getFirebaseDb } from "@/utils/firebase";
import { normalizeDriveImageUrl } from "@/utils/media";
import { IconCheckCircle } from "@/components/Icons";
import MathText from "@/components/MathText";
import type { QuizDoc } from "@/types";

interface QuizModalProps {
  sessionId?: string;
  quizId?: string;
  studentId?: string;
  onClose: () => void;
}

interface QuizResult {
  earnedPoints: number;
  totalPoints: number;
  scorePercent: number;
  passed: boolean;
  perQuestionCorrect: boolean[];
}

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

const QuizModal = ({ sessionId, quizId, studentId, onClose }: QuizModalProps) => {
  const [quiz, setQuiz] = useState<QuizDoc | null>(null);
  const [answers, setAnswers] = useState<string[]>([]);
  const [result, setResult] = useState<QuizResult | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let isCancelled = false;

    const loadQuiz = async () => {
      setIsLoading(true);
      setErrorMessage(null);
      const db = getFirebaseDb();

      try {
        let foundQuiz: QuizDoc | null = null;

        if (quizId) {
          const snap = await getDoc(doc(db, "quizzes", quizId));
          if (snap.exists()) {
            const candidate = snap.data() as QuizDoc;
            if (candidate.status !== "draft") foundQuiz = candidate;
          }
        } else if (sessionId) {
          // 1) البحث الآمن في اختبارات الطالب المنشورة ثم مطابقة الجلسة محليًا (متوافق مع قواعد Firestore الأمنية).
          if (studentId) {
            try {
              const studentQuizzesSnap = await getDocs(
                query(collection(db, "quizzes"), where("studentIds", "array-contains", studentId)),
              );
              const matchedDoc = studentQuizzesSnap.docs
                .map((d) => d.data() as QuizDoc)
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
                if (candidate.status !== "draft") foundQuiz = candidate;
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
                if (candidate.status !== "draft") foundQuiz = candidate;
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
  }, [sessionId, quizId, studentId]);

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

  const handleSubmit = async () => {
    if (!quiz) return;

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
      const passed = scorePercent >= (quiz.passThreshold ?? 100);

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
            // بديل احتياطي للتوافق مع القواعد القديمة في حال عدم نشر القواعد الجديدة بعد.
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

      setResult({ earnedPoints, totalPoints, scorePercent, passed, perQuestionCorrect });
    } catch {
      setErrorMessage("تعذر حفظ نتيجة الاختبار. حاول مرة أخرى.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRetry = () => {
    setResult(null);
    setAnswers(quiz ? new Array(quiz.questions.length).fill("") : []);
  };

  const answeredCount = answers.filter(Boolean).length;
  const totalQuestions = quiz?.questions.length ?? 0;
  const progressWidth = totalQuestions > 0 ? Math.round((answeredCount / totalQuestions) * 100) : 0;
  const totalPoints = quiz?.questions.reduce((sum, q) => sum + (q.points ?? 1), 0) ?? 0;

  return (
    <div className="quiz-modal-backdrop" role="dialog" aria-modal="true" aria-label="نافذة الاختبار">
      <div className="quiz-modal">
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
          <button type="button" className="btn-secondary btn-sm" onClick={onClose}>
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

        {quiz && !result && (
          <>
            <div className="quiz-progress-bar-wrap">
              <div className="quiz-progress-label">
                <span>تقدّمك في الإجابة</span>
                <span>
                  {answeredCount} من {totalQuestions}
                </span>
              </div>
              <div className="quiz-progress-track">
                <div className="quiz-progress-fill" style={{ width: `${progressWidth}%` }} />
              </div>
            </div>

            <form
              className="quiz-form"
              onSubmit={(event) => {
                event.preventDefault();
                void handleSubmit();
              }}
            >
              {questionOrder.map((originalIndex, displayIndex) => {
                const question = quiz.questions[originalIndex];
                const displayOptions = shuffledOptionsByQuestion[originalIndex] ?? [];
                return (
                  <fieldset key={originalIndex} className="quiz-question">
                    <legend>
                      <span className="quiz-question-number">{displayIndex + 1}.</span>
                      <MathText content={question.question} className="quiz-question-math" />
                      {(question.points ?? 1) !== 1 && (
                        <span className="quiz-question-points">{question.points} نقاط</span>
                      )}
                    </legend>
                    {(question.questionMedia ?? []).map((media, mediaIndex) => (
                      <img
                        key={`${media.url}-${mediaIndex}`}
                        src={normalizeDriveImageUrl(media.url)}
                        alt="شكل توضيحي للسؤال"
                        className="quiz-media"
                      />
                    ))}
                    {displayOptions.map(({ option, originalIndex: optOrigIdx }) => {
                      const isChecked = answers[originalIndex] === option;
                      return (
                        <label
                          key={`${originalIndex}-${optOrigIdx}`}
                          className={isChecked ? "role-option selected-option" : "role-option"}
                        >
                          <input
                            required
                            type="radio"
                            name={`question-${originalIndex}`}
                            value={option}
                            checked={isChecked}
                            onChange={() => handleSelect(originalIndex, option)}
                          />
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
              })}

              <button
                type="submit"
                className="primary-button"
                disabled={isSubmitting || answers.some((value) => !value)}
              >
                {isSubmitting ? "جارٍ التصحيح..." : "تسليم الإجابات وعرض النتيجة"}
              </button>
            </form>
          </>
        )}

        {result && quiz && (
          <div className="quiz-result">
            <div className="quiz-result-score-card">
              <strong>{result.scorePercent}%</strong>
              <span>
                حصلت على {result.earnedPoints} من {result.totalPoints} نقطة (المطلوب:{" "}
                {quiz.passThreshold ?? 100}%)
              </span>
            </div>

            {result.passed ? (
              <p className="form-feedback">
                <IconCheckCircle size={15} /> أحسنت! لقد اجتزت الاختبار بنجاح وتم توثيق إنجازك.
              </p>
            ) : (
              <p className="auth-error">
                لم تصل بعد إلى نسبة النجاح المطلوبة. راجع ملاحظات الأسئلة أدناه وأعد المحاولة.
              </p>
            )}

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
                        {isCorrect ? "إجابة صحيحة" : "بحاجة لمراجعة"}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="form-actions-row">
              {!result.passed && (
                <button type="button" className="primary-button" onClick={handleRetry}>
                  إعادة المحاولة
                </button>
              )}
              <button type="button" className="btn-secondary" onClick={onClose}>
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
