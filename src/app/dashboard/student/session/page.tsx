"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { doc, onSnapshot } from "firebase/firestore";
import { getFirebaseDb } from "@/utils/firebase";
import { useAuthUser } from "@/utils/useAuthUser";
import { formatCurriculumBreadcrumb, formatSessionDate } from "@/utils/dates";
import SessionDetailPanel from "@/components/SessionDetailPanel";
import type { SessionDoc } from "@/types";

type SessionWithId = SessionDoc & { id: string };

const SessionViewerContent = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const sessionId = searchParams.get("id") ?? "";
  const { firebaseUser, userDoc, isLoading } = useAuthUser();

  const [session, setSession] = useState<SessionWithId | null>(null);

  useEffect(() => {
    if (!isLoading && (!firebaseUser || userDoc?.role !== "student")) {
      router.replace("/auth");
    }
  }, [isLoading, firebaseUser, userDoc, router]);

  useEffect(() => {
    if (!sessionId || userDoc?.role !== "student") return;

    const sessionRef = doc(getFirebaseDb(), "sessions", sessionId);
    const unsubscribe = onSnapshot(sessionRef, (snapshot) => {
      if (!snapshot.exists()) {
        setSession(null);
        return;
      }

      const data = snapshot.data() as SessionDoc;

      if (data.studentId !== userDoc.uid) {
        router.replace("/dashboard/student");
        return;
      }

      setSession({ ...data, id: snapshot.id });
    });

    return unsubscribe;
  }, [sessionId, userDoc, router]);

  if (isLoading || userDoc?.role !== "student") {
    return (
      <main className="dashboard-shell" aria-busy="true" aria-label="جارٍ تحميل الحصة">
        <div className="skeleton-topbar" />
        <div className="studio-container">
          <div className="skeleton-card skeleton-card--hero" />
          <div className="skeleton-card skeleton-card--row" />
        </div>
      </main>
    );
  }

  if (!sessionId || !session) {
    return (
      <main className="dashboard-shell">
        <div className="studio-container">
          <p className="empty-state">تعذر العثور على هذه الجلسة.</p>
          <div style={{ marginTop: 16 }}>
            <Link href="/dashboard/student" className="btn-secondary">
              العودة إلى لوحة الطالب
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="dashboard-shell">
      <header className="studio-topbar">
        <div className="studio-topbar-inner">
          <div className="studio-brand-group">
            <Link href="/dashboard/student" className="studio-wordmark" dir="ltr">
              EduVault<span>.</span>
            </Link>
            <span className="studio-divider" aria-hidden="true" />
            <div>
              <h1 className="studio-user-title">{session.videoTitle}</h1>
              <p className="studio-user-sub">
                {formatSessionDate(session)} · {formatCurriculumBreadcrumb(session.curriculum)}
              </p>
            </div>
          </div>

          <div className="studio-topbar-actions">
            <Link href="/dashboard/student" className="studio-topbar-btn">
              العودة إلى لوحتي
            </Link>
          </div>
        </div>
      </header>

      <div className="studio-container">
        <article className="panel">
          <SessionDetailPanel
            session={session}
            studentId={userDoc.uid}
            studentEmail={userDoc.email}
            studentPhone={userDoc.phone ?? "—"}
            showStandaloneLink={false}
          />
        </article>
      </div>
    </main>
  );
};

const SessionViewerPage = () => (
  <Suspense
    fallback={
      <main className="dashboard-shell">
        <div className="studio-container">
          <p className="empty-state">جارٍ التحميل...</p>
        </div>
      </main>
    }
  >
    <SessionViewerContent />
  </Suspense>
);

export default SessionViewerPage;
