"use client";

import { type FormEvent, useEffect, useMemo, useState } from "react";
import { collection, deleteDoc, doc, onSnapshot, query, where } from "firebase/firestore";
import { FirebaseError } from "firebase/app";
import { getFirebaseDb } from "@/utils/firebase";
import {
  createStudentAccountDirect,
  createStudentInvite,
  deleteStudentAccount,
  translateFirebaseError,
} from "@/utils/auth";
import { createStudentDriveFolder, isGoogleDriveConfigured, requestGoogleDriveToken } from "@/utils/googleDrive";
import { computeStudentProgress } from "@/utils/progress";
import { IconCopy, IconLayers, IconLock, IconSearch, IconTrash, IconUnlock, IconUsers } from "@/components/Icons";
import StudentProfile from "@/components/StudentProfile";
import type { GroupWithId } from "@/components/GroupManager";
import type { CurriculumTemplateWithId } from "@/utils/curriculum";
import type { QuizDoc, SessionDoc, StudentInviteDoc, UserDoc } from "@/types";

type SessionWithId = SessionDoc & { id: string };

interface StudentManagerProps {
  students: UserDoc[];
  sessions: SessionWithId[];
  groups: GroupWithId[];
  quizzes: QuizDoc[];
  curriculumTemplates?: CurriculumTemplateWithId[];
  initialSelectedStudentId?: string;
  isOwner?: boolean;
  onAddSession: (student: UserDoc) => void;
  onAddQuiz: (student: UserDoc) => void;
  onEditSession: (session: SessionWithId) => void;
  onDeleteSession: (sessionId: string) => void;
  onEditQuiz: (quizId: string) => void;
}

interface GeneratedInvite {
  email: string;
  code: string;
  displayName: string;
}

const buildInviteMailto = (email: string, name: string, code: string): string => {
  const subject = encodeURIComponent("رمز تسجيل حسابك في EduVault");
  const body = encodeURIComponent(
    `مرحبًا ${name}،\n\nرمز تسجيل حسابك في منصة EduVault هو: ${code}\n\nافتح صفحة تسجيل الدخول، اختر تبويب "تسجيل طالب"، وأكمل بياناتك بهذا الرمز لإنشاء كلمة مرورك الخاصة.\n\nبالتوفيق!`,
  );
  return `mailto:${email}?subject=${subject}&body=${body}`;
};

const StudentManager = ({
  students,
  sessions,
  groups,
  quizzes,
  curriculumTemplates = [],
  initialSelectedStudentId,
  isOwner,
  onAddSession,
  onAddQuiz,
  onEditSession,
  onDeleteSession,
  onEditQuiz,
}: StudentManagerProps) => {
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [parentEmail, setParentEmail] = useState("");
  const [gradeLevel, setGradeLevel] = useState("");
  const [createDriveFolder, setCreateDriveFolder] = useState(isGoogleDriveConfigured());
  const [createDirect, setCreateDirect] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [generatedInvite, setGeneratedInvite] = useState<GeneratedInvite | null>(null);
  const [deletingUid, setDeletingUid] = useState<string | null>(null);
  const [gradeFilter, setGradeFilter] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(initialSelectedStudentId ?? null);
  const [pendingInvites, setPendingInvites] = useState<StudentInviteDoc[]>([]);

  useEffect(() => {
    if (initialSelectedStudentId) {
      setSelectedStudentId(initialSelectedStudentId);
    }
  }, [initialSelectedStudentId]);

  const selectedStudent = selectedStudentId
    ? students.find((student) => student.uid === selectedStudentId) ?? null
    : null;

  const progressByUid = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeStudentProgress>>();
    students.forEach((student) => {
      const studentSessions = sessions.filter((s) => s.studentId === student.uid);
      map.set(student.uid, computeStudentProgress(studentSessions, quizzes));
    });
    return map;
  }, [students, sessions, quizzes]);

  const groupsByUid = useMemo(() => {
    const map = new Map<string, GroupWithId[]>();
    groups.forEach((group) => {
      group.studentIds.forEach((uid) => {
        const list = map.get(uid) ?? [];
        list.push(group);
        map.set(uid, list);
      });
    });
    return map;
  }, [groups]);

  const gradeLevels = [...new Set(students.map((student) => student.gradeLevel).filter(Boolean))] as string[];
  const searchNeedle = searchTerm.trim().toLowerCase();
  const visibleStudents = students
    .filter((student) => gradeFilter === "all" || student.gradeLevel === gradeFilter)
    .filter(
      (student) =>
        !searchNeedle ||
        student.displayName.toLowerCase().includes(searchNeedle) ||
        student.email.toLowerCase().includes(searchNeedle) ||
        (student.studentCode?.toLowerCase().includes(searchNeedle) ?? false),
    );

  useEffect(() => {
    const invitesQuery = query(collection(getFirebaseDb(), "studentInvites"), where("used", "==", false));
    const unsubscribe = onSnapshot(invitesQuery, (snapshot) => {
      const invites = snapshot.docs.map((entry) => entry.data() as StudentInviteDoc);
      invites.sort((a, b) => b.createdAt - a.createdAt);
      setPendingInvites(invites);
    });
    return unsubscribe;
  }, []);

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFeedback(null);
    setSuccessMessage(null);
    setIsCreating(true);

    try {
      const token = createDriveFolder ? await requestGoogleDriveToken() : null;
      const driveFolderId = token ? await createStudentDriveFolder(token, displayName, gradeLevel) : undefined;

      if (isOwner && createDirect) {
        await createStudentAccountDirect({
          email,
          displayName,
          phone,
          parentEmail: parentEmail || undefined,
          gradeLevel: gradeLevel || undefined,
          driveFolderId,
        });
        setSuccessMessage(
          "تم إنشاء حساب الطالب مباشرةً وتفعيله (اشتراك مميّز لسنة)، وأُرسل رابط تعيين كلمة المرور إلى بريده.",
        );
      } else {
        const invite = await createStudentInvite({
          email,
          displayName,
          phone,
          parentEmail: parentEmail || undefined,
          gradeLevel: gradeLevel || undefined,
          driveFolderId,
        });
        setGeneratedInvite({ email: invite.email, code: invite.code, displayName: invite.displayName });
      }

      setDisplayName("");
      setEmail("");
      setPhone("");
      setParentEmail("");
      setGradeLevel("");
    } catch (err) {
      const message =
        err instanceof FirebaseError ? translateFirebaseError(err.code) : "تعذر إنشاء حساب الطالب. حاول مرة أخرى.";
      setFeedback(message);
    } finally {
      setIsCreating(false);
    }
  };

  const handleDeleteInvite = async (code: string) => {
    if (!window.confirm("حذف دعوة التسجيل هذه؟ سيحتاج الطالب رمزًا جديدًا للتسجيل.")) return;
    await deleteDoc(doc(getFirebaseDb(), "studentInvites", code));
  };

  const handleDelete = async (studentUid: string, studentName: string) => {
    const confirmed = window.confirm(
      `هل أنت متأكد من حذف الطالب "${studentName}"؟ سيفقد القدرة على الدخول، وستُحذف جلساته واختباراته المرتبطة.`,
    );
    if (!confirmed) return;

    setFeedback(null);
    setDeletingUid(studentUid);

    try {
      await deleteStudentAccount(studentUid);
      if (selectedStudentId === studentUid) setSelectedStudentId(null);
    } catch {
      setFeedback("تعذر حذف الطالب. حاول مرة أخرى.");
    } finally {
      setDeletingUid(null);
    }
  };

  return (
    <div className="student-manager">
      {selectedStudent && (
        <StudentProfile
          key={selectedStudent.uid}
          student={selectedStudent}
          studentGroups={groupsByUid.get(selectedStudent.uid) ?? []}
          curriculumTemplates={curriculumTemplates}
          onClose={() => setSelectedStudentId(null)}
          onAddSession={onAddSession}
          onAddQuiz={onAddQuiz}
          onEditSession={onEditSession}
          onDeleteSession={onDeleteSession}
          onEditQuiz={onEditQuiz}
        />
      )}

      <div className="filter-toolbar no-print">
        <div className="student-filter-row">
          <label className="field">
            <span>بحث بالاسم أو البريد أو الرمز</span>
            <div className="search-input-wrap">
              <IconSearch size={15} className="search-input-icon" />
              <input
                type="search"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                placeholder="اكتب للبحث عن طالب..."
              />
            </div>
          </label>
          <label className="field">
            <span>تصفية حسب المرحلة الدراسية</span>
            <select value={gradeFilter} onChange={(event) => setGradeFilter(event.target.value)}>
              <option value="all">كل المراحل ({students.length})</option>
              {gradeLevels.map((grade) => (
                <option key={grade} value={grade}>
                  {grade}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <ul className="student-list student-manager-list no-print">
        {visibleStudents.map((student) => {
          const isBound = Boolean(student.primaryDeviceId ?? student.deviceId);
          const stats = progressByUid.get(student.uid);
          const studentGroups = groupsByUid.get(student.uid) ?? [];

          return (
            <li key={student.uid} className="list-row">
              <div className="list-row-info">
                <span className="student-name">{student.displayName}</span>
                <span className="student-email">
                  <bdi dir="ltr">{student.email}</bdi>
                  {student.gradeLevel ? ` · ${student.gradeLevel}` : ""}
                </span>
                {student.studentCode && (
                  <code className="student-code-badge" dir="ltr">
                    {student.studentCode}
                  </code>
                )}
                {studentGroups.map((group) => (
                  <span key={group.id} className="status-pill badge-group">
                    <IconLayers size={11} />
                    <span>{group.name}</span>
                  </span>
                ))}
                <span className={isBound ? "status-pill badge-pass" : "status-pill badge-unwatched"}>
                  {isBound ? <IconLock size={13} /> : <IconUnlock size={13} />}
                  <span>{isBound ? "مرتبط بجهاز" : "بلا جهاز"}</span>
                </span>
                {stats && stats.totalSessions > 0 && (
                  <div className="mini-progress-wrap" title={`مكتمل ${stats.completedCount} من ${stats.totalSessions}`}>
                    <div className="mini-progress-bar">
                      <div className="mini-progress-fill" style={{ width: `${stats.progressPct}%` }} />
                    </div>
                    <span className="mini-progress-text tabular-nums">{stats.progressPct}%</span>
                  </div>
                )}
              </div>
              <div className="list-row-actions">
                <button
                  type="button"
                  className={selectedStudentId === student.uid ? "btn-emerald btn-sm" : "btn-secondary btn-sm"}
                  onClick={() => setSelectedStudentId(student.uid)}
                >
                  <IconUsers size={14} />
                  <span>فتح الملف</span>
                </button>
                <button
                  type="button"
                  className="btn-danger btn-sm"
                  disabled={deletingUid === student.uid}
                  onClick={() => void handleDelete(student.uid, student.displayName)}
                >
                  <IconTrash size={14} />
                  <span>{deletingUid === student.uid ? "جارٍ الحذف..." : "حذف"}</span>
                </button>
              </div>
            </li>
          );
        })}
        {visibleStudents.length === 0 && (
          <li className="empty-state">لا يوجد طلاب مطابقون للبحث أو التصفية الحالية.</li>
        )}
      </ul>

      {pendingInvites.length > 0 && (
        <div className="pending-invites no-print">
          <h3>دعوات بانتظار إكمال التسجيل ({pendingInvites.length})</h3>
          <ul className="student-list">
            {pendingInvites.map((invite) => (
              <li key={invite.code} className="list-row">
                <div className="list-row-info">
                  <span className="student-name">{invite.displayName}</span>
                  <span className="student-email">
                    <bdi dir="ltr">{invite.email}</bdi>
                  </span>
                  <code className="student-code-badge" dir="ltr">
                    {invite.code}
                  </code>
                </div>
                <div className="list-row-actions">
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => void navigator.clipboard.writeText(invite.code)}
                  >
                    <IconCopy size={13} />
                    <span>نسخ</span>
                  </button>
                  <a
                    className="btn-secondary btn-sm"
                    href={buildInviteMailto(invite.email, invite.displayName, invite.code)}
                  >
                    إرسال بالبريد
                  </a>
                  <button
                    type="button"
                    className="btn-danger btn-sm"
                    onClick={() => void handleDeleteInvite(invite.code)}
                  >
                    <IconTrash size={13} />
                    <span>حذف</span>
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="quiz-library-card no-print">
        <div className="quiz-library-header">
          <h3>إضافة طالب جديد</h3>
        </div>

        <form className="link-form" onSubmit={(event) => void handleCreate(event)}>
          <div className="form-grid-2">
            <label className="field">
              <span>اسم الطالب الكامل</span>
              <input
                required
                type="text"
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                placeholder="مثال: سارة أحمد"
              />
            </label>

            <label className="field">
              <span>البريد الإلكتروني</span>
              <input
                required
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="student@example.com"
                dir="ltr"
              />
            </label>
          </div>

          <div className="form-grid-3">
            <label className="field">
              <span>رقم الهاتف (للعلامة المائية)</span>
              <input
                required
                type="tel"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                placeholder="07xxxxxxxx"
                dir="ltr"
              />
            </label>

            <label className="field">
              <span>بريد ولي الأمر (اختياري)</span>
              <input
                type="email"
                value={parentEmail}
                onChange={(event) => setParentEmail(event.target.value)}
                placeholder="parent@example.com"
                dir="ltr"
              />
            </label>

            <label className="field">
              <span>المرحلة الدراسية (من قالب المناهج الموحّد)</span>
              {curriculumTemplates.length > 0 ? (
                <select value={gradeLevel} onChange={(event) => setGradeLevel(event.target.value)}>
                  <option value="">اختر المرحلة الدراسية...</option>
                  {curriculumTemplates.map((tpl) => (
                    <option key={tpl.id} value={tpl.name}>
                      {tpl.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={gradeLevel}
                  onChange={(event) => setGradeLevel(event.target.value)}
                  placeholder="مثال: الأول الثانوي الأكاديمي (الحادي عشر)"
                />
              )}
            </label>
          </div>

          <label className="checkbox-field">
            <input
              type="checkbox"
              checked={createDriveFolder}
              disabled={!isGoogleDriveConfigured()}
              onChange={(event) => setCreateDriveFolder(event.target.checked)}
            />
            <span>
              {isGoogleDriveConfigured()
                ? "إنشاء مجلد Google Drive باسم الطالب والمرحلة"
                : "أضف Google Client ID لتفعيل إنشاء مجلد Drive تلقائيًا"}
            </span>
          </label>

          {isOwner && (
            <label className="checkbox-field">
              <input type="checkbox" checked={createDirect} onChange={(event) => setCreateDirect(event.target.checked)} />
              <span>
                إنشاء الحساب مباشرة وتفعيله فورًا (تخطي رمز التسجيل) — للمالك فقط، ويمنح سنة اشتراك مميّز تلقائيًا
              </span>
            </label>
          )}

          <p className="quiz-hint">
            {isOwner && createDirect
              ? "سيُنشأ الحساب فورًا ونشطًا بالكامل، ويصل الطالب رابط Firebase الرسمي لتعيين كلمة مروره."
              : "سيتولّد رمز تسجيل فريد للطالب ليُكمل تسجيله بنفسه ويختار كلمة مروره الخاصة من صفحة الدخول."}
          </p>

          {feedback && <p className="auth-error">{feedback}</p>}
          {successMessage && <p className="form-feedback">{successMessage}</p>}

          <div className="form-actions-row">
            <button type="submit" className="primary-button" disabled={isCreating}>
              {isCreating
                ? "جارٍ الإنشاء..."
                : isOwner && createDirect
                  ? "إنشاء الحساب مباشرة"
                  : "توليد رمز تسجيل للطالب"}
            </button>
          </div>
        </form>

        {generatedInvite && (
          <div className="generated-credentials" style={{ marginTop: 14 }}>
            <p>تم توليد رمز التسجيل بنجاح. أرسله للطالب ليكمل تسجيله بنفسه:</p>
            <div className="credential-row">
              <span>البريد:</span>
              <code dir="ltr">{generatedInvite.email}</code>
            </div>
            <div className="credential-row">
              <span>رمز التسجيل:</span>
              <code dir="ltr">{generatedInvite.code}</code>
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => void navigator.clipboard.writeText(generatedInvite.code)}
              >
                <IconCopy size={13} />
                <span>نسخ</span>
              </button>
              <a
                className="btn-secondary btn-sm"
                href={buildInviteMailto(generatedInvite.email, generatedInvite.displayName, generatedInvite.code)}
              >
                إرسال بالبريد
              </a>
              <button type="button" className="btn-secondary btn-sm" onClick={() => setGeneratedInvite(null)}>
                إغلاق
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default StudentManager;
