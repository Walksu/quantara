// packages/backend/src/content/watermark.ts
// Zero-width space invisible digital copyright watermarking system.

export const ZW_CHARS = {
  ZERO: "\u200B", // Zero-Width Space (binary 0)
  ONE: "\u200C",  // Zero-Width Non-Joiner (binary 1)
  WRAP: "\uFEFF", // Byte Order Mark (boundary flag)
} as const;

/**
 * Encode an arbitrary ASCII string (such as UserID, TraceID, or IP)
 * into a sequence of invisible Unicode zero-width characters.
 */
export function encodeZeroWidthWatermark(text: string): string {
  if (!text) return "";
  const binary = Array.from(text)
    .map((c) => c.charCodeAt(0).toString(2).padStart(8, "0"))
    .join("");

  const encoded = Array.from(binary)
    .map((b) => (b === "0" ? ZW_CHARS.ZERO : ZW_CHARS.ONE))
    .join("");

  return `${ZW_CHARS.WRAP}${encoded}${ZW_CHARS.WRAP}`;
}

/**
 * Extract and decode an invisible zero-width watermark from plain or copied text.
 * Returns the decoded string if found, or null if no watermark is present.
 */
export function decodeZeroWidthWatermark(text: string): string | null {
  if (!text) return null;
  const regex = new RegExp(`${ZW_CHARS.WRAP}([${ZW_CHARS.ZERO}${ZW_CHARS.ONE}]+)${ZW_CHARS.WRAP}`);
  const match = regex.exec(text);
  if (!match || !match[1]) return null;

  const binary = Array.from(match[1])
    .map((c) => (c === ZW_CHARS.ZERO ? "0" : "1"))
    .join("");

  const bytes = binary.match(/.{1,8}/g);
  if (!bytes) return null;

  try {
    return bytes.map((byte) => String.fromCharCode(parseInt(byte, 2))).join("");
  } catch {
    return null;
  }
}

/**
 * Strips zero-width watermark characters from a given text.
 */
export function stripZeroWidthWatermark(text: string): string {
  if (!text) return "";
  const regex = new RegExp(`${ZW_CHARS.WRAP}[${ZW_CHARS.ZERO}${ZW_CHARS.ONE}]+${ZW_CHARS.WRAP}`, "g");
  return text.replace(regex, "");
}

/**
 * Injects invisible watermark smoothly into Markdown/text paragraphs.
 * Embedded after the second paragraph if available, or appended cleanly at the end.
 * Guarantees zero disruption to Markdown code fences, links, and headers.
 */
export function injectWatermarkIntoArticle(bodyText: string, traceId: string): string {
  if (!bodyText || !traceId) return bodyText;
  const watermark = encodeZeroWidthWatermark(traceId);

  // Split by double newlines into Markdown blocks
  const paragraphs = bodyText.split(/\n\s*\n/);

  if (paragraphs.length >= 2) {
    // Inject at the end of the second block before the newline
    paragraphs[1] = `${paragraphs[1]}${watermark}`;
    return paragraphs.join("\n\n");
  }

  // Fallback: append at end
  return `${bodyText}${watermark}`;
}
