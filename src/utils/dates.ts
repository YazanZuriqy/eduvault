import type { SessionDoc } from "@/types";

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export const toIsoDateInput = (ms: number = Date.now()): string => {
  const date = new Date(ms);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export const parseSessionDateMs = (sessionDate?: string, fallbackMs?: number): number => {
  if (sessionDate) {
    const match = ISO_DATE_PATTERN.exec(sessionDate.trim());
    if (match) {
      const year = Number(match[1]);
      const month = Number(match[2]) - 1;
      const day = Number(match[3]);
      return new Date(year, month, day, 12, 0, 0).getTime();
    }
  }
  return fallbackMs ?? 0;
};

export const getSessionTimestamp = (session: Pick<SessionDoc, "sessionDate" | "createdAt">): number =>
  parseSessionDateMs(session.sessionDate, session.createdAt);

export const getSessionIsoDate = (session: Pick<SessionDoc, "sessionDate" | "createdAt">): string => {
  if (session.sessionDate && ISO_DATE_PATTERN.test(session.sessionDate.trim())) {
    return session.sessionDate.trim();
  }
  return toIsoDateInput(session.createdAt || Date.now());
};

export const formatArabicDate = (ms: number): string => {
  if (!ms || Number.isNaN(ms)) return "—";
  return new Intl.DateTimeFormat("ar-JO", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(new Date(ms));
};

export const formatNumericDate = (ms: number): string => {
  if (!ms || Number.isNaN(ms)) return "—";
  const date = new Date(ms);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}/${month}/${day}`;
};

export const formatMonthYear = (ms: number): string => {
  if (!ms || Number.isNaN(ms)) return "بلا تاريخ";
  return new Intl.DateTimeFormat("ar-JO", {
    year: "numeric",
    month: "long",
  }).format(new Date(ms));
};

export const formatSessionDate = (session: Pick<SessionDoc, "sessionDate" | "createdAt">): string =>
  formatArabicDate(getSessionTimestamp(session));

export const formatDateTime = (ms: number): string => {
  if (!ms || Number.isNaN(ms)) return "—";
  return new Intl.DateTimeFormat("ar-JO", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(ms));
};

export const compareSessionsChronological = (
  a: Pick<SessionDoc, "sessionDate" | "sessionOrder" | "createdAt">,
  b: Pick<SessionDoc, "sessionDate" | "sessionOrder" | "createdAt">,
  direction: "asc" | "desc" = "asc",
): number => {
  const dir = direction === "asc" ? 1 : -1;
  const dateDiff = getSessionTimestamp(a) - getSessionTimestamp(b);
  if (Math.abs(dateDiff) >= 24 * 60 * 60 * 1000) {
    return dateDiff * dir;
  }
  const orderA = a.sessionOrder ?? Number.MAX_SAFE_INTEGER;
  const orderB = b.sessionOrder ?? Number.MAX_SAFE_INTEGER;
  if (orderA !== orderB) return (orderA - orderB) * dir;
  return (a.createdAt - b.createdAt) * dir;
};

export const formatCurriculumBreadcrumb = (curriculum?: SessionDoc["curriculum"]): string => {
  if (!curriculum) return "غير مصنّف";
  const parts: string[] = [];
  parts.push(curriculum.track === "foundation" ? "التأسيس" : curriculum.term?.trim() || "الفصل الدراسي");
  if (curriculum.unit?.trim()) parts.push(curriculum.unit.trim());
  if (curriculum.lesson?.trim()) parts.push(curriculum.lesson.trim());
  return parts.join(" / ");
};
