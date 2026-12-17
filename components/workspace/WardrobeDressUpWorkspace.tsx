'use client';

import React, { useRef, useState, useMemo } from 'react';
import { useDropzone } from 'react-dropzone';
import { motion } from 'motion/react';
import {
  Shirt,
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
  Wand2,
  PanelLeftClose,
  PanelLeftOpen,
  Plus
} from 'lucide-react';
import { CharacterContextImage, ImageResolution } from '@/lib/gemini';
import type { ImageFile } from '@/hooks/useREBE';
import type { OutfitProfile, WardrobeItemRef } from '@/lib/wardrobeVault';
import { WorkspaceModal } from './WorkspaceModal';

interface WardrobeProp {
  outfits: OutfitProfile[];
  activeOutfitId: string;
  setActiveOutfitId: (id: string) => void;
  outfitItems: WardrobeItemRef[];
  outfitNotes: string;
  setOutfitNotes: (notes: string) => void;
  createOutfit: (name: string, notes?: string) => string;
  deleteOutfit: (id: string) => void;
  uploadGarmentFiles: (files: FileList | File[], cap?: number) => Promise<void>;
  toggleItemEnabled: (id: string) => void;
  updateItemLabel: (id: string, label: string) => void;
  removeGarmentItem: (id: string) => void;
  selectTopItems: (count: number) => void;
  clearSelectedItems: () => void;
  isUploadingGarments: boolean;
  appendDressUpModifier: (snippet: string) => void;
}

interface WardrobeDressUpWorkspaceProps {
  wardrobe: WardrobeProp;
  activeClothingImages: CharacterContextImage[];
  dressUpDirective: string;
  setDressUpDirective: (d: string) => void;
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
  processDressUpBatch: (selectedIds?: string[], overridePrompt?: string) => Promise<void>;
  isProcessing: boolean;
  isImprovingPrompt: boolean;
  handleImprovePrompt: (p: string, mode?: 'create' | 'edit') => Promise<string>;
  openImageDetail: (img: ImageFile) => void;
  removeImage: (id: string) => void;
  setShowSettingsModal: (v: boolean) => void;
}

const DRESSUP_MODIFIERS = [
  {
    label: 'Keep Original Pose & Scene',
    snippet: 'Preserve 100% of the target character pose, facial expression, hairstyle, and exact scene background.'
  },
  {
    label: 'Match Target Lighting',
    snippet: 'Adapt fabric shadows, highlights, and color cast to match the ambient lighting of the target photo.'
  },
  {
    label: 'Natural Drape & Fit',
    snippet: 'Tailor the clothing to naturally conform and drape over the target character body silhouette.'
  },
  {
    label: 'Ignore Model in Ref',
    snippet: 'Ignore any mannequin or model wearing the garments in the clothing references; transfer only the apparel.'
  },
  {
    label: 'Preserve Shoes & Props',
    snippet: 'Keep the character shoes, held objects, and existing jewelry intact unless overridden by the reference garments.'
  }
];

const QUICK_DRESSUP_MODELS = [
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

const GARMENT_SLOT_PRESETS = ['Full Look', 'Top', 'Jacket', 'Pants', 'Dress', 'Shoes'];

export const WardrobeDressUpWorkspace: React.FC<WardrobeDressUpWorkspaceProps> = ({
  wardrobe,
  activeClothingImages,
  dressUpDirective,
  setDressUpDirective,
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
  processDressUpBatch,
  isProcessing,
  isImprovingPrompt,
  handleImprovePrompt,
  openImageDetail,
  removeImage,
  setShowSettingsModal
}) => {
  const garmentInputRef = useRef<HTMLInputElement>(null);
  const characterPickerRef = useRef<HTMLInputElement>(null);
  const [rawSelectedIds, setRawSelectedIds] = useState<string[]>([]);
  const [newOutfitName, setNewOutfitName] = useState('');
  const [showNewOutfit, setShowNewOutfit] = useState(false);
  const [isOutfitModalOpen, setIsOutfitModalOpen] = useState(false);
  const [isDirectiveModalOpen, setIsDirectiveModalOpen] = useState(false);
  const [desktopSidebarCollapsed, setDesktopSidebarCollapsed] = useState(false);

  const selectedIds = useMemo(
    () => rawSelectedIds.filter((id) => images.some((img) => img.id === id)),
    [rawSelectedIds, images]
  );

  const toggleCharacterSelect = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setRawSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'image/*': [], 'application/octet-stream': [] }
  });

  const handleCreateOutfit = () => {
    if (!newOutfitName.trim()) return;
    wardrobe.createOutfit(newOutfitName.trim());
    setNewOutfitName('');
    setShowNewOutfit(false);
  };

  const enabledCount = wardrobe.outfitItems.filter((i) => i.enabled !== false).length;
  const displayRatios =
    supportedAspectRatios && supportedAspectRatios.length > 0
      ? supportedAspectRatios.slice(0, 6)
      : ['auto', '1:1', '16:9', '9:16', '3:4', '4:3'];

  const renderWardrobeContent = () => (
    <div className="flex flex-col gap-3.5">
      {/* Dark Header Card */}
      <div className="p-3.5 bg-neutral-950 text-white rounded-2xl border border-white/10 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Shirt size={15} className="text-emerald-400" />
            <span className="text-xs font-black uppercase tracking-wider">
              Clothing &amp; Outfit Pool
            </span>
          </div>
          <button
            type="button"
            onClick={() => wardrobe.clearSelectedItems()}
            disabled={enabledCount === 0}
            className="text-[9px] font-mono uppercase text-emerald-400 hover:text-emerald-300 disabled:opacity-40 cursor-pointer"
          >
            Clear Outfit
          </button>
        </div>

        <div className="font-mono tabular-nums text-[10px] text-gray-300 flex items-center justify-between border-t border-white/10 pt-2">
          <span>
            Active: <strong className="text-emerald-400">{activeClothingImages.length}</strong> /{' '}
            {maxContextImages} Clothing Refs
          </span>
          <span className="text-gray-400">{wardrobe.outfitItems.length} Saved</span>
        </div>

        <div className="grid grid-cols-3 gap-1">
          {QUICK_DRESSUP_MODELS.map((m) => {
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
                    ? 'bg-emerald-400 text-black border-emerald-400'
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

      {/* Outfit Set Picker */}
      <section className="p-3 bg-gray-50 rounded-xl border border-border space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[9.5px] font-black uppercase tracking-wider text-gray-600">
            Outfit Look Set
          </span>
          <div className="flex items-center gap-2">
            {wardrobe.outfits.length > 1 && (
              <button
                type="button"
                onClick={() => wardrobe.deleteOutfit(wardrobe.activeOutfitId)}
                className="text-[9px] font-bold uppercase text-gray-400 hover:text-red-500 cursor-pointer"
                title="Delete current outfit set"
              >
                Delete
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowNewOutfit(!showNewOutfit)}
              className="text-[9px] font-bold uppercase text-black hover:text-emerald-600 flex items-center gap-1 cursor-pointer"
            >
              <FolderPlus size={11} />
              <span>New</span>
            </button>
          </div>
        </div>

        <select
          value={wardrobe.activeOutfitId}
          onChange={(e) => wardrobe.setActiveOutfitId(e.target.value)}
          className="w-full px-2.5 py-2 text-xs font-bold bg-white border border-border rounded-lg focus:outline-hidden focus:border-black"
        >
          {wardrobe.outfits.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>

        {showNewOutfit && (
          <div className="flex items-center gap-1.5 pt-1">
            <input
              type="text"
              value={newOutfitName}
              onChange={(e) => setNewOutfitName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleCreateOutfit();
              }}
              placeholder="Outfit look name..."
              className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-border rounded-lg focus:outline-hidden focus:border-black"
            />
            <button
              type="button"
              onClick={handleCreateOutfit}
              className="px-2.5 py-1.5 bg-black text-white rounded-lg text-[9px] font-bold uppercase cursor-pointer"
            >
              Add
            </button>
          </div>
        )}

        <textarea
          rows={2}
          value={wardrobe.outfitNotes}
          onChange={(e) => wardrobe.setOutfitNotes(e.target.value)}
          placeholder="Fit & styling cues (e.g., relaxed oversized fit, tucked in, matte wool texture)..."
          className="w-full p-2 text-[11px] bg-white border border-border rounded-lg focus:outline-hidden focus:border-black resize-none"
        />
      </section>

      {/* Clothing Reference Pool */}
      <section className="flex-1 flex flex-col gap-2.5 min-h-[180px]">
        <div className="flex items-center justify-between">
          <span className="font-mono tabular-nums text-[9.5px] font-bold uppercase text-gray-600">
            1–{maxContextImages} Garment Refs
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => wardrobe.selectTopItems(Math.min(6, maxContextImages))}
              className="px-2 py-1 text-[8.5px] font-bold uppercase bg-gray-100 hover:bg-gray-200 rounded cursor-pointer"
            >
              Top 6
            </button>
            <button
              type="button"
              onClick={() => wardrobe.selectTopItems(maxContextImages)}
              className="px-2 py-1 text-[8.5px] font-bold uppercase bg-gray-100 hover:bg-gray-200 rounded cursor-pointer"
            >
              Max
            </button>
            <button
              type="button"
              onClick={() => wardrobe.clearSelectedItems()}
              className="px-2 py-1 text-[8.5px] font-bold uppercase text-gray-500 hover:text-black bg-gray-100 rounded cursor-pointer"
            >
              None
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => garmentInputRef.current?.click()}
          disabled={wardrobe.isUploadingGarments}
          className="w-full py-2.5 px-3 border-2 border-dashed border-gray-300 hover:border-black rounded-xl bg-gray-50 hover:bg-gray-100 flex items-center justify-center gap-2 text-[10px] font-black uppercase tracking-wider text-gray-700 cursor-pointer transition-colors"
        >
          {wardrobe.isUploadingGarments ? (
            <>
              <Loader2 size={13} className="animate-spin" />
              <span>Importing Clothing...</span>
            </>
          ) : (
            <>
              <Upload size={13} />
              <span>Add Clothing / Outfit Photos</span>
            </>
          )}
        </button>

        {enabledCount > maxContextImages && (
          <p className="text-[9.5px] text-amber-700 bg-amber-50 border border-amber-200 p-2 rounded-lg">
            {enabledCount} selected — {activeModelName} uses the first {maxContextImages}.
          </p>
        )}

        {wardrobe.outfitItems.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center p-4 border border-border rounded-xl bg-gray-50 text-center">
            <p className="text-[11px] font-bold text-gray-700">
              Upload clothing flat-lays or lookbook photos
            </p>
            <p className="text-[10px] text-gray-500 mt-1 leading-relaxed">
              Models wearing clothes in these photos are ignored — characters keep 100% of their
              own face, hair, pose &amp; scene.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2 overflow-y-auto pr-1 custom-scrollbar max-h-72">
            {wardrobe.outfitItems.map((item) => {
              const isSelected = item.enabled !== false;
              return (
                <div
                  key={item.id}
                  className={`rounded-xl border transition-all overflow-hidden flex flex-col bg-white ${
                    isSelected
                      ? 'border-emerald-500 ring-1 ring-emerald-500/40'
                      : 'border-gray-200 opacity-55 hover:opacity-90'
                  }`}
                >
                  <div
                    onClick={() => wardrobe.toggleItemEnabled(item.id)}
                    className="relative aspect-square cursor-pointer group bg-gray-100"
                    title={item.label || item.name}
                  >
                    <img
                      src={item.base64}
                      alt={item.label || 'Garment'}
                      className="w-full h-full object-cover"
                    />
                    <div
                      className={`absolute top-1.5 left-1.5 w-4 h-4 rounded flex items-center justify-center ${
                        isSelected ? 'bg-emerald-500 text-white' : 'bg-black/60 text-white/60'
                      }`}
                    >
                      {isSelected && <Check size={10} className="stroke-[3]" />}
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        wardrobe.removeGarmentItem(item.id);
                      }}
                      className="absolute top-1.5 right-1.5 p-0.5 bg-black/70 hover:bg-red-600 text-white rounded opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                      title="Remove garment"
                    >
                      <X size={10} />
                    </button>
                  </div>

                  <div className="p-1.5 border-t border-gray-100 space-y-1">
                    <input
                      type="text"
                      value={item.label}
                      onChange={(e) => wardrobe.updateItemLabel(item.id, e.target.value)}
                      placeholder="Garment role..."
                      className="w-full px-1.5 py-0.5 text-[10px] font-bold text-gray-800 bg-gray-50 border border-gray-200 rounded focus:outline-hidden focus:border-emerald-500"
                    />
                    <div className="flex flex-wrap gap-0.5">
                      {GARMENT_SLOT_PRESETS.map((slot) => (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => wardrobe.updateItemLabel(item.id, slot)}
                          className={`px-1 py-0.2 rounded text-[8px] font-mono uppercase cursor-pointer transition-colors ${
                            item.label === slot
                              ? 'bg-emerald-500 text-white font-bold'
                              : 'bg-gray-100 text-gray-500 hover:bg-gray-200 hover:text-black'
                          }`}
                        >
                          {slot}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Output Format */}
      <section className="p-3 bg-gray-50 rounded-xl border border-border space-y-2 mt-auto">
        <div className="flex items-center justify-between">
          <span className="text-[9px] font-black uppercase tracking-wider text-gray-600">
            Output Format
          </span>
          <button
            type="button"
            onClick={() => setShowSettingsModal(true)}
            className="text-[9px] font-mono text-emerald-700 hover:underline flex items-center gap-1 cursor-pointer"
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
          Dress-Up Directive
        </span>
        <button
          type="button"
          onClick={async () => {
            if (!dressUpDirective.trim() || isImprovingPrompt) return;
            const polished = await handleImprovePrompt(dressUpDirective, 'edit');
            setDressUpDirective(polished);
          }}
          disabled={isImprovingPrompt || !dressUpDirective.trim()}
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
        value={dressUpDirective}
        onChange={(e) => setDressUpDirective(e.target.value)}
        rows={inModal ? 4 : 2}
        placeholder="Describe how the clothing references should dress each target character..."
        className="w-full bg-gray-50 border border-border rounded-xl p-3 text-xs font-sans leading-relaxed focus:bg-white focus:border-black focus:outline-hidden resize-y"
      />

      <div className="flex flex-wrap items-center gap-1.5">
        {DRESSUP_MODIFIERS.map((mod) => (
          <button
            key={mod.label}
            type="button"
            onClick={() => wardrobe.appendDressUpModifier(mod.snippet)}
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
            processDressUpBatch(
              selectedIds.length > 0 ? selectedIds : undefined,
              dressUpDirective
            );
          }}
          disabled={
            images.length === 0 || activeClothingImages.length === 0 || isProcessing
          }
          className="w-full py-3 bg-emerald-500 hover:bg-emerald-400 disabled:bg-gray-200 disabled:text-gray-400 text-black rounded-xl text-[10.5px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Shirt size={14} />
          <span>
            {selectedIds.length > 0
              ? `Dress Up ${selectedIds.length} Selected`
              : `Dress Up All ${images.length} Characters`}
          </span>
        </button>
      )}
    </div>
  );

  return (
    <main className="flex-1 flex flex-col lg:flex-row overflow-hidden pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-0">
      <input
        ref={garmentInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            wardrobe.uploadGarmentFiles(e.target.files, maxContextImages);
            e.target.value = '';
          }
        }}
      />
      <input
        ref={characterPickerRef}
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
              Outfit Pool
            </span>
            <button
              type="button"
              onClick={() => setDesktopSidebarCollapsed(true)}
              className="p-1 text-gray-400 hover:text-black rounded-lg hover:bg-gray-100 cursor-pointer"
              title="Collapse sidebar to give full width to characters"
            >
              <PanelLeftClose size={15} />
            </button>
          </div>
          {renderWardrobeContent()}
        </aside>
      )}

      {/* MAIN AREA: CHARACTERS FIRST */}
      <div className="flex-1 flex flex-col min-w-0 bg-[#F8F9FA]">
        {/* Desktop Directive Strip (hidden on phones so character dropzone/grid sits right at top!) */}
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
              <Wand2 size={15} className="text-emerald-600" />
              <h2 className="text-xs font-black uppercase tracking-widest text-black">
                Virtual Dress-Up Directive
              </h2>
              <span className="font-mono tabular-nums text-[10px] text-gray-500">
                · {activeClothingImages.length} Clothing Refs →{' '}
                {selectedIds.length > 0
                  ? `${selectedIds.length} Selected`
                  : `${images.length} Characters`}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {desktopSidebarCollapsed && (
                <button
                  type="button"
                  onClick={() => setIsOutfitModalOpen(true)}
                  className="px-3 py-1.5 bg-neutral-900 text-white rounded-lg text-[9.5px] font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                >
                  <Shirt size={12} className="text-emerald-400" />
                  <span>Outfit Pool ({activeClothingImages.length})</span>
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  processDressUpBatch(
                    selectedIds.length > 0 ? selectedIds : undefined,
                    dressUpDirective
                  )
                }
                disabled={
                  images.length === 0 ||
                  activeClothingImages.length === 0 ||
                  isProcessing
                }
                className="px-4 py-1.5 bg-emerald-500 hover:bg-emerald-400 disabled:bg-gray-200 disabled:text-gray-400 text-black rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                {isProcessing ? (
                  <>
                    <Loader2 size={13} className="animate-spin" />
                    <span>Dressing...</span>
                  </>
                ) : (
                  <>
                    <Shirt size={13} />
                    <span>
                      {selectedIds.length > 0
                        ? `Dress Up ${selectedIds.length} Selected`
                        : `Dress Up All ${images.length} Characters`}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>

          {renderDirectiveEditor(false)}
        </div>

        {/* Target Characters Batch Queue / Dropzone */}
        {images.length === 0 ? (
          <div
            {...getRootProps()}
            className={`flex-1 flex flex-col items-center justify-center p-5 sm:p-8 transition-all ${
              isDragActive ? 'bg-emerald-50' : ''
            }`}
          >
            <input {...getInputProps()} />
            <div
              className={`w-36 h-36 sm:w-44 sm:h-44 rounded-3xl border-2 border-dashed flex flex-col items-center justify-center mb-4 sm:mb-5 transition-all ${
                isDragActive
                  ? 'border-emerald-500 scale-105 bg-white shadow-xl'
                  : 'border-gray-300 bg-white'
              }`}
            >
              <Upload
                className={`w-9 h-9 sm:w-10 sm:h-10 mb-2.5 ${
                  isDragActive ? 'text-emerald-500' : 'text-gray-400'
                }`}
              />
              <p className="text-[10px] font-black uppercase tracking-widest text-gray-500 text-center px-4">
                Drop Character Photos Here
              </p>
            </div>
            <div className="text-center space-y-2.5 max-w-md">
              <h1 className="font-display font-black text-3xl sm:text-4xl tracking-tight uppercase text-black">
                VIRTUAL <span className="text-emerald-600">DRESS-UP</span>
              </h1>
              <p className="text-xs text-gray-500 leading-relaxed">
                Drop a batch of character portraits here. Your {activeClothingImages.length}{' '}
                active clothing references dress each character while keeping their original face,
                pose, and scene.
              </p>
              <div className="pt-2 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  className="px-5 py-2.5 bg-black text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-emerald-400 hover:text-black transition-all cursor-pointer"
                >
                  Select Characters
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsOutfitModalOpen(true);
                  }}
                  className="lg:hidden px-4 py-2.5 bg-emerald-500/15 text-emerald-900 border border-emerald-500/30 rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                >
                  <Shirt size={13} />
                  <span>Outfit Pool ({activeClothingImages.length})</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col min-w-0">
            <div className="px-3 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between border-b border-border bg-white/80 sticky top-0 z-10 backdrop-blur-md">
              <div className="font-mono tabular-nums text-[10px] font-bold text-gray-600 uppercase">
                Characters · {images.length} Items
                {selectedIds.length > 0 && ` · ${selectedIds.length} Sel`}
              </div>
              <div className="flex items-center gap-2">
                {selectedIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setRawSelectedIds([])}
                    className="px-2.5 py-1 text-[9px] font-bold uppercase bg-gray-100 hover:bg-gray-200 rounded-lg cursor-pointer"
                  >
                    Clear Selection
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setImages([]);
                    setRawSelectedIds([]);
                  }}
                  disabled={isProcessing}
                  className="p-1.5 text-gray-400 hover:text-red-500 disabled:opacity-30 cursor-pointer"
                  title="Clear All Characters"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>

            <div className="flex-1 p-3 sm:p-6 overflow-y-auto custom-scrollbar">
              <div className="media-grid">
                {images.map((img) => {
                  const isSel = selectedIds.includes(img.id);
                  return (
                    <motion.div
                      key={img.id}
                      onClick={() => openImageDetail(img)}
                      className={`gallery-tile group relative aspect-[4/3] bg-white rounded-2xl overflow-hidden border transition-all cursor-pointer ${
                        isSel
                          ? 'ring-2 ring-emerald-500 border-emerald-500'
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
                            <Loader2 className="w-7 h-7 animate-spin text-emerald-400" />
                            <span className="text-[9px] font-mono font-bold text-white uppercase">
                              Dressing...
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
                            <CheckCircle2 size={8} /> Dressed
                          </span>
                        )}
                        {img.status === 'queued' && (
                          <span className="bg-black/80 text-emerald-300 px-1.5 py-0.5 rounded">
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
                          onClick={(e) => toggleCharacterSelect(img.id, e)}
                          className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                            isSel
                              ? 'bg-emerald-500 text-white opacity-100'
                              : 'bg-black/60 text-white/80 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-black'
                          }`}
                          title="Select Character"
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
                  className="aspect-[4/3] rounded-2xl border-2 border-dashed border-gray-300 flex flex-col items-center justify-center gap-1.5 hover:border-emerald-500 hover:bg-emerald-50/40 transition-all group cursor-pointer"
                >
                  <input {...getInputProps()} />
                  <Upload size={20} className="text-gray-400 group-hover:text-emerald-600" />
                  <span className="text-[9.5px] font-black uppercase tracking-wider text-gray-500 group-hover:text-black">
                    Add Characters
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
          onClick={() => setIsOutfitModalOpen(true)}
          className="min-h-[44px] px-3 py-2 bg-neutral-950 text-white rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 shrink-0 cursor-pointer"
        >
          <Shirt size={13} className="text-emerald-400" />
          <span className="font-mono tabular-nums">Outfit ({activeClothingImages.length})</span>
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
          onClick={() => characterPickerRef.current?.click()}
          className="min-h-[44px] px-2.5 py-2 bg-gray-100 text-black rounded-xl flex items-center justify-center shrink-0 cursor-pointer"
          title="Add Characters"
        >
          <Plus size={16} />
        </button>

        <button
          type="button"
          onClick={() =>
            processDressUpBatch(
              selectedIds.length > 0 ? selectedIds : undefined,
              dressUpDirective
            )
          }
          disabled={
            images.length === 0 || activeClothingImages.length === 0 || isProcessing
          }
          className="flex-1 min-h-[44px] px-3 py-2 bg-emerald-500 hover:bg-emerald-400 disabled:bg-gray-200 disabled:text-gray-400 text-black rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          {isProcessing ? (
            <Loader2 size={14} className="animate-spin" />
          ) : (
            <Shirt size={14} />
          )}
          <span>
            {isProcessing
              ? 'Dressing...'
              : selectedIds.length > 0
                ? `Dress ${selectedIds.length}`
                : `Dress (${images.length})`}
          </span>
        </button>
      </div>

      {/* MODULAR POP-UPS */}
      <WorkspaceModal
        isOpen={isOutfitModalOpen}
        onClose={() => setIsOutfitModalOpen(false)}
        title="Clothing & Outfit Pool"
        subtitle={`${activeClothingImages.length}/${maxContextImages} active · ${activeModelName}`}
        icon={<Shirt size={15} className="text-emerald-600" />}
        footer={
          <button
            type="button"
            onClick={() => setIsOutfitModalOpen(false)}
            className="w-full py-2.5 bg-black text-white rounded-xl text-[10px] font-black uppercase tracking-wider cursor-pointer"
          >
            Done
          </button>
        }
      >
        {renderWardrobeContent()}
      </WorkspaceModal>

      <WorkspaceModal
        isOpen={isDirectiveModalOpen}
        onClose={() => setIsDirectiveModalOpen(false)}
        title="Dress-Up Directive & Modifiers"
        subtitle={`${activeClothingImages.length} Clothing Refs → ${images.length} Characters`}
        icon={<Wand2 size={15} className="text-emerald-600" />}
      >
        {renderDirectiveEditor(true)}
      </WorkspaceModal>
    </main>
  );
};
