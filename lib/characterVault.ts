'use client';

import { createStore, get, set } from 'idb-keyval';

export interface CharacterVaultRef {
  id: string;
  profileId: string;
  name: string;
  label: string;
  base64: string;
  mimeType: string;
  enabled: boolean;
  createdAt: number;
}

export interface CharacterProfile {
  id: string;
  name: string;
  notes: string;
  createdAt: number;
  updatedAt: number;
}

export interface CharacterVaultState {
  profiles: CharacterProfile[];
  activeProfileId: string;
  refs: CharacterVaultRef[];
  vaultEnabled: boolean;
}

const VAULT_KEY = 'rebe_character_vault_v2';
const LEGACY_CONTEXT_KEY = 'rebe_character_context_v1';
const LEGACY_ENABLED_KEY = 'rebe_character_enabled_v1';
const LEGACY_NAME_KEY = 'rebe_character_name_v1';
const LEGACY_NOTES_KEY = 'rebe_character_notes_v1';

const vaultStore =
  typeof window !== 'undefined'
    ? createStore('rebe_character_vault_db', 'vault_store')
    : undefined;

const DEFAULT_PROFILE_ID = 'default-hero-profile';

function createDefaultState(): CharacterVaultState {
  const now = Date.now();
  return {
    profiles: [
      {
        id: DEFAULT_PROFILE_ID,
        name: 'Lead Character',
        notes: '',
        createdAt: now,
        updatedAt: now
      }
    ],
    activeProfileId: DEFAULT_PROFILE_ID,
    refs: [],
    vaultEnabled: true
  };
}

/**
 * Downscale and compress uploaded reference images cleanly so 30+ historical
 * character photos stay crisp for AI identity reasoning while avoiding large
 * memory footprints in IndexedDB.
 */
export async function compressReferenceImage(
  file: File,
  maxEdge = 1280,
  quality = 0.85
): Promise<{ base64: string; mimeType: string; name: string }> {
  const rawBase64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

  if (typeof window === 'undefined') {
    return { base64: rawBase64, mimeType: file.type || 'image/jpeg', name: file.name };
  }

  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      const width = img.naturalWidth || img.width;
      const height = img.naturalHeight || img.height;

      // Preserve small images as-is unless larger than maxEdge
      const largest = Math.max(width, height);
      const scale = largest > maxEdge ? maxEdge / largest : 1;
      const targetW = Math.max(1, Math.round(width * scale));
      const targetH = Math.max(1, Math.round(height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({ base64: rawBase64, mimeType: file.type || 'image/jpeg', name: file.name });
        return;
      }
      ctx.drawImage(img, 0, 0, targetW, targetH);
      let outMime = file.type === 'image/png' && scale === 1 ? 'image/png' : 'image/jpeg';
      let compressed = canvas.toDataURL(outMime, quality);
      if (outMime === 'image/png' && compressed.length > 1.2 * 1024 * 1024) {
        outMime = 'image/jpeg';
        compressed = canvas.toDataURL('image/jpeg', quality);
      }
      resolve({
        base64: compressed,
        mimeType: outMime,
        name: file.name
      });
    };
    img.onerror = () => {
      resolve({ base64: rawBase64, mimeType: file.type || 'image/jpeg', name: file.name });
    };
    img.src = rawBase64;
  });
}

export async function loadCharacterVault(): Promise<CharacterVaultState> {
  if (typeof window === 'undefined' || !vaultStore) {
    return createDefaultState();
  }

  try {
    const saved = await get<CharacterVaultState>(VAULT_KEY, vaultStore);
    if (saved && Array.isArray(saved.profiles) && saved.profiles.length > 0) {
      return {
        profiles: saved.profiles,
        activeProfileId: saved.activeProfileId || saved.profiles[0].id,
        refs: Array.isArray(saved.refs) ? saved.refs : [],
        vaultEnabled: saved.vaultEnabled !== undefined ? saved.vaultEnabled : true
      };
    }

    // One-time migration from legacy localStorage keys if present
    const legacyRaw = localStorage.getItem(LEGACY_CONTEXT_KEY);
    const legacyEnabled = localStorage.getItem(LEGACY_ENABLED_KEY);
    const legacyName = localStorage.getItem(LEGACY_NAME_KEY);
    const legacyNotes = localStorage.getItem(LEGACY_NOTES_KEY);

    const initial = createDefaultState();
    if (legacyName) initial.profiles[0].name = legacyName;
    if (legacyNotes) initial.profiles[0].notes = legacyNotes;
    if (legacyEnabled !== null) initial.vaultEnabled = legacyEnabled === 'true';

    if (legacyRaw) {
      try {
        const parsed = JSON.parse(legacyRaw);
        if (Array.isArray(parsed)) {
          initial.refs = parsed
            .filter((item) => item && (item.base64 || item.base64Data))
            .map((item, idx) => ({
              id: item.id || crypto.randomUUID(),
              profileId: DEFAULT_PROFILE_ID,
              name: item.name || `Reference ${idx + 1}`,
              label: item.label || item.name || `Angle ${idx + 1}`,
              base64: item.base64 || item.base64Data,
              mimeType: item.mimeType || 'image/jpeg',
              enabled: item.enabled !== false,
              createdAt: Date.now() + idx
            }));
        }
      } catch {
        // ignore corrupt legacy cache
      }
    }

    await set(VAULT_KEY, initial, vaultStore);
    return initial;
  } catch (err) {
    console.warn('Failed to load Character Vault from IndexedDB:', err);
    return createDefaultState();
  }
}

export async function saveCharacterVault(state: CharacterVaultState): Promise<void> {
  if (typeof window === 'undefined' || !vaultStore) return;
  try {
    await set(VAULT_KEY, state, vaultStore);
  } catch (err) {
    console.warn('Failed to persist Character Vault to IndexedDB:', err);
  }
}
