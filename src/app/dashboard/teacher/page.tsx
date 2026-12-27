"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
  where,
} from "firebase/firestore";
import { getFirebaseDb } from "@/utils/firebase";
import { logoutUser } from "@/utils/auth";
import { useAuthUser } from "@/utils/useAuthUser";
import { formatArabicDate, getSessionIsoDate, toIsoDateInput } from "@/utils/dates";
import { extractDriveFileId } from "@/utils/media";
import {
  IconBook,
  IconCalendar,
  IconLogout,
  IconPlus,
  IconQuiz,
  IconShield,
  IconUsers,
  IconVideo,
} from "@/components/Icons";
import QuizBuilder from "@/components/QuizBuilder";
import StudentManager from "@/components/StudentManager";
import SessionManager from "@/components/SessionManager";
import TeacherInviteManager from "@/components/TeacherInviteManager";
import type { SessionDoc, UserDoc } from "@/types";

type SessionWithId = SessionDoc & { id: string };
type Workspace = "overview" | "sessions" | "students" | "quiz" | "teachers";

const TeacherDashboardPage = () => {
  const router = useRouter();
  const { firebaseUser, userDoc, isLoading } = useAuthUser();
  const sessionFormRef = useRef<HTMLElement | null>(null);

  const [students, setStudents] = useState<UserDoc[]>([]);
  const [sessions, setSessions] = useState<SessionWithId[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [videoTitle, setVideoTitle] = useState("");
  const [driveFileId, setDriveFileId] = useState("");
  const [sessionDate, setSessionDate] = useState(() => toIsoDateInput());
  const [sessionOrder, setSessionOrder] = useState("");
  const [sessionDescription, setSessionDescription] = useState("");
  const [isLinking, setIsLinking] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [sessionTrack, setSessionTrack] = useState<"foundation" | "term">("term");
  const [sessionTerm, setSessionTerm] = useState("الفصل الأول");
  const [sessionUnit, setSessionUnit] = useState("");
  const [sessionLesson, setSessionLesson] = useState("");
  const [workspace, setWorkspace] = useState<Workspace>("overview");
  const [quizStudentId, setQuizStudentId] = useState<string | undefined>();
  const [quizToEditId, setQuizToEditId] = useState<string | undefined>();

  useEffect(() => {
    if (!isLoading && (!firebaseUser || userDoc?.role !== "teacher")) {
      router.replace("/auth");
    }
  }, [isLoading, firebaseUser, userDoc, router]);

  useEffect(() => {
    if (userDoc?.role !== "teacher") return;

    const db = getFirebaseDb();
    const studentsQuery = query(collection(db, "users"), where("role", "==", "student"));
    const unsubscribeStudents = onSnapshot(studentsQuery, (snapshot) => {
      const loaded = snapshot.docs
        .map((docSnapshot) => docSnapshot.data() as UserDoc)
        .sort((a, b) => a.displayName.localeCompare(b.displayName, "ar"));
      setStudents(loaded);
    });

    const sessionsQuery = query(collection(db, "sessions"), orderBy("createdAt", "desc"));
    const unsubscribeSessions = onSnapshot(sessionsQuery, (snapshot) => {
      setSessions(
        snapshot.docs.map((docSnapshot) => ({ ...(docSnapshot.data() as SessionDoc), id: docSnapshot.id })),
      );
    });

    return () => {
      unsubscribeStudents();
      unsubscribeSessions();
    };
  }, [userDoc]);

  const resetSessionForm = () => {
    setEditingSessionId(null);
    setVideoTitle("");
    setDriveFileId("");
    setSessionDate(toIsoDateInput());
    setSessionOrder("");
    setSessionDescription("");
    setSessionUnit("");
    setSessionLesson("");
  };

  const handleLinkVideo = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFeedback(null);
    setFeedbackError(null);

    if (!selectedStudentId || !videoTitle.trim() || !driveFileId.trim()) {
      setFeedbackError("يرجى اختيار الطالب وتعبئة عنوان الجلسة ومعرّف ملف Google Drive.");
      return;
    }

    setIsLinking(true);

    try {
      const selectedStudent = students.find((student) => student.uid === selectedStudentId);
      const parsedOrder = sessionOrder.trim() ? Math.max(1, Math.round(Number(sessionOrder))) : undefined;
      const cleanDate = sessionDate.trim() || toIsoDateInput();
      const cleanDescription = sessionDescription.trim();
      const curriculum: NonNullable<SessionDoc["curriculum"]> = {
        track: sessionTrack,
        ...(sessionTrack === "term" ? { term: sessionTerm.trim() || "الفصل الأول" } : {}),
        ...(sessionUnit.trim() ? { unit: sessionUnit.trim() } : {}),
        ...(sessionLesson.trim() ? { lesson: sessionLesson.trim() } : {}),
      };

      const cleanedDriveId = extractDriveFileId(driveFileId);

      if (editingSessionId) {
        // عند التعديل نحفظ الحقول المُعدَّلة فقط دون المساس بحالة اجتياز الاختبار (quizPassed)
        // أو تاريخ المشاهدة (watchedAt) أو تاريخ الإنشاء الأصلي (createdAt) لئلا يفقد الطالب تقدّمه.
        await updateDoc(doc(getFirebaseDb(), "sessions", editingSessionId), {
          studentId: selectedStudentId,
          gradeLevel: selectedStudent?.gradeLevel ? selectedStudent.gradeLevel : deleteField(),
          videoTitle: videoTitle.trim(),
          driveFileId: cleanedDriveId,
          sessionDate: cleanDate,
          sessionOrder: parsedOrder && !Number.isNaN(parsedOrder) ? parsedOrder : deleteField(),
          description: cleanDescription ? cleanDescription : deleteField(),
          curriculum,
        });
        resetSessionForm();
        setFeedback("تم تحديث بيانات الجلسة بنجاح مع الحفاظ الكامل على تقدّم الطالب.");
      } else {
        const newSession: Omit<SessionDoc, "sessionId"> = {
          studentId: selectedStudentId,
          ...(selectedStudent?.gradeLevel ? { gradeLevel: selectedStudent.gradeLevel } : {}),
          videoTitle: videoTitle.trim(),
          driveFileId: cleanedDriveId,
          quizPassed: false,
          sessionDate: cleanDate,
          ...(parsedOrder && !Number.isNaN(parsedOrder) ? { sessionOrder: parsedOrder } : {}),
          ...(cleanDescription ? { description: cleanDescription } : {}),
          curriculum,
          createdAt: Date.now(),
        };
        await addDoc(collection(getFirebaseDb(), "sessions"), newSession);
        resetSessionForm();
        setFeedback("تم ربط الجلسة الجديدة بالطالب بنجاح.");
      }
    } catch {
      setFeedbackError("تعذر حفظ الجلسة. تحقق من الاتصال وحاول مرة أخرى.");
    } finally {
      setIsLinking(false);
    }
  };

  const handleEditSession = (session: SessionWithId) => {
    setSelectedStudentId(session.studentId);
    setVideoTitle(session.videoTitle);
    setDriveFileId(session.driveFileId);
    setSessionDate(getSessionIsoDate(session));
    setSessionOrder(session.sessionOrder ? String(session.sessionOrder) : "");
    setSessionDescription(session.description ?? "");
    setEditingSessionId(session.id);
    setSessionTrack(session.curriculum?.track ?? "term");
    setSessionTerm(session.curriculum?.term ?? "الفصل الأول");
    setSessionUnit(session.curriculum?.unit ?? "");
    setSessionLesson(session.curriculum?.lesson ?? "");
    setFeedback(null);
    setFeedbackError(null);
    setWorkspace("sessions");
    window.setTimeout(() => {
      sessionFormRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  };

  const handleCopySession = async (session: SessionWithId) => {
    setFeedback(null);
    setFeedbackError(null);
    try {
      await addDoc(collection(getFirebaseDb(), "sessions"), {
        studentId: session.studentId,
        ...(session.gradeLevel ? { gradeLevel: session.gradeLevel } : {}),
        videoTitle: `${session.videoTitle} (نسخة)`,
        driveFileId: session.driveFileId,
        quizPassed: false,
        sessionDate: getSessionIsoDate(session),
        ...(session.sessionOrder ? { sessionOrder: session.sessionOrder + 1 } : {}),
        ...(session.description ? { description: session.description } : {}),
        ...(session.curriculum ? { curriculum: session.curriculum } : {}),
        createdAt: Date.now(),
      });
      setFeedback("تم إنشاء نسخة من الجلسة مع الاحتفاظ بالتصنيف المنهجي والتاريخ.");
    } catch {
      setFeedbackError("تعذر نسخ الجلسة.");
    }
  };

  const handleDeleteSession = async (sessionId: string) => {
    if (!window.confirm("هل أنت متأكد من حذف هذه الجلسة نهائيًا؟ لن يتمكن الطالب من مشاهدتها بعد الحذف.")) return;
    await deleteDoc(doc(getFirebaseDb(), "sessions", sessionId));
    if (editingSessionId === sessionId) resetSessionForm();
  };

  const openStudentSession = (student: UserDoc) => {
    resetSessionForm();
    setSelectedStudentId(student.uid);
    setWorkspace("sessions");
    window.setTimeout(() => {
      sessionFormRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  };

  const openStudentQuiz = (student: UserDoc) => {
    setQuizToEditId(undefined);
    setQuizStudentId(student.uid);
    setWorkspace("quiz");
  };

  const openQuizForEdit = (quizId: string) => {
    setQuizStudentId(undefined);
    setQuizToEditId(quizId);
    setWorkspace("quiz");
  };

  if (isLoading || userDoc?.role !== "teacher") {
    return (
      <main className="dashboard-shell">
        <div className="studio-container">
          <p className="empty-state">جارٍ التحقق من الصلاحيات...</p>
        </div>
      </main>
    );
  }

  const passedCount = sessions.filter((s) => s.quizPassed).length;
  const watchedCount = sessions.filter((s) => s.watchedAt).length;
  const studentNameById = new Map(students.map((student) => [student.uid, student.displayName]));

  const recentThreshold = Date.now() - 14 * 24 * 60 * 60 * 1000;
  const recentActivity = [
    ...sessions
      .filter((s) => s.createdAt > recentThreshold)
      .map((s) => ({
        id: `new-${s.id}`,
        kind: "new" as const,
        label: `حصة مضافة: ${s.videoTitle}`,
        studentName: studentNameById.get(s.studentId) ?? "طالب",
        ts: s.createdAt,
      })),
    ...sessions
      .filter((s) => s.watchedAt && s.watchedAt > recentThreshold)
      .map((s) => ({
        id: `watch-${s.id}`,
        kind: "watch" as const,
        label: `تمت مشاهدة: ${s.videoTitle}`,
        studentName: studentNameById.get(s.studentId) ?? "طالب",
        ts: s.watchedAt!,
      })),
    ...sessions
      .filter((s) => s.quizPassed)
      .slice(0, 8)
      .map((s) => ({
        id: `pass-${s.id}`,
        kind: "pass" as const,
        label: `اجتياز اختبار: ${s.videoTitle}`,
        studentName: studentNameById.get(s.studentId) ?? "طالب",
        ts: s.watchedAt ?? s.createdAt,
      })),
  ]
    .sort((a, b) => b.ts - a.ts)
    .slice(0, 10);

  return (
    <main className="dashboard-shell">
      <header className="studio-topbar">
        <div className="studio-topbar-inner">
          <div className="studio-brand-group">
            <Link href="/" className="studio-wordmark" dir="ltr">
              EduVault<span>.</span>
            </Link>
            <span className="studio-divider" aria-hidden="true" />
            <div>
              <h1 className="studio-user-title">لوحة المعلّم — {userDoc.displayName}</h1>
              <p className="studio-user-sub">إدارة الطلبة والحصص المسجلة والاختبارات</p>
            </div>
          </div>

          <div className="studio-topbar-actions">
            <Link href="/checkout" className="studio-topbar-btn">
              الاشتراك المميّز
            </Link>
            <button
              type="button"
              className="studio-topbar-btn"
              onClick={async () => {
                await logoutUser();
                router.replace("/auth");
              }}
            >
              <IconLogout size={15} />
              <span>تسجيل الخروج</span>
            </button>
          </div>
        </div>
      </header>

      <div className="studio-container">
        <nav className="workspace-nav" aria-label="أقسام لوحة المعلّم">
          <button
            type="button"
            className={workspace === "overview" ? "workspace-tab active" : "workspace-tab"}
            onClick={() => setWorkspace("overview")}
          >
            <IconBook size={16} />
            <span>نظرة عامة</span>
          </button>
          <button
            type="button"
            className={workspace === "students" ? "workspace-tab active" : "workspace-tab"}
            onClick={() => setWorkspace("students")}
          >
            <IconUsers size={16} />
            <span>ملفات الطلاب</span>
            <span className="workspace-tab-count">{students.length}</span>
          </button>
          <button
            type="button"
            className={workspace === "sessions" ? "workspace-tab active" : "workspace-tab"}
            onClick={() => setWorkspace("sessions")}
          >
            <IconVideo size={16} />
            <span>الجلسات والفيديو</span>
            <span className="workspace-tab-count">{sessions.length}</span>
          </button>
          <button
            type="button"
            className={workspace === "quiz" ? "workspace-tab active" : "workspace-tab"}
            onClick={() => setWorkspace("quiz")}
          >
            <IconQuiz size={16} />
            <span>الاختبارات</span>
          </button>
          {userDoc.isOwner && (
            <button
              type="button"
              className={workspace === "teachers" ? "workspace-tab active" : "workspace-tab"}
              onClick={() => setWorkspace("teachers")}
            >
              <IconShield size={16} />
              <span>إدارة المعلّمين</span>
            </button>
          )}
        </nav>

        <section className="dashboard-grid">
          {workspace === "overview" && (
            <>
              <article className="panel panel-wide">
                <div className="panel-header">
                  <div>
                    <h2>ملخص المنصة</h2>
                    <p className="panel-subtitle">متابعة سريعة لحالة الطلبة والحصص المسجلة والاختبارات</p>
                  </div>
                  <div className="form-actions-row">
                    <button type="button" className="primary-button" onClick={() => setWorkspace("sessions")}>
                      <IconPlus size={16} />
                      <span>ربط حصة جديدة</span>
                    </button>
                    <button type="button" className="btn-secondary" onClick={() => setWorkspace("quiz")}>
                      <IconQuiz size={15} />
                      <span>بناء اختبار</span>
                    </button>
                  </div>
                </div>

                <div className="teacher-stats-row">
                  <div className="teacher-stat-card teacher-stat-card--emerald">
                    <strong>{students.length}</strong>
                    <span>طالب مسجّل</span>
                  </div>
                  <div className="teacher-stat-card teacher-stat-card--sky">
                    <strong>{sessions.length}</strong>
                    <span>حصة مرتبطة</span>
                  </div>
                  <div className="teacher-stat-card teacher-stat-card--coral">
                    <strong>{watchedCount}</strong>
                    <span>حصة تمت مشاهدتها</span>
                  </div>
                  <div className="teacher-stat-card teacher-stat-card--lime">
                    <strong>{passedCount}</strong>
                    <span>اختبار مجتاز</span>
                  </div>
                </div>

                <div className="teacher-quick-actions">
                  <button type="button" className="btn-secondary" onClick={() => setWorkspace("students")}>
                    <IconUsers size={15} />
                    <span>إدارة ملفات الطلاب</span>
                  </button>
                  <button type="button" className="btn-secondary" onClick={() => setWorkspace("sessions")}>
                    <IconCalendar size={15} />
                    <span>استعراض الجلسات حسب التاريخ والمسار</span>
                  </button>
                </div>
              </article>

              <article className="panel panel-wide">
                <div className="panel-header">
                  <h2>آخر النشاطات (آخر 14 يومًا)</h2>
                </div>
                {recentActivity.length > 0 ? (
                  <div className="teacher-activity-feed">
                    {recentActivity.map((item) => (
                      <div key={item.id} className="teacher-activity-item">
                        <div className="teacher-activity-main">
                          <span
                            className={`teacher-activity-dot teacher-activity-dot--${item.kind}`}
                            aria-hidden="true"
                          />
                          <span>
                            <strong>{item.studentName}</strong> — {item.label}
                          </span>
                        </div>
                        <span className="date-chip">
                          <IconCalendar size={13} />
                          <span>{formatArabicDate(item.ts)}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="empty-state">لا توجد نشاطات حديثة خلال الأسبوعين الماضيين.</p>
                )}
              </article>
            </>
          )}

          {workspace === "sessions" && (
            <>
              <article className="panel panel-wide" ref={sessionFormRef}>
                <div className="panel-header">
                  <div>
                    <h2>{editingSessionId ? "تعديل بيانات الجلسة" : "ربط حصة فيديو جديدة بطالب"}</h2>
                    <p className="panel-subtitle">
                      حدّد الطالب، تاريخ الحصة، والتصنيف المنهجي (المسار والوحدة والدرس) لتظهر مرتبة منطقيًا لدى الطالب.
                    </p>
                  </div>
                  {editingSessionId && (
                    <button type="button" className="btn-secondary" onClick={resetSessionForm}>
                      إلغاء التعديل
                    </button>
                  )}
                </div>

                {editingSessionId && (
                  <div className="edit-mode-banner">
                    <strong>وضع التعديل نشط — سيتم تحديث بيانات هذه الحصة مع الحفاظ الكامل على سجل مشاهدة الطالب واختباره.</strong>
                    <button type="button" className="btn-secondary btn-sm" onClick={resetSessionForm}>
                      إلغاء
                    </button>
                  </div>
                )}

                <form className="link-form" onSubmit={(event) => void handleLinkVideo(event)}>
                  <div className="form-grid-2">
                    <label className="field">
                      <span>الطالب</span>
                      <select
                        required
                        value={selectedStudentId}
                        onChange={(event) => setSelectedStudentId(event.target.value)}
                      >
                        <option value="">اختر طالبًا</option>
                        {students.map((student) => (
                          <option key={student.uid} value={student.uid}>
                            {student.displayName} — {student.gradeLevel ?? student.email}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="field">
                      <span>عنوان الحصة / الفيديو</span>
                      <input
                        required
                        type="text"
                        value={videoTitle}
                        onChange={(event) => setVideoTitle(event.target.value)}
                        placeholder="مثال: الحصة 1 - حل المعادلات الخطية"
                      />
                    </label>
                  </div>

                  {selectedStudentId && (
                    <p className="linked-student-context">
                      المرحلة الدراسية المرتبطة تلقائيًا من ملف الطالب:{" "}
                      <strong>
                        {students.find((student) => student.uid === selectedStudentId)?.gradeLevel ??
                          "غير محددة في ملف الطالب"}
                      </strong>
                    </p>
                  )}

                  <div className="form-grid-3">
                    <label className="field">
                      <span>تاريخ الحصة</span>
                      <input
                        required
                        type="date"
                        value={sessionDate}
                        onChange={(event) => setSessionDate(event.target.value)}
                        dir="ltr"
                      />
                    </label>

                    <label className="field">
                      <span>رقم / ترتيب الحصة (اختياري)</span>
                      <input
                        type="number"
                        min={1}
                        value={sessionOrder}
                        onChange={(event) => setSessionOrder(event.target.value)}
                        placeholder="مثال: 1، 2، 3"
                        dir="ltr"
                      />
                    </label>

                    <label className="field">
                      <span>معرّف ملف Google Drive أو الرابط الكامل</span>
                      <input
                        required
                        type="text"
                        value={driveFileId}
                        onChange={(event) => setDriveFileId(event.target.value)}
                        placeholder="https://drive.google.com/file/d/..."
                        dir="ltr"
                      />
                    </label>
                  </div>

                  <div className="curriculum-grid">
                    <label className="field">
                      <span>المسار</span>
                      <select
                        value={sessionTrack}
                        onChange={(event) => setSessionTrack(event.target.value as "foundation" | "term")}
                      >
                        <option value="foundation">التأسيس</option>
                        <option value="term">الفصل الدراسي</option>
                      </select>
                    </label>
                    {sessionTrack === "term" && (
                      <label className="field">
                        <span>الفصل الدراسي</span>
                        <input
                          value={sessionTerm}
                          onChange={(event) => setSessionTerm(event.target.value)}
                          placeholder="الفصل الأول"
                        />
                      </label>
                    )}
                    <label className="field">
                      <span>الوحدة</span>
                      <input
                        value={sessionUnit}
                        onChange={(event) => setSessionUnit(event.target.value)}
                        placeholder="الوحدة الأولى"
                      />
                    </label>
                    <label className="field">
                      <span>الدرس</span>
                      <input
                        value={sessionLesson}
                        onChange={(event) => setSessionLesson(event.target.value)}
                        placeholder="اسم الدرس"
                      />
                    </label>
                  </div>

                  <label className="field">
                    <span>وصف مختصر أو ملاحظة للطالب (اختياري)</span>
                    <input
                      type="text"
                      value={sessionDescription}
                      onChange={(event) => setSessionDescription(event.target.value)}
                      placeholder="مثال: مراجعة تمارين صفحة 24 قبل حل الاختبار"
                    />
                  </label>

                  <p className="quiz-hint">
                    تأكد من مشاركة ملف الفيديو على Google Drive كـ «أي شخص لديه الرابط: عارض» مع تفعيل
                    «تقييد التنزيل والطباعة والنسخ». يمكنك لصق الرابط الكامل أو المعرّف مباشرة.
                  </p>

                  {feedbackError && <p className="auth-error">{feedbackError}</p>}
                  {feedback && <p className="form-feedback">{feedback}</p>}

                  <div className="form-actions-row">
                    <button type="submit" className="primary-button" disabled={isLinking}>
                      {isLinking ? "جارٍ الحفظ..." : editingSessionId ? "حفظ تعديلات الحصة" : "ربط الحصة بالطالب"}
                    </button>
                    {editingSessionId && (
                      <button type="button" className="btn-secondary" onClick={resetSessionForm}>
                        إلغاء التعديل
                      </button>
                    )}
                  </div>
                </form>
              </article>

              <article className="panel panel-wide">
                <div className="panel-header">
                  <div>
                    <h2>الجلسات المرتبطة ({sessions.length})</h2>
                    <p className="panel-subtitle">
                      رتّب الجلسات حسب المسار الدراسي أو الخط الزمني بالتواريخ أو حسب الطالب، وعاين أي فيديو مباشرة.
                    </p>
                  </div>
                </div>
                <SessionManager
                  sessions={sessions}
                  students={students}
                  teacherEmail={userDoc.email}
                  onEdit={handleEditSession}
                  onCopy={(session) => void handleCopySession(session)}
                  onDelete={(sessionId) => void handleDeleteSession(sessionId)}
                />
              </article>
            </>
          )}

          {workspace === "students" && (
            <article className="panel panel-wide">
              <div className="panel-header">
                <div>
                  <h2>ملفات وإدارة الطلاب ({students.length})</h2>
                  <p className="panel-subtitle">
                    أضف طلابًا جددًا، وافتح ملف أي طالب لإدارة أجهزته وحصصه المرتبة بالتاريخ واختباراته.
                  </p>
                </div>
              </div>
              <StudentManager
                students={students}
                isOwner={userDoc.isOwner}
                onAddSession={openStudentSession}
                onAddQuiz={openStudentQuiz}
                onEditSession={handleEditSession}
                onDeleteSession={(sessionId) => void handleDeleteSession(sessionId)}
                onEditQuiz={openQuizForEdit}
              />
            </article>
          )}

          {workspace === "quiz" && (
            <article className="panel panel-wide">
              <div className="panel-header">
                <div>
                  <h2>منظومة بناء وإدارة الاختبارات</h2>
                  <p className="panel-subtitle">
                    أنشئ اختبارات يومية أو شاملة بمعادلات رياضية ورسوم بيانية، وعدّل المسودات أو الاختبارات المنشورة بسهولة.
                  </p>
                </div>
              </div>
              <QuizBuilder
                sessions={sessions.map(({ id, videoTitle, studentId, sessionDate, createdAt }) => ({
                  id,
                  videoTitle,
                  studentId,
                  sessionDate,
                  createdAt,
                }))}
                students={students}
                assignedStudentId={quizStudentId}
                initialEditQuizId={quizToEditId}
              />
            </article>
          )}

          {workspace === "teachers" && userDoc.isOwner && (
            <article className="panel panel-wide">
              <div className="panel-header">
                <div>
                  <h2>إدارة المعلّمين (صلاحية المالك)</h2>
                  <p className="panel-subtitle">توليد أكواد دعوة معلّمين جدد أو إنشاء حساباتهم مباشرة.</p>
                </div>
              </div>
              <TeacherInviteManager />
            </article>
          )}
        </section>
      </div>
    </main>
  );
};

export default TeacherDashboardPage;
