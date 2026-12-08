// Picks one still from media already stored on the article. The list shows that address through the
// image proxy. It does not fetch the source page again, and it does not keep the image bytes.

export interface ThumbCandidate {
  /** Remote address to proxy. For a video this is its poster, not the video file. */
  url: string;
  alt: string | null;
}

interface RawMedia {
  kind?: unknown;
  url?: unknown;
  width?: unknown;
  height?: unknown;
  alt?: unknown;
  poster?: unknown;
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** True when this address is an obvious icon, spacer, or tracker rather than a content picture. */
export function isListableImage(url: string, width: number | null, height: number | null): boolean {
  if (!/^https?:\/\//i.test(url)) return false;
  const path = (url.split("?")[0] ?? "").toLowerCase();
  const whole = url.toLowerCase();
  if (/\.svg$/.test(path)) return false;
  if (/\/logo\.(svg|png|jpe?g|gif|webp|ico)$/.test(path)) return false;
  if (/\/(favicon|apple-touch-icon|sprite|spacer|pixel|badge|emoji)([-_.]|$)/.test(path)) return false;
  if (/(pixel|spacer|1x1|blank|transparent)\.(gif|png|jpe?g|webp)$/.test(path)) return false;
  if (/(doubleclick|google-analytics|googletagmanager|scorecardresearch|quantserve|facebook\.com\/tr|\/beacon\b)/.test(whole)) return false;
  const short = (n: number | null) => n !== null && n > 0 && n <= 48;
  if (short(width) || short(height)) return false;
  return true;
}

/** The first content picture in stored media, in the order it was collected. */
export function listThumbCandidate(media: unknown): ThumbCandidate | null {
  if (!Array.isArray(media)) return null;
  for (const entry of media) {
    if (!entry || typeof entry !== "object") continue;
    const raw = entry as RawMedia;
    const alt = typeof raw.alt === "string" && raw.alt.trim() ? raw.alt.trim() : null;
    if (raw.kind === "video") {
      const poster = typeof raw.poster === "string" ? raw.poster : "";
      if (isListableImage(poster, asNumber(raw.width), asNumber(raw.height))) return { url: poster, alt };
      continue;
    }
    const url = typeof raw.url === "string" ? raw.url : "";
    if (isListableImage(url, asNumber(raw.width), asNumber(raw.height))) return { url, alt };
  }
  return null;
}
