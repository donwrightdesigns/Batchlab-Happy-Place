'use client';

import React, { useRef, useState, useMemo } from 'react';
import { useDropzone } from 'react-dropzone';
import { motion } from 'motion/react';
import {
  Users,
  Upload,
  Sparkles,
  Trash2,
  Loader2,
  Check,
  X,
  FolderPlus,
  Maximize2,
  SlidersHorizontal,
  CheckCircle2,
  ArrowRightLeft,
  PanelLeftClose,
  PanelLeftOpen,
  Plus
} from 'lucide-react';
import { CharacterContextImage, ImageResolution } from '@/lib/gemini';
import type { ImageFile } from '@/hooks/useREBE';
import type { CharacterProfile } from '@/lib/characterVault';
import { WorkspaceModal } from './WorkspaceModal';

interface VaultProp {
  profiles: CharacterProfile[];
  activeProfileId: string;
  setActiveProfileId: (id: string) => void;
  createProfile: (name: string, notes?: string) => string;
  deleteProfile: (id: string) => void;
  uploadVaultFiles: (files: FileList | File[], cap?: number) => Promise<void>;
  toggleRefEnabled: (id: string) => void;
  removeVaultRef: (id: string) => void;
  selectTopRefs: (count: number) => void;
  clearSelectedRefs: () => void;
  isUploadingRefs: boolean;
  appendSwapModifier: (snippet: string) => void;
}

interface CharacterSwapWorkspaceProps {
  vault: VaultProp;
  characterContextImages: CharacterContextImage[];
  activeContextImages: CharacterContextImage[];
  characterName: string;
  setCharacterName: (n: string) => void;
  characterNotes: string;
  setCharacterNotes: (n: string) => void;
  swapDirective: string;
  setSwapDirective: (d: string) => void;
  maxContextImages: number;
  selectedModel: string;
  setSelectedModel: (m: string) => void;
  activeModelName: string;
  resolution: ImageResolution;
  setResolution: (r: ImageResolution) => void;
  aspectRatio: string;
  setAspectRatio: (ar: any) => void;
  supportedAspectRatios: string[];
  images: ImageFile[];
  setImages: React.Dispatch<React.SetStateAction<ImageFile[]>>;
  onDrop: (files: File[]) => void;
  processSwapBatch: (selectedIds?: string[], overridePrompt?: string) => Promise<void>;
  isProcessing: boolean;
  isImprovingPrompt: boolean;
  handleImprovePrompt: (p: string, mode?: 'create' | 'edit') => Promise<string>;
  openImageDetail: (img: ImageFile) => void;
  removeImage: (id: string) => void;
  setShowCharacterDrawer: (v: boolean) => void;
  setShowSettingsModal: (v: boolean) => void;
}

const SWAP_MODIFIERS = [
  {
    label: 'Preserve Original Outfit',
    snippet: 'Keep the exact clothing and outfit from the target image.'
  },
  {
    label: 'Adopt Ref Outfit',
    snippet: 'Also maintain the outfit and makeup / wardrobe / styling seen in the character reference photos.'
  },
  {
    label: 'Indoor 3 Point Lighting',
    snippet: 'Relight the scene for rich studio effect using  the light as present mixed with addition of  1)  A Kicker cross-lighting subject for skin/body/fabric detail and 2)  overhead gridded 80" octabox acting as Mainlight leaving ambient as fill. The Light Gear rarely visible on periphery of frame for a "behind the scenes" effect. Never distracting or obstructing the primary composition.'
  },
  {
    label: 'Outdoor Main Lighting',
    snippet: 'Reduce ambient exposure by 1.5 stops for drama  ADDING: Gridded Kicker cross-lighting subject for skin/body/fabric detail and 2) overhead gridded 80" octabox acting as Fill leaving the sun as Main Light. Stands and Gear rarely  visible on periphery of frame for a "behind the scenes" effect. Never distracting or obstructing the primary composition.'
  },
  {
    label: 'Natural Light Instant Film',
    snippet: 'Vintage Instant Polaroid style: Re-light the scene with direct built-in camera flash, adding soft lens blur, subtle analog grain, slightly faded warm tones, and gentle vignette around the corners. direct on-camera flash with fast shadow falloff, soft fixed-focus plastic lens.'
  },
  {
    label: 'Match Scene Lighting',
    snippet: 'Match lighting direction, quality and temperature present in the target photo.'
  }
];

const QUICK_SWAP_MODELS = [
  {
    id: 'gemini-nano-banana-3',
    label: 'Nano Banana 3',
    cap: '14 Refs · HQ'
  },
  {
    id: 'gemini-nano-banana-2.1',
    label: 'Nano Banana 2.1',
    cap: '14 Refs · Classic'
  },
  {
    id: 'gemini-3.1-flash-lite-image',
    label: 'Nano FAST Lite',
    cap: '10 Refs · Fast'
  },
  {
    id: 'bytedance/seedream-5.5/edit',
    label: 'SeedDream 5.5 Edit',
    cap: '9 Refs · 1K-3K'
  }
];

export const CharacterSwapWorkspace: React.FC<CharacterSwapWorkspaceProps> = ({
  vault,
  characterContextImages,
  activeContextImages,
  characterNotes,
  setCharacterNotes,
  swapDirective,
  setSwapDirective,
  maxContextImages,
  selectedModel,
  setSelectedModel,
  activeModelName,
  resolution,
  setResolution,
  aspectRatio,
  setAspectRatio,
  supportedAspectRatios,
  images,
  setImages,
  onDrop,
  processSwapBatch,
  isProcessing,
  isImprovingPrompt,
  handleImprovePrompt,
  openImageDetail,
  removeImage,
  setShowCharacterDrawer,
  setShowSettingsModal
}) => {
  const refInputRef = useRef<HTMLInputElement>(null);
  const targetPickerRef = useRef<HTMLInputElement>(null);
  const [rawSelectedPlateIds, setRawSelectedPlateIds] = useState<string[]>([]);
  const [newProfileName, setNewProfileName] = useState('');
  const [showNewProfile, setShowNewProfile] = useState(false);
  const [isPoolModalOpen, setIsPoolModalOpen] = useState(false);
  const [isDirectiveModalOpen, setIsDirectiveModalOpen] = useState(false);
  const [desktopSidebarCollapsed, setDesktopSidebarCollapsed] = useState(false);

  const selectedPlateIds = useMemo(
    () => rawSelectedPlateIds.filter((id) => images.some((img) => img.id === id)),
    [rawSelectedPlateIds, images]
  );

  const togglePlateSelect = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setRawSelectedPlateIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'image/*': [], 'application/octet-stream': [] }
  });

  const handleCreateProfile = () => {
    if (!newProfileName.trim()) return;
    vault.createProfile(newProfileName.trim());
    setNewProfileName('');
    setShowNewProfile(false);
  };

  const enabledCount = characterContextImages.filter((r) => r.enabled !== false).length;
  const displayRatios =
    supportedAspectRatios && supportedAspectRatios.length > 0
      ? supportedAspectRatios.slice(0, 6)
      : ['auto', '1:1', '16:9', '9:16', '3:4', '4:3'];

  const renderPoolContent = () => (
    <div className="flex flex-col gap-3.5">
      {/* Header Strip */}
      <div className="p-3.5 bg-neutral-950 text-white rounded-2xl border border-white/10 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users size={15} className="text-amber-400" />
            <span className="text-xs font-black uppercase tracking-wider">
              Identity Reference Pool
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowCharacterDrawer(true)}
            className="text-[9px] font-mono uppercase text-amber-400 hover:text-amber-300 cursor-pointer"
          >
            Manage Vault
          </button>
        </div>

        <div className="font-mono tabular-nums text-[10px] text-gray-300 flex items-center justify-between border-t border-white/10 pt-2">
          <span>
            Active: <strong className="text-amber-400">{activeContextImages.length}</strong> /{' '}
            {maxContextImages} Refs
          </span>
          <span className="text-gray-400">{characterContextImages.length} Saved</span>
        </div>

        <div className="grid grid-cols-3 gap-1">
          {QUICK_SWAP_MODELS.map((m) => {
            const isSelected =
              selectedModel === m.id ||
              (m.id.includes('seedream') && selectedModel.includes('seedream'));
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setSelectedModel(m.id)}
                className={`p-1.5 rounded-lg border text-left transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-amber-400 text-black border-amber-400'
                    : 'bg-white/5 text-gray-300 border-white/10 hover:bg-white/10'
                }`}
              >
                <div className="text-[8.5px] font-black uppercase truncate">{m.label}</div>
                <div
                  className={`text-[7.5px] font-mono truncate ${
                    isSelected ? 'text-black/80 font-bold' : 'text-gray-400'
                  }`}
                >
                  {m.cap}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Character Profile Picker */}
      <section className="p-3 bg-gray-50 rounded-xl border border-border space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[9.5px] font-black uppercase tracking-wider text-gray-600">
            Character Profile
          </span>
          <button
            type="button"
            onClick={() => setShowNewProfile(!showNewProfile)}
            className="text-[9px] font-bold uppercase text-black hover:text-accent flex items-center gap-1 cursor-pointer"
          >
            <FolderPlus size={11} />
            <span>New</span>
          </button>
        </div>

        <select
          value={vault.activeProfileId}
          onChange={(e) => vault.setActiveProfileId(e.target.value)}
          className="w-full px-2.5 py-2 text-xs font-bold bg-white border border-border rounded-lg focus:outline-hidden focus:border-black"
        >
          {vault.profiles.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        {showNewProfile && (
          <div className="flex items-center gap-1.5 pt-1">
            <input
              type="text"
              value={newProfileName}
              onChange={(e) => setNewProfileName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleCreateProfile();
              }}
              placeholder="Character name..."
              className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-border rounded-lg focus:outline-hidden focus:border-black"
            />
            <button
              type="button"
              onClick={handleCreateProfile}
              className="px-2.5 py-1.5 bg-black text-white rounded-lg text-[9px] font-bold uppercase cursor-pointer"
            >
              Add
            </button>
          </div>
        )}

        <textarea
          rows={2}
          value={characterNotes}
          onChange={(e) => setCharacterNotes(e.target.value)}
          placeholder="Physical details to reinforce across target images (optional)..."
          className="w-full p-2 text-[11px] bg-white border border-border rounded-lg focus:outline-hidden focus:border-black resize-none"
        />
      </section>

      {/* Reference Pool Actions & Thumbnails */}
      <section className="flex-1 flex flex-col gap-2.5 min-h-[180px]">
        <div className="flex items-center justify-between">
          <span className="font-mono tabular-nums text-[9.5px] font-bold uppercase text-gray-600">
            Select 3–{maxContextImages} Angles
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => vault.selectTopRefs(Math.min(6, maxContextImages))}
              className="px-2 py-1 text-[8.5px] font-bold uppercase bg-gray-100 hover:bg-gray-200 rounded cursor-pointer"
            >
              Top 6
            </button>
            <button
              type="button"
              onClick={() => vault.selectTopRefs(maxContextImages)}
              className="px-2 py-1 text-[8.5px] font-bold uppercase bg-gray-100 hover:bg-gray-200 rounded cursor-pointer"
            >
              Max
            </button>
            <button
              type="button"
              onClick={() => vault.clearSelectedRefs()}
              className="px-2 py-1 text-[8.5px] font-bold uppercase text-gray-500 hover:text-black bg-gray-100 rounded cursor-pointer"
            >
              None
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => refInputRef.current?.click()}
          disabled={vault.isUploadingRefs}
          className="w-full py-2.5 px-3 border-2 border-dashed border-gray-300 hover:border-black rounded-xl bg-gray-50 hover:bg-gray-100 flex items-center justify-center gap-2 text-[10px] font-black uppercase tracking-wider text-gray-700 cursor-pointer transition-colors"
        >
          {vault.isUploadingRefs ? (
            <>
              <Loader2 size={13} className="animate-spin" />
              <span>Importing References...</span>
            </>
          ) : (
            <>
              <Upload size={13} />
              <span>Add Reference Photos</span>
            </>
          )}
        </button>

        {enabledCount > maxContextImages && (
          <p className="text-[9.5px] text-amber-700 bg-amber-50 border border-amber-200 p-2 rounded-lg">
            {enabledCount} selected — {activeModelName} uses the first {maxContextImages}.
          </p>
        )}

        {characterContextImages.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center p-4 border border-border rounded-xl bg-gray-50 text-center">
            <p className="text-[11px] font-bold text-gray-700">
              Upload 3–10 photos of your character
            </p>
            <p className="text-[10px] text-gray-500 mt-1">
              Front portrait, 3/4 angles, candid outdoor light. Kept separate from Target Images.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2 overflow-y-auto pr-1 custom-scrollbar max-h-64">
            {characterContextImages.map((refItem) => {
              const isSelected = refItem.enabled !== false;
              return (
                <div
                  key={refItem.id}
                  onClick={() => vault.toggleRefEnabled(refItem.id)}
                  className={`relative aspect-square rounded-xl overflow-hidden border-2 cursor-pointer group transition-all ${
                    isSelected
                      ? 'border-amber-400 ring-1 ring-amber-400/50'
                      : 'border-gray-200 opacity-50 hover:opacity-85'
                  }`}
                  title={refItem.label || refItem.name}
                >
                  <img
                    src={refItem.base64}
                    alt={refItem.label || 'Ref'}
                    className="w-full h-full object-cover"
                  />
                  <div
                    className={`absolute top-1 left-1 w-4 h-4 rounded flex items-center justify-center ${
                      isSelected ? 'bg-amber-400 text-black' : 'bg-black/60 text-white/60'
                    }`}
                  >
                    {isSelected && <Check size={10} className="stroke-[3]" />}
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      vault.removeVaultRef(refItem.id);
                    }}
                    className="absolute top-1 right-1 p-0.5 bg-black/70 hover:bg-red-600 text-white rounded opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                    title="Delete"
                  >
                    <X size={10} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Quick Resolution + Aspect Ratio */}
      <section className="p-3 bg-gray-50 rounded-xl border border-border space-y-2 mt-auto">
        <div className="flex items-center justify-between">
          <span className="text-[9px] font-black uppercase tracking-wider text-gray-600">
            Output Format
          </span>
          <button
            type="button"
            onClick={() => setShowSettingsModal(true)}
            className="text-[9px] font-mono text-amber-600 hover:underline flex items-center gap-1 cursor-pointer"
          >
            <SlidersHorizontal size={9} />
            <span>All Settings</span>
          </button>
        </div>
        <div className="grid grid-cols-3 gap-1">
          {(['1K', '2K', '4K'] as const).map((res) => (
            <button
              key={res}
              type="button"
              onClick={() => setResolution(res)}
              className={`py-1 rounded border text-[8.5px] font-mono font-bold cursor-pointer ${
                resolution === res
                  ? 'bg-black text-white border-black'
                  : 'bg-white text-gray-600 border-border'
              }`}
            >
              {res}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-1">
          {displayRatios.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setAspectRatio(r)}
              className={`py-1 rounded border text-[8.5px] font-mono font-bold uppercase cursor-pointer ${
                aspectRatio === r
                  ? 'bg-black text-white border-black'
                  : 'bg-white text-gray-600 border-border'
              }`}
            >
              {r === 'auto' ? 'Auto' : r}
            </button>
          ))}
        </div>
      </section>
    </div>
  );

  const renderDirectiveEditor = (inModal: boolean) => (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-black uppercase tracking-wider text-gray-600">
          Swap Directive
        </span>
        <button
          type="button"
          onClick={async () => {
            if (!swapDirective.trim() || isImprovingPrompt) return;
            const polished = await handleImprovePrompt(swapDirective, 'edit');
            setSwapDirective(polished);
          }}
          disabled={isImprovingPrompt || !swapDirective.trim()}
          className="px-2.5 py-1 bg-gray-100 hover:bg-gray-200 disabled:opacity-40 text-black rounded-lg text-[9px] font-black uppercase tracking-wider flex items-center gap-1 cursor-pointer"
        >
          {isImprovingPrompt ? (
            <Loader2 size={11} className="animate-spin" />
          ) : (
            <Sparkles size={11} />
          )}
          <span>Polish Directive</span>
        </button>
      </div>

      <textarea
        value={swapDirective}
        onChange={(e) => setSwapDirective(e.target.value)}
        rows={inModal ? 4 : 2}
        placeholder="Describe how to replace the character in every target image..."
        className="w-full bg-gray-50 border border-border rounded-xl p-3 text-xs font-sans leading-relaxed focus:bg-white focus:border-black focus:outline-hidden resize-y"
      />

      <div className="flex flex-wrap items-center gap-1.5">
        {SWAP_MODIFIERS.map((mod) => (
          <button
            key={mod.label}
            type="button"
            onClick={() => vault.appendSwapModifier(mod.snippet)}
            className="px-2.5 py-1 bg-gray-100 hover:bg-black hover:text-white text-gray-700 rounded-lg text-[9.5px] font-bold transition-colors cursor-pointer"
          >
            + {mod.label}
          </button>
        ))}
      </div>

      {inModal && (
        <button
          type="button"
          onClick={() => {
            setIsDirectiveModalOpen(false);
            processSwapBatch(
              selectedPlateIds.length > 0 ? selectedPlateIds : undefined,
              swapDirective
            );
          }}
          disabled={
            images.length === 0 || activeContextImages.length === 0 || isProcessing
          }
          className="w-full py-3 bg-amber-400 hover:bg-amber-300 disabled:bg-gray-200 disabled:text-gray-400 text-black rounded-xl text-[10.5px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Sparkles size={14} />
          <span>
            {selectedPlateIds.length > 0
              ? `Swap ${selectedPlateIds.length} Selected Images`
              : `Swap All ${images.length} Target Images`}
          </span>
        </button>
      )}
    </div>
  );

  return (
    <main className="flex-1 flex flex-col lg:flex-row overflow-hidden pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-0">
      <input
        ref={refInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            vault.uploadVaultFiles(e.target.files, maxContextImages);
            e.target.value = '';
          }
        }}
      />
      <input
        ref={targetPickerRef}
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

      {/* Desktop Left Sidebar */}
      {!desktopSidebarCollapsed && (
        <aside className="hidden lg:flex control-rail border-r border-border bg-white p-5 flex-col overflow-y-auto shrink-0">
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-border">
            <span className="text-[10px] font-black uppercase tracking-widest text-gray-500">
              Identity Pool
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
          {renderPoolContent()}
        </aside>
      )}

      {/* MAIN AREA: IMAGES FIRST */}
      <div className="flex-1 flex flex-col min-w-0 bg-[#F8F9FA]">
        {/* Desktop Directive Panel (hidden on phone so dropzone/images are immediately on screen!) */}
        <div className="hidden lg:block bg-white border-b border-border p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {desktopSidebarCollapsed && (
                <button
                  type="button"
                  onClick={() => setDesktopSidebarCollapsed(false)}
                  className="px-2.5 py-1.5 rounded-lg bg-gray-100 hover:bg-black hover:text-white text-[9.5px] font-black uppercase flex items-center gap-1 cursor-pointer"
                >
                  <PanelLeftOpen size={13} />
                  <span>Sidebar</span>
                </button>
              )}
              <ArrowRightLeft size={15} className="text-amber-500" />
              <h2 className="text-xs font-black uppercase tracking-widest text-black">
                Swap Directive
              </h2>
              <span className="font-mono tabular-nums text-[10px] text-gray-500">
                · {activeContextImages.length} Refs →{' '}
                {selectedPlateIds.length > 0
                  ? `${selectedPlateIds.length} Selected`
                  : `${images.length} Target Images`}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {desktopSidebarCollapsed && (
                <button
                  type="button"
                  onClick={() => setIsPoolModalOpen(true)}
                  className="px-3 py-1.5 bg-neutral-900 text-white rounded-lg text-[9.5px] font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                >
                  <Users size={12} className="text-amber-400" />
                  <span>Identity Pool ({activeContextImages.length})</span>
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  processSwapBatch(
                    selectedPlateIds.length > 0 ? selectedPlateIds : undefined,
                    swapDirective
                  )
                }
                disabled={
                  images.length === 0 ||
                  activeContextImages.length === 0 ||
                  isProcessing
                }
                className="px-4 py-1.5 bg-amber-400 hover:bg-amber-300 disabled:bg-gray-200 disabled:text-gray-400 text-black rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                {isProcessing ? (
                  <>
                    <Loader2 size={13} className="animate-spin" />
                    <span>Swapping...</span>
                  </>
                ) : (
                  <>
                    <Sparkles size={13} />
                    <span>
                      {selectedPlateIds.length > 0
                        ? `Swap ${selectedPlateIds.length} Selected`
                        : `Swap All ${images.length} Images`}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>

          {renderDirectiveEditor(false)}
        </div>

        {/* Target Images Queue / Dropzone */}
        {images.length === 0 ? (
          <div
            {...getRootProps()}
            className={`flex-1 flex flex-col items-center justify-center p-5 sm:p-8 transition-all ${
              isDragActive ? 'bg-amber-50' : ''
            }`}
          >
            <input {...getInputProps()} />
            <div
              className={`w-36 h-36 sm:w-44 sm:h-44 rounded-3xl border-2 border-dashed flex flex-col items-center justify-center mb-4 sm:mb-5 transition-all ${
                isDragActive
                  ? 'border-amber-500 scale-105 bg-white shadow-xl'
                  : 'border-gray-300 bg-white'
              }`}
            >
              <Upload
                className={`w-9 h-9 sm:w-10 sm:h-10 mb-2.5 ${
                  isDragActive ? 'text-amber-500' : 'text-gray-400'
                }`}
              />
              <p className="text-[10px] font-black uppercase tracking-widest text-gray-500 text-center px-4">
                Drop Target Images Here
              </p>
            </div>
            <div className="text-center space-y-2.5 max-w-md">
              <h1 className="font-display font-black text-3xl sm:text-4xl tracking-tight uppercase text-black">
                CHARACTER SWAP <span className="text-amber-500">BATCH</span>
              </h1>
              <p className="text-xs text-gray-500 leading-relaxed">
                Drop the target scene photos to edit here. Your {activeContextImages.length}{' '}
                active identity references replace the subject across every target image.
              </p>
              <div className="pt-2 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  className="px-5 py-2.5 bg-black text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-amber-400 hover:text-black transition-all cursor-pointer"
                >
                  Select Target Images
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsPoolModalOpen(true);
                  }}
                  className="lg:hidden px-4 py-2.5 bg-amber-400/20 text-amber-900 border border-amber-400/40 rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                >
                  <Users size={13} />
                  <span>Identity Pool ({activeContextImages.length})</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col min-w-0">
            <div className="px-3 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between border-b border-border bg-white/80 sticky top-0 z-10 backdrop-blur-md">
              <div className="font-mono tabular-nums text-[10px] font-bold text-gray-600 uppercase">
                Targets · {images.length} Images
                {selectedPlateIds.length > 0 && ` · ${selectedPlateIds.length} Sel`}
              </div>
              <div className="flex items-center gap-2">
                {selectedPlateIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setRawSelectedPlateIds([])}
                    className="px-2.5 py-1 text-[9px] font-bold uppercase bg-gray-100 hover:bg-gray-200 rounded-lg cursor-pointer"
                  >
                    Clear Selection
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setImages([]);
                    setRawSelectedPlateIds([]);
                  }}
                  disabled={isProcessing}
                  className="p-1.5 text-gray-400 hover:text-red-500 disabled:opacity-30 cursor-pointer"
                  title="Clear All Target Images"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>

            <div className="flex-1 p-3 sm:p-6 overflow-y-auto custom-scrollbar">
              <div className="media-grid">
                {images.map((img) => {
                  const isSel = selectedPlateIds.includes(img.id);
                  return (
                    <motion.div
                      key={img.id}
                      onClick={() => openImageDetail(img)}
                      className={`gallery-tile group relative aspect-[4/3] bg-white rounded-2xl overflow-hidden border transition-all cursor-pointer ${
                        isSel
                          ? 'ring-2 ring-amber-400 border-amber-400'
                          : 'border-border hover:border-gray-400'
                      }`}
                    >
                      <img
                        src={img.resultPreview || img.preview}
                        loading="lazy"
                        decoding="async"
                        alt={img.title || img.file.name}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />

                      <div
                        className={`absolute inset-0 flex flex-col items-center justify-center transition-all ${
                          img.status === 'processing'
                            ? 'bg-black/50 backdrop-blur-xs opacity-100'
                            : 'bg-black/0 opacity-0 group-hover:opacity-100 group-hover:bg-black/25'
                        }`}
                      >
                        {img.status === 'processing' ? (
                          <div className="flex flex-col items-center gap-1.5">
                            <Loader2 className="w-7 h-7 animate-spin text-amber-400" />
                            <span className="text-[9px] font-mono font-bold text-white uppercase">
                              Swapping...
                            </span>
                          </div>
                        ) : img.status === 'error' ? (
                          <div className="p-3 text-center">
                            <X size={18} className="text-red-400 mx-auto mb-1" />
                            <p className="text-[8.5px] text-white/90 line-clamp-2">
                              {img.error}
                            </p>
                          </div>
                        ) : (
                          <div className="p-2 bg-white/90 text-black rounded-lg">
                            <Maximize2 size={14} />
                          </div>
                        )}
                      </div>

                      <div className="absolute top-2 left-2 font-mono tabular-nums text-[8px] font-bold uppercase z-10">
                        {img.status === 'completed' && (
                          <span className="bg-black/80 text-emerald-400 px-1.5 py-0.5 rounded flex items-center gap-1">
                            <CheckCircle2 size={8} /> Swapped
                          </span>
                        )}
                        {img.status === 'queued' && (
                          <span className="bg-black/80 text-amber-300 px-1.5 py-0.5 rounded">
                            Queued
                          </span>
                        )}
                      </div>

                      <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent p-2 pt-5 pointer-events-none">
                        <p className="text-[9px] font-bold text-white truncate">
                          {img.title || img.file.name}
                        </p>
                      </div>

                      <div className="absolute top-2 right-2 flex items-center gap-1 z-10">
                        <button
                          type="button"
                          onClick={(e) => togglePlateSelect(img.id, e)}
                          className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                            isSel
                              ? 'bg-amber-400 text-black opacity-100'
                              : 'bg-black/60 text-white/80 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-black'
                          }`}
                          title="Select Target Image"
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
                  );
                })}

                <div
                  {...getRootProps()}
                  className="aspect-[4/3] rounded-2xl border-2 border-dashed border-gray-300 flex flex-col items-center justify-center gap-1.5 hover:border-amber-500 hover:bg-amber-50/40 transition-all group cursor-pointer"
                >
                  <input {...getInputProps()} />
                  <Upload size={20} className="text-gray-400 group-hover:text-amber-600" />
                  <span className="text-[9.5px] font-black uppercase tracking-wider text-gray-500 group-hover:text-black">
                    Add Targets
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
          onClick={() => setIsPoolModalOpen(true)}
          className="min-h-[44px] px-3 py-2 bg-neutral-950 text-white rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 shrink-0 cursor-pointer"
        >
          <Users size={13} className="text-amber-400" />
          <span className="font-mono tabular-nums">Refs ({activeContextImages.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setIsDirectiveModalOpen(true)}
          className="min-h-[44px] px-3 py-2 bg-gray-100 hover:bg-gray-200 text-black rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center gap-1 shrink-0 cursor-pointer"
        >
          <SlidersHorizontal size={13} />
          <span>Directive</span>
        </button>

        <button
          type="button"
          onClick={() => targetPickerRef.current?.click()}
          className="min-h-[44px] px-2.5 py-2 bg-gray-100 text-black rounded-xl flex items-center justify-center shrink-0 cursor-pointer"
          title="Add Target Images"
        >
          <Plus size={16} />
        </button>

        <button
          type="button"
          onClick={() =>
            processSwapBatch(
              selectedPlateIds.length > 0 ? selectedPlateIds : undefined,
              swapDirective
            )
          }
          disabled={
            images.length === 0 || activeContextImages.length === 0 || isProcessing
          }
          className="flex-1 min-h-[44px] px-3 py-2 bg-amber-400 hover:bg-amber-300 disabled:bg-gray-200 disabled:text-gray-400 text-black rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          {isProcessing ? (
            <Loader2 size={14} className="animate-spin" />
          ) : (
            <Sparkles size={14} />
          )}
          <span>
            {isProcessing
              ? 'Swapping...'
              : selectedPlateIds.length > 0
                ? `Swap ${selectedPlateIds.length}`
                : `Swap (${images.length})`}
          </span>
        </button>
      </div>

      {/* MODULAR POP-UPS */}
      <WorkspaceModal
        isOpen={isPoolModalOpen}
        onClose={() => setIsPoolModalOpen(false)}
        title="Identity Reference Pool"
        subtitle={`${activeContextImages.length}/${maxContextImages} active · ${activeModelName}`}
        icon={<Users size={15} className="text-amber-500" />}
        footer={
          <button
            type="button"
            onClick={() => setIsPoolModalOpen(false)}
            className="w-full py-2.5 bg-black text-white rounded-xl text-[10px] font-black uppercase tracking-wider cursor-pointer"
          >
            Done
          </button>
        }
      >
        {renderPoolContent()}
      </WorkspaceModal>

      <WorkspaceModal
        isOpen={isDirectiveModalOpen}
        onClose={() => setIsDirectiveModalOpen(false)}
        title="Swap Directive & Modifiers"
        subtitle={`${activeContextImages.length} Identity Refs → ${images.length} Targets`}
        icon={<ArrowRightLeft size={15} className="text-amber-500" />}
      >
        {renderDirectiveEditor(true)}
      </WorkspaceModal>
    </main>
  );
};
