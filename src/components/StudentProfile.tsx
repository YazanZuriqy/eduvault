"use client";

import { type FormEvent, useEffect, useMemo, useState } from "react";
import { collection, doc, onSnapshot, query, updateDoc, where } from "firebase/firestore";
import { getFirebaseDb } from "@/utils/firebase";
import { allowAdditionalStudentDevice, unbindStudentDevice } from "@/utils/auth";
import {
  compareSessionsChronological,
  formatArabicDate,
  formatCurriculumBreadcrumb,
  formatSessionDate,
} from "@/utils/dates";
import {
  buildQuizSessionSet,
  computeQuizAnalyticsSummary,
  computeStudentProgress,
  getSessionVisualStatus,
  type QuizAttemptWithId,
  type QuizSolutionViewWithId,
} from "@/utils/progress";
import {
  IconBook,
  IconCalendar,
  IconCheckCircle,
  IconClock,
  IconEdit,
  IconEye,
  IconLayers,
  IconPlus,
  IconPrinter,
  IconQuiz,
  IconTrash,
} from "@/components/Icons";
import DriveFolderExplorer from "@/components/DriveFolderExplorer";
import QuizAnalyticsReport from "@/components/QuizAnalyticsReport";
import type { GroupWithId } from "@/components/GroupManager";
import type { CurriculumTemplateWithId } from "@/utils/curriculum";
import type {
  QuizAttemptDoc,
  QuizDoc,
  QuizSolutionViewDoc,
  SessionDoc,
  StudentCredentialDoc,
  UserDoc,
} from "@/types";

type SessionWithId = SessionDoc & { id: string };
type QuizWithId = QuizDoc & { id: string };

interface StudentProfileProps {
  student: UserDoc;
  studentGroups: GroupWithId[];
  curriculumTemplates?: CurriculumTemplateWithId[];
  onClose: () => void;
  onAddSession: (student: UserDoc) => void;
  onAddQuiz: (student: UserDoc) => void;
  onEditSession: (session: SessionWithId) => void;
  onDeleteSession: (sessionId: string) => void;
  onEditQuiz: (quizId: string) => void;
}

const StudentProfile = ({
  student,
  studentGroups,
  curriculumTemplates = [],
  onClose,
  onAddSession,
  onAddQuiz,
  onEditSession,
  onDeleteSession,
  onEditQuiz,
}: StudentProfileProps) => {
  const [displayName, setDisplayName] = useState(student.displayName);
  const [phone, setPhone] = useState(student.phone ?? "");
  const [parentEmail, setParentEmail] = useState(student.parentEmail ?? "");
  const [gradeLevel, setGradeLevel] = useState(student.gradeLevel ?? "");
  const [sessions, setSessions] = useState<SessionWithId[]>([]);
  const [quizzes, setQuizzes] = useState<QuizWithId[]>([]);
  const [quizAttempts, setQuizAttempts] = useState<QuizAttemptWithId[]>([]);
  const [solutionViews, setSolutionViews] = useState<QuizSolutionViewWithId[]>([]);
  const [credential, setCredential] = useState<StudentCredentialDoc | null>(null);
  const [profileTab, setProfileTab] = useState<"overview" | "quiz-monitor">("overview");
  const [sessionView, setSessionView] = useState<"timeline" | "curriculum">("timeline");
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const db = getFirebaseDb();
    const unsubscribeSessions = onSnapshot(
      query(collection(db, "sessions"), where("studentId", "==", student.uid)),
      (snapshot) => {
        const items = snapshot.docs
          .map((entry) => ({ ...(entry.data() as SessionDoc), id: entry.id }))
          .sort((a, b) => compareSessionsChronological(a, b, "desc"));
        setSessions(items);
      },
    );
    const unsubscribeQuizzes = onSnapshot(
      query(collection(db, "quizzes"), where("studentIds", "array-contains", student.uid)),
      (snapshot) => {
        const items = snapshot.docs
          .map((entry) => ({ ...(entry.data() as QuizDoc), id: entry.id }))
          .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
        setQuizzes(items);
      },
    );
    const unsubscribeCredential = onSnapshot(doc(db, "studentCredentials", student.uid), (snapshot) => {
      setCredential(snapshot.exists() ? (snapshot.data() as StudentCredentialDoc) : null);
    });
    const unsubscribeAttempts = onSnapshot(
      query(collection(db, "quizAttempts"), where("studentId", "==", student.uid)),
      (snapshot) => {
        setQuizAttempts(
          snapshot.docs.map((entry) => ({ ...(entry.data() as QuizAttemptDoc), id: entry.id })),
        );
      },
      () => {
        setQuizAttempts([]);
      },
    );
    const unsubscribeSolutionViews = onSnapshot(
      query(collection(db, "quizSolutionViews"), where("studentId", "==", student.uid)),
      (snapshot) => {
        setSolutionViews(
          snapshot.docs.map((entry) => ({ ...(entry.data() as QuizSolutionViewDoc), id: entry.id })),
        );
      },
      () => {
        setSolutionViews([]);
      },
    );
    return () => {
      unsubscribeSessions();
      unsubscribeQuizzes();
      unsubscribeCredential();
      unsubscribeAttempts();
      unsubscribeSolutionViews();
    };
  }, [student.uid]);

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSaving(true);
    setMessage(null);
    setErrorMessage(null);
    try {
      await updateDoc(doc(getFirebaseDb(), "users", student.uid), {
        displayName: displayName.trim() || student.displayName,
        phone: phone.trim() || null,
        parentEmail: parentEmail.trim().toLowerCase() || null,
        gradeLevel: gradeLevel.trim() || null,
      });
      setMessage("تم حفظ بيانات الطالب بنجاح.");
    } catch {
      setErrorMessage("تعذر حفظ بيانات الطالب.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleUnbindDevice = async () => {
    if (!window.confirm("سيفقد الطالب ارتباطه بكل الأجهزة، وسيُعتمد أول جهاز يسجّل الدخول كجهاز أساسي جديد. متابعة؟")) return;
    setMessage(null);
    setErrorMessage(null);
    try {
      await unbindStudentDevice(student.uid);
      setMessage("تم فك ارتباط الجهاز الحالي. سيُعتمد أول جهاز يسجّل الدخول كجهاز أساسي.");
    } catch {
      setErrorMessage("تعذر فك ارتباط الجهاز.");
    }
  };

  const handleAllowSecondaryDevice = async () => {
    setMessage(null);
    setErrorMessage(null);
    try {
      await allowAdditionalStudentDevice(student.uid);
      setMessage("تم فتح نافذة السماح. أول دخول تالٍ من جهاز مختلف سيُعتمد تلقائيًا كجهاز إضافي.");
    } catch {
      setErrorMessage("تعذر فتح نافذة السماح.");
    }
  };

  const quizSessionIds = useMemo(() => buildQuizSessionSet(quizzes), [quizzes]);
  const stats = useMemo(() => computeStudentProgress(sessions, quizzes), [sessions, quizzes]);
  const quizStats = useMemo(
    () => computeQuizAnalyticsSummary(quizzes, quizAttempts, solutionViews),
    [quizzes, quizAttempts, solutionViews],
  );

  const sessionsByCurriculum = useMemo(() => {
    const grouped: Record<string, SessionWithId[]> = {};
    [...sessions]
      .sort((a, b) => compareSessionsChronological(a, b, "asc"))
      .forEach((session) => {
        const key = formatCurriculumBreadcrumb(session.curriculum);
        (grouped[key] ??= []).push(session);
      });
    return Object.entries(grouped);
  }, [sessions]);

  const renderSessionRow = (session: SessionWithId) => {
    const visualStatus = getSessionVisualStatus(session, quizSessionIds);
    return (
      <li key={session.id} className="session-card-item">
        <div className="session-card-top">
          <div className="session-card-main">
            <div className="session-card-title-row">
              {session.sessionOrder && <span className="session-order-pill">#{session.sessionOrder}</span>}
              <span className="session-title">{session.videoTitle}</span>
              <span className="date-chip">
                <IconCalendar size={12} />
                <span>{formatSessionDate(session)}</span>
              </span>
              {session.groupName && (
                <span className="status-pill badge-group">
                  <IconLayers size={11} />
                  <span>{session.groupName}</span>
                </span>
              )}
            </div>
            <div className="session-meta-row">
              {sessionView === "timeline" && (
                <span className="breadcrumb-chip">{formatCurriculumBreadcrumb(session.curriculum)}</span>
              )}
              {visualStatus === "completed" ? (
                <span className="status-pill badge-pass">
                  <IconCheckCircle size={12} />
                  <span>
                    {session.quizPassed && typeof session.quizScore === "number"
                      ? `مكتمل (${session.quizScore}%)`
                      : "مكتمل"}
                  </span>
                </span>
              ) : visualStatus === "watched_needs_quiz" ? (
                <span className="status-pill badge-watched">
                  <IconEye size={12} />
                  <span>شوهدت {formatArabicDate(session.watchedAt!)} · بانتظار الاختبار</span>
                </span>
              ) : (
                <span className="status-pill badge-unwatched">
                  <IconClock size={12} />
                  <span>لم تُشاهد</span>
                </span>
              )}
            </div>
          </div>
          <div className="list-row-actions no-print">
            <button type="button" className="btn-secondary btn-sm" onClick={() => onEditSession(session)}>
              <IconEdit size={13} />
              <span>تعديل</span>
            </button>
            <button type="button" className="btn-danger btn-sm" onClick={() => onDeleteSession(session.id)}>
              <IconTrash size={13} />
            </button>
          </div>
        </div>
      </li>
    );
  };

  return (
    <section className="student-profile" aria-label={`ملف ${student.displayName}`}>
      <header className="student-profile-header">
        <div>
          <h2>ملف الطالب: {student.displayName}</h2>
          <p className="student-profile-header-meta">
            <bdi dir="ltr">{student.email}</bdi>
            {student.gradeLevel ? ` · ${student.gradeLevel}` : ""}
          </p>
          {studentGroups.length > 0 && (
            <div className="session-meta-row" style={{ marginTop: 8 }}>
              {studentGroups.map((group) => (
                <span key={group.id} className="status-pill badge-group">
                  <IconLayers size={12} />
                  <span>{group.name}</span>
                </span>
              ))}
            </div>
          )}
        </div>
        <div className="form-actions-row no-print">
          <button type="button" className="btn-secondary btn-sm" onClick={() => window.print()}>
            <IconPrinter size={14} />
            <span>طباعة التقرير</span>
          </button>
          <button type="button" className="btn-secondary btn-sm" onClick={onClose}>
            إغلاق الملف
          </button>
        </div>
      </header>

      <div className="student-report-grid">
        <div>
          <strong>{stats.progressPct}%</strong>
          <span>إنجاز الحصص ({stats.completedCount} / {stats.totalSessions})</span>
        </div>
        <div>
          <strong>{quizStats.quizProgressPct}%</strong>
          <span>إنجاز الاختبارات ({quizStats.passedQuizzesCount} / {quizStats.totalQuizzes})</span>
        </div>
        <div>
          <strong>{quizStats.averageBestScore !== null ? `${quizStats.averageBestScore}%` : "—"}</strong>
          <span>متوسط العلامات · {quizStats.totalAttempts} محاولة</span>
        </div>
        <div>
          <strong>{quizStats.totalModelSolutionOpens}</strong>
          <span>مرات فتح الحلول النموذجية</span>
        </div>
      </div>

      <div className="student-profile-actions no-print">
        <div className="segmented-control" role="tablist" aria-label="أقسام ملف الطالب">
          <button
            type="button"
            role="tab"
            aria-selected={profileTab === "overview"}
            className={profileTab === "overview" ? "segmented-btn active" : "segmented-btn"}
            onClick={() => setProfileTab("overview")}
          >
            <IconBook size={14} />
            <span>الحصص والبيانات</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={profileTab === "quiz-monitor"}
            className={profileTab === "quiz-monitor" ? "segmented-btn active" : "segmented-btn"}
            onClick={() => setProfileTab("quiz-monitor")}
          >
            <IconQuiz size={14} />
            <span>مراقب الاختبارات والتقرير الإحصائي ({quizStats.totalAttempts})</span>
          </button>
        </div>

        <button type="button" className="primary-button" onClick={() => onAddSession(student)}>
          <IconPlus size={15} />
          <span>ربط حصة فيديو لهذا الطالب</span>
        </button>
        <button type="button" className="btn-secondary" onClick={() => onAddQuiz(student)}>
          <IconQuiz size={15} />
          <span>بناء اختبار لهذا الطالب</span>
        </button>
      </div>

      {profileTab === "quiz-monitor" && (
        <QuizAnalyticsReport
          assignedQuizzes={quizzes}
          attempts={quizAttempts}
          solutionViews={solutionViews}
          viewerRole="teacher"
          onEditQuiz={onEditQuiz}
        />
      )}

      {profileTab === "overview" && (
      <div className="student-profile-columns">
        <form className="link-form no-print" onSubmit={(event) => void handleSave(event)}>
          <h3>بيانات الحساب والأجهزة</h3>
          <label className="field">
            <span>الاسم الكامل</span>
            <input value={displayName} onChange={(event) => setDisplayName(event.target.value)} />
          </label>
          <label className="field">
            <span>رقم الهاتف</span>
            <input value={phone} onChange={(event) => setPhone(event.target.value)} dir="ltr" />
          </label>
          <label className="field">
            <span>بريد ولي الأمر</span>
            <input value={parentEmail} onChange={(event) => setParentEmail(event.target.value)} dir="ltr" />
          </label>
          <label className="field">
            <span>المرحلة الدراسية</span>
            {curriculumTemplates.length > 0 ? (
              <select value={gradeLevel} onChange={(event) => setGradeLevel(event.target.value)}>
                <option value="">غير محددة</option>
                {gradeLevel && !curriculumTemplates.some((t) => t.name === gradeLevel) && (
                  <option value={gradeLevel}>{gradeLevel} (تسمية سابقة)</option>
                )}
                {curriculumTemplates.map((tpl) => (
                  <option key={tpl.id} value={tpl.name}>
                    {tpl.name}
                  </option>
                ))}
              </select>
            ) : (
              <input value={gradeLevel} onChange={(event) => setGradeLevel(event.target.value)} />
            )}
          </label>
          <label className="field">
            <span>معرّف مجلد Google Drive</span>
            <input value={student.driveFolderId ?? "لم يُنشأ بعد"} readOnly dir="ltr" />
          </label>

          {student.studentCode && (
            <div className="activation-code-box">
              <span>رمز الطالب</span>
              <code dir="ltr">{student.studentCode}</code>
            </div>
          )}

          {credential?.activationCode && (
            <div className="activation-code-box">
              <span>كلمة المرور المؤقتة (حساب سابق)</span>
              <code dir="ltr">{credential.activationCode}</code>
              <small>تُستخدم مرة واحدة عند أول دخول، ثم يختار الطالب كلمة مروره الخاصة.</small>
            </div>
          )}

          <div className="device-status-grid">
            <div className="device-status-row">
              <span>الجهاز الأساسي</span>
              <strong>{student.primaryDeviceId ?? student.deviceId ? "مرتبط" : "غير مرتبط"}</strong>
            </div>
            <div className="device-status-row">
              <span>الجهاز الإضافي</span>
              <strong>
                {student.secondaryDeviceId
                  ? "مرتبط"
                  : student.secondaryDeviceWindowOpen
                    ? "بانتظار أول دخول"
                    : "غير مفعل"}
              </strong>
            </div>
          </div>

          <div className="device-control">
            <button type="button" className="btn-secondary btn-sm" onClick={() => void handleUnbindDevice()}>
              فكّ ارتباط الأجهزة
            </button>
            <button type="button" className="btn-secondary btn-sm" onClick={() => void handleAllowSecondaryDevice()}>
              السماح بجهاز إضافي
            </button>
          </div>

          {errorMessage && <p className="auth-error">{errorMessage}</p>}
          {message && <p className="form-feedback">{message}</p>}

          <button className="primary-button" type="submit" disabled={isSaving}>
            {isSaving ? "جارٍ الحفظ..." : "حفظ بيانات الطالب"}
          </button>
        </form>

        <div className="student-activity">
          <div className="quiz-library-header">
            <h3>الحصص المسجلة ({sessions.length})</h3>
            <div className="segmented-control no-print" role="tablist" aria-label="عرض حصص الطالب">
              <button
                type="button"
                role="tab"
                aria-selected={sessionView === "timeline"}
                className={sessionView === "timeline" ? "segmented-btn active" : "segmented-btn"}
                onClick={() => setSessionView("timeline")}
              >
                <IconCalendar size={13} />
                <span>بالتاريخ</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={sessionView === "curriculum"}
                className={sessionView === "curriculum" ? "segmented-btn active" : "segmented-btn"}
                onClick={() => setSessionView("curriculum")}
              >
                <IconBook size={13} />
                <span>بالمسار</span>
              </button>
            </div>
          </div>

          {sessions.length === 0 ? (
            <p className="empty-state">لا توجد جلسات مخصصة لهذا الطالب بعد.</p>
          ) : sessionView === "timeline" ? (
            <ul className="session-list">{sessions.map(renderSessionRow)}</ul>
          ) : (
            <div className="session-manager">
              {sessionsByCurriculum.map(([path, items]) => (
                <div key={path} className="session-subgroup">
                  <p className="session-subgroup-title">
                    {path} ({items.length})
                  </p>
                  <ul className="session-list">{items.map(renderSessionRow)}</ul>
                </div>
              ))}
            </div>
          )}

          <h3>الاختبارات المكلّف بها ({quizzes.length})</h3>
          {quizzes.length === 0 ? (
            <p className="empty-state">لا توجد اختبارات مكلّف بها هذا الطالب بعد.</p>
          ) : (
            <ul className="session-list">
              {quizzes.map((quiz) => (
                <li key={quiz.id} className="list-row">
                  <div className="list-row-info">
                    <span className="session-title">{quiz.title || "اختبار بلا عنوان"}</span>
                    <span className={quiz.status === "draft" ? "status-pill badge-draft" : "status-pill badge-pass"}>
                      {quiz.status === "draft" ? "مسودة" : "منشور"}
                    </span>
                    <span className="student-email">
                      {quiz.type === "comprehensive" ? "شامل" : "يومي"} · {quiz.questions.length} سؤال
                    </span>
                    {quiz.createdAt && (
                      <span className="date-chip">
                        <IconCalendar size={12} />
                        <span>{formatArabicDate(quiz.createdAt)}</span>
                      </span>
                    )}
                  </div>
                  <div className="list-row-actions no-print">
                    <button type="button" className="btn-secondary btn-sm" onClick={() => onEditQuiz(quiz.id)}>
                      <IconEdit size={13} />
                      <span>تحرير</span>
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {student.driveFolderId && (
            <div className="no-print">
              <h3 style={{ marginBottom: 10 }}>ملفات الطالب على Google Drive</h3>
              <DriveFolderExplorer rootFolderId={student.driveFolderId} />
            </div>
          )}
        </div>
      </div>
      )}
    </section>
  );
};

export default StudentProfile;
