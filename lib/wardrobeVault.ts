'use client';

import { createStore, get, set } from 'idb-keyval';
import { compressReferenceImage } from './characterVault';

export { compressReferenceImage };

export interface OutfitProfile {
  id: string;
  name: string;
  notes: string;
  createdAt: number;
  updatedAt: number;
}

export interface WardrobeItemRef {
  id: string;
  outfitId: string;
  name: string;
  label: string;
  base64: string;
  mimeType: string;
  enabled: boolean;
  createdAt: number;
}

export interface WardrobeVaultState {
  outfits: OutfitProfile[];
  activeOutfitId: string;
  items: WardrobeItemRef[];
}

const WARDROBE_KEY = 'rebe_wardrobe_vault_v1';
const DEFAULT_OUTFIT_ID = 'default-wardrobe-outfit';

const wardrobeStore =
  typeof window !== 'undefined'
    ? createStore('rebe_wardrobe_vault_db', 'wardrobe_store')
    : undefined;

function createDefaultWardrobeState(): WardrobeVaultState {
  const now = Date.now();
  return {
    outfits: [
      {
        id: DEFAULT_OUTFIT_ID,
        name: 'Outfit Look 1',
        notes: '',
        createdAt: now,
        updatedAt: now
      }
    ],
    activeOutfitId: DEFAULT_OUTFIT_ID,
    items: []
  };
}

export async function loadWardrobeVault(): Promise<WardrobeVaultState> {
  if (typeof window === 'undefined' || !wardrobeStore) {
    return createDefaultWardrobeState();
  }

  try {
    const saved = await get<WardrobeVaultState>(WARDROBE_KEY, wardrobeStore);
    if (saved && Array.isArray(saved.outfits) && saved.outfits.length > 0) {
      return {
        outfits: saved.outfits,
        activeOutfitId: saved.activeOutfitId || saved.outfits[0].id,
        items: Array.isArray(saved.items) ? saved.items : []
      };
    }
    const initial = createDefaultWardrobeState();
    await set(WARDROBE_KEY, initial, wardrobeStore);
    return initial;
  } catch (err) {
    console.warn('Failed to load Wardrobe Vault from IndexedDB:', err);
    return createDefaultWardrobeState();
  }
}

export async function saveWardrobeVault(state: WardrobeVaultState): Promise<void> {
  if (typeof window === 'undefined' || !wardrobeStore) return;
  try {
    await set(WARDROBE_KEY, state, wardrobeStore);
  } catch (err) {
    console.warn('Failed to persist Wardrobe Vault to IndexedDB:', err);
  }
}
