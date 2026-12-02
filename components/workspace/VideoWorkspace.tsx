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
  Layers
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
  videoDuration: '4s' | '6s' | '8s';
  setVideoDuration: (d: '4s' | '6s' | '8s') => void;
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
    sourceOverride?: 'original' | 'result'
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
  const [isSetupModalOpen, setIsSetupModalOpen] = useState(false);
  const [desktopSidebarCollapsed, setDesktopSidebarCollapsed] = useState(false);
  const framePickerRef = useRef<HTMLInputElement>(null);

  const selectedPlate =
    images.find((i) => i.id === activePlateId) || images[0] || null;

  const videoSpec = getModelCapabilities(videoModel);
  const supportedRatios =
    videoSpec.supportedAspectRatios && videoSpec.supportedAspectRatios.length > 0
      ? videoSpec.supportedAspectRatios
      : ['16:9', '9:16'];
  const effectiveRatio = supportedRatios.includes(aspectRatio)
    ? aspectRatio
    : videoSpec.defaultAspectRatio || '16:9';

  const supportedDurations = (videoSpec.supportedDurations as Array<'4s' | '6s' | '8s'>) || [
    '4s',
    '6s',
    '8s'
  ];

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'image/*': [], 'video/*': [] }
  });

  const engineMeta =
    VIDEO_MODELS[videoModel as keyof typeof VIDEO_MODELS] || VIDEO_MODELS.pvid;

  const runAnimate = () => {
    if (selectedPlate) {
      pullTriggerMotion(
        prompt,
        videoModel,
        choreography,
        effectiveRatio,
        selectedPlate.id,
        refineSource
      );
    } else {
      processBatch();
    }
  };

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
          {engineMeta.name} · {effectiveRatio} · {videoDuration}
        </p>

        <div className="grid grid-cols-5 gap-1 pt-1">
          {([
            { id: 'pvid', label: 'P-VID' },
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

      {/* Source Frame Selector: Original vs Result */}
      <section className="p-3 bg-gray-50 rounded-xl border border-border space-y-2">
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

        <div className="grid grid-cols-2 gap-2">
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
                  className={`flex-1 py-1 px-1.5 rounded border text-[8.5px] font-mono font-bold cursor-pointer ${
                    effectiveRatio === r
                      ? 'bg-purple-600 text-white border-purple-600'
                      : 'bg-white text-gray-600 border-border'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[8.5px] font-black uppercase tracking-wider text-gray-500">
              Duration
            </label>
            <div className="flex gap-1">
              {supportedDurations.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setVideoDuration(d)}
                  className={`flex-1 py-1 rounded border text-[8.5px] font-mono font-bold uppercase cursor-pointer ${
                    videoDuration === d
                      ? 'bg-purple-600 text-white border-purple-600'
                      : 'bg-white text-gray-600 border-border'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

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
      <div className={inModal ? 'pt-1' : 'mt-auto pt-2'}>
        <button
          type="button"
          onClick={() => {
            runAnimate();
            if (inModal) setIsSetupModalOpen(false);
          }}
          disabled={isProcessing || (!selectedPlate && images.length === 0)}
          className="w-full bg-purple-600 hover:bg-purple-500 disabled:bg-gray-200 disabled:text-gray-400 text-white font-black uppercase tracking-[0.15em] text-xs py-3.5 rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer"
        >
          {isProcessing ? (
            <>
              <Loader2 size={15} className="animate-spin" />
              <span>Rendering Video...</span>
            </>
          ) : (
            <>
              <Zap size={15} />
              <span>{selectedPlate ? 'Animate Active Image' : 'Animate Batch'}</span>
            </>
          )}
        </button>
      </div>
    </div>
  );

  return (
    <main className="flex-1 flex flex-col lg:flex-row overflow-hidden pb-20 lg:pb-0">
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
        <aside className="hidden lg:flex w-80 border-r border-border bg-white p-5 flex-col overflow-y-auto shrink-0">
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
              <div className="bg-black rounded-2xl border border-neutral-800 overflow-hidden flex flex-col md:flex-row max-h-[380px]">
                <div className="flex-1 flex items-center justify-center bg-black p-3 sm:p-4 min-h-[200px]">
                  {selectedPlate.mediaType === 'video' && selectedPlate.resultPreview ? (
                    <video
                      src={selectedPlate.resultPreview}
                      controls
                      autoPlay
                      loop
                      playsInline
                      className="max-h-[320px] max-w-full rounded-xl"
                    />
                  ) : (
                    <img
                      src={
                        refineSource === 'result' && selectedPlate.resultPreview
                          ? selectedPlate.resultPreview
                          : selectedPlate.preview
                      }
                      alt={selectedPlate.file.name}
                      className="max-h-[320px] max-w-full object-contain rounded-xl"
                    />
                  )}
                </div>

                <div className="w-full md:w-72 p-4 sm:p-5 border-t md:border-t-0 md:border-l border-white/10 text-white flex flex-col justify-between gap-3">
                  <div className="space-y-1">
                    <span className="text-[9px] font-mono uppercase text-purple-400 font-bold">
                      Staged Image · {refineSource.toUpperCase()}
                    </span>
                    <h3 className="text-sm font-bold truncate">
                      {selectedPlate.title || selectedPlate.file.name}
                    </h3>
                    <p className="text-[10px] font-mono text-gray-400">
                      Status: {selectedPlate.status.toUpperCase()}
                    </p>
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
              <div className="flex items-center justify-between">
                <span className="font-mono tabular-nums text-[10px] font-bold uppercase text-gray-600">
                  Source Frames &amp; Videos · {images.length} Items
                </span>
                <button
                  type="button"
                  onClick={() => setImages([])}
                  disabled={isProcessing}
                  className="text-[9px] font-bold uppercase text-gray-400 hover:text-red-500 cursor-pointer"
                >
                  Clear Queue
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4">
                {images.map((img) => {
                  const isActive = selectedPlate?.id === img.id;
                  return (
                    <motion.div
                      key={img.id}
                      layout
                      onClick={() => setActivePlateId(img.id)}
                      className={`group relative aspect-video bg-white rounded-xl overflow-hidden border transition-all cursor-pointer ${
                        isActive
                          ? 'ring-2 ring-purple-600 border-purple-600'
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
                          alt={img.file.name}
                          className="w-full h-full object-cover"
                        />
                      )}

                      {img.status === 'processing' && (
                        <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                          <Loader2 className="w-6 h-6 animate-spin text-purple-300" />
                        </div>
                      )}

                      {img.status === 'completed' && img.mediaType === 'video' && (
                        <div className="absolute top-2 left-2 bg-black/80 text-purple-300 px-1.5 py-0.5 rounded font-mono text-[8px] font-bold uppercase flex items-center gap-1">
                          <CheckCircle2 size={9} /> Video
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeImage(img.id);
                        }}
                        className="absolute top-2 right-2 p-1 bg-black/60 text-white rounded sm:opacity-0 sm:group-hover:opacity-100 hover:bg-red-600 cursor-pointer"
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
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-border px-3 py-2 flex items-center gap-2 shadow-lg">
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
          <span>{isProcessing ? 'Rendering...' : 'Animate'}</span>
        </button>
      </div>

      {/* MODULAR POP-UP */}
      <WorkspaceModal
        isOpen={isSetupModalOpen}
        onClose={() => setIsSetupModalOpen(false)}
        title="Video Motion Studio"
        subtitle={`${engineMeta.name} · ${effectiveRatio} · ${videoDuration}`}
        icon={<Film size={15} className="text-purple-600" />}
      >
        {renderVideoControls(true)}
      </WorkspaceModal>
    </main>
  );
};
