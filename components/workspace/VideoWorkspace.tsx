'use client';

import React, { useState, useRef } from 'react';
import { useDropzone } from 'react-dropzone';
import { motion } from 'motion/react';
import {
  Film,
  Upload,
  Loader2,
  Zap,
  X,
  Maximize2,
  SlidersHorizontal,
  Sparkles,
  CheckCircle2,
  Trash2,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Layers,
  Volume2,
  Brain,
  Wand2,
  Dices
} from 'lucide-react';
import {
  VideoModel,
  StudioDomain,
  getChoreographiesForDomain
} from '@/lib/gemini';
import { VIDEO_MODELS, getModelCapabilities } from '@/lib/spicy';
import type { ImageFile } from '@/hooks/useREBE';
import { WorkspaceModal } from './WorkspaceModal';

interface VideoWorkspaceProps {
  images: ImageFile[];
  setImages: React.Dispatch<React.SetStateAction<ImageFile[]>>;
  onDrop: (files: File[]) => void;
  studioDomain: StudioDomain;
  videoModel: VideoModel;
  setVideoModel: (m: VideoModel) => void;
  setVeoOption: (o: any) => void;
  choreography: string;
  setChoreography: (c: string) => void;
  videoDuration: string;
  setVideoDuration: (d: string) => void;
  videoResolution: string;
  setVideoResolution: (r: string) => void;
  videoGenerateAudio: boolean;
  setVideoGenerateAudio: (v: boolean) => void;
  videoEnableThinking: boolean;
  setVideoEnableThinking: (v: boolean) => void;
  videoEnablePromptExpansion: boolean;
  setVideoEnablePromptExpansion: (v: boolean) => void;
  videoGenerationMode: 'cost' | 'speed' | 'quality';
  setVideoGenerationMode: (m: 'cost' | 'speed' | 'quality') => void;
  videoSeed: number | null;
  setVideoSeed: (s: number | null) => void;
  aspectRatio: string;
  setAspectRatio: (ar: any) => void;
  prompt: string;
  setPrompt: (p: string) => void;
  refineSource: 'original' | 'result';
  setRefineSource: (s: 'original' | 'result') => void;
  isProcessing: boolean;
  isImprovingPrompt: boolean;
  handleImprovePrompt: (p: string, mode?: 'create' | 'edit') => Promise<string>;
  pullTriggerMotion: (
    targetPrompt: string,
    targetVideoModel?: string,
    targetChoreography?: string,
    targetAspectRatio?: string,
    targetImgId?: string,
    sourceOverride?: 'original' | 'result',
    multiFrameConfig?: {
      endFrameImgId?: string | null;
      extraFrameImgIds?: string[];
      animateAll?: boolean;
      durationOverride?: string;
    }
  ) => void;
  processBatch: (ids?: string[]) => Promise<void>;
  openImageDetail: (img: ImageFile) => void;
  removeImage: (id: string) => void;
  setShowSettingsModal: (v: boolean) => void;
  onOpenBlueprints?: () => void;
}

export const VideoWorkspace: React.FC<VideoWorkspaceProps> = ({
  images,
  setImages,
  onDrop,
  studioDomain,
  videoModel,
  setVideoModel,
  setVeoOption,
  choreography,
  setChoreography,
  videoDuration,
  setVideoDuration,
  videoResolution,
  setVideoResolution,
  videoGenerateAudio,
  setVideoGenerateAudio,
  videoEnableThinking,
  setVideoEnableThinking,
  videoEnablePromptExpansion,
  setVideoEnablePromptExpansion,
  videoGenerationMode,
  setVideoGenerationMode,
  videoSeed,
  setVideoSeed,
  aspectRatio,
  setAspectRatio,
  prompt,
  setPrompt,
  refineSource,
  setRefineSource,
  isProcessing,
  isImprovingPrompt,
  handleImprovePrompt,
  pullTriggerMotion,
  processBatch,
  openImageDetail,
  removeImage,
  setShowSettingsModal,
  onOpenBlueprints
}) => {
  const [activePlateId, setActivePlateId] = useState<string | null>(null);
  const [endFrameId, setEndFrameId] = useState<string | null>(null);
  const [extraFrameIds, setExtraFrameIds] = useState<string[]>([]);
  const [isSetupModalOpen, setIsSetupModalOpen] = useState(false);
  const [desktopSidebarCollapsed, setDesktopSidebarCollapsed] = useState(false);
  const framePickerRef = useRef<HTMLInputElement>(null);

  const selectedPlate =
    images.find((i) => i.id === activePlateId) || images[0] || null;
  const effectiveEndFrame =
    endFrameId && endFrameId !== selectedPlate?.id
      ? images.find((i) => i.id === endFrameId) || null
      : null;

  const baseVideoSpec = getModelCapabilities(videoModel);
  const maxTotalFrames = baseVideoSpec.maxContextImages ?? 6;
  const maxExtraFrames = Math.max(1, maxTotalFrames - 1 - (effectiveEndFrame ? 1 : 0));

  const effectiveExtraFrames = extraFrameIds
    .map((id) => images.find((i) => i.id === id))
    .filter(
      (img): img is ImageFile =>
        Boolean(img) && img!.id !== selectedPlate?.id && img!.id !== effectiveEndFrame?.id
    )
    .slice(0, maxExtraFrames);

  const unrenderedCount = images.filter(
    (img) =>
      img.status !== 'processing' &&
      img.status !== 'queued' &&
      !(img.status === 'completed' && img.mediaType === 'video')
  ).length;

  const hasMultiRefSelected = Boolean(effectiveEndFrame || effectiveExtraFrames.length > 0);
  const activeCapKey =
    videoModel === 'seed' && hasMultiRefSelected
      ? 'bytedance/seedance-2.5/reference-to-video'
      : videoModel;
  const videoSpec = getModelCapabilities(activeCapKey);
  const supportedRatios =
    videoSpec.supportedAspectRatios && videoSpec.supportedAspectRatios.length > 0
      ? videoSpec.supportedAspectRatios
      : ['16:9', '9:16'];
  const effectiveRatio = supportedRatios.includes(aspectRatio)
    ? aspectRatio
    : videoSpec.defaultAspectRatio || '16:9';

  const supportedResolutions =
    videoSpec.supportedResolutions && videoSpec.supportedResolutions.length > 0
      ? videoSpec.supportedResolutions
      : ['720p'];
  const effectiveResolution = supportedResolutions.includes(videoResolution.toLowerCase())
    ? videoResolution.toLowerCase()
    : videoSpec.defaultResolution || supportedResolutions[0];

  const minDurSec = videoSpec.minDurationSec ?? 2;
  const maxDurSec =
    videoModel === 'omni' && effectiveEndFrame
      ? videoSpec.interpolationMaxDurationSec ?? 10
      : videoSpec.maxDurationSec ?? 30;
  const isAutoDuration = Boolean(videoSpec.supportsAutoDuration && videoDuration === 'auto');
  const parsedDurationSec = parseInt(String(videoDuration || '').replace(/[^\d]/g, ''), 10);
  const effectiveDurationSec = Number.isNaN(parsedDurationSec)
    ? parseInt((videoSpec.defaultDuration || `${minDurSec}s`).replace(/[^\d]/g, ''), 10) || minDurSec
    : Math.max(minDurSec, Math.min(maxDurSec, parsedDurationSec));
  const effectiveDurationLabel = isAutoDuration ? 'Auto' : `${effectiveDurationSec}s`;

  const modelOptions = videoSpec.supportedOptions || {};
  const hasAnyModelOptions = Boolean(
    modelOptions.generationMode ||
      modelOptions.audio ||
      modelOptions.thinking ||
      modelOptions.promptExpansion ||
      modelOptions.seed
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'image/*': [], 'video/*': [] }
  });

  const engineMeta =
    VIDEO_MODELS[videoModel as keyof typeof VIDEO_MODELS] || VIDEO_MODELS.pvid;

  const totalAssignedFrames =
    (selectedPlate ? 1 : 0) +
    (effectiveEndFrame ? 1 : 0) +
    effectiveExtraFrames.length;

  const toggleEndFrame = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (selectedPlate?.id === id) return;
    setExtraFrameIds((prev) => prev.filter((x) => x !== id));
    setEndFrameId((prev) => (prev === id ? null : id));
  };

  const toggleExtraFrame = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (selectedPlate?.id === id) return;
    if (effectiveEndFrame?.id === id) setEndFrameId(null);
    setExtraFrameIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      const cap = Math.max(1, maxTotalFrames - 1 - (effectiveEndFrame ? 1 : 0));
      return [...prev, id].slice(0, cap);
    });
  };

  const linkAllFramesUpToCap = () => {
    if (!selectedPlate) return;
    const candidates = images
      .filter((img) => img.id !== selectedPlate.id && img.id !== effectiveEndFrame?.id)
      .slice(0, maxExtraFrames)
      .map((img) => img.id);
    setExtraFrameIds(candidates);
  };

  const runAnimate = () => {
    if (selectedPlate) {
      pullTriggerMotion(
        prompt,
        videoModel,
        choreography,
        effectiveRatio,
        selectedPlate.id,
        refineSource,
        {
          endFrameImgId: effectiveEndFrame?.id || null,
          extraFrameImgIds: effectiveExtraFrames.map((f) => f.id)
        }
      );
    } else {
      processBatch();
    }
  };

  const runAnimateAll = () => {
    pullTriggerMotion(
      prompt,
      videoModel,
      choreography,
      effectiveRatio,
      undefined,
      refineSource,
      { animateAll: true }
    );
  };

  const primaryAnimateLabel = effectiveEndFrame
    ? effectiveExtraFrames.length > 0
      ? `Interpolate ${totalAssignedFrames} Frames`
      : 'Interpolate Start → End'
    : effectiveExtraFrames.length > 0
      ? `Animate ${totalAssignedFrames} Frames`
      : selectedPlate
        ? 'Animate Active Image'
        : 'Animate Batch';

  const renderVideoControls = (inModal: boolean) => (
    <div className="flex flex-col gap-3.5">
      <div className="p-3.5 bg-neutral-950 text-white rounded-2xl border border-white/10 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Film size={15} className="text-purple-400" />
            <span className="text-xs font-black uppercase tracking-wider">
              Video Motion Studio
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowSettingsModal(true)}
            className="text-[9px] font-mono text-purple-300 hover:text-white flex items-center gap-1 cursor-pointer"
          >
            <SlidersHorizontal size={10} />
            <span>Config</span>
          </button>
        </div>

        <p className="text-[10px] font-mono tabular-nums text-gray-400">
          {engineMeta.name} · {effectiveRatio} · {effectiveDurationLabel} · {effectiveResolution.toUpperCase()}
        </p>

        <div className="grid grid-cols-5 gap-1 pt-1">
          {([
            { id: 'pvid', label: 'P-VID 2' },
            { id: 'omni', label: 'OMNI' },
            { id: 'h3', label: 'H3' },
            { id: 'seed', label: 'SEED' },
            { id: 'wan3', label: 'WAN3' }
          ] as const).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setVideoModel(m.id as VideoModel);
                setVeoOption(m.id);
              }}
              className={`py-1.5 rounded-lg border text-[8.5px] font-black uppercase transition-all cursor-pointer ${
                videoModel === m.id
                  ? 'bg-purple-600 text-white border-purple-500'
                  : 'bg-white/5 text-gray-400 border-white/10 hover:text-white'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* Source Buffer, Aspect Ratio, Resolution & Duration */}
      <section className="p-3 bg-gray-50 rounded-xl border border-border space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[9.5px] font-black uppercase tracking-wider text-gray-600">
            Source Frame Buffer
          </span>
          <div className="flex bg-white p-0.5 rounded-lg border border-border">
            <button
              type="button"
              onClick={() => setRefineSource('original')}
              className={`px-2 py-1 rounded text-[8.5px] font-bold uppercase cursor-pointer ${
                refineSource === 'original'
                  ? 'bg-black text-white'
                  : 'text-gray-500 hover:text-black'
              }`}
            >
              Original
            </button>
            <button
              type="button"
              onClick={() => setRefineSource('result')}
              className={`px-2 py-1 rounded text-[8.5px] font-bold uppercase cursor-pointer ${
                refineSource === 'result'
                  ? 'bg-black text-white'
                  : 'text-gray-500 hover:text-black'
              }`}
            >
              Result
            </button>
          </div>
        </div>

        {/* Aspect Ratio */}
        <div className="space-y-1">
          <label className="text-[8.5px] font-black uppercase tracking-wider text-gray-500">
            Aspect Ratio
          </label>
          <div className="flex flex-wrap gap-1">
            {supportedRatios.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setAspectRatio(r)}
                className={`flex-1 min-w-[44px] py-1 px-1.5 rounded border text-[8.5px] font-mono font-bold cursor-pointer ${
                  effectiveRatio === r
                    ? 'bg-purple-600 text-white border-purple-600'
                    : 'bg-white text-gray-600 border-border hover:border-gray-400'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        {/* Output Resolution */}
        <div className="space-y-1">
          <label className="text-[8.5px] font-black uppercase tracking-wider text-gray-500">
            Resolution
          </label>
          <div className="flex flex-wrap gap-1">
            {supportedResolutions.map((resOpt) => (
              <button
                key={resOpt}
                type="button"
                onClick={() => setVideoResolution(resOpt)}
                className={`flex-1 min-w-[46px] py-1 px-1.5 rounded border text-[8.5px] font-mono font-bold uppercase cursor-pointer ${
                  effectiveResolution === resOpt
                    ? 'bg-purple-600 text-white border-purple-600'
                    : 'bg-white text-gray-600 border-border hover:border-gray-400'
                }`}
              >
                {resOpt === '2k' || resOpt === '4k' ? resOpt.toUpperCase() : resOpt}
              </button>
            ))}
          </div>
        </div>

        {/* Duration Slider + Optional Auto Toggle */}
        <div className="space-y-1.5 pt-0.5 border-t border-border/70">
          <div className="flex items-center justify-between gap-2">
            <label className="text-[8.5px] font-black uppercase tracking-wider text-gray-500">
              Duration ({minDurSec}–{maxDurSec}s)
            </label>
            <div className="flex items-center gap-1">
              {videoSpec.supportsAutoDuration && (
                <button
                  type="button"
                  onClick={() =>
                    setVideoDuration(isAutoDuration ? `${effectiveDurationSec}s` : 'auto')
                  }
                  className={`px-2 py-0.5 rounded border text-[8.5px] font-mono font-bold uppercase cursor-pointer ${
                    isAutoDuration
                      ? 'bg-purple-600 text-white border-purple-600'
                      : 'bg-white text-gray-600 border-border hover:border-gray-400'
                  }`}
                >
                  Auto
                </button>
              )}
              <span className="px-2 py-0.5 rounded bg-white border border-border text-[9px] font-mono font-bold text-black tabular-nums min-w-[40px] text-center">
                {effectiveDurationLabel}
              </span>
            </div>
          </div>

          <input
            type="range"
            min={minDurSec}
            max={maxDurSec}
            step={1}
            value={effectiveDurationSec}
            onChange={(e) => setVideoDuration(`${parseInt(e.target.value, 10)}s`)}
            className="w-full accent-purple-600 cursor-pointer"
          />

          <div className="flex justify-between text-[8px] font-mono text-gray-400 tabular-nums">
            <span>{minDurSec}s</span>
            <span>{Math.round((minDurSec + maxDurSec) / 2)}s</span>
            <span>{maxDurSec}s</span>
          </div>

          {videoModel === 'omni' && effectiveEndFrame && (
            <p className="text-[8px] font-mono text-purple-700 leading-tight">
              Omni 1.2 caps 2-frame Start → End interpolation at 10s (supports up to 15s for single-frame or storyboard).
            </p>
          )}
        </div>
      </section>

      {/* Model-Specific Options (Generation Mode / Audio / Thinking / Prompt Expansion / Seed) */}
      {hasAnyModelOptions && (
        <section className="p-3 bg-gray-50 rounded-xl border border-border space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[9.5px] font-black uppercase tracking-wider text-gray-600">
              {engineMeta.badge} Options
            </span>
          </div>

          {modelOptions.generationMode && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold text-gray-700">Generation Mode</span>
                <span className="text-[8px] font-mono text-gray-400 uppercase">
                  {videoGenerationMode === 'cost'
                    ? 'Lowest Cost'
                    : videoGenerationMode === 'quality'
                      ? 'Max Fidelity'
                      : 'Balanced Fast'}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {([
                  { id: 'cost', label: 'Cost', sub: 'Budget' },
                  { id: 'speed', label: 'Speed', sub: 'Fast' },
                  { id: 'quality', label: 'Quality', sub: 'Pro' }
                ] as const).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setVideoGenerationMode(m.id)}
                    className={`py-1.5 px-1 rounded-lg border text-center transition-all cursor-pointer ${
                      videoGenerationMode === m.id
                        ? 'bg-purple-600 text-white border-purple-600'
                        : 'bg-white text-gray-600 border-border hover:border-gray-400'
                    }`}
                  >
                    <div className="text-[8.5px] font-black uppercase">{m.label}</div>
                    <div
                      className={`text-[7.5px] font-mono ${
                        videoGenerationMode === m.id ? 'text-purple-100' : 'text-gray-400'
                      }`}
                    >
                      {m.sub}
                    </div>
                  </button>
                ))}
              </div>
              {videoGenerationMode === 'quality' && hasMultiRefSelected && (
                <p className="text-[8px] font-mono text-purple-700 leading-tight">
                  Multi-reference P-Video runs in Speed mode automatically when Quality is selected.
                </p>
              )}
            </div>
          )}

          {modelOptions.audio && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold text-gray-700 flex items-center gap-1.5">
                <Volume2 size={12} className="text-purple-600" />
                <span>Generate Audio</span>
              </span>
              <button
                type="button"
                aria-pressed={videoGenerateAudio}
                onClick={() => setVideoGenerateAudio(!videoGenerateAudio)}
                className={`px-2.5 py-1 rounded-lg text-[8.5px] font-mono font-bold uppercase cursor-pointer transition-all ${
                  videoGenerateAudio
                    ? 'bg-purple-600 text-white'
                    : 'bg-white text-gray-500 border border-border'
                }`}
              >
                {videoGenerateAudio ? 'On' : 'Off'}
              </button>
            </div>
          )}

          {modelOptions.thinking && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold text-gray-700 flex items-center gap-1.5">
                <Brain size={12} className="text-purple-600" />
                <span>Deep Thinking</span>
              </span>
              <button
                type="button"
                aria-pressed={videoEnableThinking}
                onClick={() => setVideoEnableThinking(!videoEnableThinking)}
                className={`px-2.5 py-1 rounded-lg text-[8.5px] font-mono font-bold uppercase cursor-pointer transition-all ${
                  videoEnableThinking
                    ? 'bg-purple-600 text-white'
                    : 'bg-white text-gray-500 border border-border'
                }`}
              >
                {videoEnableThinking ? 'On' : 'Off'}
              </button>
            </div>
          )}

          {modelOptions.promptExpansion && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold text-gray-700 flex items-center gap-1.5">
                <Wand2 size={12} className="text-purple-600" />
                <span>Prompt Expansion</span>
              </span>
              <button
                type="button"
                aria-pressed={videoEnablePromptExpansion}
                onClick={() => setVideoEnablePromptExpansion(!videoEnablePromptExpansion)}
                className={`px-2.5 py-1 rounded-lg text-[8.5px] font-mono font-bold uppercase cursor-pointer transition-all ${
                  videoEnablePromptExpansion
                    ? 'bg-purple-600 text-white'
                    : 'bg-white text-gray-500 border border-border'
                }`}
              >
                {videoEnablePromptExpansion ? 'On' : 'Off'}
              </button>
            </div>
          )}

          {modelOptions.seed && (
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/60">
              <span className="text-[10px] font-semibold text-gray-700">Seed</span>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min={0}
                  max={2147483647}
                  value={videoSeed === null ? '' : videoSeed}
                  placeholder="Auto"
                  onChange={(e) => {
                    const val = e.target.value.trim();
                    if (!val) {
                      setVideoSeed(null);
                    } else {
                      const num = parseInt(val, 10);
                      if (!Number.isNaN(num) && num >= 0) setVideoSeed(num);
                    }
                  }}
                  className="w-24 bg-white border border-border rounded-lg px-2 py-1 text-[9.5px] font-mono text-right outline-none focus:border-purple-600"
                />
                <button
                  type="button"
                  onClick={() => setVideoSeed(Math.floor(Math.random() * 999999999))}
                  className="p-1.5 bg-white hover:bg-gray-100 border border-border rounded-lg text-gray-600 hover:text-black cursor-pointer"
                  title="Randomize seed"
                >
                  <Dices size={12} />
                </button>
                {videoSeed !== null && (
                  <button
                    type="button"
                    onClick={() => setVideoSeed(null)}
                    className="p-1.5 bg-white hover:bg-gray-100 border border-border rounded-lg text-gray-500 hover:text-black cursor-pointer"
                    title="Reset seed to Auto"
                  >
                    <X size={11} />
                  </button>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Camera Flight Choreographies */}
      <section className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[9.5px] font-black uppercase tracking-wider text-gray-600">
            Camera Motion Presets
          </span>
          {choreography && (
            <button
              type="button"
              onClick={() => setChoreography('')}
              className="text-[8.5px] font-bold text-gray-400 hover:text-black uppercase cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {getChoreographiesForDomain(studioDomain).map((ch) => {
            const isSelected = choreography === ch.id;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => setChoreography(isSelected ? '' : ch.id)}
                className={`p-2 rounded-xl border text-left transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-black text-white border-black'
                    : 'bg-white text-gray-700 border-border hover:border-gray-400'
                }`}
              >
                <div
                  className={`text-[8.5px] font-black uppercase ${
                    isSelected ? 'text-purple-300' : 'text-black'
                  }`}
                >
                  {ch.badge}
                </div>
                <div
                  className={`text-[8px] line-clamp-1 ${
                    isSelected ? 'text-gray-300' : 'text-gray-500'
                  }`}
                >
                  {ch.description}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Editable Motion Prompt */}
      <section className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label className="text-[9.5px] font-black uppercase tracking-wider text-gray-600">
            Motion Directive
          </label>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={async () => {
                if (!prompt.trim() || isImprovingPrompt) return;
                const polished = await handleImprovePrompt(prompt, 'edit');
                setPrompt(polished);
              }}
              disabled={isImprovingPrompt || !prompt.trim()}
              className="px-2 py-1 bg-purple-100 hover:bg-purple-200 text-purple-800 disabled:opacity-40 rounded text-[8.5px] font-bold uppercase flex items-center gap-1 cursor-pointer"
            >
              {isImprovingPrompt ? (
                <Loader2 size={10} className="animate-spin" />
              ) : (
                <Sparkles size={10} />
              )}
              <span>Polish</span>
            </button>
            {onOpenBlueprints && (
              <button
                type="button"
                onClick={onOpenBlueprints}
                className="px-2 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded text-[8.5px] font-bold uppercase flex items-center gap-1 cursor-pointer"
                title="Open Video Prompt Stack & Blueprints"
              >
                <Layers size={10} />
                <span>Blueprints</span>
              </button>
            )}
          </div>
        </div>
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          rows={3}
          placeholder="Steadicam orbits so slowly its hardly noticeable in the direction that subjects nose is pointing ..."
          className="w-full bg-bg border border-border rounded-xl p-3 text-xs resize-y focus:border-purple-600 focus:outline-hidden"
        />
      </section>

      {/* Animate CTA */}
      <div className={inModal ? 'pt-1 space-y-2' : 'mt-auto pt-2 space-y-2'}>
        <button
          type="button"
          onClick={() => {
            runAnimate();
            if (inModal) setIsSetupModalOpen(false);
          }}
          disabled={isProcessing || (!selectedPlate && images.length === 0)}
          className="w-full bg-purple-600 hover:bg-purple-500 disabled:bg-gray-200 disabled:text-gray-400 text-white font-black uppercase tracking-[0.12em] text-xs py-3.5 rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer"
        >
          {isProcessing ? (
            <>
              <Loader2 size={15} className="animate-spin" />
              <span>Rendering Video...</span>
            </>
          ) : (
            <>
              <Zap size={15} />
              <span>{primaryAnimateLabel}</span>
            </>
          )}
        </button>

        {unrenderedCount > 1 && (
          <button
            type="button"
            onClick={() => {
              runAnimateAll();
              if (inModal) setIsSetupModalOpen(false);
            }}
            disabled={isProcessing}
            className="w-full bg-neutral-900 hover:bg-black disabled:bg-gray-100 disabled:text-gray-400 text-white font-bold uppercase tracking-wider text-[10px] py-2.5 rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Layers size={13} />
            <span>Batch Animate All ({unrenderedCount}) Separately</span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <main className="flex-1 flex flex-col lg:flex-row overflow-hidden pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-0">
      <input
        ref={framePickerRef}
        type="file"
        accept="image/*,video/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onDrop(Array.from(e.target.files));
            e.target.value = '';
          }
        }}
      />

      {/* DESKTOP LEFT SIDEBAR */}
      {!desktopSidebarCollapsed && (
        <aside className="hidden lg:flex control-rail border-r border-border bg-white p-5 flex-col overflow-y-auto shrink-0">
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-border">
            <span className="text-[10px] font-black uppercase tracking-widest text-gray-500">
              Motion Controls
            </span>
            <button
              type="button"
              onClick={() => setDesktopSidebarCollapsed(true)}
              className="p-1 text-gray-400 hover:text-black rounded-lg hover:bg-gray-100 cursor-pointer"
              title="Collapse sidebar to give full width to video player"
            >
              <PanelLeftClose size={15} />
            </button>
          </div>
          {renderVideoControls(false)}
        </aside>
      )}

      {/* RIGHT AREA: STAGED VIDEO PLAYER & DROPZONE FIRST */}
      <div className="flex-1 flex flex-col min-w-0 bg-[#F8F9FA]">
        {images.length === 0 ? (
          <div
            {...getRootProps()}
            className={`flex-1 flex flex-col items-center justify-center p-5 sm:p-8 transition-all ${
              isDragActive ? 'bg-purple-50' : ''
            }`}
          >
            <input {...getInputProps()} />
            <div className="w-36 h-36 sm:w-44 sm:h-44 rounded-3xl border-2 border-dashed border-gray-300 bg-white flex flex-col items-center justify-center mb-4 sm:mb-5">
              <Upload className="w-9 h-9 sm:w-10 sm:h-10 mb-2.5 text-purple-500" />
              <p className="text-[10px] font-black uppercase tracking-widest text-gray-500 text-center px-4">
                Drop Frames to Animate
              </p>
            </div>
            <div className="text-center space-y-2.5 max-w-md">
              <h1 className="font-display font-black text-3xl sm:text-4xl tracking-tight uppercase text-black">
                VIDEO <span className="text-purple-600">MOTION</span>
              </h1>
              <p className="text-xs text-gray-500">
                Upload starting frames or use results from Photo / Swap / Dress-Up, then stage
                camera animations here.
              </p>
              <div className="pt-2 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  className="px-5 py-2.5 bg-black text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-purple-600 transition-all cursor-pointer"
                >
                  Select Frames
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsSetupModalOpen(true);
                  }}
                  className="lg:hidden px-4 py-2.5 bg-purple-100 text-purple-900 border border-purple-200 rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                >
                  <SlidersHorizontal size={13} />
                  <span>Motion Setup</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col min-w-0 overflow-y-auto p-3 sm:p-6 gap-4 sm:gap-5">
            {desktopSidebarCollapsed && (
              <div className="hidden lg:flex items-center justify-between bg-white px-4 py-2.5 rounded-xl border border-border">
                <button
                  type="button"
                  onClick={() => setDesktopSidebarCollapsed(false)}
                  className="px-2.5 py-1.5 rounded-lg bg-gray-100 hover:bg-black hover:text-white text-[9.5px] font-black uppercase flex items-center gap-1 cursor-pointer"
                >
                  <PanelLeftOpen size={13} />
                  <span>Sidebar</span>
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsSetupModalOpen(true)}
                    className="px-3 py-1.5 bg-neutral-900 text-white rounded-lg text-[9.5px] font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                  >
                    <SlidersHorizontal size={12} />
                    <span>Motion Setup ({engineMeta.name})</span>
                  </button>
                  <button
                    type="button"
                    onClick={runAnimate}
                    disabled={isProcessing}
                    className="px-4 py-1.5 bg-purple-600 hover:bg-purple-500 text-white rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                  >
                    <Zap size={12} />
                    <span>Animate</span>
                  </button>
                </div>
              </div>
            )}

            {/* Active Stage Preview */}
            {selectedPlate && (
              <div className="bg-black rounded-2xl border border-neutral-800 overflow-hidden flex flex-col md:flex-row">
                <div className="flex-1 flex flex-col items-center justify-center bg-black p-3 sm:p-4 min-h-[200px] gap-3">
                  {selectedPlate.mediaType === 'video' && selectedPlate.resultPreview ? (
                    <video
                      src={selectedPlate.resultPreview}
                      controls
                      autoPlay
                      loop
                      playsInline
                      className="max-h-[300px] max-w-full rounded-xl"
                    />
                  ) : (
                    <img
                      src={
                        refineSource === 'result' && selectedPlate.resultPreview
                          ? selectedPlate.resultPreview
                          : selectedPlate.preview
                      }
                      alt={selectedPlate.file.name}
                      className="max-h-[280px] max-w-full object-contain rounded-xl"
                    />
                  )}

                  {/* Multi-Frame Keyframe & Storyboard Strip */}
                  {(effectiveEndFrame || effectiveExtraFrames.length > 0) && (
                    <div className="w-full flex items-center gap-2 flex-wrap justify-center px-2 py-2 bg-white/5 border border-white/10 rounded-xl">
                      <div className="flex items-center gap-1.5 bg-purple-600/25 border border-purple-500/50 rounded-lg p-1 pr-2">
                        <img
                          src={
                            refineSource === 'result' && selectedPlate.resultPreview
                              ? selectedPlate.resultPreview
                              : selectedPlate.preview
                          }
                          alt="Start frame"
                          className="w-8 h-8 rounded object-cover"
                        />
                        <span className="text-[9px] font-mono font-bold text-purple-200 uppercase">
                          1 · Start
                        </span>
                      </div>

                      {effectiveExtraFrames.map((extra, idx) => (
                        <div
                          key={extra.id}
                          className="flex items-center gap-1.5 bg-amber-500/20 border border-amber-400/50 rounded-lg p-1 pr-1.5"
                        >
                          <img
                            src={
                              refineSource === 'result' && extra.resultPreview
                                ? extra.resultPreview
                                : extra.preview
                            }
                            alt="Ref frame"
                            className="w-8 h-8 rounded object-cover"
                          />
                          <span className="text-[9px] font-mono font-bold text-amber-200 uppercase">
                            Ref {idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleExtraFrame(extra.id)}
                            className="p-0.5 text-amber-200/70 hover:text-white cursor-pointer"
                            title="Remove reference frame"
                          >
                            <X size={10} />
                          </button>
                        </div>
                      ))}

                      {effectiveEndFrame && (
                        <div className="flex items-center gap-1.5 bg-emerald-500/20 border border-emerald-400/50 rounded-lg p-1 pr-1.5">
                          <img
                            src={
                              refineSource === 'result' && effectiveEndFrame.resultPreview
                                ? effectiveEndFrame.resultPreview
                                : effectiveEndFrame.preview
                            }
                            alt="End frame"
                            className="w-8 h-8 rounded object-cover"
                          />
                          <span className="text-[9px] font-mono font-bold text-emerald-200 uppercase">
                            Last · End
                          </span>
                          <button
                            type="button"
                            onClick={() => setEndFrameId(null)}
                            className="p-0.5 text-emerald-200/70 hover:text-white cursor-pointer"
                            title="Clear end frame"
                          >
                            <X size={10} />
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="w-full md:w-72 p-4 sm:p-5 border-t md:border-t-0 md:border-l border-white/10 text-white flex flex-col justify-between gap-3">
                  <div className="space-y-1.5">
                    <span className="text-[9px] font-mono uppercase text-purple-400 font-bold">
                      Staged Video · {totalAssignedFrames} {totalAssignedFrames === 1 ? 'Frame' : 'Frames'} ({refineSource.toUpperCase()})
                    </span>
                    <h3 className="text-sm font-bold truncate">
                      {selectedPlate.title || selectedPlate.file.name}
                    </h3>
                    <p className="text-[10px] font-mono text-gray-400">
                      Status: {selectedPlate.status.toUpperCase()}
                    </p>
                    {selectedPlate.status === 'error' && selectedPlate.error && (
                      <p className="text-[10px] font-mono text-red-300 bg-red-950/60 border border-red-500/30 rounded-lg p-2">
                        {selectedPlate.error}
                      </p>
                    )}
                    {images.length > 1 && !effectiveEndFrame && effectiveExtraFrames.length === 0 && (
                      <p className="text-[10px] text-gray-400 leading-snug pt-1">
                        Tip: Click <span className="text-emerald-300 font-bold">End</span> or <span className="text-amber-300 font-bold">+Ref</span> on any frame below to interpolate 1st→Last or combine up to {maxTotalFrames} frames with {engineMeta.name}.
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openImageDetail(selectedPlate)}
                      className="flex-1 py-2 bg-white/10 hover:bg-white/20 text-white rounded-lg text-[10px] font-bold uppercase flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Maximize2 size={12} />
                      <span>Inspect</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => removeImage(selectedPlate.id)}
                      className="p-2 bg-white/10 hover:bg-red-600 text-white rounded-lg cursor-pointer"
                      title="Remove Image"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Frames & Video Queue Grid */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="font-mono tabular-nums text-[10px] font-bold uppercase text-gray-600">
                  Source Frames &amp; Videos · {images.length} Items · {engineMeta.badge} Cap: {maxTotalFrames} Frames
                  {(effectiveEndFrame || effectiveExtraFrames.length > 0) && (
                    <span className="ml-2 text-purple-700">
                      · {totalAssignedFrames}/{maxTotalFrames} Linked
                    </span>
                  )}
                </span>
                <div className="flex items-center gap-3">
                  {images.length > 1 && effectiveExtraFrames.length < Math.min(images.length - 1, maxExtraFrames) && (
                    <button
                      type="button"
                      onClick={linkAllFramesUpToCap}
                      className="text-[9px] font-bold uppercase text-amber-600 hover:text-black cursor-pointer"
                    >
                      Link Storyboard (Up to {maxTotalFrames})
                    </button>
                  )}
                  {(effectiveEndFrame || effectiveExtraFrames.length > 0) && (
                    <button
                      type="button"
                      onClick={() => {
                        setEndFrameId(null);
                        setExtraFrameIds([]);
                      }}
                      className="text-[9px] font-bold uppercase text-purple-600 hover:text-black cursor-pointer"
                    >
                      Clear Linked Frames
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setImages([]);
                      setEndFrameId(null);
                      setExtraFrameIds([]);
                    }}
                    disabled={isProcessing}
                    className="text-[9px] font-bold uppercase text-gray-400 hover:text-red-500 cursor-pointer"
                  >
                    Clear Queue
                  </button>
                </div>
              </div>

              <div className="media-grid">
                {images.map((img) => {
                  const isStart = selectedPlate?.id === img.id;
                  const isEnd = effectiveEndFrame?.id === img.id;
                  const extraIndex = effectiveExtraFrames.findIndex((f) => f.id === img.id);
                  const isExtra = extraIndex >= 0;

                  return (
                    <motion.div
                      key={img.id}
                      onClick={() => {
                        setActivePlateId(img.id);
                        if (endFrameId === img.id) setEndFrameId(null);
                        setExtraFrameIds((prev) => prev.filter((x) => x !== img.id));
                      }}
                      className={`gallery-tile group relative aspect-video bg-white rounded-xl overflow-hidden border transition-all cursor-pointer ${
                        isStart
                          ? 'ring-2 ring-purple-600 border-purple-600'
                          : isEnd
                            ? 'ring-2 ring-emerald-500 border-emerald-500'
                            : isExtra
                              ? 'ring-2 ring-amber-400 border-amber-400'
                              : 'border-border hover:border-gray-400'
                      }`}
                    >
                      {img.mediaType === 'video' && img.resultPreview ? (
                        <video
                          src={img.resultPreview}
                          muted
                          playsInline
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <img
                          src={img.resultPreview || img.preview}
                          loading="lazy"
                          decoding="async"
                          alt={img.file.name}
                          className="w-full h-full object-cover"
                        />
                      )}

                      {img.status === 'processing' && (
                        <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                          <Loader2 className="w-6 h-6 animate-spin text-purple-300" />
                        </div>
                      )}

                      {img.status === 'error' && (
                        <div className="absolute inset-0 bg-black/80 p-2 flex flex-col items-center justify-center text-center gap-1.5 z-10">
                          <p className="text-[8.5px] font-mono text-red-200 line-clamp-2 leading-tight">
                            {img.error || 'Video failed'}
                          </p>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              pullTriggerMotion(
                                prompt,
                                videoModel,
                                choreography,
                                effectiveRatio,
                                img.id,
                                refineSource
                              );
                            }}
                            className="px-2 py-0.5 bg-white hover:bg-purple-500 hover:text-white text-black rounded text-[8px] font-black uppercase cursor-pointer"
                          >
                            Retry
                          </button>
                        </div>
                      )}

                      {/* Top-left role & status badge */}
                      <div className="absolute top-1.5 left-1.5 flex items-center gap-1 z-10 pointer-events-none font-mono text-[8px] font-black uppercase">
                        {isStart && (
                          <span className="bg-purple-600 text-white px-1.5 py-0.5 rounded shadow">
                            Start
                          </span>
                        )}
                        {isEnd && (
                          <span className="bg-emerald-600 text-white px-1.5 py-0.5 rounded shadow">
                            End
                          </span>
                        )}
                        {isExtra && (
                          <span className="bg-amber-400 text-black px-1.5 py-0.5 rounded shadow">
                            Ref {extraIndex + 1}
                          </span>
                        )}
                        {img.status === 'completed' && img.mediaType === 'video' && (
                          <span className="bg-black/80 text-purple-300 px-1.5 py-0.5 rounded flex items-center gap-1">
                            <CheckCircle2 size={8} /> Video
                          </span>
                        )}
                      </div>

                      {/* Multi-frame quick assignment buttons on non-Start frames */}
                      {!isStart && img.status !== 'processing' && img.status !== 'error' && (
                        <div className="absolute bottom-1.5 left-1.5 flex items-center gap-1 z-10 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                          <button
                            type="button"
                            onClick={(e) => toggleEndFrame(img.id, e)}
                            className={`px-1.5 py-0.5 rounded text-[8px] font-mono font-black uppercase cursor-pointer shadow ${
                              isEnd
                                ? 'bg-emerald-500 text-white'
                                : 'bg-black/75 text-emerald-300 hover:bg-emerald-500 hover:text-white'
                            }`}
                            title="Set as End / Last Frame (1st→Last)"
                          >
                            {isEnd ? '✓ End' : 'End'}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => toggleExtraFrame(img.id, e)}
                            className={`px-1.5 py-0.5 rounded text-[8px] font-mono font-black uppercase cursor-pointer shadow ${
                              isExtra
                                ? 'bg-amber-400 text-black'
                                : 'bg-black/75 text-amber-300 hover:bg-amber-400 hover:text-black'
                            }`}
                            title={`Add as extra storyboard reference frame (up to ${maxTotalFrames} total with ${engineMeta.name})`}
                          >
                            {isExtra ? `✓ Ref` : '+Ref'}
                          </button>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeImage(img.id);
                        }}
                        className="absolute top-1.5 right-1.5 p-1 bg-black/60 text-white rounded sm:opacity-0 sm:group-hover:opacity-100 hover:bg-red-600 cursor-pointer z-20"
                      >
                        <X size={10} />
                      </button>
                    </motion.div>
                  );
                })}

                <div
                  {...getRootProps()}
                  className="aspect-video rounded-xl border-2 border-dashed border-gray-300 flex flex-col items-center justify-center gap-1.5 hover:border-purple-600 hover:bg-purple-50/40 cursor-pointer"
                >
                  <input {...getInputProps()} />
                  <Upload size={18} className="text-gray-400" />
                  <span className="text-[9px] font-black uppercase text-gray-500">
                    Add Frames
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* MOBILE BOTTOM COMMAND DOCK */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-border px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] flex items-center gap-2 shadow-lg">
        <button
          type="button"
          onClick={() => setIsSetupModalOpen(true)}
          className="min-h-[44px] px-3 py-2 bg-neutral-950 text-white rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 shrink-0 cursor-pointer"
        >
          <SlidersHorizontal size={13} className="text-purple-400" />
          <span>Motion Setup</span>
        </button>

        <button
          type="button"
          onClick={() => framePickerRef.current?.click()}
          className="min-h-[44px] px-2.5 py-2 bg-gray-100 text-black rounded-xl flex items-center justify-center shrink-0 cursor-pointer"
          title="Add Frames"
        >
          <Plus size={16} />
        </button>

        <button
          type="button"
          onClick={runAnimate}
          disabled={isProcessing || (!selectedPlate && images.length === 0)}
          className="flex-1 min-h-[44px] px-3 py-2 bg-purple-600 hover:bg-purple-500 disabled:bg-gray-200 disabled:text-gray-400 text-white rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          {isProcessing ? (
            <Loader2 size={14} className="animate-spin" />
          ) : (
            <Zap size={14} />
          )}
          <span>
            {isProcessing
              ? 'Rendering...'
              : effectiveEndFrame
                ? `Start → End (${totalAssignedFrames})`
                : effectiveExtraFrames.length > 0
                  ? `Animate (${totalAssignedFrames})`
                  : 'Animate'}
          </span>
        </button>
      </div>

      {/* MODULAR POP-UP */}
      <WorkspaceModal
        isOpen={isSetupModalOpen}
        onClose={() => setIsSetupModalOpen(false)}
        title="Video Motion Studio"
        subtitle={`${engineMeta.name} · ${effectiveRatio} · ${effectiveDurationLabel} · ${effectiveResolution.toUpperCase()}`}
        icon={<Film size={15} className="text-purple-600" />}
      >
        {renderVideoControls(true)}
      </WorkspaceModal>
    </main>
  );
};
