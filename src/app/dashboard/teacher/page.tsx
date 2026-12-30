"use client";

import { type FormEvent, useEffect, useMemo, useRef, useState } from "react";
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
  writeBatch,
} from "firebase/firestore";
import { getFirebaseDb } from "@/utils/firebase";
import { logoutUser } from "@/utils/auth";
import { useAuthUser } from "@/utils/useAuthUser";
import { formatArabicDate, getSessionIsoDate, toIsoDateInput } from "@/utils/dates";
import { extractDriveFileId } from "@/utils/media";
import { computeStudentProgress } from "@/utils/progress";
import {
  IconAlert,
  IconBook,
  IconCalendar,
  IconCheckCircle,
  IconLayers,
  IconLogout,
  IconPlus,
  IconQuiz,
  IconShield,
  IconUsers,
  IconVideo,
} from "@/components/Icons";
import GroupManager, { type GroupWithId } from "@/components/GroupManager";
import CurriculumManager from "@/components/CurriculumManager";
import QuizBuilder from "@/components/QuizBuilder";
import StudentManager from "@/components/StudentManager";
import SessionManager from "@/components/SessionManager";
import TeacherInviteManager from "@/components/TeacherInviteManager";
import {
  FOUNDATION_LABEL,
  TERM_1_LABEL,
  TERM_2_LABEL,
  computeNextLessonSessionMeta,
  findTemplateForGrade,
  getUnitsForSelection,
  isSessionClassified,
  resolveActiveTemplates,
  type CurriculumTemplateWithId,
} from "@/utils/curriculum";
import type { CurriculumTemplateDoc, GroupDoc, QuizDoc, SessionDoc, UserDoc } from "@/types";

type SessionWithId = SessionDoc & { id: string };
type Workspace = "overview" | "curriculum" | "groups" | "sessions" | "students" | "quiz" | "teachers";
type LinkTargetMode = "group" | "single" | "multi";

const TeacherDashboardPage = () => {
  const router = useRouter();
  const { firebaseUser, userDoc, isLoading } = useAuthUser();
  const sessionFormRef = useRef<HTMLElement | null>(null);

  const [students, setStudents] = useState<UserDoc[]>([]);
  const [sessions, setSessions] = useState<SessionWithId[]>([]);
  const [groups, setGroups] = useState<GroupWithId[]>([]);
  const [quizzes, setQuizzes] = useState<QuizDoc[]>([]);
  const [savedTemplates, setSavedTemplates] = useState<CurriculumTemplateWithId[]>([]);

  const [targetMode, setTargetMode] = useState<LinkTargetMode>("single");
  const [selectedGroupId, setSelectedGroupId] = useState("");
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [multiStudentIds, setMultiStudentIds] = useState<string[]>([]);
  const [sessionTemplateId, setSessionTemplateId] = useState("");
  const [useCustomCurriculum, setUseCustomCurriculum] = useState(false);
  const [titleManuallyEdited, setTitleManuallyEdited] = useState(false);
  const [videoTitle, setVideoTitle] = useState("");
  const [driveFileId, setDriveFileId] = useState("");
  const [sessionDate, setSessionDate] = useState(() => toIsoDateInput());
  const [sessionOrder, setSessionOrder] = useState("");
  const [sessionDescription, setSessionDescription] = useState("");
  const [isLinking, setIsLinking] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [editingBatchId, setEditingBatchId] = useState<string | null>(null);
  const [applyEditToBatch, setApplyEditToBatch] = useState(true);
  const [sessionTrack, setSessionTrack] = useState<"foundation" | "term">("term");
  const [sessionTerm, setSessionTerm] = useState("الفصل الأول");
  const [sessionUnit, setSessionUnit] = useState("");
  const [sessionLesson, setSessionLesson] = useState("");
  const [workspace, setWorkspace] = useState<Workspace>("overview");
  const [quizStudentId, setQuizStudentId] = useState<string | undefined>();
  const [quizGroupId, setQuizGroupId] = useState<string | undefined>();
  const [quizToEditId, setQuizToEditId] = useState<string | undefined>();
  const [focusedStudentId, setFocusedStudentId] = useState<string | undefined>();

  useEffect(() => {
    if (!isLoading && (!firebaseUser || userDoc?.role !== "teacher")) {
      router.replace("/auth");
    }
  }, [isLoading, firebaseUser, userDoc, router]);

  useEffect(() => {
    if (userDoc?.role !== "teacher") return;

    const db = getFirebaseDb();
    const unsubscribeStudents = onSnapshot(
      query(collection(db, "users"), where("role", "==", "student")),
      (snapshot) => {
        const loaded = snapshot.docs
          .map((docSnapshot) => docSnapshot.data() as UserDoc)
          .sort((a, b) => a.displayName.localeCompare(b.displayName, "ar"));
        setStudents(loaded);
      },
    );

    const unsubscribeSessions = onSnapshot(
      query(collection(db, "sessions"), orderBy("createdAt", "desc")),
      (snapshot) => {
        setSessions(
          snapshot.docs.map((docSnapshot) => ({ ...(docSnapshot.data() as SessionDoc), id: docSnapshot.id })),
        );
      },
    );

    const unsubscribeGroups = onSnapshot(
      collection(db, "groups"),
      (snapshot) => {
        const loaded = snapshot.docs
          .map((docSnapshot) => ({ ...(docSnapshot.data() as GroupDoc), id: docSnapshot.id }))
          .sort((a, b) => b.createdAt - a.createdAt);
        setGroups(loaded);
      },
      () => {
        setGroups([]);
      },
    );

    const unsubscribeQuizzes = onSnapshot(collection(db, "quizzes"), (snapshot) => {
      setQuizzes(snapshot.docs.map((docSnapshot) => docSnapshot.data() as QuizDoc));
    });

    const unsubscribeTemplates = onSnapshot(
      collection(db, "curriculumTemplates"),
      (snapshot) => {
        setSavedTemplates(
          snapshot.docs.map((docSnapshot) => ({
            ...(docSnapshot.data() as CurriculumTemplateDoc),
            id: docSnapshot.id,
          })),
        );
      },
      () => {
        setSavedTemplates([]);
      },
    );

    return () => {
      unsubscribeStudents();
      unsubscribeSessions();
      unsubscribeGroups();
      unsubscribeQuizzes();
      unsubscribeTemplates();
    };
  }, [userDoc]);

  const activeTemplates = useMemo(() => resolveActiveTemplates(savedTemplates), [savedTemplates]);
  const unclassifiedSessionCount = useMemo(
    () => sessions.filter((s) => !isSessionClassified(s)).length,
    [sessions],
  );

  const studentMap = useMemo(() => new Map(students.map((s) => [s.uid, s])), [students]);
  const selectedGroup = useMemo(
    () => groups.find((g) => g.id === selectedGroupId) ?? null,
    [groups, selectedGroupId],
  );
  const editingBatchSiblings = useMemo(
    () => (editingBatchId ? sessions.filter((s) => s.batchId === editingBatchId) : []),
    [editingBatchId, sessions],
  );

  // Target student IDs used for automatic lesson-part numbering
  const activeTargetStudentIds = useMemo(() => {
    if (editingSessionId) return selectedStudentId ? [selectedStudentId] : [];
    if (targetMode === "group" && selectedGroup) {
      return selectedGroup.studentIds.filter((uid) => studentMap.has(uid));
    }
    if (targetMode === "multi") return multiStudentIds.filter((uid) => studentMap.has(uid));
    return selectedStudentId ? [selectedStudentId] : [];
  }, [editingSessionId, targetMode, selectedGroup, multiStudentIds, selectedStudentId, studentMap]);

  // Auto-detect stage template from selected student or group
  useEffect(() => {
    if (editingSessionId) return;
    let gradeHint: string | undefined;
    if (targetMode === "group" && selectedGroup) {
      gradeHint =
        selectedGroup.gradeLevel ||
        studentMap.get(selectedGroup.studentIds[0] ?? "")?.gradeLevel;
    } else if (targetMode === "single" && selectedStudentId) {
      gradeHint = studentMap.get(selectedStudentId)?.gradeLevel;
    } else if (targetMode === "multi" && multiStudentIds.length > 0) {
      gradeHint = studentMap.get(multiStudentIds[0])?.gradeLevel;
    }
    const matched = findTemplateForGrade(activeTemplates, gradeHint);
    if (matched) {
      setSessionTemplateId(matched.id);
    } else if (!sessionTemplateId && activeTemplates[0]) {
      setSessionTemplateId(activeTemplates[0].id);
    }
  }, [
    editingSessionId,
    targetMode,
    selectedGroup,
    selectedStudentId,
    multiStudentIds,
    studentMap,
    activeTemplates,
    sessionTemplateId,
  ]);

  const activeSessionTemplate = useMemo(
    () => activeTemplates.find((t) => t.id === sessionTemplateId) ?? activeTemplates[0] ?? null,
    [activeTemplates, sessionTemplateId],
  );

  const availableSessionUnits = useMemo(
    () => getUnitsForSelection(activeSessionTemplate, sessionTrack, sessionTerm),
    [activeSessionTemplate, sessionTrack, sessionTerm],
  );

  const availableSessionLessons = useMemo(() => {
    const found = availableSessionUnits.find((u) => u.title === sessionUnit);
    return found ? found.lessons : [];
  }, [availableSessionUnits, sessionUnit]);

  const autoNumberMeta = useMemo(() => {
    if (!sessionLesson.trim()) return null;
    return computeNextLessonSessionMeta(
      sessions,
      activeTargetStudentIds,
      activeSessionTemplate,
      sessionTrack,
      sessionTrack === "term" ? sessionTerm : undefined,
      sessionUnit,
      sessionLesson,
    );
  }, [
    sessions,
    activeTargetStudentIds,
    activeSessionTemplate,
    sessionTrack,
    sessionTerm,
    sessionUnit,
    sessionLesson,
  ]);

  // Auto-fill unified title ("اسم الدرس — الحصة N") & order code when selecting a lesson for a new session
  useEffect(() => {
    if (editingSessionId || !autoNumberMeta || !sessionLesson.trim()) return;
    if (!titleManuallyEdited) {
      setVideoTitle(autoNumberMeta.suggestedTitle);
    }
    setSessionOrder(String(autoNumberMeta.suggestedOrder));
  }, [editingSessionId, autoNumberMeta, sessionLesson, titleManuallyEdited]);

  const resetSessionForm = () => {
    setEditingSessionId(null);
    setEditingBatchId(null);
    setApplyEditToBatch(true);
    setTitleManuallyEdited(false);
    setUseCustomCurriculum(false);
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

    if (!videoTitle.trim() || !driveFileId.trim()) {
      setFeedbackError("يرجى تعبئة عنوان الجلسة ومعرّف ملف Google Drive.");
      return;
    }

    const db = getFirebaseDb();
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

    setIsLinking(true);

    try {
      if (editingSessionId) {
        const updatePayload = {
          videoTitle: videoTitle.trim(),
          driveFileId: cleanedDriveId,
          sessionDate: cleanDate,
          sessionOrder: parsedOrder && !Number.isNaN(parsedOrder) ? parsedOrder : deleteField(),
          description: cleanDescription ? cleanDescription : deleteField(),
          curriculum,
        };

        if (editingBatchId && applyEditToBatch && editingBatchSiblings.length > 1) {
          const batch = writeBatch(db);
          editingBatchSiblings.forEach((sibling) => {
            batch.update(doc(db, "sessions", sibling.id), updatePayload);
          });
          await batch.commit();
          resetSessionForm();
          setFeedback(
            `تم تحديث الحصة لجميع طلاب المجموعة (${editingBatchSiblings.length} طالب) مع الحفاظ التام على تقدّم كل طالب.`,
          );
        } else {
          const selectedStudent = studentMap.get(selectedStudentId);
          await updateDoc(doc(db, "sessions", editingSessionId), {
            ...updatePayload,
            ...(selectedStudentId ? { studentId: selectedStudentId } : {}),
            gradeLevel: selectedStudent?.gradeLevel ? selectedStudent.gradeLevel : deleteField(),
          });
          resetSessionForm();
          setFeedback("تم تحديث بيانات الجلسة بنجاح مع الحفاظ الكامل على تقدّم الطالب.");
        }
        return;
      }

      // تحديد قائمة الطلبة المستهدفين حسب وضع الربط (مجموعة / طالب واحد / عدة طلاب).
      let targetStudentIds: string[] = [];
      let activeGroup: GroupWithId | null = null;

      if (targetMode === "group") {
        if (!selectedGroup) {
          setFeedbackError("يرجى اختيار المجموعة أولاً.");
          setIsLinking(false);
          return;
        }
        activeGroup = selectedGroup;
        targetStudentIds = selectedGroup.studentIds.filter((uid) => studentMap.has(uid));
        if (targetStudentIds.length === 0) {
          setFeedbackError("المجموعة المختارة لا تحتوي على طلاب نشطين بعد.");
          setIsLinking(false);
          return;
        }
      } else if (targetMode === "multi") {
        targetStudentIds = multiStudentIds.filter((uid) => studentMap.has(uid));
        if (targetStudentIds.length === 0) {
          setFeedbackError("اختر طالبًا واحدًا على الأقل من القائمة.");
          setIsLinking(false);
          return;
        }
      } else {
        if (!selectedStudentId) {
          setFeedbackError("يرجى اختيار الطالب قبل الربط.");
          setIsLinking(false);
          return;
        }
        targetStudentIds = [selectedStudentId];
      }

      const now = Date.now();
      const batchId = targetStudentIds.length > 1 || activeGroup ? crypto.randomUUID() : undefined;

      if (targetStudentIds.length === 1 && !activeGroup) {
        const student = studentMap.get(targetStudentIds[0]);
        const resolvedGrade = student?.gradeLevel || activeSessionTemplate?.name;
        const newSession: Omit<SessionDoc, "sessionId"> = {
          studentId: targetStudentIds[0],
          ...(resolvedGrade ? { gradeLevel: resolvedGrade } : {}),
          videoTitle: videoTitle.trim(),
          driveFileId: cleanedDriveId,
          quizPassed: false,
          sessionDate: cleanDate,
          ...(parsedOrder && !Number.isNaN(parsedOrder) ? { sessionOrder: parsedOrder } : {}),
          ...(autoNumberMeta ? { lessonPart: autoNumberMeta.nextPart } : {}),
          ...(cleanDescription ? { description: cleanDescription } : {}),
          curriculum,
          createdAt: now,
        };
        await addDoc(collection(db, "sessions"), newSession);
        resetSessionForm();
        setFeedback(`تم ربط الحصة بالطالب ${student?.displayName ?? ""} بنجاح.`);
      } else {
        const batch = writeBatch(db);
        const sessionsCol = collection(db, "sessions");
        targetStudentIds.forEach((uid) => {
          const student = studentMap.get(uid);
          const resolvedGrade = student?.gradeLevel || activeGroup?.gradeLevel || activeSessionTemplate?.name;
          const ref = doc(sessionsCol);
          const payload: Omit<SessionDoc, "sessionId"> = {
            studentId: uid,
            ...(resolvedGrade ? { gradeLevel: resolvedGrade } : {}),
            videoTitle: videoTitle.trim(),
            driveFileId: cleanedDriveId,
            quizPassed: false,
            sessionDate: cleanDate,
            ...(activeGroup ? { groupId: activeGroup.id, groupName: activeGroup.name } : {}),
            ...(batchId ? { batchId } : {}),
            ...(parsedOrder && !Number.isNaN(parsedOrder) ? { sessionOrder: parsedOrder } : {}),
            ...(autoNumberMeta ? { lessonPart: autoNumberMeta.nextPart } : {}),
            ...(cleanDescription ? { description: cleanDescription } : {}),
            curriculum,
            createdAt: now,
          };
          batch.set(ref, payload);
        });
        await batch.commit();
        resetSessionForm();
        setFeedback(
          activeGroup
            ? `تم ربط الحصة تلقائيًا بجميع طلبة مجموعة «${activeGroup.name}» (${targetStudentIds.length} طالب) دفعة واحدة.`
            : `تم ربط الحصة تلقائيًا بـ ${targetStudentIds.length} طلاب دفعة واحدة.`,
        );
      }
    } catch {
      setFeedbackError("تعذر حفظ الجلسة. تحقق من الاتصال وحاول مرة أخرى.");
    } finally {
      setIsLinking(false);
    }
  };

  const handleEditSession = (session: SessionWithId) => {
    setTargetMode("single");
    setSelectedStudentId(session.studentId);
    setTitleManuallyEdited(true);
    setVideoTitle(session.videoTitle);
    setDriveFileId(session.driveFileId);
    setSessionDate(getSessionIsoDate(session));
    setSessionOrder(session.sessionOrder ? String(session.sessionOrder) : "");
    setSessionDescription(session.description ?? "");
    setEditingSessionId(session.id);
    setEditingBatchId(session.batchId ?? null);
    setApplyEditToBatch(Boolean(session.batchId));
    setSessionTrack(session.curriculum?.track ?? "term");
    setSessionTerm(session.curriculum?.term ?? "الفصل الأول");
    setSessionUnit(session.curriculum?.unit ?? "");
    setSessionLesson(session.curriculum?.lesson ?? "");
    const matchedTpl = findTemplateForGrade(
      activeTemplates,
      session.gradeLevel ?? studentMap.get(session.studentId)?.gradeLevel,
    );
    if (matchedTpl) setSessionTemplateId(matchedTpl.id);
    setUseCustomCurriculum(false);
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
    if (!window.confirm("هل أنت متأكد من حذف هذه الجلسة نهائيًا؟")) return;
    await deleteDoc(doc(getFirebaseDb(), "sessions", sessionId));
    if (editingSessionId === sessionId) resetSessionForm();
  };

  const handleDeleteBatch = async (batchId: string, title: string) => {
    const siblings = sessions.filter((s) => s.batchId === batchId);
    if (siblings.length === 0) return;
    if (
      !window.confirm(
        `هل أنت متأكد من حذف الحصة الجماعية «${title}» من حسابات جميع طلابها (${siblings.length} طالب)؟`,
      )
    ) {
      return;
    }
    const batch = writeBatch(getFirebaseDb());
    siblings.forEach((s) => batch.delete(doc(getFirebaseDb(), "sessions", s.id)));
    await batch.commit();
    if (editingBatchId === batchId) resetSessionForm();
  };

  const openStudentSession = (student: UserDoc) => {
    resetSessionForm();
    setTargetMode("single");
    setSelectedStudentId(student.uid);
    setWorkspace("sessions");
    window.setTimeout(() => {
      sessionFormRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  };

  const openGroupSession = (group: GroupWithId) => {
    resetSessionForm();
    setTargetMode("group");
    setSelectedGroupId(group.id);
    setWorkspace("sessions");
    window.setTimeout(() => {
      sessionFormRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  };

  const openStudentQuiz = (student: UserDoc) => {
    setQuizToEditId(undefined);
    setQuizGroupId(undefined);
    setQuizStudentId(student.uid);
    setWorkspace("quiz");
  };

  const openGroupQuiz = (group: GroupWithId) => {
    setQuizToEditId(undefined);
    setQuizStudentId(undefined);
    setQuizGroupId(group.id);
    setWorkspace("quiz");
  };

  const openQuizForEdit = (quizId: string) => {
    setQuizStudentId(undefined);
    setQuizGroupId(undefined);
    setQuizToEditId(quizId);
    setWorkspace("quiz");
  };

  const studentProgressByUid = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeStudentProgress>>();
    students.forEach((student) => {
      const studentSessions = sessions.filter((s) => s.studentId === student.uid);
      map.set(student.uid, computeStudentProgress(studentSessions, quizzes));
    });
    return map;
  }, [students, sessions, quizzes]);

  const studentsNeedingAttention = useMemo(() => {
    return students
      .map((student) => {
        const stats = studentProgressByUid.get(student.uid)!;
        return { student, stats };
      })
      .filter(({ stats }) => stats.totalSessions > 0 && stats.progressPct < 70)
      .sort((a, b) => a.stats.progressPct - b.stats.progressPct)
      .slice(0, 6);
  }, [students, studentProgressByUid]);

  if (isLoading || userDoc?.role !== "teacher") {
    return (
      <main className="dashboard-shell">
        <div className="studio-container">
          <p className="empty-state">جارٍ التحقق من الصلاحيات...</p>
        </div>
      </main>
    );
  }

  const studentsWithSessions = students.filter(
    (s) => (studentProgressByUid.get(s.uid)?.totalSessions ?? 0) > 0,
  );
  const averageProgress = studentsWithSessions.length
    ? Math.round(
        studentsWithSessions.reduce(
          (sum, s) => sum + (studentProgressByUid.get(s.uid)?.progressPct ?? 0),
          0,
        ) / studentsWithSessions.length,
      )
    : 0;

  const recentThreshold = Date.now() - 14 * 24 * 60 * 60 * 1000;
  const recentActivity = [
    ...sessions
      .filter((s) => s.createdAt > recentThreshold)
      .map((s) => ({
        id: `new-${s.id}`,
        kind: "new" as const,
        label: `حصة مضافة: ${s.videoTitle}${s.groupName ? ` (${s.groupName})` : ""}`,
        studentName: studentMap.get(s.studentId)?.displayName ?? "طالب",
        ts: s.createdAt,
      })),
    ...sessions
      .filter((s) => s.watchedAt && s.watchedAt > recentThreshold)
      .map((s) => ({
        id: `watch-${s.id}`,
        kind: "watch" as const,
        label: `تمت مشاهدة: ${s.videoTitle}`,
        studentName: studentMap.get(s.studentId)?.displayName ?? "طالب",
        ts: s.watchedAt!,
      })),
    ...sessions
      .filter((s) => s.quizPassed)
      .slice(0, 8)
      .map((s) => ({
        id: `pass-${s.id}`,
        kind: "pass" as const,
        label: `اجتياز اختبار: ${s.videoTitle}${typeof s.quizScore === "number" ? ` (${s.quizScore}%)` : ""}`,
        studentName: studentMap.get(s.studentId)?.displayName ?? "طالب",
        ts: s.quizCompletedAt ?? s.watchedAt ?? s.createdAt,
      })),
  ]
    .sort((a, b) => b.ts - a.ts)
    .slice(0, 10);

  const extractedPreviewId = driveFileId.trim() ? extractDriveFileId(driveFileId) : "";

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
              <p className="studio-user-sub">إدارة المجموعات والطلبة والحصص المسجلة والاختبارات</p>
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
            className={workspace === "curriculum" ? "workspace-tab active" : "workspace-tab"}
            onClick={() => setWorkspace("curriculum")}
          >
            <IconBook size={16} />
            <span>المناهج والتصنيف</span>
            {unclassifiedSessionCount > 0 && (
              <span className="workspace-tab-count">{unclassifiedSessionCount}</span>
            )}
          </button>
          <button
            type="button"
            className={workspace === "groups" ? "workspace-tab active" : "workspace-tab"}
            onClick={() => setWorkspace("groups")}
          >
            <IconLayers size={16} />
            <span>المجموعات</span>
            <span className="workspace-tab-count">{groups.length}</span>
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
            <span className="workspace-tab-count">{quizzes.length}</span>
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
                    <p className="panel-subtitle">متابعة فورية لطلبة المجموعات والحصص ونسب الإنجاز الفعلية</p>
                  </div>
                  <div className="form-actions-row">
                    <button type="button" className="primary-button" onClick={() => setWorkspace("sessions")}>
                      <IconPlus size={16} />
                      <span>ربط حصة جديدة</span>
                    </button>
                    <button type="button" className="btn-secondary" onClick={() => setWorkspace("groups")}>
                      <IconLayers size={15} />
                      <span>إدارة المجموعات</span>
                    </button>
                  </div>
                </div>

                <div className="teacher-stats-row">
                  <div className="teacher-stat-card teacher-stat-card--emerald">
                    <strong>{students.length}</strong>
                    <span>طالب مسجّل</span>
                  </div>
                  <div className="teacher-stat-card teacher-stat-card--sky">
                    <strong>{groups.length}</strong>
                    <span>مجموعة دراسية</span>
                  </div>
                  <div className="teacher-stat-card teacher-stat-card--coral">
                    <strong>{sessions.length}</strong>
                    <span>حصة مرتبطة</span>
                  </div>
                  <div className="teacher-stat-card teacher-stat-card--lime">
                    <strong>{averageProgress}%</strong>
                    <span>متوسط إنجاز الطلبة</span>
                  </div>
                </div>
              </article>

              {groups.length > 0 && (
                <article className="panel">
                  <div className="panel-header">
                    <h2>وصول سريع للمجموعات</h2>
                    <button type="button" className="btn-secondary btn-sm" onClick={() => setWorkspace("groups")}>
                      عرض الكل
                    </button>
                  </div>
                  <ul className="session-list">
                    {groups.slice(0, 5).map((group) => (
                      <li key={group.id} className="list-row">
                        <div className="list-row-info">
                          <span className="session-title">{group.name}</span>
                          <span className="student-email">{group.studentIds.length} طالب</span>
                        </div>
                        <button
                          type="button"
                          className="primary-button btn-sm"
                          onClick={() => openGroupSession(group)}
                        >
                          <IconVideo size={13} />
                          <span>ربط حصة</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </article>
              )}

              <article className={groups.length > 0 ? "panel" : "panel panel-wide"}>
                <div className="panel-header">
                  <h2>طلاب بحاجة لمتابعة</h2>
                </div>
                {studentsNeedingAttention.length > 0 ? (
                  <ul className="session-list">
                    {studentsNeedingAttention.map(({ student, stats }) => (
                      <li key={student.uid} className="list-row">
                        <div className="list-row-info">
                          <span className="student-name">{student.displayName}</span>
                          <span className="status-pill badge-draft">
                            <IconAlert size={12} />
                            <span className="tabular-nums">إنجاز {stats.progressPct}%</span>
                          </span>
                          <span className="student-email">
                            ({stats.remainingCount} حصة متبقية من {stats.totalSessions})
                          </span>
                        </div>
                        <button
                          type="button"
                          className="btn-secondary btn-sm"
                          onClick={() => {
                            setFocusedStudentId(student.uid);
                            setWorkspace("students");
                          }}
                        >
                          فتح الملف
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="empty-state">ممتاز! جميع الطلبة يسيرون بوتيرة إنجاز جيدة.</p>
                )}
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

          {workspace === "curriculum" && (
            <div className="panel-wide">
              <CurriculumManager
                savedTemplates={savedTemplates}
                activeTemplates={activeTemplates}
                sessions={sessions}
                students={students}
                groups={groups}
              />
            </div>
          )}

          {workspace === "groups" && (
            <article className="panel panel-wide">
              <div className="panel-header">
                <div>
                  <h2>مجموعات الطلبة ({groups.length})</h2>
                  <p className="panel-subtitle">
                    كوّن مجموعات للطلبة الذين يحضرون معًا لربط أي حصة فيديو أو اختبار بجميع حساباتهم دفعة واحدة.
                  </p>
                </div>
              </div>
              <GroupManager
                groups={groups}
                students={students}
                sessions={sessions}
                quizzes={quizzes}
                curriculumTemplates={activeTemplates}
                onLinkSessionToGroup={openGroupSession}
                onCreateQuizForGroup={openGroupQuiz}
              />
            </article>
          )}

          {workspace === "sessions" && (
            <>
              <article className="panel panel-wide" ref={sessionFormRef}>
                <div className="panel-header">
                  <div>
                    <h2>{editingSessionId ? "تعديل بيانات الحصة" : "ربط حصة فيديو جديدة"}</h2>
                    <p className="panel-subtitle">
                      اربط الفيديو بمجموعة كاملة دفعة واحدة، أو بطالب محدد، أو بعدة طلاب تختارهم مع ضبط التاريخ والمسار.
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
                    <div>
                      <strong>
                        وضع التعديل نشط — سيتم حفظ التغييرات دون المساس بمشاهدة الطلبة أو درجات اختباراتهم.
                      </strong>
                      {editingBatchId && editingBatchSiblings.length > 1 && (
                        <label className="checkbox-field" style={{ marginTop: 8 }}>
                          <input
                            type="checkbox"
                            checked={applyEditToBatch}
                            onChange={(event) => setApplyEditToBatch(event.target.checked)}
                          />
                          <span>
                            تطبيق التعديل على جميع طلاب هذه الحصة الجماعية معًا ({editingBatchSiblings.length} طالب)
                          </span>
                        </label>
                      )}
                    </div>
                    <button type="button" className="btn-secondary btn-sm" onClick={resetSessionForm}>
                      إلغاء
                    </button>
                  </div>
                )}

                <form className="link-form" onSubmit={(event) => void handleLinkVideo(event)}>
                  {!editingSessionId && (
                    <div>
                      <span className="math-inline-label" style={{ display: "block", marginBottom: 8 }}>
                        توجيه الحصة إلى:
                      </span>
                      <div className="segmented-control" role="tablist" aria-label="نوع التوجيه">
                        <button
                          type="button"
                          role="tab"
                          aria-selected={targetMode === "group"}
                          className={targetMode === "group" ? "segmented-btn active" : "segmented-btn"}
                          onClick={() => setTargetMode("group")}
                        >
                          <IconLayers size={14} />
                          <span>مجموعة كاملة ({groups.length})</span>
                        </button>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={targetMode === "single"}
                          className={targetMode === "single" ? "segmented-btn active" : "segmented-btn"}
                          onClick={() => setTargetMode("single")}
                        >
                          <IconUsers size={14} />
                          <span>طالب واحد</span>
                        </button>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={targetMode === "multi"}
                          className={targetMode === "multi" ? "segmented-btn active" : "segmented-btn"}
                          onClick={() => setTargetMode("multi")}
                        >
                          <IconCheckCircle size={14} />
                          <span>تحديد عدة طلاب</span>
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="form-grid-2">
                    {!editingSessionId && targetMode === "group" && (
                      <label className="field">
                        <span>اختر المجموعة</span>
                        <select
                          required
                          value={selectedGroupId}
                          onChange={(event) => setSelectedGroupId(event.target.value)}
                        >
                          <option value="">اختر مجموعة...</option>
                          {groups.map((group) => (
                            <option key={group.id} value={group.id}>
                              {group.name} ({group.studentIds.length} طالب)
                              {group.gradeLevel ? ` — ${group.gradeLevel}` : ""}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}

                    {(editingSessionId || targetMode === "single") && (
                      <label className="field">
                        <span>الطالب</span>
                        <select
                          required
                          disabled={Boolean(editingSessionId && editingBatchId && applyEditToBatch)}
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
                    )}

                    <label className="field">
                      <span>عنوان الحصة / الفيديو (يتولّد تلقائياً عند اختيار الدرس)</span>
                      <input
                        required
                        type="text"
                        value={videoTitle}
                        onChange={(event) => {
                          setTitleManuallyEdited(true);
                          setVideoTitle(event.target.value);
                        }}
                        placeholder="مثال: قاعدة السلسلة — الحصة 3"
                      />
                    </label>
                  </div>

                  {!editingSessionId && targetMode === "group" && selectedGroup && (
                    <div className="linked-student-context">
                      سترتبط هذه الحصة تلقائيًا بحسابات{" "}
                      <strong>{selectedGroup.studentIds.filter((uid) => studentMap.has(uid)).length} طالب</strong> في
                      مجموعة <strong>{selectedGroup.name}</strong>:{" "}
                      {selectedGroup.studentIds
                        .map((uid) => studentMap.get(uid)?.displayName)
                        .filter(Boolean)
                        .join("، ")}
                    </div>
                  )}

                  {!editingSessionId && targetMode === "group" && groups.length === 0 && (
                    <p className="auth-error">
                      لا توجد مجموعات بعد. انتقل إلى تبويب «المجموعات» لإنشاء أول مجموعة.
                    </p>
                  )}

                  {!editingSessionId && targetMode === "multi" && (
                    <fieldset className="student-assignment">
                      <legend>اختر الطلاب المستهدفين ({multiStudentIds.length} محدد)</legend>
                      <div className="student-assignment-grid">
                        {students.map((student) => {
                          const checked = multiStudentIds.includes(student.uid);
                          return (
                            <div
                              key={student.uid}
                              className={checked ? "student-assignment-row assigned" : "student-assignment-row"}
                            >
                              <label className="checkbox-field">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(event) =>
                                    setMultiStudentIds((prev) =>
                                      event.target.checked
                                        ? [...prev, student.uid]
                                        : prev.filter((id) => id !== student.uid),
                                    )
                                  }
                                />
                                <span>
                                  <strong>{student.displayName}</strong>
                                  {student.gradeLevel ? ` · ${student.gradeLevel}` : ""}
                                </span>
                              </label>
                            </div>
                          );
                        })}
                      </div>
                    </fieldset>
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

                  {extractedPreviewId && (
                    <p className="quiz-hint">
                      معرّف الملف المستخرج: <code dir="ltr">{extractedPreviewId}</code>
                    </p>
                  )}

                  <div className="curriculum-picker-box">
                    <div className="card-header-row" style={{ marginBottom: 10 }}>
                      <div>
                        <strong>تصنيف الحصة ضمن شجرة المنهاج (ترقيم تلقائي)</strong>
                        <p className="quiz-hint" style={{ margin: "2px 0 0" }}>
                          اختر المرحلة والفصل والوحدة والدرس ليُرقّم البرنامج الحصة تلقائياً ويرتّبها في شجرة الطالب.
                        </p>
                      </div>
                      <label className="checkbox-field">
                        <input
                          type="checkbox"
                          checked={useCustomCurriculum}
                          onChange={(e) => setUseCustomCurriculum(e.target.checked)}
                        />
                        <span>إدخال يدوي مخصص</span>
                      </label>
                    </div>

                    {!useCustomCurriculum ? (
                      <div className="curriculum-grid">
                        <label className="field">
                          <span>1. المرحلة / المادة</span>
                          <select
                            value={activeSessionTemplate?.id ?? ""}
                            onChange={(e) => {
                              setSessionTemplateId(e.target.value);
                              setSessionUnit("");
                              setSessionLesson("");
                            }}
                          >
                            {activeTemplates.map((tpl) => (
                              <option key={tpl.id} value={tpl.id}>
                                {tpl.name}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="field">
                          <span>2. المسار / الفصل</span>
                          <select
                            value={sessionTrack === "foundation" ? "foundation" : sessionTerm}
                            onChange={(e) => {
                              if (e.target.value === "foundation") {
                                setSessionTrack("foundation");
                              } else {
                                setSessionTrack("term");
                                setSessionTerm(e.target.value);
                              }
                              setSessionUnit("");
                              setSessionLesson("");
                            }}
                          >
                            <option value="foundation">{FOUNDATION_LABEL}</option>
                            <option value={TERM_1_LABEL}>{TERM_1_LABEL}</option>
                            <option value={TERM_2_LABEL}>{TERM_2_LABEL}</option>
                          </select>
                        </label>

                        <label className="field">
                          <span>3. الوحدة</span>
                          <select
                            value={sessionUnit}
                            onChange={(e) => {
                              setSessionUnit(e.target.value);
                              setSessionLesson("");
                              setTitleManuallyEdited(false);
                            }}
                          >
                            <option value="">اختر الوحدة...</option>
                            {availableSessionUnits.map((u) => (
                              <option key={u.id} value={u.title}>
                                {u.title}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="field">
                          <span>4. الدرس</span>
                          <select
                            value={sessionLesson}
                            disabled={!sessionUnit}
                            onChange={(e) => {
                              setSessionLesson(e.target.value);
                              setTitleManuallyEdited(false);
                            }}
                          >
                            <option value="">اختر الدرس...</option>
                            {availableSessionLessons.map((l) => (
                              <option key={l} value={l}>
                                {l}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>
                    ) : (
                      <div className="curriculum-grid">
                        <label className="field">
                          <span>المسار</span>
                          <select
                            value={sessionTrack}
                            onChange={(event) => setSessionTrack(event.target.value as "foundation" | "term")}
                          >
                            <option value="foundation">{FOUNDATION_LABEL}</option>
                            <option value="term">الفصل الدراسي</option>
                          </select>
                        </label>
                        {sessionTrack === "term" && (
                          <label className="field">
                            <span>الفصل الدراسي</span>
                            <input
                              value={sessionTerm}
                              onChange={(event) => setSessionTerm(event.target.value)}
                              placeholder={TERM_1_LABEL}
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
                            onChange={(event) => {
                              setSessionLesson(event.target.value);
                              setTitleManuallyEdited(false);
                            }}
                            placeholder="اسم الدرس"
                          />
                        </label>
                      </div>
                    )}

                    {!editingSessionId && autoNumberMeta && sessionLesson.trim() && (
                      <div className="auto-number-banner">
                        <div>
                          <strong>
                            ترقيم تلقائي: الحصة رقم {autoNumberMeta.nextPart} لدرس «{sessionLesson}»
                          </strong>
                          <span>
                            {autoNumberMeta.existingCount > 0
                              ? ` (تم رصد ${autoNumberMeta.existingCount} حصة سابقة لنفس الدرس)`
                              : " (أول حصة لهذا الدرس)"}
                            {" · "}الاسم المقترح: «{autoNumberMeta.suggestedTitle}»
                          </span>
                        </div>
                        {videoTitle !== autoNumberMeta.suggestedTitle && (
                          <button
                            type="button"
                            className="btn-secondary btn-sm"
                            onClick={() => {
                              setTitleManuallyEdited(false);
                              setVideoTitle(autoNumberMeta.suggestedTitle);
                            }}
                          >
                            اعتماد الاسم الموحّد
                          </button>
                        )}
                      </div>
                    )}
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

                  {feedbackError && <p className="auth-error">{feedbackError}</p>}
                  {feedback && <p className="form-feedback">{feedback}</p>}

                  <div className="form-actions-row">
                    <button type="submit" className="primary-button" disabled={isLinking}>
                      {isLinking
                        ? "جارٍ الحفظ والربط..."
                        : editingSessionId
                          ? editingBatchId && applyEditToBatch && editingBatchSiblings.length > 1
                            ? `حفظ التعديل للمجموعة (${editingBatchSiblings.length} طالب)`
                            : "حفظ تعديلات الحصة"
                          : targetMode === "group" && selectedGroup
                            ? `ربط الحصة بمجموعة «${selectedGroup.name}»`
                            : targetMode === "multi"
                              ? `ربط الحصة بـ ${multiStudentIds.length} طلاب`
                              : "ربط الحصة بالطالب"}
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
                      رتّب الجلسات حسب المسار أو التاريخ أو المجموعة أو الطالب، وعدّل أو عاين أي فيديو مباشرة.
                    </p>
                  </div>
                </div>
                <SessionManager
                  sessions={sessions}
                  students={students}
                  groups={groups}
                  quizzes={quizzes}
                  teacherEmail={userDoc.email}
                  onEdit={handleEditSession}
                  onCopy={(session) => void handleCopySession(session)}
                  onDelete={(sessionId) => void handleDeleteSession(sessionId)}
                  onDeleteBatch={(batchId, title) => void handleDeleteBatch(batchId, title)}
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
                    تابع نسبة إنجاز كل طالب فورًا، وافتح ملفه لإدارة حصصه ومجموعاته وأجهزته أو طباعة تقريره.
                  </p>
                </div>
              </div>
              <StudentManager
                students={students}
                sessions={sessions}
                groups={groups}
                quizzes={quizzes}
                curriculumTemplates={activeTemplates}
                initialSelectedStudentId={focusedStudentId}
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
                    أنشئ اختبارات يومية أو شاملة، وكلف مجموعة كاملة بضغطة واحدة مع ربط تلقائي لحصة كل طالب.
                  </p>
                </div>
              </div>
              <QuizBuilder
                sessions={sessions.map(({ id, videoTitle, studentId, sessionDate, createdAt, batchId, groupId }) => ({
                  id,
                  videoTitle,
                  studentId,
                  sessionDate,
                  createdAt,
                  batchId,
                  groupId,
                }))}
                students={students}
                groups={groups}
                curriculumTemplates={activeTemplates}
                assignedStudentId={quizStudentId}
                initialGroupId={quizGroupId}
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
