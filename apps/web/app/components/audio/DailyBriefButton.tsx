"use client";

import React from "react";
import { useAudio } from "./AudioContext";
import { useT } from "../../i18n/use-locale";

export function DailyBriefButton({ className = "" }: { className?: string }) {
  const tr = useT();
  const { playDailyBrief, isPlaying, currentTrack, isLoading } = useAudio();

  return (
    <button
      type="button"
      onClick={playDailyBrief}
      disabled={isLoading}
      title={tr("audio.playTitle")}
      className={`inline-flex items-center gap-2 rounded-full border border-line-strong bg-surface/90 px-3.5 py-1.5 text-[12.5px] font-semibold text-ink shadow-xs transition-all hover:border-accent hover:text-accent hover:shadow-sm active:scale-95 disabled:opacity-50 dark:bg-zinc-900/80 ${className}`}
    >
      <span className="flex size-4 items-center justify-center rounded-full bg-accent text-[9px] text-white">
        ▶
      </span>
      <span>{tr("audio.play")}</span>
      <span className="hidden sm:inline rounded-full bg-accent/10 px-1.5 py-0.2 text-[10px] text-accent">
        Edge-TTS
      </span>
    </button>
  );
}
