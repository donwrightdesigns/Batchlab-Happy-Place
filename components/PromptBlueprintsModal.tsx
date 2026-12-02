'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Camera,
  Film,
  Layers,
  Star,
  Clock,
  Home,
  Lightbulb,
  Sparkles,
  Heart,
  Edit2,
  Trash2,
  Copy,
  Check,
  ArrowRight,
  Plus,
  X,
  Clapperboard
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { STUDIO_BLUEPRINTS, StudioBlueprint } from '@/lib/prompts';
import { FavoritePrompt } from '@/lib/memory';

const DOMAIN_LABELS: Record<string, string> = {
  'real-estate': 'REAL ESTATE',
  'studio-lighting': 'STUDIO LIGHTING',
  'creative-portraits': 'CREATIVE PORTRAITS',
  cinematic: 'CINEMATIC & COMMERCIAL',
  custom: 'CUSTOM'
};

interface PromptBlueprintsModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialMediaType?: 'photo' | 'video';
  initialNav?:
    | 'all'
    | 'favorites'
    | 'recents'
    | 'real-estate'
    | 'studio-lighting'
    | 'creative-portraits'
    | 'cinematic'
    | 'custom';
  onUseBlueprint: (prompt: string, mediaType: 'photo' | 'video', systemPrompt?: string) => void;
  recentPrompts: string[];
  onDeleteRecent?: (idx: number) => void;
  onClearRecents?: () => void;
  customPresets: FavoritePrompt[];
  onSavePreset: (
    name: string,
    prompt: string,
    sysPrompt?: string,
    domain?: string,
    mediaType?: 'photo' | 'video'
  ) => void;
  onUpdatePreset: (
    id: string,
    name: string,
    prompt: string,
    sysPrompt?: string,
    domain?: string,
    mediaType?: 'photo' | 'video'
  ) => void;
  onDeletePreset: (id: string) => void;
}

export function PromptBlueprintsModal({
  isOpen,
  onClose,
  initialMediaType = 'photo',
  initialNav = 'all',
  onUseBlueprint,
  recentPrompts,
  onDeleteRecent,
  onClearRecents,
  customPresets,
  onSavePreset,
  onUpdatePreset,
  onDeletePreset
}: PromptBlueprintsModalProps) {
  const [mediaFilter, setMediaFilter] = useState<'photo' | 'video'>(initialMediaType);
  const [activeNav, setActiveNav] = useState<string>(initialNav);
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const savedFavs = localStorage.getItem('batchlab_favorite_blueprints');
      return savedFavs ? JSON.parse(savedFavs) : [];
    } catch {
      return [];
    }
  });
  const [builtinOverrides, setBuiltinOverrides] = useState<
    Record<string, { title: string; prompt: string }>
  >(() => {
    if (typeof window === 'undefined') return {};
    try {
      const savedOverrides = localStorage.getItem('batchlab_blueprint_overrides');
      return savedOverrides ? JSON.parse(savedOverrides) : {};
    } catch {
      return {};
    }
  });
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Inline Edit State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editPrompt, setEditPrompt] = useState('');

  // Add New Blueprint State
  const [isAdding, setIsAdding] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDomain, setNewDomain] = useState<
    'real-estate' | 'studio-lighting' | 'creative-portraits' | 'cinematic' | 'custom'
  >('studio-lighting');
  const [newPrompt, setNewPrompt] = useState('');

  const [prevOpenState, setPrevOpenState] = useState({ isOpen, initialMediaType, initialNav });
  if (
    prevOpenState.isOpen !== isOpen ||
    prevOpenState.initialMediaType !== initialMediaType ||
    prevOpenState.initialNav !== initialNav
  ) {
    setPrevOpenState({ isOpen, initialMediaType, initialNav });
    if (isOpen) {
      setMediaFilter(initialMediaType);
      setActiveNav(initialNav);
    }
  }

  if (!isOpen) return null;

  const toggleFavorite = (id: string) => {
    const next = favoriteIds.includes(id)
      ? favoriteIds.filter((f) => f !== id)
      : [...favoriteIds, id];
    setFavoriteIds(next);
    localStorage.setItem('batchlab_favorite_blueprints', JSON.stringify(next));
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  // Merge built-in blueprints (with any user edits) + user custom presets
  const mappedCustomBlueprints: StudioBlueprint[] = customPresets.map((cp) => {
    const dom = (cp.domain as StudioBlueprint['domain']) || 'custom';
    return {
      id: cp.id,
      title: cp.name,
      domain: dom,
      domainLabel: cp.domainLabel || DOMAIN_LABELS[dom] || 'CUSTOM',
      mediaType: cp.mediaType || 'photo',
      prompt: cp.prompt,
      systemPrompt: cp.systemPrompt || cp.systemInstruction,
      isCustom: true
    };
  });

  const allBlueprints: StudioBlueprint[] = [
    ...STUDIO_BLUEPRINTS.map((bp) => {
      const override = builtinOverrides[bp.id];
      return override ? { ...bp, title: override.title, prompt: override.prompt } : bp;
    }),
    ...mappedCustomBlueprints
  ];

  const mediaBlueprints = allBlueprints.filter((b) => b.mediaType === mediaFilter);
  const favCount = mediaBlueprints.filter((b) => favoriteIds.includes(b.id)).length;

  const filteredBlueprints = mediaBlueprints.filter((b) => {
    if (activeNav === 'all') return true;
    if (activeNav === 'favorites') return favoriteIds.includes(b.id);
    if (activeNav === 'custom') return b.isCustom;
    return b.domain === activeNav;
  });

  const startEditing = (bp: StudioBlueprint) => {
    setEditingId(bp.id);
    setEditTitle(bp.title);
    setEditPrompt(bp.prompt);
  };

  const saveEdit = (bp: StudioBlueprint) => {
    if (!editTitle.trim() || !editPrompt.trim()) return;
    if (bp.isCustom) {
      onUpdatePreset(
        bp.id,
        editTitle.trim(),
        editPrompt.trim(),
        bp.systemPrompt,
        bp.domain,
        bp.mediaType
      );
    } else {
      const nextOverrides = {
        ...builtinOverrides,
        [bp.id]: { title: editTitle.trim(), prompt: editPrompt.trim() }
      };
      setBuiltinOverrides(nextOverrides);
      localStorage.setItem('batchlab_blueprint_overrides', JSON.stringify(nextOverrides));
    }
    setEditingId(null);
  };

  const handleCreateBlueprint = () => {
    if (!newTitle.trim() || !newPrompt.trim()) return;
    onSavePreset(newTitle.trim(), newPrompt.trim(), undefined, newDomain, mediaFilter);
    setNewTitle('');
    setNewPrompt('');
    setIsAdding(false);
    setActiveNav(newDomain === 'custom' ? 'custom' : newDomain);
  };

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-[300] flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-md"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.97, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.97, y: 12 }}
          transition={{ duration: 0.2 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-6xl h-[88vh] bg-zinc-950 border border-white/10 rounded-3xl shadow-2xl flex flex-col overflow-hidden text-white"
        >
          {/* Top Header Bar */}
          <div className="px-6 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-4 bg-zinc-950 shrink-0">
            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-2xl bg-blue-600/15 border border-blue-500/30 flex items-center justify-center text-blue-400">
                <Camera className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2.5">
                  <h2 className="text-base sm:text-lg font-bold tracking-tight text-white uppercase">
                    Prompt Stack &amp; Blueprints
                  </h2>
                  <span className="text-xs font-mono text-white/40">
                    · {mediaBlueprints.length} Presets
                  </span>
                </div>
                <p className="text-xs text-white/40">
                  Curated commercial directives &amp; unified editable blueprints
                </p>
              </div>
            </div>

            {/* Center: Photo Prompts vs Video Prompts Segmented Switch */}
            <div className="flex items-center p-1 rounded-xl bg-zinc-900 border border-white/10">
              <button
                type="button"
                onClick={() => {
                  setMediaFilter('photo');
                  if (activeNav === 'recents') setActiveNav('all');
                }}
                className={cn(
                  'px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer',
                  mediaFilter === 'photo'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-white/50 hover:text-white'
                )}
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Photo Prompts</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMediaFilter('video');
                  if (activeNav === 'recents') setActiveNav('all');
                }}
                className={cn(
                  'px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer',
                  mediaFilter === 'video'
                    ? 'bg-purple-600 text-white shadow-sm'
                    : 'text-white/50 hover:text-white'
                )}
              >
                <Film className="w-3.5 h-3.5" />
                <span>Video Prompts</span>
              </button>
            </div>

            {/* Right: Close Button */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl text-white/40 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
                title="Close window"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Main Split Layout: Left Navigation + Right Cards */}
          <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
            {/* Left Sidebar Navigation */}
            <div className="w-full md:w-64 border-b md:border-b-0 md:border-r border-white/10 bg-zinc-900/40 p-4 flex flex-col justify-between shrink-0 overflow-y-auto">
              <div className="space-y-6">
                {/* Primary Navigation */}
                <div className="space-y-1">
                  <div className="px-3 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-white/30">
                    Navigation
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveNav('all')}
                    className={cn(
                      'w-full px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between transition-all cursor-pointer',
                      activeNav === 'all'
                        ? mediaFilter === 'video'
                          ? 'bg-purple-600 text-white shadow-sm'
                          : 'bg-blue-600 text-white shadow-sm'
                        : 'text-white/70 hover:bg-white/5 hover:text-white'
                    )}
                  >
                    <span className="flex items-center gap-2.5">
                      <Layers className="w-4 h-4" />
                      <span>All {mediaFilter === 'photo' ? 'Photo' : 'Video'} Blueprints</span>
                    </span>
                    <span className="text-[11px] font-mono opacity-80">
                      {mediaBlueprints.length}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveNav('favorites')}
                    className={cn(
                      'w-full px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between transition-all cursor-pointer',
                      activeNav === 'favorites'
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'text-white/70 hover:bg-white/5 hover:text-white'
                    )}
                  >
                    <span className="flex items-center gap-2.5">
                      <Star className="w-4 h-4 text-amber-400" />
                      <span>My Favorites</span>
                    </span>
                    <span className="text-[11px] font-mono text-amber-400">{favCount}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveNav('recents')}
                    className={cn(
                      'w-full px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between transition-all cursor-pointer',
                      activeNav === 'recents'
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'text-white/70 hover:bg-white/5 hover:text-white'
                    )}
                  >
                    <span className="flex items-center gap-2.5">
                      <Clock className="w-4 h-4" />
                      <span>Recent (Last 10)</span>
                    </span>
                    <span className="text-[11px] font-mono opacity-80">
                      {recentPrompts.length}
                    </span>
                  </button>
                </div>

                {/* Domains */}
                <div className="space-y-1">
                  <div className="px-3 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-white/30">
                    {mediaFilter === 'photo' ? 'Photo' : 'Video'} Blueprint Domains
                  </div>
                  {[
                    { id: 'real-estate', label: 'Real Estate & Architecture', icon: Home },
                    { id: 'studio-lighting', label: 'Capsules & Studio Lighting', icon: Lightbulb },
                    { id: 'creative-portraits', label: 'Creative Portraits', icon: Camera },
                    { id: 'cinematic', label: 'Cinematic & Fashion', icon: Clapperboard },
                    { id: 'custom', label: 'Custom Blueprints', icon: Sparkles }
                  ].map((dom) => {
                    const Icon = dom.icon;
                    const isSelected = activeNav === dom.id;
                    return (
                      <button
                        key={dom.id}
                        type="button"
                        onClick={() => setActiveNav(dom.id)}
                        className={cn(
                          'w-full px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-all cursor-pointer',
                          isSelected
                            ? mediaFilter === 'video'
                              ? 'bg-purple-600 text-white shadow-sm'
                              : 'bg-blue-600 text-white shadow-sm'
                            : 'text-white/70 hover:bg-white/5 hover:text-white'
                        )}
                      >
                        <Icon className="w-4 h-4" />
                        <span>{dom.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Bottom CTA: Add Blueprint */}
              <div className="pt-4 mt-4 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setIsAdding(true)}
                  className="w-full py-2.5 px-4 rounded-xl bg-white text-black hover:bg-zinc-200 text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-all shadow cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add {mediaFilter === 'photo' ? 'Photo' : 'Video'} Blueprint</span>
                </button>
              </div>
            </div>

            {/* Right Main Content: Blueprint Cards or Recent Prompts */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4 custom-scrollbar bg-zinc-950">
              {/* Add Blueprint Form */}
              <AnimatePresence>
                {isAdding && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="p-5 rounded-2xl bg-zinc-900 border border-blue-500/40 space-y-4 mb-4"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-white">
                        Create New {mediaFilter === 'photo' ? 'Photo' : 'Video'} Blueprint
                      </h3>
                      <button
                        type="button"
                        onClick={() => setIsAdding(false)}
                        className="text-white/40 hover:text-white cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={newTitle}
                        onChange={(e) => setNewTitle(e.target.value)}
                        placeholder="Blueprint Title (e.g. Editorial Capsule Flat-Lay)..."
                        className="bg-black border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white focus:border-blue-500 outline-none"
                      />
                      <select
                        value={newDomain}
                        onChange={(e) => setNewDomain(e.target.value as any)}
                        className="bg-black border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white focus:border-blue-500 outline-none"
                      >
                        <option value="studio-lighting">Capsules &amp; Studio Lighting</option>
                        <option value="real-estate">Real Estate &amp; Architecture</option>
                        <option value="creative-portraits">Creative Portraits</option>
                        <option value="cinematic">Cinematic &amp; Fashion</option>
                        <option value="custom">Custom Blueprints</option>
                      </select>
                    </div>
                    <textarea
                      value={newPrompt}
                      onChange={(e) => setNewPrompt(e.target.value)}
                      rows={3}
                      placeholder="Enter full transparent prompt directive..."
                      className="w-full bg-black border border-white/10 rounded-xl p-3.5 text-xs font-mono text-white/90 focus:border-blue-500 outline-none resize-y"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setIsAdding(false)}
                        className="px-4 py-2 rounded-xl text-xs font-semibold text-white/50 hover:text-white cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleCreateBlueprint}
                        className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
                      >
                        Save Blueprint
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* View 1: Recent Prompts */}
              {activeNav === 'recents' ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b border-white/10">
                    <span className="text-xs font-bold uppercase tracking-wider text-white/50">
                      Recent Session Directives ({recentPrompts.length})
                    </span>
                    {recentPrompts.length > 0 && onClearRecents && (
                      <button
                        type="button"
                        onClick={onClearRecents}
                        className="text-xs font-semibold text-red-400/80 hover:text-red-400 cursor-pointer"
                      >
                        Clear All Recents
                      </button>
                    )}
                  </div>

                  {recentPrompts.length === 0 ? (
                    <div className="py-16 text-center text-white/30 text-sm">
                      No recent prompts recorded yet. Run a batch to populate your history.
                    </div>
                  ) : (
                    recentPrompts.map((rp, idx) => (
                      <div
                        key={idx}
                        className="p-5 rounded-2xl bg-zinc-900/60 border border-white/10 hover:border-white/20 transition-all space-y-3"
                      >
                        <div className="flex items-center justify-between gap-4">
                          <div className="text-xs text-white/50 font-mono">
                            Recent Directive #{idx + 1}
                          </div>
                          <div className="flex items-center gap-2">
                            {onDeleteRecent && (
                              <button
                                type="button"
                                onClick={() => onDeleteRecent(idx)}
                                className="p-2 rounded-lg bg-white/5 hover:bg-red-500/20 text-white/40 hover:text-red-400 transition-colors cursor-pointer"
                                title="Remove from recents"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleCopy(`rec-${idx}`, rp)}
                              className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold uppercase tracking-wider text-white/80 flex items-center gap-1.5 transition-colors cursor-pointer"
                            >
                              {copiedId === `rec-${idx}` ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                                  <span>Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  <span>Copy</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onUseBlueprint(rp, mediaFilter);
                                onClose();
                              }}
                              className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-colors shadow cursor-pointer"
                            >
                              <span>Use</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <div className="p-4 rounded-xl bg-black/60 border border-white/5 font-mono text-xs text-white/80 leading-relaxed">
                          {rp}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              ) : (
                /* View 2: Blueprint Cards */
                <div className="space-y-4">
                  {filteredBlueprints.length === 0 ? (
                    <div className="py-16 text-center text-white/30 text-sm">
                      No blueprints found in this category. Click &quot;Add Blueprint&quot; to create
                      one.
                    </div>
                  ) : (
                    filteredBlueprints.map((bp) => {
                      const isFav = favoriteIds.includes(bp.id);
                      const isEditing = editingId === bp.id;

                      return (
                        <div
                          key={bp.id}
                          className="p-6 rounded-2xl bg-zinc-900/50 border border-white/10 hover:border-white/20 transition-all space-y-4"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-4">
                            <div className="space-y-1">
                              {/* Unboxed clean metadata line */}
                              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-blue-400">
                                <span>{bp.domainLabel}</span>
                                <span aria-hidden="true" className="text-white/20">
                                  ·
                                </span>
                                <span className="text-white/50">{bp.mediaType.toUpperCase()}</span>
                                {bp.isCustom && (
                                  <>
                                    <span aria-hidden="true" className="text-white/20">
                                      ·
                                    </span>
                                    <span className="text-amber-400">CUSTOM</span>
                                  </>
                                )}
                              </div>
                              <h3 className="text-base font-bold text-white tracking-tight">
                                {bp.title}
                              </h3>
                            </div>

                            {/* Action Buttons */}
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => toggleFavorite(bp.id)}
                                className={cn(
                                  'p-2 rounded-lg border transition-colors cursor-pointer',
                                  isFav
                                    ? 'bg-rose-500/15 border-rose-500/30 text-rose-400'
                                    : 'bg-white/5 border-white/10 text-white/40 hover:text-white'
                                )}
                                title={isFav ? 'Remove from Favorites' : 'Add to Favorites'}
                              >
                                <Heart className={cn('w-4 h-4', isFav && 'fill-rose-400')} />
                              </button>

                              <button
                                type="button"
                                onClick={() => (isEditing ? setEditingId(null) : startEditing(bp))}
                                className={cn(
                                  'p-2 rounded-lg border transition-colors cursor-pointer',
                                  isEditing
                                    ? 'bg-blue-600/20 border-blue-500/40 text-blue-400'
                                    : 'bg-white/5 border-white/10 text-white/40 hover:text-white'
                                )}
                                title="Edit Blueprint"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>

                              {bp.isCustom && (
                                <button
                                  type="button"
                                  onClick={() => onDeletePreset(bp.id)}
                                  className="p-2 rounded-lg bg-white/5 border border-white/10 text-white/40 hover:text-red-400 hover:border-red-500/30 transition-colors cursor-pointer"
                                  title="Delete Custom Blueprint"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => handleCopy(bp.id, bp.prompt)}
                                className="px-3.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold uppercase tracking-wider text-white/80 flex items-center gap-1.5 transition-colors cursor-pointer"
                              >
                                {copiedId === bp.id ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                                    <span>Copied</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3.5 h-3.5" />
                                    <span>Copy</span>
                                  </>
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  onUseBlueprint(bp.prompt, bp.mediaType, bp.systemPrompt);
                                  onClose();
                                }}
                                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-colors shadow cursor-pointer"
                              >
                                <span>Use</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Inline Editor or Monospace Prompt Box */}
                          {isEditing ? (
                            <div className="space-y-3 pt-2 border-t border-white/10">
                              <input
                                type="text"
                                value={editTitle}
                                onChange={(e) => setEditTitle(e.target.value)}
                                className="w-full bg-black border border-white/15 rounded-xl px-3.5 py-2 text-xs font-bold text-white focus:border-blue-500 outline-none"
                              />
                              <textarea
                                value={editPrompt}
                                onChange={(e) => setEditPrompt(e.target.value)}
                                rows={3}
                                className="w-full bg-black border border-white/15 rounded-xl p-3.5 text-xs font-mono text-white/90 focus:border-blue-500 outline-none resize-y"
                              />
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setEditingId(null)}
                                  className="px-3 py-1.5 text-xs font-semibold text-white/50 hover:text-white cursor-pointer"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={() => saveEdit(bp)}
                                  className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
                                >
                                  Save Changes
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="p-4 rounded-xl bg-black/60 border border-white/5 font-mono text-xs text-white/80 leading-relaxed">
                              {bp.prompt}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
