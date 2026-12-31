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
  videoTitle?: string;
}

interface WatermarkPosition {
  top: number;
  left: number;
}

interface FrameScaleBox {
  scale: number;
  width: number;
  height: number;
}

type FullscreenOrientation = "portrait" | "landscape" | "auto";

interface AndroidBridge {
  enterVideoFullscreen?: (orientationMode?: string) => void;
  setVideoOrientation?: (orientationMode: string) => void;
  exitVideoFullscreen?: () => void;
  openNativeVideoPlayer?: (
    fileId: string,
    title: string,
    studentEmail: string,
    studentPhone: string,
    orientationMode: string,
  ) => void;
}

declare global {
  interface Window {
    EduVaultAndroid?: AndroidBridge;
    __eduvaultExitVideoFullscreen?: () => boolean;
  }
}

const MIN_UNCLIPPED_PLAYER_WIDTH = 580;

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

// يعرض فيديو Google Drive مع درع حماية متعددة الطبقات:
// - داخل تطبيق أندرويد (v1.0.5+): يفتح مشغّل SecureVideoActivity الأصلي النظيف (بصمة سطح مكتب تمنع بقاء الأزرار وسط الفيديو وتُظهر كافة إعدادات السرعة والجودة دون اقتصاص، مع شريط علوي يختفي تلقائياً وخيار عمودي/أفقي/تلقائي).
// - في الوضع المضمّن والويب والآيفون: يطبّق تحجيماً افتراضياً ذكياً (580px حد أدنى) على الشاشات الضيقة حتى لا تُقتَص أزرار المشغّل أو قائمة الإعدادات أبداً.
const VideoPlayer = ({ driveFileId, studentEmail, studentPhone, videoTitle = "" }: VideoPlayerProps) => {
  const [watermark, setWatermark] = useState<WatermarkPosition>({ top: 14, left: 14 });
  const [clockStamp, setClockStamp] = useState<string>("");
  const [isCinemaFullscreen, setIsCinemaFullscreen] = useState(false);
  const [orientationMode, setOrientationMode] = useState<FullscreenOrientation>("landscape");
  const [isCinemaBarHidden, setIsCinemaBarHidden] = useState(false);
  const [isScreenLocked, setIsScreenLocked] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  const [hasNativePlayer, setHasNativePlayer] = useState(false);
  const [frameScale, setFrameScale] = useState<FrameScaleBox | null>(null);

  const shellRef = useRef<HTMLDivElement | null>(null);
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
    setHasNativePlayer(Boolean(window.EduVaultAndroid?.openNativeVideoPlayer));
  }, []);

  // تحجيم ذكي لإطار Google Drive على الشاشات الضيقة (< 580px) لمنع اقتصاص أزرار الجودة والسرعة وشريط التقديم
  useEffect(() => {
    const el = shellRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;

    const updateScale = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      if (rect.width < MIN_UNCLIPPED_PLAYER_WIDTH) {
        const scale = rect.width / MIN_UNCLIPPED_PLAYER_WIDTH;
        setFrameScale({
          scale,
          width: MIN_UNCLIPPED_PLAYER_WIDTH,
          height: Math.ceil(rect.height / scale),
        });
      } else {
        setFrameScale(null);
      }
    };

    updateScale();
    const observer = new ResizeObserver(updateScale);
    observer.observe(el);
    return () => observer.disconnect();
  }, [isCinemaFullscreen, isMounted]);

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
    setIsCinemaBarHidden(false);
    setIsScreenLocked(false);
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

    const targetY = savedScrollYRef.current;
    window.requestAnimationFrame(() => {
      window.scrollTo({ top: targetY, behavior: "auto" });
    });
  }, []);

  const enterCinemaMode = useCallback(
    (initialMode: FullscreenOrientation = "landscape") => {
      // داخل تطبيق أندرويد (v1.0.5+): تشغيل المشغّل الأصلي المعزول SecureVideoActivity مباشرة
      if (window.EduVaultAndroid?.openNativeVideoPlayer) {
        try {
          window.EduVaultAndroid.openNativeVideoPlayer(
            fileId,
            videoTitle,
            studentEmail,
            studentPhone,
            initialMode,
          );
          return;
        } catch {
          // نتابع للبديل المضمّن إن تعذر الاستدعاء
        }
      }

      savedScrollYRef.current = window.scrollY;
      setOrientationMode(initialMode);
      setIsCinemaBarHidden(false);
      setIsCinemaFullscreen(true);

      if (window.EduVaultAndroid) {
        try {
          window.EduVaultAndroid.enterVideoFullscreen?.(initialMode);
        } catch {
          // تجاهل
        }
        return;
      }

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
    [fileId, studentEmail, studentPhone, videoTitle],
  );

  useEffect(() => {
    if (!isCinemaFullscreen) {
      document.documentElement.classList.remove("video-cinema-open");
      document.body.classList.remove("video-cinema-open");
      return;
    }

    document.documentElement.classList.add("video-cinema-open");
    document.body.classList.add("video-cinema-open");

    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTyping =
        target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      if (isTyping) return;

      if (event.key === "Escape" && !isScreenLocked) {
        exitCinemaMode();
      } else if (event.key.toLowerCase() === "l") {
        setIsScreenLocked((prev) => !prev);
      } else if (event.key.toLowerCase() === "f" && !isScreenLocked) {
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
  }, [isCinemaFullscreen, isScreenLocked, exitCinemaMode]);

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

  const iframeInlineStyle = frameScale
    ? {
        width: `${frameScale.width}px`,
        height: `${frameScale.height}px`,
        transform: `scale(${frameScale.scale})`,
        transformOrigin: "top left",
      }
    : undefined;

  const renderVideoSurface = () => (
    <div ref={shellRef} className="video-player-shell">
      <iframe
        className={shield.isShielded ? "video-player-frame video-player-frame--shielded" : "video-player-frame"}
        style={iframeInlineStyle}
        src={`https://drive.google.com/file/d/${fileId}/preview`}
        title={videoTitle || "جلسة الفيديو"}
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
            {isScreenLocked ? (
              <>
                <div className="video-touch-lock-overlay" aria-label="الشاشة مقفلة لمنع اللمس غير المقصود" />
                <button
                  type="button"
                  className="video-cinema-unlock-pill"
                  onClick={() => setIsScreenLocked(false)}
                >
                  🔓 فتح قفل الشاشة
                </button>
              </>
            ) : isCinemaBarHidden ? (
              <button
                type="button"
                className="video-cinema-restore-pill"
                onClick={() => setIsCinemaBarHidden(false)}
              >
                ⚙ أدوات الشاشة
              </button>
            ) : (
              <div className="video-cinema-topbar">
                <div className="video-orientation-group" role="group" aria-label="اختيار اتجاه الشاشة">
                  <button
                    type="button"
                    className={orientationMode === "portrait" ? "video-orient-btn active" : "video-orient-btn"}
                    onClick={() => applyOrientation("portrait")}
                    aria-pressed={orientationMode === "portrait"}
                  >
                    <span>عمودي</span>
                  </button>

                  <button
                    type="button"
                    className={orientationMode === "landscape" ? "video-orient-btn active" : "video-orient-btn"}
                    onClick={() => applyOrientation("landscape")}
                    aria-pressed={orientationMode === "landscape"}
                  >
                    <span>أفقي (التفاف)</span>
                  </button>

                  <button
                    type="button"
                    className={orientationMode === "auto" ? "video-orient-btn active" : "video-orient-btn"}
                    onClick={() => applyOrientation("auto")}
                    aria-pressed={orientationMode === "auto"}
                  >
                    <span>تلقائي</span>
                  </button>

                  <button
                    type="button"
                    className="video-orient-btn"
                    onClick={() => setIsScreenLocked(true)}
                    title="قفل اللمس لمنع الإيقاف غير المقصود (اختصار L)"
                  >
                    <span>🔒 قفل</span>
                  </button>

                  <button
                    type="button"
                    className="video-orient-btn"
                    onClick={() => setIsCinemaBarHidden(true)}
                  >
                    <span>إخفاء الشريط</span>
                  </button>
                </div>

                <button
                  type="button"
                  className="video-expand-btn video-expand-btn--exit"
                  onClick={exitCinemaMode}
                >
                  <span>✕ خروج</span>
                </button>
              </div>
            )}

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
        {/* شريط التحكم أعلى الفيديو — يتيح فتح المشغّل الاحترافي المريح عمودياً أو أفقياً مباشرة */}
        <div className="video-player-toolbar">
          <span className="video-toolbar-status">
            <IconEye size={13} />
            <span>
              {hasNativePlayer
                ? "لأفضل وضوح وتحكم بالسرعة والجودة، افتح المشغّل الكامل"
                : "بث محمي بعلامة مائية"}
            </span>
          </span>

          <div className="video-toolbar-actions">
            <button
              type="button"
              className="video-expand-btn"
              onClick={() => enterCinemaMode("landscape")}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                <rect x="2" y="6" width="20" height="12" rx="2" />
              </svg>
              <span>{hasNativePlayer ? "مشغّل كامل (أفقي)" : "ملء الشاشة (أفقي)"}</span>
            </button>

            <button
              type="button"
              className="video-expand-btn video-expand-btn--secondary"
              onClick={() => enterCinemaMode("portrait")}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                <rect x="6" y="2" width="12" height="20" rx="2" />
              </svg>
              <span>{hasNativePlayer ? "مشغّل كامل (عمودي)" : "ملء الشاشة (عمودي)"}</span>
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
