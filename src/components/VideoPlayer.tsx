"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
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

type FullscreenOrientation = "portrait" | "landscape" | "auto";

interface AndroidBridge {
  enterVideoFullscreen?: (orientationMode?: string) => void;
  setVideoOrientation?: (orientationMode: string) => void;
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

// يعرض فيديو Google Drive مع درع حماية متعددة الطبقات + مشغّل ملء شاشة معزول عبر React Portal
// مع تحكّم كامل للمستخدم بالاتجاه (عمودي / أفقي / تلقائي) دون التأثير على ترتيب أو عرض عناصر التطبيق الخلفية.
const VideoPlayer = ({ driveFileId, studentEmail, studentPhone }: VideoPlayerProps) => {
  const [watermark, setWatermark] = useState<WatermarkPosition>({ top: 14, left: 14 });
  const [clockStamp, setClockStamp] = useState<string>("");
  const [isCinemaFullscreen, setIsCinemaFullscreen] = useState(false);
  const [orientationMode, setOrientationMode] = useState<FullscreenOrientation>("portrait");
  const [isMounted, setIsMounted] = useState(false);
  const savedScrollYRef = useRef<number>(0);
  const fileId = extractDriveFileId(driveFileId);

  const shield = useContentSecurityShield({
    enabled: true,
    mode: "video",
    allowIframeFocus: true,
    blockCopy: true,
    detectSplitScreen: false,
  });

  useEffect(() => {
    setIsMounted(true);
  }, []);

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

  const applyOrientation = useCallback((mode: FullscreenOrientation) => {
    setOrientationMode(mode);

    // 1) تطبيق الاتجاه الأصلي على تطبيق أندرويد (الأكثر استقراراً وسلاسة)
    if (window.EduVaultAndroid) {
      try {
        if (window.EduVaultAndroid.setVideoOrientation) {
          window.EduVaultAndroid.setVideoOrientation(mode);
        } else if (window.EduVaultAndroid.enterVideoFullscreen) {
          window.EduVaultAndroid.enterVideoFullscreen(mode);
        }
      } catch {
        // تجاهل
      }
      return;
    }

    // 2) في متصفحات الويب العادية خارج التطبيق
    try {
      const orientation = screen.orientation as ScreenOrientation & {
        lock?: (lockType: string) => Promise<void>;
        unlock?: () => void;
      };
      if (mode === "auto") {
        orientation?.unlock?.();
      } else if (mode === "landscape") {
        void orientation?.lock?.("landscape")?.catch?.(() => undefined);
      } else {
        void orientation?.lock?.("portrait")?.catch?.(() => undefined);
      }
    } catch {
      // تجاهل
    }
  }, []);

  const exitCinemaMode = useCallback(() => {
    setIsCinemaFullscreen(false);
    setOrientationMode("portrait");

    try {
      window.EduVaultAndroid?.exitVideoFullscreen?.();
    } catch {
      // تجاهل
    }

    try {
      const orientation = screen.orientation as ScreenOrientation & { unlock?: () => void };
      orientation?.unlock?.();
    } catch {
      // تجاهل
    }

    // استعادة موضع التمرير الدقيق في الصفحة الخلفية بعد العودة
    const targetY = savedScrollYRef.current;
    window.requestAnimationFrame(() => {
      window.scrollTo({ top: targetY, behavior: "auto" });
    });
  }, []);

  const enterCinemaMode = useCallback(
    (initialMode: FullscreenOrientation = "portrait") => {
      savedScrollYRef.current = window.scrollY;
      setOrientationMode(initialMode);
      setIsCinemaFullscreen(true);

      if (window.EduVaultAndroid) {
        try {
          window.EduVaultAndroid.enterVideoFullscreen?.(initialMode);
        } catch {
          // تجاهل
        }
        return;
      }

      // في المتصفح نطبّق اتجاه الشاشة فقط دون استدعاء requestFullscreen المتعارض مع تخطيط الصفحة
      try {
        const orientation = screen.orientation as ScreenOrientation & {
          lock?: (lockType: string) => Promise<void>;
          unlock?: () => void;
        };
        if (initialMode === "landscape") {
          void orientation?.lock?.("landscape")?.catch?.(() => undefined);
        } else if (initialMode === "portrait") {
          void orientation?.lock?.("portrait")?.catch?.(() => undefined);
        } else {
          orientation?.unlock?.();
        }
      } catch {
        // تجاهل
      }
    },
    [],
  );

  // ربط زر الرجوع في أندرويد + مفتاح Escape + قفل تمرير الصفحة الخلفية دون تغيير أبعادها
  useEffect(() => {
    if (!isCinemaFullscreen) {
      document.documentElement.classList.remove("video-cinema-open");
      document.body.classList.remove("video-cinema-open");
      return;
    }

    document.documentElement.classList.add("video-cinema-open");
    document.body.classList.add("video-cinema-open");

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        exitCinemaMode();
      }
    };

    window.__eduvaultExitVideoFullscreen = () => {
      exitCinemaMode();
      return true;
    };

    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.documentElement.classList.remove("video-cinema-open");
      document.body.classList.remove("video-cinema-open");
      window.removeEventListener("keydown", onKeyDown);
      delete window.__eduvaultExitVideoFullscreen;
    };
  }, [isCinemaFullscreen, exitCinemaMode]);

  useEffect(() => {
    return () => {
      document.documentElement.classList.remove("video-cinema-open");
      document.body.classList.remove("video-cinema-open");
      try {
        window.EduVaultAndroid?.exitVideoFullscreen?.();
      } catch {
        // تجاهل
      }
    };
  }, []);

  const identityStamp = `${studentEmail} · ${studentPhone}`;

  const renderVideoSurface = () => (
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
  );

  // طبقة ملء الشاشة المعزولة تماماً في document.body عبر Portal كي لا تغيّر ترتيب أي عنصر في الصفحة الخلفية
  const cinemaPortal =
    isCinemaFullscreen && isMounted
      ? createPortal(
          <div
            className="video-cinema-portal no-print-protected"
            role="dialog"
            aria-modal="true"
            aria-label="مشاهدة الفيديو بملء الشاشة"
            onContextMenu={(event) => event.preventDefault()}
            onDragStart={(event) => event.preventDefault()}
          >
            <div className="video-cinema-topbar">
              <div className="video-orientation-group" role="group" aria-label="اختيار اتجاه الشاشة">
                <button
                  type="button"
                  className={
                    orientationMode === "portrait"
                      ? "video-orient-btn active"
                      : "video-orient-btn"
                  }
                  onClick={() => applyOrientation("portrait")}
                  aria-pressed={orientationMode === "portrait"}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                    <rect x="6" y="2" width="12" height="20" rx="2" />
                  </svg>
                  <span>عمودي</span>
                </button>

                <button
                  type="button"
                  className={
                    orientationMode === "landscape"
                      ? "video-orient-btn active"
                      : "video-orient-btn"
                  }
                  onClick={() => applyOrientation("landscape")}
                  aria-pressed={orientationMode === "landscape"}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                    <rect x="2" y="6" width="20" height="12" rx="2" />
                  </svg>
                  <span>أفقي (التفاف)</span>
                </button>

                <button
                  type="button"
                  className={
                    orientationMode === "auto"
                      ? "video-orient-btn active"
                      : "video-orient-btn"
                  }
                  onClick={() => applyOrientation("auto")}
                  aria-pressed={orientationMode === "auto"}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                    <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                    <path d="M3 3v5h5" />
                    <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
                    <path d="M16 16h5v5" />
                  </svg>
                  <span>تلقائي</span>
                </button>
              </div>

              <button
                type="button"
                className="video-expand-btn video-expand-btn--exit"
                onClick={exitCinemaMode}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" aria-hidden="true">
                  <path d="M18 6 6 18" />
                  <path d="m6 6 12 12" />
                </svg>
                <span>خروج</span>
              </button>
            </div>

            <div className="video-cinema-body">{renderVideoSurface()}</div>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <div
        className="video-player-stage no-print-protected"
        onContextMenu={(event) => event.preventDefault()}
        onDragStart={(event) => event.preventDefault()}
      >
        {/* شريط التحكم أعلى الفيديو — يتيح للطالب اختيار ملء الشاشة عمودياً أو أفقياً مباشرة */}
        <div className="video-player-toolbar">
          <span className="video-toolbar-status">
            <IconEye size={13} />
            <span>بث محمي بعلامة مائية</span>
          </span>

          <div className="video-toolbar-actions">
            <button
              type="button"
              className="video-expand-btn video-expand-btn--secondary"
              onClick={() => enterCinemaMode("portrait")}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                <rect x="6" y="2" width="12" height="20" rx="2" />
              </svg>
              <span>ملء الشاشة (عمودي)</span>
            </button>

            <button
              type="button"
              className="video-expand-btn"
              onClick={() => enterCinemaMode("landscape")}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                <rect x="2" y="6" width="20" height="12" rx="2" />
              </svg>
              <span>ملء الشاشة (أفقي)</span>
            </button>
          </div>
        </div>

        {isCinemaFullscreen ? (
          <div className="video-player-placeholder">
            <span>الفيديو مفتوح حالياً في وضع ملء الشاشة</span>
            <button type="button" className="video-expand-btn" onClick={exitCinemaMode}>
              العودة للعرض المضمّن
            </button>
          </div>
        ) : (
          renderVideoSurface()
        )}
      </div>

      {cinemaPortal}
    </>
  );
};

export default VideoPlayer;
