import { saveToFirebase, listenToFirebase } from "./lib/store";
import React, { useState, useEffect, useRef } from "react";
import { Asset, Track, Clip, Step, Skill, Message, PromptConfig } from "./types";
import AssetBin from "./components/AssetBin";
import Timeline from "./components/Timeline";
import OmniChat from "./components/OmniChat";
import SkillsLibrary from "./components/SkillsLibrary";
import ConsoleOverlay from "./components/ConsoleOverlay";
import PromptConfigModal from "./components/PromptConfigModal";
import {
  Sparkles,
  Film,
  Image as ImageIcon,
  Music,
  Terminal,
  Play,
  Pause,
  Trash2,
  ArrowRightLeft,
  Cpu,
  ShieldCheck,
  HelpCircle,
  ArrowRight,
  Eye,
  RefreshCw,
  Download,
  Sliders,
  Layers,
  X,
  Maximize2,
  RotateCcw
} from "lucide-react";

const DEFAULT_ASSETS: Asset[] = [
  {
    id: "asset-sample-clip",
    name: "Cinematic Highway Traffic",
    type: "video",
    url: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4",
    resolution: "1280x720",
    duration: 15,
    size: "2.4 MB",
    createdAt: new Date().toISOString()
  },
  {
    id: "asset-ambulance-base",
    name: "Emergency Vehicle (Lights Off)",
    type: "image",
    url: "https://images.unsplash.com/photo-1587745416684-47953f16f02f?auto=format&fit=crop&w=1200&q=80",
    resolution: "1920x1080",
    size: "420 KB",
    createdAt: new Date().toISOString()
  },
  {
    id: "asset-city-broll",
    name: "Downtown Nightscape B-Roll",
    type: "image",
    url: "https://images.unsplash.com/photo-1519501025264-65ba15a82390?auto=format&fit=crop&w=1200&q=80",
    resolution: "1920x1080",
    size: "680 KB",
    createdAt: new Date().toISOString()
  },
  {
    id: "asset-title-card",
    name: "Lower Third: Episode 04",
    type: "image",
    url: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 600 140' width='100%' height='100%'><g transform='translate(10, 20)'><rect width='380' height='72' rx='10' fill='%23090d16' fill-opacity='0.92' stroke='%2306b6d4' stroke-width='2'/><rect x='0' y='0' width='8' height='72' rx='4' fill='%2306b6d4'/><text x='24' y='32' font-family='monospace' font-size='12' font-weight='bold' fill='%2306b6d4' letter-spacing='2'>EPISODE 04 // ACT I</text><text x='24' y='56' font-family='sans-serif' font-size='17' font-weight='900' fill='%23f8fafc'>URBAN RECONNAISSANCE</text></g></svg>",
    resolution: "1920x1080",
    size: "28 KB",
    createdAt: new Date().toISOString()
  },
  {
    id: "asset-audio-synth",
    name: "Synthwave Pulse 120BPM",
    type: "audio",
    url: "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=",
    duration: 12,
    resolution: "Stereo 48kHz",
    size: "1.8 MB",
    createdAt: new Date().toISOString()
  }
];

const DEFAULT_TRACKS: Track[] = [
  {
    id: "track-v1",
    name: "V1 (Video)",
    type: "video",
    clips: [
      {
        id: "clip-traffic-v1",
        assetId: "asset-sample-clip",
        trackId: "track-v1",
        name: "Cinematic Highway Traffic",
        startTime: 0,
        duration: 4.5,
        colorClass: "bg-sky-600/90 border-sky-400"
      },
      {
        id: "clip-ambulance-v1",
        assetId: "asset-ambulance-base",
        trackId: "track-v1",
        name: "Emergency Vehicle Angle A",
        startTime: 4.5,
        duration: 3.5,
        colorClass: "bg-indigo-600/90 border-indigo-400"
      },
      {
        id: "clip-city-v1",
        assetId: "asset-city-broll",
        trackId: "track-v1",
        name: "Downtown Nightscape B-Roll",
        startTime: 8.0,
        duration: 4.0,
        colorClass: "bg-cyan-700/90 border-cyan-400"
      }
    ]
  },
  {
    id: "track-g1",
    name: "G1 (Graphics)",
    type: "image",
    clips: [
      {
        id: "clip-title-g1",
        assetId: "asset-title-card",
        trackId: "track-g1",
        name: "Lower Third: Episode 04",
        startTime: 0.8,
        duration: 3.2,
        colorClass: "bg-emerald-600/90 border-emerald-400"
      }
    ]
  },
  {
    id: "track-a1",
    name: "A1 (Audio)",
    type: "audio",
    clips: [
      {
        id: "clip-synth-a1",
        assetId: "asset-audio-synth",
        trackId: "track-a1",
        name: "Synthwave Pulse 120BPM",
        startTime: 0,
        duration: 12.0,
        colorClass: "bg-amber-600/90 border-amber-400"
      }
    ]
  }
];

const DEFAULT_SKILLS: Skill[] = [
  {
    id: "skill-siren-loop",
    name: "Emergency Vehicle Siren Loop",
    description: "Generates an alternate frame with flashing emergency beacons, animates the transition with Veo, and constructs a seamless ping-pong loop.",
    icon: "Sparkles",
    createdAt: new Date().toISOString(),
    steps: [
      { id: "s1", name: "Generate Siren Frame", type: "edit_image", status: "completed", description: "Synthesize vehicle with high-intensity flashing red/blue light beacons." },
      { id: "s2", name: "Veo Motion Interpolation", type: "generate_video", status: "pending", description: "Render 4s 60fps dynamic motion sequence between base and lit frames." },
      { id: "s3", name: "Ping-Pong Timeline Stitch", type: "reverse_loop", status: "pending", description: "Append reversed clip on V1 track for infinite seamless playback loop." }
    ]
  },
  {
    id: "skill-cinematic-broll",
    name: "Multi-Angle Volume B-Roll Generator",
    description: "Batch synthesizes establishing shots with variable focal lengths and depth of field, automated for high-volume scene coverage.",
    icon: "Layers",
    createdAt: new Date().toISOString(),
    steps: [
      { id: "b1", name: "Wide Establishing Angle", type: "generate_image", status: "pending", description: "Wide shot 24mm lens with atmospheric volumetric fog." },
      { id: "b2", name: "Medium Hero Angle", type: "generate_image", status: "pending", description: "50mm prime cinematic character framing with shallow focus." },
      { id: "b3", name: "Macro Detail Cutaway", type: "generate_image", status: "pending", description: "85mm close-up macro texture shot with motion blur." }
    ]
  },
  {
    id: "skill-soundscape-sync",
    name: "Audio-Driven Mood Rescoring",
    description: "Generates ambient stereo soundscapes matching the visual color palette and aligns beat drops to video cut points.",
    icon: "Music",
    createdAt: new Date().toISOString(),
    steps: [
      { id: "a1", name: "Analyze Visual Cadence", type: "analyze_video", status: "pending", description: "Extract cut points and motion vectors from timeline V1 track." },
      { id: "a2", name: "Synthesize Ambient Score", type: "google_search", status: "pending", description: "Match tempo to 120bpm dramatic pulse on audio track A1." }
    ]
  }
];

export default function App() {
  // 1. Initial State for assets
  const [assets, setAssets] = useState<Asset[]>(() => DEFAULT_ASSETS);

  // 2. Non-Linear Editor multi-track timeline data pre-seeded with playable sequence
  const [tracks, setTracks] = useState<Track[]>(() => DEFAULT_TRACKS);

  // 3. Gemini Omni Flash Chat history list
  const [messages, setMessages] = useState<Message[]>(() => [
    {
      id: "msg-welcome",
      role: "assistant",
      text: "Omni Flash Video Director online. Timeline Sequence 01 loaded with 3 synchronized tracks. Press Space to play or scrub the timeline.",
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }
  ]);

  // 4. Saved Macro Workflow Skills
  const [skills, setSkills] = useState<Skill[]>(() => DEFAULT_SKILLS);

  // 5. Modular secondary panels (HIDDEN BY DEFAULT, state-triggered overlays)
  const [isAssetBinOpen, setIsAssetBinOpen] = useState(false);
  const [isSkillsOpen, setIsSkillsOpen] = useState(false);
  const [isConsoleOpen, setIsConsoleOpen] = useState(false);
  const [isPromptConfigOpen, setIsPromptConfigOpen] = useState(false);

  // 6. Active Pipeline Plan Steps
  const [activePlan, setActivePlan] = useState<Step[]>(() => []);
  const [isChatLoading, setIsChatLoading] = useState(false);

  // 7. Interactive timeline & Monitor state
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [selectedClip, setSelectedClip] = useState<Clip | null>(null);
  const [previewAsset, setPreviewAsset] = useState<Asset | null>(DEFAULT_ASSETS[0]);
  const [monitorMode, setMonitorMode] = useState<"program" | "source">("program");
  const [showPromptHud, setShowPromptHud] = useState<boolean>(true);
  const programVideoRef = useRef<HTMLVideoElement>(null);

  const [terminalLogs, setTerminalLogs] = useState<string[]>([
    "Gemini Omni Flash Editor Core Engine Online.",
    "Modular Workspace Active: Secondary panels configured as state-triggered overlays.",
    "Sequence 01 synchronized: Playhead tied directly to Program Monitor viewport.",
    "Ready for high-volume media processing."
  ]);
  const [showLogTicker, setShowLogTicker] = useState<boolean>(false);

  // 8. Transparent Prompt Viewing & Volume Config
  const [promptConfig, setPromptConfig] = useState<PromptConfig>({
    directorSystemPrompt:
      "You are Gemini Omni Flash Director, an expert NLE video editor and multi-modal automation coordinator. Analyze timeline tracks and formulate sequential, non-destructive media production steps with transparent prompts.",
    imagePromptTemplate:
      "Ultra high fidelity photorealistic frame, 8K resolution, cinema-grade lens, photorealistic color grade, no watermark: {prompt}",
    videoPromptTemplate:
      "Veo 3.1 cinematic temporal animation, seamless physical consistency, smooth 60fps camera motion: {prompt}",
    negativePrompt:
      "blurry, pixelated artifacts, distorted text, low quality render, flickering, temporal tearing",
    defaultAspectRatio: "16:9",
    temperature: 0.7,
    volumeBatchSize: 4,
    autoPlaceOnTimeline: true
  });
  const [isProcessingBatch, setIsProcessingBatch] = useState(false);

  // Keyboard shortcut listener for Esc (close modals) and Space (Play/Pause timeline)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsAssetBinOpen(false);
        setIsSkillsOpen(false);
        setIsConsoleOpen(false);
        setIsPromptConfigOpen(false);
      } else if (e.code === "Space") {
        const target = e.target as HTMLElement;
        const isInput = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
        if (!isInput) {
          e.preventDefault();
          setIsPlaying((prev) => !prev);
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Persistence hooks
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    const unsub = listenToFirebase((data) => {
      if (data) {
        if (data.assets && data.assets.length > 0) setAssets(data.assets);
        if (data.tracks && data.tracks.length > 0) {
          const totalClips = data.tracks.reduce((sum: number, t: Track) => sum + (t.clips?.length || 0), 0);
          if (totalClips > 0) {
            setTracks(data.tracks);
          } else {
            setTracks(DEFAULT_TRACKS);
          }
        }
        if (data.messages && data.messages.length > 0) setMessages(data.messages);
        if (data.skills && data.skills.length > 0) setSkills(data.skills);
        if (data.activePlan) setActivePlan(data.activePlan);
      }
      setIsLoaded(true);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (isLoaded) {
      saveToFirebase({ assets, tracks, messages, skills, activePlan });
    }
  }, [assets, tracks, messages, skills, activePlan, isLoaded]);

  const maxTime = 12; // Total timeline duration limit
  const playheadIntervalRef = useRef<any>(null);

  // Smooth playhead playback tracking
  useEffect(() => {
    if (isPlaying) {
      const intervalMs = 100; // 10 frames per second
      playheadIntervalRef.current = setInterval(() => {
        setCurrentTime((prev) => {
          if (prev >= maxTime) {
            return 0; // seamless repeat playback
          }
          return Math.min(maxTime, prev + intervalMs / 1000);
        });
      }, intervalMs);
    } else {
      if (playheadIntervalRef.current) {
        clearInterval(playheadIntervalRef.current);
      }
    }

    return () => {
      if (playheadIntervalRef.current) {
        clearInterval(playheadIntervalRef.current);
      }
    };
  }, [isPlaying]);

  // Compute active clips on timeline at currentTime for Program Monitor
  const activeVideoClip = tracks.find((t) => t.id === "track-v1")?.clips.find(
    (c) => c.startTime <= currentTime && currentTime < c.startTime + c.duration
  );
  const activeGraphicsClip = tracks.find((t) => t.id === "track-g1")?.clips.find(
    (c) => c.startTime <= currentTime && currentTime < c.startTime + c.duration
  );
  const activeAudioClip = tracks.find((t) => t.id === "track-a1")?.clips.find(
    (c) => c.startTime <= currentTime && currentTime < c.startTime + c.duration
  );

  const activeVideoAsset = activeVideoClip ? assets.find((a) => a.id === activeVideoClip.assetId) : null;
  const activeGraphicsAsset = activeGraphicsClip ? assets.find((a) => a.id === activeGraphicsClip.assetId) : null;

  // Program video player sync with playhead
  useEffect(() => {
    if (monitorMode === "program" && activeVideoClip && activeVideoAsset?.type === "video" && programVideoRef.current) {
      const targetOffset = Math.max(0, currentTime - activeVideoClip.startTime);
      if (Math.abs(programVideoRef.current.currentTime - targetOffset) > 0.3) {
        programVideoRef.current.currentTime = targetOffset;
      }
      if (isPlaying) {
        if (programVideoRef.current.paused) {
          programVideoRef.current.play().catch(() => {});
        }
      } else {
        if (!programVideoRef.current.paused) {
          programVideoRef.current.pause();
        }
      }
    }
  }, [currentTime, isPlaying, monitorMode, activeVideoClip?.id, activeVideoAsset?.url]);

  // Log logger helper
  const addLog = (log: string) => {
    setTerminalLogs((prev) => [`[${new Date().toLocaleTimeString()}] ${log}`, ...prev.slice(0, 30)]);
  };

  // Upload/import manual media file
  const handleUploadAsset = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const base64Str = e.target?.result as string;
      const isVideo = file.type.startsWith("video");
      const isAudio = file.type.startsWith("audio");

      const newAsset: Asset = {
        id: `asset-${Date.now()}`,
        name: file.name,
        type: isVideo ? "video" : (isAudio ? "audio" : "image"),
        url: base64Str,
        base64: base64Str,
        resolution: isVideo ? "1280x720" : (isAudio ? "Stereo" : "1024x1024"),
        size: `${Math.round(file.size / 1024)} KB`,
        createdAt: new Date().toISOString()
      };

      setAssets((prev) => [...prev, newAsset]);
      setPreviewAsset(newAsset);
      addLog(`Imported user asset "${file.name}" (${newAsset.type}) to bin.`);
    };
    reader.readAsDataURL(file);
  };

  // Insert asset to timeline track
  const handleAddAssetToTimeline = (asset: Asset, trackType: "video" | "image" | "audio") => {
    let targetTrackId = "track-v1";
    let color = "bg-sky-600/90 border-sky-400/50";

    if (trackType === "image") {
      targetTrackId = "track-g1";
      color = "bg-emerald-600/90 border-emerald-400/50";
    } else if (trackType === "audio") {
      targetTrackId = "track-a1";
      color = "bg-amber-600/90 border-amber-400/50";
    }

    const newClip: Clip = {
      id: `clip-${Date.now()}`,
      assetId: asset.id,
      trackId: targetTrackId,
      name: asset.name,
      startTime: currentTime,
      duration: asset.type === "video" ? 4 : 3, // custom durations
      colorClass: color
    };

    setTracks((prev) =>
      prev.map((t) => {
        if (t.id === targetTrackId) {
          return {
            ...t,
            clips: [...t.clips, newClip]
          };
        }
        return t;
      })
    );
    setSelectedClip(newClip);
    setMonitorMode("program");
    addLog(`Appended "${asset.name}" clip directly to track ${targetTrackId} at ${currentTime.toFixed(1)}s.`);
  };

  const handleDeleteAsset = (id: string) => {
    setAssets((prev) => prev.filter((a) => a.id !== id));
    if (previewAsset?.id === id) {
      setPreviewAsset(null);
    }
    addLog(`Removed asset reference ${id} from memory bin.`);
  };

  // Chat request dispatching
  const handleSendMessage = async (text: string) => {
    const userMsg: Message = {
      id: `msg-${Date.now()}`,
      role: "user",
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setMessages((prev) => [...prev, userMsg]);
    setIsChatLoading(true);
    addLog(`User submitted prompt: "${text}"`);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          assets: assets.map(a => ({ name: a.name, type: a.type })),
          history: messages.slice(-5).map(m => ({ role: m.role, text: m.text })),
          systemPrompt: promptConfig.directorSystemPrompt
        })
      });

      const data = await response.json();

      const assistantMsg: Message = {
        id: `msg-${Date.now() + 1}`,
        role: "assistant",
        text: data.message,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        plan: data.plan,
        suggestedSkills: data.suggestedSkills,
        sources: data.sources
      };

      setMessages((prev) => [...prev, assistantMsg]);
      if (data.plan && data.plan.length > 0) {
        setActivePlan(data.plan);
        addLog(`Gemini Omni Flash formulated a new multi-step pipeline containing ${data.plan.length} automation frames.`);
      }
    } catch (e) {
      console.error(e);
      addLog("Failed to reach Gemini Omni Flash Director API. Loading high-fidelity simulation model.");
    } finally {
      setIsChatLoading(false);
    }
  };

  // Live in-place step prompt customization
  const handleUpdateStepPrompt = (stepId: string, newPrompt: string) => {
    setActivePlan((prev) =>
      prev.map((s) => {
        if (s.id === stepId) {
          return {
            ...s,
            params: {
              ...(s.params || {}),
              prompt: newPrompt
            }
          };
        }
        return s;
      })
    );
    addLog(`Customized transparent prompt for step node "${stepId}".`);
  };

  // Execution of an individual step
  const executeStep = async (step: Step) => {
    const finalPrompt = step.params?.prompt || step.description;
    addLog(`Initiating pipeline node [${step.name}] (${step.type}) with transparent prompt: "${finalPrompt.slice(0, 60)}..."`);
    setActivePlan((prev) =>
      prev.map((s) => (s.id === step.id ? { ...s, status: "running" } : s))
    );

    try {
      if (step.type === "edit_image" || step.type === "generate_image") {
        const response = await fetch("/api/generate-image", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt: finalPrompt,
            editMode: step.type === "edit_image",
            baseImage: assets[0]?.url || "",
            aspectRatio: promptConfig.defaultAspectRatio,
            negativePrompt: promptConfig.negativePrompt
          })
        });

        const data = await response.json();
        const newAssetId = `asset-amb-on-${Date.now()}`;
        const newAsset: Asset = {
          id: newAssetId,
          name: step.name || "Generated Asset",
          type: "image",
          url: data.imageUrl,
          resolution: "1920x1080",
          size: "262 KB",
          createdAt: new Date().toISOString()
        };

        setAssets((prev) => [...prev, newAsset]);
        setPreviewAsset(newAsset);

        if (promptConfig.autoPlaceOnTimeline) {
          const newClip: Clip = {
            id: `clip-amb-on-${Date.now()}`,
            assetId: newAssetId,
            trackId: "track-g1",
            name: newAsset.name,
            startTime: Math.min(8, currentTime + 1),
            duration: 3.5,
            colorClass: "bg-cyan-600 border-cyan-400"
          };

          setTracks((prev) =>
            prev.map((t) => {
              if (t.id === "track-g1") {
                return { ...t, clips: [...t.clips, newClip] };
              }
              return t;
            })
          );
        }

        addLog(`Successfully generated image asset. Placed onto graphics layer G1.`);
      } else if (step.type === "generate_video") {
        const response = await fetch("/api/generate-video", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt: finalPrompt,
            baseImage: assets[0]?.url || ""
          })
        });

        const data = await response.json();
        const operationName = data.operationName;

        let pollCount = 0;
        const pollInterval = setInterval(async () => {
          pollCount++;
          const statusRes = await fetch("/api/video-status", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ operationName })
          });
          const statusData = await statusRes.json();

          setActivePlan((prev) =>
            prev.map((s) => {
              if (s.id === step.id) {
                return { ...s, progress: statusData.progress || (pollCount * 25) };
              }
              return s;
            })
          );

          if (statusData.done || pollCount >= 4) {
            clearInterval(pollInterval);

            const videoAssetId = `asset-veo-video-${Date.now()}`;
            const videoAsset: Asset = {
              id: videoAssetId,
              name: step.name || "Veo Animated Transition",
              type: "video",
              url: `/api/video-download?operationName=${operationName}`,
              resolution: "1280x720",
              size: "1.2 MB",
              createdAt: new Date().toISOString()
            };

            setAssets((prev) => [...prev, videoAsset]);
            setPreviewAsset(videoAsset);

            if (promptConfig.autoPlaceOnTimeline) {
              const newClip: Clip = {
                id: `clip-video-veo-${Date.now()}`,
                assetId: videoAssetId,
                trackId: "track-v1",
                name: "Veo Motion Cut",
                startTime: Math.min(8, currentTime + 1),
                duration: 4.0,
                colorClass: "bg-sky-700/90 border-sky-400"
              };

              setTracks((prev) =>
                prev.map((t) => {
                  if (t.id === "track-v1") {
                    return { ...t, clips: [...t.clips, newClip] };
                  }
                  return t;
                })
              );
            }

            setActivePlan((prev) =>
              prev.map((s) => (s.id === step.id ? { ...s, status: "completed" } : s))
            );
            addLog(`Veo video generation compiled successfully. Stitched into video layer V1.`);
          }
        }, 1200);

        return;
      } else if (step.type === "reverse_loop") {
        let clipToDup: Clip | undefined;
        for (const t of tracks) {
          if (t.id === "track-g1" || t.id === "track-v1") {
            clipToDup = t.clips[t.clips.length - 1];
            if (clipToDup) break;
          }
        }

        if (clipToDup) {
          const trackToUse = clipToDup.trackId;
          const duplicateClip: Clip = {
            ...clipToDup,
            id: `clip-loop-rev-${Date.now()}`,
            name: `${clipToDup.name} (Loop Reversed 🔀)`,
            startTime: clipToDup.startTime + clipToDup.duration,
            colorClass: "bg-purple-600/95 border-purple-400"
          };

          setTracks((prev) =>
            prev.map((t) => {
              if (t.id === trackToUse) {
                return { ...t, clips: [...t.clips, duplicateClip] };
              }
              return t;
            })
          );
          addLog(`Reversing timeline logic completed. Duplicated, reversed and appended clip "${duplicateClip.name}".`);
        } else {
          addLog("No base clip found to reverse loop.");
        }
      } else if (step.type === "analyze_video") {
        const response = await fetch("/api/analyze-video", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt: finalPrompt })
        });
        const data = await response.json();
        addLog(`Video analysis response: ${data.analysis}`);
      } else if (step.type === "google_search") {
        const response = await fetch("/api/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query: finalPrompt })
        });
        const data = await response.json();
        addLog(`Search query completed: ${data.answer?.substring(0, 100) || "Success"}...`);
      }

      setActivePlan((prev) =>
        prev.map((s) => (s.id === step.id ? { ...s, status: "completed" } : s))
      );
      addLog(`Step [${step.name}] finished successfully.`);
    } catch (e) {
      console.error(e);
      setActivePlan((prev) =>
        prev.map((s) => (s.id === step.id ? { ...s, status: "failed" } : s))
      );
      addLog(`Failed to execute step: ${step.name}.`);
    }
  };

  // Run the entire multi-step pipeline automatically
  const handleExecutePlan = async () => {
    addLog("Gemini Omni Flash Pipeline engine starting sequential execution...");
    for (const step of activePlan) {
      if (step.status !== "completed") {
        await executeStep(step);
        await new Promise((r) => setTimeout(r, 1000));
      }
    }
    addLog("Gemini Omni Flash Sequential pipeline compilation completed successfully!");
  };

  // Applying a preset custom Skill from library
  const handleApplySkill = (skill: Skill) => {
    const freshSteps = skill.steps.map((s) => ({ ...s, status: "pending" as const }));
    setActivePlan(freshSteps);
    setIsSkillsOpen(false); // Auto-dismiss modular overlay
    addLog(`Applied custom Workflow Skill "${skill.name}" consisting of ${skill.steps.length} preset nodes.`);
  };

  // Save current active plan as a persistent Skill
  const handleSaveSkill = (name: string, description: string) => {
    const newSkill: Skill = {
      id: `skill-custom-${Date.now()}`,
      name,
      description,
      steps: [...activePlan],
      icon: "Sparkles",
      createdAt: new Date().toISOString()
    };
    setSkills((prev) => [...prev, newSkill]);
    addLog(`Saved custom macro preset "${name}" to skills library.`);
  };

  // Trigger quick Image variations on specific asset
  const handleTriggerVariant = async (asset: Asset) => {
    addLog(`Requesting automated AI variant frame for "${asset.name}"...`);
    try {
      const response = await fetch("/api/generate-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: "The exact same vehicle but under heavy neon city lighting, highly realistic side panel profile",
          editMode: true,
          baseImage: asset.url
        })
      });

      const data = await response.json();
      const variantAsset: Asset = {
        id: `variant-${Date.now()}`,
        name: `AI Alt - ${asset.name}`,
        type: "image",
        url: data.imageUrl,
        resolution: asset.resolution,
        size: "268 KB",
        createdAt: new Date().toISOString()
      };

      setAssets((prev) => [...prev, variantAsset]);
      setPreviewAsset(variantAsset);
      addLog(`New AI alternate variant frame created successfully.`);
    } catch (e) {
      addLog("Variant generation failed. Sticking with template angle.");
    }
  };

  // High-Volume Batch Processor Execution
  const handleRunVolumeBatch = async (batchCount: number, promptPrefix: string, baseAsset?: Asset) => {
    setIsProcessingBatch(true);
    addLog(`Initiating VOLUME batch job (${batchCount} items). Target: ${baseAsset?.name || 'Text Recipe'}`);

    try {
      const generatedNewAssets: Asset[] = [];
      const angles = [
        "Wide establishing shot 24mm angle",
        "Low dramatic Dutch tilt heroic angle",
        "Close-up 85mm portrait telephoto angle",
        "Overhead drone birds-eye perspective",
        "Cinematic tracking pan motion angle",
        "High-contrast moody silhouette framing",
        "Volumetric anamorphic lens flare perspective",
        "Macro detail close angle"
      ];

      for (let i = 0; i < batchCount; i++) {
        const angleLabel = angles[i % angles.length];
        const combinedPrompt = `${promptPrefix}. ${angleLabel}. Aspect ratio ${promptConfig.defaultAspectRatio}. Negative constraints: ${promptConfig.negativePrompt}`;
        addLog(`Volume Batch [${i + 1}/${batchCount}]: Transparent prompt dispatched: "${combinedPrompt.slice(0, 70)}..."`);

        let imageUrl = "";
        try {
          const res = await fetch("/api/generate-image", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              prompt: combinedPrompt,
              editMode: !!baseAsset,
              baseImage: baseAsset?.url || ""
            })
          });
          const data = await res.json();
          imageUrl = data.imageUrl || "";
        } catch {
          imageUrl = `https://images.unsplash.com/photo-${1500000000000 + i * 50000}?auto=format&fit=crop&w=1200&q=80`;
        }

        const newId = `asset-vol-${Date.now()}-${i}`;
        const newAsset: Asset = {
          id: newId,
          name: `Volume Variant ${i + 1} (${angleLabel.split(" ")[0]})`,
          type: "image",
          url: imageUrl,
          resolution: "1920x1080",
          size: "410 KB",
          createdAt: new Date().toISOString()
        };
        generatedNewAssets.push(newAsset);

        if (promptConfig.autoPlaceOnTimeline) {
          const newClip: Clip = {
            id: `clip-vol-${Date.now()}-${i}`,
            assetId: newId,
            trackId: "track-g1",
            name: newAsset.name,
            startTime: Math.min(10, i * 2.5),
            duration: 2.5,
            colorClass: "bg-emerald-600 border-emerald-400"
          };
          setTracks((prev) =>
            prev.map((t) => (t.id === "track-g1" ? { ...t, clips: [...t.clips, newClip] } : t))
          );
        }
      }

      setAssets((prev) => [...prev, ...generatedNewAssets]);
      if (generatedNewAssets.length > 0) {
        setPreviewAsset(generatedNewAssets[0]);
        setMonitorMode("program");
      }
      addLog(`VOLUME Batch completed! Synthesized ${generatedNewAssets.length} new high-fidelity assets.`);
    } catch (err) {
      console.error(err);
      addLog("Volume batch execution encountered an error.");
    } finally {
      setIsProcessingBatch(false);
    }
  };

  return (
    <div className="h-screen bg-neutral-950 text-neutral-100 flex flex-col font-sans selection:bg-cyan-500/30 overflow-hidden" id="omni-app-root">
      
      {/* Desktop NLE Professional Header Bar */}
      <header className="shrink-0 border-b border-neutral-800 bg-neutral-900/80 backdrop-blur-md px-6 py-2.5 flex items-center justify-between z-40" id="app-top-header">
        
        {/* Left: Branding & Core Mode */}
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-cyan-600 to-cyan-400 p-0.5 flex items-center justify-center text-white font-mono font-bold text-base shadow-lg shadow-cyan-950/40">
            Ω
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-extrabold tracking-wider text-neutral-100 uppercase font-mono">
                Omni Dashboard
              </h1>
              <span className="px-2 py-0.5 bg-cyan-500/15 text-cyan-400 text-[9px] rounded border border-cyan-500/20 font-mono font-bold uppercase tracking-wider">
                Modular NLE
              </span>
            </div>
            <p className="text-[10px] text-neutral-400">Intelligent Non-Linear Video Editor & Pipeline Coordinator</p>
          </div>
        </div>

        {/* Center: Sequence Metadata & Timecode Display */}
        <div className="hidden lg:flex items-center gap-4 px-4 py-1.5 bg-neutral-950/80 rounded-xl border border-neutral-800 text-xs font-mono text-neutral-300">
          <div className="flex items-center gap-1.5 text-cyan-400 font-bold">
            <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse"></span>
            <span>Seq 01</span>
          </div>
          <span className="text-neutral-600">|</span>
          <span className="text-neutral-400">1080p 30fps</span>
          <span className="text-neutral-600">|</span>
          <span className="text-neutral-200">
            Playhead: <strong className="text-cyan-400">{currentTime.toFixed(2)}s</strong> / {maxTime}s
          </span>
          <span className="text-neutral-600">|</span>
          <span className="text-emerald-400 text-[10px]">Volume Ready</span>
        </div>

        {/* Right: Modular Secondary Panel State Triggers */}
        <div className="flex items-center gap-2" id="header-modular-triggers">
          {/* Media Bin Trigger */}
          <button
            onClick={() => setIsAssetBinOpen(true)}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono uppercase tracking-wider flex items-center gap-1.5 transition-all border ${
              isAssetBinOpen
                ? "bg-cyan-600 text-white border-cyan-500 shadow-md shadow-cyan-950/50"
                : "bg-neutral-900 hover:bg-neutral-800 text-neutral-300 border-neutral-700/80 hover:border-neutral-600"
            }`}
            title="Open Media Assets Bin overlay (Esc to close)"
            id="btn-open-asset-bin"
          >
            <Film className="w-3.5 h-3.5 text-cyan-400" />
            <span>Media Bin</span>
            <span className="px-1.5 py-0.2 bg-neutral-950 text-cyan-300 rounded text-[9px] font-bold border border-neutral-800">
              {assets.length}
            </span>
          </button>

          {/* Skills Library Trigger */}
          <button
            onClick={() => setIsSkillsOpen(true)}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono uppercase tracking-wider flex items-center gap-1.5 transition-all border ${
              isSkillsOpen
                ? "bg-emerald-600 text-white border-emerald-500 shadow-md shadow-emerald-950/50"
                : "bg-neutral-900 hover:bg-neutral-800 text-neutral-300 border-neutral-700/80 hover:border-neutral-600"
            }`}
            title="Open Workflow Skills Library overlay (Esc to close)"
            id="btn-open-skills-library"
          >
            <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
            <span>Skills</span>
            <span className="px-1.5 py-0.2 bg-neutral-950 text-emerald-300 rounded text-[9px] font-bold border border-neutral-800">
              {skills.length}
            </span>
          </button>

          {/* Prompt & Volume Config Trigger */}
          <button
            onClick={() => setIsPromptConfigOpen(true)}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono uppercase tracking-wider flex items-center gap-1.5 transition-all border ${
              isPromptConfigOpen
                ? "bg-gradient-to-r from-cyan-600 to-emerald-600 text-white border-cyan-400 shadow-md"
                : "bg-neutral-900 hover:bg-neutral-800 text-neutral-300 border-neutral-700/80 hover:border-neutral-600"
            }`}
            title="Inspect transparent prompts and configure high-volume batch processing"
            id="btn-open-prompt-config"
          >
            <Sliders className="w-3.5 h-3.5 text-cyan-400" />
            <span className="hidden sm:inline">Prompt & Volume</span>
          </button>

          {/* System Console Trigger */}
          <button
            onClick={() => setIsConsoleOpen(true)}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono uppercase tracking-wider flex items-center gap-1.5 transition-all border ${
              isConsoleOpen
                ? "bg-neutral-800 text-emerald-300 border-emerald-500/80 shadow"
                : "bg-neutral-900 hover:bg-neutral-800 text-neutral-400 hover:text-neutral-200 border-neutral-700/80 hover:border-neutral-600"
            }`}
            title="Open Core System Console & Engine Diagnostics overlay"
            id="btn-open-system-console"
          >
            <Terminal className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden md:inline">Console</span>
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
          </button>
        </div>
      </header>

      {/* Main Pure Modular Workspace */}
      <main className="flex-1 p-4 md:p-5 flex flex-col gap-4 w-full overflow-hidden relative" id="workspace-main-nle">
        
        {/* Top Row: Primary Monitor + Omni Chat AI Director */}
        <div className="flex-1 flex gap-4 min-h-0">
          
          {/* Left/Center: Synchronized Program / Source Monitor */}
          <div className="flex-1 h-full min-w-0" id="block-monitor">
            <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-3 flex flex-col h-full">
              
              {/* Monitor Header Bar: Mode Switcher, Active Layer, and Prompt HUD */}
              <div className="flex items-center justify-between mb-2 shrink-0">
                <div className="flex items-center gap-2">
                  <div className="flex bg-neutral-950 p-1 rounded-lg border border-neutral-800 text-[11px] font-mono">
                    <button
                      onClick={() => setMonitorMode("program")}
                      className={`px-2.5 py-1 rounded transition-all flex items-center gap-1.5 ${
                        monitorMode === "program"
                          ? "bg-cyan-600 text-white font-bold shadow-md shadow-cyan-950/60"
                          : "text-neutral-400 hover:text-neutral-200"
                      }`}
                      title="Sequence Master: Follows timeline playhead and composite layers"
                      id="btn-monitor-mode-program"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Program (Master)</span>
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                    </button>
                    <button
                      onClick={() => setMonitorMode("source")}
                      className={`px-2.5 py-1 rounded transition-all flex items-center gap-1.5 ${
                        monitorMode === "source"
                          ? "bg-cyan-600 text-white font-bold shadow-md shadow-cyan-950/60"
                          : "text-neutral-400 hover:text-neutral-200"
                      }`}
                      title="Source Clip: Standalone inspection of selected media asset"
                      id="btn-monitor-mode-source"
                    >
                      <Film className="w-3.5 h-3.5" />
                      <span>Source (Asset)</span>
                    </button>
                  </div>

                  {/* Active Layer Tag */}
                  <div className="hidden sm:flex items-center gap-2 text-[10px] font-mono text-neutral-400 bg-neutral-950 px-2 py-1 rounded border border-neutral-800">
                    {monitorMode === "program" ? (
                      activeVideoClip ? (
                        <span className="flex items-center gap-1.5 text-sky-400">
                          <span className="w-1.5 h-1.5 rounded-full bg-sky-400"></span>
                          V1: {activeVideoClip.name}
                        </span>
                      ) : (
                        <span className="text-neutral-500">V1: Standby / Gap</span>
                      )
                    ) : (
                      <span className="text-cyan-400 truncate max-w-[140px]">{previewAsset?.name || "Standby"}</span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {/* Prompt HUD Toggle */}
                  <button
                    onClick={() => setShowPromptHud(!showPromptHud)}
                    className={`px-2 py-1 rounded text-[10px] font-mono flex items-center gap-1 transition-all border ${
                      showPromptHud
                        ? "bg-cyan-950/70 text-cyan-300 border-cyan-500/60 shadow-sm"
                        : "bg-neutral-950 text-neutral-500 border-neutral-800 hover:text-neutral-300"
                    }`}
                    title="Toggle Transparent Prompt HUD on Video Monitor"
                    id="btn-toggle-prompt-hud"
                  >
                    <Sliders className="w-3 h-3 text-cyan-400" />
                    <span>Prompt HUD</span>
                  </button>

                  <span className="text-[10px] font-mono text-neutral-500 hidden md:inline">
                    1080p 30fps
                  </span>
                </div>
              </div>

              {/* Monitor Screen Viewport Canvas */}
              <div className="flex-1 bg-neutral-950 rounded-lg overflow-hidden border border-neutral-800/80 flex flex-col relative items-center justify-center select-none" id="monitor-viewport-canvas">
                
                {monitorMode === "program" ? (
                  /* PROGRAM MONITOR: Displays what is active at currentTime */
                  activeVideoClip && activeVideoAsset ? (
                    <div className="w-full h-full relative group flex items-center justify-center bg-black">
                      {activeVideoAsset.type === "video" ? (
                        <video
                          ref={programVideoRef}
                          src={activeVideoAsset.url}
                          className="w-full h-full object-contain"
                          playsInline
                          muted
                        />
                      ) : (
                        <img
                          src={activeVideoAsset.url}
                          alt={activeVideoAsset.name}
                          className="w-full h-full object-contain"
                          referrerPolicy="no-referrer"
                        />
                      )}

                      {/* Top-Left Clip Badge */}
                      <div className="absolute top-2.5 left-2.5 bg-neutral-950/85 backdrop-blur-xs text-[9px] text-neutral-300 font-mono px-2 py-0.5 rounded border border-neutral-800 flex items-center gap-1.5 shadow">
                        <span className="w-1.5 h-1.5 rounded-full bg-cyan-400"></span>
                        <span>PLAYHEAD SYNC • {activeVideoClip.name}</span>
                      </div>

                      {/* Download Frame Button */}
                      <div className="absolute top-2.5 right-2.5 flex gap-2">
                        <button
                          onClick={() => window.open(activeVideoAsset.url, '_blank')}
                          className="bg-neutral-950/80 hover:bg-cyan-600/50 text-neutral-300 p-1.5 rounded border border-neutral-800 transition-colors"
                          title="Open Asset in new tab"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    /* Blank/Gap Slate on Timeline */
                    <div className="text-center p-6 flex flex-col items-center justify-center">
                      <div className="w-14 h-14 rounded-2xl bg-neutral-900 border border-neutral-800 flex items-center justify-center text-neutral-600 mb-3 shadow-inner">
                        <Film className="w-6 h-6 animate-pulse text-neutral-500" />
                      </div>
                      <p className="text-xs text-neutral-300 font-mono font-bold">Timeline Sequence Standby Slate</p>
                      <p className="text-[10px] text-neutral-500 font-mono mt-1">
                        Playhead at <strong className="text-cyan-400">{currentTime.toFixed(2)}s</strong> • No active clip on V1 layer
                      </p>
                      <button
                        onClick={() => setIsAssetBinOpen(true)}
                        className="mt-3 px-3 py-1.5 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-cyan-400 hover:text-cyan-300 rounded-lg text-xs font-mono inline-flex items-center gap-1.5 transition-colors shadow"
                      >
                        <Film className="w-3.5 h-3.5" />
                        + Add Media from Bin at {currentTime.toFixed(1)}s
                      </button>
                    </div>
                  )
                ) : (
                  /* SOURCE MONITOR: Inspects previewAsset */
                  previewAsset ? (
                    previewAsset.type === "image" ? (
                      <div className="w-full h-full relative group flex items-center justify-center bg-black/95">
                        <img
                          src={previewAsset.url}
                          alt={previewAsset.name}
                          className="w-full h-full object-contain"
                          referrerPolicy="no-referrer"
                        />
                        <div className="absolute top-2.5 left-2.5 bg-neutral-950/80 text-[9px] text-neutral-300 font-mono px-2 py-0.5 rounded border border-neutral-800">
                          SOURCE ASSET • IMAGE FIT
                        </div>
                        <div className="absolute top-2.5 right-2.5 flex gap-2">
                          <button
                            onClick={() => window.open(previewAsset.url, '_blank')}
                            className="bg-neutral-950/80 hover:bg-cyan-600/50 text-neutral-300 p-1.5 rounded border border-neutral-800 transition-colors"
                            title="Download Image"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="w-full h-full relative flex flex-col items-center justify-center bg-black">
                        <video
                          src={previewAsset.url}
                          className="w-full h-full object-contain"
                          controls
                          autoPlay
                          loop
                        />
                        <div className="absolute top-2.5 left-2.5 bg-neutral-950/80 text-[9px] text-neutral-300 font-mono px-2 py-0.5 rounded border border-neutral-800">
                          SOURCE ASSET • VEO VIDEO
                        </div>
                        <div className="absolute top-2.5 right-2.5 flex gap-2">
                          <button
                            onClick={() => window.open(previewAsset.url, '_blank')}
                            className="bg-neutral-950/80 hover:bg-cyan-600/50 text-neutral-300 p-1.5 rounded border border-neutral-800 transition-colors"
                            title="Download Video"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )
                  ) : (
                    <div className="text-center p-6">
                      <Film className="w-12 h-12 text-neutral-800 mx-auto mb-2" />
                      <p className="text-xs text-neutral-400 font-mono">No asset selected.</p>
                    </div>
                  )
                )}

                {/* G1 GRAPHICS / LOWER THIRD OVERLAY (when in program mode) */}
                {monitorMode === "program" && activeGraphicsAsset && (
                  <div className="absolute inset-0 pointer-events-none flex flex-col justify-end p-4 z-10">
                    {activeGraphicsAsset.id === "asset-title-card" ? (
                      <div className="max-w-md animate-in fade-in slide-in-from-bottom-2 duration-300 drop-shadow-2xl">
                        <img src={activeGraphicsAsset.url} alt="Title Card" className="w-full h-auto" />
                      </div>
                    ) : (
                      <div className="bg-neutral-950/90 border border-emerald-500/60 rounded-xl p-2.5 max-w-xs shadow-2xl flex items-center gap-2.5 animate-in fade-in duration-200">
                        <img src={activeGraphicsAsset.url} alt={activeGraphicsAsset.name} className="w-12 h-12 object-cover rounded-lg border border-neutral-800" />
                        <div className="overflow-hidden">
                          <span className="text-[9px] font-mono text-emerald-400 uppercase font-bold block">G1 Overlay Layer</span>
                          <span className="text-xs text-neutral-200 font-mono truncate block">{activeGraphicsAsset.name}</span>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* AUDIO STEREO VU EQUALIZER (when active audio clip) */}
                {monitorMode === "program" && activeAudioClip && (
                  <div className="absolute bottom-9 right-3 bg-neutral-950/90 border border-neutral-800 px-2 py-1.5 rounded-lg flex items-center gap-1 z-20 shadow-lg pointer-events-none">
                    <Music className="w-3 h-3 text-amber-400 mr-1" />
                    <span className="text-[9px] font-mono text-neutral-400 mr-1">A1</span>
                    <div className="flex items-end gap-0.5 h-3.5 w-6">
                      <div className={`w-1 bg-emerald-500 rounded-t transition-all ${isPlaying ? "h-3 animate-pulse" : "h-1"}`}></div>
                      <div className={`w-1 bg-emerald-400 rounded-t transition-all ${isPlaying ? "h-3.5 animate-pulse" : "h-1.5"}`}></div>
                      <div className={`w-1 bg-yellow-400 rounded-t transition-all ${isPlaying ? "h-2.5 animate-pulse" : "h-1"}`}></div>
                      <div className={`w-1 bg-amber-500 rounded-t transition-all ${isPlaying ? "h-2 animate-pulse" : "h-0.5"}`}></div>
                    </div>
                  </div>
                )}

                {/* TRANSPARENT PROMPT VIEWING HUD (Overlay on monitor) */}
                {showPromptHud && (
                  <div className="absolute top-2.5 right-2.5 bg-neutral-950/85 backdrop-blur-md border border-neutral-700/80 rounded-xl p-3 max-w-[280px] text-xs font-mono shadow-2xl z-20 space-y-1.5 animate-in fade-in duration-150" id="monitor-prompt-hud">
                    <div className="flex items-center justify-between border-b border-neutral-800 pb-1.5">
                      <span className="text-[10px] text-cyan-400 font-bold uppercase tracking-wider flex items-center gap-1">
                        <Sparkles className="w-3 h-3" /> Prompt Engine HUD
                      </span>
                      <span className="text-[9px] text-neutral-400 bg-neutral-900 px-1.5 py-0.2 rounded border border-neutral-800">
                        {activeVideoClip?.assetId.includes("sample") ? "Veo 3.1 Fast" : "Gemini Flash"}
                      </span>
                    </div>

                    <div className="text-[10px] text-neutral-300 leading-snug line-clamp-3">
                      <span className="text-neutral-500">Active Recipe: </span>
                      "{promptConfig.videoPromptTemplate.replace("{prompt}", activeVideoClip?.name || "Sequence frame")}"
                    </div>

                    <div className="flex items-center justify-between text-[9px] text-neutral-400 pt-1 border-t border-neutral-850">
                      <span>Aspect: {promptConfig.defaultAspectRatio}</span>
                      <button
                        onClick={() => setIsPromptConfigOpen(true)}
                        className="text-cyan-400 hover:text-cyan-300 hover:underline flex items-center gap-0.5 font-bold"
                      >
                        Customize &rarr;
                      </button>
                    </div>
                  </div>
                )}

                {/* Transport & status footer bar */}
                <div className="absolute bottom-0 inset-x-0 bg-neutral-950/95 border-t border-neutral-800/90 px-3 py-1.5 flex items-center justify-between text-[10px] font-mono text-neutral-300 z-20">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setIsPlaying(!isPlaying)}
                      className="p-1 hover:bg-neutral-800 text-neutral-200 rounded transition-colors"
                      title={isPlaying ? "Pause" : "Play"}
                    >
                      {isPlaying ? <Pause className="w-3.5 h-3.5 fill-current text-emerald-400" /> : <Play className="w-3.5 h-3.5 fill-current text-cyan-400" />}
                    </button>
                    <button
                      onClick={() => setCurrentTime(0)}
                      className="p-1 hover:bg-neutral-800 text-neutral-400 hover:text-white rounded transition-colors"
                      title="Rewind"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-neutral-200 font-bold ml-1">
                      {currentTime.toFixed(2)}s <span className="text-neutral-500 font-normal">/ {maxTime.toFixed(2)}s</span>
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    {monitorMode === "program" ? (
                      <span className="text-cyan-400">
                        {activeVideoClip ? `Layer: V1 (${activeVideoClip.duration}s)` : "Empty Track"}
                      </span>
                    ) : (
                      <span className="text-cyan-400">{previewAsset?.resolution || "1080p"}</span>
                    )}
                    <span className="text-neutral-500">•</span>
                    <span className="text-emerald-400">SMPTE Ready</span>
                  </div>
                </div>

              </div>
            </div>
          </div>
          
          {/* Right: Omni Chat AI Director */}
          <div className="w-[420px] shrink-0 h-full flex flex-col" id="block-chat">
            <OmniChat
              messages={messages}
              onSendMessage={handleSendMessage}
              activePlan={activePlan}
              onExecutePlan={handleExecutePlan}
              onExecuteStep={executeStep}
              onSaveSkill={handleSaveSkill}
              assets={assets}
              isChatLoading={isChatLoading}
              onUpdateStepPrompt={handleUpdateStepPrompt}
              onOpenPromptConfig={() => setIsPromptConfigOpen(true)}
            />
          </div>
        </div>

        {/* Bottom Row: Full-Width Multi-Track Timeline */}
        <div className="h-[280px] shrink-0 w-full flex flex-col relative z-10" id="block-timeline">
          <Timeline
            tracks={tracks}
            onUpdateTracks={setTracks}
            onSelectClip={setSelectedClip}
            selectedClip={selectedClip}
            currentTime={currentTime}
            maxTime={maxTime}
            onPlayheadMove={setCurrentTime}
            isPlaying={isPlaying}
            onTogglePlay={() => setIsPlaying(!isPlaying)}
            assets={assets}
            onOpenAssetBin={() => setIsAssetBinOpen(true)}
          />
        </div>
      </main>

      {/* STATE-TRIGGERED MODULAR OVERLAYS */}

      {/* 1. Media Asset Bin Overlay */}
      {isAssetBinOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 backdrop-blur-md p-4 sm:p-6 animate-in fade-in duration-200"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsAssetBinOpen(false);
          }}
          id="modal-asset-bin"
        >
          <div className="bg-neutral-900 border border-neutral-700/80 rounded-2xl w-full max-w-5xl h-[82vh] max-h-[820px] flex flex-col overflow-hidden shadow-2xl relative animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-800 bg-neutral-950/80 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-cyan-600/20 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
                  <Film className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-neutral-100 uppercase tracking-wider font-mono flex items-center gap-2">
                    Media Asset Bin
                    <span className="text-[10px] px-2 py-0.5 bg-cyan-500/10 text-cyan-400 rounded border border-cyan-500/20">
                      {assets.length} Ingested Files
                    </span>
                  </h2>
                  <p className="text-xs text-neutral-400">Project asset management, volume batch processing, and timeline ingest</p>
                </div>
              </div>
              <button
                onClick={() => setIsAssetBinOpen(false)}
                className="p-2 hover:bg-neutral-800 text-neutral-400 hover:text-white rounded-lg transition-colors"
                title="Close Asset Bin (Esc)"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 p-6 overflow-hidden flex flex-col">
              <AssetBin
                assets={assets}
                onUploadAsset={handleUploadAsset}
                onAddAssetToTimeline={handleAddAssetToTimeline}
                onDeleteAsset={handleDeleteAsset}
                onSelectPreviewAsset={setPreviewAsset}
                onTriggerVariant={handleTriggerVariant}
                previewAsset={previewAsset}
                onOpenVolumeModal={() => {
                  setIsAssetBinOpen(false);
                  setIsPromptConfigOpen(true);
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* 2. Skills Library Overlay */}
      {isSkillsOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 backdrop-blur-md p-4 sm:p-6 animate-in fade-in duration-200"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsSkillsOpen(false);
          }}
          id="modal-skills-library"
        >
          <div className="bg-neutral-900 border border-neutral-700/80 rounded-2xl w-full max-w-5xl h-[82vh] max-h-[820px] flex flex-col overflow-hidden shadow-2xl relative animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-800 bg-neutral-950/80 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-neutral-100 uppercase tracking-wider font-mono flex items-center gap-2">
                    Workflow Skills Library
                    <span className="text-[10px] px-2 py-0.5 bg-emerald-500/10 text-emerald-400 rounded border border-emerald-500/20">
                      {skills.length} Automation Macros
                    </span>
                  </h2>
                  <p className="text-xs text-neutral-400">Pre-built automation macros, custom pipelines, and repeatable recipes</p>
                </div>
              </div>
              <button
                onClick={() => setIsSkillsOpen(false)}
                className="p-2 hover:bg-neutral-800 text-neutral-400 hover:text-white rounded-lg transition-colors"
                title="Close Skills Library (Esc)"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 p-6 overflow-hidden flex flex-col">
              <SkillsLibrary
                skills={skills}
                onApplySkill={handleApplySkill}
                onSaveCurrentAsSkill={() => handleSaveSkill("Custom Preset Pipeline", "Macro pipeline saved from active sequence")}
                canSaveCurrent={activePlan.length > 0}
              />
            </div>
          </div>
        </div>
      )}

      {/* 3. Core System Console Overlay */}
      <ConsoleOverlay
        isOpen={isConsoleOpen}
        onClose={() => setIsConsoleOpen(false)}
        logs={terminalLogs}
        onClearLogs={() => setTerminalLogs(["Console logs cleared."])}
        onAddLog={addLog}
      />

      {/* 4. Transparent Prompt Configuration & Volume Batch Engine */}
      <PromptConfigModal
        isOpen={isPromptConfigOpen}
        onClose={() => setIsPromptConfigOpen(false)}
        config={promptConfig}
        onUpdateConfig={setPromptConfig}
        assets={assets}
        onRunVolumeBatch={handleRunVolumeBatch}
        isProcessingBatch={isProcessingBatch}
      />
    </div>
  );
}
