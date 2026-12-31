"use client";

import { type FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { collection, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { getFirebaseDb } from "@/utils/firebase";
import { changeOwnPassword, logoutUser } from "@/utils/auth";
import { useAuthUser } from "@/utils/useAuthUser";
import {
  compareSessionsChronological,
  formatArabicDate,
  formatCurriculumBreadcrumb,
  formatMonthYear,
  formatSessionDate,
  getSessionTimestamp,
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
  FOUNDATION_LABEL,
  UNCLASSIFIED_LABEL,
  findTemplateForGrade,
  getTermSortRank,
  getUnitSortRank,
  resolveActiveTemplates,
  type CurriculumTemplateWithId,
} from "@/utils/curriculum";
import {
  IconAward,
  IconBook,
  IconCalendar,
  IconCheckCircle,
  IconChevronDown,
  IconClock,
  IconEye,
  IconLayers,
  IconLogout,
  IconPlay,
  IconQuiz,
  IconSearch,
  IconSettings,
} from "@/components/Icons";
import SessionDetailPanel from "@/components/SessionDetailPanel";
import DriveFolderExplorer from "@/components/DriveFolderExplorer";
import QuizAnalyticsReport from "@/components/QuizAnalyticsReport";
import QuizModal from "@/components/QuizModal";
import type {
  CurriculumTemplateDoc,
  GroupDoc,
  QuizAttemptDoc,
  QuizDoc,
  QuizSolutionViewDoc,
  SessionDoc,
} from "@/types";

type SessionWithId = SessionDoc & { id: string };
type QuizWithId = QuizDoc & { id: string };
type GroupWithId = GroupDoc & { id: string };
type ViewMode = "curriculum" | "timeline";
type StatusFilter = "all" | "unwatched" | "watched" | "completed";

interface UnitGroup {
  label: string;
  sessions: SessionWithId[];
}

interface TermGroup {
  label: string;
  units: UnitGroup[];
  totalCount: number;
  completedCount: number;
}

const CIRCLE_R = 52;
const CIRCLE_C = 2 * Math.PI * CIRCLE_R;

const buildCurriculumTree = (
  sessions: SessionWithId[],
  quizSessionIds: Set<string>,
  template: CurriculumTemplateWithId | null,
): TermGroup[] => {
  const termOrder: string[] = [];
  const terms: Record<string, { unitOrder: string[]; units: Record<string, SessionWithId[]> }> = {};

  sessions.forEach((session) => {
    const curriculum = session.curriculum;
    const hasClassification = Boolean(curriculum?.unit?.trim() || curriculum?.lesson?.trim());
    const termLabel = !hasClassification
      ? UNCLASSIFIED_LABEL
      : curriculum?.track === "foundation"
        ? FOUNDATION_LABEL
        : curriculum?.term?.trim() || UNCLASSIFIED_LABEL;
    const unitLabel = curriculum?.unit?.trim() || "دروس عامة";

    if (!terms[termLabel]) {
      terms[termLabel] = { unitOrder: [], units: {} };
      termOrder.push(termLabel);
    }

    if (!terms[termLabel].units[unitLabel]) {
      terms[termLabel].units[unitLabel] = [];
      terms[termLabel].unitOrder.push(unitLabel);
    }

    terms[termLabel].units[unitLabel].push(session);
  });

  termOrder.sort((a, b) => getTermSortRank(a) - getTermSortRank(b));

  return termOrder.map((termLabel) => {
    const sortedUnitLabels = [...terms[termLabel].unitOrder].sort(
      (a, b) => getUnitSortRank(template, termLabel, a) - getUnitSortRank(template, termLabel, b),
    );
    const units = sortedUnitLabels.map((unitLabel) => ({
      label: unitLabel,
      sessions: [...terms[termLabel].units[unitLabel]].sort((a, b) => {
        const orderA = a.sessionOrder ?? Number.MAX_SAFE_INTEGER;
        const orderB = b.sessionOrder ?? Number.MAX_SAFE_INTEGER;
        if (orderA !== orderB) return orderA - orderB;
        return compareSessionsChronological(a, b, "asc");
      }),
    }));
    const allInTerm = units.flatMap((u) => u.sessions);
    return {
      label: termLabel,
      units,
      totalCount: allInTerm.length,
      completedCount: allInTerm.filter((s) => getSessionVisualStatus(s, quizSessionIds) === "completed").length,
    };
  });
};

const StudentDashboardPage = () => {
  const router = useRouter();
  const { firebaseUser, userDoc, isLoading } = useAuthUser();
  const [sessions, setSessions] = useState<SessionWithId[]>([]);
  const [quizzes, setQuizzes] = useState<QuizWithId[]>([]);
  const [quizAttempts, setQuizAttempts] = useState<QuizAttemptWithId[]>([]);
  const [solutionViews, setSolutionViews] = useState<QuizSolutionViewWithId[]>([]);
  const [myGroups, setMyGroups] = useState<GroupWithId[]>([]);
  const [savedTemplates, setSavedTemplates] = useState<CurriculumTemplateWithId[]>([]);
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null);
  const [activeQuizModal, setActiveQuizModal] = useState<{
    quizId: string;
    sessionId?: string;
    initialViewMode?: "take" | "solution";
  } | null>(null);
  const [quizSectionTab, setQuizSectionTab] = useState<"list" | "analytics">("list");
  const [viewMode, setViewMode] = useState<ViewMode>("curriculum");
  const [timelineOrder, setTimelineOrder] = useState<"desc" | "asc">("desc");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [collapsedTerms, setCollapsedTerms] = useState<Record<string, boolean>>({});
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [settingsMessage, setSettingsMessage] = useState<string | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  useEffect(() => {
    if (!isLoading && (!firebaseUser || userDoc?.role !== "student")) {
      router.replace("/auth");
    }
  }, [isLoading, firebaseUser, userDoc, router]);

  useEffect(() => {
    if (userDoc?.role !== "student") return;

    const db = getFirebaseDb();
    const sessionsQuery = query(
      collection(db, "sessions"),
      where("studentId", "==", userDoc.uid),
      orderBy("createdAt", "asc"),
    );
    const unsubscribeSessions = onSnapshot(sessionsQuery, (snapshot) => {
      setSessions(
        snapshot.docs.map((docSnapshot) => ({ ...(docSnapshot.data() as SessionDoc), id: docSnapshot.id })),
      );
    });

    const quizzesQuery = query(
      collection(db, "quizzes"),
      where("studentIds", "array-contains", userDoc.uid),
    );
    const unsubscribeQuizzes = onSnapshot(
      quizzesQuery,
      (snapshot) => {
        const published = snapshot.docs
          .map((entry) => ({ ...(entry.data() as QuizDoc), id: entry.id }))
          .filter((quiz) => quiz.status !== "draft")
          .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
        setQuizzes(published);
      },
      () => {
        setQuizzes([]);
      },
    );

    const groupsQuery = query(
      collection(db, "groups"),
      where("studentIds", "array-contains", userDoc.uid),
    );
    const unsubscribeGroups = onSnapshot(
      groupsQuery,
      (snapshot) => {
        setMyGroups(snapshot.docs.map((entry) => ({ ...(entry.data() as GroupDoc), id: entry.id })));
      },
      () => {
        setMyGroups([]);
      },
    );

    const unsubscribeTemplates = onSnapshot(
      collection(db, "curriculumTemplates"),
      (snapshot) => {
        setSavedTemplates(
          snapshot.docs.map((entry) => ({
            ...(entry.data() as CurriculumTemplateDoc),
            id: entry.id,
          })),
        );
      },
      () => {
        setSavedTemplates([]);
      },
    );

    const unsubscribeAttempts = onSnapshot(
      query(collection(db, "quizAttempts"), where("studentId", "==", userDoc.uid)),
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
      query(collection(db, "quizSolutionViews"), where("studentId", "==", userDoc.uid)),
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
      unsubscribeGroups();
      unsubscribeTemplates();
      unsubscribeAttempts();
      unsubscribeSolutionViews();
    };
  }, [userDoc]);

  const handleChangePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSettingsMessage(null);
    setSettingsError(null);

    if (newPassword !== confirmPassword) {
      setSettingsError("كلمتا المرور غير متطابقتين.");
      return;
    }

    setIsChangingPassword(true);
    try {
      await changeOwnPassword(newPassword);
      setNewPassword("");
      setConfirmPassword("");
      setSettingsMessage("تم تغيير كلمة المرور بنجاح.");
    } catch (err) {
      setSettingsError(err instanceof Error ? err.message : "تعذر تغيير كلمة المرور.");
    } finally {
      setIsChangingPassword(false);
    }
  };

  const quizSessionIds = useMemo(() => buildQuizSessionSet(quizzes), [quizzes]);
  const progressStats = useMemo(() => computeStudentProgress(sessions, quizzes), [sessions, quizzes]);
  const quizStats = useMemo(
    () => computeQuizAnalyticsSummary(quizzes, quizAttempts, solutionViews),
    [quizzes, quizAttempts, solutionViews],
  );

  const filteredSessions = useMemo(() => {
    const needle = searchTerm.trim().toLowerCase();
    return sessions.filter((session) => {
      const visualStatus = getSessionVisualStatus(session, quizSessionIds);
      if (statusFilter === "completed" && visualStatus !== "completed") return false;
      if (statusFilter === "watched" && visualStatus !== "watched_needs_quiz") return false;
      if (statusFilter === "unwatched" && visualStatus !== "unwatched") return false;
      if (!needle) return true;
      const breadcrumb = formatCurriculumBreadcrumb(session.curriculum).toLowerCase();
      return (
        session.videoTitle.toLowerCase().includes(needle) ||
        breadcrumb.includes(needle) ||
        (session.groupName?.toLowerCase().includes(needle) ?? false) ||
        (session.description?.toLowerCase().includes(needle) ?? false) ||
        formatSessionDate(session).toLowerCase().includes(needle)
      );
    });
  }, [sessions, statusFilter, searchTerm, quizSessionIds]);

  const studentTemplate = useMemo(
    () => findTemplateForGrade(resolveActiveTemplates(savedTemplates), userDoc?.gradeLevel),
    [savedTemplates, userDoc?.gradeLevel],
  );

  const curriculumTree = useMemo(
    () => buildCurriculumTree(filteredSessions, quizSessionIds, studentTemplate),
    [filteredSessions, quizSessionIds, studentTemplate],
  );

  const timelineGroups = useMemo(() => {
    const sorted = [...filteredSessions].sort((a, b) => compareSessionsChronological(a, b, timelineOrder));
    const grouped: Record<string, SessionWithId[]> = {};
    sorted.forEach((session) => {
      const month = formatMonthYear(getSessionTimestamp(session));
      (grouped[month] ??= []).push(session);
    });
    return Object.entries(grouped);
  }, [filteredSessions, timelineOrder]);

  const nextSuggestedSession = useMemo(() => {
    const ordered = [...sessions].sort((a, b) => compareSessionsChronological(a, b, "asc"));
    return (
      ordered.find((s) => getSessionVisualStatus(s, quizSessionIds) === "unwatched") ??
      ordered.find((s) => getSessionVisualStatus(s, quizSessionIds) === "watched_needs_quiz") ??
      ordered[ordered.length - 1] ??
      null
    );
  }, [sessions, quizSessionIds]);

  if (isLoading || userDoc?.role !== "student") {
    return (
      <main className="dashboard-shell" aria-busy="true" aria-label="جارٍ تحميل لوحة الطالب">
        <div className="skeleton-topbar" />
        <div className="studio-container">
          <div className="skeleton-card skeleton-card--hero" />
          <div className="skeleton-card skeleton-card--bar" />
          <div className="skeleton-stack">
            <div className="skeleton-card skeleton-card--row" />
            <div className="skeleton-card skeleton-card--row" />
            <div className="skeleton-card skeleton-card--row" />
          </div>
        </div>
      </main>
    );
  }

  const strokeDashoffset = CIRCLE_C - (CIRCLE_C * progressStats.progressPct) / 100;
  const quizStrokeDashoffset = CIRCLE_C - (CIRCLE_C * quizStats.quizProgressPct) / 100;

  const recentThreshold = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const notifications = [
    ...sessions
      .filter((session) => session.createdAt > recentThreshold)
      .map((session) => `حصة جديدة: ${session.videoTitle} (${formatSessionDate(session)})`),
    ...quizzes
      .filter((quiz) => quiz.createdAt && quiz.createdAt > recentThreshold)
      .map((quiz) => `اختبار جديد: ${quiz.title || "اختبار مكلّف"}`),
  ];

  const studentDriveFolderId = userDoc.driveFolderId ?? null;
  const hasActivePremium = Boolean(
    userDoc.studentPremiumExpiresAt && userDoc.studentPremiumExpiresAt > Date.now(),
  );

  const renderSessionRow = (session: SessionWithId, showBreadcrumb = false) => {
    const isExpanded = expandedSessionId === session.id;
    const lessonName = session.curriculum?.lesson?.trim();
    const showLessonSub = Boolean(lessonName && lessonName !== session.videoTitle.trim());
    const hasLinkedQuiz = quizSessionIds.has(session.id);
    const visualStatus = getSessionVisualStatus(session, quizSessionIds);

    return (
      <div key={session.id} id={`session-${session.id}`} className="curriculum-lesson">
        <button
          type="button"
          className={isExpanded ? "curriculum-lesson-row expanded" : "curriculum-lesson-row"}
          aria-expanded={isExpanded}
          onClick={() => setExpandedSessionId(isExpanded ? null : session.id)}
        >
          <div className="curriculum-lesson-info">
            <div className="session-card-title-row">
              {session.sessionOrder && <span className="session-order-pill">#{session.sessionOrder}</span>}
              <span className="session-title">{session.videoTitle}</span>
              {session.groupName && (
                <span className="status-pill badge-group">
                  <IconLayers size={11} />
                  <span>{session.groupName}</span>
                </span>
              )}
            </div>
            {(showBreadcrumb || showLessonSub || session.description) && (
              <span className="curriculum-lesson-sub">
                {showBreadcrumb
                  ? formatCurriculumBreadcrumb(session.curriculum)
                  : showLessonSub
                    ? `الدرس: ${lessonName}`
                    : ""}
                {session.description
                  ? `${showBreadcrumb || showLessonSub ? " · " : ""}${session.description}`
                  : ""}
              </span>
            )}
          </div>

          <div className="curriculum-lesson-right">
            <span className="date-chip" title="تاريخ الحصة">
              <IconCalendar size={13} />
              <span>{formatSessionDate(session)}</span>
            </span>
            {visualStatus === "completed" ? (
              <span className="status-pill badge-pass">
                <IconCheckCircle size={13} />
                <span>
                  {session.quizPassed && typeof session.quizScore === "number"
                    ? `مكتملة (${session.quizScore}%)`
                    : "مكتملة"}
                </span>
              </span>
            ) : visualStatus === "watched_needs_quiz" ? (
              <span className="status-pill badge-watched">
                <IconEye size={13} />
                <span>شوهدت · بانتظار الاختبار</span>
              </span>
            ) : (
              <span className="status-pill badge-unwatched">
                <IconClock size={13} />
                <span>لم تُشاهد</span>
              </span>
            )}
            <IconChevronDown size={17} className={isExpanded ? "chevron-icon rotated" : "chevron-icon"} />
          </div>
        </button>

        {isExpanded && (
          <SessionDetailPanel
            session={session}
            studentId={userDoc.uid}
            studentEmail={userDoc.email}
            studentPhone={userDoc.phone ?? "—"}
            hasLinkedQuiz={hasLinkedQuiz}
          />
        )}
      </div>
    );
  };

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
              <h1 className="studio-user-title">مرحبًا، {userDoc.displayName}</h1>
              <p className="studio-user-sub">{userDoc.gradeLevel ?? "بوابة الطالب التعليمية"}</p>
            </div>
          </div>

          <div className="studio-topbar-actions">
            <Link href="/checkout" className="studio-topbar-btn">
              <IconAward size={15} />
              <span>الاشتراك المميّز</span>
            </Link>
            <button
              type="button"
              className="studio-topbar-btn"
              onClick={() => setIsSettingsOpen((previous) => !previous)}
            >
              <IconSettings size={15} />
              <span>إعدادات الحساب</span>
            </button>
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
        {isSettingsOpen && (
          <section className="panel" style={{ marginBottom: 22 }}>
            <div className="panel-header">
              <h2>تغيير كلمة المرور</h2>
              <button type="button" className="btn-secondary btn-sm" onClick={() => setIsSettingsOpen(false)}>
                إغلاق
              </button>
            </div>
            <form className="link-form" onSubmit={(event) => void handleChangePassword(event)}>
              <div className="form-grid-2">
                <label className="field">
                  <span>كلمة المرور الجديدة</span>
                  <input
                    required
                    type="password"
                    minLength={6}
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                    dir="ltr"
                  />
                </label>
                <label className="field">
                  <span>تأكيد كلمة المرور</span>
                  <input
                    required
                    type="password"
                    minLength={6}
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    dir="ltr"
                  />
                </label>
              </div>
              {settingsError && <p className="auth-error">{settingsError}</p>}
              {settingsMessage && <p className="form-feedback">{settingsMessage}</p>}
              <div className="form-actions-row">
                <button type="submit" className="primary-button" disabled={isChangingPassword}>
                  {isChangingPassword ? "جارٍ التغيير..." : "حفظ كلمة المرور"}
                </button>
              </div>
            </form>
          </section>
        )}

        <section className="student-hero-banner" aria-label="ملخص التقدّم">
          <div className="student-hero-inner">
            <div className="student-dual-rings">
              <div className="student-progress-ring-wrap">
                <svg width="128" height="128" viewBox="0 0 128 128" className="student-progress-svg" aria-hidden="true">
                  <circle cx="64" cy="64" r={CIRCLE_R} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="10" />
                  <circle
                    cx="64"
                    cy="64"
                    r={CIRCLE_R}
                    fill="none"
                    stroke="#d4ef58"
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray={CIRCLE_C}
                    strokeDashoffset={strokeDashoffset}
                    transform="rotate(-90 64 64)"
                    style={{ transition: "stroke-dashoffset 850ms cubic-bezier(0.22, 1, 0.36, 1)" }}
                  />
                </svg>
                <div className="student-progress-pct-label">
                  <span className="student-progress-pct">{progressStats.progressPct}%</span>
                  <span className="student-progress-pct-sub">إنجاز الحصص</span>
                </div>
              </div>

              <div className="student-progress-ring-wrap">
                <svg width="128" height="128" viewBox="0 0 128 128" className="student-progress-svg" aria-hidden="true">
                  <circle cx="64" cy="64" r={CIRCLE_R} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="10" />
                  <circle
                    cx="64"
                    cy="64"
                    r={CIRCLE_R}
                    fill="none"
                    stroke="#38bdf8"
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray={CIRCLE_C}
                    strokeDashoffset={quizStrokeDashoffset}
                    transform="rotate(-90 64 64)"
                    style={{ transition: "stroke-dashoffset 850ms cubic-bezier(0.22, 1, 0.36, 1)" }}
                  />
                </svg>
                <div className="student-progress-pct-label">
                  <span className="student-progress-pct">{quizStats.quizProgressPct}%</span>
                  <span className="student-progress-pct-sub">إنجاز الاختبارات</span>
                </div>
              </div>
            </div>

            <div className="student-hero-content">
              <h2 className="student-hero-title">مسار إنجازك الدراسي</h2>
              <p className="student-hero-sub">
                مؤشر منفصل لمتابعة إنجازك في الحصص المسجلة ومؤشر مستقل لمتابعة أدائك في الاختبارات.
              </p>
              <div className="student-stat-grid">
                <div className="student-stat-cell">
                  <strong>{progressStats.completedCount} / {progressStats.totalSessions}</strong>
                  <span>حصص مكتملة ({progressStats.progressPct}%)</span>
                </div>
                <div className="student-stat-cell">
                  <strong>{quizStats.passedQuizzesCount} / {quizStats.totalQuizzes}</strong>
                  <span>اختبارات مجتازة ({quizStats.quizProgressPct}%)</span>
                </div>
                <div className="student-stat-cell">
                  <strong>{quizStats.totalAttempts}</strong>
                  <span>إجمالي محاولات الاختبارات</span>
                </div>
                <div className="student-stat-cell student-stat-cell--accent">
                  <strong>
                    {quizStats.averageBestScore !== null
                      ? `${quizStats.averageBestScore}%`
                      : progressStats.averageQuizScore !== null
                        ? `${progressStats.averageQuizScore}%`
                        : "—"}
                  </strong>
                  <span>متوسط علامات الاختبارات</span>
                </div>
              </div>
            </div>
          </div>

          {myGroups.length > 0 && (
            <div className="student-premium-strip" style={{ marginTop: 14 }}>
              <IconLayers size={15} />
              <span>
                <strong>مجموعاتك الدراسية:</strong>{" "}
                {myGroups.map((g) => (g.schedule ? `${g.name} (${g.schedule})` : g.name)).join(" · ")}
              </span>
            </div>
          )}

          {hasActivePremium && (
            <div className="student-premium-strip">
              <IconAward size={16} />
              <span>
                <strong>باقة التميّز السنوية نشطة</strong> — صالحة حتى{" "}
                {formatArabicDate(userDoc.studentPremiumExpiresAt!)} · الحساب محمي ببصمة الجهاز.
              </span>
            </div>
          )}
        </section>

        {nextSuggestedSession && (
          <div className="student-continue-bar">
            <div className="student-continue-info">
              <span className="student-continue-label">
                {getSessionVisualStatus(nextSuggestedSession, quizSessionIds) === "watched_needs_quiz"
                  ? "متبقي اختبار الحصة"
                  : nextSuggestedSession.watchedAt
                    ? "متابعة المراجعة"
                    : "الحصة التالية المقترحة"}
              </span>
              <span className="student-continue-title">
                {nextSuggestedSession.videoTitle} · {formatSessionDate(nextSuggestedSession)}
              </span>
            </div>
            <button
              type="button"
              className="primary-button"
              onClick={() => {
                setExpandedSessionId(nextSuggestedSession.id);
                window.setTimeout(() => {
                  document
                    .getElementById(`session-${nextSuggestedSession.id}`)
                    ?.scrollIntoView({ behavior: "smooth", block: "center" });
                }, 60);
              }}
            >
              <IconPlay size={15} />
              <span>فتح الحصة الآن</span>
            </button>
          </div>
        )}

        <section className="dashboard-grid">
          {notifications.length > 0 && (
            <article className="panel panel-wide notification-panel">
              <h2>إشعارات وتحديثات حديثة</h2>
              <ul className="notification-list">
                {notifications.map((notification) => (
                  <li key={notification} className="notification-item">
                    {notification}
                  </li>
                ))}
              </ul>
            </article>
          )}

          <article className="panel panel-wide">
            <div className="panel-header">
              <div>
                <h2>حصصي المسجلة ({sessions.length})</h2>
                <p className="panel-subtitle">
                  تنقّل بين الترتيب المنهجي (فصل ← وحدة ← درس) أو الخط الزمني حسب تاريخ كل فيديو.
                </p>
              </div>
              <div className="segmented-control" role="tablist" aria-label="طريقة عرض الحصص">
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === "curriculum"}
                  className={viewMode === "curriculum" ? "segmented-btn active" : "segmented-btn"}
                  onClick={() => setViewMode("curriculum")}
                >
                  <IconBook size={14} />
                  <span>المسار المنهجي</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === "timeline"}
                  className={viewMode === "timeline" ? "segmented-btn active" : "segmented-btn"}
                  onClick={() => setViewMode("timeline")}
                >
                  <IconCalendar size={14} />
                  <span>التسلسل الزمني</span>
                </button>
              </div>
            </div>

            <div className="filter-toolbar">
              <div className="student-filter-row">
                <label className="field">
                  <span>ابحث في حصصك</span>
                  <div className="search-input-wrap">
                    <IconSearch size={15} className="search-input-icon" />
                    <input
                      type="search"
                      value={searchTerm}
                      onChange={(event) => setSearchTerm(event.target.value)}
                      placeholder="ابحث باسم الدرس أو الوحدة أو المجموعة أو التاريخ..."
                    />
                  </div>
                </label>

                <label className="field">
                  <span>تصفية حسب الحالة</span>
                  <select
                    value={statusFilter}
                    onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}
                  >
                    <option value="all">جميع الحصص ({sessions.length})</option>
                    <option value="unwatched">لم تُشاهد بعد</option>
                    <option value="watched">تمت مشاهدتها (بانتظار الاختبار)</option>
                    <option value="completed">مكتملة</option>
                  </select>
                </label>
              </div>

              {viewMode === "timeline" && (
                <div className="filter-toolbar-bottom">
                  <span className="session-group-meta">عرض {filteredSessions.length} حصة مرتبة حسب التاريخ</span>
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => setTimelineOrder((prev) => (prev === "desc" ? "asc" : "desc"))}
                  >
                    <IconCalendar size={14} />
                    <span>{timelineOrder === "desc" ? "الأحدث أولاً" : "الأقدم أولاً"}</span>
                  </button>
                </div>
              )}
            </div>

            {filteredSessions.length === 0 ? (
              <p className="empty-state">
                {sessions.length === 0
                  ? "لم يتم تعيين أي جلسات لك بعد. تواصل مع معلّمك."
                  : "لا توجد حصص مطابقة لخيارات البحث الحالية."}
              </p>
            ) : viewMode === "curriculum" ? (
              <div className="curriculum-tree">
                {curriculumTree.map((term) => {
                  const isCollapsed = Boolean(collapsedTerms[term.label]);
                  return (
                    <section key={term.label} className="curriculum-term-card">
                      <button
                        type="button"
                        className="curriculum-term-header"
                        aria-expanded={!isCollapsed}
                        onClick={() =>
                          setCollapsedTerms((prev) => ({ ...prev, [term.label]: !prev[term.label] }))
                        }
                      >
                        <div className="session-group-title-wrap">
                          <h3 className="curriculum-term-title">{term.label}</h3>
                          <span className="session-group-meta">
                            {term.totalCount} حصة · {term.completedCount} مكتملة
                          </span>
                        </div>
                        <IconChevronDown size={18} className={isCollapsed ? "chevron-icon" : "chevron-icon rotated"} />
                      </button>

                      {!isCollapsed && (
                        <div className="curriculum-term-body">
                          {term.units.map((unit) => (
                            <div key={unit.label} className="curriculum-unit">
                              <p className="curriculum-unit-title">
                                {unit.label} ({unit.sessions.length})
                              </p>
                              <div className="curriculum-lesson-list">
                                {unit.sessions.map((session) => renderSessionRow(session, false))}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>
            ) : (
              <div className="curriculum-tree">
                {timelineGroups.map(([monthLabel, monthSessions]) => (
                  <section key={monthLabel} className="timeline-month-group">
                    <h3 className="timeline-month-heading">
                      <IconCalendar size={15} />
                      <span>{monthLabel}</span>
                      <span className="session-group-meta">({monthSessions.length} حصة)</span>
                    </h3>
                    <div className="curriculum-lesson-list">
                      {monthSessions.map((session) => renderSessionRow(session, true))}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </article>

          {(quizzes.length > 0 || quizAttempts.length > 0) && (
            <article className="panel panel-wide">
              <div className="panel-header">
                <div>
                  <h2>الاختبارات وتقرير الأداء الإحصائي ({quizzes.length})</h2>
                  <p className="panel-subtitle">
                    ابدأ اختباراتك، أو استعرض تقريرك الإحصائي المفصل وأخطاءك والحلول النموذجية بعد الإتمام.
                  </p>
                </div>
                <div className="segmented-control" role="tablist" aria-label="عرض الاختبارات">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={quizSectionTab === "list"}
                    className={quizSectionTab === "list" ? "segmented-btn active" : "segmented-btn"}
                    onClick={() => setQuizSectionTab("list")}
                  >
                    <IconQuiz size={14} />
                    <span>قائمة الاختبارات ({quizzes.length})</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={quizSectionTab === "analytics"}
                    className={quizSectionTab === "analytics" ? "segmented-btn active" : "segmented-btn"}
                    onClick={() => setQuizSectionTab("analytics")}
                  >
                    <IconAward size={14} />
                    <span>تقريري الإحصائي ومراجعة الأخطاء</span>
                  </button>
                </div>
              </div>

              {quizSectionTab === "analytics" ? (
                <QuizAnalyticsReport
                  assignedQuizzes={quizzes}
                  attempts={quizAttempts}
                  solutionViews={solutionViews}
                  viewerRole="student"
                  onTakeQuiz={(qId) => {
                    const found = quizzes.find((q) => q.id === qId);
                    const linkedSessionId =
                      found?.studentSessionMap?.[userDoc.uid] ??
                      found?.sessionIds?.find((id) => sessions.some((s) => s.id === id)) ??
                      (found?.sessionId && sessions.some((s) => s.id === found.sessionId)
                        ? found.sessionId
                        : undefined);
                    setActiveQuizModal({ quizId: qId, sessionId: linkedSessionId, initialViewMode: "take" });
                  }}
                  onOpenModelSolution={(qId) => {
                    setActiveQuizModal({ quizId: qId, initialViewMode: "solution" });
                  }}
                />
              ) : (
                <ul className="session-list">
                  {quizzes.map((quiz) => {
                    const linkedSessionId =
                      quiz.studentSessionMap?.[userDoc.uid] ??
                      quiz.sessionIds?.find((id) => sessions.some((s) => s.id === id)) ??
                      (quiz.sessionId && sessions.some((s) => s.id === quiz.sessionId) ? quiz.sessionId : undefined);
                    const linkedSession = linkedSessionId
                      ? sessions.find((s) => s.id === linkedSessionId)
                      : undefined;
                    const qMonitor = quizStats.perQuiz.find((p) => p.quizId === quiz.id);
                    const hasFinishedAttempt = Boolean((qMonitor?.attemptsCount ?? 0) > 0 || linkedSession?.quizPassed);

                    return (
                      <li key={quiz.id} className="list-row">
                        <div className="list-row-info">
                          <span className="session-title">{quiz.title || "اختبار تفاعلي"}</span>
                          <span
                            className={
                              qMonitor?.passed || linkedSession?.quizPassed
                                ? "status-pill badge-pass"
                                : "status-pill badge-watched"
                            }
                          >
                            <IconQuiz size={13} />
                            <span>
                              {qMonitor?.passed
                                ? `مجتاز (${qMonitor.bestScore}%)`
                                : quiz.type === "comprehensive"
                                  ? "اختبار شامل"
                                  : "اختبار يومي"}
                            </span>
                          </span>
                          <span className="student-email">
                            {quiz.questions.length} سؤال · النجاح من {quiz.passThreshold ?? 100}%
                            {qMonitor && qMonitor.attemptsCount > 0 ? ` · ${qMonitor.attemptsCount} محاولات` : ""}
                          </span>
                          {linkedSession && (
                            <span className="breadcrumb-chip">مرتبط بحصة: {linkedSession.videoTitle}</span>
                          )}
                          {quiz.createdAt && (
                            <span className="date-chip">
                              <IconCalendar size={12} />
                              <span>{formatArabicDate(quiz.createdAt)}</span>
                            </span>
                          )}
                        </div>
                        <div className="list-row-actions">
                          {hasFinishedAttempt && (
                            <button
                              type="button"
                              className="btn-secondary btn-sm"
                              onClick={() =>
                                setActiveQuizModal({
                                  quizId: quiz.id,
                                  sessionId: linkedSessionId,
                                  initialViewMode: "solution",
                                })
                              }
                            >
                              <IconBook size={13} />
                              <span>الحل النموذجي</span>
                            </button>
                          )}
                          <button
                            type="button"
                            className="primary-button btn-sm"
                            onClick={() =>
                              setActiveQuizModal({
                                quizId: quiz.id,
                                sessionId: linkedSessionId,
                                initialViewMode: "take",
                              })
                            }
                          >
                            <IconQuiz size={14} />
                            <span>{hasFinishedAttempt ? "إعادة المحاولة" : "بدء الاختبار"}</span>
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </article>
          )}

          {studentDriveFolderId && (
            <article className="panel panel-wide">
              <div className="panel-header">
                <div>
                  <h2>ملفاتي الدراسية على Google Drive</h2>
                  <p className="panel-subtitle">استعرض الدوسيات وأوراق العمل والمواد المرفقة في مجلدك الخاص.</p>
                </div>
              </div>
              <DriveFolderExplorer rootFolderId={studentDriveFolderId} />
            </article>
          )}
        </section>
      </div>

      {activeQuizModal && (
        <QuizModal
          quizId={activeQuizModal.quizId}
          sessionId={activeQuizModal.sessionId}
          studentId={userDoc.uid}
          studentEmail={userDoc.email}
          studentPhone={userDoc.phone ?? "—"}
          initialViewMode={activeQuizModal.initialViewMode ?? "take"}
          onClose={() => setActiveQuizModal(null)}
        />
      )}
    </main>
  );
};

export default StudentDashboardPage;
