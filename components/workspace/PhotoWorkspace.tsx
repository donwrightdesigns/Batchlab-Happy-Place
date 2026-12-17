'use client';

import React, { useState, useMemo, useRef } from 'react';
import { useDropzone } from 'react-dropzone';
import { motion } from 'motion/react';
import {
  Upload,
  Sparkles,
  Trash2,
  CheckCircle2,
  Loader2,
  X,
  Star,
  Search,
  Maximize2,
  Clock,
  Folder,
  Check,
  FileText,
  Anchor,
  SlidersHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  BookmarkCheck
} from 'lucide-react';
import {
  ImageResolution,
  OperationMode,
  ProcessingTier
} from '@/lib/gemini';
import type { ImageFile } from '@/hooks/useREBE';
import type { MemoryItem, FavoritePrompt } from '@/lib/memory';
import { WorkspaceModal } from './WorkspaceModal';

interface PhotoWorkspaceProps {
  images: ImageFile[];
  setImages: React.Dispatch<React.SetStateAction<ImageFile[]>>;
  filteredImages: ImageFile[];
  galleryFilter: 'all' | 'completed' | 'processing' | 'error';
  setGalleryFilter: (f: 'all' | 'completed' | 'processing' | 'error') => void;
  onDrop: (files: File[]) => void;
  opMode: OperationMode;
  setOpMode: (m: OperationMode) => void;
  prompt: string;
  setPrompt: React.Dispatch<React.SetStateAction<string>>;
  aspectRatio: string;
  setAspectRatio: (ar: any) => void;
  supportedAspectRatios: string[];
  resolution: ImageResolution;
  setResolution: (r: ImageResolution) => void;
  tier: ProcessingTier;
  setTier: (t: ProcessingTier) => void;
  concurrencyLimit: number;
  selectedModel: string;
  setSelectedModel?: (m: string) => void;
  activeModelName: string;
  referenceAnchor: ImageFile | null;
  toggleReferenceAnchor: (img: ImageFile | null) => void;
  isProcessing: boolean;
  isImprovingPrompt: boolean;
  handleImprovePrompt: (p: string, mode?: 'create' | 'edit') => Promise<string>;
  processBatch: (selectedIds?: string[]) => Promise<void>;
  generateTextToImage: (count?: number) => Promise<void>;
  handleAnalyze: (id?: string) => Promise<void>;
  handleAnalyzeAll: () => Promise<void>;
  handleAnalyzeSelected: (ids: string[]) => Promise<void>;
  openImageDetail: (img: ImageFile) => void;
  removeImage: (id: string) => void;
  propertyAddress: string;
  memory: MemoryItem[];
  favorites: FavoritePrompt[];
  onDeleteFavorite: (id: string) => Promise<void>;
  showRecentPrompts: boolean;
  setShowRecentPrompts: (v: boolean) => void;
  showFavorites: boolean;
  setShowFavorites: (v: boolean) => void;
  setPendingFavoritePrompt: (p: string) => void;
  setFavoriteName: (n: string) => void;
  setShowNamingFavorite: (v: boolean) => void;
  setShowDirectorDrawer: (v: boolean) => void;
  setShowCharacterDrawer: (v: boolean) => void;
  setShowBatchPromptModal: (v: boolean) => void;
  setShowSettingsModal: (v: boolean) => void;
  onOpenBlueprints?: () => void;
}

export const PhotoWorkspace: React.FC<PhotoWorkspaceProps> = ({
  images,
  setImages,
  filteredImages,
  galleryFilter,
  setGalleryFilter,
  onDrop,
  opMode,
  setOpMode,
  prompt,
  setPrompt,
  aspectRatio,
  setAspectRatio,
  supportedAspectRatios,
  resolution,
  setResolution,
  tier,
  setTier,
  concurrencyLimit,
  selectedModel,
  setSelectedModel,
  activeModelName,
  referenceAnchor,
  toggleReferenceAnchor,
  isProcessing,
  isImprovingPrompt,
  handleImprovePrompt,
  processBatch,
  generateTextToImage,
  handleAnalyze,
  handleAnalyzeAll,
  handleAnalyzeSelected,
  openImageDetail,
  removeImage,
  propertyAddress,
  memory,
  favorites,
  onDeleteFavorite,
  setPendingFavoritePrompt,
  setFavoriteName,
  setShowNamingFavorite,
  setShowBatchPromptModal,
  setShowSettingsModal,
  onOpenBlueprints
}) => {
  const [rawSelectedImageIds, setRawSelectedImageIds] = useState<string[]>([]);
  const [createCount, setCreateCount] = useState<number>(1);
  const [isControlsModalOpen, setIsControlsModalOpen] = useState(false);
  const [isPromptsModalOpen, setIsPromptsModalOpen] = useState(false);
  const [promptTab, setPromptTab] = useState<'saved' | 'recent'>('saved');
  const [desktopSidebarCollapsed, setDesktopSidebarCollapsed] = useState(false);
  const filePickerRef = useRef<HTMLInputElement>(null);

  const selectedImageIds = useMemo(
    () => rawSelectedImageIds.filter((id) => images.some((img) => img.id === id)),
    [rawSelectedImageIds, images]
  );

  const toggleSelectImage = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setRawSelectedImageIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'image/*': [], 'application/octet-stream': [] }
  });

  const displayRatios =
    supportedAspectRatios && supportedAspectRatios.length > 0
      ? supportedAspectRatios.slice(0, 8)
      : ['auto', '1:1', '16:9', '9:16', '4:3', '3:4'];

  const recentUniquePrompts = useMemo(
    () => Array.from(new Set(memory.filter((m) => m.prompt).map((m) => m.prompt!))).slice(0, 12),
    [memory]
  );

  const runPrimaryAction = () => {
    if (opMode === 'create' || images.length === 0) {
      generateTextToImage(createCount);
    } else {
      processBatch(selectedImageIds.length > 0 ? selectedImageIds : undefined);
    }
  };

  const primaryActionLabel =
    opMode === 'create' || images.length === 0
      ? `Generate ${createCount > 1 ? `${createCount}x` : ''}`.trim()
      : selectedImageIds.length > 0
        ? `Enhance ${selectedImageIds.length}`
        : `Enhance ${images.length}`;

  const renderControlsBody = (inModal: boolean) => (
    <div className="flex flex-col gap-3.5">
      {/* Edit vs Create Toggle + Model Picker */}
      <section className="space-y-2">
        <div className="flex p-0.5 bg-gray-100 rounded-xl border border-border">
          <button
            type="button"
            onClick={() => setOpMode('edit')}
            className={`flex-1 py-2 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
              opMode === 'edit' ? 'bg-white text-black shadow-xs' : 'text-gray-500 hover:text-black'
            }`}
          >
            Retouch Images
          </button>
          <button
            type="button"
            onClick={() => setOpMode('create')}
            className={`flex-1 py-2 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
              opMode === 'create' ? 'bg-white text-black shadow-xs' : 'text-gray-500 hover:text-black'
            }`}
          >
            Text-to-Image
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowSettingsModal(true)}
          className="w-full px-3 py-2 bg-neutral-950 hover:bg-neutral-800 text-white rounded-xl border border-neutral-800 flex items-center justify-between text-left transition-all cursor-pointer"
        >
          <div className="min-w-0">
            <p className="text-[10px] font-black uppercase tracking-wider text-white truncate">
              {activeModelName}
            </p>
            <p className="text-[9px] font-mono tabular-nums text-gray-400">
              {resolution} · {tier.toUpperCase()} · {concurrencyLimit} Workers
            </p>
          </div>
          <span className="text-[9px] font-mono font-bold text-amber-400 uppercase pl-2 shrink-0 flex items-center gap-1">
            <span>Switch</span>
            <SlidersHorizontal size={10} />
          </span>
        </button>
      </section>

      {/* Optional Single /c Scene Anchor */}
      {referenceAnchor && (
        <div className="flex items-center justify-between gap-2 p-2 bg-amber-50 rounded-xl border border-amber-300">
          <div className="flex items-center gap-2 min-w-0">
            <div className="relative w-8 h-8 rounded-lg overflow-hidden shrink-0 border border-amber-300">
              <img
                src={referenceAnchor.resultPreview || referenceAnchor.preview}
                alt={referenceAnchor.file.name}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <p className="text-[9px] font-black text-black truncate uppercase">
                {referenceAnchor.title || referenceAnchor.file.name}
              </p>
              <p className="text-[8px] font-mono text-amber-700 font-bold uppercase">
                /c Anchor Pinned
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => toggleReferenceAnchor(null)}
            className="p-1 text-gray-400 hover:text-red-500 rounded cursor-pointer"
            title="Clear anchor"
          >
            <X size={12} />
          </button>
        </div>
      )}

      {/* Prompt Input + Modular Saved/Recent Pop-up Trigger */}
      <section className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label className="text-[10px] font-black uppercase tracking-widest text-text-muted">
            {opMode === 'create' ? 'Creation Prompt' : 'Enhancement Prompt'}
          </label>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={async () => {
                if (!prompt.trim() || isImprovingPrompt) return;
                const enhanced = await handleImprovePrompt(prompt, opMode);
                setPrompt(enhanced);
              }}
              disabled={isImprovingPrompt || !prompt.trim()}
              className="px-2 py-1 bg-accent/10 hover:bg-accent/20 text-accent disabled:opacity-40 rounded-lg text-[9px] font-black uppercase tracking-wider transition-all flex items-center gap-1 cursor-pointer"
            >
              {isImprovingPrompt ? (
                <Loader2 size={10} className="animate-spin" />
              ) : (
                <Sparkles size={10} />
              )}
              <span>{isImprovingPrompt ? 'Polishing' : 'Polish'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (onOpenBlueprints) {
                  onOpenBlueprints();
                } else {
                  setPromptTab('saved');
                  setIsPromptsModalOpen(true);
                }
              }}
              className="px-2 py-1 bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 rounded-lg text-[9px] font-black uppercase tracking-wider flex items-center gap-1 cursor-pointer"
              title="Open Prompt Stack & Editable Blueprints"
            >
              <Star size={10} />
              <span>Blueprints ({favorites.length})</span>
            </button>
          </div>
        </div>

        <div className="relative">
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={
              opMode === 'create'
                ? 'Describe the image you want to create...'
                : 'Describe retouching, relighting, or styling changes...'
            }
            className="w-full h-28 bg-bg border border-border rounded-xl p-3 text-xs resize-y focus:border-accent focus:ring-1 focus:ring-accent transition-all font-sans leading-relaxed"
          />
          <div className="absolute bottom-2 right-2 flex items-center gap-1">
            {prompt.trim() && (
              <button
                type="button"
                onClick={() => {
                  setPendingFavoritePrompt(prompt);
                  setFavoriteName(prompt.trim().slice(0, 26));
                  setShowNamingFavorite(true);
                }}
                className="px-1.5 py-0.5 bg-white/90 hover:bg-amber-50 border border-border rounded text-[9px] font-bold text-gray-600 hover:text-amber-700 flex items-center gap-1 cursor-pointer"
                title="Save as Prompt Preset"
              >
                <Star size={10} />
                <span>Save</span>
              </button>
            )}
            {prompt && (
              <button
                type="button"
                onClick={() => setPrompt('')}
                className="p-1 bg-white/90 hover:bg-gray-200 rounded text-gray-400 cursor-pointer"
                title="Clear"
              >
                <X size={12} />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Format & Specs */}
      <section className="p-3 bg-gray-50 rounded-xl border border-border space-y-2.5">
        <div className="flex items-center justify-between border-b border-border/60 pb-1.5">
          <span className="text-[9.5px] font-black uppercase tracking-wider text-black">
            Format &amp; Specs
          </span>
          <span className="font-mono tabular-nums text-[9px] text-gray-500">
            {resolution} · {aspectRatio}
          </span>
        </div>

        <div className="space-y-1">
          <label className="text-[8.5px] font-black uppercase tracking-widest text-text-muted">
            Aspect Ratio
          </label>
          <div className="grid grid-cols-4 gap-1">
            {displayRatios.map((ratio) => (
              <button
                key={ratio}
                type="button"
                onClick={() => setAspectRatio(ratio)}
                className={`py-1.5 px-1 rounded-lg border text-[8.5px] font-mono font-bold uppercase transition-all cursor-pointer ${
                  aspectRatio === ratio
                    ? 'bg-black text-white border-black'
                    : 'bg-white text-gray-600 border-border hover:border-gray-400'
                }`}
              >
                {ratio === 'auto' ? 'Auto' : ratio}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <label className="text-[8.5px] font-black uppercase tracking-widest text-text-muted">
              Resolution
            </label>
            <div className="grid grid-cols-3 gap-1">
              {(['1K', '2K', '4K'] as const).map((res) => (
                <button
                  key={res}
                  type="button"
                  onClick={() => setResolution(res)}
                  className={`py-1.5 rounded-lg border text-[8.5px] font-mono font-bold uppercase cursor-pointer ${
                    resolution === res
                      ? 'bg-black text-white border-black'
                      : 'bg-white text-gray-600 border-border hover:border-gray-400'
                  }`}
                >
                  {res}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[8.5px] font-black uppercase tracking-widest text-text-muted">
              Gemini Tier
            </label>
            <div className="grid grid-cols-3 gap-1">
              <button
                type="button"
                onClick={() => {
                  setTier('standard');
                  setSelectedModel?.('gemini-nano-banana-3');
                  if (resolution === '1K') setResolution('2K');
                }}
                className={`py-1.5 rounded-lg border text-[8px] font-bold uppercase cursor-pointer ${
                  selectedModel === 'gemini-nano-banana-3' ||
                  selectedModel === 'gemini-3.1-flash-image'
                    ? 'bg-black text-white border-black'
                    : 'bg-white text-gray-600 border-border hover:border-gray-400'
                }`}
                title="Gemini Nano Banana 3 (Newest Standard HQ)"
              >
                Nano 3
              </button>
              <button
                type="button"
                onClick={() => {
                  setTier('standard');
                  setSelectedModel?.('gemini-nano-banana-2.1');
                  if (resolution === '1K') setResolution('2K');
                }}
                className={`py-1.5 rounded-lg border text-[8px] font-bold uppercase cursor-pointer ${
                  selectedModel === 'gemini-nano-banana-2.1'
                    ? 'bg-black text-white border-black'
                    : 'bg-white text-gray-600 border-border hover:border-gray-400'
                }`}
                title="Gemini Nano Banana 2.1 (Classic HQ)"
              >
                Nano 2.1
              </button>
              <button
                type="button"
                onClick={() => {
                  setTier('flex');
                  setSelectedModel?.('gemini-3.1-flash-lite-image');
                  setResolution('1K');
                }}
                className={`py-1.5 rounded-lg border text-[8px] font-bold uppercase cursor-pointer ${
                  selectedModel === 'gemini-3.1-flash-lite-image'
                    ? 'bg-black text-white border-black'
                    : 'bg-white text-gray-600 border-border hover:border-gray-400'
                }`}
                title="Gemini Flash Lite Image (1K Draft)"
              >
                Draft
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Action CTA (shown in sidebar or inside modal) */}
      <div className={inModal ? 'pt-1' : 'mt-auto pt-2 space-y-2'}>
        {(opMode === 'create' || images.length === 0) && (
          <div className="flex items-center justify-between text-[9px] font-bold text-gray-500 uppercase px-1 mb-2">
            <span>Variations</span>
            <div className="flex gap-1">
              {[1, 2, 4].map((count) => (
                <button
                  key={count}
                  type="button"
                  onClick={() => setCreateCount(count)}
                  className={`px-2 py-0.5 rounded text-[9px] font-mono font-black cursor-pointer ${
                    createCount === count
                      ? 'bg-black text-white'
                      : 'bg-gray-100 text-gray-500 hover:text-black'
                  }`}
                >
                  {count}x
                </button>
              ))}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            runPrimaryAction();
            if (inModal) setIsControlsModalOpen(false);
          }}
          disabled={
            isProcessing ||
            ((opMode === 'create' || images.length === 0) && !prompt.trim())
          }
          className="w-full bg-accent hover:bg-accent-hover disabled:bg-gray-200 disabled:text-gray-400 text-white font-black uppercase tracking-[0.15em] text-xs py-3.5 rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer"
        >
          {isProcessing ? (
            <>
              <Loader2 className="animate-spin" size={16} />
              <span>Processing...</span>
            </>
          ) : (
            <>
              <Sparkles size={16} />
              <span>{primaryActionLabel}</span>
            </>
          )}
        </button>
      </div>
    </div>
  );

  return (
    <main className="flex-1 flex flex-col lg:flex-row overflow-hidden pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-0">
      <input
        ref={filePickerRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onDrop(Array.from(e.target.files));
            e.target.value = '';
          }
        }}
      />

      {/* Desktop Left Sidebar (collapsible for full-width gallery focus) */}
      {!desktopSidebarCollapsed && (
        <aside className="hidden lg:flex control-rail border-r border-border bg-white p-5 flex-col overflow-y-auto shrink-0">
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-border">
            <span className="text-[10px] font-black uppercase tracking-widest text-gray-500">
              Retouch Controls
            </span>
            <button
              type="button"
              onClick={() => setDesktopSidebarCollapsed(true)}
              className="p-1 text-gray-400 hover:text-black rounded-lg hover:bg-gray-100 cursor-pointer"
              title="Collapse sidebar to give full width to images"
            >
              <PanelLeftClose size={15} />
            </button>
          </div>
          {renderControlsBody(false)}
        </aside>
      )}

      {/* Main Area: Image Dropzone & Batch Gallery (Always visible first on phone & desktop) */}
      <div className="flex-1 flex flex-col min-w-0 bg-[#F8F9FA]">
        {images.length === 0 ? (
          <div
            {...getRootProps()}
            className={`flex-1 flex flex-col items-center justify-center p-5 sm:p-8 transition-all ${
              isDragActive ? 'bg-accent/5' : ''
            }`}
          >
            <input {...getInputProps()} />
            <div
              className={`w-36 h-36 sm:w-44 sm:h-44 rounded-3xl border-2 border-dashed flex flex-col items-center justify-center mb-4 sm:mb-6 transition-all ${
                isDragActive
                  ? 'border-accent scale-105 bg-white shadow-xl'
                  : 'border-gray-300 bg-white'
              }`}
            >
              <Upload
                className={`w-9 h-9 sm:w-10 sm:h-10 mb-2.5 ${
                  isDragActive ? 'text-accent' : 'text-gray-400'
                }`}
              />
              <p className="text-[10px] font-black uppercase tracking-widest text-text-muted text-center px-4">
                {isDragActive ? 'Drop Images' : 'Drop Images Here'}
              </p>
            </div>
            <div className="text-center space-y-2.5 max-w-md">
              <h1 className="font-display font-black text-3xl sm:text-5xl tracking-tighter uppercase text-black">
                PHOTO <span className="text-accent">RETOUCHING</span>
              </h1>
              <p className="text-xs text-text-muted leading-relaxed">
                Drop photos to relight, upscale, or retouch. Open Prompt &amp; Specs anytime for presets and model controls.
              </p>
              <div className="pt-2 flex flex-wrap justify-center items-center gap-2">
                <button
                  type="button"
                  className="px-5 py-2.5 bg-black text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-accent transition-all cursor-pointer"
                >
                  Select Images
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsControlsModalOpen(true);
                  }}
                  className="px-4 py-2.5 bg-white hover:bg-gray-100 text-black border border-border rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                >
                  <SlidersHorizontal size={13} />
                  <span>Prompt &amp; Specs</span>
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowBatchPromptModal(true);
                  }}
                  className="px-4 py-2.5 bg-white hover:bg-black hover:text-white text-black border border-border rounded-xl text-[10px] font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText size={13} />
                  <span>Batch Ingest</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col min-w-0">
            <div className="p-3 sm:p-5 pb-3 flex flex-wrap items-center justify-between gap-2.5 border-b border-border bg-white/95 backdrop-blur-md sticky top-0 z-10">
              <div className="flex items-center gap-2.5 min-w-0">
                {desktopSidebarCollapsed && (
                  <button
                    type="button"
                    onClick={() => setDesktopSidebarCollapsed(false)}
                    className="hidden lg:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-gray-100 hover:bg-black hover:text-white text-[9.5px] font-black uppercase cursor-pointer"
                    title="Expand Sidebar"
                  >
                    <PanelLeftOpen size={13} />
                    <span>Sidebar</span>
                  </button>
                )}
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-baseline gap-2.5">
                    <h2 className="font-display font-black text-lg sm:text-2xl tracking-tight uppercase leading-none">
                      Images
                    </h2>
                    <span className="font-mono tabular-nums text-[10px] sm:text-[11px] font-bold text-gray-500 uppercase">
                      {images.length} Items
                      {selectedImageIds.length > 0 && ` · ${selectedImageIds.length} Sel`}
                    </span>
                  </div>
                  {propertyAddress && (
                    <div className="hidden sm:flex items-center gap-1.5 text-[10px] font-mono text-gray-400 uppercase truncate">
                      <Folder size={11} />
                      <span>{propertyAddress}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center flex-wrap gap-1.5 sm:gap-2">
                {desktopSidebarCollapsed && (
                  <button
                    type="button"
                    onClick={() => setIsControlsModalOpen(true)}
                    className="hidden lg:flex px-3 py-1.5 bg-neutral-900 hover:bg-black text-white rounded-xl text-[9px] font-black uppercase tracking-wider items-center gap-1.5 cursor-pointer"
                  >
                    <SlidersHorizontal size={11} />
                    <span>Prompt &amp; Specs</span>
                  </button>
                )}

                {selectedImageIds.length > 0 ? (
                  <div className="flex items-center gap-1 bg-white p-0.5 rounded-xl border border-border">
                    <button
                      type="button"
                      onClick={() => handleAnalyzeSelected(selectedImageIds)}
                      disabled={isProcessing}
                      className="px-2.5 py-1.5 bg-black hover:bg-accent text-white rounded-lg text-[9px] font-black uppercase tracking-wider flex items-center gap-1 cursor-pointer"
                    >
                      <Search size={11} />
                      <span>Analyze ({selectedImageIds.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRawSelectedImageIds([])}
                      className="px-2 py-1.5 text-gray-500 hover:text-black text-[9px] font-bold uppercase cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleAnalyzeAll}
                    disabled={
                      images.length === 0 ||
                      images.every((img) => img.analysis) ||
                      isProcessing
                    }
                    className="px-2.5 py-1.5 bg-white hover:bg-black hover:text-white disabled:opacity-40 text-black border border-border rounded-xl text-[9px] font-black uppercase tracking-wider flex items-center gap-1 cursor-pointer"
                  >
                    <Search size={11} />
                    <span className="hidden sm:inline">Analyze All</span>
                  </button>
                )}

                <div className="flex bg-gray-100 p-0.5 rounded-xl border border-border overflow-x-auto">
                  {(['all', 'completed', 'processing', 'error'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setGalleryFilter(f)}
                      className={`px-2 py-1 rounded-lg text-[8.5px] font-black uppercase tracking-wider whitespace-nowrap cursor-pointer ${
                        galleryFilter === f
                          ? 'bg-black text-white'
                          : 'text-gray-500 hover:text-black'
                      }`}
                    >
                      {f === 'processing' ? 'Active' : f}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setShowBatchPromptModal(true)}
                  className="hidden sm:flex px-2.5 py-1.5 bg-white hover:bg-black hover:text-white text-black border border-border rounded-xl text-[9px] font-black uppercase tracking-wider items-center gap-1 cursor-pointer"
                >
                  <FileText size={11} />
                  <span>Ingest</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setImages([]);
                    setRawSelectedImageIds([]);
                  }}
                  disabled={images.length === 0 || isProcessing}
                  className="p-1.5 text-gray-400 hover:text-red-500 disabled:opacity-30 cursor-pointer"
                  title="Clear All Images"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>

            <div className="flex-1 p-3 sm:p-6 overflow-y-auto custom-scrollbar">
              <div className="media-grid">
                {filteredImages.map((img) => (
                  <motion.div
                    key={img.id}
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className={`gallery-tile group relative aspect-[4/3] bg-white rounded-2xl overflow-hidden border transition-all cursor-pointer ${
                      selectedImageIds.includes(img.id)
                        ? 'ring-2 ring-black border-black'
                        : 'border-border hover:border-gray-400'
                    }`}
                    onClick={() => openImageDetail(img)}
                  >
                    <img
                      src={img.resultPreview || img.preview}
                      loading="lazy"
                      decoding="async"
                      alt={img.title || img.file.name}
                      className={`w-full h-full object-cover transition-transform duration-500 group-hover:scale-105 ${
                        !img.resultPreview ? 'opacity-90 group-hover:opacity-100' : ''
                      }`}
                    />

                    {/* Overlay State */}
                    <div
                      className={`absolute inset-0 flex flex-col items-center justify-center transition-all ${
                        img.status === 'processing'
                          ? 'bg-black/55 backdrop-blur-xs opacity-100'
                          : img.status === 'error'
                            ? 'bg-black/80 backdrop-blur-xs opacity-100'
                            : 'bg-black/0 opacity-0 group-hover:opacity-100 group-hover:bg-black/25'
                      }`}
                    >
                      {img.status === 'processing' ? (
                        <div className="flex flex-col items-center gap-2">
                          <Loader2 className="w-7 h-7 animate-spin text-white" />
                          <span className="text-[9px] font-mono font-bold text-white uppercase">
                            Processing
                          </span>
                        </div>
                      ) : img.status === 'error' ? (
                        <div className="p-3 text-center max-w-[92%] flex flex-col items-center gap-2">
                          <p className="text-[9px] font-mono text-red-200 line-clamp-3 leading-snug">
                            {img.error || 'Generation failed'}
                          </p>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              processBatch([img.id]);
                            }}
                            className="px-2.5 py-1 bg-white hover:bg-amber-400 text-black rounded-lg text-[9px] font-black uppercase tracking-wider cursor-pointer transition-colors"
                          >
                            Retry
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          {!img.analysis && !img.isAnalyzing && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleAnalyze(img.id);
                              }}
                              className="px-2.5 py-1 bg-white text-black rounded-lg text-[9px] font-black uppercase tracking-wider hover:bg-accent hover:text-white flex items-center gap-1 cursor-pointer"
                            >
                              <Search size={11} />
                              <span>Analyze</span>
                            </button>
                          )}
                          <div className="p-2 bg-white/90 text-black rounded-lg">
                            <Maximize2 size={13} />
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Top Left Minimal Status Label */}
                    <div className="absolute top-2 left-2 flex flex-col gap-1 z-10 pointer-events-none font-mono tabular-nums text-[8px] font-bold uppercase">
                      {referenceAnchor?.id === img.id && (
                        <span className="bg-amber-400 text-black px-1.5 py-0.5 rounded flex items-center gap-1">
                          <Anchor size={8} /> Anchor
                        </span>
                      )}
                      {img.status === 'completed' && (
                        <span className="bg-black/80 text-emerald-400 px-1.5 py-0.5 rounded flex items-center gap-1">
                          <CheckCircle2 size={8} /> Done
                        </span>
                      )}
                      {img.status === 'queued' && (
                        <span className="bg-black/80 text-amber-300 px-1.5 py-0.5 rounded">
                          Queued
                        </span>
                      )}
                      {img.status === 'error' && (
                        <span className="bg-red-600 text-white px-1.5 py-0.5 rounded">
                          Failed
                        </span>
                      )}
                    </div>

                    {/* Bottom Name */}
                    <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent p-2 pt-5 pointer-events-none">
                      <p className="text-[9px] font-bold text-white truncate">
                        {img.title || img.file.name}
                      </p>
                    </div>

                    {/* Top Right Interactive Controls */}
                    <div className="absolute top-2 right-2 flex items-center gap-1 z-10">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleReferenceAnchor(img);
                        }}
                        className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                          referenceAnchor?.id === img.id
                            ? 'bg-amber-400 text-black opacity-100'
                            : 'bg-black/60 text-white/80 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-amber-400 hover:text-black'
                        }`}
                        title="Pin as /c Scene Anchor"
                      >
                        <Anchor size={11} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => toggleSelectImage(img.id, e)}
                        className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                          selectedImageIds.includes(img.id)
                            ? 'bg-black text-white opacity-100 ring-1 ring-white/50'
                            : 'bg-black/60 text-white/80 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-black'
                        }`}
                        title="Select"
                      >
                        <Check size={11} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeImage(img.id);
                        }}
                        className="p-1.5 bg-black/60 text-white rounded-lg sm:opacity-0 sm:group-hover:opacity-100 hover:bg-red-600 transition-all cursor-pointer"
                        title="Remove"
                      >
                        <X size={11} />
                      </button>
                    </div>
                  </motion.div>
                ))}

                {/* Add More Drop Tile */}
                <div
                  {...getRootProps()}
                  className="aspect-[4/3] rounded-2xl border-2 border-dashed border-gray-300 flex flex-col items-center justify-center gap-1.5 hover:border-black hover:bg-white transition-all group cursor-pointer"
                >
                  <input {...getInputProps()} />
                  <Upload size={20} className="text-gray-400 group-hover:text-black" />
                  <span className="text-[9.5px] font-black uppercase tracking-wider text-gray-500 group-hover:text-black">
                    Add Images
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* MOBILE STICKY BOTTOM COMMAND DOCK (Thumb-Zone Ergonomics) */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-border px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] flex items-center gap-2 shadow-lg">
        <button
          type="button"
          onClick={() => setIsControlsModalOpen(true)}
          className="min-h-[44px] px-3 py-2 bg-gray-100 hover:bg-gray-200 text-black rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 shrink-0 cursor-pointer"
        >
          <SlidersHorizontal size={14} />
          <span>Prompt</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (onOpenBlueprints) {
              onOpenBlueprints();
            } else {
              setPromptTab('saved');
              setIsPromptsModalOpen(true);
            }
          }}
          className="min-h-[44px] px-2.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-xl text-[10px] font-black uppercase flex items-center gap-1 shrink-0 cursor-pointer"
          title="Open Prompt Stack & Editable Blueprints"
        >
          <Star size={14} />
          <span className="font-mono tabular-nums">{favorites.length}</span>
        </button>

        <button
          type="button"
          onClick={() => filePickerRef.current?.click()}
          className="min-h-[44px] px-2.5 py-2 bg-gray-100 hover:bg-gray-200 text-black rounded-xl flex items-center justify-center shrink-0 cursor-pointer"
          title="Add Images"
        >
          <Plus size={16} />
        </button>

        <button
          type="button"
          onClick={runPrimaryAction}
          disabled={
            isProcessing ||
            ((opMode === 'create' || images.length === 0) && !prompt.trim())
          }
          className="flex-1 min-h-[44px] px-3 py-2 bg-accent hover:bg-accent-hover disabled:bg-gray-200 disabled:text-gray-400 text-white rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          {isProcessing ? (
            <Loader2 size={14} className="animate-spin" />
          ) : (
            <Sparkles size={14} />
          )}
          <span>{isProcessing ? 'Working...' : primaryActionLabel}</span>
        </button>
      </div>

      {/* MODULAR CONTROLS POP-UP MODAL */}
      <WorkspaceModal
        isOpen={isControlsModalOpen}
        onClose={() => setIsControlsModalOpen(false)}
        title="Retouch Prompt & Specs"
        subtitle={`${activeModelName} · ${resolution} · ${aspectRatio}`}
        icon={<SlidersHorizontal size={15} className="text-accent" />}
      >
        {renderControlsBody(true)}
      </WorkspaceModal>

      {/* SAVED & RECENT PROMPTS POP-UP MODAL */}
      <WorkspaceModal
        isOpen={isPromptsModalOpen}
        onClose={() => setIsPromptsModalOpen(false)}
        title="Prompt Presets & History"
        subtitle="Apply a saved prompt preset or reuse a recent prompt"
        icon={<BookmarkCheck size={15} className="text-amber-500" />}
        footer={
          prompt.trim() ? (
            <button
              type="button"
              onClick={() => {
                setIsPromptsModalOpen(false);
                setPendingFavoritePrompt(prompt);
                setFavoriteName(prompt.trim().slice(0, 26));
                setShowNamingFavorite(true);
              }}
              className="w-full py-2.5 bg-black hover:bg-neutral-800 text-white rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Star size={12} className="text-amber-400" />
              <span>Save Current Prompt as Preset</span>
            </button>
          ) : null
        }
      >
        <div className="flex bg-gray-100 p-0.5 rounded-xl border border-border">
          <button
            type="button"
            onClick={() => setPromptTab('saved')}
            className={`flex-1 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer ${
              promptTab === 'saved' ? 'bg-white text-black shadow-xs' : 'text-gray-500'
            }`}
          >
            <Star size={11} />
            <span>Saved Presets ({favorites.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setPromptTab('recent')}
            className={`flex-1 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer ${
              promptTab === 'recent' ? 'bg-white text-black shadow-xs' : 'text-gray-500'
            }`}
          >
            <Clock size={11} />
            <span>Recent ({recentUniquePrompts.length})</span>
          </button>
        </div>

        {promptTab === 'saved' ? (
          favorites.length === 0 ? (
            <div className="py-8 text-center space-y-1.5">
              <p className="text-xs font-bold text-gray-700">No saved prompt presets yet</p>
              <p className="text-[11px] text-gray-500">
                Write a prompt in the composer and click &ldquo;Save&rdquo; to keep reusable presets.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {favorites.map((fav) => (
                <div
                  key={fav.id}
                  onClick={() => {
                    setPrompt(fav.prompt);
                    setIsPromptsModalOpen(false);
                  }}
                  className="p-3 rounded-xl border border-border hover:border-black bg-gray-50 hover:bg-white transition-all cursor-pointer group flex items-start justify-between gap-2"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="text-xs font-black text-black truncate">
                      {fav.name}
                    </div>
                    <p className="text-[11px] text-gray-600 line-clamp-2 leading-snug">
                      {fav.prompt}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteFavorite(fav.id);
                    }}
                    className="p-1.5 text-gray-400 hover:text-red-500 rounded-lg cursor-pointer shrink-0"
                    title="Delete Preset"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          )
        ) : recentUniquePrompts.length === 0 ? (
          <div className="py-8 text-center text-xs text-gray-500">
            No recent prompts recorded yet.
          </div>
        ) : (
          <div className="space-y-2">
            {recentUniquePrompts.map((p, idx) => (
              <div
                key={idx}
                onClick={() => {
                  setPrompt(p);
                  setIsPromptsModalOpen(false);
                }}
                className="p-3 rounded-xl border border-border hover:border-black bg-gray-50 hover:bg-white transition-all cursor-pointer flex items-start justify-between gap-2"
              >
                <p className="text-[11px] text-gray-800 line-clamp-3 leading-snug flex-1">
                  {p}
                </p>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsPromptsModalOpen(false);
                    setPendingFavoritePrompt(p);
                    setFavoriteName(p.slice(0, 26));
                    setShowNamingFavorite(true);
                  }}
                  className="p-1.5 text-gray-400 hover:text-amber-500 rounded-lg cursor-pointer shrink-0"
                  title="Save as Preset"
                >
                  <Star size={13} />
                </button>
              </div>
            ))}
          </div>
        )}
      </WorkspaceModal>
    </main>
  );
};
