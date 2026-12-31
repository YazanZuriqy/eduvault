"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export interface SecurityShieldOptions {
  enabled: boolean;
  mode: "video" | "exam";
  /** في وضع الفيديو نسمح بنقل التركيز إلى عنصر iframe نفسه حتى يعمل زر التشغيل داخل Google Drive بسلاسة */
  allowIframeFocus?: boolean;
  /** تعطيل النسخ والتحديد (إجباري أثناء الاختبار) */
  blockCopy?: boolean;
  /** كشف تقسيم الشاشة الجانبي أو شريط الذكاء الاصطناعي الجانبي في المتصفح */
  detectSplitScreen?: boolean;
}

export interface SecurityShieldState {
  isShielded: boolean;
  shieldReason: string | null;
  violationCount: number;
  violationEvents: string[];
  isFullscreen: boolean;
  isSecureNativeApp: boolean;
  sidePanelBlocked: boolean;
  dismissShield: () => boolean;
  enterFullscreen: (target?: HTMLElement | null) => Promise<boolean>;
  exitFullscreen: () => Promise<void>;
  resetViolations: () => void;
}

export const isRunningInSecureEduVaultApp = (): boolean => {
  if (typeof navigator === "undefined") return false;
  return /EduVaultSecureApp/i.test(navigator.userAgent || "");
};

/**
 * يرصد فتح شريط جانبي للذكاء الاصطناعي داخل المتصفح (مثل Edge Copilot / Chrome Gemini Side Panel)
 * أو تقسيم شاشة سطح المكتب لفتح نافذة مساعدة بجانب الاختبار.
 */
export const detectSidePanelOrSplitScreen = (): string | null => {
  if (typeof window === "undefined") return null;
  if (isRunningInSecureEduVaultApp()) return null;

  const availW = window.screen?.availWidth ?? 0;
  const screenW = window.screen?.width ?? 0;
  // تطبيق هذا الفحص على الشاشات المكتبية/الأجهزة اللوحية العريضة فقط لتفادي الإنذار الكاذب على الهواتف
  if (availW < 880) return null;

  const outerInnerDelta = window.outerWidth - window.innerWidth;
  if (outerInnerDelta > 140) {
    return "تم رصد شريط جانبي مفتوح في المتصفح (مثل Copilot / Gemini / أدوات المطوّر) — يجب إغلاقه فوراً";
  }

  if (document.fullscreenElement && screenW > 0 && screenW - window.innerWidth > 120) {
    return "تم رصد لوحة جانبية مفتوحة داخل وضع ملء الشاشة — يجب إغلاقها للمتابعة";
  }

  if (!document.fullscreenElement && window.innerWidth < availW * 0.84) {
    return "تم رصد تصغير أو تقسيم نافذة الاختبار مع برنامج آخر — يجب التكبير لملء الشاشة";
  }

  return null;
};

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
 * درع حماية المحتوى والاختبارات (متكامل مع تطبيق EduVault أندرويد FLAG_SECURE):
 * - يحجب مشاركة الشاشة عبر واجهة المتصفح (getDisplayMedia)
 * - يرصد ويحجب المحتوى فوراً عند تبديل التبويب أو فقدان التركيز أو فتح شريط ذكاء اصطناعي جانبي أو تقسيم الشاشة
 * - يمنع تجاوز ستار التعتيم ما دام الشريط الجانبي أو تقسيم الشاشة مفتوحاً
 * - يستقبل إشعارات محاولة التقاط/تسجيل الشاشة من تطبيق أندرويد الأصلي عبر window.__eduvaultNativeCaptureDetected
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
  const [sidePanelBlocked, setSidePanelBlocked] = useState(false);
  const isSecureNativeApp = isRunningInSecureEduVaultApp();

  const lastEventAtRef = useRef<number>(0);
  const hadFullscreenRef = useRef<boolean>(false);
  const autoReleaseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const multiScreenLoggedRef = useRef<boolean>(false);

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

  const dismissShield = useCallback((): boolean => {
    if (mode === "exam" && detectSplitScreen) {
      const panelIssue = detectSidePanelOrSplitScreen();
      if (panelIssue) {
        setSidePanelBlocked(true);
        setShieldReason(panelIssue);
        setIsShielded(true);
        return false;
      }
    }
    setSidePanelBlocked(false);
    if (autoReleaseTimerRef.current) {
      clearTimeout(autoReleaseTimerRef.current);
      autoReleaseTimerRef.current = null;
    }
    setIsShielded(false);
    setShieldReason(null);
    return true;
  }, [mode, detectSplitScreen]);

  const resetViolations = useCallback(() => {
    setViolationCount(0);
    setViolationEvents([]);
    setIsShielded(false);
    setShieldReason(null);
    setSidePanelBlocked(false);
    hadFullscreenRef.current = false;
    multiScreenLoggedRef.current = false;
  }, []);

  const enterFullscreen = useCallback(async (target?: HTMLElement | null): Promise<boolean> => {
    try {
      const el = target ?? document.documentElement;
      if (el.requestFullscreen) {
        await el.requestFullscreen();
        hadFullscreenRef.current = true;
        setIsFullscreen(true);
        return true;
      }
      return false;
    } catch {
      return false;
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
      setSidePanelBlocked(false);
      return;
    }

    // رصد اتصال شاشة ثانية أو عرض خارجي (Multi-Monitor / Screen Cast) على المتصفح
    if (mode === "exam" && !isSecureNativeApp && !multiScreenLoggedRef.current) {
      const screenAny = window.screen as Screen & { isExtended?: boolean };
      if (screenAny?.isExtended === true) {
        multiScreenLoggedRef.current = true;
        const stamp = formatClockTag();
        setViolationEvents((prev) => [
          ...prev.slice(-49),
          `ملاحظة بيئة: رصد شاشة ثانية أو عرض خارجي متصل (${stamp})`,
        ]);
      }
    }

    // جسر استقبال تنبيهات نظام أندرويد 14/15 من تطبيق EduVault الأصلي
    const winAny = window as Window & { __eduvaultNativeCaptureDetected?: (reason?: string) => void };
    winAny.__eduvaultNativeCaptureDetected = (reason?: string) => {
      triggerShield(reason || "رصد محاولة تسجيل أو التقاط شاشة من نظام الجهاز", true);
    };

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
            return Promise.reject(
              new DOMException("مشاركة وتسجيل الشاشة غير مسموح بهما داخل المنصة.", "NotAllowedError"),
            );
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
            ? "مغادرة تبويب الاختبار أو فتح تطبيق/نافذة أخرى"
            : "تم إخفاء الفيديو مؤقتاً عند مغادرة التبويب",
          mode === "exam",
        );
      } else if (mode === "video") {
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
          ? "فقدان تركيز نافذة الاختبار (فتح أداة ذكاء اصطناعي أو مشاركة شاشة أو تطبيق خارجي)"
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

    const checkViewportGuard = () => {
      if (!detectSplitScreen) return;
      const issue = detectSidePanelOrSplitScreen();
      if (issue) {
        setSidePanelBlocked(true);
        triggerShield(issue, true);
      } else {
        setSidePanelBlocked(false);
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

    // فحص فوري ودوري كل 1.5 ثانية لاكتشاف فتح شريط ذكاء اصطناعي جانبي حتى بدون blur!
    checkViewportGuard();
    const intervalId = detectSplitScreen ? setInterval(checkViewportGuard, 1500) : null;

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("blur", handleWindowBlur);
    window.addEventListener("focus", handleWindowFocus);
    window.addEventListener("keydown", handleKeyEvent, true);
    window.addEventListener("keyup", handleKeyEvent, true);
    window.addEventListener("beforeprint", handleBeforePrint);
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    window.addEventListener("resize", checkViewportGuard);
    document.addEventListener("copy", handleClipboardOrContext);
    document.addEventListener("cut", handleClipboardOrContext);
    document.addEventListener("contextmenu", handleClipboardOrContext);

    return () => {
      if (intervalId) clearInterval(intervalId);
      if (autoReleaseTimerRef.current) clearTimeout(autoReleaseTimerRef.current);
      delete winAny.__eduvaultNativeCaptureDetected;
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
      window.removeEventListener("resize", checkViewportGuard);
      document.removeEventListener("copy", handleClipboardOrContext);
      document.removeEventListener("cut", handleClipboardOrContext);
      document.removeEventListener("contextmenu", handleClipboardOrContext);
    };
  }, [enabled, mode, allowIframeFocus, blockCopy, detectSplitScreen, isSecureNativeApp, triggerShield]);

  return {
    isShielded,
    shieldReason,
    violationCount,
    violationEvents,
    isFullscreen,
    isSecureNativeApp,
    sidePanelBlocked,
    dismissShield,
    enterFullscreen,
    exitFullscreen,
    resetViolations,
  };
};
