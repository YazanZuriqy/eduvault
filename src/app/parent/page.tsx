"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { collection, getDocs, limit, query, where } from "firebase/firestore";
import { getFirebaseDb } from "@/utils/firebase";
import { compareSessionsChronological, formatCurriculumBreadcrumb, formatSessionDate } from "@/utils/dates";
import {
  computeQuizAnalyticsSummary,
  computeStudentProgress,
  type QuizAttemptWithId,
  type QuizSolutionViewWithId,
} from "@/utils/progress";
import { IconPrinter } from "@/components/Icons";
import QuizAnalyticsReport from "@/components/QuizAnalyticsReport";
import type { QuizAttemptDoc, QuizSolutionViewDoc, SessionDoc, UserDoc } from "@/types";

interface ParentData {
  student: UserDoc;
  sessions: (SessionDoc & { id: string })[];
  quizAttempts: QuizAttemptWithId[];
  solutionViews: QuizSolutionViewWithId[];
}

const ParentPortalContent = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const emailParam = searchParams.get("email") ?? "";

  const [inputEmail, setInputEmail] = useState(emailParam);
  const [childrenReports, setChildrenReports] = useState<ParentData[]>([]);
  const [selectedChildIdx, setSelectedChildIdx] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const data = childrenReports[selectedChildIdx] ?? null;

  useEffect(() => {
    if (emailParam) void handleLookup(emailParam);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [emailParam]);

  const handleLookup = async (lookupEmail: string) => {
    const rawTrimmed = lookupEmail.trim();
    const normalized = rawTrimmed.toLowerCase();
    if (!normalized) return;
    setIsLoading(true);
    setError(null);
    setChildrenReports([]);
    setSelectedChildIdx(0);

    try {
      const db = getFirebaseDb();

      const findStudents = (emailVal: string) =>
        getDocs(
          query(
            collection(db, "users"),
            where("parentEmail", "==", emailVal),
            where("role", "==", "student"),
            limit(10),
          ),
        );

      let studentsSnap = await findStudents(normalized);
      if (studentsSnap.empty && rawTrimmed !== normalized) {
        studentsSnap = await findStudents(rawTrimmed);
      }

      if (studentsSnap.empty) {
        setError("لم يتم العثور على طالب مرتبط بهذا البريد الإلكتروني. تأكد من تسجيل البريد لدى المعلّم.");
        return;
      }

      const reports: ParentData[] = await Promise.all(
        studentsSnap.docs.map(async (studentDoc) => {
          const student = { ...(studentDoc.data() as UserDoc), uid: studentDoc.id };
          const [sessionsSnap, attemptsSnap, viewsSnap] = await Promise.all([
            getDocs(query(collection(db, "sessions"), where("studentId", "==", student.uid), limit(500))),
            getDocs(
              query(collection(db, "quizAttempts"), where("studentId", "==", student.uid), limit(500)),
            ).catch(() => null),
            getDocs(
              query(collection(db, "quizSolutionViews"), where("studentId", "==", student.uid), limit(500)),
            ).catch(() => null),
          ]);
          const sessions = sessionsSnap.docs
            .map((d) => ({ ...(d.data() as SessionDoc), id: d.id }))
            .sort((a, b) => compareSessionsChronological(a, b, "asc"));
          const quizAttempts: QuizAttemptWithId[] = attemptsSnap
            ? attemptsSnap.docs.map((d) => ({ ...(d.data() as QuizAttemptDoc), id: d.id }))
            : [];
          const solutionViews: QuizSolutionViewWithId[] = viewsSnap
            ? viewsSnap.docs.map((d) => ({ ...(d.data() as QuizSolutionViewDoc), id: d.id }))
            : [];
          return { student, sessions, quizAttempts, solutionViews };
        }),
      );

      setChildrenReports(reports);
    } catch {
      setError("تعذر جلب بيانات الطالب. تأكد من البريد الإلكتروني أو من صلاحيات الدخول وحاول مجددًا.");
    } finally {
      setIsLoading(false);
    }
  };

  const stats = computeStudentProgress(data?.sessions ?? []);
  const quizStats = computeQuizAnalyticsSummary([], data?.quizAttempts ?? [], data?.solutionViews ?? []);

  const R = 48;
  const C = 2 * Math.PI * R;
  const dashOffset = C - (C * stats.progressPct) / 100;
  const quizDashOffset = C - (C * quizStats.quizProgressPct) / 100;

  return (
    <main className="parent-shell">
      <div className="parent-inner">
        <header className="parent-header">
          <div>
            <h1 className="parent-heading">بوابة ولي الأمر — متابعة تقدم الطالب</h1>
          </div>
          <div className="form-actions-row no-print">
            {data && (
              <button type="button" className="studio-topbar-btn" onClick={() => window.print()}>
                <IconPrinter size={15} />
                <span>طباعة التقرير</span>
              </button>
            )}
            <button type="button" className="studio-topbar-btn" onClick={() => router.push("/auth")}>
              العودة إلى الدخول
            </button>
          </div>
        </header>

        <section className="parent-lookup-card no-print">
          <p className="parent-hint">
            أدخل البريد الإلكتروني لولي الأمر المسجّل لدى المعلّم لعرض تقرير تقدّم الطالب والحصص بالتواريخ.
          </p>
          <form
            className="parent-lookup-form"
            onSubmit={(e) => {
              e.preventDefault();
              void handleLookup(inputEmail);
            }}
          >
            <input
              type="email"
              className="parent-lookup-input"
              placeholder="parent@example.com"
              dir="ltr"
              value={inputEmail}
              onChange={(e) => setInputEmail(e.target.value)}
              required
            />
            <button type="submit" className="primary-button" disabled={isLoading}>
              {isLoading ? "جارٍ البحث..." : "عرض التقرير"}
            </button>
          </form>
          {error && (
            <p className="auth-error" style={{ marginTop: 12 }}>
              {error}
            </p>
          )}
        </section>

        {childrenReports.length > 1 && (
          <div className="segmented-control no-print" role="tablist" aria-label="اختيار الطالب" style={{ marginBottom: 16 }}>
            {childrenReports.map((item, idx) => (
              <button
                key={item.student.uid}
                type="button"
                role="tab"
                aria-selected={selectedChildIdx === idx}
                className={selectedChildIdx === idx ? "segmented-btn active" : "segmented-btn"}
                onClick={() => setSelectedChildIdx(idx)}
              >
                {item.student.displayName}
              </button>
            ))}
          </div>
        )}

        {data && (
          <section className="parent-report">
            <div className="parent-student-strip">
              <div className="parent-student-avatar" aria-hidden="true">
                {data.student.displayName.charAt(0).toUpperCase()}
              </div>
              <div>
                <h2 className="parent-student-name">{data.student.displayName}</h2>
                <p className="parent-student-meta">
                  {data.student.gradeLevel ?? "المرحلة غير محددة"} · <bdi dir="ltr">{data.student.email}</bdi>
                </p>
              </div>
              {data.student.studentPremiumActive &&
                data.student.studentPremiumExpiresAt &&
                data.student.studentPremiumExpiresAt > Date.now() && (
                  <span className="parent-premium-badge">اشتراك مميّز فعّال</span>
                )}
            </div>

            <div className="parent-kpi-row">
              <div className="student-dual-rings">
                <div className="parent-ring-wrap">
                  <svg width="120" height="120" viewBox="0 0 120 120" aria-hidden="true">
                    <circle cx="60" cy="60" r={R} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="9" />
                    <circle
                      cx="60"
                      cy="60"
                      r={R}
                      fill="none"
                      stroke="#d4ef58"
                      strokeWidth="9"
                      strokeLinecap="round"
                      strokeDasharray={C}
                      strokeDashoffset={dashOffset}
                      transform="rotate(-90 60 60)"
                      style={{ transition: "stroke-dashoffset 850ms cubic-bezier(0.22,1,0.36,1)" }}
                    />
                  </svg>
                  <div className="parent-ring-label">
                    <span className="parent-ring-pct">{stats.progressPct}%</span>
                    <span className="parent-ring-sub">إنجاز الحصص</span>
                  </div>
                </div>

                <div className="parent-ring-wrap">
                  <svg width="120" height="120" viewBox="0 0 120 120" aria-hidden="true">
                    <circle cx="60" cy="60" r={R} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="9" />
                    <circle
                      cx="60"
                      cy="60"
                      r={R}
                      fill="none"
                      stroke="#38bdf8"
                      strokeWidth="9"
                      strokeLinecap="round"
                      strokeDasharray={C}
                      strokeDashoffset={quizDashOffset}
                      transform="rotate(-90 60 60)"
                      style={{ transition: "stroke-dashoffset 850ms cubic-bezier(0.22,1,0.36,1)" }}
                    />
                  </svg>
                  <div className="parent-ring-label">
                    <span className="parent-ring-pct">{quizStats.quizProgressPct}%</span>
                    <span className="parent-ring-sub">إنجاز الاختبارات</span>
                  </div>
                </div>
              </div>

              <div className="parent-kpi-grid">
                <div className="parent-kpi-cell">
                  <strong>{stats.completedCount} / {stats.totalSessions}</strong>
                  <span>حصص مكتملة</span>
                </div>
                <div className="parent-kpi-cell">
                  <strong>{quizStats.passedQuizzesCount} / {quizStats.totalQuizzes}</strong>
                  <span>اختبارات مجتازة</span>
                </div>
                <div className="parent-kpi-cell parent-kpi-cell--accent">
                  <strong>
                    {quizStats.averageBestScore !== null
                      ? `${quizStats.averageBestScore}%`
                      : stats.averageQuizScore !== null
                        ? `${stats.averageQuizScore}%`
                        : "—"}
                  </strong>
                  <span>متوسط علامات الاختبارات</span>
                </div>
                <div className="parent-kpi-cell">
                  <strong>{quizStats.totalAttempts}</strong>
                  <span>إجمالي المحاولات · {quizStats.totalModelSolutionOpens} فتح حل</span>
                </div>
              </div>
            </div>

            <div className="parent-sessions-wrap">
              <h3 className="parent-section-title">سجلّ الحصص التفصيلي</h3>
              {data.sessions.length === 0 ? (
                <p className="parent-hint">لم يتم تعيين أي جلسات لهذا الطالب بعد.</p>
              ) : (
                <table className="parent-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>عنوان الحصة</th>
                      <th>المسار / الدرس</th>
                      <th>تاريخ الحصة</th>
                      <th>المشاهدة</th>
                      <th>الاختبار / الدرجة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.sessions.map((session, index) => (
                      <tr key={session.id}>
                        <td className="parent-td-num">{index + 1}</td>
                        <td className="parent-td-title">{session.videoTitle}</td>
                        <td className="parent-td-meta">{formatCurriculumBreadcrumb(session.curriculum)}</td>
                        <td className="parent-td-date">{formatSessionDate(session)}</td>
                        <td>
                          {session.watchedAt || session.completedAt ? (
                            <span className="parent-badge parent-badge--watched">شوهدت</span>
                          ) : (
                            <span className="parent-badge parent-badge--pending">لم تُشاهد</span>
                          )}
                        </td>
                        <td>
                          {session.quizPassed ? (
                            <span className="parent-badge parent-badge--pass">
                              {typeof session.quizScore === "number" ? `مجتاز (${session.quizScore}%)` : "مجتاز"}
                            </span>
                          ) : typeof session.quizScore === "number" ? (
                            <span className="parent-badge parent-badge--fail">محاولة ({session.quizScore}%)</span>
                          ) : (
                            <span className="parent-badge parent-badge--pending">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="parent-quiz-report-wrap">
              <h3 className="parent-section-title">التقرير الإحصائي المفصّل للاختبارات والمحاولات</h3>
              <QuizAnalyticsReport
                assignedQuizzes={[]}
                attempts={data.quizAttempts}
                solutionViews={data.solutionViews}
                viewerRole="parent"
              />
            </div>

            <p className="parent-disclaimer">
              هذه بوابة متابعة للقراءة فقط · البيانات تُحدَّث لحظيًا من منصة EduVault.
            </p>
          </section>
        )}
      </div>
    </main>
  );
};

const ParentPortalPage = () => (
  <Suspense
    fallback={
      <main className="parent-shell">
        <div className="parent-inner">
          <p className="parent-hint">جارٍ التحميل...</p>
        </div>
      </main>
    }
  >
    <ParentPortalContent />
  </Suspense>
);

export default ParentPortalPage;
