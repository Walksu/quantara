"use client";

import React, { useState } from "react";
import type { SiteItemDetail } from "@aihot/contracts/site";
import { useAudio } from "./AudioContext";
import { useLocale } from "../../i18n/use-locale";

interface Props {
  item: SiteItemDetail;
}

function formatTime(seconds: number): string {
  if (isNaN(seconds) || seconds < 0) return "00:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

export function ArticleAudioPlayer({ item }: Props) {
  const locale = useLocale();
  const isEn = locale === "en";
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    playbackRate,
    playTrack,
    togglePlay,
    seek,
    skip,
    setRate,
  } = useAudio();

  const [generating, setGenerating] = useState(false);
  const [localAudio, setLocalAudio] = useState(item.audio ?? null);

  const isThisArticlePlaying = currentTrack?.id === item.id && isPlaying;
  const isThisArticleActive = currentTrack?.id === item.id;

  // Use global currentTime/duration if this article is active, else fall back to metadata duration
  const activeCurrentTime = isThisArticleActive ? currentTime : 0;
  const activeDuration = isThisArticleActive && duration > 0 ? duration : localAudio?.durationSeconds || 0;
  const progressPercent = activeDuration > 0 ? (activeCurrentTime / activeDuration) * 100 : 0;

  const audioReady = localAudio && localAudio.status === "ready";

  const handlePlayClick = () => {
    if (!audioReady) {
      handleGenerate();
      return;
    }

    if (isThisArticleActive) {
      togglePlay();
    } else {
      playTrack({
        id: item.id,
        title: item.title,
        sourceName: item.source.name,
        audioUrl: localAudio.url || `/api/site/articles/${item.id}/audio.mp3`,
        durationSeconds: localAudio.durationSeconds || 0,
      });
    }
  };

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const res = await fetch(`/api/site/articles/${item.id}/audio/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ voice: "zh-CN-YunxiNeural" }),
      });
      const data = await res.json();
      if (data.ok && data.audio) {
        setLocalAudio(data.audio);
        playTrack({
          id: item.id,
          title: item.title,
          sourceName: item.source.name,
          audioUrl: data.audio.url,
          durationSeconds: data.audio.durationSeconds,
        });
      } else {
        alert(isEn ? ("Synthesis failed: " + (data.detail || "Unknown error")) : ("语音合成失败: " + (data.detail || "未知错误")));
      }
    } catch (err: any) {
      alert(isEn ? ("Network error: " + err.message) : ("网络请求异常: " + err.message));
    } finally {
      setGenerating(false);
    }
  };

  const cycleSpeed = () => {
    const speeds = [1.0, 1.25, 1.5, 2.0, 0.8];
    const currentIndex = speeds.indexOf(playbackRate);
    const nextSpeed = speeds[(currentIndex + 1) % speeds.length];
    setRate(nextSpeed);
  };

  const audioDownloadUrl = localAudio?.url || `/api/site/articles/${item.id}/audio.mp3`;

  return (
    <div className="my-6 rounded-2xl border border-line-strong bg-gradient-to-b from-surface/90 to-surface/60 p-4 shadow-sm backdrop-blur-md transition-all hover:border-ink-4/40 dark:from-zinc-900/90 dark:to-zinc-900/60 dark:border-zinc-800">
      {/* Top Bar: Badges & Voice details */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[12px]">
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-1.5 rounded-full bg-accent/10 px-2.5 py-0.5 font-medium text-accent dark:bg-accent/20">
            <span className="inline-block size-2 animate-pulse rounded-full bg-accent" />
            {isEn ? "Edge-TTS Studio Audio" : "Edge-TTS 广播级有声"}
          </span>
          <span className="text-ink-4 hidden sm:inline">·</span>
          <span className="text-ink-3 hidden sm:inline">{isEn ? "🎙 Voice: Yunxi (Studio Anchor)" : "🎙 主播：云希 (沉稳新闻联播腔)"}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-md border border-line-soft bg-bg/50 px-2 py-0.5 text-[11px] font-medium text-ink-3">
            {isEn ? "Free for all listeners" : "全员无门槛畅听"}
          </span>
          {audioReady && (
            <a
              href={audioDownloadUrl}
              download={`${item.title}.mp3`}
              title={isEn ? "Download MP3 audio (Free)" : "下载 MP3 音频 (全员免费)"}
              className="text-ink-3 hover:text-ink text-[11.5px] transition-colors"
            >
              ⤓ {isEn ? "Download Audio" : "下载音频"}
            </a>
          )}
        </div>
      </div>

      {/* Main Player Row */}
      <div className="flex items-center gap-4">
        {/* Large Play/Pause Button */}
        <button
          type="button"
          onClick={handlePlayClick}
          disabled={generating}
          aria-label={isThisArticlePlaying ? (isEn ? "Pause playback" : "暂停播放") : (isEn ? "Listen to full audio" : "收听全文")}
          className="group relative flex size-12 shrink-0 items-center justify-center rounded-full bg-ink text-bg transition-all hover:scale-105 active:scale-95 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 shadow-md"
        >
          {generating ? (
            <svg className="size-5 animate-spin text-current" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
            </svg>
          ) : isThisArticlePlaying ? (
            <svg className="size-5 fill-current" viewBox="0 0 24 24">
              <rect x="6" y="4" width="4" height="16" rx="1.5" />
              <rect x="14" y="4" width="4" height="16" rx="1.5" />
            </svg>
          ) : (
            <svg className="size-5 translate-x-0.5 fill-current" viewBox="0 0 24 24">
              <path d="M5 3.879a1.5 1.5 0 0 1 2.308-1.272l12.87 7.879a1.5 1.5 0 0 1 0 2.544l-12.87 7.879A1.5 1.5 0 0 1 5 19.63V3.879z" />
            </svg>
          )}
        </button>

        {/* Center: Track title & Scrub bar */}
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <div className="truncate text-[13.5px] font-medium text-ink">
              {audioReady
                ? (isThisArticlePlaying ? (isEn ? "Playing audio brief" : "正在收听有声精选") : (isEn ? "Audio ready" : "有声朗读已就绪"))
                : (isEn ? "Click to synthesize audio" : "点击合成广播级音频")}
            </div>
            {/* Waveform Animation Bars */}
            <div className="flex h-4 items-end gap-1 px-1">
              {[40, 75, 100, 60, 90, 45, 80, 55].map((h, i) => (
                <span
                  key={i}
                  className={`w-0.5 rounded-full bg-accent transition-all duration-300 ${
                    isThisArticlePlaying ? "animate-pulse" : "opacity-30"
                  }`}
                  style={{
                    height: isThisArticlePlaying ? `${Math.max(20, (h * (i % 2 === 0 ? 0.9 : 1.2)) % 100)}%` : "25%",
                    animationDelay: `${i * 120}ms`,
                  }}
                />
              ))}
            </div>
          </div>

          {/* Slider bar */}
          <div className="flex items-center gap-3">
            <span className="mono text-[11px] text-ink-3">
              {formatTime(activeCurrentTime)}
            </span>
            <div className="relative flex-1 py-1">
              <input
                type="range"
                min="0"
                max={activeDuration || 100}
                value={activeCurrentTime}
                onChange={(e) => isThisArticleActive && seek(Number(e.target.value))}
                disabled={!audioReady}
                className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-line-strong accent-accent focus:outline-none disabled:opacity-40"
              />
              <div
                className="pointer-events-none absolute left-0 top-2.5 h-1.5 rounded-lg bg-accent/70"
                style={{ width: `${Math.min(100, progressPercent)}%` }}
              />
            </div>
            <span className="mono text-[11px] text-ink-4">
              {formatTime(activeDuration)}
            </span>
          </div>
        </div>

        {/* Right side controls: -15s, +15s, Speed */}
        <div className="hidden items-center gap-1.5 sm:flex">
          <button
            type="button"
            onClick={() => skip(-15)}
            disabled={!isThisArticleActive}
            title={isEn ? "Rewind 15s" : "快退 15 秒"}
            className="flex size-8 items-center justify-center rounded-full text-ink-3 transition-colors hover:bg-bg/60 hover:text-ink disabled:opacity-30"
          >
            <span className="text-[12px] font-semibold">↺15</span>
          </button>
          <button
            type="button"
            onClick={() => skip(15)}
            disabled={!isThisArticleActive}
            title={isEn ? "Fast forward 15s" : "快进 15 秒"}
            className="flex size-8 items-center justify-center rounded-full text-ink-3 transition-colors hover:bg-bg/60 hover:text-ink disabled:opacity-30"
          >
            <span className="text-[12px] font-semibold">↻15</span>
          </button>
          <button
            type="button"
            onClick={cycleSpeed}
            title={isEn ? "Change playback speed" : "切换播放倍速"}
            className="rounded-full border border-line-soft bg-surface px-2.5 py-1 text-[11.5px] font-semibold text-ink-2 shadow-xs transition-colors hover:border-ink-4 hover:text-ink"
          >
            {playbackRate}x
          </button>
        </div>
      </div>
    </div>
  );
}
