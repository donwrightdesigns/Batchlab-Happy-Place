'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { CharacterContextImage } from '@/lib/gemini';
import {
  CharacterProfile,
  CharacterVaultRef,
  CharacterVaultState,
  compressReferenceImage,
  loadCharacterVault,
  saveCharacterVault
} from '@/lib/characterVault';

export const DEFAULT_SWAP_DIRECTIVE =
  'Replace the person in the target scene with the character from my provided reference images, preserving original lighting, pose, camera framing, and scene background.';

export function useCharacterVault(maxContextImages: number = 10) {
  const [vaultState, setVaultState] = useState<CharacterVaultState>({
    profiles: [
      {
        id: 'default-hero-profile',
        name: 'Lead Character',
        notes: '',
        createdAt: 0,
        updatedAt: 0
      }
    ],
    activeProfileId: 'default-hero-profile',
    refs: [],
    vaultEnabled: true
  });
  const [isVaultLoaded, setIsVaultLoaded] = useState(false);
  const [isUploadingRefs, setIsUploadingRefs] = useState(false);

  const [swapDirective, setSwapDirective] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('rebe_swap_directive_v1') || DEFAULT_SWAP_DIRECTIVE;
    }
    return DEFAULT_SWAP_DIRECTIVE;
  });

  useEffect(() => {
    let mounted = true;
    loadCharacterVault().then((loaded) => {
      if (!mounted) return;
      setVaultState(loaded);
      setIsVaultLoaded(true);
    });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!isVaultLoaded) return;
    saveCharacterVault(vaultState);
  }, [vaultState, isVaultLoaded]);

  useEffect(() => {
    try {
      localStorage.setItem('rebe_swap_directive_v1', swapDirective);
    } catch {}
  }, [swapDirective]);

  const activeProfile: CharacterProfile = useMemo(() => {
    return (
      vaultState.profiles.find((p) => p.id === vaultState.activeProfileId) ||
      vaultState.profiles[0]
    );
  }, [vaultState.profiles, vaultState.activeProfileId]);

  const profileRefs: CharacterVaultRef[] = useMemo(() => {
    return vaultState.refs.filter((r) => r.profileId === activeProfile?.id);
  }, [vaultState.refs, activeProfile?.id]);

  // Capped active references passed to inference (respecting active model budget)
  const activeContextImages: CharacterContextImage[] = useMemo(() => {
    if (!vaultState.vaultEnabled) return [];
    const cap = Math.max(1, Math.min(maxContextImages || 10, 10));
    return profileRefs
      .filter((r) => r.enabled !== false && r.base64)
      .slice(0, cap)
      .map((r) => ({
        id: r.id,
        name: r.name,
        label: r.label,
        base64: r.base64,
        mimeType: r.mimeType,
        enabled: true
      }));
  }, [profileRefs, vaultState.vaultEnabled, maxContextImages]);

  // Backwards-compatible shape for CharacterContextDrawer / Dashboard
  const characterContextImages: CharacterContextImage[] = useMemo(
    () =>
      profileRefs.map((r) => ({
        id: r.id,
        name: r.name,
        label: r.label,
        base64: r.base64,
        mimeType: r.mimeType,
        enabled: r.enabled
      })),
    [profileRefs]
  );

  const setCharacterContextImages: React.Dispatch<
    React.SetStateAction<CharacterContextImage[]>
  > = useCallback(
    (updater) => {
      setVaultState((prev) => {
        const currentForProfile = prev.refs
          .filter((r) => r.profileId === prev.activeProfileId)
          .map((r) => ({
            id: r.id,
            name: r.name,
            label: r.label,
            base64: r.base64,
            mimeType: r.mimeType,
            enabled: r.enabled
          }));

        const nextForProfile =
          typeof updater === 'function' ? updater(currentForProfile) : updater;

        const mappedNext: CharacterVaultRef[] = nextForProfile
          .filter((item) => item && item.base64)
          .map((item, idx) => ({
            id: item.id || crypto.randomUUID(),
            profileId: prev.activeProfileId,
            name: item.name || `Reference ${idx + 1}`,
            label: item.label || item.name || `Angle ${idx + 1}`,
            base64: item.base64,
            mimeType: item.mimeType || 'image/jpeg',
            enabled: item.enabled !== false,
            createdAt: Date.now() + idx
          }));

        const otherProfilesRefs = prev.refs.filter(
          (r) => r.profileId !== prev.activeProfileId
        );

        return {
          ...prev,
          refs: [...otherProfilesRefs, ...mappedNext]
        };
      });
    },
    []
  );

  const setCharacterContextEnabled = useCallback((enabled: boolean) => {
    setVaultState((prev) => ({ ...prev, vaultEnabled: enabled }));
  }, []);

  const setCharacterName = useCallback((name: string) => {
    setVaultState((prev) => ({
      ...prev,
      profiles: prev.profiles.map((p) =>
        p.id === prev.activeProfileId ? { ...p, name, updatedAt: Date.now() } : p
      )
    }));
  }, []);

  const setCharacterNotes = useCallback((notes: string) => {
    setVaultState((prev) => ({
      ...prev,
      profiles: prev.profiles.map((p) =>
        p.id === prev.activeProfileId ? { ...p, notes, updatedAt: Date.now() } : p
      )
    }));
  }, []);

  const setActiveProfileId = useCallback((profileId: string) => {
    setVaultState((prev) => ({ ...prev, activeProfileId: profileId }));
  }, []);

  const createProfile = useCallback((name: string, notes = '') => {
    const id = crypto.randomUUID();
    const now = Date.now();
    const newProfile: CharacterProfile = {
      id,
      name: name.trim() || 'New Character',
      notes,
      createdAt: now,
      updatedAt: now
    };
    setVaultState((prev) => ({
      ...prev,
      profiles: [...prev.profiles, newProfile],
      activeProfileId: id
    }));
    return id;
  }, []);

  const deleteProfile = useCallback((profileId: string) => {
    setVaultState((prev) => {
      if (prev.profiles.length <= 1) {
        return {
          ...prev,
          refs: prev.refs.filter((r) => r.profileId !== profileId)
        };
      }
      const remaining = prev.profiles.filter((p) => p.id !== profileId);
      return {
        ...prev,
        profiles: remaining,
        activeProfileId:
          prev.activeProfileId === profileId ? remaining[0].id : prev.activeProfileId,
        refs: prev.refs.filter((r) => r.profileId !== profileId)
      };
    });
  }, []);

  const uploadVaultFiles = useCallback(
    async (files: FileList | File[], autoEnableCap?: number) => {
      const imageFiles = Array.from(files).filter((f) => f.type.startsWith('image/'));
      if (imageFiles.length === 0) return;

      setIsUploadingRefs(true);
      try {
        const compressed = await Promise.all(
          imageFiles.map((file) => compressReferenceImage(file, 1280, 0.85))
        );

        setVaultState((prev) => {
          const existingEnabledCount = prev.refs.filter(
            (r) => r.profileId === prev.activeProfileId && r.enabled !== false
          ).length;
          const cap = autoEnableCap ?? maxContextImages ?? 10;

          const newRefs: CharacterVaultRef[] = compressed.map((item, idx) => {
            const shouldEnable = existingEnabledCount + idx < cap;
            return {
              id: crypto.randomUUID(),
              profileId: prev.activeProfileId,
              name: item.name,
              label: item.name.replace(/\.[^/.]+$/, '') || `Ref ${idx + 1}`,
              base64: item.base64,
              mimeType: item.mimeType,
              enabled: shouldEnable,
              createdAt: Date.now() + idx
            };
          });

          return {
            ...prev,
            vaultEnabled: true,
            refs: [...prev.refs, ...newRefs]
          };
        });
      } finally {
        setIsUploadingRefs(false);
      }
    },
    [maxContextImages]
  );

  const toggleRefEnabled = useCallback((refId: string) => {
    setVaultState((prev) => ({
      ...prev,
      refs: prev.refs.map((r) =>
        r.id === refId ? { ...r, enabled: r.enabled === false } : r
      )
    }));
  }, []);

  const updateVaultRefLabel = useCallback((refId: string, label: string) => {
    setVaultState((prev) => ({
      ...prev,
      refs: prev.refs.map((r) => (r.id === refId ? { ...r, label } : r))
    }));
  }, []);

  const removeVaultRef = useCallback((refId: string) => {
    setVaultState((prev) => ({
      ...prev,
      refs: prev.refs.filter((r) => r.id !== refId)
    }));
  }, []);

  const selectTopRefs = useCallback(
    (count: number) => {
      const cap = Math.max(1, Math.min(count, maxContextImages || 10));
      setVaultState((prev) => {
        let enabledSoFar = 0;
        return {
          ...prev,
          vaultEnabled: true,
          refs: prev.refs.map((r) => {
            if (r.profileId !== prev.activeProfileId) return r;
            const enable = enabledSoFar < cap;
            if (enable) enabledSoFar++;
            return { ...r, enabled: enable };
          })
        };
      });
    },
    [maxContextImages]
  );

  const clearSelectedRefs = useCallback(() => {
    setVaultState((prev) => ({
      ...prev,
      refs: prev.refs.map((r) =>
        r.profileId === prev.activeProfileId ? { ...r, enabled: false } : r
      )
    }));
  }, []);

  const clearProfileRefs = useCallback(() => {
    setVaultState((prev) => ({
      ...prev,
      refs: prev.refs.filter((r) => r.profileId !== prev.activeProfileId)
    }));
  }, []);

  const appendSwapModifier = useCallback((snippet: string) => {
    setSwapDirective((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return snippet;
      if (trimmed.toLowerCase().includes(snippet.toLowerCase())) return prev;
      return `${trimmed.replace(/\.$/, '')}. ${snippet}`;
    });
  }, []);

  const getRefsForProfile = useCallback(
    (profileId: string): CharacterContextImage[] => {
      const cap = Math.max(1, Math.min(maxContextImages || 10, 10));
      return vaultState.refs
        .filter((r) => r.profileId === profileId && r.enabled !== false && r.base64)
        .slice(0, cap)
        .map((r) => ({
          id: r.id,
          name: r.name,
          label: r.label,
          base64: r.base64,
          mimeType: r.mimeType,
          enabled: true
        }));
    },
    [vaultState.refs, maxContextImages]
  );

  const createProfileWithFiles = useCallback(
    async (name: string, files: FileList | File[], notes = '') => {
      const imageFiles = Array.from(files).filter((f) => f.type.startsWith('image/'));
      if (imageFiles.length === 0) return null;

      setIsUploadingRefs(true);
      try {
        const compressed = await Promise.all(
          imageFiles.map((file) => compressReferenceImage(file, 1280, 0.85))
        );
        const profileId = crypto.randomUUID();
        const now = Date.now();
        const cap = maxContextImages ?? 10;

        const newProfile: CharacterProfile = {
          id: profileId,
          name: name.trim() || `Character ${vaultState.profiles.length + 1}`,
          notes,
          createdAt: now,
          updatedAt: now
        };

        const newRefs: CharacterVaultRef[] = compressed.map((item, idx) => ({
          id: crypto.randomUUID(),
          profileId,
          name: item.name,
          label: item.name.replace(/\.[^/.]+$/, '') || `Ref ${idx + 1}`,
          base64: item.base64,
          mimeType: item.mimeType,
          enabled: idx < cap,
          createdAt: now + idx
        }));

        setVaultState((prev) => ({
          ...prev,
          vaultEnabled: true,
          profiles: [...prev.profiles, newProfile],
          activeProfileId: profileId,
          refs: [...prev.refs, ...newRefs]
        }));
        return profileId;
      } finally {
        setIsUploadingRefs(false);
      }
    },
    [maxContextImages, vaultState.profiles.length]
  );

  return {
    isVaultLoaded,
    isUploadingRefs,
    profiles: vaultState.profiles,
    allRefs: vaultState.refs,
    getRefsForProfile,
    createProfileWithFiles,
    activeProfile,
    activeProfileId: vaultState.activeProfileId,
    setActiveProfileId,
    createProfile,
    deleteProfile,
    profileRefs,
    activeContextImages,
    characterContextImages,
    setCharacterContextImages,
    characterContextEnabled: vaultState.vaultEnabled,
    setCharacterContextEnabled,
    characterName: activeProfile?.name || '',
    setCharacterName,
    characterNotes: activeProfile?.notes || '',
    setCharacterNotes,
    uploadVaultFiles,
    toggleRefEnabled,
    updateVaultRefLabel,
    removeVaultRef,
    selectTopRefs,
    clearSelectedRefs,
    clearProfileRefs,
    swapDirective,
    setSwapDirective,
    appendSwapModifier
  };
}
