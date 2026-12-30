"use client";

import { type FormEvent, useMemo, useState } from "react";
import { addDoc, collection, deleteDoc, deleteField, doc, updateDoc, writeBatch } from "firebase/firestore";
import { getFirebaseDb } from "@/utils/firebase";
import { computeStudentProgress } from "@/utils/progress";
import {
  IconCalendar,
  IconEdit,
  IconLayers,
  IconPlus,
  IconQuiz,
  IconRefresh,
  IconSearch,
  IconTrash,
  IconUsers,
  IconVideo,
} from "@/components/Icons";
import type { CurriculumTemplateWithId } from "@/utils/curriculum";
import type { GroupDoc, QuizDoc, SessionDoc, UserDoc } from "@/types";

export type GroupWithId = GroupDoc & { id: string };
type SessionWithId = SessionDoc & { id: string };

interface GroupManagerProps {
  groups: GroupWithId[];
  students: UserDoc[];
  sessions: SessionWithId[];
  quizzes: QuizDoc[];
  curriculumTemplates?: CurriculumTemplateWithId[];
  onLinkSessionToGroup: (group: GroupWithId) => void;
  onCreateQuizForGroup: (group: GroupWithId) => void;
}

const GroupManager = ({
  groups,
  students,
  sessions,
  quizzes,
  curriculumTemplates = [],
  onLinkSessionToGroup,
  onCreateQuizForGroup,
}: GroupManagerProps) => {
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [gradeLevel, setGradeLevel] = useState("");
  const [schedule, setSchedule] = useState("");
  const [description, setDescription] = useState("");
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [memberSearch, setMemberSearch] = useState("");
  const [memberGradeFilter, setMemberGradeFilter] = useState("all");
  const [isSaving, setIsSaving] = useState(false);
  const [syncingGroupId, setSyncingGroupId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorFeedback, setErrorFeedback] = useState<string | null>(null);

  const studentMap = useMemo(() => new Map(students.map((s) => [s.uid, s])), [students]);
  const gradeOptions = useMemo(
    () => [...new Set(students.map((s) => s.gradeLevel).filter(Boolean))] as string[],
    [students],
  );

  const visibleCandidates = useMemo(() => {
    const needle = memberSearch.trim().toLowerCase();
    return students.filter((student) => {
      if (memberGradeFilter !== "all" && student.gradeLevel !== memberGradeFilter) return false;
      if (!needle) return true;
      return (
        student.displayName.toLowerCase().includes(needle) ||
        student.email.toLowerCase().includes(needle) ||
        (student.gradeLevel?.toLowerCase().includes(needle) ?? false)
      );
    });
  }, [students, memberSearch, memberGradeFilter]);

  const resetForm = () => {
    setEditingGroupId(null);
    setName("");
    setGradeLevel("");
    setSchedule("");
    setDescription("");
    setSelectedStudentIds([]);
  };

  const toggleMember = (uid: string, checked: boolean) => {
    setSelectedStudentIds((prev) =>
      checked ? (prev.includes(uid) ? prev : [...prev, uid]) : prev.filter((id) => id !== uid),
    );
  };

  const handleSelectAllVisible = () => {
    const next = new Set(selectedStudentIds);
    visibleCandidates.forEach((student) => next.add(student.uid));
    setSelectedStudentIds([...next]);
  };

  const handleClearVisible = () => {
    const visibleSet = new Set(visibleCandidates.map((s) => s.uid));
    setSelectedStudentIds((prev) => prev.filter((id) => !visibleSet.has(id)));
  };

  const handleEdit = (group: GroupWithId) => {
    setEditingGroupId(group.id);
    setName(group.name);
    setGradeLevel(group.gradeLevel ?? "");
    setSchedule(group.schedule ?? "");
    setDescription(group.description ?? "");
    setSelectedStudentIds(group.studentIds.filter((uid) => studentMap.has(uid)));
    setFeedback(null);
    setErrorFeedback(null);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFeedback(null);
    setErrorFeedback(null);

    if (!name.trim()) {
      setErrorFeedback("يرجى كتابة اسم المجموعة.");
      return;
    }

    if (selectedStudentIds.length === 0) {
      setErrorFeedback("اختر طالبًا واحدًا على الأقل لضمّه إلى المجموعة.");
      return;
    }

    setIsSaving(true);
    try {
      const db = getFirebaseDb();
      const now = Date.now();
      const cleanGrade = gradeLevel.trim();
      const cleanSchedule = schedule.trim();
      const cleanDesc = description.trim();

      if (editingGroupId) {
        await updateDoc(doc(db, "groups", editingGroupId), {
          name: name.trim(),
          gradeLevel: cleanGrade ? cleanGrade : deleteField(),
          schedule: cleanSchedule ? cleanSchedule : deleteField(),
          description: cleanDesc ? cleanDesc : deleteField(),
          studentIds: selectedStudentIds,
          updatedAt: now,
        });
        setFeedback(`تم تحديث المجموعة «${name.trim()}» بنجاح.`);
      } else {
        const groupPayload: Omit<GroupDoc, "id"> = {
          name: name.trim(),
          ...(cleanGrade ? { gradeLevel: cleanGrade } : {}),
          ...(cleanSchedule ? { schedule: cleanSchedule } : {}),
          ...(cleanDesc ? { description: cleanDesc } : {}),
          studentIds: selectedStudentIds,
          createdAt: now,
          updatedAt: now,
        };
        await addDoc(collection(db, "groups"), groupPayload);
        setFeedback(`تم إنشاء المجموعة «${name.trim()}» بنجاح وتضم ${selectedStudentIds.length} طالب.`);
      }
      resetForm();
    } catch {
      setErrorFeedback("تعذر حفظ المجموعة. تأكد من الاتصال وصلاحيات Firestore وحاول مجددًا.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteGroup = async (group: GroupWithId) => {
    if (
      !window.confirm(
        `حذف المجموعة «${group.name}»؟\nملاحظة: سيتم حذف المجموعة التنظيمية فقط، ولن يفقد أي طالب حصصه المسجلة سابقًا.`,
      )
    ) {
      return;
    }
    setErrorFeedback(null);
    try {
      await deleteDoc(doc(getFirebaseDb(), "groups", group.id));
      if (editingGroupId === group.id) resetForm();
      setFeedback(`تم حذف المجموعة «${group.name}» مع الحفاظ على جميع حصص الطلبة.`);
    } catch {
      setErrorFeedback("تعذر حذف المجموعة.");
    }
  };

  // يكتشف تلقائيًا الحصص المرتبطة بهذه المجموعة والتي تنقص أي طالب أُضيف حديثًا للمجموعة.
  const getMissingGroupLectures = (group: GroupWithId) => {
    const groupSessions = sessions.filter((s) => s.groupId === group.id);
    if (groupSessions.length === 0) return [];

    // تمثيل فريد لكل حصة جماعية حسب batchId أو (driveFileId + videoTitle)
    const uniqueTemplates = new Map<string, SessionWithId>();
    groupSessions.forEach((s) => {
      const key = s.batchId || `${s.driveFileId}::${s.videoTitle}`;
      if (!uniqueTemplates.has(key)) uniqueTemplates.set(key, s);
    });

    const missingEntries: { studentId: string; template: SessionWithId }[] = [];
    group.studentIds.forEach((uid) => {
      if (!studentMap.has(uid)) return;
      const studentSessions = sessions.filter((s) => s.studentId === uid);
      const studentKeys = new Set(
        studentSessions.map((s) => s.batchId || `${s.driveFileId}::${s.videoTitle}`),
      );
      const studentDriveIds = new Set(studentSessions.map((s) => s.driveFileId));

      uniqueTemplates.forEach((template, key) => {
        if (!studentKeys.has(key) && !studentDriveIds.has(template.driveFileId)) {
          missingEntries.push({ studentId: uid, template });
        }
      });
    });

    return missingEntries;
  };

  const handleSyncGroupSessions = async (group: GroupWithId) => {
    const missing = getMissingGroupLectures(group);
    if (missing.length === 0) return;

    setSyncingGroupId(group.id);
    setFeedback(null);
    setErrorFeedback(null);

    try {
      const db = getFirebaseDb();
      const batch = writeBatch(db);
      const sessionsCol = collection(db, "sessions");

      missing.forEach(({ studentId, template }) => {
        const student = studentMap.get(studentId);
        const newRef = doc(sessionsCol);
        const payload: Omit<SessionDoc, "sessionId"> = {
          studentId,
          ...(student?.gradeLevel || group.gradeLevel
            ? { gradeLevel: student?.gradeLevel || group.gradeLevel }
            : {}),
          videoTitle: template.videoTitle,
          driveFileId: template.driveFileId,
          quizPassed: false,
          groupId: group.id,
          groupName: group.name,
          ...(template.batchId ? { batchId: template.batchId } : {}),
          ...(template.sessionDate ? { sessionDate: template.sessionDate } : {}),
          ...(template.sessionOrder ? { sessionOrder: template.sessionOrder } : {}),
          ...(template.description ? { description: template.description } : {}),
          ...(template.curriculum ? { curriculum: template.curriculum } : {}),
          createdAt: template.createdAt,
        };
        batch.set(newRef, payload);
      });

      await batch.commit();
      setFeedback(`تمت مزامنة ${missing.length} حصة ناقصة بنجاح لأعضاء مجموعة «${group.name}».`);
    } catch {
      setErrorFeedback("تعذر مزامنة الحصص لأعضاء المجموعة الجدد.");
    } finally {
      setSyncingGroupId(null);
    }
  };

  return (
    <div className="student-manager">
      <div className="quiz-library-card">
        <div className="quiz-library-header">
          <h3>{editingGroupId ? "تعديل بيانات المجموعة" : "إنشاء مجموعة طلبة جديدة"}</h3>
          {editingGroupId && (
            <button type="button" className="btn-secondary btn-sm" onClick={resetForm}>
              إلغاء التعديل
            </button>
          )}
        </div>

        <form className="link-form" onSubmit={(event) => void handleSubmit(event)}>
          <div className="form-grid-3">
            <label className="field">
              <span>اسم المجموعة</span>
              <input
                required
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="مثال: مجموعة الحادي عشر - سبت واثنين"
              />
            </label>

            <label className="field">
              <span>المرحلة الدراسية (من قالب المناهج)</span>
              {curriculumTemplates.length > 0 ? (
                <select value={gradeLevel} onChange={(event) => setGradeLevel(event.target.value)}>
                  <option value="">اختر المرحلة الدراسية...</option>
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
                <input
                  type="text"
                  value={gradeLevel}
                  onChange={(event) => setGradeLevel(event.target.value)}
                  placeholder="مثال: الأول الثانوي الأكاديمي"
                />
              )}
            </label>

            <label className="field">
              <span>مواعيد الحصص (اختياري)</span>
              <input
                type="text"
                value={schedule}
                onChange={(event) => setSchedule(event.target.value)}
                placeholder="مثال: السبت والاثنين 6:00 مساءً"
              />
            </label>
          </div>

          <label className="field">
            <span>ملاحظات حول المجموعة (اختياري)</span>
            <input
              type="text"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="مثال: شعبة التأسيس والمتابعة المكثفة"
            />
          </label>

          <fieldset className="student-assignment">
            <legend>أعضاء المجموعة ({selectedStudentIds.length} طالب محدد)</legend>

            <div className="student-filter-row">
              <label className="field">
                <span>بحث عن طالب</span>
                <div className="search-input-wrap">
                  <IconSearch size={15} className="search-input-icon" />
                  <input
                    type="search"
                    value={memberSearch}
                    onChange={(event) => setMemberSearch(event.target.value)}
                    placeholder="اكتب اسم الطالب..."
                  />
                </div>
              </label>

              <label className="field">
                <span>تصفية حسب المرحلة</span>
                <select value={memberGradeFilter} onChange={(event) => setMemberGradeFilter(event.target.value)}>
                  <option value="all">كل المراحل ({students.length})</option>
                  {gradeOptions.map((grade) => (
                    <option key={grade} value={grade}>
                      {grade}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="form-actions-row">
              <button type="button" className="btn-secondary btn-sm" onClick={handleSelectAllVisible}>
                تحديد كل الظاهرين ({visibleCandidates.length})
              </button>
              <button type="button" className="btn-secondary btn-sm" onClick={handleClearVisible}>
                إلغاء تحديد الظاهرين
              </button>
            </div>

            <div className="student-assignment-grid">
              {visibleCandidates.map((student) => {
                const isSelected = selectedStudentIds.includes(student.uid);
                return (
                  <div
                    key={student.uid}
                    className={isSelected ? "student-assignment-row assigned" : "student-assignment-row"}
                  >
                    <label className="checkbox-field">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={(event) => toggleMember(student.uid, event.target.checked)}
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

            {students.length === 0 && <p className="empty-state">أضف طلابًا أولاً من تبويب «ملفات الطلاب».</p>}
          </fieldset>

          {errorFeedback && <p className="auth-error">{errorFeedback}</p>}
          {feedback && <p className="form-feedback">{feedback}</p>}

          <div className="form-actions-row">
            <button type="submit" className="primary-button" disabled={isSaving}>
              <IconPlus size={15} />
              <span>{isSaving ? "جارٍ الحفظ..." : editingGroupId ? "حفظ تعديلات المجموعة" : "إنشاء المجموعة"}</span>
            </button>
          </div>
        </form>
      </div>

      {groups.length === 0 ? (
        <p className="empty-state">
          لم تقم بإنشاء أي مجموعات بعد. أنشئ مجموعة من النموذج أعلاه لربط الحصص والاختبارات بجميع طلاب المجموعة بضغطة واحدة.
        </p>
      ) : (
        <div className="groups-grid">
          {groups.map((group) => {
            const members = group.studentIds
              .map((uid) => studentMap.get(uid))
              .filter((s): s is UserDoc => Boolean(s));
            const groupSessions = sessions.filter((s) => s.groupId === group.id);
            const uniqueLecturesCount = new Set(
              groupSessions.map((s) => s.batchId || `${s.driveFileId}::${s.videoTitle}`),
            ).size;
            const memberProgressList = members.map((m) => {
              const memberSessions = sessions.filter((s) => s.studentId === m.uid);
              return computeStudentProgress(memberSessions, quizzes).progressPct;
            });
            const avgProgress = memberProgressList.length
              ? Math.round(memberProgressList.reduce((sum, p) => sum + p, 0) / memberProgressList.length)
              : 0;
            const missingSync = getMissingGroupLectures(group);

            return (
              <article key={group.id} className="group-card">
                <div className="group-card-header">
                  <div>
                    <div className="session-card-title-row">
                      <span className="group-icon-badge">
                        <IconLayers size={16} />
                      </span>
                      <h3>{group.name}</h3>
                    </div>
                    <div className="session-meta-row" style={{ marginTop: 6 }}>
                      {group.gradeLevel && <span className="breadcrumb-chip">{group.gradeLevel}</span>}
                      {group.schedule && (
                        <span className="date-chip">
                          <IconCalendar size={12} />
                          <span>{group.schedule}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="group-progress-badge" title="متوسط إنجاز طلبة المجموعة">
                    <strong className="tabular-nums">{avgProgress}%</strong>
                    <span>متوسط الإنجاز</span>
                  </div>
                </div>

                {group.description && <p className="session-desc">{group.description}</p>}

                <div className="group-stats-strip">
                  <span>
                    <IconUsers size={14} /> {members.length} طالب
                  </span>
                  <span>
                    <IconVideo size={14} /> {uniqueLecturesCount} حصة جماعية
                  </span>
                </div>

                <div className="group-members-chips">
                  {members.map((member) => (
                    <span key={member.uid} className="member-chip">
                      {member.displayName}
                    </span>
                  ))}
                  {members.length === 0 && <span className="quiz-hint">لا يوجد أعضاء نشطون في هذه المجموعة.</span>}
                </div>

                <div className="group-card-actions">
                  <button
                    type="button"
                    className="primary-button btn-sm"
                    onClick={() => onLinkSessionToGroup(group)}
                    disabled={members.length === 0}
                  >
                    <IconVideo size={14} />
                    <span>ربط حصة للمجموعة</span>
                  </button>
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => onCreateQuizForGroup(group)}
                    disabled={members.length === 0}
                  >
                    <IconQuiz size={14} />
                    <span>اختبار للمجموعة</span>
                  </button>
                  {missingSync.length > 0 && (
                    <button
                      type="button"
                      className="btn-emerald btn-sm"
                      disabled={syncingGroupId === group.id}
                      onClick={() => void handleSyncGroupSessions(group)}
                    >
                      <IconRefresh size={14} />
                      <span>
                        {syncingGroupId === group.id
                          ? "جارٍ المزامنة..."
                          : `مزامنة (${missingSync.length} حصة ناقصة)`}
                      </span>
                    </button>
                  )}
                  <button type="button" className="btn-secondary btn-sm" onClick={() => handleEdit(group)}>
                    <IconEdit size={13} />
                    <span>تعديل</span>
                  </button>
                  <button type="button" className="btn-danger btn-sm" onClick={() => void handleDeleteGroup(group)}>
                    <IconTrash size={13} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default GroupManager;
