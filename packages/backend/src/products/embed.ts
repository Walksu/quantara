import type { VideoPlatform } from "@aihot/contracts/products";

export interface ParsedVideo {
  platform: VideoPlatform;
  videoId: string;
  embedUrl: string;
}

/**
 * Automatically parses Bilibili or YouTube URLs / IDs into standard embed player URLs.
 */
export function parseVideoUrl(input: string): ParsedVideo | null {
  if (!input || typeof input !== "string") return null;
  const trimmed = input.trim();

  // 1. Bilibili BV or URL
  // e.g. BV17x411c7Xp or https://www.bilibili.com/video/BV17x411c7Xp/...
  const biliMatch = trimmed.match(/(BV[a-zA-Z0-9]{10})/i);
  if (biliMatch) {
    const bvid = biliMatch[1];
    return {
      platform: "bilibili",
      videoId: bvid,
      embedUrl: `//player.bilibili.com/player.html?bvid=${encodeURIComponent(bvid)}&page=1&high_quality=1&danmaku=0`,
    };
  }

  // 2. YouTube ID or URL
  // e.g. https://www.youtube.com/watch?v=dQw4w9WgXcQ or https://youtu.be/dQw4w9WgXcQ
  const ytMatch = trimmed.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|v\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/i);
  if (ytMatch) {
    const ytid = ytMatch[1];
    return {
      platform: "youtube",
      videoId: ytid,
      embedUrl: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(ytid)}?rel=0`,
    };
  }

  // 3. Already an embed URL or other iframe src
  if (trimmed.startsWith("//") || trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return {
      platform: "other",
      videoId: "",
      embedUrl: trimmed,
    };
  }

  return null;
}
