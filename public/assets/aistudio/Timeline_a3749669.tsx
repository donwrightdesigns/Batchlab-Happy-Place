import React, { useState, useEffect, useRef } from "react";
import { Track, Clip, Asset } from "../types";
import {
  Play,
  Pause,
  RotateCcw,
  Copy,
  Trash2,
  ArrowLeftRight,
  HelpCircle,
  Film,
  Image as ImageIcon,
  Music,
  Sparkles,
  Scissors,
  Plus,
  Clock,
  Layers
} from "lucide-react";

interface TimelineProps {
  tracks: Track[];
  onUpdateTracks: (newTracks: Track[]) => void;
  onSelectClip: (clip: Clip | null) => void;
  selectedClip: Clip | null;
  currentTime: number;
  maxTime: number;
  onPlayheadMove: (time: number) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  assets: Asset[];
  onOpenAssetBin?: (trackType?: "video" | "image" | "audio") => void;
}

export default function Timeline({
  tracks,
  onUpdateTracks,
  onSelectClip,
  selectedClip,
  currentTime,
  maxTime,
  onPlayheadMove,
  isPlaying,
  onTogglePlay,
  assets,
  onOpenAssetBin
}: TimelineProps) {
  const [zoom, setZoom] = useState<number>(1);
  const [isScrubbing, setIsScrubbing] = useState<boolean>(false);
  const canvasRef = useRef<HTMLDivElement>(null);

  const formatTime = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const remaining = Math.floor(secs % 60);
    const ms = Math.floor((secs % 1) * 10);
    return `${mins.toString().padStart(2, "0")}:${remaining.toString().padStart(2, "0")}.${ms}`;
  };

  const calculateTimeFromEvent = (e: React.MouseEvent<HTMLDivElement> | MouseEvent) => {
    if (!canvasRef.current) return currentTime;
    const rect = canvasRef.current.getBoundingClientRect();
    const clickX = e.clientX - rect.left - 130; // offset track headers
    if (clickX >= 0) {
      const availableWidth = rect.width - 130;
      return Math.min(maxTime, Math.max(0, (clickX / availableWidth) * maxTime));
    }
    return 0;
  };

  const handleMouseDownCanvas = (e: React.MouseEvent<HTMLDivElement>) => {
    setIsScrubbing(true);
    const newTime = calculateTimeFromEvent(e);
    onPlayheadMove(newTime);
  };

  useEffect(() => {
    const handleMouseMoveWindow = (e: MouseEvent) => {
      if (isScrubbing) {
        const newTime = calculateTimeFromEvent(e);
        onPlayheadMove(newTime);
      }
    };

    const handleMouseUpWindow = () => {
      if (isScrubbing) {
        setIsScrubbing(false);
      }
    };

    if (isScrubbing) {
      window.addEventListener("mousemove", handleMouseMoveWindow);
      window.addEventListener("mouseup", handleMouseUpWindow);
    }

    return () => {
      window.removeEventListener("mousemove", handleMouseMoveWindow);
      window.removeEventListener("mouseup", handleMouseUpWindow);
    };
  }, [isScrubbing, maxTime, onPlayheadMove]);

  // Razor Cut / Split Clip at current playhead
  const handleSplitClip = () => {
    let targetClip = selectedClip;
    let targetTrack = tracks.find((t) => t.clips.some((c) => c.id === targetClip?.id));

    // If no clip selected or playhead outside selection, find clip under playhead
    if (!targetClip || currentTime <= targetClip.startTime || currentTime >= targetClip.startTime + targetClip.duration) {
      for (const t of tracks) {
        const found = t.clips.find(
          (c) => c.startTime < currentTime && currentTime < c.startTime + c.duration
        );
        if (found) {
          targetClip = found;
          targetTrack = t;
          break;
        }
      }
    }

    if (!targetClip || !targetTrack) return;

    const splitOffset = currentTime - targetClip.startTime;
    if (splitOffset < 0.2 || splitOffset > targetClip.duration - 0.2) return; // avoid slivers

    const part1: Clip = {
      ...targetClip,
      duration: Number(splitOffset.toFixed(2)),
      name: `${targetClip.name.replace(/ \(Part \d+\)/, "")} (Part 1)`
    };

    const part2: Clip = {
      ...targetClip,
      id: `clip-split-${Date.now()}`,
      startTime: Number(currentTime.toFixed(2)),
      duration: Number((targetClip.duration - splitOffset).toFixed(2)),
      name: `${targetClip.name.replace(/ \(Part \d+\)/, "")} (Part 2)`
    };

    const newTracks = tracks.map((t) => {
      if (t.id === targetTrack!.id) {
        return {
          ...t,
          clips: t.clips.flatMap((c) => (c.id === targetClip!.id ? [part1, part2] : [c]))
        };
      }
      return t;
    });

    onUpdateTracks(newTracks);
    onSelectClip(part2);
  };

  // Keyboard shortcut listener for 'S' to Split
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isInput = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      if (isInput) return;

      if (e.key === "s" || e.key === "S") {
        e.preventDefault();
        handleSplitClip();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [currentTime, selectedClip, tracks]);

  const handleDuplicateClip = (trackId: string, clip: Clip) => {
    const newTracks = tracks.map((t) => {
      if (t.id === trackId) {
        const newClip: Clip = {
          ...clip,
          id: `${clip.id}-dup-${Date.now()}`,
          name: `${clip.name} (Copy)`,
          startTime: Math.min(maxTime - clip.duration, clip.startTime + clip.duration)
        };
        return {
          ...t,
          clips: [...t.clips, newClip]
        };
      }
      return t;
    });
    onUpdateTracks(newTracks);
  };

  const handleReverseClip = (trackId: string, clip: Clip) => {
    const newTracks = tracks.map((t) => {
      if (t.id === trackId) {
        return {
          ...t,
          clips: t.clips.map((c) => {
            if (c.id === clip.id) {
              return {
                ...c,
                name: c.name.includes("🔀 Reversed") ? c.name.replace("🔀 Reversed", "").trim() : `${c.name} 🔀 Reversed`
              };
            }
            return c;
          })
        };
      }
      return t;
    });
    onUpdateTracks(newTracks);
  };

  const handleDeleteClip = (trackId: string, clipId: string) => {
    const newTracks = tracks.map((t) => {
      if (t.id === trackId) {
        return {
          ...t,
          clips: t.clips.filter((c) => c.id !== clipId)
        };
      }
      return t;
    });
    if (selectedClip?.id === clipId) {
      onSelectClip(null);
    }
    onUpdateTracks(newTracks);
  };

  const handleShiftClip = (trackId: string, clipId: string, offset: number) => {
    const newTracks = tracks.map((t) => {
      if (t.id === trackId) {
        return {
          ...t,
          clips: t.clips.map((c) => {
            if (c.id === clipId) {
              const newStart = Math.max(0, Math.min(maxTime - c.duration, c.startTime + offset));
              return { ...c, startTime: Number(newStart.toFixed(2)) };
            }
            return c;
          })
        };
      }
      return t;
    });
    onUpdateTracks(newTracks);
  };

  const handleTrimClip = (trackId: string, clipId: string, delta: number) => {
    const newTracks = tracks.map((t) => {
      if (t.id === trackId) {
        return {
          ...t,
          clips: t.clips.map((c) => {
            if (c.id === clipId) {
              const newDuration = Math.max(0.5, Math.min(maxTime - c.startTime, c.duration + delta));
              return { ...c, duration: Number(newDuration.toFixed(2)) };
            }
            return c;
          })
        };
      }
      return t;
    });
    onUpdateTracks(newTracks);
  };

  const getTrackIcon = (type: string) => {
    switch (type) {
      case "video":
        return <Film className="w-3.5 h-3.5 text-sky-400" />;
      case "image":
        return <ImageIcon className="w-3.5 h-3.5 text-emerald-400" />;
      case "audio":
        return <Music className="w-3.5 h-3.5 text-amber-400" />;
      default:
        return <Sparkles className="w-3.5 h-3.5 text-cyan-400" />;
    }
  };

  return (
    <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-3 flex flex-col gap-2.5 h-full overflow-hidden" id="timeline-component-container">
      
      {/* Playback & Editing Transport Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-neutral-950/70 px-3 py-2 rounded-lg border border-neutral-800/80 shrink-0" id="playback-controls-panel">
        
        {/* Left: Play, Rewind, Razor Split, Timecode */}
        <div className="flex items-center gap-2">
          <button
            onClick={onTogglePlay}
            className={`p-2 rounded-lg text-white font-medium transition-all flex items-center justify-center ${
              isPlaying
                ? "bg-emerald-600 hover:bg-emerald-500 shadow-md shadow-emerald-950/50"
                : "bg-cyan-600 hover:bg-cyan-500 shadow-md shadow-cyan-950/50"
            }`}
            title="Play / Pause (Space)"
            id="btn-play-pause-timeline"
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 fill-white" />
            ) : (
              <Play className="w-4 h-4 fill-white translate-x-0.5" />
            )}
          </button>

          <button
            onClick={() => onPlayheadMove(0)}
            className="p-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 rounded-lg transition-colors"
            title="Rewind to start"
            id="btn-rewind-timeline"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          {/* Razor Cut / Split Tool */}
          <button
            onClick={handleSplitClip}
            className="px-2.5 py-1.5 bg-neutral-800 hover:bg-cyan-950 hover:text-cyan-300 border border-neutral-700 hover:border-cyan-600/60 text-neutral-300 rounded-lg transition-all flex items-center gap-1.5 text-xs font-mono"
            title="Razor Cut clip at playhead (Hotkey: S)"
            id="btn-split-at-playhead"
          >
            <Scissors className="w-3.5 h-3.5 text-cyan-400" />
            <span className="hidden sm:inline">Split (S)</span>
          </button>

          {/* Step Back / Step Forward buttons */}
          <div className="flex items-center bg-neutral-900 border border-neutral-800 rounded-lg">
            <button
              onClick={() => onPlayheadMove(Math.max(0, currentTime - 0.5))}
              className="px-2 py-1 hover:bg-neutral-800 text-neutral-400 hover:text-neutral-200 text-xs font-mono"
              title="Step back 0.5s"
            >
              -0.5s
            </button>
            <button
              onClick={() => onPlayheadMove(Math.min(maxTime, currentTime + 0.5))}
              className="px-2 py-1 hover:bg-neutral-800 text-neutral-400 hover:text-neutral-200 text-xs font-mono border-l border-neutral-800"
              title="Step forward 0.5s"
            >
              +0.5s
            </button>
          </div>

          <div className="flex flex-col font-mono ml-2" id="playback-timer">
            <span className="text-xs text-neutral-100 font-bold tracking-wider">{formatTime(currentTime)}</span>
            <span className="text-[9px] text-neutral-500 tracking-wider uppercase">Playhead / {formatTime(maxTime)}</span>
          </div>
        </div>

        {/* Right: Quick Ingest, Zoom Slider, Track Layer Guide */}
        <div className="flex items-center gap-3">
          {onOpenAssetBin && (
            <button
              onClick={() => onOpenAssetBin()}
              className="px-2.5 py-1 bg-cyan-600/15 hover:bg-cyan-600/25 border border-cyan-500/30 text-cyan-400 rounded-lg text-xs font-mono flex items-center gap-1 transition-colors"
              title="Add Media to sequence"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Media</span>
            </button>
          )}

          <div className="flex items-center gap-2">
            <span className="text-[10px] text-neutral-500 font-mono">Zoom</span>
            <input
              type="range"
              min="0.5"
              max="2"
              step="0.1"
              value={zoom}
              onChange={(e) => setZoom(parseFloat(e.target.value))}
              className="w-16 accent-cyan-500 h-1 bg-neutral-800 rounded-lg appearance-none cursor-pointer"
              id="timeline-zoom-slider"
            />
          </div>

          <div className="hidden lg:flex items-center gap-2.5 text-[10px] text-neutral-400 font-mono bg-neutral-900 px-2 py-0.5 rounded border border-neutral-800">
            <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-sky-500"></span>V1 Video</span>
            <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>G1 Graphics</span>
            <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>A1 Audio</span>
          </div>
        </div>
      </div>

      {/* Editor Main Canvas */}
      <div
        ref={canvasRef}
        className="relative flex-1 bg-neutral-950/80 rounded-xl border border-neutral-800/80 overflow-x-auto min-h-[160px] flex flex-col select-none"
        onMouseDown={handleMouseDownCanvas}
        style={{ cursor: "col-resize" }}
        id="timeline-canvas-container"
      >
        {/* Playhead line overlay */}
        <div
          className="absolute top-0 bottom-0 w-0.5 bg-red-500 z-30 pointer-events-none"
          style={{
            left: `calc(130px + (${currentTime} / ${maxTime}) * (100% - 130px))`
          }}
          id="timeline-playhead-line"
        >
          <div className="w-3 h-3 bg-red-500 absolute -top-1 -left-1.25 rotate-45 border-r border-b border-red-400 shadow shadow-red-950"></div>
        </div>

        {/* Timing ticks ruler */}
        <div className="h-6 border-b border-neutral-800/60 flex text-[9px] font-mono text-neutral-500 select-none shrink-0" id="timeline-ruler">
          <div className="w-[130px] shrink-0 border-r border-neutral-800/80 bg-neutral-900/60 px-3 flex items-center justify-between text-[10px] text-neutral-400 font-bold uppercase tracking-wider">
            <span>Layers</span>
            <Layers className="w-3 h-3 text-neutral-500" />
          </div>
          <div className="flex-1 relative" id="timeline-ruler-ticks">
            {Array.from({ length: Math.ceil(maxTime) + 1 }).map((_, idx) => (
              <div
                key={idx}
                className="absolute top-0 bottom-0 border-l border-neutral-800/60 pt-1 pl-1"
                style={{
                  left: `calc((${idx} / ${maxTime}) * 100%)`
                }}
              >
                {idx}s
              </div>
            ))}
          </div>
        </div>

        {/* Layer Tracks */}
        <div className="divide-y divide-neutral-800/40 flex-1 flex flex-col justify-around" id="timeline-tracks-list">
          {tracks.map((track) => (
            <div key={track.id} className="flex h-11 relative group" id={`track-row-${track.id}`}>
              {/* Track Header Details */}
              <div className="w-[130px] shrink-0 border-r border-neutral-800 bg-neutral-900/40 px-3 flex items-center justify-between z-10">
                <div className="flex items-center gap-1.5 overflow-hidden">
                  {getTrackIcon(track.type)}
                  <span className="text-[11px] font-semibold text-neutral-300 font-mono tracking-wide truncate">{track.name}</span>
                </div>
                {onOpenAssetBin && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenAssetBin(track.type === "image" ? "image" : track.type === "audio" ? "audio" : "video");
                    }}
                    className="p-1 hover:bg-neutral-800 text-neutral-500 hover:text-cyan-400 rounded transition-colors"
                    title={`Add media to ${track.name}`}
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                )}
              </div>

              {/* Track Canvas & Clips Row */}
              <div className="flex-1 relative bg-neutral-950/20" id={`track-canvas-${track.id}`}>
                {track.clips.map((clip) => {
                  const isSelected = selectedClip?.id === clip.id;
                  const isUnderPlayhead = clip.startTime <= currentTime && currentTime < clip.startTime + clip.duration;
                  const leftPercentage = (clip.startTime / maxTime) * 100;
                  const widthPercentage = (clip.duration / maxTime) * 100;

                  return (
                    <div
                      key={clip.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectClip(clip);
                        onPlayheadMove(clip.startTime);
                      }}
                      className={`absolute top-1 bottom-1 rounded-md px-2 flex items-center justify-between border cursor-pointer select-none transition-all group/clip shadow-sm ${clip.colorClass} ${
                        isSelected
                          ? "ring-2 ring-cyan-400 border-white z-20 shadow-cyan-950/60"
                          : isUnderPlayhead
                          ? "border-cyan-300/80 shadow-md ring-1 ring-cyan-500/40"
                          : "border-white/10 hover:border-white/30"
                      }`}
                      style={{
                        left: `${leftPercentage}%`,
                        width: `${widthPercentage}%`
                      }}
                      id={`clip-${clip.id}`}
                    >
                      <div className="flex items-center gap-1 overflow-hidden">
                        <span className="text-[10px] font-bold text-neutral-100 truncate font-mono">
                          {clip.name}
                        </span>
                        <span className="text-[9px] text-white/70 font-mono shrink-0">
                          ({clip.duration}s)
                        </span>
                      </div>

                      {/* Quick clip controls on hover */}
                      <div className="flex items-center gap-0.5 opacity-0 group-hover/clip:opacity-100 transition-opacity ml-1 bg-black/70 px-1 py-0.5 rounded backdrop-blur-xs shrink-0 z-30">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleShiftClip(track.id, clip.id, -0.5);
                          }}
                          className="p-0.5 hover:bg-neutral-800 rounded text-neutral-300 text-[9px] font-mono px-1"
                          title="Nudge Left (-0.5s)"
                          id={`btn-shift-left-${clip.id}`}
                        >
                          &lt;
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleTrimClip(track.id, clip.id, -0.5);
                          }}
                          className="p-0.5 hover:bg-neutral-800 rounded text-neutral-300 text-[9px] font-mono px-1"
                          title="Trim Duration (-0.5s)"
                        >
                          -T
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleTrimClip(track.id, clip.id, 0.5);
                          }}
                          className="p-0.5 hover:bg-neutral-800 rounded text-neutral-300 text-[9px] font-mono px-1"
                          title="Extend Duration (+0.5s)"
                        >
                          +T
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDuplicateClip(track.id, clip);
                          }}
                          className="p-0.5 hover:bg-neutral-800 rounded text-cyan-400 hover:text-cyan-300"
                          title="Duplicate / Loop"
                          id={`btn-dup-${clip.id}`}
                        >
                          <Copy className="w-2.5 h-2.5" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteClip(track.id, clip.id);
                          }}
                          className="p-0.5 hover:bg-neutral-800 rounded text-red-400"
                          title="Remove Clip"
                          id={`btn-del-${clip.id}`}
                        >
                          <Trash2 className="w-2.5 h-2.5" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleShiftClip(track.id, clip.id, 0.5);
                          }}
                          className="p-0.5 hover:bg-neutral-800 rounded text-neutral-300 text-[9px] font-mono px-1"
                          title="Nudge Right (+0.5s)"
                          id={`btn-shift-right-${clip.id}`}
                        >
                          &gt;
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Selected Clip Operations Footer Details */}
      {selectedClip && (
        <div className="bg-neutral-950/70 border border-neutral-800/80 rounded-lg px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0" id="selected-clip-details-bar">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-cyan-500 animate-pulse"></span>
            <span className="text-neutral-400 font-mono text-[11px]">Selected:</span>
            <span className="text-neutral-100 font-bold font-mono text-[11px]">{selectedClip.name}</span>
            <span className="text-cyan-400 text-[10px] font-mono bg-neutral-900 px-2 py-0.5 rounded border border-neutral-800">
              Start: {selectedClip.startTime.toFixed(2)}s
            </span>
            <span className="text-neutral-400 text-[10px] font-mono bg-neutral-900 px-2 py-0.5 rounded border border-neutral-800">
              Duration: {selectedClip.duration.toFixed(2)}s
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                const track = tracks.find((t) => t.clips.some((c) => c.id === selectedClip.id));
                if (track) handleTrimClip(track.id, selectedClip.id, -0.5);
              }}
              className="px-2 py-0.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 rounded text-[10px] font-mono transition-colors"
            >
              Trim -0.5s
            </button>
            <button
              onClick={() => {
                const track = tracks.find((t) => t.clips.some((c) => c.id === selectedClip.id));
                if (track) handleTrimClip(track.id, selectedClip.id, 0.5);
              }}
              className="px-2 py-0.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 rounded text-[10px] font-mono transition-colors"
            >
              Trim +0.5s
            </button>
            <button
              onClick={() => {
                const track = tracks.find((t) => t.clips.some((c) => c.id === selectedClip.id));
                if (track) handleReverseClip(track.id, selectedClip);
              }}
              className="px-2.5 py-0.5 bg-neutral-800 hover:bg-neutral-700 rounded text-neutral-200 transition-colors flex items-center gap-1 font-mono text-[10px]"
              id="selected-clip-reverse-action"
            >
              <ArrowLeftRight className="w-3 h-3 text-amber-400" />
              Reverse
            </button>
            <button
              onClick={() => {
                const track = tracks.find((t) => t.clips.some((c) => c.id === selectedClip.id));
                if (track) handleDuplicateClip(track.id, selectedClip);
              }}
              className="px-2.5 py-0.5 bg-cyan-950 hover:bg-cyan-900 text-cyan-300 rounded transition-colors flex items-center gap-1 font-mono text-[10px] border border-cyan-800/40"
              id="selected-clip-duplicate-action"
            >
              <Copy className="w-3 h-3" />
              Duplicate
            </button>
            <button
              onClick={() => {
                const track = tracks.find((t) => t.clips.some((c) => c.id === selectedClip.id));
                if (track) handleDeleteClip(track.id, selectedClip.id);
              }}
              className="p-1 hover:bg-red-950/40 border border-transparent hover:border-red-900/40 rounded text-red-400 transition-colors"
              title="Delete Clip"
              id="selected-clip-delete-action"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
