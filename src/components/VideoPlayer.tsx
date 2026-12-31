"use client";

import { useEffect, useState } from "react";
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
// علامة مائية متحركة + شبكة قطرية خفيفة بهوية الطالب + تعتيم فوري عند مغادرة النافذة أو محاولة لقطة/مشاركة شاشة.
const VideoPlayer = ({ driveFileId, studentEmail, studentPhone }: VideoPlayerProps) => {
  const [watermark, setWatermark] = useState<WatermarkPosition>({ top: 14, left: 14 });
  const [clockStamp, setClockStamp] = useState<string>("");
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
      setWatermark({ top: 10 + Math.random() * 72, left: 10 + Math.random() * 68 });
      setClockStamp(getClockStamp());
      timeoutId = setTimeout(reposition, 25_000 + Math.random() * 13_000);
    };

    reposition();
    return () => clearTimeout(timeoutId);
  }, []);

  const identityStamp = `${studentEmail} · ${studentPhone}`;

  return (
    <div
      className="video-player-shell no-print-protected"
      onContextMenu={(event) => event.preventDefault()}
      onDragStart={(event) => event.preventDefault()}
    >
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

      {/* شارة الحماية السفلية */}
      <span className="video-shield-pill" aria-hidden="true">
        <IconEye size={12} />
        <span>بث محمي بعلامة مائية ديناميكية</span>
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
};

export default VideoPlayer;
