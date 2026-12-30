"use client";

import { useEffect, useMemo, useState } from "react";
import { addDoc, collection, deleteDoc, doc, updateDoc, writeBatch } from "firebase/firestore";
import { getFirebaseDb } from "@/utils/firebase";
import {
  DEFAULT_CURRICULUM_TEMPLATES,
  FOUNDATION_LABEL,
  TERM_1_LABEL,
  TERM_2_LABEL,
  computeCurriculumOrderCode,
  findTemplateForGrade,
  formatUnifiedSessionTitle,
  getUnitsForSelection,
  isSessionClassified,
  type CurriculumTemplateWithId,
} from "@/utils/curriculum";
import { compareSessionsChronological, formatCurriculumBreadcrumb, formatSessionDate } from "@/utils/dates";
import {
  IconBook,
  IconCheckCircle,
  IconLayers,
  IconPlus,
  IconSearch,
  IconShield,
  IconTrash,
} from "@/components/Icons";
import type { GroupWithId } from "@/components/GroupManager";
import type { CurriculumUnitTemplate, SessionDoc, UserDoc } from "@/types";

type SessionWithId = SessionDoc & { id: string };
type ManagerSubTab = "templates" | "reclassify";
type TermEditorTab = "foundation" | "term1" | "term2";

interface CurriculumManagerProps {
  savedTemplates: CurriculumTemplateWithId[];
  activeTemplates: CurriculumTemplateWithId[];
  sessions: SessionWithId[];
  students: UserDoc[];
  groups: GroupWithId[];
}

const cloneUnits = (units: CurriculumUnitTemplate[]): CurriculumUnitTemplate[] =>
  units.map((u, idx) => ({
    id: u.id || `u-${idx + 1}`,
    title: u.title,
    order: idx + 1,
    lessons: [...u.lessons],
  }));

const CurriculumManager = ({
  savedTemplates,
  activeTemplates,
  sessions,
  students,
  groups,
}: CurriculumManagerProps) => {
  const [subTab, setSubTab] = useState<ManagerSubTab>("templates");

  // ── 1. TEMPLATE EDITOR STATE ──
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(activeTemplates[0]?.id ?? "");
  const [editName, setEditName] = useState("");
  const [editFoundation, setEditFoundation] = useState<CurriculumUnitTemplate[]>([]);
  const [editTerm1, setEditTerm1] = useState<CurriculumUnitTemplate[]>([]);
  const [editTerm2, setEditTerm2] = useState<CurriculumUnitTemplate[]>([]);
  const [termTab, setTermTab] = useState<TermEditorTab>("term1");
  const [newUnitTitle, setNewUnitTitle] = useState("");
  const [newLessonDrafts, setNewLessonDrafts] = useState<Record<string, string>>({});
  const [newStageName, setNewStageName] = useState("");
  const [isSavingTemplate, setIsSavingTemplate] = useState(false);
  const [templateFeedback, setTemplateFeedback] = useState<string | null>(null);
  const [templateError, setTemplateError] = useState<string | null>(null);

  // ── 2. BULK RE-CLASSIFIER STATE ──
  const [onlyUnclassified, setOnlyUnclassified] = useState(true);
  const [filterStudentId, setFilterStudentId] = useState("all");
  const [filterGroupId, setFilterGroupId] = useState("all");
  const [searchSessions, setSearchSessions] = useState("");
  const [selectedSessionIds, setSelectedSessionIds] = useState<string[]>([]);
  const [destTemplateId, setDestTemplateId] = useState<string>(activeTemplates[0]?.id ?? "");
  const [destTrack, setDestTrack] = useState<"foundation" | "term">("term");
  const [destTerm, setDestTerm] = useState(TERM_1_LABEL);
  const [destUnit, setDestUnit] = useState("");
  const [destLesson, setDestLesson] = useState("");
  const [unifyTitles, setUnifyTitles] = useState(true);
  const [isReclassifying, setIsReclassifying] = useState(false);
  const [reclassifyFeedback, setReclassifyFeedback] = useState<string | null>(null);
  const [reclassifyError, setReclassifyError] = useState<string | null>(null);

  const isUsingDefaultsOnly = savedTemplates.length === 0;
  const studentMap = useMemo(() => new Map(students.map((s) => [s.uid, s])), [students]);
  const groupMap = useMemo(() => new Map(groups.map((g) => [g.id, g])), [groups]);

  const currentTemplate = useMemo(
    () => activeTemplates.find((t) => t.id === selectedTemplateId) ?? activeTemplates[0] ?? null,
    [activeTemplates, selectedTemplateId],
  );

  useEffect(() => {
    if (!currentTemplate) return;
    if (selectedTemplateId !== currentTemplate.id) setSelectedTemplateId(currentTemplate.id);
    setEditName(currentTemplate.name);
    setEditFoundation(cloneUnits(currentTemplate.foundationUnits ?? []));
    setEditTerm1(cloneUnits(currentTemplate.term1Units ?? []));
    setEditTerm2(cloneUnits(currentTemplate.term2Units ?? []));
  }, [currentTemplate, selectedTemplateId]);

  const destTemplate = useMemo(
    () => activeTemplates.find((t) => t.id === destTemplateId) ?? activeTemplates[0] ?? null,
    [activeTemplates, destTemplateId],
  );

  const destUnits = useMemo(
    () => getUnitsForSelection(destTemplate, destTrack, destTerm),
    [destTemplate, destTrack, destTerm],
  );

  const destLessons = useMemo(() => {
    const found = destUnits.find((u) => u.title === destUnit);
    return found ? found.lessons : [];
  }, [destUnits, destUnit]);

  // Keep destination unit/lesson synced cleanly when stage/term changes
  useEffect(() => {
    if (destUnits.length === 0) {
      setDestUnit("");
      setDestLesson("");
      return;
    }
    const validUnit = destUnits.find((u) => u.title === destUnit) ?? destUnits[0];
    if (validUnit.title !== destUnit) {
      setDestUnit(validUnit.title);
      setDestLesson(validUnit.lessons[0] ?? "");
    } else if (!validUnit.lessons.includes(destLesson)) {
      setDestLesson(validUnit.lessons[0] ?? "");
    }
  }, [destUnits, destUnit, destLesson]);

  // Auto-select destination stage when filtering by a specific student or group
  useEffect(() => {
    if (filterStudentId !== "all") {
      const stu = studentMap.get(filterStudentId);
      const matched = findTemplateForGrade(activeTemplates, stu?.gradeLevel);
      if (matched) setDestTemplateId(matched.id);
    } else if (filterGroupId !== "all") {
      const grp = groupMap.get(filterGroupId);
      const matched = findTemplateForGrade(activeTemplates, grp?.gradeLevel);
      if (matched) setDestTemplateId(matched.id);
    }
  }, [filterStudentId, filterGroupId, studentMap, groupMap, activeTemplates]);

  const activeUnitsList =
    termTab === "foundation" ? editFoundation : termTab === "term2" ? editTerm2 : editTerm1;

  const setActiveUnitsList = (updater: (prev: CurriculumUnitTemplate[]) => CurriculumUnitTemplate[]) => {
    if (termTab === "foundation") setEditFoundation((prev) => updater(prev));
    else if (termTab === "term2") setEditTerm2((prev) => updater(prev));
    else setEditTerm1((prev) => updater(prev));
  };

  const handleSeedDefaultsToFirestore = async () => {
    setIsSavingTemplate(true);
    setTemplateFeedback(null);
    setTemplateError(null);
    try {
      const db = getFirebaseDb();
      const batch = writeBatch(db);
      const now = Date.now();
      let firstId = "";
      DEFAULT_CURRICULUM_TEMPLATES.forEach((tpl, idx) => {
        const ref = doc(collection(db, "curriculumTemplates"));
        if (idx === 0) firstId = ref.id;
        batch.set(ref, {
          name: tpl.name,
          order: idx + 1,
          foundationUnits: cloneUnits(tpl.foundationUnits),
          term1Units: cloneUnits(tpl.term1Units),
          term2Units: cloneUnits(tpl.term2Units),
          createdAt: now + idx,
          updatedAt: now + idx,
        });
      });
      await batch.commit();
      if (firstId) setSelectedTemplateId(firstId);
      setTemplateFeedback("تم حفظ القوالب الرسمية للكتب الستة في حسابك بنجاح. يمكنك الآن تعديل أي وحدة أو درس بحرية.");
    } catch {
      setTemplateError("تعذر حفظ القوالب الافتراضية. تأكد من اتصالك وصلاحيات الحساب وحاول مجددًا.");
    } finally {
      setIsSavingTemplate(false);
    }
  };

  const handleAddStage = async () => {
    const clean = newStageName.trim();
    if (!clean) return;
    setIsSavingTemplate(true);
    setTemplateFeedback(null);
    setTemplateError(null);
    try {
      const db = getFirebaseDb();
      const now = Date.now();
      // If teacher adds a custom stage while still on unsaved defaults, seed defaults first so they don't vanish.
      if (isUsingDefaultsOnly) {
        const batch = writeBatch(db);
        DEFAULT_CURRICULUM_TEMPLATES.forEach((tpl, idx) => {
          const ref = doc(collection(db, "curriculumTemplates"));
          batch.set(ref, {
            name: tpl.name,
            order: idx + 1,
            foundationUnits: cloneUnits(tpl.foundationUnits),
            term1Units: cloneUnits(tpl.term1Units),
            term2Units: cloneUnits(tpl.term2Units),
            createdAt: now + idx,
            updatedAt: now + idx,
          });
        });
        await batch.commit();
      }
      const created = await addDoc(collection(db, "curriculumTemplates"), {
        name: clean,
        order: activeTemplates.length + 1,
        foundationUnits: [],
        term1Units: [],
        term2Units: [],
        createdAt: now + 100,
        updatedAt: now + 100,
      });
      setNewStageName("");
      setSelectedTemplateId(created.id);
      setTemplateFeedback(`تمت إضافة المرحلة «${clean}» بنجاح.`);
    } catch {
      setTemplateError("تعذر إضافة المرحلة الجديدة.");
    } finally {
      setIsSavingTemplate(false);
    }
  };

  const handleSaveCurrentTemplate = async () => {
    const cleanName = editName.trim();
    if (!cleanName || !currentTemplate) return;
    setIsSavingTemplate(true);
    setTemplateFeedback(null);
    setTemplateError(null);
    try {
      const db = getFirebaseDb();
      const now = Date.now();
      const payload = {
        name: cleanName,
        order: currentTemplate.order ?? 1,
        foundationUnits: cloneUnits(editFoundation),
        term1Units: cloneUnits(editTerm1),
        term2Units: cloneUnits(editTerm2),
        updatedAt: now,
      };

      if (isUsingDefaultsOnly || currentTemplate.id.startsWith("default-")) {
        // Persist all 3 defaults, applying the teacher's edits to the active one.
        const batch = writeBatch(db);
        let savedActiveId = "";
        DEFAULT_CURRICULUM_TEMPLATES.forEach((tpl, idx) => {
          const ref = doc(collection(db, "curriculumTemplates"));
          const isTarget = tpl.id === currentTemplate.id;
          if (isTarget) savedActiveId = ref.id;
          batch.set(
            ref,
            isTarget
              ? { ...payload, createdAt: now + idx }
              : {
                  name: tpl.name,
                  order: idx + 1,
                  foundationUnits: cloneUnits(tpl.foundationUnits),
                  term1Units: cloneUnits(tpl.term1Units),
                  term2Units: cloneUnits(tpl.term2Units),
                  createdAt: now + idx,
                  updatedAt: now + idx,
                },
          );
        });
        await batch.commit();
        if (savedActiveId) setSelectedTemplateId(savedActiveId);
      } else {
        await updateDoc(doc(db, "curriculumTemplates", currentTemplate.id), {
          ...payload,
          createdAt: currentTemplate.createdAt,
        });
      }
      setTemplateFeedback(`تم حفظ شجرة المنهاج لمرحلة «${cleanName}» بنجاح.`);
    } catch {
      setTemplateError("تعذر حفظ تعديلات القالب. حاول مجددًا.");
    } finally {
      setIsSavingTemplate(false);
    }
  };

  const handleDeleteCurrentTemplate = async () => {
    if (!currentTemplate || isUsingDefaultsOnly || currentTemplate.id.startsWith("default-")) return;
    if (!window.confirm(`حذف قالب المرحلة «${currentTemplate.name}»؟ لن تتأثر أي حصص أو طلاب حاليين.`)) return;
    try {
      await deleteDoc(doc(getFirebaseDb(), "curriculumTemplates", currentTemplate.id));
      setTemplateFeedback("تم حذف القالب دون التأثير على أي حصص أو حسابات.");
    } catch {
      setTemplateError("تعذر حذف القالب.");
    }
  };

  const handleAddUnit = () => {
    const clean = newUnitTitle.trim();
    if (!clean) return;
    setActiveUnitsList((prev) => [
      ...prev,
      { id: crypto.randomUUID(), title: clean, order: prev.length + 1, lessons: [] },
    ]);
    setNewUnitTitle("");
  };

  const handleMoveUnit = (idx: number, dir: -1 | 1) => {
    setActiveUnitsList((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy.map((u, i) => ({ ...u, order: i + 1 }));
    });
  };

  const handleAddLesson = (unitId: string) => {
    const clean = (newLessonDrafts[unitId] ?? "").trim();
    if (!clean) return;
    setActiveUnitsList((prev) =>
      prev.map((u) => (u.id === unitId ? { ...u, lessons: [...u.lessons, clean] } : u)),
    );
    setNewLessonDrafts((prev) => ({ ...prev, [unitId]: "" }));
  };

  // ── BULK RE-CLASSIFIER COMPUTATIONS ──
  const unclassifiedCount = useMemo(() => sessions.filter((s) => !isSessionClassified(s)).length, [sessions]);

  const visibleSessions = useMemo(() => {
    const needle = searchSessions.trim().toLowerCase();
    return sessions
      .filter((s) => {
        if (onlyUnclassified && isSessionClassified(s)) return false;
        if (filterStudentId !== "all" && s.studentId !== filterStudentId) return false;
        if (filterGroupId !== "all" && s.groupId !== filterGroupId) return false;
        if (!needle) return true;
        const studentName = studentMap.get(s.studentId)?.displayName.toLowerCase() ?? "";
        return (
          s.videoTitle.toLowerCase().includes(needle) ||
          studentName.includes(needle) ||
          formatCurriculumBreadcrumb(s.curriculum).toLowerCase().includes(needle)
        );
      })
      .sort((a, b) => compareSessionsChronological(a, b, "asc"));
  }, [sessions, onlyUnclassified, filterStudentId, filterGroupId, searchSessions, studentMap]);

  // Compute exact preview of part numbers & unified titles for selected sessions (chronologically per student!)
  const reclassifyPreviewMap = useMemo(() => {
    const map = new Map<string, { part: number; newTitle: string; orderCode: number }>();
    if (!destUnit.trim() || !destLesson.trim() || selectedSessionIds.length === 0) return map;

    const selectedSet = new Set(selectedSessionIds);
    const selectedChrono = sessions
      .filter((s) => selectedSet.has(s.id))
      .sort((a, b) => compareSessionsChronological(a, b, "asc"));

    // Start each student's counter from existing OTHER sessions already classified under the exact same lesson
    const perStudentCounter = new Map<string, number>();

    selectedChrono.forEach((s) => {
      if (!perStudentCounter.has(s.studentId)) {
        const existingOther = sessions.filter((other) => {
          if (selectedSet.has(other.id) || other.studentId !== s.studentId) return false;
          const c = other.curriculum;
          if (!c || c.track !== destTrack) return false;
          if (destTrack === "term" && (c.term?.trim() || TERM_1_LABEL) !== destTerm) return false;
          return (c.unit?.trim() || "") === destUnit.trim() && (c.lesson?.trim() || "") === destLesson.trim();
        });
        const maxPart = existingOther.reduce(
          (acc, item, idx) => Math.max(acc, typeof item.lessonPart === "number" ? item.lessonPart : idx + 1),
          0,
        );
        perStudentCounter.set(s.studentId, Math.max(existingOther.length, maxPart));
      }
      const nextPart = (perStudentCounter.get(s.studentId) ?? 0) + 1;
      perStudentCounter.set(s.studentId, nextPart);

      map.set(s.id, {
        part: nextPart,
        newTitle: formatUnifiedSessionTitle(destLesson, nextPart),
        orderCode: computeCurriculumOrderCode(destTemplate, destTrack, destTerm, destUnit, destLesson, nextPart),
      });
    });

    return map;
  }, [selectedSessionIds, sessions, destTemplate, destTrack, destTerm, destUnit, destLesson]);

  const toggleSelectSession = (id: string) => {
    setSelectedSessionIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const handleApplyReclassify = async () => {
    if (selectedSessionIds.length === 0) {
      setReclassifyError("اختر حصة واحدة على الأقل لتصنيفها.");
      return;
    }
    if (!destTemplate || !destUnit.trim() || !destLesson.trim()) {
      setReclassifyError("اختر المرحلة والوحدة والدرس المستهدف أولاً.");
      return;
    }

    setIsReclassifying(true);
    setReclassifyFeedback(null);
    setReclassifyError(null);

    try {
      const db = getFirebaseDb();
      const batch = writeBatch(db);
      const curriculumPayload =
        destTrack === "foundation"
          ? { track: "foundation" as const, unit: destUnit.trim(), lesson: destLesson.trim() }
          : { track: "term" as const, term: destTerm, unit: destUnit.trim(), lesson: destLesson.trim() };

      selectedSessionIds.forEach((sessionId) => {
        const preview = reclassifyPreviewMap.get(sessionId);
        if (!preview) return;
        const patch: Record<string, unknown> = {
          gradeLevel: destTemplate.name,
          curriculum: curriculumPayload,
          lessonPart: preview.part,
          sessionOrder: preview.orderCode,
        };
        if (unifyTitles) {
          patch.videoTitle = preview.newTitle;
        }
        // update ONLY classification metadata — NEVER touches driveFileId, studentId, watchedAt, completedAt, quizPassed, quizScore!
        batch.update(doc(db, "sessions", sessionId), patch);
      });

      await batch.commit();
      setReclassifyFeedback(
        `تم تصنيف ${selectedSessionIds.length} حصة بأمان تحت «${destTemplate.name} ← ${destUnit} ← ${destLesson}» دون أي مساس بالفيديوهات أو سجل إنجاز الطلبة.`,
      );
      setSelectedSessionIds([]);
    } catch {
      setReclassifyError("تعذر تطبيق التصنيف. حاول مجددًا.");
    } finally {
      setIsReclassifying(false);
    }
  };

  return (
    <div className="curriculum-manager-stack">
      <div className="teacher-card">
        <div className="card-header-row">
          <div>
            <h2>شجرة المناهج وتوحيد تصنيف الحصص</h2>
            <p className="card-subtitle">
              أدر قوالب المراحل والوحدات والدروس في مكان واحد، ثم صنّف الحصص القديمة أو الجديدة بالترقيم التلقائي.
            </p>
          </div>
          <div className="segmented-control" role="tablist" aria-label="أقسام إدارة المناهج">
            <button
              type="button"
              role="tab"
              aria-selected={subTab === "templates"}
              className={subTab === "templates" ? "segmented-btn active" : "segmented-btn"}
              onClick={() => setSubTab("templates")}
            >
              <IconBook size={15} />
              <span>قوالب المناهج ({activeTemplates.length})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={subTab === "reclassify"}
              className={subTab === "reclassify" ? "segmented-btn active" : "segmented-btn"}
              onClick={() => setSubTab("reclassify")}
            >
              <IconLayers size={15} />
              <span>تصنيف الحصص القديمة ({unclassifiedCount})</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── SUB-TAB 1: CURRICULUM TEMPLATES TREE EDITOR ── */}
      {subTab === "templates" && (
        <div className="curriculum-editor-grid">
          <aside className="teacher-card">
            <div className="card-header-row">
              <h3>المراحل والمواد المعتمدة</h3>
            </div>

            {isUsingDefaultsOnly && (
              <div className="info-banner-card" style={{ marginBottom: 14 }}>
                <p>
                  القوالب الرسمية للكتب الستة مفعّلة وجاهزة للاستخدام مباشرة. احفظها في حسابك متى أردت التعديل عليها.
                </p>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  disabled={isSavingTemplate}
                  onClick={() => void handleSeedDefaultsToFirestore()}
                >
                  حفظ القوالب الجاهزة في حسابي
                </button>
              </div>
            )}

            <div className="curriculum-stage-list">
              {activeTemplates.map((tpl) => {
                const totalUnits =
                  (tpl.foundationUnits?.length ?? 0) +
                  (tpl.term1Units?.length ?? 0) +
                  (tpl.term2Units?.length ?? 0);
                const totalLessons = [
                  ...(tpl.foundationUnits ?? []),
                  ...(tpl.term1Units ?? []),
                  ...(tpl.term2Units ?? []),
                ].reduce((acc, u) => acc + u.lessons.length, 0);
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    className={
                      currentTemplate?.id === tpl.id
                        ? "curriculum-stage-btn active"
                        : "curriculum-stage-btn"
                    }
                    onClick={() => {
                      setSelectedTemplateId(tpl.id);
                      setTemplateFeedback(null);
                      setTemplateError(null);
                    }}
                  >
                    <strong>{tpl.name}</strong>
                    <span>
                      {totalUnits} وحدة · {totalLessons} درس
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="curriculum-add-stage">
              <label className="field">
                <span>إضافة مرحلة أو مادة جديدة</span>
                <input
                  value={newStageName}
                  onChange={(e) => setNewStageName(e.target.value)}
                  placeholder="مثال: العاشر — رياضيات"
                />
              </label>
              <button
                type="button"
                className="btn-secondary btn-sm"
                disabled={isSavingTemplate || !newStageName.trim()}
                onClick={() => void handleAddStage()}
              >
                <IconPlus size={14} />
                <span>إضافة المرحلة</span>
              </button>
            </div>
          </aside>

          <section className="teacher-card">
            {currentTemplate ? (
              <>
                <div className="card-header-row">
                  <label className="field" style={{ flex: 1 }}>
                    <span>اسم المرحلة / المادة (يظهر عند تصنيف الطلبة والحصص والاختبارات)</span>
                    <input value={editName} onChange={(e) => setEditName(e.target.value)} />
                  </label>
                </div>

                <div className="segmented-control" role="tablist" style={{ marginBlock: 14 }}>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={termTab === "foundation"}
                    className={termTab === "foundation" ? "segmented-btn active" : "segmented-btn"}
                    onClick={() => setTermTab("foundation")}
                  >
                    {FOUNDATION_LABEL} ({editFoundation.length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={termTab === "term1"}
                    className={termTab === "term1" ? "segmented-btn active" : "segmented-btn"}
                    onClick={() => setTermTab("term1")}
                  >
                    {TERM_1_LABEL} ({editTerm1.length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={termTab === "term2"}
                    className={termTab === "term2" ? "segmented-btn active" : "segmented-btn"}
                    onClick={() => setTermTab("term2")}
                  >
                    {TERM_2_LABEL} ({editTerm2.length})
                  </button>
                </div>

                <div className="curriculum-units-stack">
                  {activeUnitsList.length === 0 ? (
                    <p className="empty-state">لا توجد وحدات في هذا القسم بعد. أضف أول وحدة أدناه.</p>
                  ) : (
                    activeUnitsList.map((unitItem, uIdx) => (
                      <div key={unitItem.id} className="curriculum-unit-card">
                        <div className="curriculum-unit-header">
                          <span className="session-order-pill">{uIdx + 1}</span>
                          <input
                            className="curriculum-unit-title-input"
                            value={unitItem.title}
                            onChange={(e) => {
                              const val = e.target.value;
                              setActiveUnitsList((prev) =>
                                prev.map((u) => (u.id === unitItem.id ? { ...u, title: val } : u)),
                              );
                            }}
                          />
                          <div className="session-card-actions">
                            <button
                              type="button"
                              className="btn-secondary btn-sm"
                              disabled={uIdx === 0}
                              onClick={() => handleMoveUnit(uIdx, -1)}
                              title="تحريك لأعلى"
                            >
                              ↑
                            </button>
                            <button
                              type="button"
                              className="btn-secondary btn-sm"
                              disabled={uIdx === activeUnitsList.length - 1}
                              onClick={() => handleMoveUnit(uIdx, 1)}
                              title="تحريك لأسفل"
                            >
                              ↓
                            </button>
                            <button
                              type="button"
                              className="btn-danger btn-sm"
                              onClick={() =>
                                setActiveUnitsList((prev) =>
                                  prev
                                    .filter((u) => u.id !== unitItem.id)
                                    .map((u, i) => ({ ...u, order: i + 1 })),
                                )
                              }
                              title="حذف الوحدة"
                            >
                              <IconTrash size={13} />
                            </button>
                          </div>
                        </div>

                        <div className="curriculum-lessons-list">
                          {unitItem.lessons.map((lessonName, lIdx) => (
                            <div key={`${unitItem.id}-${lIdx}`} className="curriculum-lesson-row">
                              <span className="curriculum-lesson-num">الدرس {lIdx + 1}</span>
                              <input
                                value={lessonName}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setActiveUnitsList((prev) =>
                                    prev.map((u) =>
                                      u.id === unitItem.id
                                        ? {
                                            ...u,
                                            lessons: u.lessons.map((l, idx) => (idx === lIdx ? val : l)),
                                          }
                                        : u,
                                    ),
                                  );
                                }}
                              />
                              <button
                                type="button"
                                className="btn-danger btn-sm"
                                onClick={() =>
                                  setActiveUnitsList((prev) =>
                                    prev.map((u) =>
                                      u.id === unitItem.id
                                        ? { ...u, lessons: u.lessons.filter((_, idx) => idx !== lIdx) }
                                        : u,
                                    ),
                                  )
                                }
                                title="حذف الدرس"
                              >
                                <IconTrash size={12} />
                              </button>
                            </div>
                          ))}

                          <div className="curriculum-add-lesson-row">
                            <input
                              value={newLessonDrafts[unitItem.id] ?? ""}
                              onChange={(e) =>
                                setNewLessonDrafts((prev) => ({ ...prev, [unitItem.id]: e.target.value }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  handleAddLesson(unitItem.id);
                                }
                              }}
                              placeholder="أضف اسم درس جديد داخل هذه الوحدة..."
                            />
                            <button
                              type="button"
                              className="btn-secondary btn-sm"
                              onClick={() => handleAddLesson(unitItem.id)}
                            >
                              <IconPlus size={13} />
                              <span>إضافة درس</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div className="curriculum-add-unit-bar">
                  <input
                    value={newUnitTitle}
                    onChange={(e) => setNewUnitTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddUnit();
                      }
                    }}
                    placeholder="أضف وحدة جديدة (مثال: الوحدة 4: الأعداد المركبة)..."
                  />
                  <button type="button" className="btn-secondary" onClick={handleAddUnit}>
                    <IconPlus size={14} />
                    <span>إضافة وحدة</span>
                  </button>
                </div>

                {templateFeedback && <p className="form-feedback">{templateFeedback}</p>}
                {templateError && <p className="auth-error">{templateError}</p>}

                <div className="form-actions-row" style={{ marginTop: 14 }}>
                  <button
                    type="button"
                    className="primary-button"
                    disabled={isSavingTemplate || !editName.trim()}
                    onClick={() => void handleSaveCurrentTemplate()}
                  >
                    <IconCheckCircle size={16} />
                    <span>{isSavingTemplate ? "جارٍ الحفظ..." : "حفظ شجرة هذه المرحلة"}</span>
                  </button>
                  {!isUsingDefaultsOnly && !currentTemplate.id.startsWith("default-") && (
                    <button
                      type="button"
                      className="btn-danger"
                      disabled={isSavingTemplate}
                      onClick={() => void handleDeleteCurrentTemplate()}
                    >
                      <IconTrash size={14} />
                      <span>حذف المرحلة</span>
                    </button>
                  )}
                </div>
              </>
            ) : (
              <p className="empty-state">اختر مرحلة للبدء بتحرير وحداتها ودروسها.</p>
            )}
          </section>
        </div>
      )}

      {/* ── SUB-TAB 2: SAFE BULK RE-CLASSIFIER FOR EXISTING SESSIONS ── */}
      {subTab === "reclassify" && (
        <div className="teacher-card">
          <div className="safety-callout">
            <IconShield size={18} />
            <div>
              <strong>تصنيف آمن 100% على الحصص الحالية:</strong>
              <p>
                هذه الأداة تحدّث فقط حقول التصنيف (المرحلة، الفصل/التأسيس، الوحدة، الدرس، والترتيب) — ولا تحذف أي حصة
                أو تمس رابط الفيديو أو سجل مشاهدة الطالب أو درجات اختباراته إطلاقاً.
              </p>
            </div>
          </div>

          <div className="session-toolbar" style={{ marginTop: 14 }}>
            <label className="checkbox-field">
              <input
                type="checkbox"
                checked={onlyUnclassified}
                onChange={(e) => {
                  setOnlyUnclassified(e.target.checked);
                  setSelectedSessionIds([]);
                }}
              />
              <span>إظهار الحصص غير المصنّفة فقط ({unclassifiedCount} من أصل {sessions.length})</span>
            </label>

            <label className="field">
              <span>الطالب</span>
              <select
                value={filterStudentId}
                onChange={(e) => {
                  setFilterStudentId(e.target.value);
                  setSelectedSessionIds([]);
                }}
              >
                <option value="all">جميع الطلبة</option>
                {students.map((s) => (
                  <option key={s.uid} value={s.uid}>
                    {s.displayName}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span>المجموعة</span>
              <select
                value={filterGroupId}
                onChange={(e) => {
                  setFilterGroupId(e.target.value);
                  setSelectedSessionIds([]);
                }}
              >
                <option value="all">كل المجموعات</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span>بحث</span>
              <div className="input-with-icon">
                <IconSearch size={14} />
                <input
                  value={searchSessions}
                  onChange={(e) => setSearchSessions(e.target.value)}
                  placeholder="ابحث بعنوان الحصة..."
                />
              </div>
            </label>
          </div>

          {/* Destination Curriculum Picker */}
          <div className="reclassify-dest-panel">
            <h3>الوجهة الجديدة للحصص المحدّدة ({selectedSessionIds.length})</h3>
            <div className="form-grid-2">
              <label className="field">
                <span>1. المرحلة / المادة</span>
                <select value={destTemplate?.id ?? ""} onChange={(e) => setDestTemplateId(e.target.value)}>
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
                  value={destTrack === "foundation" ? "foundation" : destTerm}
                  onChange={(e) => {
                    if (e.target.value === "foundation") {
                      setDestTrack("foundation");
                    } else {
                      setDestTrack("term");
                      setDestTerm(e.target.value);
                    }
                  }}
                >
                  <option value="foundation">{FOUNDATION_LABEL}</option>
                  <option value={TERM_1_LABEL}>{TERM_1_LABEL}</option>
                  <option value={TERM_2_LABEL}>{TERM_2_LABEL}</option>
                </select>
              </label>

              <label className="field">
                <span>3. الوحدة</span>
                <select value={destUnit} onChange={(e) => setDestUnit(e.target.value)}>
                  {destUnits.length === 0 && <option value="">لا توجد وحدات في هذا القسم</option>}
                  {destUnits.map((u) => (
                    <option key={u.id} value={u.title}>
                      {u.title}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>4. الدرس</span>
                <select value={destLesson} onChange={(e) => setDestLesson(e.target.value)}>
                  {destLessons.length === 0 && <option value="">لا توجد دروس في هذه الوحدة</option>}
                  {destLessons.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="form-actions-row" style={{ marginTop: 10 }}>
              <label className="checkbox-field">
                <input
                  type="checkbox"
                  checked={unifyTitles}
                  onChange={(e) => setUnifyTitles(e.target.checked)}
                />
                <span>توحيد أسماء الحصص المختارة تلقائياً («اسم الدرس — الحصة 1، 2، 3...» حسب التاريخ)</span>
              </label>

              <button
                type="button"
                className="primary-button"
                disabled={isReclassifying || selectedSessionIds.length === 0 || !destLesson}
                onClick={() => void handleApplyReclassify()}
              >
                <IconCheckCircle size={15} />
                <span>
                  {isReclassifying
                    ? "جارٍ التصنيف..."
                    : `تطبيق التصنيف على (${selectedSessionIds.length}) حصة`}
                </span>
              </button>
            </div>

            {reclassifyFeedback && <p className="form-feedback">{reclassifyFeedback}</p>}
            {reclassifyError && <p className="auth-error">{reclassifyError}</p>}
          </div>

          {/* Session Selection List */}
          <div className="form-actions-row" style={{ marginBlock: 12 }}>
            <button
              type="button"
              className="btn-secondary btn-sm"
              onClick={() => setSelectedSessionIds(visibleSessions.map((s) => s.id))}
            >
              تحديد كل الظاهر ({visibleSessions.length})
            </button>
            <button
              type="button"
              className="btn-secondary btn-sm"
              onClick={() => setSelectedSessionIds([])}
            >
              إلغاء التحديد
            </button>
          </div>

          {visibleSessions.length === 0 ? (
            <p className="empty-state">
              {onlyUnclassified
                ? "ممتاز! جميع الحصص الظاهرة مصنّفة بالكامل ضمن شجرة المنهاج."
                : "لا توجد حصص مطابقة لخيارات التصفية الحالية."}
            </p>
          ) : (
            <div className="reclassify-list">
              {visibleSessions.map((session) => {
                const checked = selectedSessionIds.includes(session.id);
                const student = studentMap.get(session.studentId);
                const preview = checked ? reclassifyPreviewMap.get(session.id) : undefined;
                return (
                  <label
                    key={session.id}
                    className={checked ? "reclassify-row selected" : "reclassify-row"}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSelectSession(session.id)}
                    />
                    <div className="reclassify-row-body">
                      <div className="reclassify-row-top">
                        <strong>{session.videoTitle}</strong>
                        <span className="date-chip">{formatSessionDate(session)}</span>
                        <span className="session-student">{student?.displayName ?? "طالب"}</span>
                      </div>
                      <span className="breadcrumb-chip">
                        التصنيف الحالي: {formatCurriculumBreadcrumb(session.curriculum)}
                      </span>
                      {preview && (
                        <span className="reclassify-preview-badge">
                          المعاينة بعد التطبيق: {destUnit} ← {destLesson}
                          {unifyTitles ? ` · الاسم الجديد: «${preview.newTitle}»` : ` · رقم الحصة: #${preview.part}`}
                        </span>
                      )}
                    </div>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default CurriculumManager;
