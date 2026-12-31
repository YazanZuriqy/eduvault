"use client";

import { normalizeDriveImageUrl } from "@/utils/media";
import MathText from "@/components/MathText";
import type { QuizQuestion } from "@/types";

interface QuizPreviewModalProps {
  title: string;
  description?: string;
  modelSolution?: string;
  passThreshold?: number;
  questions: QuizQuestion[];
  onClose: () => void;
}

const QuizPreviewModal = ({
  title,
  description,
  modelSolution,
  passThreshold,
  questions,
  onClose,
}: QuizPreviewModalProps) => {
  const totalPoints = questions.reduce((sum, q) => sum + (q.points ?? 1), 0);

  return (
    <div className="quiz-modal-backdrop" role="dialog" aria-modal="true" aria-label="معاينة الاختبار">
      <div className="quiz-modal">
        <header className="quiz-modal-header">
          <div>
            <h2>معاينة: {title || "اختبار بلا عنوان"}</h2>
            <div className="quiz-modal-meta">
              <span>{questions.length} سؤال</span>
              <span>مجموع الدرجات: {totalPoints}</span>
              {passThreshold && <span>نسبة النجاح: {passThreshold}%</span>}
            </div>
          </div>
          <button type="button" className="btn-secondary btn-sm" onClick={onClose}>
            إغلاق المعاينة
          </button>
        </header>

        {description && (
          <p className="linked-student-context" style={{ marginBottom: 12 }}>
            {description}
          </p>
        )}

        {modelSolution && (
          <div className="model-solution-general" style={{ marginBottom: 14 }}>
            <strong>ملخص وقوانين الحل النموذجي للاختبار:</strong>
            <div className="model-solution-steps">
              {modelSolution
                .split("\n")
                .map((l) => l.trim())
                .filter(Boolean)
                .map((line, i) => (
                  <div key={i} className="model-solution-step-line">
                    <MathText content={line} />
                  </div>
                ))}
            </div>
          </div>
        )}

        <div className="quiz-form">
          {questions.map((question, questionIndex) => (
            <fieldset key={questionIndex} className="quiz-question">
              <legend>
                <span className="quiz-question-number">{questionIndex + 1}.</span>
                <MathText content={question.question || "—"} className="quiz-question-math" />
                {(question.points ?? 1) !== 1 && (
                  <span className="quiz-question-points">{question.points} نقاط</span>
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
              {question.options.map((option, optionIndex) => {
                const isCorrect = Boolean(option) && option === question.correctAnswer;
                const optLetter = String.fromCharCode(97 + optionIndex);
                return (
                  <label
                    key={optionIndex}
                    className={isCorrect ? "role-option preview-correct-option" : "role-option"}
                  >
                    <input type="radio" checked={isCorrect} readOnly disabled />
                    <span className="quiz-option-letter" dir="ltr">
                      {optLetter})
                    </span>
                    <span className="quiz-option-content">
                      <MathText content={option || "—"} />
                      {(question.optionMedia?.[String(optionIndex)] ?? []).map((media, mediaIndex) => (
                        <img
                          key={`${media.url}-${mediaIndex}`}
                          src={normalizeDriveImageUrl(media.url)}
                          alt="شكل توضيحي للخيار"
                          className="quiz-option-media"
                        />
                      ))}
                    </span>
                    {isCorrect && <span className="preview-correct-badge">إجابة صحيحة</span>}
                  </label>
                );
              })}
              {(question.explanation || (question.explanationMedia && question.explanationMedia.length > 0)) && (
                <div className="model-solution-explanation" style={{ marginTop: 10 }}>
                  <strong>الحل النموذجي المفصّل:</strong>
                  {question.explanation && (
                    <div className="model-solution-steps">
                      {question.explanation
                        .split("\n")
                        .map((l) => l.trim())
                        .filter(Boolean)
                        .map((line, lIdx) => (
                          <div key={lIdx} className="model-solution-step-line">
                            <MathText content={line} />
                          </div>
                        ))}
                    </div>
                  )}
                  {(question.explanationMedia ?? []).map((media, mIdx) => (
                    <img
                      key={`${media.url}-${mIdx}`}
                      src={normalizeDriveImageUrl(media.url)}
                      alt={media.label || "شكل أو جدول الحل النموذجي"}
                      className="quiz-media model-solution-media"
                    />
                  ))}
                </div>
              )}
            </fieldset>
          ))}
          {questions.length === 0 && <p className="empty-state">لا توجد أسئلة لعرضها بعد.</p>}
        </div>
      </div>
    </div>
  );
};

export default QuizPreviewModal;
