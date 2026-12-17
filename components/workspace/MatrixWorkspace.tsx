'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useDropzone } from 'react-dropzone';
import { get, set } from 'idb-keyval';
import {
  Shuffle,
  Grid,
  Users,
  Sparkles,
  Trash2,
  Loader2,
  Check,
  X,
  Plus,
  Upload,
  Pause,
  Play,
  Square,
  Download,
  SlidersHorizontal,
  Shirt,
  Image as ImageIcon,
  UserPlus,
  Layers,
  Maximize2,
  PanelLeftClose,
  PanelLeftOpen,
  Accessibility
} from 'lucide-react';
import { CharacterContextImage, ImageResolution } from '@/lib/gemini';
import { compressImage } from '@/lib/memory';
import type { ImageFile, MatrixBatchConfig } from '@/hooks/useREBE';
import type { CharacterProfile } from '@/lib/characterVault';

const MATRIX_POSES_IDB_KEY = 'rebe_matrix_poses_v1';

export interface MatrixPoseItem {
  id: string;
  label: string;
  base64: string;
  enabled: boolean;
  createdAt: number;
}

export interface MatrixSceneItem {
  id: string;
  title: string;
  base64: string;
  preview: string;
  enabled: boolean;
}

interface MatrixVaultProp {
  profiles: CharacterProfile[];
  activeProfileId: string;
  setActiveProfileId: (id: string) => void;
  allRefs: Array<any>;
  getRefsForProfile: (profileId: string) => CharacterContextImage[];
  createProfileWithFiles: (
    name: string,
    files: FileList | File[],
    notes?: string
  ) => Promise<string | null>;
  isUploadingRefs: boolean;
}

interface MatrixWorkspaceProps {
  vault: MatrixVaultProp;
  activeClothingImages: CharacterContextImage[];
  maxContextImages: number;
  selectedModel: string;
  activeModelName: string;
  resolution: ImageResolution;
  setResolution: (r: ImageResolution) => void;
  aspectRatio: string;
  setAspectRatio: (ar: any) => void;
  supportedAspectRatios: string[];
  images: ImageFile[];
  setImages: React.Dispatch<React.SetStateAction<ImageFile[]>>;
  processMatrixBatch: (config: MatrixBatchConfig) => Promise<void>;
  isProcessing: boolean;
  activeTasksCount: number;
  queuedTasksCount: number;
  processedCount: number;
  totalToProcess: number;
  isQueuePaused: boolean;
  togglePauseQueue: () => void;
  cancelAllQueuedTasks: () => void;
  isImprovingPrompt: boolean;
  handleImprovePrompt: (p: string, mode?: 'create' | 'edit') => Promise<string>;
  openImageDetail: (img: ImageFile) => void;
  removeImage: (id: string) => void;
  downloadAll: () => void;
  isExporting: boolean;
  setShowCharacterDrawer: (v: boolean) => void;
  setShowSettingsModal: (v: boolean) => void;
  onOpenBlueprints?: () => void;
}

export const MatrixWorkspace: React.FC<MatrixWorkspaceProps> = ({
  vault,
  activeClothingImages,
  maxContextImages,
  activeModelName,
  resolution,
  setResolution,
  aspectRatio,
  setAspectRatio,
  supportedAspectRatios,
  images,
  setImages,
  processMatrixBatch,
  isProcessing,
  activeTasksCount,
  queuedTasksCount,
  processedCount,
  totalToProcess,
  isQueuePaused,
  togglePauseQueue,
  cancelAllQueuedTasks,
  isImprovingPrompt,
  handleImprovePrompt,
  openImageDetail,
  removeImage,
  downloadAll,
  isExporting,
  setShowCharacterDrawer,
  setShowSettingsModal,
  onOpenBlueprints
}) => {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  // Axis 1: Target Scene / Ambiance Plates
  const [scenes, setScenes] = useState<MatrixSceneItem[]>([]);
  const [isUploadingScenes, setIsUploadingScenes] = useState(false);

  // Axis 2: Selected Character Profiles (Multi-select from Character Vault)
  const [selectedCharacterIds, setSelectedCharacterIds] = useState<string[]>([]);
  const [showQuickCharForm, setShowQuickCharForm] = useState(false);
  const [quickCharName, setQuickCharName] = useState('');
  const [quickCharNotes, setQuickCharNotes] = useState('');
  const [quickCharFiles, setQuickCharFiles] = useState<File[]>([]);
  const [isCreatingQuickChar, setIsCreatingQuickChar] = useState(false);
  const quickCharInputRef = useRef<HTMLInputElement>(null);

  // Axis 3: Pose Diagrams & Posture References (Persisted in IndexedDB)
  const [poses, setPoses] = useState<MatrixPoseItem[]>([]);
  const [isUploadingPoses, setIsUploadingPoses] = useState(false);
  const poseInputRef = useRef<HTMLInputElement>(null);

  // Combinatorial & Clothing Controls
  const [matrixMode, setMatrixMode] = useState<'full' | 'random'>('random');
  const [randomCharsPerScene, setRandomCharsPerScene] = useState<number>(5);
  const [randomPosesPerChar, setRandomPosesPerChar] = useState<number>(4);
  const [outfitMode, setOutfitMode] = useState<'scene' | 'character' | 'wardrobe'>('scene');
  const [customDirective, setCustomDirective] = useState<string>('');

  // Output Gallery Filters
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'completed' | 'processing' | 'queued' | 'error'
  >('all');
  const [charFilter, setCharFilter] = useState<string>('all');
  const [poseFilter, setPoseFilter] = useState<string>('all');
  const [sceneFilter, setSceneFilter] = useState<string>('all');

  // Hydrate Pose Library from IndexedDB
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const saved = await get<MatrixPoseItem[]>(MATRIX_POSES_IDB_KEY);
        if (mounted && Array.isArray(saved)) {
          setPoses(saved);
        }
      } catch (e) {
        console.warn('Failed to load Matrix poses from IndexedDB:', e);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const persistPoses = useCallback(async (next: MatrixPoseItem[]) => {
    setPoses(next);
    try {
      await set(MATRIX_POSES_IDB_KEY, next);
    } catch (e) {
      console.warn('Failed to persist Matrix poses:', e);
    }
  }, []);

  // Auto-select characters that have reference photos on initial mount
  useEffect(() => {
    if (selectedCharacterIds.length === 0 && vault.profiles.length > 0) {
      const profilesWithRefs = vault.profiles
        .filter((p) => vault.getRefsForProfile(p.id).length > 0)
        .map((p) => p.id);
      if (profilesWithRefs.length > 0) {
        setSelectedCharacterIds(profilesWithRefs);
      }
    }
  }, [vault.profiles, vault.allRefs.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const fileToDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

  // Dropzone for Target Scene / Ambiance Photos (supports 50+ photos)
  const handleDropScenes = useCallback(async (acceptedFiles: File[]) => {
    if (acceptedFiles.length === 0) return;
    setIsUploadingScenes(true);
    try {
      const added: MatrixSceneItem[] = [];
      for (const file of acceptedFiles) {
        if (!file.type.startsWith('image/')) continue;
        const rawDataUrl = await fileToDataUrl(file);
        const compressed = await compressImage(rawDataUrl, 2048, 0.88);
        const previewUrl = URL.createObjectURL(file);
        added.push({
          id: crypto.randomUUID(),
          title: file.name.replace(/\.[^/.]+$/, ''),
          base64: compressed,
          preview: previewUrl,
          enabled: true
        });
      }
      setScenes((prev) => [...prev, ...added]);
    } catch (e) {
      console.error('Failed to process dropped scenes:', e);
    } finally {
      setIsUploadingScenes(false);
    }
  }, []);

  const {
    getRootProps: getSceneDropProps,
    getInputProps: getSceneInputProps,
    isDragActive: isSceneDragActive
  } = useDropzone({
    onDrop: handleDropScenes,
    accept: { 'image/*': ['.jpeg', '.jpg', '.png', '.webp'] },
    multiple: true
  });

  // Dropzone for Pose Diagrams / Reference Photos
  const handleDropPoses = useCallback(
    async (files: FileList | File[]) => {
      const fileArray = Array.from(files);
      if (fileArray.length === 0) return;
      setIsUploadingPoses(true);
      try {
        const added: MatrixPoseItem[] = [];
        for (let i = 0; i < fileArray.length; i++) {
          const file = fileArray[i];
          if (!file.type.startsWith('image/')) continue;
          const rawDataUrl = await fileToDataUrl(file);
          const compressed = await compressImage(rawDataUrl, 1280, 0.85);
          const cleanLabel =
            file.name
              .replace(/\.[^/.]+$/, '')
              .replace(/[_-]+/g, ' ')
              .trim() || `Pose ${poses.length + i + 1}`;
          added.push({
            id: crypto.randomUUID(),
            label: cleanLabel.slice(0, 36),
            base64: compressed,
            enabled: true,
            createdAt: Date.now() + i
          });
        }
        await persistPoses([...poses, ...added]);
      } catch (e) {
        console.error('Failed to add pose diagrams:', e);
      } finally {
        setIsUploadingPoses(false);
      }
    },
    [poses, persistPoses]
  );

  // Quick Character Creator inside Matrix Workspace
  const handleCreateQuickCharacter = async () => {
    if (!quickCharName.trim() || quickCharFiles.length === 0) return;
    setIsCreatingQuickChar(true);
    try {
      const newProfileId = await vault.createProfileWithFiles(
        quickCharName.trim(),
        quickCharFiles,
        quickCharNotes.trim()
      );
      if (newProfileId) {
        setSelectedCharacterIds((prev) =>
          prev.includes(newProfileId) ? prev : [...prev, newProfileId]
        );
      }
      setQuickCharName('');
      setQuickCharNotes('');
      setQuickCharFiles([]);
      setShowQuickCharForm(false);
    } catch (e) {
      console.error('Failed to create quick character:', e);
    } finally {
      setIsCreatingQuickChar(false);
    }
  };

  const toggleCharacterSelection = (profileId: string) => {
    setSelectedCharacterIds((prev) =>
      prev.includes(profileId)
        ? prev.filter((id) => id !== profileId)
        : [...prev, profileId]
    );
  };

  // Active Axes Computation
  const enabledScenes = useMemo(() => scenes.filter((s) => s.enabled), [scenes]);

  const activeCharacters = useMemo(() => {
    return vault.profiles
      .filter((p) => selectedCharacterIds.includes(p.id))
      .map((p) => {
        const refs = vault.getRefsForProfile(p.id);
        const enabledRefs = refs.filter((r) => r.enabled !== false);
        return {
          id: p.id,
          name: p.name,
          notes: p.notes,
          refs: enabledRefs.length > 0 ? enabledRefs : refs
        };
      })
      .filter((c) => c.refs.length > 0);
  }, [vault, selectedCharacterIds]);

  const enabledPoses = useMemo(() => poses.filter((p) => p.enabled), [poses]);

  // Keep randomizer sliders bounded to available counts
  const effectiveCharsPerScene = useMemo(() => {
    if (activeCharacters.length === 0) return 0;
    return matrixMode === 'full'
      ? activeCharacters.length
      : Math.max(1, Math.min(randomCharsPerScene, activeCharacters.length));
  }, [matrixMode, randomCharsPerScene, activeCharacters.length]);

  const effectivePosesPerChar = useMemo(() => {
    if (enabledPoses.length === 0) return 0;
    return matrixMode === 'full'
      ? enabledPoses.length
      : Math.max(1, Math.min(randomPosesPerChar, enabledPoses.length));
  }, [matrixMode, randomPosesPerChar, enabledPoses.length]);

  const totalCombinations =
    enabledScenes.length * effectiveCharsPerScene * effectivePosesPerChar;

  const canLaunchMatrix =
    enabledScenes.length > 0 &&
    activeCharacters.length > 0 &&
    enabledPoses.length > 0 &&
    totalCombinations > 0;

  const handleLaunchMatrix = async () => {
    if (!canLaunchMatrix) return;
    await processMatrixBatch({
      scenes: enabledScenes,
      characters: activeCharacters,
      poses: enabledPoses,
      mode: matrixMode,
      randomCharsPerScene: effectiveCharsPerScene,
      randomPosesPerChar: effectivePosesPerChar,
      outfitMode,
      wardrobeRefs: outfitMode === 'wardrobe' ? activeClothingImages : [],
      customDirective
    });
  };

  // Filter generated output cards
  const matrixOutputImages = useMemo(() => {
    return images.filter((img) => {
      if (statusFilter !== 'all' && img.status !== statusFilter) return false;
      if (charFilter !== 'all' && img.matrixMeta?.characterName !== charFilter) {
        return false;
      }
      if (poseFilter !== 'all' && img.matrixMeta?.poseLabel !== poseFilter) {
        return false;
      }
      if (sceneFilter !== 'all' && img.matrixMeta?.sceneTitle !== sceneFilter) {
        return false;
      }
      return true;
    });
  }, [images, statusFilter, charFilter, poseFilter, sceneFilter]);

  const uniqueOutputChars = useMemo(
    () =>
      Array.from(
        new Set(images.map((i) => i.matrixMeta?.characterName).filter(Boolean) as string[])
      ),
    [images]
  );

  const uniqueOutputPoses = useMemo(
    () =>
      Array.from(
        new Set(images.map((i) => i.matrixMeta?.poseLabel).filter(Boolean) as string[])
      ),
    [images]
  );

  const uniqueOutputScenes = useMemo(
    () =>
      Array.from(
        new Set(images.map((i) => i.matrixMeta?.sceneTitle).filter(Boolean) as string[])
      ),
    [images]
  );

  const completedOutputCount = useMemo(
    () => images.filter((i) => i.status === 'completed').length,
    [images]
  );

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-[calc(100vh-57px)] bg-[#F8F9FA]">
      {/* Left Dock: 3-Axis Combinatorial Engine (Characters × Poses × Rules × Calculator) */}
      <aside
        className={`bg-zinc-950 text-white border-b lg:border-b-0 lg:border-r border-white/10 transition-all duration-300 flex flex-col shrink-0 ${
          isSidebarCollapsed ? 'lg:w-14' : 'w-full lg:w-[430px] xl:w-[460px]'
        }`}
      >
        {/* Sidebar Top Bar */}
        <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
          {!isSidebarCollapsed && (
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-cyan-400/15 border border-cyan-400/40 flex items-center justify-center text-cyan-300">
                <Shuffle size={14} />
              </div>
              <div>
                <h2 className="text-xs font-black uppercase tracking-wider text-white">
                  3-Axis Matrix & Randomizer
                </h2>
                <p className="text-[10px] text-white/50">
                  Scenes × Characters × Pose Diagrams
                </p>
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={() => setIsSidebarCollapsed((prev) => !prev)}
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white/60 hover:text-white transition-colors cursor-pointer ml-auto"
            title={isSidebarCollapsed ? 'Expand Matrix Controls' : 'Collapse Matrix Controls'}
          >
            {isSidebarCollapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
          </button>
        </div>

        {!isSidebarCollapsed && (
          <div className="flex-1 overflow-y-auto p-4 space-y-5">
            {/* AXIS 2: MULTI-CHARACTER ROSTER */}
            <section className="bg-zinc-900/90 border border-white/10 rounded-xl p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users size={13} className="text-cyan-400" />
                  <span className="text-[11px] font-black uppercase tracking-wider text-white">
                    Axis 2 · Character Roster
                  </span>
                  <span className="font-mono tabular-nums text-[10px] text-cyan-300 font-bold">
                    {activeCharacters.length} Selected
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowQuickCharForm((prev) => !prev)}
                    className="px-2 py-1 rounded-md bg-cyan-400/15 hover:bg-cyan-400/25 border border-cyan-400/35 text-cyan-300 text-[9px] font-black uppercase tracking-wider flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <UserPlus size={11} />
                    <span>+ Quick Char</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCharacterDrawer(true)}
                    className="px-2 py-1 rounded-md bg-white/5 hover:bg-white/10 border border-white/10 text-white/70 hover:text-white text-[9px] font-bold uppercase tracking-wider transition-colors cursor-pointer"
                    title="Open Full Character Reference Vault"
                  >
                    Vault
                  </button>
                </div>
              </div>

              {/* Quick Inline Character Creator */}
              {showQuickCharForm && (
                <div className="bg-black/60 border border-cyan-400/30 rounded-lg p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-wider text-cyan-300">
                      New Character Profile
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowQuickCharForm(false)}
                      className="text-white/40 hover:text-white cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={quickCharName}
                    onChange={(e) => setQuickCharName(e.target.value)}
                    placeholder="Character Name (e.g. Model A - Sofia)"
                    className="w-full px-2.5 py-1.5 rounded-md bg-zinc-900 border border-white/15 text-xs text-white placeholder:text-white/35 focus:outline-none focus:border-cyan-400"
                  />
                  <input
                    type="text"
                    value={quickCharNotes}
                    onChange={(e) => setQuickCharNotes(e.target.value)}
                    placeholder="Optional physical notes (hair, eyes, height, traits)"
                    className="w-full px-2.5 py-1.5 rounded-md bg-zinc-900 border border-white/15 text-[11px] text-white placeholder:text-white/35 focus:outline-none focus:border-cyan-400"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <input
                      ref={quickCharInputRef}
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files) {
                          setQuickCharFiles(Array.from(e.target.files));
                        }
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => quickCharInputRef.current?.click()}
                      className="flex-1 py-1.5 px-2.5 rounded-md bg-white/5 hover:bg-white/10 border border-dashed border-white/25 text-[10px] font-bold text-white/80 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Upload size={11} />
                      <span>
                        {quickCharFiles.length > 0
                          ? `${quickCharFiles.length} Ref Photo${quickCharFiles.length === 1 ? '' : 's'} Ready`
                          : 'Select 1–5 Ref Photos'}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={
                        !quickCharName.trim() ||
                        quickCharFiles.length === 0 ||
                        isCreatingQuickChar
                      }
                      onClick={handleCreateQuickCharacter}
                      className="px-3 py-1.5 rounded-md bg-cyan-400 hover:bg-cyan-300 disabled:opacity-40 text-black text-[10px] font-black uppercase tracking-wider flex items-center gap-1 cursor-pointer"
                    >
                      {isCreatingQuickChar ? (
                        <Loader2 size={11} className="animate-spin" />
                      ) : (
                        <Check size={11} />
                      )}
                      <span>Save</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Character List with Multi-Select Checkboxes */}
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
                {vault.profiles.map((profile) => {
                  const refs = vault.getRefsForProfile(profile.id);
                  const isSelected = selectedCharacterIds.includes(profile.id);
                  const thumb = refs[0]?.base64;
                  const hasRefs = refs.length > 0;

                  return (
                    <div
                      key={profile.id}
                      onClick={() => {
                        if (hasRefs) toggleCharacterSelection(profile.id);
                      }}
                      className={`flex items-center justify-between p-2 rounded-lg border transition-all ${
                        !hasRefs
                          ? 'bg-zinc-950/50 border-white/5 opacity-60'
                          : isSelected
                            ? 'bg-cyan-400/10 border-cyan-400/50 cursor-pointer'
                            : 'bg-zinc-950/80 border-white/10 hover:border-white/25 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                            isSelected && hasRefs
                              ? 'bg-cyan-400 border-cyan-400 text-black'
                              : 'border-white/30 bg-transparent'
                          }`}
                        >
                          {isSelected && hasRefs && <Check size={11} strokeWidth={3} />}
                        </div>
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={profile.name}
                            className="w-8 h-8 rounded-md object-cover border border-white/15 shrink-0"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-md bg-white/5 border border-white/10 flex items-center justify-center text-white/30 shrink-0">
                            <Users size={13} />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-white truncate">
                            {profile.name}
                          </p>
                          <p className="text-[10px] font-mono tabular-nums text-white/50">
                            {refs.length} ref photo{refs.length === 1 ? '' : 's'}
                            {profile.notes ? ' · has notes' : ''}
                          </p>
                        </div>
                      </div>

                      {!hasRefs && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            vault.setActiveProfileId(profile.id);
                            setShowCharacterDrawer(true);
                          }}
                          className="px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-[9px] font-bold uppercase tracking-wider text-amber-300 cursor-pointer"
                        >
                          + Add Refs
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {vault.profiles.length > 1 && (
                <div className="flex items-center justify-between pt-1 text-[10px] text-white/50">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedCharacterIds(
                        vault.profiles
                          .filter((p) => vault.getRefsForProfile(p.id).length > 0)
                          .map((p) => p.id)
                      )
                    }
                    className="hover:text-cyan-300 transition-colors cursor-pointer"
                  >
                    Select All with Refs
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedCharacterIds([])}
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    Clear Selection
                  </button>
                </div>
              )}
            </section>

            {/* AXIS 3: POSE DIAGRAMS & POSTURE REFERENCES */}
            <section className="bg-zinc-900/90 border border-white/10 rounded-xl p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Accessibility size={14} className="text-cyan-400" />
                  <span className="text-[11px] font-black uppercase tracking-wider text-white">
                    Axis 3 · Pose Diagrams
                  </span>
                  <span className="font-mono tabular-nums text-[10px] text-cyan-300 font-bold">
                    {enabledPoses.length}/{poses.length} Active
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    ref={poseInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files) handleDropPoses(e.target.files);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => poseInputRef.current?.click()}
                    disabled={isUploadingPoses}
                    className="px-2 py-1 rounded-md bg-cyan-400/15 hover:bg-cyan-400/25 border border-cyan-400/35 text-cyan-300 text-[9px] font-black uppercase tracking-wider flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    {isUploadingPoses ? (
                      <Loader2 size={11} className="animate-spin" />
                    ) : (
                      <Plus size={11} />
                    )}
                    <span>Add Poses</span>
                  </button>
                </div>
              </div>

              <p className="text-[10px] text-white/50 leading-relaxed">
                Drop stick figures, OpenPose skeletons, sketch diagrams, or real pose photos.
                The engine extracts only body posture & limb angles.
              </p>

              {poses.length === 0 ? (
                <button
                  type="button"
                  onClick={() => poseInputRef.current?.click()}
                  className="w-full py-6 px-3 rounded-lg border border-dashed border-white/20 hover:border-cyan-400/50 bg-black/40 hover:bg-cyan-400/5 flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer"
                >
                  <Upload size={18} className="text-cyan-400" />
                  <span className="text-[11px] font-bold text-white">
                    Drop or Upload Pose Diagrams (1–20+)
                  </span>
                  <span className="text-[9px] text-white/40">
                    Stick figures · OpenPose skeletons · Reference pose photos
                  </span>
                </button>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-0.5">
                    {poses.map((pose) => (
                      <div
                        key={pose.id}
                        className={`group relative rounded-lg border p-1.5 flex flex-col gap-1.5 transition-all ${
                          pose.enabled
                            ? 'bg-zinc-950 border-cyan-400/50'
                            : 'bg-zinc-950/40 border-white/10 opacity-50'
                        }`}
                      >
                        <div
                          onClick={() =>
                            persistPoses(
                              poses.map((p) =>
                                p.id === pose.id ? { ...p, enabled: !p.enabled } : p
                              )
                            )
                          }
                          className="relative h-24 w-full rounded bg-black overflow-hidden cursor-pointer"
                        >
                          <img
                            src={pose.base64}
                            alt={pose.label}
                            className="w-full h-full object-contain"
                          />
                          <div
                            className={`absolute top-1.5 left-1.5 w-4 h-4 rounded flex items-center justify-center border ${
                              pose.enabled
                                ? 'bg-cyan-400 border-cyan-400 text-black'
                                : 'bg-black/60 border-white/40 text-transparent'
                            }`}
                          >
                            <Check size={10} strokeWidth={3} />
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              persistPoses(poses.filter((p) => p.id !== pose.id));
                            }}
                            className="absolute top-1.5 right-1.5 p-1 rounded bg-black/70 text-white/60 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                            title="Delete Pose"
                          >
                            <Trash2 size={11} />
                          </button>
                        </div>
                        <input
                          type="text"
                          value={pose.label}
                          onChange={(e) =>
                            persistPoses(
                              poses.map((p) =>
                                p.id === pose.id ? { ...p, label: e.target.value } : p
                              )
                            )
                          }
                          className="w-full bg-transparent text-[10px] font-bold text-white/90 focus:text-cyan-300 focus:outline-none truncate px-1"
                          title="Edit Pose Label"
                        />
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center justify-between pt-1 text-[10px] text-white/50">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          persistPoses(poses.map((p) => ({ ...p, enabled: true })))
                        }
                        className="hover:text-cyan-300 transition-colors cursor-pointer"
                      >
                        Enable All
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          persistPoses(poses.map((p) => ({ ...p, enabled: false })))
                        }
                        className="hover:text-white transition-colors cursor-pointer"
                      >
                        Disable All
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => persistPoses([])}
                      className="text-red-400/70 hover:text-red-400 transition-colors cursor-pointer"
                    >
                      Clear Poses
                    </button>
                  </div>
                </>
              )}
            </section>

            {/* CLOTHING & AMBIANCE DIRECTIVE */}
            <section className="bg-zinc-900/90 border border-white/10 rounded-xl p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Shirt size={13} className="text-cyan-400" />
                  <span className="text-[11px] font-black uppercase tracking-wider text-white">
                    Outfit & Styling Rule
                  </span>
                </div>
                {onOpenBlueprints && (
                  <button
                    type="button"
                    onClick={onOpenBlueprints}
                    className="text-[9px] font-black uppercase tracking-wider text-blue-400 hover:text-blue-300 flex items-center gap-1 cursor-pointer"
                  >
                    <Layers size={11} />
                    <span>Blueprints</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-1.5 bg-black p-1 rounded-lg border border-white/10">
                <button
                  type="button"
                  onClick={() => setOutfitMode('scene')}
                  className={`py-1.5 px-2 rounded-md text-[9px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                    outfitMode === 'scene'
                      ? 'bg-cyan-400 text-black'
                      : 'text-white/60 hover:text-white'
                  }`}
                >
                  Scene Outfit
                </button>
                <button
                  type="button"
                  onClick={() => setOutfitMode('character')}
                  className={`py-1.5 px-2 rounded-md text-[9px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                    outfitMode === 'character'
                      ? 'bg-cyan-400 text-black'
                      : 'text-white/60 hover:text-white'
                  }`}
                >
                  Char Ref Outfit
                </button>
                <button
                  type="button"
                  onClick={() => setOutfitMode('wardrobe')}
                  className={`py-1.5 px-2 rounded-md text-[9px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                    outfitMode === 'wardrobe'
                      ? 'bg-emerald-400 text-black'
                      : 'text-white/60 hover:text-white'
                  }`}
                >
                  Wardrobe ({activeClothingImages.length})
                </button>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-white/60">
                    Optional Global Scene / Lighting Notes
                  </span>
                  {customDirective.trim() && (
                    <button
                      type="button"
                      disabled={isImprovingPrompt}
                      onClick={async () => {
                        const next = await handleImprovePrompt(customDirective, 'edit');
                        setCustomDirective(next);
                      }}
                      className="text-[9px] font-bold uppercase tracking-wider text-amber-400 hover:text-amber-300 flex items-center gap-1 cursor-pointer"
                    >
                      {isImprovingPrompt ? (
                        <Loader2 size={10} className="animate-spin" />
                      ) : (
                        <Sparkles size={10} />
                      )}
                      <span>Polish</span>
                    </button>
                  )}
                </div>
                <textarea
                  rows={2}
                  value={customDirective}
                  onChange={(e) => setCustomDirective(e.target.value)}
                  placeholder="Optional extra direction (e.g. Maintain shallow 85mm f/1.4 depth of field, warm golden hour rim light...)"
                  className="w-full rounded-lg bg-black/70 border border-white/15 p-2 text-xs text-white placeholder:text-white/30 focus:outline-none focus:border-cyan-400"
                />
              </div>
            </section>

            {/* COMBINATORIAL CALCULATOR & LAUNCH ENGINE */}
            <section className="bg-zinc-900 border border-cyan-400/30 rounded-xl p-3.5 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase tracking-wider text-cyan-300">
                  Combinatorial Mode
                </span>
                <button
                  type="button"
                  onClick={() => setShowSettingsModal(true)}
                  className="text-[10px] font-mono text-white/60 hover:text-white flex items-center gap-1 cursor-pointer"
                >
                  <SlidersHorizontal size={11} />
                  <span>{activeModelName}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5 bg-black p-1 rounded-lg border border-white/10">
                <button
                  type="button"
                  onClick={() => setMatrixMode('random')}
                  className={`py-1.5 px-2 rounded-md text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    matrixMode === 'random'
                      ? 'bg-cyan-400 text-black'
                      : 'text-white/60 hover:text-white'
                  }`}
                >
                  <Shuffle size={12} />
                  <span>Randomizer (N/Scene)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMatrixMode('full')}
                  className={`py-1.5 px-2 rounded-md text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    matrixMode === 'full'
                      ? 'bg-cyan-400 text-black'
                      : 'text-white/60 hover:text-white'
                  }`}
                >
                  <Grid size={12} />
                  <span>Full Matrix (S×C×P)</span>
                </button>
              </div>

              {matrixMode === 'random' && (
                <div className="space-y-2.5 bg-black/50 p-2.5 rounded-lg border border-white/10">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold text-white/80">
                      Characters per Scene
                    </span>
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min={1}
                        max={Math.max(1, activeCharacters.length)}
                        value={Math.min(
                          randomCharsPerScene,
                          Math.max(1, activeCharacters.length)
                        )}
                        onChange={(e) => setRandomCharsPerScene(Number(e.target.value))}
                        className="w-24 accent-cyan-400 cursor-pointer"
                      />
                      <span className="font-mono tabular-nums text-xs font-black text-cyan-300 w-10 text-right">
                        {effectiveCharsPerScene}/{activeCharacters.length}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold text-white/80">
                      Random Poses per Character
                    </span>
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min={1}
                        max={Math.max(1, enabledPoses.length)}
                        value={Math.min(
                          randomPosesPerChar,
                          Math.max(1, enabledPoses.length)
                        )}
                        onChange={(e) => setRandomPosesPerChar(Number(e.target.value))}
                        className="w-24 accent-cyan-400 cursor-pointer"
                      />
                      <span className="font-mono tabular-nums text-xs font-black text-cyan-300 w-10 text-right">
                        {effectivePosesPerChar}/{enabledPoses.length}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Resolution & Aspect Ratio Quick Bar */}
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <div className="flex items-center gap-1">
                  {(['1K', '2K', '4K'] as ImageResolution[]).map((res) => (
                    <button
                      key={res}
                      type="button"
                      onClick={() => setResolution(res)}
                      className={`px-2 py-1 rounded text-[9px] font-mono font-bold uppercase transition-colors cursor-pointer ${
                        resolution === res
                          ? 'bg-white text-black'
                          : 'bg-white/5 text-white/60 hover:text-white'
                      }`}
                    >
                      {res}
                    </button>
                  ))}
                </div>
                <select
                  value={aspectRatio}
                  onChange={(e) => setAspectRatio(e.target.value)}
                  className="bg-zinc-950 border border-white/15 rounded px-2 py-1 text-[10px] font-mono text-white focus:outline-none"
                >
                  {supportedAspectRatios.map((ar) => (
                    <option key={ar} value={ar}>
                      Ratio: {ar}
                    </option>
                  ))}
                </select>
              </div>

              {/* Live Combinatorial Formula Readout */}
              <div className="bg-black border border-white/10 rounded-lg p-2.5 flex items-center justify-between">
                <div className="font-mono tabular-nums text-[11px] text-white/80">
                  <span className="text-white font-bold">{enabledScenes.length}</span> Scenes ×{' '}
                  <span className="text-white font-bold">{effectiveCharsPerScene}</span> Chars ×{' '}
                  <span className="text-white font-bold">{effectivePosesPerChar}</span> Poses
                </div>
                <div className="font-mono tabular-nums text-sm font-black text-cyan-400">
                  = {totalCombinations} Images
                </div>
              </div>

              {/* Primary Launch Button */}
              <button
                type="button"
                disabled={!canLaunchMatrix}
                onClick={handleLaunchMatrix}
                className="w-full py-3 px-4 rounded-xl bg-cyan-400 hover:bg-cyan-300 disabled:bg-zinc-800 disabled:text-white/30 text-black font-black uppercase tracking-wider text-xs flex items-center justify-center gap-2 transition-all shadow-lg shadow-cyan-500/10 cursor-pointer"
              >
                <Shuffle size={15} />
                <span>
                  {canLaunchMatrix
                    ? `Generate Matrix Batch (${totalCombinations} Image${totalCombinations === 1 ? '' : 's'})`
                    : 'Add Scenes + Select Characters + Add Poses'}
                </span>
              </button>

              {/* Queue Pause / Resume / Cancel Controls for Large Runs */}
              {(isProcessing || isQueuePaused) && (
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={togglePauseQueue}
                    className={`flex-1 py-2 px-3 rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${
                      isQueuePaused
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                        : 'bg-amber-500/15 border-amber-400/40 text-amber-300 hover:bg-amber-500/25'
                    }`}
                  >
                    {isQueuePaused ? <Play size={12} /> : <Pause size={12} />}
                    <span>{isQueuePaused ? 'Resume Queue' : 'Pause Queue'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={cancelAllQueuedTasks}
                    className="py-2 px-3 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-red-300 text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Square size={11} />
                    <span>Cancel Queued ({queuedTasksCount})</span>
                  </button>
                </div>
              )}
            </section>
          </div>
        )}
      </aside>

      {/* Right Stage: Axis 1 Target Scenes Dropzone + Generated Matrix Output Gallery */}
      <main className="flex-1 flex flex-col min-w-0 p-4 sm:p-6 space-y-6 overflow-y-auto">
        {/* AXIS 1: TARGET SCENE / AMBIANCE PHOTOS DECK */}
        <section className="bg-white border border-gray-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-700 font-mono text-[10px] font-black uppercase tracking-wider">
                  Axis 1 · Target Scenes & Ambiance
                </span>
                <span className="font-mono tabular-nums text-xs font-bold text-gray-900">
                  {enabledScenes.length} of {scenes.length} Scenes Active
                </span>
              </div>
              <p className="text-xs text-gray-500 mt-0.5">
                Drop 1 to 50+ reference photos that define the location, lighting, camera angle,
                ambiance, and default outfit styling.
              </p>
            </div>

            <div className="flex items-center gap-2">
              {scenes.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setScenes((prev) => prev.map((s) => ({ ...s, enabled: true })))
                    }
                    className="px-2.5 py-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 text-[10px] font-bold uppercase tracking-wider text-gray-700 cursor-pointer"
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setScenes((prev) => prev.map((s) => ({ ...s, enabled: false })))
                    }
                    className="px-2.5 py-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 text-[10px] font-bold uppercase tracking-wider text-gray-700 cursor-pointer"
                  >
                    Deselect All
                  </button>
                  <button
                    type="button"
                    onClick={() => setScenes([])}
                    className="px-2.5 py-1.5 rounded-lg border border-red-200 hover:bg-red-50 text-[10px] font-bold uppercase tracking-wider text-red-600 cursor-pointer"
                  >
                    Clear Scenes
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Target Scene Dropzone + Thumbnail Grid */}
          <div
            {...getSceneDropProps()}
            className={`border-2 border-dashed rounded-xl p-4 transition-all cursor-pointer ${
              isSceneDragActive
                ? 'border-cyan-500 bg-cyan-50/40'
                : 'border-gray-300 hover:border-gray-400 bg-gray-50/60'
            }`}
          >
            <input {...getSceneInputProps()} />
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-black text-white flex items-center justify-center shrink-0">
                  {isUploadingScenes ? (
                    <Loader2 size={18} className="animate-spin text-cyan-400" />
                  ) : (
                    <Upload size={18} />
                  )}
                </div>
                <div>
                  <p className="text-xs font-black uppercase tracking-wider text-gray-900">
                    {isUploadingScenes
                      ? 'Indexing Target Scene Photos...'
                      : 'Drop Target Scene / Ambiance Photos Here (1–50+ Photos)'}
                  </p>
                  <p className="text-[11px] text-gray-500">
                    Each selected scene will be combined with your selected Characters and Pose
                    Diagrams.
                  </p>
                </div>
              </div>
              <span className="px-3 py-1.5 rounded-lg bg-black text-white text-[10px] font-black uppercase tracking-wider shrink-0">
                + Browse Scenes
              </span>
            </div>
          </div>

          {scenes.length > 0 && (
            <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 xl:grid-cols-8 gap-2.5 max-h-60 overflow-y-auto pt-1">
              {scenes.map((scene, idx) => (
                <div
                  key={scene.id}
                  onClick={() =>
                    setScenes((prev) =>
                      prev.map((s) =>
                        s.id === scene.id ? { ...s, enabled: !s.enabled } : s
                      )
                    )
                  }
                  className={`group relative rounded-xl overflow-hidden border-2 transition-all cursor-pointer aspect-4/5 bg-gray-100 ${
                    scene.enabled
                      ? 'border-cyan-500 shadow-xs'
                      : 'border-gray-200 opacity-50'
                  }`}
                >
                  <img
                    src={scene.preview}
                    loading="lazy"
                    decoding="async"
                    alt={scene.title}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-1.5">
                    <p className="text-[9px] font-mono font-bold text-white truncate">
                      #{idx + 1} · {scene.title}
                    </p>
                  </div>
                  <div
                    className={`absolute top-1.5 left-1.5 w-4 h-4 rounded flex items-center justify-center border ${
                      scene.enabled
                        ? 'bg-cyan-400 border-cyan-400 text-black'
                        : 'bg-black/60 border-white/50 text-transparent'
                    }`}
                  >
                    <Check size={10} strokeWidth={3} />
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setScenes((prev) => prev.filter((s) => s.id !== scene.id));
                    }}
                    className="absolute top-1.5 right-1.5 p-1 rounded bg-black/70 text-white/70 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                    title="Remove Scene"
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* GENERATED MATRIX OUTPUT STAGE */}
        <section className="flex-1 bg-white border border-gray-200 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-3">
            <div className="flex items-center gap-3">
              <h3 className="text-sm font-black uppercase tracking-wider text-gray-900">
                Generated Matrix Output
              </h3>
              <span className="font-mono tabular-nums text-xs text-gray-500">
                {matrixOutputImages.length} Shown · {completedOutputCount} Completed
              </span>
              {(activeTasksCount > 0 || queuedTasksCount > 0) && (
                <span className="font-mono tabular-nums text-xs font-bold text-cyan-600 flex items-center gap-1.5">
                  <Loader2 size={12} className="animate-spin" />
                  {activeTasksCount} Active / {queuedTasksCount} Queued ({processedCount}/
                  {totalToProcess})
                </span>
              )}
            </div>

            {/* Multi-Axis Filters & Export ZIP */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Status Filter */}
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="px-2.5 py-1.5 rounded-lg border border-gray-200 text-[11px] font-bold text-gray-700 bg-white focus:outline-none"
              >
                <option value="all">All Statuses ({images.length})</option>
                <option value="completed">Completed ({completedOutputCount})</option>
                <option value="processing">Processing ({activeTasksCount})</option>
                <option value="queued">Queued ({queuedTasksCount})</option>
                <option value="error">Errors</option>
              </select>

              {uniqueOutputChars.length > 0 && (
                <select
                  value={charFilter}
                  onChange={(e) => setCharFilter(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-gray-200 text-[11px] font-bold text-gray-700 bg-white focus:outline-none"
                >
                  <option value="all">All Characters ({uniqueOutputChars.length})</option>
                  {uniqueOutputChars.map((c) => (
                    <option key={c} value={c}>
                      Character: {c}
                    </option>
                  ))}
                </select>
              )}

              {uniqueOutputPoses.length > 0 && (
                <select
                  value={poseFilter}
                  onChange={(e) => setPoseFilter(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-gray-200 text-[11px] font-bold text-gray-700 bg-white focus:outline-none"
                >
                  <option value="all">All Poses ({uniqueOutputPoses.length})</option>
                  {uniqueOutputPoses.map((p) => (
                    <option key={p} value={p}>
                      Pose: {p}
                    </option>
                  ))}
                </select>
              )}

              {uniqueOutputScenes.length > 0 && (
                <select
                  value={sceneFilter}
                  onChange={(e) => setSceneFilter(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-gray-200 text-[11px] font-bold text-gray-700 bg-white focus:outline-none"
                >
                  <option value="all">All Scenes ({uniqueOutputScenes.length})</option>
                  {uniqueOutputScenes.map((s) => (
                    <option key={s} value={s}>
                      Scene: {s}
                    </option>
                  ))}
                </select>
              )}

              {completedOutputCount > 0 && (
                <button
                  type="button"
                  onClick={downloadAll}
                  disabled={isExporting}
                  className="px-3 py-1.5 rounded-lg bg-black hover:bg-zinc-800 disabled:opacity-50 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                >
                  {isExporting ? (
                    <Loader2 size={12} className="animate-spin" />
                  ) : (
                    <Download size={12} />
                  )}
                  <span>Export ZIP ({completedOutputCount})</span>
                </button>
              )}

              {images.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    cancelAllQueuedTasks();
                    setImages([]);
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-gray-200 hover:bg-red-50 hover:border-red-200 text-gray-500 hover:text-red-600 text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                >
                  Clear Output
                </button>
              )}
            </div>
          </div>

          {matrixOutputImages.length === 0 ? (
            <div className="flex-1 min-h-[260px] flex flex-col items-center justify-center text-center p-8 border border-dashed border-gray-200 rounded-xl bg-gray-50/50">
              <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 text-cyan-600 flex items-center justify-center mb-3">
                <Shuffle size={22} />
              </div>
              <h4 className="text-sm font-black uppercase tracking-wider text-gray-900">
                Ready for 3-Axis Matrix Generation
              </h4>
              <p className="text-xs text-gray-500 max-w-md mt-1 leading-relaxed">
                1. Drop your Target Scene photos above · 2. Check multiple Characters in the left
                roster · 3. Upload Pose Diagrams · 4. Click Generate Matrix Batch.
              </p>
            </div>
          ) : (
            <div className="media-grid">
              {matrixOutputImages.map((img) => {
                const displayUrl = img.resultPreview || img.result || img.preview;
                return (
                  <div
                    key={img.id}
                    onClick={() => openImageDetail(img)}
                    className="gallery-tile group relative rounded-xl overflow-hidden border border-gray-200 hover:border-black bg-gray-100 aspect-4/5 flex flex-col justify-between transition-all shadow-xs hover:shadow-md cursor-pointer"
                  >
                    <img
                      src={displayUrl}
                      loading="lazy"
                      decoding="async"
                      alt={img.title || 'Matrix output'}
                      className={`w-full h-full object-cover transition-all duration-300 ${
                        img.status === 'processing' || img.status === 'queued'
                          ? 'opacity-55 scale-[1.01]'
                          : 'group-hover:scale-[1.02]'
                      }`}
                    />

                    {/* Top Status & Quick Delete Overlay */}
                    <div className="absolute top-2 inset-x-2 flex items-center justify-between gap-1">
                      {img.status === 'processing' && (
                        <span className="px-2 py-0.5 rounded-md bg-black/80 text-cyan-300 font-mono text-[9px] font-bold uppercase tracking-wider flex items-center gap-1">
                          <Loader2 size={10} className="animate-spin" />
                          <span>Rendering</span>
                        </span>
                      )}
                      {img.status === 'queued' && (
                        <span className="px-2 py-0.5 rounded-md bg-black/75 text-white/80 font-mono text-[9px] font-bold uppercase tracking-wider">
                          Queued
                        </span>
                      )}
                      {img.status === 'completed' && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-500 text-black font-mono text-[9px] font-black uppercase tracking-wider">
                          Done
                        </span>
                      )}
                      {img.status === 'error' && (
                        <span
                          className="px-2 py-0.5 rounded-md bg-red-600 text-white font-mono text-[9px] font-bold uppercase tracking-wider"
                          title={img.error}
                        >
                          Error
                        </span>
                      )}

                      <div className="flex items-center gap-1 ml-auto opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openImageDetail(img);
                          }}
                          className="p-1.5 rounded-md bg-black/75 text-white hover:bg-black cursor-pointer"
                          title="Inspect & Refine"
                        >
                          <Maximize2 size={11} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeImage(img.id);
                          }}
                          className="p-1.5 rounded-md bg-black/75 text-white/80 hover:text-red-400 cursor-pointer"
                          title="Delete Card"
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    </div>

                    {/* Bottom Metadata Bar (Scene · Character · Pose) */}
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/65 to-transparent p-2.5 pt-6">
                      {img.matrixMeta ? (
                        <div className="space-y-0.5">
                          <p className="text-[10px] font-black text-cyan-300 truncate">
                            {img.matrixMeta.characterName} · {img.matrixMeta.poseLabel}
                          </p>
                          <p className="text-[9px] font-mono text-white/75 truncate">
                            Scene: {img.matrixMeta.sceneTitle}
                          </p>
                        </div>
                      ) : (
                        <p className="text-[10px] font-bold text-white truncate">
                          {img.title || img.file.name}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
};
