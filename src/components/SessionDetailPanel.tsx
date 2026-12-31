"use client";

import { type FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { addDoc, collection, deleteDoc, doc, onSnapshot, query, updateDoc, where } from "firebase/firestore";
import { getFirebaseDb } from "@/utils/firebase";
import { formatCurriculumBreadcrumb, formatSessionDate } from "@/utils/dates";
import { IconCalendar, IconCheckCircle, IconLayers, IconNote, IconQuiz, IconTrash } from "@/components/Icons";
import VideoPlayer from "@/components/VideoPlayer";
import QuizModal from "@/components/QuizModal";
import type { NoteDoc, SessionDoc } from "@/types";

type SessionWithId = SessionDoc & { id: string };
type NoteWithId = NoteDoc & { id: string };

interface SessionDetailPanelProps {
  session: SessionWithId;
  studentId: string;
  studentEmail: string;
  studentPhone: string;
  hasLinkedQuiz?: boolean;
  showStandaloneLink?: boolean;
}

const formatTimestamp = (seconds: number): string => {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, "0");
  const secs = Math.floor(seconds % 60).toString().padStart(2, "0");
  return `${minutes}:${secs}`;
};

const SessionDetailPanel = ({
  session,
  studentId,
  studentEmail,
  studentPhone,
  hasLinkedQuiz = false,
  showStandaloneLink = true,
}: SessionDetailPanelProps) => {
  const [notes, setNotes] = useState<NoteWithId[]>([]);
  const [isQuizOpen, setIsQuizOpen] = useState(false);
  const [noteMinutes, setNoteMinutes] = useState("");
  const [noteSeconds, setNoteSeconds] = useState("");
  const [noteText, setNoteText] = useState("");
  const [isSavingNote, setIsSavingNote] = useState(false);
  const [isMarkingComplete, setIsMarkingComplete] = useState(false);
  const [progressNote, setProgressNote] = useState<string | null>(null);

  useEffect(() => {
    if (session.watchedAt) return;
    const markWatched = async () => {
      try {
        await updateDoc(doc(getFirebaseDb(), "sessions", session.id), { watchedAt: Date.now() });
      } catch {
        // لو تعذر التسجيل التلقائي يمكن للطالب الضغط على زر «تأكيد المشاهدة / الإتمام» يدويًا.
      }
    };
    void markWatched();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.id]);

  useEffect(() => {
    const notesQuery = query(
      collection(getFirebaseDb(), "notes"),
      where("sessionId", "==", session.id),
      where("studentId", "==", studentId),
    );

    const unsubscribe = onSnapshot(notesQuery, (snapshot) => {
      const nextNotes = snapshot.docs
        .map((docSnapshot) => ({ ...(docSnapshot.data() as NoteDoc), id: docSnapshot.id }))
        .sort((a, b) => a.timestampSeconds - b.timestampSeconds || a.createdAt - b.createdAt);
      setNotes(nextNotes);
    });

    return unsubscribe;
  }, [session.id, studentId]);

  const handleMarkCompleted = async () => {
    setIsMarkingComplete(true);
    setProgressNote(null);
    const now = Date.now();
    const sessionRef = doc(getFirebaseDb(), "sessions", session.id);

    try {
      await updateDoc(sessionRef, {
        watchedAt: session.watchedAt ?? now,
        completedAt: now,
      });
      setProgressNote("تم تسجيل إتمام الحصة وتحديث نسبة إنجازك بنجاح.");
    } catch {
      try {
        await updateDoc(sessionRef, { watchedAt: session.watchedAt ?? now });
        setProgressNote("تم تسجيل مشاهدة الحصة وتحديث نسبة إنجازك.");
      } catch {
        setProgressNote("تعذر تحديث حالة الإنجاز الآن. حاول مرة أخرى.");
      }
    } finally {
      setIsMarkingComplete(false);
    }
  };

  const handleAddNote = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSavingNote(true);
    try {
      const mins = Math.max(0, Math.floor(Number(noteMinutes) || 0));
      const secs = Math.min(59, Math.max(0, Math.floor(Number(noteSeconds) || 0)));
      const totalSeconds = mins * 60 + secs;
      const label = noteText.trim() || `ملاحظة عند ${formatTimestamp(totalSeconds)}`;

      const note: Omit<NoteDoc, "noteId"> = {
        sessionId: session.id,
        studentId,
        label,
        timestampSeconds: totalSeconds,
        createdAt: Date.now(),
      };

      await addDoc(collection(getFirebaseDb(), "notes"), note);
      setNoteMinutes("");
      setNoteSeconds("");
      setNoteText("");
    } finally {
      setIsSavingNote(false);
    }
  };

  const handleDeleteNote = async (noteDocId: string) => {
    await deleteDoc(doc(getFirebaseDb(), "notes", noteDocId));
  };

  const isCompleted = session.quizPassed || (!hasLinkedQuiz && Boolean(session.completedAt || session.watchedAt));

  return (
    <div className="session-detail-panel">
      <div className="session-detail-meta">
        <div className="session-meta-row">
          <span className="date-chip">
            <IconCalendar size={13} />
            <span>تاريخ الحصة: {formatSessionDate(session)}</span>
          </span>
          <span className="breadcrumb-chip">{formatCurriculumBreadcrumb(session.curriculum)}</span>
          {session.groupName && (
            <span className="status-pill badge-group">
              <IconLayers size={12} />
              <span>{session.groupName}</span>
            </span>
          )}
          {typeof session.quizScore === "number" && (
            <span className="status-pill badge-pass">
              <IconCheckCircle size={12} />
              <span className="tabular-nums">درجة الاختبار: {session.quizScore}%</span>
            </span>
          )}
        </div>
        {showStandaloneLink && (
          <Link href={`/dashboard/student/session?id=${session.id}`} className="btn-secondary btn-sm">
            فتح في صفحة مستقلة
          </Link>
        )}
      </div>

      {session.description && <p className="linked-student-context">{session.description}</p>}

      <VideoPlayer
        driveFileId={session.driveFileId}
        studentEmail={studentEmail}
        studentPhone={studentPhone}
        videoTitle={session.videoTitle}
      />

      <div className="player-actions">
        <button
          type="button"
          className={session.quizPassed ? "btn-secondary" : "primary-button"}
          onClick={() => setIsQuizOpen(true)}
        >
          {session.quizPassed ? <IconCheckCircle size={16} /> : <IconQuiz size={16} />}
          <span>{session.quizPassed ? "تم اجتياز الاختبار (عرض / مراجعة)" : "بدء اختبار الحصة"}</span>
        </button>

        {!hasLinkedQuiz && !session.completedAt && (
          <button
            type="button"
            className={isCompleted ? "btn-secondary" : "btn-emerald"}
            disabled={isMarkingComplete}
            onClick={() => void handleMarkCompleted()}
          >
            <IconCheckCircle size={15} />
            <span>{isMarkingComplete ? "جارٍ التحديث..." : "تأكيد إتمام الحصة"}</span>
          </button>
        )}
      </div>

      {progressNote && <p className="form-feedback">{progressNote}</p>}

      <div className="notes-section">
        <h4>
          <IconNote size={16} />
          <span>ملاحظاتي الزمنية على الفيديو ({notes.length})</span>
        </h4>

        <form className="note-timestamp-form" onSubmit={(event) => void handleAddNote(event)}>
          <label className="field">
            <span>الدقيقة</span>
            <input
              type="number"
              min={0}
              value={noteMinutes}
              onChange={(event) => setNoteMinutes(event.target.value)}
              placeholder="00"
              dir="ltr"
            />
          </label>
          <label className="field">
            <span>الثانية</span>
            <input
              type="number"
              min={0}
              max={59}
              value={noteSeconds}
              onChange={(event) => setNoteSeconds(event.target.value)}
              placeholder="00"
              dir="ltr"
            />
          </label>
          <label className="field">
            <span>نص الملاحظة</span>
            <input
              type="text"
              value={noteText}
              onChange={(event) => setNoteText(event.target.value)}
              placeholder="مثال: قانون مهم أو سؤال للمعلّم..."
            />
          </label>
          <button type="submit" className="btn-emerald" disabled={isSavingNote}>
            {isSavingNote ? "جارٍ الحفظ..." : "حفظ الملاحظة"}
          </button>
        </form>

        <ul className="notes-list">
          {notes.map((note) => (
            <li key={note.id}>
              <div className="note-item-body">
                <span className="note-time-badge" dir="ltr">
                  {formatTimestamp(note.timestampSeconds)}
                </span>
                <span>{note.label}</span>
              </div>
              <button
                type="button"
                className="btn-danger btn-sm"
                aria-label="حذف الملاحظة"
                onClick={() => void handleDeleteNote(note.id)}
              >
                <IconTrash size={13} />
              </button>
            </li>
          ))}
          {notes.length === 0 && <li className="empty-state">لا توجد ملاحظات محفوظة لهذه الحصة بعد.</li>}
        </ul>
      </div>

      {isQuizOpen && (
        <QuizModal
          sessionId={session.id}
          studentId={studentId}
          studentEmail={studentEmail}
          studentPhone={studentPhone}
          onClose={() => setIsQuizOpen(false)}
        />
      )}
    </div>
  );
};

export default SessionDetailPanel;
