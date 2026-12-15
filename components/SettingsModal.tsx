'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Key,
  Sparkles,
  Flame,
  Zap,
  Sun,
  Check,
  X,
  Eye,
  EyeOff,
  RotateCcw,
  SlidersHorizontal,
  Film,
  Video,
  Copy,
  Terminal,
  ArrowLeft,
  Search,
  Eraser
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  DEFAULT_UNIVERSAL_PROMPT,
  GENRE_PRESETS,
  Preset,
  PromptInjectionsConfig,
  PromptInjectionCategory,
  DEFAULT_PROMPT_INJECTIONS,
  PROMPT_INJECTION_META
} from '@/lib/prompts';
import {
  StudioDomain,
  normalizeStudioDomain
} from '@/lib/gemini';
import { getModelCapabilities } from '@/lib/spicy';

export interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'model' | 'key' | 'system' | 'engine';

  // Stills Edit Model & Endpoint
  selectedModel: string;
  setSelectedModel: (m: string) => void;

  // Video / Motion Model & Endpoint
  veoModel?: string;
  setVeoModel?: (m: string) => void;
  videoAspectRatio?: '21:9' | '16:9' | '9:16' | string;
  setVideoAspectRatio?: (ar: any) => void;
  videoSize?: string;
  setVideoSize?: (s: string) => void;
  videoDuration?: number;
  setVideoDuration?: (d: number) => void;

  // Resolutions & Dimensions
  resolution: string;
  setResolution: (r: any) => void;
  spicySize?: string;
  setSpicySize?: (s: string) => void;
  customWidth?: number;
  setCustomWidth?: (w: number) => void;
  customHeight?: number;
  setCustomHeight?: (h: number) => void;

  // Quality & Additional Specs
  spicyQuality?: string;
  setSpicyQuality?: (q: string) => void;
  spicyModeration?: string;
  setSpicyModeration?: (m: string) => void;
  spicyBackground?: string;
  setSpicyBackground?: (b: string) => void;
  spicyOutputFormat?: string;
  setSpicyOutputFormat?: (f: string) => void;

  // Secret SpicyAPI Key
  spicyApiKey?: string;
  onSaveKey?: (key: string) => void;

  // System Config
  systemPrompt: string;
  setSystemPrompt: (p: string) => void;
  studioDomain?: StudioDomain;
  onSwitchDomain?: (d: StudioDomain) => void;
  promptInjections?: PromptInjectionsConfig;
  onUpdatePromptInjection?: (key: keyof PromptInjectionsConfig, value: string) => void;
  onResetPromptInjection?: (key: keyof PromptInjectionsConfig) => void;
  onResetAllPromptInjections?: () => void;
  thinkingLevel?: 'minimal' | 'medium' | 'high';
  setThinkingLevel?: (lvl: 'minimal' | 'medium' | 'high') => void;
  concurrency: number;
  setConcurrency: (c: number) => void;
  priority?: 'standard' | 'flex' | 'batch';
  setPriority?: (p: any) => void;

  // Presets
  customPresets?: Preset[];
  onSavePreset?: (name: string, prompt: string, sysPrompt?: string) => void;
  onUpdatePreset?: (id: string, name: string, prompt: string, sysPrompt?: string) => void;
  onDeletePreset?: (id: string) => void;
  currentPrompt?: string;
}

const IDENTITY_OPTIONS: Array<{
  id: StudioDomain;
  badge: string;
  key: keyof PromptInjectionsConfig;
}> = [
  { id: 'interior', badge: 'A) INTERIOR', key: 'identityInterior' },
  { id: 'exterior', badge: 'B) EXTERIOR', key: 'identityExterior' },
  { id: 'portrait', badge: 'C) PORTRAIT', key: 'identityPortrait' },
  { id: 'none', badge: 'D) NONE / BLANK SLATE', key: 'identityNone' }
];

const CATEGORY_TABS: Array<{ id: 'all' | PromptInjectionCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'identities', label: 'Identities (A–D)' },
  { id: 'anchors', label: 'Anchors & Swap' },
  { id: 'wardrobe', label: 'Dress-Up / Wardrobe' },
  { id: 'video', label: 'Video & Motion' },
  { id: 'tools', label: 'Tools & Chat' }
];

export function SettingsModal({
  isOpen,
  onClose,
  selectedModel,
  setSelectedModel,
  veoModel = 'minimax/h3/reference-to-video',
  setVeoModel,
  videoAspectRatio = '21:9',
  setVideoAspectRatio,
  videoSize = '768p',
  setVideoSize,
  videoDuration = 5,
  setVideoDuration,
  resolution,
  setResolution,
  setSpicySize = () => {},
  setSpicyQuality = () => {},
  spicyApiKey = '',
  onSaveKey = () => {},
  systemPrompt,
  setSystemPrompt,
  studioDomain = 'interior',
  onSwitchDomain,
  promptInjections,
  onUpdatePromptInjection,
  onResetPromptInjection,
  onResetAllPromptInjections,
  thinkingLevel = 'medium',
  setThinkingLevel,
  concurrency,
  setConcurrency
}: SettingsModalProps) {
  const [keyValue, setKeyValue] = useState(spicyApiKey);
  const [showKey, setShowKey] = useState(false);
  const [keySaved, setKeySaved] = useState(false);
  const [promptRestored, setPromptRestored] = useState(false);
  const [copiedMcp, setCopiedMcp] = useState(false);
  const [showMcpSnippet, setShowMcpSnippet] = useState(false);
  const [viewMode, setViewMode] = useState<'config' | 'system-prompts'>('config');
  const [promptCategory, setPromptCategory] = useState<'all' | PromptInjectionCategory>('all');
  const [promptSearch, setPromptSearch] = useState('');
  const [allRestored, setAllRestored] = useState(false);

  const [prevOpenState, setPrevOpenState] = useState({ isOpen, spicyApiKey });
  if (prevOpenState.isOpen !== isOpen || prevOpenState.spicyApiKey !== spicyApiKey) {
    setPrevOpenState({ isOpen, spicyApiKey });
    if (isOpen) {
      setKeyValue(spicyApiKey);
      setKeySaved(false);
      setViewMode('config');
    }
  }

  if (!isOpen) return null;

  // 1. Text-to-Image (T2I Only) Endpoints
  const isZImageT2I =
    selectedModel === 'alibaba/z-image-spicy-pro/text-to-image' ||
    selectedModel === 'alibaba/z-image-spicy-pro-t2i';

  const isQwenT2I =
    selectedModel === 'alibaba/qwen-image-2.1-turbo/text-to-image' ||
    selectedModel === 'alibaba/qwen-image-3-pro-t2i-spicy' ||
    selectedModel === 'qwenimage-2.1-turbo';

  const isSeedDream55T2I =
    selectedModel === 'bytedance/seedream-5.5/text-to-image' ||
    selectedModel === 'bytedance/seedream-5.5-t2i-spicy' ||
    (selectedModel.includes('seedream') && !selectedModel.includes('edit') && !selectedModel.includes('i2i'));

  // 2. Image-to-Image (I2I — Edit Stills) Endpoints
  const isSunburstI2I =
    selectedModel === 'openai/gpt-image-2.6-sunburst/edit' ||
    selectedModel === 'openai/gpt-image-2.6-sunburst-edit' ||
    selectedModel === 'openai/gpt-image-2.6-flare-edit';

  const isSeedDream55Edit =
    selectedModel === 'bytedance/seedream-5.5/edit' ||
    selectedModel === 'bytedance/seedream-5.5-i2i-spicy' ||
    (selectedModel.includes('seedream') && (selectedModel.includes('edit') || selectedModel.includes('i2i')));

  const isQwenEditI2I =
    selectedModel === 'alibaba/qwen-image-2.1-turbo/edit' ||
    selectedModel === 'alibaba/wan-2.7-image-i2i-spicy';

  const isStandardGemini = selectedModel === 'gemini-nano-banana-3';
  const isClassicNano21 = selectedModel === 'gemini-nano-banana-2.1';
  const isDraftGemini = selectedModel === 'gemini-3.1-flash-lite-image';

  // 3. Video Endpoints
  const isMinimaxH3 =
    veoModel === 'minimax/h3/reference-to-video' ||
    veoModel === 'minimax/h3/image-to-video' ||
    veoModel === 'minimax/minimax-h3-ref2v-spicy' ||
    veoModel === 'minimax/minimax-h3-i2v-spicy' ||
    veoModel === 'h3';

  const isSeedance25 =
    veoModel === 'bytedance/seedance-2.5/image-to-video' ||
    veoModel === 'bytedance/seedance-2.5/reference-to-video' ||
    veoModel === 'bytedance/seedance-2.5-ref2v-spicy' ||
    veoModel === 'seed';

  const isWan30 =
    veoModel === 'alibaba/happywan-prime/image-to-video' ||
    veoModel === 'alibaba/happywan-prime/reference-to-video' ||
    veoModel === 'alibaba/wan-3.0-prime/image-to-video' ||
    veoModel === 'alibaba/wan-3.0-pro/image-to-video' ||
    veoModel === 'alibaba/wan-2.7-i2v-spicy' ||
    veoModel === 'alibaba/wan-3.0-i2v-spicy' ||
    veoModel === 'wan3';

  const isOmniVideo = veoModel.includes('omni') || veoModel.startsWith('veo-') || veoModel === 'omni';
  const isPVideo = veoModel === 'p-video' || veoModel.includes('p-video') || veoModel.includes('pruna') || veoModel === 'pvid';

  const effectiveConcurrency = Math.min(20, Math.max(3, concurrency));

  const handleSaveKey = () => {
    onSaveKey(keyValue.trim());
    setKeySaved(true);
    setTimeout(() => setKeySaved(false), 1800);
  };

  const handleResetSystemPrompt = () => {
    setSystemPrompt(DEFAULT_UNIVERSAL_PROMPT);
    setPromptRestored(true);
    setTimeout(() => setPromptRestored(false), 1800);
  };

  const mcpConfigJson = JSON.stringify(
    {
      spicyapi: {
        command: "npx",
        args: ["--yes", "--package=@spicyapi/mcp", "spicyapi-mcp"],
        env: { SPICY_API_KEY: keyValue.trim() || "SPICY_API_KEY" }
      }
    },
    null,
    2
  );

  const handleCopyMcp = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(mcpConfigJson);
      setCopiedMcp(true);
      setTimeout(() => setCopiedMcp(false), 1800);
    }
  };

  const effectiveInjections: PromptInjectionsConfig = promptInjections ?? DEFAULT_PROMPT_INJECTIONS;
  const normalizedDomain = normalizeStudioDomain(studioDomain);
  const customizedCount = PROMPT_INJECTION_META.filter(
    (item) => effectiveInjections[item.key] !== DEFAULT_PROMPT_INJECTIONS[item.key]
  ).length;

  const filteredInjectionMeta = PROMPT_INJECTION_META.filter((item) => {
    if (promptCategory !== 'all' && item.category !== promptCategory) return false;
    const q = promptSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      item.label.toLowerCase().includes(q) ||
      item.target.toLowerCase().includes(q) ||
      item.key.toLowerCase().includes(q) ||
      effectiveInjections[item.key].toLowerCase().includes(q)
    );
  });

  const handleResetAllInjections = () => {
    onResetAllPromptInjections?.();
    setAllRestored(true);
    setTimeout(() => setAllRestored(false), 1800);
  };

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-[250] flex items-center justify-center p-3 sm:p-5 bg-black/80 backdrop-blur-md"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 10 }}
          transition={{ duration: 0.16 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-2xl max-h-[90vh] bg-zinc-950 border border-white/15 rounded-3xl shadow-2xl flex flex-col overflow-hidden text-white"
        >
          {/* Header */}
          <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-2 bg-zinc-900/40 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              {viewMode === 'system-prompts' ? (
                <>
                  <button
                    type="button"
                    onClick={() => setViewMode('config')}
                    className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                  >
                    <ArrowLeft className="w-3 h-3" />
                    <span>Config</span>
                  </button>
                  <span className="text-xs font-black uppercase tracking-widest text-amber-400 truncate">
                    System Prompts &amp; All Injections ({PROMPT_INJECTION_META.length})
                  </span>
                </>
              ) : (
                <>
                  <SlidersHorizontal className="w-4 h-4 text-amber-400 shrink-0" />
                  <span className="text-xs font-black uppercase tracking-widest text-white truncate">
                    Config · SpicyAPI, P-Video &amp; Gemini Pipeline
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {viewMode === 'config' && (
                <button
                  type="button"
                  onClick={() => setViewMode('system-prompts')}
                  className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-300 hover:text-amber-200 text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer"
                  title="Edit all Master Identities & System Prompt Injections"
                >
                  <Terminal className="w-3 h-3" />
                  <span>SYSTEM PROMPTS</span>
                  {customizedCount > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-amber-400 text-black text-[9px] font-mono font-black">
                      {customizedCount}
                    </span>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                className="p-1.5 text-white/40 hover:text-white rounded-full hover:bg-white/5 transition-colors cursor-pointer"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {viewMode === 'system-prompts' ? (
            <div className="flex-1 flex flex-col overflow-hidden">
              {/* Filter & Search Toolbar */}
              <div className="px-5 py-3 border-b border-white/10 bg-zinc-900/30 space-y-2.5 shrink-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {CATEGORY_TABS.map((tab) => {
                      const count =
                        tab.id === 'all'
                          ? PROMPT_INJECTION_META.length
                          : PROMPT_INJECTION_META.filter((i) => i.category === tab.id).length;
                      const active = promptCategory === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setPromptCategory(tab.id)}
                          className={cn(
                            'px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold transition-all cursor-pointer border',
                            active
                              ? 'bg-amber-500 text-black border-amber-400'
                              : 'bg-zinc-900 text-white/60 border-white/10 hover:text-white hover:border-white/25'
                          )}
                        >
                          {tab.label} ({count})
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={handleResetAllInjections}
                    className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-white/70 hover:text-white text-[10px] font-mono flex items-center gap-1 border border-white/10 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{allRestored ? 'All Reset' : 'Reset All'}</span>
                  </button>
                </div>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-white/35 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={promptSearch}
                    onChange={(e) => setPromptSearch(e.target.value)}
                    placeholder="Filter injections by name, route, or text..."
                    className="w-full bg-zinc-900 border border-white/10 focus:border-amber-400 rounded-xl pl-8 pr-3 py-1.5 text-xs font-mono text-white placeholder-white/30 outline-none"
                  />
                </div>
              </div>

              {/* Injections Scroll List */}
              <div className="flex-1 overflow-y-auto p-5 space-y-3 custom-scrollbar">
                {filteredInjectionMeta.length === 0 ? (
                  <div className="py-12 text-center text-xs font-mono text-white/40">
                    No prompt injections match &ldquo;{promptSearch}&rdquo;.
                  </div>
                ) : (
                  filteredInjectionMeta.map((item) => {
                    const currentVal = effectiveInjections[item.key];
                    const defaultVal = DEFAULT_PROMPT_INJECTIONS[item.key];
                    const isCustom = currentVal !== defaultVal;
                    const isBlank = currentVal.trim() === '';

                    return (
                      <div
                        key={item.key}
                        className={cn(
                          'p-3.5 rounded-2xl border space-y-2 transition-colors',
                          isCustom
                            ? 'bg-amber-500/[0.06] border-amber-400/35'
                            : 'bg-zinc-900/60 border-white/10'
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-[11px] font-black uppercase tracking-wide text-white">
                                {item.label}
                              </span>
                              {isCustom && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-300 border border-amber-400/30 text-[9px] font-mono font-bold">
                                  CUSTOM
                                </span>
                              )}
                              {isBlank && (
                                <span className="px-1.5 py-0.5 rounded bg-zinc-800 text-white/55 border border-white/10 text-[9px] font-mono">
                                  BLANK / DISABLED
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] font-mono text-white/45">{item.target}</p>
                            {item.tokens && item.tokens.length > 0 && (
                              <div className="flex items-center gap-1 pt-0.5 flex-wrap">
                                <span className="text-[9px] font-mono text-white/35">Tokens:</span>
                                {item.tokens.map((tok) => (
                                  <code
                                    key={tok}
                                    className="px-1.5 py-0.5 rounded bg-black/50 border border-white/10 text-[9px] font-mono text-cyan-300"
                                  >
                                    {tok}
                                  </code>
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => onUpdatePromptInjection?.(item.key, '')}
                              disabled={currentVal === ''}
                              className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-30 text-white/60 hover:text-white text-[9.5px] font-mono flex items-center gap-1 border border-white/10 cursor-pointer disabled:cursor-default"
                              title="Clear to empty string (disables this injection)"
                            >
                              <Eraser className="w-2.5 h-2.5" />
                              <span>Blank</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onResetPromptInjection?.(item.key)}
                              disabled={!isCustom}
                              className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-30 text-white/70 hover:text-white text-[9.5px] font-mono flex items-center gap-1 border border-white/10 cursor-pointer disabled:cursor-default"
                              title="Restore factory default"
                            >
                              <RotateCcw className="w-2.5 h-2.5" />
                              <span>Reset</span>
                            </button>
                          </div>
                        </div>

                        <textarea
                          value={currentVal}
                          onChange={(e) => onUpdatePromptInjection?.(item.key, e.target.value)}
                          rows={item.rows ?? 3}
                          placeholder="(Blank — no text injected for this slot)"
                          className="w-full bg-black/50 border border-white/10 focus:border-amber-400 rounded-xl p-2.5 text-[11px] font-mono leading-relaxed text-white/90 placeholder-white/25 outline-none resize-y"
                        />
                      </div>
                    );
                  })
                )}
              </div>

              {/* Footer */}
              <div className="px-5 py-3 border-t border-white/10 bg-zinc-900/40 flex items-center justify-between shrink-0">
                <span className="text-[10px] font-mono text-white/45">
                  Showing {filteredInjectionMeta.length} of {PROMPT_INJECTION_META.length} injections · Auto-saved locally
                </span>
                <button
                  type="button"
                  onClick={() => setViewMode('config')}
                  className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-[10.5px] font-black uppercase tracking-wider cursor-pointer transition-colors"
                >
                  Done · Back to Config
                </button>
              </div>
            </div>
          ) : (
            /* Unified Single-Page Body */
            <div className="flex-1 overflow-y-auto p-5 space-y-5 custom-scrollbar">
            {/* Dynamic Active Model Capabilities Matrix */}
            {(() => {
              const activeCap = getModelCapabilities(selectedModel);
              return (
                <div className="p-3.5 bg-gradient-to-r from-zinc-900 to-zinc-900/60 rounded-2xl border border-white/10 space-y-2">
                  <div className="flex items-center justify-between text-[10px] font-mono">
                    <span className="text-amber-400 font-bold uppercase flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5" />
                      <span>Live Model Capabilities: {activeCap.name}</span>
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-[8px] font-mono font-bold">
                      {activeCap.provider === 'spicy' ? 'SPICYAPI LIVE SPEC' : 'FIRST-PARTY SPEC'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[9px] font-mono">
                    <div className="flex items-center gap-1 flex-wrap">
                      <span className="text-white/40 uppercase">Aspect Ratios:</span>
                      {activeCap.supportedAspectRatios.map(r => (
                        <span key={r} className="px-1.5 py-0.5 rounded bg-white/10 text-white font-bold border border-white/5">
                          {r}
                        </span>
                      ))}
                    </div>
                    <div className="flex items-center gap-1 flex-wrap sm:justify-end">
                      <span className="text-white/40 uppercase">Sizes:</span>
                      {activeCap.supportedSizes.slice(0, 4).map(s => (
                        <span key={s} className="px-1.5 py-0.5 rounded bg-white/5 text-gray-300 border border-white/5">
                          {s}
                        </span>
                      ))}
                      {activeCap.supportedSizes.length > 4 && (
                        <span className="text-white/40">+{activeCap.supportedSizes.length - 4} more</span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* 1. TEXT 2 IMAGE ONLY (T2I) */}
            <div className="space-y-2">
              <div className="flex items-baseline justify-between px-0.5">
                <span className="text-[11px] font-black uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                  <Flame className="w-3.5 h-3.5 text-amber-400" />
                  <span>TEXT 2 IMAGE ONLY (T2I — GENERATE)</span>
                </span>
                <span className="text-[10px] font-mono italic text-white/45">
                  Z-Image, Qwen &amp; ByteDance SeedDream 5.5
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {/* z-image spicy pro */}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedModel('alibaba/z-image-spicy-pro/text-to-image');
                    setResolution('1K');
                    setSpicySize('1024x1024');
                    setSpicyQuality('high');
                  }}
                  className={cn(
                    "p-2.5 rounded-2xl border text-left transition-all flex items-center justify-between cursor-pointer",
                    isZImageT2I
                      ? "bg-emerald-500/15 border-emerald-400 text-white shadow-lg shadow-emerald-500/10"
                      : "bg-zinc-900/70 border-white/10 text-white/60 hover:text-white hover:border-white/20"
                  )}
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-black tracking-wide uppercase flex items-center gap-1">
                      <Zap className={cn("w-3 h-3 shrink-0", isZImageT2I ? "text-emerald-400" : "text-white/40")} />
                      <span className="truncate">Z-IMAGE PRO</span>
                    </div>
                    <div className="text-[9px] font-mono text-white/45 mt-0.5 truncate">
                      Cheap Spicy (T2I)
                    </div>
                  </div>
                  {isZImageT2I && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                </button>

                {/* qwenimage 2.1 turbo */}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedModel('alibaba/qwen-image-2.1-turbo/text-to-image');
                    if (resolution === '1K') setResolution('2K');
                    setSpicySize(resolution === '4K' ? '3840x2160' : '2560x1440');
                    setSpicyQuality('high');
                  }}
                  className={cn(
                    "p-2.5 rounded-2xl border text-left transition-all flex items-center justify-between cursor-pointer",
                    isQwenT2I
                      ? "bg-purple-500/15 border-purple-400 text-white shadow-lg shadow-purple-500/10"
                      : "bg-zinc-900/70 border-white/10 text-white/60 hover:text-white hover:border-white/20"
                  )}
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-black tracking-wide uppercase flex items-center gap-1">
                      <Flame className={cn("w-3 h-3 shrink-0", isQwenT2I ? "text-purple-400" : "text-white/40")} />
                      <span className="truncate">QWEN 2.1 TURBO</span>
                    </div>
                    <div className="text-[9px] font-mono text-white/45 mt-0.5 truncate">
                      Fast Spicy (T2I)
                    </div>
                  </div>
                  {isQwenT2I && <Check className="w-3.5 h-3.5 text-purple-400 shrink-0" />}
                </button>

                {/* SeedDream 5.5 Unified (T2I) */}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedModel('bytedance/seedream-5.5/text-to-image');
                    setSpicySize(resolution === '4K' ? '3840x2160' : resolution === '2K' ? '2560x1440' : '1024x1024');
                    setSpicyQuality('high');
                  }}
                  className={cn(
                    "p-2.5 rounded-2xl border text-left transition-all flex items-center justify-between cursor-pointer",
                    isSeedDream55T2I
                      ? "bg-cyan-500/20 border-cyan-400 text-white shadow-lg shadow-cyan-500/15"
                      : "bg-zinc-900/70 border-white/10 text-white/60 hover:text-white hover:border-white/20"
                  )}
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-black tracking-wide uppercase flex items-center gap-1">
                      <Sparkles className={cn("w-3 h-3 shrink-0", isSeedDream55T2I ? "text-cyan-400" : "text-white/40")} />
                      <span className="truncate">SEEDDREAM 5.5</span>
                    </div>
                    <div className="text-[9px] font-mono text-cyan-300/80 mt-0.5 truncate">
                      ★ Unified 1K–3K (T2I)
                    </div>
                  </div>
                  {isSeedDream55T2I && <Check className="w-3.5 h-3.5 text-cyan-400 shrink-0" />}
                </button>
              </div>
            </div>

            <div className="border-t border-white/10" />

            {/* 2. IMG 2 IMG (I2I — EDIT STILLS) */}
            <div className="space-y-2">
              <div className="flex items-baseline justify-between px-0.5">
                <span className="text-[11px] font-black uppercase tracking-wider text-white flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-blue-400" />
                  <span>IMG 2 IMG (I2I — EDIT STILLS)</span>
                </span>
                <span className="text-[10px] font-mono italic text-white/45">
                  SeedDream 5.5 (1K–3K), GPT 2.6 Sunburst, Qwen &amp; Gemini
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {/* SeedDream 5.5 Edit (ByteDance 1K-4K) */}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedModel('bytedance/seedream-5.5/edit');
                    setSpicySize(resolution === '4K' ? '3840x2160' : resolution === '2K' ? '2560x1440' : '1024x1024');
                    setSpicyQuality('high');
                  }}
                  className={cn(
                    "p-2.5 rounded-2xl border text-left transition-all flex items-center justify-between cursor-pointer",
                    isSeedDream55Edit
                      ? "bg-cyan-500/20 border-cyan-400 text-white shadow-lg shadow-cyan-500/15 ring-1 ring-cyan-400/40"
                      : "bg-zinc-900/70 border-white/10 text-white/60 hover:text-white hover:border-white/20"
                  )}
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-black tracking-wide uppercase flex items-center gap-1">
                      <Sparkles className={cn("w-3 h-3 shrink-0", isSeedDream55Edit ? "text-cyan-400" : "text-white/40")} />
                      <span className="truncate">SEEDDREAM 5.5</span>
                    </div>
                    <div className="text-[9px] font-mono text-cyan-300 mt-0.5 truncate font-semibold">
                      ★ 1K → 3K Edit
                    </div>
                  </div>
                  {isSeedDream55Edit && <Check className="w-3.5 h-3.5 text-cyan-400 shrink-0" />}
                </button>

                {/* GPT 2.6 Sunburst (Premium I2I) */}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedModel('openai/gpt-image-2.6-sunburst/edit');
                    if (resolution === '1K') setResolution('2K');
                    setSpicySize(resolution === '4K' ? '3840x2160' : '2560x1440');
                    setSpicyQuality('high');
                  }}
                  className={cn(
                    "p-2.5 rounded-2xl border text-left transition-all flex items-center justify-between cursor-pointer",
                    isSunburstI2I
                      ? "bg-amber-500/20 border-amber-400 text-white shadow-lg shadow-amber-500/15"
                      : "bg-zinc-900/70 border-white/10 text-white/60 hover:text-white hover:border-white/20"
                  )}
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-black tracking-wide uppercase flex items-center gap-1">
                      <Sun className={cn("w-3 h-3 shrink-0", isSunburstI2I ? "text-amber-400" : "text-white/40")} />
                      <span className="truncate">GPT SUNBURST</span>
                    </div>
                    <div className="text-[9px] font-mono text-amber-300/80 mt-0.5 truncate">
                      Premium 2.6 Stills
                    </div>
                  </div>
                  {isSunburstI2I && <Check className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                </button>

                {/* Qwen 2.1 Turbo Edit (Fast Spicy I2I) */}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedModel('alibaba/qwen-image-2.1-turbo/edit');
                    setResolution('2K');
                    setSpicySize('2560x1440');
                    setSpicyQuality('high');
                  }}
                  className={cn(
                    "p-2.5 rounded-2xl border text-left transition-all flex items-center justify-between cursor-pointer",
                    isQwenEditI2I
                      ? "bg-fuchsia-500/15 border-fuchsia-400 text-white shadow-lg shadow-fuchsia-500/10"
                      : "bg-zinc-900/70 border-white/10 text-white/60 hover:text-white hover:border-white/20"
                  )}
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-black tracking-wide uppercase flex items-center gap-1">
                      <Flame className={cn("w-3 h-3 shrink-0", isQwenEditI2I ? "text-fuchsia-400" : "text-white/40")} />
                      <span className="truncate">QWEN 2.1 TURBO</span>
                    </div>
                    <div className="text-[9px] font-mono text-white/45 mt-0.5 truncate">
                      Spicy Img2Img
                    </div>
                  </div>
                  {isQwenEditI2I && <Check className="w-3.5 h-3.5 text-fuchsia-400 shrink-0" />}
                </button>

                {/* Standard Gemini Nano Banana 3 */}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedModel('gemini-nano-banana-3');
                    if (resolution === '1K') setResolution('2K');
                  }}
                  className={cn(
                    "p-2.5 rounded-2xl border text-left transition-all flex items-center justify-between cursor-pointer",
                    isStandardGemini
                      ? "bg-blue-500/15 border-blue-400 text-white shadow-lg shadow-blue-500/10"
                      : "bg-zinc-900/70 border-white/10 text-white/60 hover:text-white hover:border-white/20"
                  )}
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-black tracking-wide uppercase flex items-center gap-1">
                      <Sparkles className={cn("w-3 h-3 shrink-0", isStandardGemini ? "text-blue-400" : "text-white/40")} />
                      <span className="truncate">STANDARD</span>
                    </div>
                    <div className="text-[9px] font-mono text-white/45 mt-0.5 truncate">
                      Nano Banana 3
                    </div>
                  </div>
                  {isStandardGemini && <Check className="w-3.5 h-3.5 text-blue-400 shrink-0" />}
                </button>

                {/* Classic Gemini Nano Banana 2.1 */}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedModel('gemini-nano-banana-2.1');
                    if (resolution === '1K') setResolution('2K');
                  }}
                  className={cn(
                    "p-2.5 rounded-2xl border text-left transition-all flex items-center justify-between cursor-pointer",
                    isClassicNano21
                      ? "bg-indigo-500/15 border-indigo-400 text-white shadow-lg shadow-indigo-500/10"
                      : "bg-zinc-900/70 border-white/10 text-white/60 hover:text-white hover:border-white/20"
                  )}
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-black tracking-wide uppercase flex items-center gap-1">
                      <Sparkles className={cn("w-3 h-3 shrink-0", isClassicNano21 ? "text-indigo-400" : "text-white/40")} />
                      <span className="truncate">CLASSIC 2.1</span>
                    </div>
                    <div className="text-[9px] font-mono text-white/45 mt-0.5 truncate">
                      Nano Banana 2.1
                    </div>
                  </div>
                  {isClassicNano21 && <Check className="w-3.5 h-3.5 text-indigo-400 shrink-0" />}
                </button>

                {/* Draft Nano Lite */}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedModel('gemini-3.1-flash-lite-image');
                    setResolution('1K');
                  }}
                  className={cn(
                    "p-2.5 rounded-2xl border text-left transition-all flex items-center justify-between cursor-pointer",
                    isDraftGemini
                      ? "bg-zinc-700/30 border-zinc-400 text-white"
                      : "bg-zinc-900/70 border-white/10 text-white/60 hover:text-white hover:border-white/20"
                  )}
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-black tracking-wide uppercase flex items-center gap-1">
                      <Zap className={cn("w-3 h-3 shrink-0", isDraftGemini ? "text-amber-400" : "text-white/40")} />
                      <span className="truncate">DRAFT</span>
                    </div>
                    <div className="text-[9px] font-mono text-white/45 mt-0.5 truncate">
                      1K Nano Lite
                    </div>
                  </div>
                  {isDraftGemini && <Check className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                </button>
              </div>

              {/* Nano Banana 3 Configurable Thinking Level (Minimal / Medium / High) */}
              {setThinkingLevel && (
                <div className="mt-2 p-2.5 rounded-2xl bg-zinc-900/80 border border-blue-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-black uppercase tracking-wider text-blue-300">
                        Nano Banana 3 Thinking Level
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-blue-500/15 text-[9px] font-mono text-blue-300">
                        Up to 14 Refs · 1K–4K
                      </span>
                    </div>
                    <p className="text-[9.5px] font-mono text-white/50">
                      Minimal = fastest 200+ matrix throughput · Medium = default · High = complex pose geometry &amp; typography
                    </p>
                  </div>

                  <div className="grid grid-cols-3 gap-1 bg-black/80 p-1 rounded-xl border border-white/10 shrink-0">
                    {(
                      [
                        { id: 'minimal', label: 'Minimal' },
                        { id: 'medium', label: 'Medium' },
                        { id: 'high', label: 'High' }
                      ] as const
                    ).map((lvl) => (
                      <button
                        key={lvl.id}
                        type="button"
                        onClick={() => setThinkingLevel(lvl.id)}
                        className={cn(
                          'px-2.5 py-1 rounded-lg text-[9.5px] font-mono font-bold uppercase tracking-wider transition-all cursor-pointer',
                          thinkingLevel === lvl.id
                            ? 'bg-blue-500 text-white shadow-sm'
                            : 'text-white/55 hover:text-white'
                        )}
                      >
                        {lvl.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="border-t border-white/10" />

            {/* 3. VIDEO / MOTION ENDPOINTS (SPICYAPI & GEMINI OMNI 1.2) */}
            <div className="space-y-2.5">
              <div className="flex items-baseline justify-between px-0.5">
                <span className="text-[11px] font-black uppercase tracking-wider text-orange-400 flex items-center gap-1.5">
                  <Film className="w-3.5 h-3.5" />
                  <span>VIDEO / MOTION ENDPOINTS (SPICYAPI &amp; OMNI 1.2)</span>
                </span>
                <span className="text-[10px] font-mono text-white/50">
                  {veoModel.split('/').slice(-1)[0]} · {videoDuration === -1 ? 'Auto' : `${videoDuration}s`} · {videoSize} · {videoAspectRatio}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {/* P-VIDEO 2 PRO (PRUNA AI - SpicyAPI) */}
                <button
                  type="button"
                  onClick={() => {
                    setVeoModel?.('pvid');
                    setVideoDuration?.(5);
                    setVideoSize?.('768p');
                    setVideoAspectRatio?.('16:9');
                  }}
                  className={cn(
                    "p-2.5 rounded-2xl border text-left transition-all flex items-center justify-between col-span-2 sm:col-span-1 cursor-pointer",
                    isPVideo
                      ? "bg-emerald-500/20 border-emerald-400 text-white shadow-lg shadow-emerald-500/15"
                      : "bg-zinc-900/70 border-white/10 text-white/60 hover:text-white hover:border-white/20"
                  )}
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-black tracking-wide uppercase flex items-center gap-1">
                      <Zap className={cn("w-3 h-3 shrink-0", isPVideo ? "text-emerald-400" : "text-white/40")} />
                      <span className="truncate">P-VIDEO 2 PRO</span>
                    </div>
                    <div className="text-[9.5px] font-mono text-emerald-300 mt-0.5 truncate font-semibold">
                      5–15s · 480p / 768p · SpicyAPI
                    </div>
                  </div>
                  {isPVideo && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                </button>

                {/* MiniMax H3 */}
                <button
                  type="button"
                  onClick={() => {
                    setVeoModel?.('h3');
                    setVideoDuration?.(6);
                    setVideoSize?.('768p');
                    setVideoAspectRatio?.('16:9');
                  }}
                  className={cn(
                    "p-2.5 rounded-2xl border text-left transition-all flex items-center justify-between cursor-pointer",
                    isMinimaxH3
                      ? "bg-orange-500/15 border-orange-400 text-white shadow-lg shadow-orange-500/10"
                      : "bg-zinc-900/70 border-white/10 text-white/60 hover:text-white hover:border-white/20"
                  )}
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-black tracking-wide uppercase flex items-center gap-1">
                      <Flame className={cn("w-3 h-3 shrink-0", isMinimaxH3 ? "text-orange-400" : "text-white/40")} />
                      <span className="truncate">MINIMAX H3</span>
                    </div>
                    <div className="text-[9.5px] font-mono text-white/45 mt-0.5 truncate">
                      4–30s · 480p / 768p / 2K
                    </div>
                  </div>
                  {isMinimaxH3 && <Check className="w-3.5 h-3.5 text-orange-400 shrink-0" />}
                </button>

                {/* Seeddance 2.5 */}
                <button
                  type="button"
                  onClick={() => {
                    setVeoModel?.('seed');
                    setVideoDuration?.(6);
                    setVideoSize?.('720p');
                    setVideoAspectRatio?.('16:9');
                  }}
                  className={cn(
                    "p-2.5 rounded-2xl border text-left transition-all flex items-center justify-between cursor-pointer",
                    isSeedance25
                      ? "bg-rose-500/15 border-rose-400 text-white shadow-lg shadow-rose-500/10"
                      : "bg-zinc-900/70 border-white/10 text-white/60 hover:text-white hover:border-white/20"
                  )}
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-black tracking-wide uppercase flex items-center gap-1">
                      <Flame className={cn("w-3 h-3 shrink-0", isSeedance25 ? "text-rose-400" : "text-white/40")} />
                      <span className="truncate">SEEDDANCE 2.5</span>
                    </div>
                    <div className="text-[9.5px] font-mono text-white/45 mt-0.5 truncate">
                      4–30s · 480p–4K · Audio
                    </div>
                  </div>
                  {isSeedance25 && <Check className="w-3.5 h-3.5 text-rose-400 shrink-0" />}
                </button>

                {/* HappyWan Prime (Alibaba Dec 2026) */}
                <button
                  type="button"
                  onClick={() => {
                    setVeoModel?.('wan3');
                    setVideoDuration?.(5);
                    setVideoSize?.('720p');
                    setVideoAspectRatio?.('16:9');
                  }}
                  className={cn(
                    "p-2.5 rounded-2xl border text-left transition-all flex items-center justify-between cursor-pointer",
                    isWan30
                      ? "bg-purple-500/15 border-purple-400 text-white shadow-lg shadow-purple-500/10"
                      : "bg-zinc-900/70 border-white/10 text-white/60 hover:text-white hover:border-white/20"
                  )}
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-black tracking-wide uppercase flex items-center gap-1">
                      <Zap className={cn("w-3 h-3 shrink-0", isWan30 ? "text-purple-400" : "text-white/40")} />
                      <span className="truncate">HAPPYWAN PRIME</span>
                    </div>
                    <div className="text-[9.5px] font-mono text-white/45 mt-0.5 truncate">
                      Auto / 2–45s · 480p–1080p
                    </div>
                  </div>
                  {isWan30 && <Check className="w-3.5 h-3.5 text-purple-400 shrink-0" />}
                </button>

                {/* Gemini Omni 1.2 Official Video */}
                <button
                  type="button"
                  onClick={() => {
                    setVeoModel?.('omni');
                    setVideoAspectRatio?.('16:9');
                    setVideoDuration?.(10);
                    setVideoSize?.('720p');
                  }}
                  className={cn(
                    "p-2.5 rounded-2xl border text-left transition-all flex items-center justify-between cursor-pointer",
                    isOmniVideo
                      ? "bg-blue-500/15 border-blue-400 text-white shadow-lg shadow-blue-500/10"
                      : "bg-zinc-900/70 border-white/10 text-white/60 hover:text-white hover:border-white/20"
                  )}
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-black tracking-wide uppercase flex items-center gap-1">
                      <Video className={cn("w-3 h-3 shrink-0", isOmniVideo ? "text-blue-400" : "text-white/40")} />
                      <span className="truncate">GEMINI OMNI 1.2</span>
                    </div>
                    <div className="text-[9.5px] font-mono text-white/45 mt-0.5 truncate">
                      3–15s · 360p–4K · Interactions
                    </div>
                  </div>
                  {isOmniVideo && <Check className="w-3.5 h-3.5 text-blue-400 shrink-0" />}
                </button>
              </div>
            </div>

            <div className="border-t border-white/10" />

            {/* 4. CONCURRENCY (3 - 20) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between px-0.5">
                <span className="text-[11px] font-black uppercase tracking-wider text-white">
                  Concurrency (3 - 20 Parallel Jobs)
                </span>
                <span className="px-2.5 py-0.5 rounded-lg bg-white/10 font-mono text-xs font-bold text-blue-400">
                  {effectiveConcurrency}
                </span>
              </div>

              <input
                type="range"
                min="3"
                max="20"
                step="1"
                value={effectiveConcurrency}
                onChange={(e) => setConcurrency(parseInt(e.target.value, 10))}
                className="w-full accent-blue-500 cursor-pointer"
              />

              <div className="flex justify-between text-[10px] font-mono text-white/35 px-0.5">
                <span>3 (Gentle)</span>
                <span>8 (Recommended)</span>
                <span>14 (Turbo)</span>
                <span>20 (Max Volume)</span>
              </div>
            </div>

            <div className="border-t border-white/10" />

            {/* 5. VIDEO & GENERATIVE API KEY (P_VIDEO_API_KEY / SPICY_API_KEY) */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between px-0.5">
                <span className="text-[11px] font-black uppercase tracking-wider text-white flex items-center gap-1.5">
                  <Key className="w-3.5 h-3.5 text-amber-400" />
                  <span>Video &amp; Pipeline Key (P_VIDEO_API_KEY / SPICY_API_KEY)</span>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowMcpSnippet(!showMcpSnippet)}
                    className="text-[10px] font-mono text-amber-400 hover:text-amber-300 flex items-center gap-1 cursor-pointer"
                  >
                    <Terminal className="w-3 h-3" />
                    <span>MCP Config</span>
                  </button>
                  {spicyApiKey && (
                    <span className="text-[10px] font-mono text-emerald-400 font-bold">Active</span>
                  )}
                </div>
              </div>
              <p className="text-[10px] font-mono text-white/45 px-0.5">
                Automatically loads from environment variable <code className="text-emerald-300">P_VIDEO_API_KEY</code> or <code className="text-amber-300">SPICY_API_KEY</code>. You can also override or update it here.
              </p>

              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <input
                    type={showKey ? 'text' : 'password'}
                    value={keyValue}
                    onChange={(e) => setKeyValue(e.target.value)}
                    placeholder="SpicyAPI Key (sk-spicy-...)"
                    className="w-full bg-zinc-900 border border-white/15 focus:border-amber-400 rounded-xl px-3.5 py-2 text-xs font-mono text-white placeholder-white/30 outline-none pr-9"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey(!showKey)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-white/40 hover:text-white cursor-pointer"
                  >
                    {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleSaveKey}
                  className={cn(
                    "px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all shrink-0 cursor-pointer",
                    keySaved
                      ? "bg-emerald-500 text-white"
                      : "bg-amber-500 hover:bg-amber-400 text-black font-black"
                  )}
                >
                  {keySaved ? 'Saved' : 'Save'}
                </button>
              </div>

              {/* Collapsible MCP Configuration Block */}
              {showMcpSnippet && (
                <div className="mt-2 p-3 bg-zinc-900/90 border border-white/10 rounded-2xl space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono text-amber-300 font-bold uppercase tracking-wider">
                      SpicyAPI MCP Client Config (@spicyapi/mcp)
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyMcp}
                      className="px-2 py-0.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[10px] font-mono flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      {copiedMcp ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedMcp ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  <pre className="text-[10.5px] font-mono text-white/70 bg-black/60 p-2.5 rounded-xl overflow-x-auto custom-scrollbar">
                    {mcpConfigJson}
                  </pre>
                </div>
              )}
            </div>

            <div className="border-t border-white/10" />

            {/* 6. MASTER SYSTEM PROMPT & PRESETS */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 px-0.5 flex-wrap">
                <span className="text-[11px] font-black uppercase tracking-wider text-white">
                  System Prompt &amp; Presets
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setViewMode('system-prompts')}
                    className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-300 hover:text-amber-200 text-[10px] font-black uppercase tracking-wider flex items-center gap-1 transition-all cursor-pointer"
                    title="Edit all 33 prompt injections across the app"
                  >
                    <Terminal className="w-3 h-3" />
                    <span>SYSTEM PROMPTS</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSystemPrompt('')}
                    className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-white/60 hover:text-white text-[10px] font-mono flex items-center gap-1 border border-white/10 cursor-pointer"
                    title="Blank out current system prompt"
                  >
                    <Eraser className="w-3 h-3" />
                    <span>Clear</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleResetSystemPrompt}
                    className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-white/60 hover:text-white text-[10px] font-mono flex items-center gap-1 border border-white/10 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{promptRestored ? 'Restored' : 'Reset'}</span>
                  </button>
                </div>
              </div>

              {/* A, B, C, D Master Injected Identities */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {IDENTITY_OPTIONS.map((opt) => {
                  const isActive = normalizedDomain === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        if (onSwitchDomain) {
                          onSwitchDomain(opt.id);
                        } else {
                          setSystemPrompt(
                            effectiveInjections[opt.key] ?? DEFAULT_PROMPT_INJECTIONS[opt.key]
                          );
                        }
                      }}
                      className={cn(
                        'px-2.5 py-1.5 rounded-xl border text-[10px] font-mono font-bold text-left transition-all flex items-center justify-between gap-1 cursor-pointer',
                        isActive
                          ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                          : 'bg-zinc-900/70 border-white/10 text-white/60 hover:text-white hover:border-white/25'
                      )}
                    >
                      <span className="truncate">{opt.badge}</span>
                      {isActive && <Check className="w-3 h-3 text-amber-400 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              {/* Extra Genre Presets */}
              <div className="flex flex-wrap gap-1.5">
                {GENRE_PRESETS.filter(
                  (gp) => !['interior', 'exterior', 'portrait', 'none'].includes(gp.id)
                ).map((gp) => (
                  <button
                    key={gp.id}
                    type="button"
                    onClick={() => setSystemPrompt(gp.systemPrompt)}
                    className="px-2 py-0.5 rounded-lg bg-zinc-900 hover:bg-white/10 text-white/65 hover:text-white text-[9.5px] font-mono border border-white/10 transition-all cursor-pointer"
                  >
                    {gp.badge}
                  </button>
                ))}
              </div>

              <textarea
                value={systemPrompt}
                onChange={(e) => setSystemPrompt(e.target.value)}
                rows={4}
                className="w-full bg-zinc-900 border border-white/15 rounded-2xl p-3 text-xs font-mono leading-relaxed text-white/85 focus:border-amber-400 outline-none resize-y"
                placeholder="Master system prompt (leave empty for Blank Slate / zero system injection)..."
              />
            </div>
          </div>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
export default SettingsModal;
