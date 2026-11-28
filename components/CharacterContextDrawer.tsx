'use client';

import React, { useRef, useState } from 'react';
import {
  X,
  Trash2,
  User,
  Info,
  Plus,
  CheckCircle2,
  FolderPlus,
  Upload,
  Loader2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { CharacterContextImage } from '@/lib/gemini';
import type { CharacterProfile, CharacterVaultRef } from '@/lib/characterVault';

interface VaultController {
  profiles: CharacterProfile[];
  activeProfileId: string;
  setActiveProfileId: (id: string) => void;
  createProfile: (name: string, notes?: string) => string;
  deleteProfile: (id: string) => void;
  profileRefs: CharacterVaultRef[];
  uploadVaultFiles: (files: FileList | File[], cap?: number) => Promise<void>;
  toggleRefEnabled: (id: string) => void;
  updateVaultRefLabel: (id: string, label: string) => void;
  removeVaultRef: (id: string) => void;
  selectTopRefs: (count: number) => void;
  clearSelectedRefs: () => void;
  clearProfileRefs: () => void;
  isUploadingRefs: boolean;
}

interface CharacterContextDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  characterContextImages: CharacterContextImage[];
  setCharacterContextImages: React.Dispatch<
    React.SetStateAction<CharacterContextImage[]>
  >;
  characterContextEnabled: boolean;
  setCharacterContextEnabled: (enabled: boolean) => void;
  characterName: string;
  setCharacterName: (name: string) => void;
  characterNotes: string;
  setCharacterNotes: (notes: string) => void;
  maxContextImages?: number;
  activeModelName?: string;
  vault?: VaultController;
}

export const CharacterContextDrawer: React.FC<CharacterContextDrawerProps> = ({
  isOpen,
  onClose,
  characterContextImages,
  setCharacterContextImages,
  characterContextEnabled,
  setCharacterContextEnabled,
  characterName,
  setCharacterName,
  characterNotes,
  setCharacterNotes,
  maxContextImages = 10,
  activeModelName = 'Active Engine',
  vault
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [newProfileName, setNewProfileName] = useState('');
  const [showNewProfileInput, setShowNewProfileInput] = useState(false);

  const enabledItems = characterContextImages.filter((img) => img.enabled !== false);
  const activeCount = Math.min(enabledItems.length, maxContextImages);
  const totalCount = characterContextImages.length;

  const handleBulkUpload = async (files: FileList | File[]) => {
    if (vault) {
      await vault.uploadVaultFiles(files, maxContextImages);
      setCharacterContextEnabled(true);
      return;
    }

    const fileList = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (fileList.length === 0) return;

    const readAsBase64 = (
      file: File
    ): Promise<{ base64: string; mimeType: string; name: string }> =>
      new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () =>
          resolve({
            base64: reader.result as string,
            mimeType: file.type || 'image/jpeg',
            name: file.name
          });
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

    const newItems: CharacterContextImage[] = [];
    for (let i = 0; i < fileList.length; i++) {
      const data = await readAsBase64(fileList[i]);
      newItems.push({
        id: crypto.randomUUID(),
        name: data.name,
        label: data.name.replace(/\.[^/.]+$/, '') || `Ref ${totalCount + i + 1}`,
        base64: data.base64,
        mimeType: data.mimeType,
        enabled: enabledItems.length + i < maxContextImages
      });
    }

    setCharacterContextImages((prev) => [...prev, ...newItems]);
    setCharacterContextEnabled(true);
  };

  const toggleItem = (id: string) => {
    if (vault) {
      vault.toggleRefEnabled(id);
      return;
    }
    setCharacterContextImages((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, enabled: item.enabled === false } : item
      )
    );
  };

  const removeItem = (id: string) => {
    if (vault) {
      vault.removeVaultRef(id);
      return;
    }
    setCharacterContextImages((prev) => prev.filter((item) => item.id !== id));
  };

  const updateLabel = (id: string, label: string) => {
    if (vault) {
      vault.updateVaultRefLabel(id, label);
      return;
    }
    setCharacterContextImages((prev) =>
      prev.map((item) => (item.id === id ? { ...item, label } : item))
    );
  };

  const clearAll = () => {
    if (vault) {
      vault.clearProfileRefs();
    } else {
      setCharacterContextImages([]);
    }
  };

  const handleCreateProfile = () => {
    if (!vault || !newProfileName.trim()) return;
    vault.createProfile(newProfileName.trim(), '');
    setNewProfileName('');
    setShowNewProfileInput(false);
  };

  let enabledRunningIndex = 0;

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50"
          />

          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 220 }}
            className="fixed top-0 right-0 h-full w-full max-w-xl bg-white z-50 flex flex-col border-l border-border"
          >
            <input
              type="file"
              ref={fileInputRef}
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  handleBulkUpload(e.target.files);
                  e.target.value = '';
                }
              }}
            />

            {/* Header */}
            <div className="p-5 border-b border-border flex items-center justify-between bg-black text-white">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center text-white shrink-0">
                  <User size={18} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-xs font-black uppercase tracking-widest text-white">
                      Character Reference Vault
                    </h2>
                  </div>
                  <p className="text-[10px] font-mono tabular-nums text-gray-400 truncate">
                    IndexedDB Pool · {totalCount} Saved · Up to {maxContextImages} Active for{' '}
                    {activeModelName}
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-2 hover:bg-white/10 text-gray-400 hover:text-white rounded-xl transition-all cursor-pointer shrink-0"
              >
                <X size={18} />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {/* Master Injection Switch */}
              <div className="p-3.5 rounded-xl bg-gray-50 border border-border flex items-center justify-between">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black uppercase tracking-wider text-black">
                      Character Context Injection
                    </span>
                    <span className="text-[10px] font-mono tabular-nums text-gray-500">
                      · {activeCount}/{maxContextImages} Active
                    </span>
                  </div>
                  <p className="text-[10px] text-gray-500">
                    Sends checked identity angles separately from your Target Images queue.
                  </p>
                </div>
                <button
                  onClick={() => setCharacterContextEnabled(!characterContextEnabled)}
                  className={`w-11 h-6 rounded-full transition-colors relative p-0.5 flex items-center cursor-pointer ${
                    characterContextEnabled && activeCount > 0 ? 'bg-accent' : 'bg-gray-300'
                  }`}
                >
                  <motion.div
                    animate={{ x: characterContextEnabled && activeCount > 0 ? 20 : 2 }}
                    className="w-5 h-5 rounded-full bg-white shadow-xs"
                  />
                </button>
              </div>

              {/* Saved Character Profile Selector */}
              {vault && (
                <div className="p-3.5 rounded-xl bg-gray-50 border border-border space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-[0.18em] text-text-muted">
                      Character Profiles
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowNewProfileInput(!showNewProfileInput)}
                      className="text-[10px] font-bold text-black hover:text-accent flex items-center gap-1 uppercase cursor-pointer"
                    >
                      <FolderPlus size={12} />
                      <span>New Profile</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      value={vault.activeProfileId}
                      onChange={(e) => vault.setActiveProfileId(e.target.value)}
                      className="flex-1 px-3 py-2 text-xs font-bold bg-white border border-border rounded-xl focus:outline-hidden focus:border-black"
                    >
                      {vault.profiles.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                    {vault.profiles.length > 1 && (
                      <button
                        type="button"
                        onClick={() => vault.deleteProfile(vault.activeProfileId)}
                        className="p-2 text-gray-400 hover:text-red-600 border border-border rounded-xl bg-white cursor-pointer"
                        title="Delete Current Profile"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>

                  {showNewProfileInput && (
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="text"
                        value={newProfileName}
                        onChange={(e) => setNewProfileName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleCreateProfile();
                        }}
                        placeholder="Profile name (e.g. Sarah Headshots)"
                        className="flex-1 px-3 py-1.5 text-xs bg-white border border-border rounded-lg focus:outline-hidden focus:border-black"
                      />
                      <button
                        type="button"
                        onClick={handleCreateProfile}
                        className="px-3 py-1.5 bg-black text-white rounded-lg text-[10px] font-bold uppercase cursor-pointer"
                      >
                        Create
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-2 pt-1">
                    <input
                      type="text"
                      value={characterName}
                      onChange={(e) => setCharacterName(e.target.value)}
                      placeholder="Subject Display Name"
                      className="w-full px-3 py-1.5 text-xs bg-white border border-border rounded-lg font-medium focus:outline-hidden focus:border-black"
                    />
                    <textarea
                      rows={2}
                      value={characterNotes}
                      onChange={(e) => setCharacterNotes(e.target.value)}
                      placeholder="Optional physical consistency notes (hair color, jawline, facial hair, build)..."
                      className="w-full p-2 text-xs bg-white border border-border rounded-lg font-medium focus:outline-hidden focus:border-black resize-none"
                    />
                  </div>
                </div>
              )}

              {/* Upload Zone + Quick Budget Actions */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-mono tabular-nums text-[10px] text-gray-600 uppercase font-bold">
                    Reference Pool · {activeCount} / {maxContextImages} Active · {totalCount} Stored
                  </div>
                  <div className="flex items-center gap-1.5">
                    {vault && totalCount > 0 && (
                      <>
                        <button
                          type="button"
                          onClick={() => vault.selectTopRefs(Math.min(6, maxContextImages))}
                          className="px-2 py-1 text-[9px] font-bold uppercase bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-md cursor-pointer"
                        >
                          Select 6
                        </button>
                        <button
                          type="button"
                          onClick={() => vault.selectTopRefs(maxContextImages)}
                          className="px-2 py-1 text-[9px] font-bold uppercase bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-md cursor-pointer"
                        >
                          Max ({maxContextImages})
                        </button>
                        <button
                          type="button"
                          onClick={() => vault.clearSelectedRefs()}
                          className="px-2 py-1 text-[9px] font-bold uppercase bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-md cursor-pointer"
                        >
                          Uncheck
                        </button>
                      </>
                    )}
                    {totalCount > 0 && (
                      <button
                        type="button"
                        onClick={clearAll}
                        className="px-2 py-1 text-[9px] font-bold uppercase text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                      >
                        Delete All
                      </button>
                    )}
                  </div>
                </div>

                {/* Add Reference Photos Button / Drop */}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={vault?.isUploadingRefs}
                  className="w-full py-3.5 px-4 rounded-xl border-2 border-dashed border-gray-300 hover:border-black bg-gray-50 hover:bg-gray-100 flex items-center justify-center gap-2 text-xs font-bold text-gray-700 transition-colors cursor-pointer"
                >
                  {vault?.isUploadingRefs ? (
                    <>
                      <Loader2 size={15} className="animate-spin" />
                      <span>Compressing &amp; Saving to IndexedDB Vault...</span>
                    </>
                  ) : (
                    <>
                      <Upload size={15} />
                      <span>Add Reference Photos (Upload 3–10+ Angles)</span>
                    </>
                  )}
                </button>

                {enabledItems.length > maxContextImages && (
                  <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[10px] text-amber-800 font-medium">
                    {enabledItems.length} checked — {activeModelName} accepts up to{' '}
                    <span className="font-mono font-bold">{maxContextImages}</span> context
                    images per job. The first {maxContextImages} checked photos will be sent.
                  </div>
                )}

                {totalCount === 0 ? (
                  <div className="p-6 rounded-xl border border-border bg-gray-50 text-center space-y-1.5">
                    <Plus size={18} className="mx-auto text-gray-400" />
                    <p className="text-xs font-bold text-gray-700">
                      No Reference Photos in This Profile
                    </p>
                    <p className="text-[10px] text-gray-500">
                      Upload 3 to 10 clear portraits/angles of your subject. They stay stored
                      in your browser vault separately from your batch Target Images.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {characterContextImages.map((item) => {
                      const isChecked = item.enabled !== false;
                      const currentSlotOrder = isChecked ? ++enabledRunningIndex : null;
                      const isOverBudget =
                        currentSlotOrder !== null && currentSlotOrder > maxContextImages;

                      return (
                        <div
                          key={item.id}
                          className={`rounded-xl border overflow-hidden flex flex-col transition-all ${
                            isChecked && !isOverBudget
                              ? 'border-black bg-white'
                              : isOverBudget
                                ? 'border-amber-300 bg-amber-50/40 opacity-80'
                                : 'border-gray-200 bg-gray-50 opacity-60'
                          }`}
                        >
                          <div
                            onClick={() => toggleItem(item.id)}
                            className="relative aspect-square bg-black/5 overflow-hidden group cursor-pointer"
                          >
                            <img
                              src={item.base64}
                              alt={item.label || 'Reference'}
                              className="w-full h-full object-cover"
                            />
                            <div className="absolute top-1.5 left-1.5 font-mono tabular-nums text-[9px] font-bold bg-black/75 text-white px-1.5 py-0.5 rounded">
                              {currentSlotOrder !== null
                                ? isOverBudget
                                  ? `Wait #${currentSlotOrder}`
                                  : `#${currentSlotOrder}`
                                : 'Off'}
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                removeItem(item.id);
                              }}
                              className="absolute top-1.5 right-1.5 p-1 bg-black/70 hover:bg-red-600 text-white rounded opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                              title="Delete reference"
                            >
                              <Trash2 size={11} />
                            </button>
                          </div>
                          <div className="p-2 space-y-1">
                            <input
                              type="text"
                              value={item.label || item.name || ''}
                              onChange={(e) => updateLabel(item.id, e.target.value)}
                              className="w-full text-[10px] font-bold text-gray-800 bg-transparent border-b border-transparent focus:border-black focus:outline-hidden truncate"
                              placeholder="Angle label"
                            />
                            <label className="flex items-center gap-1.5 cursor-pointer text-[9px] font-bold text-gray-600 select-none">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleItem(item.id)}
                                className="accent-black"
                              />
                              <span>{isChecked ? 'Included' : 'Excluded'}</span>
                            </label>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="p-3.5 rounded-xl bg-gray-50 border border-border text-gray-600 space-y-1">
                <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-black">
                  <Info size={12} className="text-gray-500" />
                  <span>Reference Pool vs. Target Images</span>
                </div>
                <p className="text-[10px] text-gray-500 leading-relaxed">
                  Photos in this Reference Vault define <strong>who</strong> appears in your
                  outputs (up to {maxContextImages} context images for {activeModelName}).
                  Target Images in your main batch grid define the scenes to be edited.
                </p>
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-border bg-gray-50 flex items-center justify-between">
              <div className="text-[10px] font-mono tabular-nums text-gray-600 font-bold">
                <CheckCircle2 size={12} className="inline mr-1 text-emerald-600" />
                {activeCount} Active · {totalCount} In Profile
              </div>
              <button
                onClick={onClose}
                className="px-5 py-2 bg-black hover:bg-accent text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer"
              >
                Done
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};
