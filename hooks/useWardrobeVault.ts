'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { CharacterContextImage } from '@/lib/gemini';
import { DEFAULT_PROMPT_INJECTIONS } from '@/lib/prompts';
import {
  OutfitProfile,
  WardrobeItemRef,
  WardrobeVaultState,
  compressReferenceImage,
  loadWardrobeVault,
  saveWardrobeVault
} from '@/lib/wardrobeVault';

export const DEFAULT_DRESSUP_DIRECTIVE = DEFAULT_PROMPT_INJECTIONS.wardrobeDefaultDirective;

export function useWardrobeVault(maxContextImages: number = 10) {
  const [vaultState, setVaultState] = useState<WardrobeVaultState>({
    outfits: [
      {
        id: 'default-wardrobe-outfit',
        name: 'Outfit Look 1',
        notes: '',
        createdAt: 0,
        updatedAt: 0
      }
    ],
    activeOutfitId: 'default-wardrobe-outfit',
    items: []
  });
  const [isLoaded, setIsLoaded] = useState(false);
  const [isUploadingGarments, setIsUploadingGarments] = useState(false);

  const [dressUpDirective, setDressUpDirective] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('rebe_dressup_directive_v1') || DEFAULT_DRESSUP_DIRECTIVE;
    }
    return DEFAULT_DRESSUP_DIRECTIVE;
  });

  useEffect(() => {
    let mounted = true;
    loadWardrobeVault().then((loaded) => {
      if (!mounted) return;
      setVaultState(loaded);
      setIsLoaded(true);
    });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!isLoaded) return;
    saveWardrobeVault(vaultState);
  }, [vaultState, isLoaded]);

  useEffect(() => {
    try {
      localStorage.setItem('rebe_dressup_directive_v1', dressUpDirective);
    } catch {}
  }, [dressUpDirective]);

  const activeOutfit: OutfitProfile = useMemo(() => {
    return (
      vaultState.outfits.find((o) => o.id === vaultState.activeOutfitId) ||
      vaultState.outfits[0]
    );
  }, [vaultState.outfits, vaultState.activeOutfitId]);

  const outfitItems: WardrobeItemRef[] = useMemo(() => {
    return vaultState.items.filter((i) => i.outfitId === activeOutfit?.id);
  }, [vaultState.items, activeOutfit?.id]);

  const activeClothingImages: CharacterContextImage[] = useMemo(() => {
    const cap = Math.max(1, Math.min(maxContextImages || 10, 10));
    return outfitItems
      .filter((i) => i.enabled !== false && i.base64)
      .slice(0, cap)
      .map((i) => ({
        id: i.id,
        name: i.name,
        label: i.label,
        base64: i.base64,
        mimeType: i.mimeType,
        enabled: true
      }));
  }, [outfitItems, maxContextImages]);

  const setActiveOutfitId = useCallback((outfitId: string) => {
    setVaultState((prev) => ({ ...prev, activeOutfitId: outfitId }));
  }, []);

  const setOutfitNotes = useCallback((notes: string) => {
    setVaultState((prev) => ({
      ...prev,
      outfits: prev.outfits.map((o) =>
        o.id === prev.activeOutfitId ? { ...o, notes, updatedAt: Date.now() } : o
      )
    }));
  }, []);

  const createOutfit = useCallback((name: string, notes = '') => {
    const id = crypto.randomUUID();
    const now = Date.now();
    const newOutfit: OutfitProfile = {
      id,
      name: name.trim() || 'New Outfit',
      notes,
      createdAt: now,
      updatedAt: now
    };
    setVaultState((prev) => ({
      ...prev,
      outfits: [...prev.outfits, newOutfit],
      activeOutfitId: id
    }));
    return id;
  }, []);

  const deleteOutfit = useCallback((outfitId: string) => {
    setVaultState((prev) => {
      if (prev.outfits.length <= 1) {
        return {
          ...prev,
          items: prev.items.filter((i) => i.outfitId !== outfitId)
        };
      }
      const remaining = prev.outfits.filter((o) => o.id !== outfitId);
      return {
        ...prev,
        outfits: remaining,
        activeOutfitId:
          prev.activeOutfitId === outfitId ? remaining[0].id : prev.activeOutfitId,
        items: prev.items.filter((i) => i.outfitId !== outfitId)
      };
    });
  }, []);

  const uploadGarmentFiles = useCallback(
    async (files: FileList | File[], autoEnableCap?: number) => {
      const imageFiles = Array.from(files).filter((f) => f.type.startsWith('image/'));
      if (imageFiles.length === 0) return;

      setIsUploadingGarments(true);
      try {
        const compressed = await Promise.all(
          imageFiles.map((file) => compressReferenceImage(file, 1280, 0.85))
        );

        setVaultState((prev) => {
          const existingEnabledCount = prev.items.filter(
            (i) => i.outfitId === prev.activeOutfitId && i.enabled !== false
          ).length;
          const cap = autoEnableCap ?? maxContextImages ?? 10;

          const newItems: WardrobeItemRef[] = compressed.map((item, idx) => {
            const shouldEnable = existingEnabledCount + idx < cap;
            return {
              id: crypto.randomUUID(),
              outfitId: prev.activeOutfitId,
              name: item.name,
              label:
                item.name.replace(/\.[^/.]+$/, '') || `Garment ${existingEnabledCount + idx + 1}`,
              base64: item.base64,
              mimeType: item.mimeType,
              enabled: shouldEnable,
              createdAt: Date.now() + idx
            };
          });

          return {
            ...prev,
            items: [...prev.items, ...newItems]
          };
        });
      } finally {
        setIsUploadingGarments(false);
      }
    },
    [maxContextImages]
  );

  const toggleItemEnabled = useCallback((itemId: string) => {
    setVaultState((prev) => ({
      ...prev,
      items: prev.items.map((i) =>
        i.id === itemId ? { ...i, enabled: i.enabled === false } : i
      )
    }));
  }, []);

  const updateItemLabel = useCallback((itemId: string, label: string) => {
    setVaultState((prev) => ({
      ...prev,
      items: prev.items.map((i) => (i.id === itemId ? { ...i, label } : i))
    }));
  }, []);

  const removeGarmentItem = useCallback((itemId: string) => {
    setVaultState((prev) => ({
      ...prev,
      items: prev.items.filter((i) => i.id !== itemId)
    }));
  }, []);

  const selectTopItems = useCallback(
    (count: number) => {
      const cap = Math.max(1, Math.min(count, maxContextImages || 10));
      setVaultState((prev) => {
        let enabledSoFar = 0;
        return {
          ...prev,
          items: prev.items.map((i) => {
            if (i.outfitId !== prev.activeOutfitId) return i;
            const enable = enabledSoFar < cap;
            if (enable) enabledSoFar++;
            return { ...i, enabled: enable };
          })
        };
      });
    },
    [maxContextImages]
  );

  const clearSelectedItems = useCallback(() => {
    setVaultState((prev) => ({
      ...prev,
      items: prev.items.map((i) =>
        i.outfitId === prev.activeOutfitId ? { ...i, enabled: false } : i
      )
    }));
  }, []);

  const appendDressUpModifier = useCallback((snippet: string) => {
    setDressUpDirective((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return snippet;
      if (trimmed.toLowerCase().includes(snippet.toLowerCase())) return prev;
      return `${trimmed.replace(/\.$/, '')}. ${snippet}`;
    });
  }, []);

  return {
    isLoaded,
    isUploadingGarments,
    outfits: vaultState.outfits,
    activeOutfit,
    activeOutfitId: vaultState.activeOutfitId,
    setActiveOutfitId,
    outfitName: activeOutfit?.name || '',
    outfitNotes: activeOutfit?.notes || '',
    setOutfitNotes,
    createOutfit,
    deleteOutfit,
    outfitItems,
    activeClothingImages,
    uploadGarmentFiles,
    toggleItemEnabled,
    updateItemLabel,
    removeGarmentItem,
    selectTopItems,
    clearSelectedItems,
    dressUpDirective,
    setDressUpDirective,
    appendDressUpModifier
  };
}
