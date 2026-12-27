"use client";

import { useMemo, useState } from "react";
import {
  compareSessionsChronological,
  formatArabicDate,
  formatCurriculumBreadcrumb,
  formatMonthYear,
  formatSessionDate,
  getSessionTimestamp,
} from "@/utils/dates";
import {
  IconBook,
  IconCalendar,
  IconCheckCircle,
  IconChevronDown,
  IconClock,
  IconCopy,
  IconEdit,
  IconEye,
  IconPlay,
  IconSearch,
  IconTrash,
  IconUsers,
} from "@/components/Icons";
import VideoPlayer from "@/components/VideoPlayer";
import type { SessionDoc, UserDoc } from "@/types";

type SessionWithId = SessionDoc & { id: string };
type GroupMode = "curriculum" | "timeline" | "student";
type StatusFilter = "all" | "passed" | "watched" | "unwatched";

interface SessionManagerProps {
  sessions: SessionWithId[];
  students: UserDoc[];
  teacherEmail: string;
  onEdit: (session: SessionWithId) => void;
  onCopy: (session: SessionWithId) => void;
  onDelete: (sessionId: string) => void;
}

const SessionManager = ({ sessions, students, teacherEmail, onEdit, onCopy, onDelete }: SessionManagerProps) => {
  const [groupMode, setGroupMode] = useState<GroupMode>("curriculum");
  const [sortDirection, setSortDirection] = useState<"desc" | "asc">("desc");
  const [searchTerm, setSearchTerm] = useState("");
  const [studentFilter, setStudentFilter] = useState("all");
  const [gradeFilter, setGradeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [previewSessionId, setPreviewSessionId] = useState<string | null>(null);

  const studentMap = useMemo(() => new Map(students.map((student) => [student.uid, student])), [students]);

  const gradeOptions = useMemo(() => {
    const set = new Set<string>();
    sessions.forEach((session) => {
      const grade = session.gradeLevel ?? studentMap.get(session.studentId)?.gradeLevel;
      if (grade) set.add(grade);
    });
    return [...set].sort((a, b) => a.localeCompare(b, "ar"));
  }, [sessions, studentMap]);

  const filteredSessions = useMemo(() => {
    const needle = searchTerm.trim().toLowerCase();
    return sessions
      .filter((session) => {
        if (studentFilter !== "all" && session.studentId !== studentFilter) return false;
        const effectiveGrade = session.gradeLevel ?? studentMap.get(session.studentId)?.gradeLevel ?? "";
        if (gradeFilter !== "all" && effectiveGrade !== gradeFilter) return false;
        if (statusFilter === "passed" && !session.quizPassed) return false;
        if (statusFilter === "watched" && (!session.watchedAt || session.quizPassed)) return false;
        if (statusFilter === "unwatched" && (session.watchedAt || session.quizPassed)) return false;
        if (!needle) return true;
        const studentName = studentMap.get(session.studentId)?.displayName.toLowerCase() ?? "";
        const breadcrumb = formatCurriculumBreadcrumb(session.curriculum).toLowerCase();
        return (
          session.videoTitle.toLowerCase().includes(needle) ||
          studentName.includes(needle) ||
          breadcrumb.includes(needle) ||
          (session.description?.toLowerCase().includes(needle) ?? false) ||
          formatSessionDate(session).toLowerCase().includes(needle)
        );
      })
      .sort((a, b) => compareSessionsChronological(a, b, sortDirection));
  }, [sessions, studentFilter, gradeFilter, statusFilter, searchTerm, sortDirection, studentMap]);

  const toggleGroup = (groupKey: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [groupKey]: !prev[groupKey] }));
  };

  const renderSessionCard = (session: SessionWithId) => {
    const student = studentMap.get(session.studentId);
    const isPreviewing = previewSessionId === session.id;
    const breadcrumb = formatCurriculumBreadcrumb(session.curriculum);

    return (
      <div key={session.id} className="session-card-item">
        <div className="session-card-top">
          <div className="session-card-main">
            <div className="session-card-title-row">
              {session.sessionOrder && <span className="session-order-pill">#{session.sessionOrder}</span>}
              <span className="session-title">{session.videoTitle}</span>
              <span className="date-chip" title="تاريخ الحصة">
                <IconCalendar size={13} />
                <span>{formatSessionDate(session)}</span>
              </span>
            </div>

            <div className="session-meta-row">
              <span className="session-student">{student?.displayName ?? "طالب غير مسجّل"}</span>
              <span className="breadcrumb-chip">{breadcrumb}</span>
              {session.quizPassed ? (
                <span className="status-pill badge-pass">
                  <IconCheckCircle size={13} />
                  <span>اجتاز الاختبار</span>
                </span>
              ) : session.watchedAt ? (
                <span className="status-pill badge-watched">
                  <IconEye size={13} />
                  <span>شوهدت ({formatArabicDate(session.watchedAt)})</span>
                </span>
              ) : (
                <span className="status-pill badge-unwatched">
                  <IconClock size={13} />
                  <span>لم تُشاهد بعد</span>
                </span>
              )}
            </div>

            {session.description && <p className="session-desc">{session.description}</p>}
          </div>

          <div className="list-row-actions">
            <button
              type="button"
              className="btn-secondary btn-sm"
              onClick={() => setPreviewSessionId(isPreviewing ? null : session.id)}
            >
              <IconPlay size={14} />
              <span>{isPreviewing ? "إخفاء المعاينة" : "معاينة"}</span>
            </button>
            <button type="button" className="btn-secondary btn-sm" onClick={() => onEdit(session)}>
              <IconEdit size={14} />
              <span>تعديل</span>
            </button>
            <button type="button" className="btn-secondary btn-sm" onClick={() => onCopy(session)}>
              <IconCopy size={14} />
              <span>نسخ</span>
            </button>
            <button type="button" className="btn-danger btn-sm" onClick={() => onDelete(session.id)}>
              <IconTrash size={14} />
              <span>حذف</span>
            </button>
          </div>
        </div>

        {isPreviewing && (
          <div className="session-preview-box">
            <VideoPlayer driveFileId={session.driveFileId} studentEmail={teacherEmail} studentPhone="معاينة المعلّم" />
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="session-manager">
      <div className="filter-toolbar">
        <div className="filter-toolbar-row">
          <label className="field">
            <span>بحث في الجلسات</span>
            <div className="search-input-wrap">
              <IconSearch size={15} className="search-input-icon" />
              <input
                type="search"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                placeholder="العنوان، الطالب، الوحدة، الدرس..."
              />
            </div>
          </label>

          <label className="field">
            <span>الطالب</span>
            <select value={studentFilter} onChange={(event) => setStudentFilter(event.target.value)}>
              <option value="all">جميع الطلاب</option>
              {students.map((student) => (
                <option key={student.uid} value={student.uid}>
                  {student.displayName}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>المرحلة الدراسية</span>
            <select value={gradeFilter} onChange={(event) => setGradeFilter(event.target.value)}>
              <option value="all">كل المراحل</option>
              {gradeOptions.map((grade) => (
                <option key={grade} value={grade}>
                  {grade}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>حالة الإنجاز</span>
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}>
              <option value="all">الكل</option>
              <option value="passed">اجتاز الاختبار</option>
              <option value="watched">شوهدت فقط</option>
              <option value="unwatched">لم تُشاهد بعد</option>
            </select>
          </label>
        </div>

        <div className="filter-toolbar-bottom">
          <div className="segmented-control" role="tablist" aria-label="طريقة التنظيم">
            <button
              type="button"
              role="tab"
              aria-selected={groupMode === "curriculum"}
              className={groupMode === "curriculum" ? "segmented-btn active" : "segmented-btn"}
              onClick={() => setGroupMode("curriculum")}
            >
              <IconBook size={14} />
              <span>حسب المرحلة والمسار</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={groupMode === "timeline"}
              className={groupMode === "timeline" ? "segmented-btn active" : "segmented-btn"}
              onClick={() => setGroupMode("timeline")}
            >
              <IconCalendar size={14} />
              <span>الخط الزمني بالتاريخ</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={groupMode === "student"}
              className={groupMode === "student" ? "segmented-btn active" : "segmented-btn"}
              onClick={() => setGroupMode("student")}
            >
              <IconUsers size={14} />
              <span>حسب الطالب</span>
            </button>
          </div>

          <div className="form-actions-row">
            <span className="session-group-meta">
              النتائج: <strong>{filteredSessions.length}</strong> من {sessions.length}
            </span>
            <button
              type="button"
              className="btn-secondary btn-sm"
              onClick={() => setSortDirection((prev) => (prev === "desc" ? "asc" : "desc"))}
            >
              <IconCalendar size={14} />
              <span>{sortDirection === "desc" ? "الأحدث تاريخًا أولاً" : "الأقدم تاريخًا أولاً"}</span>
            </button>
          </div>
        </div>
      </div>

      {filteredSessions.length === 0 && (
        <p className="empty-state">
          {sessions.length === 0 ? "لم يتم ربط أي جلسات بعد." : "لا توجد جلسات مطابقة لخيارات البحث والتصفية."}
        </p>
      )}

      {groupMode === "curriculum" &&
        Object.entries(
          filteredSessions.reduce<Record<string, SessionWithId[]>>((acc, session) => {
            const grade =
              session.gradeLevel ?? studentMap.get(session.studentId)?.gradeLevel ?? "بلا مرحلة محددة";
            (acc[grade] ??= []).push(session);
            return acc;
          }, {}),
        ).map(([grade, gradeSessions]) => {
          const isCollapsed = Boolean(collapsedGroups[`grade:${grade}`]);
          const completedInGrade = gradeSessions.filter((s) => s.quizPassed).length;
          const byCurriculum = gradeSessions.reduce<Record<string, SessionWithId[]>>((acc, session) => {
            const label = formatCurriculumBreadcrumb(session.curriculum);
            (acc[label] ??= []).push(session);
            return acc;
          }, {});

          return (
            <section key={grade} className="session-group-card">
              <button
                type="button"
                className="session-group-toggle"
                onClick={() => toggleGroup(`grade:${grade}`)}
                aria-expanded={!isCollapsed}
              >
                <div className="session-group-title-wrap">
                  <h3 className="session-group-title">{grade}</h3>
                  <span className="session-group-meta">
                    {gradeSessions.length} حصة · {completedInGrade} مجتازة
                  </span>
                </div>
                <IconChevronDown size={18} className={isCollapsed ? "chevron-icon" : "chevron-icon rotated"} />
              </button>

              {!isCollapsed && (
                <div className="session-group-body">
                  {Object.entries(byCurriculum).map(([label, lessonSessions]) => (
                    <div key={label} className="session-subgroup">
                      <p className="session-subgroup-title">
                        {label} ({lessonSessions.length})
                      </p>
                      <div className="session-list">{lessonSessions.map(renderSessionCard)}</div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          );
        })}

      {groupMode === "timeline" &&
        Object.entries(
          filteredSessions.reduce<Record<string, SessionWithId[]>>((acc, session) => {
            const monthLabel = formatMonthYear(getSessionTimestamp(session));
            (acc[monthLabel] ??= []).push(session);
            return acc;
          }, {}),
        ).map(([monthLabel, monthSessions]) => {
          const isCollapsed = Boolean(collapsedGroups[`month:${monthLabel}`]);
          return (
            <section key={monthLabel} className="session-group-card">
              <button
                type="button"
                className="session-group-toggle"
                onClick={() => toggleGroup(`month:${monthLabel}`)}
                aria-expanded={!isCollapsed}
              >
                <div className="session-group-title-wrap">
                  <IconCalendar size={16} />
                  <h3 className="session-group-title">{monthLabel}</h3>
                  <span className="session-group-meta">{monthSessions.length} حصة</span>
                </div>
                <IconChevronDown size={18} className={isCollapsed ? "chevron-icon" : "chevron-icon rotated"} />
              </button>

              {!isCollapsed && <div className="session-group-body">{monthSessions.map(renderSessionCard)}</div>}
            </section>
          );
        })}

      {groupMode === "student" &&
        Object.entries(
          filteredSessions.reduce<Record<string, SessionWithId[]>>((acc, session) => {
            (acc[session.studentId] ??= []).push(session);
            return acc;
          }, {}),
        ).map(([studentId, studentSessions]) => {
          const student = studentMap.get(studentId);
          const groupTitle = student
            ? `${student.displayName}${student.gradeLevel ? ` — ${student.gradeLevel}` : ""}`
            : "طالب محذوف";
          const isCollapsed = Boolean(collapsedGroups[`student:${studentId}`]);
          const passed = studentSessions.filter((s) => s.quizPassed).length;

          return (
            <section key={studentId} className="session-group-card">
              <button
                type="button"
                className="session-group-toggle"
                onClick={() => toggleGroup(`student:${studentId}`)}
                aria-expanded={!isCollapsed}
              >
                <div className="session-group-title-wrap">
                  <h3 className="session-group-title">{groupTitle}</h3>
                  <span className="session-group-meta">
                    {studentSessions.length} حصة · {passed} مجتازة
                  </span>
                </div>
                <IconChevronDown size={18} className={isCollapsed ? "chevron-icon" : "chevron-icon rotated"} />
              </button>

              {!isCollapsed && <div className="session-group-body">{studentSessions.map(renderSessionCard)}</div>}
            </section>
          );
        })}
    </div>
  );
};

export default SessionManager;
