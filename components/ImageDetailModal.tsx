'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { 
  X, 
  ChevronLeft, 
  ChevronRight, 
  Maximize2, 
  CheckCircle2, 
  Loader2, 
  Image as ImageIcon, 
  Search, 
  Edit3, 
  MessageSquare, 
  Sparkles, 
  Download, 
  Star, 
  Trash2,
  Anchor,
  Video,
  Layers,
  Zap,
  Play,
  Film,
  Plus
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import ReactMarkdown from 'react-markdown';
import { BeforeAfterSlider } from './before-after-slider';
import { ImageFile, ImageVersion } from '@/hooks/useREBE';

interface ImageDetailModalProps {
  selectedImage: ImageFile;
  setSelectedImage: (img: ImageFile | null) => void;
  showSlider: boolean;
  setShowSlider: (show: boolean) => void;
  goToPreviousImage: () => void;
  goToNextImage: () => void;
  images: ImageFile[];
  openImageDetail: (img: ImageFile) => void;
  isAnalyzing: boolean;
  handleAnalyze: (imgId?: string) => void;
  analysisResult: string | null;
  analysisSuggestions?: string[];
  setPrompt: (update: (prev: string) => string) => void;
  reprocessPrompt: string;
  setReprocessPrompt: (p: string) => void;
  refineSource: 'original' | 'result';
  setRefineSource: (s: 'original' | 'result') => void;
  isProcessing: boolean;
  reprocessSingle: (newVariation?: boolean, imgId?: string, customPrompt?: string, sourceOverride?: 'original' | 'result') => void;
  handleImprovePrompt?: (prompt: string, mode?: 'create' | 'edit') => Promise<string>;
  isImprovingPrompt?: boolean;
  cancelTask?: (id: string) => void;
  retryTask?: (id: string) => void;
  suffix: string;
  removeImage: (id: string) => void;
  setImages: (update: (prev: ImageFile[]) => ImageFile[]) => void;
  saveAs: (blob: Blob, name: string) => void;
  characterContextCount?: number;
  characterContextEnabled?: boolean;
  maxContextImages?: number;
  onOpenCharacterDrawer?: () => void;
  isReferenceAnchor?: boolean;
  toggleReferenceAnchor?: (img: ImageFile) => void;
  onAnimateVideo?: (prompt: string, model?: string, choreography?: string, ratio?: string) => void;
}

const QUICK_EDIT_PRESETS = [
  { label: 'Twilight Dusk', icon: '🌆', prompt: 'Transition exterior to cinematic twilight dusk with warm 3000K interior lighting and rich deep blue sky' },
  { label: 'Warm Interior Lights', icon: '💡', prompt: 'Turn on all interior light fixtures with warm inviting 2700K ambient glow and realistic surface specular bounce' },
  { label: 'Erase Reflections', icon: '✨', prompt: 'Remove distracting window glare and harsh glass reflections, recover clear view outside' },
  { label: 'Vivid Green Grass', icon: '🌿', prompt: 'Enhance exterior lawn to lush manicured emerald green turf, fix patchy soil, natural saturation' },
  { label: 'Clean & Declutter', icon: '🛋', prompt: 'Digitally remove room clutter, loose cables, personal belongings, maintain architecture and floors' },
  { label: 'Sunny Brightness', icon: '☀️', prompt: 'Fill room with bright natural afternoon sunshine, high dynamic range exposure, clean whites' }
];

const CINEMATIC_MOTION_PRESETS = [
  { id: 'glide', label: 'Drone Glide', icon: '🎥', prompt: 'Steady forward drone glide smoothly advancing through architectural perspective, maintaining straight plumb verticals' },
  { id: 'push', label: 'Push-In Focus', icon: '🏙', prompt: 'Cinematic slow forward push-in, rich architectural lighting, subtle parallax depth reveal' },
  { id: 'orbit', label: 'Orbital Pan', icon: '🔄', prompt: 'Smooth 25-degree orbital arc around focal centroid with realistic parallax motion' },
  { id: 'twilight', label: 'Twilight Shift', icon: '🌅', prompt: 'Gentle time-lapse atmospheric shift as dusk settles, interior lights progressively illuminating' }
];

export const ImageDetailModal: React.FC<ImageDetailModalProps> = ({
  selectedImage,
  setSelectedImage,
  showSlider,
  setShowSlider,
  goToPreviousImage,
  goToNextImage,
  images,
  openImageDetail,
  isAnalyzing,
  handleAnalyze,
  analysisResult,
  analysisSuggestions = [],
  setPrompt,
  reprocessPrompt,
  setReprocessPrompt,
  refineSource,
  setRefineSource,
  isProcessing,
  reprocessSingle,
  handleImprovePrompt,
  isImprovingPrompt = false,
  cancelTask,
  retryTask,
  suffix,
  removeImage,
  setImages,
  saveAs,
  characterContextCount = 0,
  characterContextEnabled = false,
  maxContextImages = 10,
  onOpenCharacterDrawer,
  isReferenceAnchor = false,
  toggleReferenceAnchor,
  onAnimateVideo
}) => {
  // Tabs: 'edit' | 'video' | 'critique'
  const [activeTab, setActiveTab] = useState<'edit' | 'video' | 'critique'>('edit');

  // Build hydrated versions list
  const versions: ImageVersion[] = useMemo(() => {
    if (selectedImage.versions && selectedImage.versions.length > 0) {
      return selectedImage.versions;
    }
    const baseTime = selectedImage.file?.lastModified || 0;
    return [
      {
        id: 'original',
        url: selectedImage.preview,
        prompt: 'Original raw photo',
        timestamp: baseTime,
        label: 'Original',
        mediaType: 'image',
        sourceType: 'original'
      },
      ...(selectedImage.resultPreview ? [{
        id: 'v1',
        url: selectedImage.resultPreview,
        prompt: selectedImage.finalPrompt || 'Enhanced version',
        timestamp: baseTime + 1000,
        label: 'v1',
        mediaType: selectedImage.mediaType || 'image',
        sourceType: 'original' as const
      }] : [])
    ];
  }, [selectedImage]);

  // Active version tracking computed purely without cascading setState in effects
  const [versionOverride, setVersionOverride] = useState<{ imgId: string; verId: string } | null>(null);

  const activeVersionId = (versionOverride && versionOverride.imgId === selectedImage.id)
    ? versionOverride.verId
    : (selectedImage.activeVersionId || (selectedImage.resultPreview ? 'v1' : 'original'));

  // Find active version object
  const activeVersion = versions.find(v => v.id === activeVersionId) || versions[0];
  const activeMediaUrl = activeVersion?.url || selectedImage.resultPreview || selectedImage.preview;

  // Next version number for upcoming edit turn
  const nonOriginalVersions = versions.filter(v => v.id !== 'original');
  const nextVersionNum = nonOriginalVersions.length + 1;
  const nextVersionLabel = `v${nextVersionNum}`;

  // Suggestions from analysis
  const suggestionsToDisplay = selectedImage.analysisSuggestions || analysisSuggestions;
  const [clickedSuggestions, setClickedSuggestions] = useState<Set<string>>(new Set());

  // Context reference selection
  const [selectedContextIds, setSelectedContextIds] = useState<string[]>([]);
  const otherImages = images.filter(img => img.id !== selectedImage.id);

  // Video Tab States
  const [videoSource, setVideoSource] = useState<'original' | 'result'>(selectedImage.resultPreview ? 'result' : 'original');
  const [videoFormat, setVideoFormat] = useState<'16:9' | '9:16'>('16:9');
  const [videoDuration, setVideoDuration] = useState<'4s' | '6s' | '8s'>('6s');
  const [motionDirective, setMotionDirective] = useState<string>(
    'Cinematic slow forward push-in, rich architectural lighting, ultra-smooth motion'
  );
  const [selectedMotionPreset, setSelectedMotionPreset] = useState<string>('push');

  const currentIndex = images.findIndex(img => img.id === selectedImage.id);

  // Handle suggestion chip click
  const handleAddSuggestion = (sugg: string) => {
    setClickedSuggestions(prev => new Set(prev).add(sugg));
    setReprocessPrompt(
      reprocessPrompt.trim() 
        ? `${reprocessPrompt.trim()}, ${sugg}` 
        : sugg
    );
  };

  // Handle Preset click
  const handleAddPreset = (presetPrompt: string) => {
    setReprocessPrompt(
      reprocessPrompt.trim() 
        ? `${reprocessPrompt.trim()}, ${presetPrompt}` 
        : presetPrompt
    );
  };

  // Switch version
  const handleSelectVersion = (verId: string) => {
    setVersionOverride({ imgId: selectedImage.id, verId });
    if (verId === 'original') {
      setRefineSource('original');
    } else {
      setRefineSource('result');
    }
  };

  // Handle Apply Turn
  const handleApplyTurn = () => {
    const effectiveSource = activeVersionId === 'original' ? 'original' : 'result';
    reprocessSingle(false, selectedImage.id, reprocessPrompt, effectiveSource);
  };

  // Handle Video Generation
  const handleGenerateVideo = () => {
    if (onAnimateVideo) {
      onAnimateVideo(motionDirective, 'omni', selectedMotionPreset, videoFormat);
    } else {
      reprocessSingle(false, selectedImage.id, motionDirective, videoSource);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-2 sm:p-4 md:p-6">
      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={() => setSelectedImage(null)}
        className="absolute inset-0 bg-black/92 backdrop-blur-xl"
      />

      <motion.div 
        initial={{ scale: 0.94, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.94, opacity: 0 }}
        className="relative w-full max-w-7xl h-[94vh] bg-[#121417] border border-white/10 rounded-2xl md:rounded-3xl overflow-hidden shadow-2xl flex flex-col md:flex-row z-10"
      >
        {/* Left Side: Viewer & Visual Comparison */}
        <div className="w-full h-[45vh] md:h-full md:flex-1 relative bg-black flex items-center justify-center overflow-hidden group/viewer">
          {/* Top action pill overlays */}
          <div className="absolute top-4 left-4 z-20 flex items-center gap-2">
            <button 
              onClick={() => {
                const imgEl = document.querySelector('#main-viewer-img') as HTMLImageElement;
                if (imgEl) imgEl.requestFullscreen?.();
              }}
              className="px-2.5 py-1.5 rounded-lg bg-black/60 hover:bg-black/80 text-white/90 border border-white/10 text-[9px] font-mono uppercase tracking-wider flex items-center gap-1.5 backdrop-blur-md transition-all"
            >
              <Maximize2 size={11} />
              <span>Inspect</span>
            </button>
            <span className="px-2.5 py-1.5 rounded-lg bg-black/60 text-gray-400 border border-white/10 text-[9px] font-mono uppercase tracking-wider backdrop-blur-md flex items-center gap-1.5">
              <span>Branch:</span>
              <strong className="text-white font-bold">{activeVersion.label}</strong>
            </span>
          </div>

          {/* Media Element */}
          {activeVersionId === 'original' ? (
            <img 
              id="main-viewer-img"
              src={selectedImage.preview} 
              className="max-w-full max-h-full object-contain select-none"
              alt="Original"
            />
          ) : showSlider && selectedImage.preview ? (
            <BeforeAfterSlider 
              before={selectedImage.preview} 
              after={activeMediaUrl} 
            />
          ) : selectedImage.mediaType === 'video' || activeVersion.mediaType === 'video' ? (
            <video 
              src={activeMediaUrl} 
              autoPlay 
              loop 
              controls 
              playsInline 
              className="max-w-full max-h-full object-contain"
            />
          ) : (
            <img 
              id="main-viewer-img"
              src={activeMediaUrl} 
              className="max-w-full max-h-full object-contain select-none"
              alt="Enhanced Result"
            />
          )}

          {/* Slider comparison toggle */}
          {activeVersionId !== 'original' && selectedImage.preview && (
            <button 
              onClick={() => setShowSlider(!showSlider)}
              className={`absolute bottom-6 left-1/2 -translate-x-1/2 px-4 py-2 rounded-full backdrop-blur-md transition-all z-20 flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest cursor-pointer shadow-lg ${
                showSlider ? 'bg-amber-400 text-black font-black' : 'bg-white/15 text-white hover:bg-white/25 border border-white/15'
              }`}
            >
              <Maximize2 className="w-3.5 h-3.5" />
              {showSlider ? 'Hide Slider' : 'Compare vs Original'}
            </button>
          )}

          {/* Left/Right Chevrons */}
          <button 
            onClick={(e) => { e.stopPropagation(); goToPreviousImage(); }}
            className="absolute left-3 top-1/2 -translate-y-1/2 p-3 bg-black/50 hover:bg-black/80 text-white rounded-full backdrop-blur-md transition-all border border-white/10 opacity-80 md:opacity-0 md:group-hover/viewer:opacity-100 z-20 cursor-pointer"
            title="Previous Photo"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button 
            onClick={(e) => { e.stopPropagation(); goToNextImage(); }}
            className="absolute right-3 top-1/2 -translate-y-1/2 p-3 bg-black/50 hover:bg-black/80 text-white rounded-full backdrop-blur-md transition-all border border-white/10 opacity-80 md:opacity-0 md:group-hover/viewer:opacity-100 z-20 cursor-pointer"
            title="Next Photo"
          >
            <ChevronRight className="w-5 h-5" />
          </button>

          {/* Bottom batch thumbnail strip */}
          <div className="absolute bottom-3 left-4 right-4 hidden md:flex justify-center pointer-events-none z-20">
            <div className="bg-black/70 backdrop-blur-md p-1.5 rounded-2xl flex gap-1.5 overflow-x-auto max-w-full no-scrollbar pointer-events-auto border border-white/10">
              {images.map((img) => (
                <button
                  key={img.id}
                  onClick={(e) => { e.stopPropagation(); openImageDetail(img); }}
                  className={`relative w-9 h-9 rounded-lg overflow-hidden shrink-0 transition-all border-2 cursor-pointer ${
                    selectedImage.id === img.id ? 'border-amber-400 scale-110 shadow-lg' : 'border-transparent opacity-50 hover:opacity-90'
                  }`}
                >
                  <img 
                    src={img.resultPreview || img.preview} 
                    className="w-full h-full object-cover"
                    alt={img.file.name}
                  />
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right Side Control Deck */}
        <div className="w-full md:w-[460px] p-4 sm:p-6 flex flex-col justify-between text-white border-t md:border-t-0 md:border-l border-white/10 bg-[#16181D] overflow-y-auto custom-scrollbar">
          <div className="space-y-4">
            {/* Top Bar: Counter, Title, Quick Actions */}
            <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 mb-0.5">
                  <span className="text-[10px] text-gray-500 font-mono">
                    {currentIndex !== -1 ? currentIndex + 1 : 1} of {images.length}
                  </span>
                  <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-[9px] font-mono">
                    {selectedImage.status === 'completed' ? (
                      <span className="text-emerald-400 font-bold flex items-center gap-1">
                        <CheckCircle2 size={10} /> Completed
                      </span>
                    ) : selectedImage.status === 'processing' ? (
                      <span className="text-amber-400 font-bold flex items-center gap-1">
                        <Loader2 size={10} className="animate-spin" /> Processing
                      </span>
                    ) : selectedImage.status === 'queued' ? (
                      <span className="text-yellow-400 font-bold">Queued</span>
                    ) : (
                      <span className="text-gray-400">Idle</span>
                    )}
                  </div>
                </div>
                <h3 className="text-sm font-bold text-white truncate" title={selectedImage.file.name}>
                  {selectedImage.file.name}
                </h3>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleAnalyze(selectedImage.id)}
                  disabled={isAnalyzing}
                  className="px-2.5 py-1 bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white rounded-lg text-[9px] font-mono uppercase tracking-wider flex items-center gap-1 border border-white/10 cursor-pointer disabled:opacity-40"
                  title="Run Photographic Vision Analysis"
                >
                  {isAnalyzing ? <Loader2 size={10} className="animate-spin text-amber-400" /> : <Search size={10} className="text-amber-400" />}
                  <span>{isAnalyzing ? 'Analyzing' : 'Analyze'}</span>
                </button>

                <button 
                  onClick={() => {
                    const isFav = !selectedImage.isFavorite;
                    setImages(prev => prev.map(img => img.id === selectedImage.id ? { ...img, isFavorite: isFav } : img));
                    setSelectedImage({ ...selectedImage, isFavorite: isFav });
                  }}
                  className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                    selectedImage.isFavorite ? 'bg-amber-400/20 text-amber-400 border-amber-400/30' : 'bg-white/5 border-white/10 text-gray-400 hover:text-white'
                  }`}
                  title="Favorite this photo"
                >
                  <Star size={13} className={selectedImage.isFavorite ? 'fill-current' : ''} />
                </button>

                <button 
                  type="button"
                  onClick={() => {
                    const remaining = images.filter((img) => img.id !== selectedImage.id);
                    const nextCandidate =
                      remaining.length > 0
                        ? remaining[Math.min(currentIndex, remaining.length - 1)]
                        : null;
                    removeImage(selectedImage.id);
                    if (nextCandidate) {
                      openImageDetail(nextCandidate);
                    } else {
                      setSelectedImage(null);
                    }
                  }}
                  className="p-1.5 rounded-lg bg-white/5 border border-white/10 hover:bg-red-500/20 hover:text-red-400 text-gray-400 transition-colors cursor-pointer"
                  title="Delete from batch"
                >
                  <Trash2 size={13} />
                </button>

                <button 
                  onClick={() => setSelectedImage(null)}
                  className="p-1.5 rounded-lg bg-white/5 border border-white/10 hover:bg-white/20 text-gray-400 hover:text-white transition-colors cursor-pointer ml-1"
                >
                  <X size={14} />
                </button>
              </div>
            </div>

            {/* 3 Main Tabs: Multi-Turn Edit | Animate Video | Critique & Details */}
            <div className="grid grid-cols-3 gap-1 bg-black/40 p-1 rounded-xl border border-white/10">
              <button
                type="button"
                onClick={() => setActiveTab('edit')}
                className={`py-2 px-1 text-[9px] font-black uppercase tracking-wider rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  activeTab === 'edit'
                    ? 'bg-amber-400 text-black shadow-md'
                    : 'text-gray-400 hover:text-white hover:bg-white/5'
                }`}
              >
                <Sparkles size={11} />
                <span>Multi-Turn Edit</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('video')}
                className={`py-2 px-1 text-[9px] font-black uppercase tracking-wider rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  activeTab === 'video'
                    ? 'bg-purple-600 text-white shadow-md'
                    : 'text-gray-400 hover:text-white hover:bg-white/5'
                }`}
              >
                <Film size={11} />
                <span>Animate Video</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('critique')}
                className={`py-2 px-1 text-[9px] font-black uppercase tracking-wider rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  activeTab === 'critique'
                    ? 'bg-white/20 text-white shadow-md'
                    : 'text-gray-400 hover:text-white hover:bg-white/5'
                }`}
              >
                <Search size={11} />
                <span>Critique & Details</span>
              </button>
            </div>

            {/* TAB 1: MULTI-TURN EDIT */}
            {activeTab === 'edit' && (
              <div className="space-y-4">
                {/* Edit Turns & Versions Strip */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[9px] font-mono text-gray-400">
                    <span className="uppercase font-bold tracking-wider flex items-center gap-1">
                      <Layers size={11} className="text-amber-400" />
                      Edit Turns & Versions ({nonOriginalVersions.length})
                    </span>
                    <span className="text-gray-500 font-mono">
                      Active: <strong className="text-white">{activeVersion.label}</strong>
                    </span>
                  </div>

                  {/* Horizontal version cards */}
                  <div className="flex items-center gap-2 overflow-x-auto pb-1 custom-scrollbar">
                    {versions.map((ver) => {
                      const isActive = ver.id === activeVersionId;
                      return (
                        <button
                          key={ver.id}
                          type="button"
                          onClick={() => handleSelectVersion(ver.id)}
                          className={`relative group w-16 h-16 rounded-xl overflow-hidden shrink-0 border-2 transition-all cursor-pointer flex flex-col justify-end p-1 ${
                            isActive
                              ? 'border-amber-400 ring-2 ring-amber-400/30 scale-[1.02] shadow-lg'
                              : 'border-white/10 hover:border-white/30 opacity-75 hover:opacity-100'
                          }`}
                        >
                          <img 
                            src={ver.url} 
                            className="absolute inset-0 w-full h-full object-cover" 
                            alt={ver.label} 
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                          
                          {isActive && (
                            <div className="absolute top-1 right-1 p-0.5 bg-amber-400 rounded-full text-black">
                              <CheckCircle2 size={10} />
                            </div>
                          )}

                          <span className="relative z-10 text-[8px] font-black uppercase tracking-wider text-white">
                            {ver.label}
                          </span>
                        </button>
                      );
                    })}

                    {/* Next Version Dashed Card */}
                    <div className="w-16 h-16 rounded-xl border-2 border-dashed border-white/20 bg-white/[0.02] flex flex-col items-center justify-center text-gray-500 shrink-0">
                      <Plus size={14} className="mb-0.5" />
                      <span className="text-[8px] font-mono uppercase font-bold">{nextVersionLabel}</span>
                    </div>
                  </div>

                  <p className="text-[8px] text-gray-500 font-mono leading-relaxed">
                    {activeVersionId === 'original'
                      ? 'viewing original raw photo without enhancements. Any turn edit will branch directly from this original.'
                      : `viewing ${activeVersion.label}. Any turn edit will branch directly from this enhanced state.`}
                  </p>
                </div>

                {/* Turn-by-Turn Edit Instruction Textarea */}
                <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[9px] font-black uppercase tracking-wider text-amber-400 flex items-center gap-1">
                      <Sparkles size={11} />
                      Turn-by-Turn Edit Instruction
                    </span>
                    <span className="text-[8px] font-mono text-gray-400 bg-white/5 px-2 py-0.5 rounded-md border border-white/10 uppercase">
                      Branching From: {activeVersionId === 'original' ? 'Original Photo' : activeVersion.label.toUpperCase()}
                    </span>
                  </div>

                  <textarea
                    value={reprocessPrompt}
                    onChange={(e) => setReprocessPrompt(e.target.value)}
                    rows={3}
                    placeholder="Describe your next edit instruction (e.g. 'Add warm floor lighting', 'Remove glare on window', 'Make exterior twilight')..."
                    className="w-full bg-black/50 border border-white/10 hover:border-white/20 focus:border-amber-400/70 rounded-xl p-2.5 text-xs text-white font-mono leading-relaxed resize-none outline-none transition-all placeholder:text-gray-600"
                  />

                  {/* AI Polish Button */}
                  <div className="flex items-center justify-between pt-0.5">
                    {handleImprovePrompt && (
                      <button
                        type="button"
                        onClick={async () => {
                          if (!reprocessPrompt.trim() || isImprovingPrompt) return;
                          const enhanced = await handleImprovePrompt(reprocessPrompt, 'edit');
                          setReprocessPrompt(enhanced);
                        }}
                        disabled={isImprovingPrompt || !reprocessPrompt.trim()}
                        className="px-2.5 py-1 bg-amber-400/10 hover:bg-amber-400/20 text-amber-400 disabled:opacity-40 rounded-lg text-[8px] font-black uppercase tracking-wider transition-colors flex items-center gap-1 cursor-pointer"
                      >
                        {isImprovingPrompt ? <Loader2 size={9} className="animate-spin" /> : <Sparkles size={9} />}
                        <span>{isImprovingPrompt ? 'Polishing' : 'Polish Prompt'}</span>
                      </button>
                    )}
                    <span className="text-[8px] font-mono text-gray-500 ml-auto">100% Editable Text Block</span>
                  </div>
                </div>

                {/* 5 AI Prompt Improvements from Vision Analysis */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[8px] font-mono text-gray-400">
                    <span className="uppercase tracking-wider font-bold text-amber-400 flex items-center gap-1">
                      <Search size={10} />
                      Gemini Vision 5 Prompt Improvements
                    </span>
                    <span className="text-gray-500">Click to append</span>
                  </div>

                  {suggestionsToDisplay && suggestionsToDisplay.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {suggestionsToDisplay.map((sugg, idx) => {
                        const isAdded = clickedSuggestions.has(sugg);
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => handleAddSuggestion(sugg)}
                            className={`px-2.5 py-1.5 rounded-lg text-[9px] font-mono transition-all text-left flex items-center gap-1.5 cursor-pointer border ${
                              isAdded
                                ? 'bg-amber-400/20 text-amber-300 border-amber-400/40'
                                : 'bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white border-white/10'
                            }`}
                          >
                            <Sparkles size={9} className="text-amber-400 shrink-0" />
                            <span>{sugg}</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleAnalyze(selectedImage.id)}
                      disabled={isAnalyzing}
                      className="w-full p-2.5 rounded-xl border border-dashed border-amber-400/30 bg-amber-400/[0.04] hover:bg-amber-400/[0.08] text-amber-400 transition-all flex items-center justify-center gap-2 text-[9px] font-mono uppercase tracking-wider cursor-pointer disabled:opacity-40"
                    >
                      {isAnalyzing ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
                      <span>{isAnalyzing ? 'Analyzing Frame...' : '⚡ Run Vision Analysis to Generate 5 Prompt Improvements'}</span>
                    </button>
                  )}
                </div>

                {/* Quick Edit Presets */}
                <div className="space-y-1.5">
                  <span className="text-[8px] font-mono uppercase tracking-wider text-gray-400 font-bold">
                    Quick Edit Presets
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {QUICK_EDIT_PRESETS.map((preset, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleAddPreset(preset.prompt)}
                        className="p-2 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/10 text-left transition-all cursor-pointer flex items-center gap-2 group"
                      >
                        <span className="text-sm shrink-0">{preset.icon}</span>
                        <span className="text-[9px] font-bold text-gray-300 group-hover:text-white truncate">
                          {preset.label}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Context References Selector */}
                {otherImages.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[8px] font-mono tabular-nums text-gray-400">
                      <span className="uppercase tracking-wider font-bold">
                        Context References ({selectedContextIds.length}/{maxContextImages} Selected)
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1 custom-scrollbar">
                      {otherImages.slice(0, 14).map((other) => {
                        const isSelected = selectedContextIds.includes(other.id);
                        return (
                          <button
                            key={other.id}
                            type="button"
                            onClick={() => {
                              setSelectedContextIds(prev => 
                                isSelected 
                                  ? prev.filter(id => id !== other.id) 
                                  : (prev.length < maxContextImages ? [...prev, other.id] : prev)
                              );
                            }}
                            className={`relative w-11 h-11 rounded-lg overflow-hidden shrink-0 border-2 transition-all cursor-pointer ${
                              isSelected ? 'border-amber-400 ring-2 ring-amber-400/30 scale-105' : 'border-white/10 opacity-60 hover:opacity-100'
                            }`}
                          >
                            <img src={other.preview} className="w-full h-full object-cover" alt="" />
                            {isSelected && (
                              <div className="absolute inset-0 bg-amber-400/20 flex items-center justify-center">
                                <CheckCircle2 size={12} className="text-amber-400" />
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Apply Edit Turn CTA Button */}
                <button
                  type="button"
                  onClick={handleApplyTurn}
                  disabled={selectedImage.status === 'processing'}
                  className="w-full py-3 px-4 rounded-xl font-black uppercase tracking-[0.15em] text-xs flex items-center justify-center gap-2 transition-all bg-amber-400 hover:bg-amber-300 text-black shadow-lg shadow-amber-400/20 cursor-pointer disabled:opacity-40"
                >
                  {selectedImage.status === 'processing' ? (
                    <>
                      <Loader2 size={14} className="animate-spin text-black" />
                      <span>Processing Edit Turn...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles size={14} className="fill-black" />
                      <span>Apply Edit Turn ({nextVersionLabel})</span>
                    </>
                  )}
                </button>
              </div>
            )}

            {/* TAB 2: ANIMATE VIDEO */}
            {activeTab === 'video' && (
              <div className="space-y-4">
                <div className="p-3.5 rounded-2xl bg-gradient-to-br from-purple-950/30 to-black/50 border border-purple-500/30 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-black uppercase tracking-wider text-purple-300 flex items-center gap-1.5">
                        <Film size={13} className="text-purple-400" />
                        Omni 1.1 Motion
                      </h4>
                      <p className="text-[8px] text-gray-400 font-mono">
                        Direct In-Memory Buffer • Zero Token Re-Upload
                      </p>
                    </div>

                    {/* Source Toggle */}
                    <div className="flex items-center bg-black/40 p-0.5 rounded-lg border border-white/10 text-[8px] font-mono">
                      <button
                        type="button"
                        onClick={() => setVideoSource('original')}
                        className={`px-2 py-0.5 rounded ${videoSource === 'original' ? 'bg-purple-600 text-white font-bold' : 'text-gray-400 hover:text-white'}`}
                      >
                        ORIGINAL
                      </button>
                      <button
                        type="button"
                        onClick={() => setVideoSource('result')}
                        disabled={!selectedImage.resultPreview}
                        className={`px-2 py-0.5 rounded ${videoSource === 'result' ? 'bg-purple-600 text-white font-bold' : 'text-gray-400 hover:text-white disabled:opacity-30'}`}
                      >
                        RESULT
                      </button>
                    </div>
                  </div>

                  {/* Format & Duration Toggles */}
                  <div className="grid grid-cols-2 gap-2 text-[9px] font-mono">
                    <div className="space-y-1">
                      <span className="text-gray-400 uppercase text-[8px] font-bold">Format</span>
                      <div className="flex gap-1 bg-black/30 p-0.5 rounded-lg border border-white/10">
                        <button
                          type="button"
                          onClick={() => setVideoFormat('16:9')}
                          className={`flex-1 py-1 rounded text-center font-bold ${videoFormat === '16:9' ? 'bg-purple-600 text-white' : 'text-gray-400'}`}
                        >
                          16:9 LANDSCAPE
                        </button>
                        <button
                          type="button"
                          onClick={() => setVideoFormat('9:16')}
                          className={`flex-1 py-1 rounded text-center font-bold ${videoFormat === '9:16' ? 'bg-purple-600 text-white' : 'text-gray-400'}`}
                        >
                          9:16 REEL
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <span className="text-gray-400 uppercase text-[8px] font-bold">Duration</span>
                      <div className="flex gap-1 bg-black/30 p-0.5 rounded-lg border border-white/10">
                        {(['4s', '6s', '8s'] as const).map(d => (
                          <button
                            key={d}
                            type="button"
                            onClick={() => setVideoDuration(d)}
                            className={`flex-1 py-1 rounded text-center font-bold uppercase ${videoDuration === d ? 'bg-purple-600 text-white' : 'text-gray-400'}`}
                          >
                            {d}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Cinematic Motion Presets */}
                  <div className="space-y-1.5">
                    <span className="text-[8px] font-mono uppercase tracking-wider text-gray-400 font-bold">
                      Cinematic Motion Presets
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {CINEMATIC_MOTION_PRESETS.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setSelectedMotionPreset(p.id);
                            setMotionDirective(p.prompt);
                          }}
                          className={`p-2 rounded-xl text-left transition-all border cursor-pointer flex items-center gap-1.5 ${
                            selectedMotionPreset === p.id
                              ? 'bg-purple-600/20 border-purple-500 text-white'
                              : 'bg-white/[0.03] border-white/10 text-gray-400 hover:text-white'
                          }`}
                        >
                          <span>{p.icon}</span>
                          <span className="text-[9px] font-bold truncate">{p.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Motion Directive Textarea */}
                  <div className="space-y-1">
                    <span className="text-[8px] font-mono uppercase text-gray-400 font-bold">
                      Motion Directive
                    </span>
                    <textarea
                      value={motionDirective}
                      onChange={(e) => setMotionDirective(e.target.value)}
                      rows={2}
                      className="w-full bg-black/60 border border-white/10 rounded-xl p-2.5 text-xs text-white font-mono leading-relaxed resize-none outline-none focus:border-purple-500/70"
                    />
                  </div>

                  {/* Generate Video Button */}
                  <button
                    type="button"
                    onClick={handleGenerateVideo}
                    disabled={selectedImage.status === 'processing'}
                    className="w-full py-3 px-4 rounded-xl font-black uppercase tracking-[0.15em] text-xs flex items-center justify-center gap-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white shadow-lg shadow-purple-600/25 cursor-pointer disabled:opacity-40"
                  >
                    <Zap size={14} className="fill-white" />
                    <span>Generate Omni 1.1 Video</span>
                  </button>
                </div>
              </div>
            )}

            {/* TAB 3: CRITIQUE & DETAILS */}
            {activeTab === 'critique' && (
              <div className="space-y-3">
                {selectedImage.analysis || analysisResult ? (
                  <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-black uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                        <Search size={12} />
                        Photographic Vision Critique
                      </span>
                      <button
                        type="button"
                        onClick={() => handleAnalyze(selectedImage.id)}
                        disabled={isAnalyzing}
                        className="text-[8px] font-mono text-gray-400 hover:text-white uppercase transition-colors"
                      >
                        {isAnalyzing ? 'Re-analyzing...' : 'Re-run'}
                      </button>
                    </div>

                    <div className="text-[10px] text-gray-300 font-mono leading-relaxed bg-black/40 p-3 rounded-xl border border-white/5 max-h-56 overflow-y-auto custom-scrollbar">
                      <ReactMarkdown>{selectedImage.analysisCritique || selectedImage.analysis || analysisResult || ''}</ReactMarkdown>
                    </div>

                    {/* 5 suggestions cards */}
                    {suggestionsToDisplay && suggestionsToDisplay.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        <span className="text-[8px] font-mono text-gray-400 uppercase font-bold">
                          Key Improvements Identified
                        </span>
                        <div className="space-y-1">
                          {suggestionsToDisplay.map((sugg, i) => (
                            <div 
                              key={i}
                              className="p-2 rounded-lg bg-black/40 border border-white/5 flex items-center justify-between gap-2 text-[9px] font-mono"
                            >
                              <span className="text-gray-300 truncate">{sugg}</span>
                              <button
                                type="button"
                                onClick={() => handleAddSuggestion(sugg)}
                                className="px-2 py-0.5 rounded bg-amber-400/10 hover:bg-amber-400/20 text-amber-400 text-[8px] font-bold uppercase shrink-0 transition-colors cursor-pointer"
                              >
                                + Add
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button 
                        onClick={() => {
                          const critique = selectedImage.analysis || analysisResult || '';
                          setPrompt(prev => prev + '\n\n' + critique);
                        }}
                        className="py-2.5 bg-white/5 hover:bg-white/10 text-white rounded-xl border border-white/10 transition-all font-bold uppercase tracking-wider text-[9px] flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Edit3 size={11} />
                        Apply Globally
                      </button>
                      <button 
                        onClick={() => {
                          const critique = selectedImage.analysis || analysisResult || '';
                          setReprocessPrompt(reprocessPrompt ? `${reprocessPrompt}\n${critique}` : critique);
                        }}
                        className="py-2.5 bg-amber-400/20 hover:bg-amber-400/30 text-amber-400 rounded-xl border border-amber-400/30 transition-all font-bold uppercase tracking-wider text-[9px] flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Sparkles size={11} />
                        Refine Locally
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="py-12 px-6 rounded-2xl bg-white/[0.02] border border-white/10 flex flex-col items-center justify-center text-center space-y-3">
                    <div className="p-3 rounded-full bg-white/5 text-gray-500">
                      <Search size={22} />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-gray-300">No critique generated yet for this frame.</p>
                      <p className="text-[9px] font-mono text-gray-500 mt-0.5">
                        Gemini Flash Lite analyzes lighting, alignment, exposure, and provides 5 targeted prompt suggestions.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleAnalyze(selectedImage.id)}
                      disabled={isAnalyzing}
                      className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-black font-black uppercase text-[10px] tracking-wider transition-all shadow-md cursor-pointer disabled:opacity-40"
                    >
                      {isAnalyzing ? (
                        <span className="flex items-center gap-1.5">
                          <Loader2 size={12} className="animate-spin" /> Analyzing...
                        </span>
                      ) : (
                        <span>Run Photographic Analysis</span>
                      )}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Bottom Bar: Prev / Next / Download Active */}
          <div className="pt-4 mt-4 border-t border-white/10 flex items-center gap-2">
            <button
              type="button"
              onClick={goToPreviousImage}
              className="py-2.5 px-3 rounded-xl bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white border border-white/10 text-[9px] font-mono uppercase tracking-wider flex items-center gap-1 transition-all cursor-pointer"
            >
              <ChevronLeft size={13} />
              <span>Prev</span>
            </button>

            <button
              type="button"
              onClick={goToNextImage}
              className="py-2.5 px-3 rounded-xl bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white border border-white/10 text-[9px] font-mono uppercase tracking-wider flex items-center gap-1 transition-all cursor-pointer"
            >
              <span>Next</span>
              <ChevronRight size={13} />
            </button>

            <button
              type="button"
              onClick={async () => {
                if (!activeMediaUrl) return;
                try {
                  const { resolveMediaBlob, extensionFromMime } = await import('@/lib/download');
                  const blob = await resolveMediaBlob(activeMediaUrl);
                  if (!blob) return;
                  const isVideo = activeVersion.mediaType === 'video' || blob.type.startsWith('video/');
                  const ext = extensionFromMime(blob.type, isVideo ? '.mp4' : '.png');
                  const baseName = (selectedImage.file?.name || 'image').split('.')[0].replace(/[^\w.-]/g, '_');
                  saveAs(blob, `${baseName}_${activeVersion.label}${suffix}${ext}`);
                } catch (err) {
                  console.error('Download failed:', err);
                }
              }}
              className="flex-1 py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/15 text-[9px] font-mono uppercase tracking-widest font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              <Download size={13} />
              <span>Download Active ({activeVersion.label})</span>
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
