// Free-tier CV upload limits. Change them here, not at each call site.
// Files are buffered in memory (multer memory storage, then every extracted CV).
// The production service has an 8 GB memory limit, so the byte caps stay near 1 GB
// even though a screening may contain 500 CVs. 500 max-size files are rejected
// by maxBufferedBytes before they are all held.
export const uploadLimits = {
  maxResumeBytes: 10 * 1024 * 1024,
  maxZipBytes: 200 * 1024 * 1024,
  maxFilesPerBatch: 500,
  // One role, including CVs added later, cannot exceed this. It matches the per-request count.
  maxFilesPerJob: 500,
  // Total bytes multer may hold for one request. Enforced as each file arrives.
  maxBufferedBytes: 1024 * 1024 * 1024,
  // Extracted CV bytes for one request. Not scaled to 500 * 10 MB: those buffers
  // sit in memory beside the upload until S3 puts finish.
  maxUncompressedBytes: 1024 * 1024 * 1024,
  // Stop a zip that hides a bomb behind thousands of entries. 10x the CV cap.
  maxZipEntries: 5000,
  monthlyCvCap: 500,
  maxRoleChars: 20_000,
  maxTitleChars: 120,
} as const;

export function formatByteLimit(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024 && mb % 1024 === 0) return `${mb / 1024} GB`;
  return `${Math.round(mb)} MB`;
}

export const PDF_MIME = "application/pdf";
export const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
export const ZIP_MIMES = new Set([
  "application/zip",
  "application/x-zip-compressed",
  "application/x-zip",
]);
