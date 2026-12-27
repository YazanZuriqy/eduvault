export const extractDriveFileId = (value: string): string => {
  const trimmed = value.trim();
  const patterns = [/\/d\/([a-zA-Z0-9_-]+)/, /[?&]id=([a-zA-Z0-9_-]+)/];

  for (const pattern of patterns) {
    const match = trimmed.match(pattern);
    if (match?.[1]) return match[1];
  }

  return trimmed;
};

const isGoogleDriveUrl = (url: string): boolean => {
  const lower = url.toLowerCase();
  return (
    lower.includes("drive.google.com") ||
    lower.includes("docs.google.com") ||
    lower.includes("googleusercontent.com") ||
    lower.includes("://google.com")
  );
};

// يحوّل أي رابط أو معرّف Google Drive إلى رابط thumbnail موثوق يعمل داخل وسم <img> دون حظر،
// ويصلح أيضًا الروابط التالفة القديمة من نمط https://://google.com/thumbnail?id=...
export const normalizeDriveImageUrl = (rawUrl: string): string => {
  const trimmed = rawUrl.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("data:") || trimmed.startsWith("blob:")) return trimmed;

  if (isGoogleDriveUrl(trimmed)) {
    const id = extractDriveFileId(trimmed);
    if (id && id !== trimmed) {
      return `https://drive.google.com/thumbnail?id=${id}&sz=w1200`;
    }
  }

  if (/^[a-zA-Z0-9_-]{15,}$/.test(trimmed)) {
    return `https://drive.google.com/thumbnail?id=${trimmed}&sz=w1200`;
  }

  return trimmed;
};
