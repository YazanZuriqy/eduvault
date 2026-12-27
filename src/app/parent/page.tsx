"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { collection, getDocs, query, where } from "firebase/firestore";
import { getFirebaseDb } from "@/utils/firebase";
import { compareSessionsChronological, formatCurriculumBreadcrumb, formatSessionDate } from "@/utils/dates";
import type { SessionDoc, UserDoc } from "@/types";

interface ParentData {
  student: UserDoc;
  sessions: (SessionDoc & { id: string })[];
}

const ParentPortalContent = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const emailParam = searchParams.get("email") ?? "";

  const [inputEmail, setInputEmail] = useState(emailParam);
  const [data, setData] = useState<ParentData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (emailParam) void handleLookup(emailParam);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [emailParam]);

  const handleLookup = async (lookupEmail: string) => {
    const normalized = lookupEmail.trim().toLowerCase();
    if (!normalized) return;
    setIsLoading(true);
    setError(null);
    setData(null);

    try {
      const db = getFirebaseDb();

      const studentsSnap = await getDocs(
        query(collection(db, "users"), where("parentEmail", "==", normalized), where("role", "==", "student")),
      );

      if (studentsSnap.empty) {
        setError("لم يتم العثور على طالب مرتبط بهذا البريد الإلكتروني.");
        return;
      }

      const student = studentsSnap.docs[0].data() as UserDoc;

      const sessionsSnap = await getDocs(
        query(collection(db, "sessions"), where("studentId", "==", student.uid)),
      );
      const sessions = sessionsSnap.docs
        .map((d) => ({ ...(d.data() as SessionDoc), id: d.id }))
        .sort((a, b) => compareSessionsChronological(a, b, "asc"));

      setData({ student, sessions });
    } catch {
      setError("تعذر جلب بيانات الطالب. تأكد من البريد الإلكتروني أو من صلاحيات الدخول وحاول مجددًا.");
    } finally {
      setIsLoading(false);
    }
  };

  const totalSessions = data?.sessions.length ?? 0;
  const watched = data?.sessions.filter((s) => s.watchedAt).length ?? 0;
  const passed = data?.sessions.filter((s) => s.quizPassed).length ?? 0;
  const progressPct = totalSessions ? Math.round((passed / totalSessions) * 100) : 0;

  const R = 48;
  const C = 2 * Math.PI * R;
  const dashOffset = C - (C * progressPct) / 100;

  return (
    <main className="parent-shell">
      <div className="parent-inner">
        <header className="parent-header">
          <div>
            <h1 className="parent-heading">بوابة ولي الأمر — متابعة تقدم الطالب</h1>
          </div>
          <button type="button" className="studio-topbar-btn" onClick={() => router.push("/auth")}>
            العودة إلى الدخول
          </button>
        </header>

        <section className="parent-lookup-card">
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
                    style={{ transition: "stroke-dashoffset 900ms cubic-bezier(0.22,1,0.36,1)" }}
                  />
                </svg>
                <div className="parent-ring-label">
                  <span className="parent-ring-pct">{progressPct}%</span>
                  <span className="parent-ring-sub">إنجاز</span>
                </div>
              </div>

              <div className="parent-kpi-grid">
                <div className="parent-kpi-cell">
                  <strong>{totalSessions}</strong>
                  <span>إجمالي الحصص</span>
                </div>
                <div className="parent-kpi-cell">
                  <strong>{watched}</strong>
                  <span>تمت مشاهدتها</span>
                </div>
                <div className="parent-kpi-cell parent-kpi-cell--accent">
                  <strong>{passed}</strong>
                  <span>اختبارات مجتازة</span>
                </div>
                <div className="parent-kpi-cell">
                  <strong>{totalSessions - passed}</strong>
                  <span>متبقية</span>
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
                      <th>الاختبار</th>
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
                          {session.watchedAt ? (
                            <span className="parent-badge parent-badge--watched">شوهدت</span>
                          ) : (
                            <span className="parent-badge parent-badge--pending">لم تُشاهد</span>
                          )}
                        </td>
                        <td>
                          {session.quizPassed ? (
                            <span className="parent-badge parent-badge--pass">مجتاز</span>
                          ) : (
                            <span className="parent-badge parent-badge--fail">لم يُجتز</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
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
