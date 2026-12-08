"use client";

import React from "react";
import { Link } from "react-router";
import { IconClose } from "../icons";
import { useLocalize } from "../../i18n/use-locale";
import { useAudio } from "./AudioContext";

function formatTime(seconds: number): string {
  if (isNaN(seconds) || seconds < 0) return "00:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

export function GlobalAudioBar() {
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    playbackRate,
    isMiniPlayerVisible,
    playlist,
    playlistIndex,
    togglePlay,
    seek,
    skip,
    setRate,
    playNext,
    closeMiniPlayer,
  } = useAudio();
  const l = useLocalize();

  if (!isMiniPlayerVisible || !currentTrack) return null;

  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;

  const cycleSpeed = () => {
    const speeds = [1.0, 1.25, 1.5, 2.0, 0.8];
    const currentIndex = speeds.indexOf(playbackRate);
    const nextSpeed = speeds[(currentIndex + 1) % speeds.length];
    setRate(nextSpeed);
  };

  const hasNext = playlist.length > 0 && playlistIndex + 1 < playlist.length;

  return (
    <aside
      aria-label="全局常驻播放器"
      className="fixed inset-x-0 z-30 border-t border-line bg-surface/95 shadow-[0_-8px_24px_rgba(28,30,34,0.06)] backdrop-blur-xl bottom-[calc(54px+env(safe-area-inset-bottom))] lg:bottom-0 lg:pb-[env(safe-area-inset-bottom)]"
    >
      <div className="relative h-3">
        <div className="pointer-events-none absolute inset-x-0 top-1.5 h-0.5 bg-line-strong">
          <div className="h-full bg-accent" style={{ width: `${Math.min(100, progressPercent)}%` }} />
        </div>
        <input
          type="range"
          min="0"
          max={duration || 100}
          value={currentTime}
          onChange={(e) => seek(Number(e.target.value))}
          aria-label="播放进度"
          className="absolute inset-0 h-3 w-full cursor-pointer appearance-none bg-transparent opacity-0"
        />
      </div>
      <div className="mx-auto flex h-12 max-w-6xl items-center gap-2 px-3 sm:gap-3 sm:px-4">
        <button
          type="button"
          onClick={togglePlay}
          aria-label={isPlaying ? "暂停" : "播放"}
          className="flex size-9 shrink-0 items-center justify-center rounded-full bg-ink text-bg shadow-xs active:scale-95"
        >
          {isPlaying ? (
            <svg className="size-4 fill-current" viewBox="0 0 24 24">
              <rect x="6" y="4" width="4" height="16" rx="1.5" />
              <rect x="14" y="4" width="4" height="16" rx="1.5" />
            </svg>
          ) : (
            <svg className="size-4 translate-x-0.5 fill-current" viewBox="0 0 24 24">
              <path d="M5 3.879a1.5 1.5 0 0 1 2.308-1.272l12.87 7.879a1.5 1.5 0 0 1 0 2.544l-12.87 7.879A1.5 1.5 0 0 1 5 19.63V3.879z" />
            </svg>
          )}
        </button>
        <div className="min-w-0 flex-1">
          <Link
            to={l(`/items/${currentTrack.id}`)}
            className="block truncate text-[13px] font-semibold text-ink hover:text-accent"
          >
            {currentTrack.title}
          </Link>
          <p className="truncate text-[11px] text-ink-3">
            {currentTrack.sourceName || "量子基态精选"}
            <span> · {formatTime(currentTime)}/{formatTime(duration)}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={() => skip(-15)}
          title="快退 15 秒"
          className="hidden shrink-0 px-1 text-[12px] font-semibold text-ink-3 hover:text-ink sm:inline"
        >
          ↺15
        </button>
        <button
          type="button"
          onClick={() => skip(15)}
          title="快进 15 秒"
          className="hidden shrink-0 px-1 text-[12px] font-semibold text-ink-3 hover:text-ink sm:inline"
        >
          ↻15
        </button>
        {hasNext && (
          <button
            type="button"
            onClick={playNext}
            title="播放下一首"
            className="hidden shrink-0 px-1 text-[12px] text-ink-3 hover:text-ink sm:inline"
          >
            ⏭
          </button>
        )}
        <button
          type="button"
          onClick={cycleSpeed}
          title="切换倍速"
          className="shrink-0 rounded-full border border-line-soft bg-surface px-2 py-1 text-[11px] font-semibold text-ink-2 hover:border-ink-4"
        >
          {playbackRate}x
        </button>
        <button
          type="button"
          onClick={closeMiniPlayer}
          title="关闭播放器"
          aria-label="关闭播放器"
          className="grid size-9 shrink-0 place-items-center rounded-full text-ink-3 hover:bg-bg-sunk hover:text-ink"
        >
          <IconClose size={16} />
        </button>
      </div>
    </aside>
  );
}
