"use client";

import { useMemo, useState } from "react";
import { formatArabicDate } from "@/utils/dates";
import {
  computeQuizAnalyticsSummary,
  type PerQuizMonitorSummary,
  type QuizAttemptWithId,
  type QuizSolutionViewWithId,
  type QuizWithId,
} from "@/utils/progress";
import {
  IconAlert,
  IconBook,
  IconCheckCircle,
  IconChevronDown,
  IconClock,
  IconEye,
  IconQuiz,
  IconTrendingUp,
} from "@/components/Icons";
import MathText from "@/components/MathText";

interface QuizAnalyticsReportProps {
  assignedQuizzes: QuizWithId[];
  attempts: QuizAttemptWithId[];
  solutionViews: QuizSolutionViewWithId[];
  viewerRole: "teacher" | "student" | "parent";
  onTakeQuiz?: (quizId: string) => void;
  onOpenModelSolution?: (quizId: string) => void;
  onEditQuiz?: (quizId: string) => void;
}

const formatDateTime = (ts: number): string => {
  try {
    return new Intl.DateTimeFormat("ar-JO", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(ts));
  } catch {
    return formatArabicDate(ts);
  }
};

const QuizAnalyticsReport = ({
  assignedQuizzes,
  attempts,
  solutionViews,
  viewerRole,
  onTakeQuiz,
  onOpenModelSolution,
  onEditQuiz,
}: QuizAnalyticsReportProps) => {
  const [expandedQuizId, setExpandedQuizId] = useState<string | null>(null);
  const [selectedAttemptIdByQuiz, setSelectedAttemptIdByQuiz] = useState<Record<string, string>>({});

  const summary = useMemo(
    () => computeQuizAnalyticsSummary(assignedQuizzes, attempts, solutionViews),
    [assignedQuizzes, attempts, solutionViews],
  );

  // Donut ring geometry for separate Quiz Progress %
  const R = 44;
  const C = 2 * Math.PI * R;
  const quizDashOffset = C - (C * summary.quizProgressPct) / 100;

  // Bar chart items (up to 10 most recent/assigned quizzes with attempts or assigned)
  const barChartItems = useMemo(() => {
    const withScores = summary.perQuiz.filter((q) => q.bestScore !== null);
    return (withScores.length > 0 ? withScores : summary.perQuiz).slice(0, 8);
  }, [summary.perQuiz]);

  // Trend chart points (last 12 attempts chronologically)
  const trendSlice = useMemo(() => summary.trendPoints.slice(-12), [summary.trendPoints]);

  const renderAttemptDetail = (item: PerQuizMonitorSummary) => {
    if (item.attempts.length === 0) {
      return (
        <p className="empty-state" style={{ margin: "8px 0 0" }}>
          لم يُجرِ الطالب أي محاولة في هذا الاختبار بعد.
        </p>
      );
    }

    const chosenId =
      selectedAttemptIdByQuiz[item.quizId] ?? item.attempts[item.attempts.length - 1].id;
    const activeAttempt =
      item.attempts.find((a) => a.id === chosenId) ?? item.attempts[item.attempts.length - 1];
    const wrongQuestions = activeAttempt.questionResults.filter((r) => !r.isCorrect);

    return (
      <div className="quiz-monitor-drilldown">
        {/* Attempt selector pills */}
        <div className="quiz-attempts-strip">
          <span className="math-inline-label">سجل المحاولات ({item.attemptsCount}):</span>
          {item.attempts.map((att) => {
            const isSelected = att.id === activeAttempt.id;
            return (
              <button
                key={att.id}
                type="button"
                className={
                  isSelected
                    ? "quiz-attempt-pill active"
                    : att.passed
                      ? "quiz-attempt-pill pass"
                      : "quiz-attempt-pill fail"
                }
                onClick={() =>
                  setSelectedAttemptIdByQuiz((prev) => ({ ...prev, [item.quizId]: att.id }))
                }
              >
                <strong>المحاولة {att.attemptNumber}</strong>
                <span className="tabular-nums" dir="ltr">
                  {att.scorePercent}%
                </span>
                <small>{formatDateTime(att.submittedAt)}</small>
              </button>
            );
          })}
        </div>

        {/* Selected attempt summary bar */}
        <div className="quiz-attempt-summary-bar">
          <span>
            نتيجة <strong>المحاولة {activeAttempt.attemptNumber}</strong>:{" "}
            <strong dir="ltr">{activeAttempt.scorePercent}%</strong> ({activeAttempt.earnedPoints} من{" "}
            {activeAttempt.totalPoints} نقطة)
          </span>
          <span>
            عدد الأخطاء في هذه المحاولة: <strong>{wrongQuestions.length}</strong> من{" "}
            {activeAttempt.questionResults.length} سؤال
          </span>
          {typeof activeAttempt.securityViolationsCount === "number" && (
            <span
              className={
                activeAttempt.securityViolationsCount > 0
                  ? "status-pill security-badge-warn"
                  : "status-pill security-badge-ok"
              }
            >
              <IconAlert size={12} />
              <span>
                {activeAttempt.securityViolationsCount === 0
                  ? "نزاهة الاختبار: سليم (0 تنبيهات)"
                  : `تنبيهات أمان: ${activeAttempt.securityViolationsCount}`}
              </span>
            </span>
          )}
        </div>

        {Array.isArray(activeAttempt.securityEvents) && activeAttempt.securityEvents.length > 0 && (
          <div className="security-events-box">
            <strong>
              <IconAlert size={13} /> سجل تنبيهات الأمان المرصودة أثناء المحاولة ({activeAttempt.securityEvents.length}):
            </strong>
            <ul>
              {activeAttempt.securityEvents.map((ev, idx) => (
                <li key={idx}>{ev}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Wrong questions review list */}
        {wrongQuestions.length === 0 ? (
          <p className="form-feedback" style={{ marginTop: 8 }}>
            <IconCheckCircle size={14} /> ممتاز! لم يخطئ الطالب في أي سؤال خلال هذه المحاولة.
          </p>
        ) : (
          <div className="quiz-mistakes-list">
            <h4>
              <IconAlert size={14} /> الأسئلة التي أخطأ بها الطالب في المحاولة {activeAttempt.attemptNumber} (
              {wrongQuestions.length}):
            </h4>
            {wrongQuestions.map((wq) => (
              <div key={wq.questionIndex} className="quiz-mistake-card">
                <div className="quiz-mistake-prompt">
                  <span className="session-order-pill">س{wq.questionIndex + 1}</span>
                  <MathText content={wq.question} />
                </div>
                <div className="quiz-mistake-compare">
                  <div className="quiz-mistake-pill wrong">
                    <strong>إجابة الطالب:</strong> <MathText content={wq.chosenAnswer || "—"} />
                  </div>
                  <div className="quiz-mistake-pill correct">
                    <strong>الإجابة الصحيحة:</strong> <MathText content={wq.correctAnswer} />
                  </div>
                </div>
                {wq.explanation && (
                  <div className="model-solution-explanation">
                    <strong>الحل النموذجي:</strong> <MathText content={wq.explanation} />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <section className="quiz-analytics-report" aria-label="التقرير الإحصائي ومراقب الاختبارات">
      {/* 1. SEPARATE QUIZ PROGRESS RING + KPI SUMMARY */}
      <div className="quiz-analytics-hero">
        <div className="quiz-ring-block">
          <svg width="112" height="112" viewBox="0 0 112 112" aria-hidden="true">
            <circle cx="56" cy="56" r={R} fill="none" stroke="rgba(15,35,31,0.1)" strokeWidth="9" />
            <circle
              cx="56"
              cy="56"
              r={R}
              fill="none"
              stroke="#0f766e"
              strokeWidth="9"
              strokeLinecap="round"
              strokeDasharray={C}
              strokeDashoffset={quizDashOffset}
              transform="rotate(-90 56 56)"
              style={{ transition: "stroke-dashoffset 800ms ease" }}
            />
          </svg>
          <div className="quiz-ring-center">
            <strong className="tabular-nums">{summary.quizProgressPct}%</strong>
            <span>إنجاز الاختبارات</span>
          </div>
        </div>

        <div className="quiz-analytics-kpis">
          <div className="quiz-kpi-box">
            <strong className="tabular-nums">
              {summary.passedQuizzesCount} / {summary.totalQuizzes}
            </strong>
            <span>اختبارات مجتازة</span>
          </div>
          <div className="quiz-kpi-box quiz-kpi-box--teal">
            <strong className="tabular-nums">
              {summary.averageBestScore !== null ? `${summary.averageBestScore}%` : "—"}
            </strong>
            <span>متوسط أفضل علامة</span>
          </div>
          <div className="quiz-kpi-box">
            <strong className="tabular-nums">{summary.totalAttempts}</strong>
            <span>إجمالي المحاولات</span>
          </div>
          <div className="quiz-kpi-box quiz-kpi-box--amber">
            <strong className="tabular-nums">{summary.totalModelSolutionOpens}</strong>
            <span>
              مرات فتح الحل النموذجي
              {summary.quizzesWithSolutionOpened > 0 ? ` (${summary.quizzesWithSolutionOpened} اختبار)` : ""}
            </span>
          </div>
        </div>
      </div>

      {/* 2. VISUAL SVG STATISTICAL CHARTS */}
      {summary.totalQuizzes > 0 && (
        <div className="quiz-charts-grid">
          {/* Chart A: Quiz Status Distribution */}
          <div className="quiz-chart-card">
            <h4 className="quiz-chart-title">
              <IconQuiz size={15} /> توزيع حالة الاختبارات
            </h4>
            <div className="quiz-dist-chart">
              <div className="quiz-stacked-bar" role="img" aria-label="توزيع حالة الاختبارات">
                {summary.passedQuizzesCount > 0 && (
                  <div
                    className="quiz-stacked-seg seg-pass"
                    style={{ width: `${(summary.passedQuizzesCount / summary.totalQuizzes) * 100}%` }}
                    title={`مجتاز: ${summary.passedQuizzesCount}`}
                  />
                )}
                {summary.needsImprovementCount > 0 && (
                  <div
                    className="quiz-stacked-seg seg-warn"
                    style={{ width: `${(summary.needsImprovementCount / summary.totalQuizzes) * 100}%` }}
                    title={`قيد التحسين: ${summary.needsImprovementCount}`}
                  />
                )}
                {summary.unattemptedCount > 0 && (
                  <div
                    className="quiz-stacked-seg seg-idle"
                    style={{ width: `${(summary.unattemptedCount / summary.totalQuizzes) * 100}%` }}
                    title={`لم يُحَلّ بعد: ${summary.unattemptedCount}`}
                  />
                )}
              </div>
              <div className="quiz-dist-legend">
                <span>
                  <i className="legend-dot seg-pass" /> مجتاز: <strong>{summary.passedQuizzesCount}</strong>
                </span>
                <span>
                  <i className="legend-dot seg-warn" /> بحاجة لتحسين:{" "}
                  <strong>{summary.needsImprovementCount}</strong>
                </span>
                <span>
                  <i className="legend-dot seg-idle" /> لم يُحَلّ بعد:{" "}
                  <strong>{summary.unattemptedCount}</strong>
                </span>
              </div>
            </div>

            {/* Chart B: Per-Quiz Best Score Bar Chart (SVG) */}
            {barChartItems.length > 0 && (
              <div style={{ marginTop: 14 }}>
                <h4 className="quiz-chart-title">مقارنة أفضل علامة لكل اختبار (%)</h4>
                <div className="quiz-bars-list">
                  {barChartItems.map((q) => {
                    const score = q.bestScore ?? 0;
                    const first = q.firstScore;
                    return (
                      <div key={q.quizId} className="quiz-bar-row">
                        <div className="quiz-bar-head">
                          <span className="quiz-bar-name" title={q.title}>
                            {q.title}
                          </span>
                          <span className="quiz-bar-val tabular-nums" dir="ltr">
                            {q.bestScore !== null ? `${score}%` : "لم يُحَلّ"}
                            {first !== null && q.attemptsCount > 1 && first !== score
                              ? ` (أول محاولة ${first}%)`
                              : ""}
                          </span>
                        </div>
                        <div className="quiz-bar-track">
                          <div
                            className={
                              q.passed
                                ? "quiz-bar-fill pass"
                                : q.attemptsCount > 0
                                  ? "quiz-bar-fill fail"
                                  : "quiz-bar-fill idle"
                            }
                            style={{ width: `${score}%` }}
                          />
                          <div
                            className="quiz-bar-threshold"
                            style={{ insetInlineStart: `${q.passThreshold}%` }}
                            title={`حد النجاح ${q.passThreshold}%`}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Chart C: Chronological Score Trend Line (SVG) */}
          <div className="quiz-chart-card">
            <h4 className="quiz-chart-title">
              <IconTrendingUp size={15} /> منحنى تطوّر العلامات عبر المحاولات
            </h4>
            {trendSlice.length === 0 ? (
              <p className="empty-state" style={{ marginTop: 16 }}>
                سيظهر منحنى تطوّر الأداء تلقائياً بمجرد إتمام أول محاولة اختبار.
              </p>
            ) : (
              <svg
                viewBox="0 0 380 210"
                className="quiz-trend-svg"
                style={{ direction: "ltr" }}
                role="img"
                aria-label="منحنى تطور العلامات"
              >
                {[0, 25, 50, 75, 100].map((val) => {
                  const y = 176 - (val / 100) * 148;
                  return (
                    <g key={val}>
                      <line
                        x1="36"
                        y1={y}
                        x2="364"
                        y2={y}
                        stroke={val === 80 ? "#0f766e" : "#e5ece8"}
                        strokeDasharray={val === 80 ? "4,3" : undefined}
                        strokeWidth="1"
                      />
                      <text x="28" y={y + 4} textAnchor="end" fontSize="10" fill="#5c726b">
                        {val}%
                      </text>
                    </g>
                  );
                })}

                {(() => {
                  const coords = trendSlice.map((pt, idx) => {
                    const x =
                      trendSlice.length === 1
                        ? 200
                        : 48 + (idx / (trendSlice.length - 1)) * 304;
                    const y = 176 - (pt.scorePercent / 100) * 148;
                    return { ...pt, x, y };
                  });
                  const polyPoints = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
                  const areaPoints = `48,176 ${polyPoints} ${coords[coords.length - 1].x.toFixed(1)},176`;

                  return (
                    <>
                      {coords.length > 1 && (
                        <>
                          <polygon points={areaPoints} fill="rgba(15, 118, 110, 0.12)" />
                          <polyline
                            points={polyPoints}
                            fill="none"
                            stroke="#0f766e"
                            strokeWidth="2.6"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </>
                      )}
                      {coords.map((c, idx) => (
                        <g key={c.attemptId}>
                          <circle
                            cx={c.x}
                            cy={c.y}
                            r="5"
                            fill={c.passed ? "#0f766e" : "#e05d44"}
                            stroke="#ffffff"
                            strokeWidth="1.8"
                          >
                            <title>{`${c.quizTitle} — المحاولة ${c.attemptNumber}: ${c.scorePercent}%`}</title>
                          </circle>
                          <text
                            x={c.x}
                            y={c.y - 9}
                            textAnchor="middle"
                            fontSize="9.5"
                            fontWeight="700"
                            fill="#0f231f"
                          >
                            {c.scorePercent}%
                          </text>
                          <text x={c.x} y="194" textAnchor="middle" fontSize="9.5" fill="#5c726b">
                            #{idx + 1}
                          </text>
                        </g>
                      ))}
                    </>
                  );
                })()}
              </svg>
            )}
          </div>
        </div>
      )}

      {/* 3. PER-QUIZ MONITOR TABLE & MISTAKES DRILLDOWN */}
      <div className="quiz-monitor-list">
        <div className="card-header-row" style={{ marginBottom: 10 }}>
          <h3>تفاصيل مراقب الاختبارات والمحاولات والأخطاء ({summary.totalQuizzes})</h3>
        </div>

        {summary.perQuiz.length === 0 ? (
          <p className="empty-state">لا توجد اختبارات مخصصة أو محاولات مسجّلة حتى الآن.</p>
        ) : (
          summary.perQuiz.map((item) => {
            const isExpanded = expandedQuizId === item.quizId;
            return (
              <div key={item.quizId} className="quiz-monitor-card">
                <div className="quiz-monitor-card-top">
                  <div className="quiz-monitor-card-main">
                    <div className="session-card-title-row">
                      <span className="session-title">{item.title}</span>
                      <span
                        className={
                          item.passed
                            ? "status-pill badge-pass"
                            : item.attemptsCount > 0
                              ? "status-pill badge-draft"
                              : "status-pill badge-unwatched"
                        }
                      >
                        {item.passed ? (
                          <>
                            <IconCheckCircle size={12} />
                            <span>مجتاز (أفضل علامة {item.bestScore}%)</span>
                          </>
                        ) : item.attemptsCount > 0 ? (
                          <>
                            <IconAlert size={12} />
                            <span>أفضل علامة {item.bestScore}% (المطلوب {item.passThreshold}%)</span>
                          </>
                        ) : (
                          <>
                            <IconClock size={12} />
                            <span>لم يُحَلّ بعد</span>
                          </>
                        )}
                      </span>
                    </div>

                    <div className="session-meta-row">
                      {item.curriculumLabel && (
                        <span className="breadcrumb-chip">{item.curriculumLabel}</span>
                      )}
                      <span className="date-chip">
                        <span>عدد المحاولات: <strong>{item.attemptsCount}</strong></span>
                      </span>
                      {item.attemptsCount > 0 && (
                        <span className="date-chip">
                          <span>آخر علامة: <strong dir="ltr">{item.latestScore}%</strong></span>
                        </span>
                      )}
                      <span
                        className={
                          item.solutionOpenCount > 0
                            ? "status-pill badge-watched"
                            : "status-pill badge-unwatched"
                        }
                      >
                        <IconEye size={12} />
                        <span>
                          {item.solutionOpenCount > 0
                            ? `الحل النموذجي: فُتح ${item.solutionOpenCount} مرة${
                                item.solutionLastOpenedAt
                                  ? ` (آخر فتح ${formatDateTime(item.solutionLastOpenedAt)})`
                                  : ""
                              }`
                            : "الحل النموذجي: لم يُفتح"}
                        </span>
                      </span>
                    </div>
                  </div>

                  <div className="session-card-actions no-print">
                    {viewerRole === "student" && onTakeQuiz && (
                      <button
                        type="button"
                        className="primary-button btn-sm"
                        onClick={() => onTakeQuiz(item.quizId)}
                      >
                        <span>{item.attemptsCount > 0 ? "إعادة المحاولة" : "بدء الاختبار"}</span>
                      </button>
                    )}
                    {viewerRole === "student" && item.attemptsCount > 0 && onOpenModelSolution && (
                      <button
                        type="button"
                        className="btn-secondary btn-sm"
                        onClick={() => onOpenModelSolution(item.quizId)}
                      >
                        <IconBook size={13} />
                        <span>الحل النموذجي</span>
                      </button>
                    )}
                    {viewerRole === "teacher" && onEditQuiz && (
                      <button
                        type="button"
                        className="btn-secondary btn-sm"
                        onClick={() => onEditQuiz(item.quizId)}
                      >
                        <span>تحرير الاختبار</span>
                      </button>
                    )}
                    {item.attemptsCount > 0 && (
                      <button
                        type="button"
                        className="btn-secondary btn-sm"
                        aria-expanded={isExpanded}
                        onClick={() => setExpandedQuizId(isExpanded ? null : item.quizId)}
                      >
                        <span>{isExpanded ? "إخفاء التفاصيل" : `المحاولات والأخطاء (${item.wrongCountLatest})`}</span>
                        <IconChevronDown
                          size={14}
                          className={isExpanded ? "chevron-icon rotated" : "chevron-icon"}
                        />
                      </button>
                    )}
                  </div>
                </div>

                {isExpanded && renderAttemptDetail(item)}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
};

export default QuizAnalyticsReport;
