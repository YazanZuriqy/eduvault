"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export interface SecurityShieldOptions {
  enabled: boolean;
  mode: "video" | "exam";
  /** في وضع الفيديو نسمح بنقل التركيز إلى عنصر iframe نفسه حتى يعمل زر التشغيل داخل Google Drive بسلاسة */
  allowIframeFocus?: boolean;
  /** تعطيل النسخ والتحديد (إجباري أثناء الاختبار) */
  blockCopy?: boolean;
  /** كشف تقسيم الشاشة الجانبي (مثال: فتح أداة ذكاء اصطناعي بجانب نافذة الاختبار) */
  detectSplitScreen?: boolean;
}

export interface SecurityShieldState {
  isShielded: boolean;
  shieldReason: string | null;
  violationCount: number;
  violationEvents: string[];
  isFullscreen: boolean;
  dismissShield: () => void;
  enterFullscreen: (target?: HTMLElement | null) => Promise<void>;
  exitFullscreen: () => Promise<void>;
  resetViolations: () => void;
}

const clearClipboardSilently = () => {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText("");
    }
  } catch {
    // تجاهل بهدوء عند عدم توفر إذن الحافظة.
  }
};

const detectForbiddenShortcut = (event: KeyboardEvent, blockCopy: boolean): string | null => {
  const key = (event.key || "").toLowerCase();
  const code = event.code || "";
  const ctrlOrMeta = event.ctrlKey || event.metaKey;

  if (key === "printscreen" || code === "PrintScreen") {
    return "محاولة التقاط لقطة شاشة (PrintScreen)";
  }
  if ((event.metaKey || event.ctrlKey) && event.shiftKey && ["s", "3", "4", "5"].includes(key)) {
    return "اختصار أداة لقطة/تسجيل الشاشة";
  }
  if (key === "f12" || (ctrlOrMeta && event.shiftKey && ["i", "j", "c"].includes(key))) {
    return "محاولة فتح أدوات المطوّر";
  }
  if (ctrlOrMeta && (key === "p" || key === "s" || key === "u")) {
    return "محاولة طباعة أو حفظ المحتوى";
  }
  if (blockCopy && ctrlOrMeta && ["c", "x", "a"].includes(key)) {
    return "محاولة نسخ محتوى الاختبار";
  }
  return null;
};

const formatClockTag = (): string => {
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

/**
 * درع حماية المحتوى والاختبارات داخل المتصفح:
 * - يحجب مشاركة الشاشة عبر واجهة المتصفح (getDisplayMedia)
 * - يرصد ويحجب المحتوى فوراً عند تبديل التبويب أو فقدان التركيز أو اختصارات التصوير أو تقسيم الشاشة
 * - يوثّق أحداث الأمان في الاختبار ليراها المعلّم وولي الأمر في تقرير مراقب الاختبارات
 */
export const useContentSecurityShield = ({
  enabled,
  mode,
  allowIframeFocus = false,
  blockCopy = mode === "exam",
  detectSplitScreen = mode === "exam",
}: SecurityShieldOptions): SecurityShieldState => {
  const [isShielded, setIsShielded] = useState(false);
  const [shieldReason, setShieldReason] = useState<string | null>(null);
  const [violationCount, setViolationCount] = useState(0);
  const [violationEvents, setViolationEvents] = useState<string[]>([]);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const lastEventAtRef = useRef<number>(0);
  const hadFullscreenRef = useRef<boolean>(false);
  const initialWidthRef = useRef<number>(0);
  const autoReleaseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const triggerShield = useCallback(
    (reason: string, countViolation = true, autoReleaseMs?: number) => {
      setIsShielded(true);
      setShieldReason(reason);

      if (autoReleaseTimerRef.current) {
        clearTimeout(autoReleaseTimerRef.current);
        autoReleaseTimerRef.current = null;
      }
      if (autoReleaseMs && autoReleaseMs > 0) {
        autoReleaseTimerRef.current = setTimeout(() => {
          setIsShielded(false);
          setShieldReason(null);
        }, autoReleaseMs);
      }

      if (!countViolation) return;

      const now = Date.now();
      if (now - lastEventAtRef.current < 1200) return;
      lastEventAtRef.current = now;

      const stamp = formatClockTag();
      const entry = stamp ? `${reason} (${stamp})` : reason;
      setViolationCount((prev) => Math.min(500, prev + 1));
      setViolationEvents((prev) => [...prev.slice(-49), entry]);
    },
    [],
  );

  const dismissShield = useCallback(() => {
    if (autoReleaseTimerRef.current) {
      clearTimeout(autoReleaseTimerRef.current);
      autoReleaseTimerRef.current = null;
    }
    setIsShielded(false);
    setShieldReason(null);
  }, []);

  const resetViolations = useCallback(() => {
    setViolationCount(0);
    setViolationEvents([]);
    setIsShielded(false);
    setShieldReason(null);
    hadFullscreenRef.current = false;
  }, []);

  const enterFullscreen = useCallback(async (target?: HTMLElement | null) => {
    try {
      const el = target ?? document.documentElement;
      if (el.requestFullscreen) {
        await el.requestFullscreen();
        hadFullscreenRef.current = true;
        setIsFullscreen(true);
      }
    } catch {
      // بعض المتصفحات ترفض ملء الشاشة إذا لم يكن الإجراء ناتجاً عن نقرة مباشرة.
    }
  }, []);

  const exitFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        hadFullscreenRef.current = false;
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // تجاهل بهدوء.
    }
  }, []);

  useEffect(() => {
    if (!enabled) {
      setIsShielded(false);
      setShieldReason(null);
      return;
    }

    initialWidthRef.current = typeof window !== "undefined" ? window.innerWidth : 0;

    // 1) تعطيل getDisplayMedia داخل تبويب المنصة لمنع مشاركة/تسجيل الشاشة عبر المتصفح
    let origGetDisplayMedia: MediaDevices["getDisplayMedia"] | undefined;
    const mediaDevices = typeof navigator !== "undefined" ? navigator.mediaDevices : undefined;
    if (mediaDevices && typeof mediaDevices.getDisplayMedia === "function") {
      try {
        origGetDisplayMedia = mediaDevices.getDisplayMedia.bind(mediaDevices);
        Object.defineProperty(mediaDevices, "getDisplayMedia", {
          configurable: true,
          writable: true,
          value: () => {
            triggerShield("تم حظر محاولة مشاركة أو تسجيل الشاشة عبر المتصفح", true);
            return Promise.reject(new DOMException("مشاركة وتسجيل الشاشة غير مسموح بهما داخل المنصة.", "NotAllowedError"));
          },
        });
      } catch {
        // بعض المتصفحات تجعل الخاصية غير قابلة للتعديل.
      }
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        triggerShield(
          mode === "exam"
            ? "مغادرة تبويب الاختبار أو فتح نافذة أخرى"
            : "تم إخفاء الفيديو مؤقتاً عند مغادرة التبويب",
          mode === "exam",
        );
      } else if (mode === "video") {
        // عند عودة الطالب لتبويب الفيديو نتركه يستأنف بنقرة واحدة أو نرفع الستار بهدوء بعد ثانية
        if (autoReleaseTimerRef.current) clearTimeout(autoReleaseTimerRef.current);
        autoReleaseTimerRef.current = setTimeout(() => {
          setIsShielded(false);
          setShieldReason(null);
        }, 900);
      }
    };

    const handleWindowBlur = () => {
      if (allowIframeFocus && document.activeElement?.tagName === "IFRAME") {
        return;
      }
      triggerShield(
        mode === "exam"
          ? "فقدان تركيز نافذة الاختبار (فتح أداة مساعدة أو تطبيق خارجي)"
          : "تم تعتيم الفيديو مؤقتاً عند مغادرة النافذة",
        mode === "exam",
      );
    };

    const handleWindowFocus = () => {
      if (mode === "video") {
        if (autoReleaseTimerRef.current) clearTimeout(autoReleaseTimerRef.current);
        autoReleaseTimerRef.current = setTimeout(() => {
          setIsShielded(false);
          setShieldReason(null);
        }, 700);
      }
    };

    const handleKeyEvent = (event: KeyboardEvent) => {
      const violation = detectForbiddenShortcut(event, blockCopy);
      if (!violation) return;
      event.preventDefault();
      event.stopPropagation();
      clearClipboardSilently();
      triggerShield(violation, true, mode === "video" ? 4500 : undefined);
    };

    const handleBeforePrint = () => {
      triggerShield("محاولة طباعة أو تصدير المحتوى المحمي", true);
    };

    const handleFullscreenChange = () => {
      const active = Boolean(document.fullscreenElement);
      setIsFullscreen(active);
      if (active) {
        hadFullscreenRef.current = true;
      } else if (mode === "exam" && hadFullscreenRef.current) {
        triggerShield("الخروج من وضع ملء الشاشة الآمن أثناء الاختبار", true);
      }
    };

    const handleResize = () => {
      if (!detectSplitScreen || initialWidthRef.current < 700) return;
      const ratio = window.innerWidth / initialWidthRef.current;
      if (ratio < 0.76) {
        triggerShield("رصد تصغير أو تقسيم نافذة الاختبار مع برنامج آخر", true);
      }
    };

    const handleClipboardOrContext = (event: Event) => {
      if (!blockCopy && event.type !== "contextmenu") return;
      event.preventDefault();
      if (mode === "exam" && (event.type === "copy" || event.type === "cut")) {
        clearClipboardSilently();
        triggerShield("محاولة نسخ نص من الاختبار", true);
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("blur", handleWindowBlur);
    window.addEventListener("focus", handleWindowFocus);
    window.addEventListener("keydown", handleKeyEvent, true);
    window.addEventListener("keyup", handleKeyEvent, true);
    window.addEventListener("beforeprint", handleBeforePrint);
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    window.addEventListener("resize", handleResize);
    document.addEventListener("copy", handleClipboardOrContext);
    document.addEventListener("cut", handleClipboardOrContext);
    document.addEventListener("contextmenu", handleClipboardOrContext);

    return () => {
      if (autoReleaseTimerRef.current) {
        clearTimeout(autoReleaseTimerRef.current);
      }
      if (mediaDevices && origGetDisplayMedia) {
        try {
          Object.defineProperty(mediaDevices, "getDisplayMedia", {
            configurable: true,
            writable: true,
            value: origGetDisplayMedia,
          });
        } catch {
          // تجاهل بهدوء.
        }
      }
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("blur", handleWindowBlur);
      window.removeEventListener("focus", handleWindowFocus);
      window.removeEventListener("keydown", handleKeyEvent, true);
      window.removeEventListener("keyup", handleKeyEvent, true);
      window.removeEventListener("beforeprint", handleBeforePrint);
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      window.removeEventListener("resize", handleResize);
      document.removeEventListener("copy", handleClipboardOrContext);
      document.removeEventListener("cut", handleClipboardOrContext);
      document.removeEventListener("contextmenu", handleClipboardOrContext);
    };
  }, [enabled, mode, allowIframeFocus, blockCopy, detectSplitScreen, triggerShield]);

  return {
    isShielded,
    shieldReason,
    violationCount,
    violationEvents,
    isFullscreen,
    dismissShield,
    enterFullscreen,
    exitFullscreen,
    resetViolations,
  };
};
