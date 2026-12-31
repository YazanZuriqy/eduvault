"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { extractDriveFileId } from "@/utils/media";
import { useContentSecurityShield } from "@/utils/contentSecurity";
import { IconAlert, IconEye } from "@/components/Icons";

interface VideoPlayerProps {
  driveFileId: string;
  studentEmail: string;
  studentPhone: string;
}

interface WatermarkPosition {
  top: number;
  left: number;
}

interface AndroidBridge {
  enterVideoFullscreen?: () => void;
  exitVideoFullscreen?: () => void;
}

declare global {
  interface Window {
    EduVaultAndroid?: AndroidBridge;
    __eduvaultExitVideoFullscreen?: () => boolean;
  }
}

const getClockStamp = (): string => {
  try {
    return new Date().toLocaleTimeString("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return "";
  }
};

// يعرض فيديو Google Drive مع درع حماية متعددة الطبقات + وضع سينمائي لملء الشاشة بالعرض الكامل على الهواتف والأجهزة اللوحية.
const VideoPlayer = ({ driveFileId, studentEmail, studentPhone }: VideoPlayerProps) => {
  const [watermark, setWatermark] = useState<WatermarkPosition>({ top: 14, left: 14 });
  const [clockStamp, setClockStamp] = useState<string>("");
  const [isCinemaFullscreen, setIsCinemaFullscreen] = useState(false);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const fileId = extractDriveFileId(driveFileId);

  const shield = useContentSecurityShield({
    enabled: true,
    mode: "video",
    allowIframeFocus: true,
    blockCopy: true,
    detectSplitScreen: false,
  });

  // تحريك العلامة المائية وتحديث الساعة كل 25–38 ثانية لردع التصوير الخارجي وقص الشاشة.
  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout>;

    const reposition = () => {
      setWatermark({ top: 12 + Math.random() * 68, left: 10 + Math.random() * 62 });
      setClockStamp(getClockStamp());
      timeoutId = setTimeout(reposition, 25_000 + Math.random() * 13_000);
    };

    reposition();
    return () => clearTimeout(timeoutId);
  }, []);

  const exitCinemaMode = useCallback(() => {
    setIsCinemaFullscreen(false);
    try {
      window.EduVaultAndroid?.exitVideoFullscreen?.();
    } catch {
      // تجاهل
    }
    try {
      if (document.fullscreenElement) {
        void document.exitFullscreen?.();
      }
    } catch {
      // تجاهل
    }
    try {
      const orientation = screen.orientation as ScreenOrientation & { unlock?: () => void };
      orientation?.unlock?.();
    } catch {
      // تجاهل
    }
  }, []);

  const enterCinemaMode = useCallback(() => {
    setIsCinemaFullscreen(true);
    try {
      window.EduVaultAndroid?.enterVideoFullscreen?.();
    } catch {
      // تجاهل
    }
    try {
      const el = stageRef.current;
      if (el && !document.fullscreenElement && el.requestFullscreen) {
        void el.requestFullscreen().catch(() => undefined);
      }
    } catch {
      // تجاهل
    }
    try {
      const orientation = screen.orientation as ScreenOrientation & {
        lock?: (mode: string) => Promise<void>;
      };
      void orientation?.lock?.("landscape")?.catch?.(() => undefined);
    } catch {
      // تجاهل
    }
  }, []);

  // ربط زر الرجوع في تطبيق أندرويد + مفتاح Escape + قفل تمرير الخلفية أثناء ملء الشاشة
  useEffect(() => {
    if (!isCinemaFullscreen) {
      document.body.classList.remove("video-cinema-open");
      return;
    }

    document.body.classList.add("video-cinema-open");

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        exitCinemaMode();
      }
    };

    const onFullscreenChange = () => {
      // لو خرج المستخدم من ملء الشاشة الأصلي في المتصفح (خارج تطبيق أندرويد)، نُزامن الحالة
      if (!document.fullscreenElement && !window.EduVaultAndroid) {
        setIsCinemaFullscreen(false);
      }
    };

    window.__eduvaultExitVideoFullscreen = () => {
      exitCinemaMode();
      return true;
    };

    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("fullscreenchange", onFullscreenChange);

    return () => {
      document.body.classList.remove("video-cinema-open");
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      delete window.__eduvaultExitVideoFullscreen;
    };
  }, [isCinemaFullscreen, exitCinemaMode]);

  // التأكد من استعادة اتجاه الشاشة عند إغلاق المشغّل
  useEffect(() => {
    return () => {
      document.body.classList.remove("video-cinema-open");
      try {
        window.EduVaultAndroid?.exitVideoFullscreen?.();
      } catch {
        // تجاهل
      }
    };
  }, []);

  const identityStamp = `${studentEmail} · ${studentPhone}`;

  return (
    <div
      ref={stageRef}
      className={
        isCinemaFullscreen
          ? "video-player-stage video-player-stage--cinema no-print-protected"
          : "video-player-stage no-print-protected"
      }
      onContextMenu={(event) => event.preventDefault()}
      onDragStart={(event) => event.preventDefault()}
    >
      {/* شريط التحكم والتكبير الواضح أعلى الفيديو (لا يحجب أزرار التشغيل داخل الفيديو) */}
      <div className="video-player-toolbar">
        <span className="video-toolbar-status">
          <IconEye size={13} />
          <span>{isCinemaFullscreen ? "وضع ملء الشاشة المحمي" : "بث محمي بعلامة مائية"}</span>
        </span>

        {isCinemaFullscreen ? (
          <button
            type="button"
            className="video-expand-btn video-expand-btn--exit"
            onClick={exitCinemaMode}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
              <path d="M8 3v3a2 2 0 0 1-2 2H3" />
              <path d="M21 8h-3a2 2 0 0 1-2-2V3" />
              <path d="M3 16h3a2 2 0 0 1 2 2v3" />
              <path d="M16 21v-3a2 2 0 0 1 2-2h3" />
            </svg>
            <span>تصغير والخروج</span>
          </button>
        ) : (
          <button
            type="button"
            className="video-expand-btn"
            onClick={enterCinemaMode}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
              <path d="M15 3h6v6" />
              <path d="M9 21H3v-6" />
              <path d="M21 3l-7 7" />
              <path d="M3 21l7-7" />
            </svg>
            <span>تكبير الفيديو (ملء الشاشة)</span>
          </button>
        )}
      </div>

      <div className="video-player-shell">
        <iframe
          className={shield.isShielded ? "video-player-frame video-player-frame--shielded" : "video-player-frame"}
          src={`https://drive.google.com/file/d/${fileId}/preview`}
          title="جلسة الفيديو"
          allow="autoplay; fullscreen"
          allowFullScreen
        />

        {/* حاجز شفاف يمنع النقر على زر «الفتح في نافذة خارجية Pop-out» في الزاوية العليا اليمنى لمشغّل Drive */}
        <div
          className="drive-popout-blocker"
          title="المشاهدة محصورة داخل منصة EduVault فقط"
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
          }}
          onContextMenu={(event) => event.preventDefault()}
        />

        {/* شبكة علامة مائية قطرية شفافة تغطي كامل الإطار لمنع قص الزوايا */}
        <div className="video-watermark-grid" aria-hidden="true">
          {Array.from({ length: 6 }).map((_, idx) => (
            <span key={idx} className="video-watermark-tile" dir="ltr">
              {identityStamp}
            </span>
          ))}
        </div>

        {/* العلامة المائية المتحركة عالية الوضوح مع التوقيت اللحظي */}
        <span
          className="video-watermark"
          style={{ top: `${watermark.top}%`, left: `${watermark.left}%` }}
          aria-hidden="true"
          dir="ltr"
        >
          {identityStamp}
          {clockStamp ? ` · ${clockStamp}` : ""}
        </span>

        {/* ستار التعتيم الفوري عند مغادرة التبويب أو محاولة تصوير/مشاركة الشاشة */}
        {shield.isShielded && (
          <div className="privacy-curtain" role="alert" aria-live="assertive">
            <div className="privacy-curtain-card">
              <IconAlert size={26} />
              <strong>تم تعتيم الفيديو لحماية المحتوى التعليمي</strong>
              <p>{shield.shieldReason || "يُمنع تسجيل الشاشة أو التقاط الصور أو مشاركة البث."}</p>
              <button type="button" className="btn-secondary btn-sm" onClick={shield.dismissShield}>
                العودة لمشاهدة الحصة
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default VideoPlayer;
