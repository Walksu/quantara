"use client";

import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from "react";
import type { DailyBriefResponse } from "@aihot/contracts/site";

export interface TrackMeta {
  id: string;
  title: string;
  sourceName?: string;
  audioUrl: string;
  durationSeconds: number;
}

interface AudioContextValue {
  currentTrack: TrackMeta | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  playbackRate: number;
  playlist: TrackMeta[];
  playlistIndex: number;
  isMiniPlayerVisible: boolean;
  isLoading: boolean;
  // Controls
  playTrack: (track: TrackMeta, playlist?: TrackMeta[]) => void;
  togglePlay: () => void;
  pause: () => void;
  resume: () => void;
  seek: (seconds: number) => void;
  skip: (deltaSeconds: number) => void;
  setRate: (rate: number) => void;
  playNext: () => void;
  playPrevious: () => void;
  closeMiniPlayer: () => void;
  playDailyBrief: () => Promise<void>;
}

const AudioContext = createContext<AudioContextValue | null>(null);

export function AudioProvider({ children }: { children: React.ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [currentTrack, setCurrentTrack] = useState<TrackMeta | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1.0);
  const [playlist, setPlaylist] = useState<TrackMeta[]>([]);
  const [playlistIndex, setPlaylistIndex] = useState(0);
  const [isMiniPlayerVisible, setIsMiniPlayerVisible] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // Initialize HTMLAudioElement singleton
  useEffect(() => {
    if (typeof window === "undefined") return;

    const audio = new Audio();
    audio.preload = "auto";
    audioRef.current = audio;

    const onTimeUpdate = () => {
      setCurrentTime(audio.currentTime);
    };

    const onDurationChange = () => {
      if (audio.duration && !isNaN(audio.duration) && isFinite(audio.duration)) {
        setDuration(audio.duration);
      }
    };

    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onWaiting = () => setIsLoading(true);
    const onPlaying = () => setIsLoading(false);

    const onEnded = () => {
      setIsPlaying(false);
      // Auto-advance to next track in playlist
      setPlaylist((prevPlaylist) => {
        setPlaylistIndex((prevIndex) => {
          if (prevPlaylist.length > 0 && prevIndex + 1 < prevPlaylist.length) {
            const nextTrack = prevPlaylist[prevIndex + 1];
            setCurrentTrack(nextTrack);
            audio.src = nextTrack.audioUrl;
            audio.playbackRate = playbackRate;
            audio.play().catch(() => {});
            return prevIndex + 1;
          }
          return prevIndex;
        });
        return prevPlaylist;
      });
    };

    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("durationchange", onDurationChange);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("waiting", onWaiting);
    audio.addEventListener("playing", onPlaying);
    audio.addEventListener("ended", onEnded);

    return () => {
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("durationchange", onDurationChange);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("waiting", onWaiting);
      audio.removeEventListener("playing", onPlaying);
      audio.removeEventListener("ended", onEnded);
      audio.pause();
      audio.src = "";
    };
  }, []);

  const playTrack = useCallback((track: TrackMeta, customPlaylist?: TrackMeta[]) => {
    const audio = audioRef.current;
    if (!audio) return;

    setCurrentTrack(track);
    setCurrentTime(0);
    setDuration(track.durationSeconds || 0);
    setIsMiniPlayerVisible(true);
    setIsLoading(true);

    if (customPlaylist && customPlaylist.length > 0) {
      setPlaylist(customPlaylist);
      const idx = customPlaylist.findIndex((t) => t.id === track.id);
      setPlaylistIndex(idx >= 0 ? idx : 0);
    } else {
      setPlaylist([track]);
      setPlaylistIndex(0);
    }

    audio.src = track.audioUrl;
    audio.playbackRate = playbackRate;
    audio.play().catch((err) => {
      console.warn("Auto-play error:", err);
      setIsLoading(false);
    });
  }, [playbackRate]);

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;

    if (isPlaying) {
      audio.pause();
    } else {
      audio.play().catch(console.warn);
    }
  }, [isPlaying, currentTrack]);

  const pause = useCallback(() => {
    audioRef.current?.pause();
  }, []);

  const resume = useCallback(() => {
    audioRef.current?.play().catch(console.warn);
  }, []);

  const seek = useCallback((seconds: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = Math.max(0, Math.min(seconds, audio.duration || seconds));
    setCurrentTime(audio.currentTime);
  }, []);

  const skip = useCallback((deltaSeconds: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    const target = audio.currentTime + deltaSeconds;
    audio.currentTime = Math.max(0, Math.min(target, audio.duration || target));
    setCurrentTime(audio.currentTime);
  }, []);

  const setRate = useCallback((rate: number) => {
    const audio = audioRef.current;
    if (audio) {
      audio.playbackRate = rate;
    }
    setPlaybackRate(rate);
  }, []);

  const playNext = useCallback(() => {
    if (playlist.length > 0 && playlistIndex + 1 < playlist.length) {
      const nextTrack = playlist[playlistIndex + 1];
      playTrack(nextTrack, playlist);
    }
  }, [playlist, playlistIndex, playTrack]);

  const playPrevious = useCallback(() => {
    if (playlist.length > 0 && playlistIndex - 1 >= 0) {
      const prevTrack = playlist[playlistIndex - 1];
      playTrack(prevTrack, playlist);
    }
  }, [playlist, playlistIndex, playTrack]);

  const closeMiniPlayer = useCallback(() => {
    audioRef.current?.pause();
    setIsPlaying(false);
    setIsMiniPlayerVisible(false);
  }, []);

  const playDailyBrief = useCallback(async () => {
    try {
      setIsLoading(true);
      const res = await fetch("/api/site/audio/daily-brief");
      if (!res.ok) throw new Error("获取今日连播列表失败");
      const data: DailyBriefResponse = await res.json();
      if (!data.items || data.items.length === 0) {
        alert("今日暂无已生成的有声精选");
        return;
      }
      const tracks: TrackMeta[] = data.items.map((item) => ({
        id: item.id,
        title: item.title,
        sourceName: item.sourceName,
        audioUrl: item.audioUrl,
        durationSeconds: item.durationSeconds,
      }));
      playTrack(tracks[0], tracks);
    } catch (err: any) {
      console.error("Daily brief error:", err);
      alert("播放今日晨报失败: " + err.message);
    } finally {
      setIsLoading(false);
    }
  }, [playTrack]);

  return (
    <AudioContext.Provider
      value={{
        currentTrack,
        isPlaying,
        currentTime,
        duration,
        playbackRate,
        playlist,
        playlistIndex,
        isMiniPlayerVisible,
        isLoading,
        playTrack,
        togglePlay,
        pause,
        resume,
        seek,
        skip,
        setRate,
        playNext,
        playPrevious,
        closeMiniPlayer,
        playDailyBrief,
      }}
    >
      {children}
    </AudioContext.Provider>
  );
}

export function useAudio() {
  const ctx = useContext(AudioContext);
  if (!ctx) {
    return {
      currentTrack: null,
      isPlaying: false,
      currentTime: 0,
      duration: 0,
      playbackRate: 1.0,
      playlist: [],
      playlistIndex: 0,
      isMiniPlayerVisible: false,
      isLoading: false,
      playTrack: () => {},
      togglePlay: () => {},
      pause: () => {},
      resume: () => {},
      seek: () => {},
      skip: () => {},
      setRate: () => {},
      playNext: () => {},
      playPrevious: () => {},
      closeMiniPlayer: () => {},
      playDailyBrief: async () => {},
    };
  }
  return ctx;
}
