import { LEX_EPISODES_BY_YOUTUBE_ID, type LexEpisodeMeta } from "./lex-qiaomu-data.ts";

export interface ResolvedLexQiaomuInfo {
  isLex: boolean;
  url: string;
  titleZh: string | null;
  summaryZh: string | null;
  hasDeepRead: boolean;
  epNumber: number | null;
}

/**
 * Check if an interview is from the Lex Fridman Podcast, and resolve
 * the direct deep-read link and Chinese metadata from lex.qiaomu.ai.
 */
export function resolveLexQiaomuInfo(interview: {
  channelName?: string | null;
  title?: string | null;
  videoId?: string | null;
  interviewee?: string | null;
}): ResolvedLexQiaomuInfo | null {
  const channel = (interview.channelName || "").toLowerCase();
  const title = interview.title || "";
  const isLex =
    channel.includes("lex fridman") ||
    channel === "lex" ||
    title.toLowerCase().includes("lex fridman") ||
    title.startsWith("#") && channel.includes("lex");

  if (!isLex) {
    return null;
  }

  // 1. Try matching by YouTube Video ID
  const videoId = interview.videoId ? interview.videoId.trim() : "";
  if (videoId && LEX_EPISODES_BY_YOUTUBE_ID[videoId]) {
    const meta: LexEpisodeMeta = LEX_EPISODES_BY_YOUTUBE_ID[videoId]!;
    return {
      isLex: true,
      url: `https://lex.qiaomu.ai/ep/${meta.slug}/`,
      titleZh: meta.titleZh,
      summaryZh: meta.summaryZh,
      hasDeepRead: meta.hasDeepRead,
      epNumber: meta.epNumber,
    };
  }

  // 2. Try matching by Episode Number in title (e.g. "#502", "#494")
  const epMatch = title.match(/#(\d{1,4})/);
  const epNumber = epMatch ? Number.parseInt(epMatch[1]!, 10) : null;
  if (epNumber) {
    return {
      isLex: true,
      url: `https://lex.qiaomu.ai/?q=${epNumber}`,
      titleZh: null,
      summaryZh: null,
      hasDeepRead: true,
      epNumber,
    };
  }

  // 3. Fallback to searching by interviewee or guest
  if (interview.interviewee) {
    return {
      isLex: true,
      url: `https://lex.qiaomu.ai/?q=${encodeURIComponent(interview.interviewee.trim())}`,
      titleZh: null,
      summaryZh: null,
      hasDeepRead: true,
      epNumber: null,
    };
  }

  return {
    isLex: true,
    url: "https://lex.qiaomu.ai/",
    titleZh: null,
    summaryZh: null,
    hasDeepRead: true,
    epNumber: null,
  };
}
