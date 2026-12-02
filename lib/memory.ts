import { get, set, del, keys } from 'idb-keyval';
import { db, auth, storage } from '@/firebase';
import { collection, doc, setDoc, getDocs, deleteDoc, query, orderBy, limit, onSnapshot, getDoc, getDocFromServer } from 'firebase/firestore';
import { ref as storageRef, uploadBytes, getDownloadURL } from 'firebase/storage';
import { dataUrlToBlob, extensionFromMime } from './download';

export interface MemoryItem {
  id: string;
  timestamp: number;
  prompt: string;
  title?: string;
  textOverlay?: string;
  concept?: string;
  status?: 'pending' | 'completed' | 'error';
  error?: string;
  originalImage?: string; // Base64 or full-res URL (Local / resolved)
  editedImage?: string;   // Base64 or full-res URL (Local / resolved)
  originalImageUrl?: string; // Full-resolution Firebase Storage bucket URL
  editedImageUrl?: string;   // Full-resolution Firebase Storage bucket URL
  originalThumbnail?: string; // High-quality preview thumbnail for cloud
  editedThumbnail?: string;   // High-quality preview thumbnail for cloud
  settings?: any;
  isSynced?: boolean;
  analysis?: string;
  isAnalyzing?: boolean;
  usedAnalysis?: boolean;
  finalPrompt?: string;
  systemInstruction?: string;
  mediaType?: 'image' | 'video';
  address?: string;
  tags?: string[];
}

export interface FavoritePrompt {
  id: string;
  name: string;
  prompt: string;
  systemInstruction?: string;
  systemPrompt?: string;
  domain?: string;
  domainLabel?: string;
  mediaType?: 'photo' | 'video';
  timestamp: number;
}

export interface Batch {
  id: string;
  timestamp: number;
  title: string;
  address?: string;
  imageIds: string[];
  thumbnails: string[]; // Array of strings (base64 edited thumbnails)
  tags?: string[];
  isSynced?: boolean;
  prompt?: string;
  systemInstruction?: string;
}

const MEMORY_KEY = 'rebe_memory';
const BATCHES_KEY = 'rebe_batches';
const FAVORITES_KEY = 'rebe_favorites';
const SYSTEM_INST_KEY = 'rebe_system_inst';
const MEMORY_UPDATE_EVENT = 'rebe_memory_updated';
const BATCHES_UPDATE_EVENT = 'rebe_batches_updated';
const FAVORITES_UPDATE_EVENT = 'rebe_favorites_updated';

// Helper to compress base64 images for Firestore / batch previews (skips non-image/video payloads)
export async function compressImage(base64: string, maxWidth = 720, quality = 0.8): Promise<string> {
  if (!base64 || base64.startsWith('data:video/') || base64.startsWith('blob:')) {
    return '';
  }
  if (typeof window === 'undefined') {
    return base64;
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = base64;
    img.onload = () => {
      const canvas = document.createElement('canvas');
      let width = img.naturalWidth || img.width;
      let height = img.naturalHeight || img.height;

      if (width > maxWidth) {
        height = Math.round((maxWidth / width) * height);
        width = maxWidth;
      }

      canvas.width = Math.max(1, width);
      canvas.height = Math.max(1, height);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve('');
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', quality)); 
    };
    img.onerror = () => resolve('');
  });
}

// Backoff flag when Firebase Storage bucket hasn't been initialized or rules block uploads
let storageUnavailableUntil = 0;

async function uploadFullMediaToBucket(
  userId: string,
  itemId: string,
  kind: 'original' | 'edited',
  source?: string
): Promise<string | undefined> {
  if (!source || typeof window === 'undefined') return undefined;
  if (source.startsWith('https://') || source.startsWith('http://')) {
    return source.slice(0, 2048);
  }
  if (!source.startsWith('data:')) return undefined;
  if (Date.now() < storageUnavailableUntil) return undefined;

  try {
    const blob = dataUrlToBlob(source);
    if (!blob || blob.size === 0) return undefined;
    const isVideo = blob.type.startsWith('video/');
    const ext = extensionFromMime(blob.type, isVideo ? '.mp4' : '.png');
    const objectPath = `users/${userId}/enhancements/${itemId}/${kind}${ext}`;
    const fileRef = storageRef(storage, objectPath);
    await uploadBytes(fileRef, blob, {
      contentType: blob.type || (isVideo ? 'video/mp4' : 'image/png'),
      cacheControl: 'public, max-age=31536000'
    });
    const url = await getDownloadURL(fileRef);
    return url.slice(0, 2048);
  } catch (err: any) {
    const code = String(err?.code || '');
    const msg = String(err?.message || err || '');
    if (
      code.includes('bucket-not-found') ||
      code.includes('unauthorized') ||
      code.includes('unauthenticated') ||
      code.includes('unknown') ||
      msg.includes('404') ||
      msg.includes('403')
    ) {
      storageUnavailableUntil = Date.now() + 5 * 60 * 1000;
      console.warn(
        'Firebase Storage bucket upload unavailable (falling back to Firestore thumbnails + local IndexedDB):',
        code || msg
      );
    } else {
      console.warn(`Storage upload failed for ${kind} (${itemId}):`, err);
    }
    return undefined;
  }
}

export const QUOTA_EXCEEDED_EVENT = 'rebe_quota_exceeded';
const QUOTA_CACHE_KEY = 'rebe_firestore_quota_exceeded';

export function isQuotaExceededError(error: unknown): boolean {
  if (!error) return false;
  const message = (error instanceof Error ? error.message : String(error)).toLowerCase();
  return (
    message.includes('quota exceeded') || 
    message.includes('quota limit exceeded') ||
    message.includes('resource-exhausted') ||
    message.includes('resource_exhausted') ||
    message.includes('free daily read units') ||
    message.includes('free tier database')
  );
}

export function isQuotaExceededCached(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = localStorage.getItem(QUOTA_CACHE_KEY);
    if (!raw) return false;
    const timestamp = parseInt(raw, 10);
    // Cache quota exceeded status for 30 minutes (or until user clicks Retry Sync)
    if (Date.now() - timestamp < 30 * 60 * 1000) {
      return true;
    }
    localStorage.removeItem(QUOTA_CACHE_KEY);
    return false;
  } catch {
    return false;
  }
}

export function setQuotaExceededCached(exceeded: boolean) {
  if (typeof window === 'undefined') return;
  try {
    if (exceeded) {
      localStorage.setItem(QUOTA_CACHE_KEY, Date.now().toString());
      window.dispatchEvent(new CustomEvent(QUOTA_EXCEEDED_EVENT));
    } else {
      localStorage.removeItem(QUOTA_CACHE_KEY);
    }
  } catch {}
}

export function notifyQuotaExceeded() {
  setQuotaExceededCached(true);
}

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const message = error instanceof Error ? error.message : String(error);
  const isQuota = isQuotaExceededError(error);

  if (isQuota) {
    notifyQuotaExceeded();
  }

  const errInfo = {
    error: message,
    isQuotaExceeded: isQuota,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  };
  
  if (isQuota) {
    console.warn('Firestore Quota Exceeded (falling back to local storage):', JSON.stringify(errInfo));
  } else {
    console.error('Firestore Error: ', JSON.stringify(errInfo));
  }
  
  throw new Error(JSON.stringify(errInfo));
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const cleaned: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        cleaned[k] = stripUndefined(v);
      }
    }
    return cleaned as T;
  }
  return value;
}

async function prepareForCloud(item: MemoryItem): Promise<MemoryItem> {
  const cloudItem: MemoryItem = {
    ...item,
    id: String(item.id || '').slice(0, 128),
    timestamp: typeof item.timestamp === 'number' ? item.timestamp : Date.now(),
    prompt: typeof item.prompt === 'string' ? item.prompt.slice(0, 10000) : ''
  };

  if (typeof cloudItem.originalImageUrl === 'string') {
    cloudItem.originalImageUrl = cloudItem.originalImageUrl.slice(0, 2048);
  }
  if (typeof cloudItem.editedImageUrl === 'string') {
    cloudItem.editedImageUrl = cloudItem.editedImageUrl.slice(0, 2048);
  }

  // Blaze-tier crisp preview thumbnails (720px @ 0.80 JPEG — ~50-100 KB, well within 1 MiB doc limit)
  const origSource = item.originalImage || item.originalThumbnail;
  const editSource = item.editedImage || item.editedThumbnail;

  if (origSource && !origSource.startsWith('data:video/')) {
    const compressed = await compressImage(origSource, 720, 0.8);
    if (compressed && compressed.length <= 420000) {
      cloudItem.originalThumbnail = compressed;
    } else if (origSource.startsWith('data:image/') && origSource.length <= 420000) {
      cloudItem.originalThumbnail = origSource;
    } else {
      delete cloudItem.originalThumbnail;
    }
  } else {
    delete cloudItem.originalThumbnail;
  }

  if (editSource && !editSource.startsWith('data:video/')) {
    const compressed = await compressImage(editSource, 720, 0.8);
    if (compressed && compressed.length <= 420000) {
      cloudItem.editedThumbnail = compressed;
    } else if (editSource.startsWith('data:image/') && editSource.length <= 420000) {
      cloudItem.editedThumbnail = editSource;
    } else {
      delete cloudItem.editedThumbnail;
    }
  } else {
    delete cloudItem.editedThumbnail;
  }

  // Remove full base64 from Firestore document (full-resolution files live in Firebase Storage + IndexedDB)
  delete cloudItem.originalImage;
  delete cloudItem.editedImage;

  return stripUndefined(cloudItem);
}

let memoryMutex = Promise.resolve();

export async function saveToMemory(item: MemoryItem) {
  let itemToSave = { ...item };

  // Always ensure crisp thumbnails exist for the local list view
  if (item.originalImage && !itemToSave.originalThumbnail && !item.originalImage.startsWith('data:video/')) {
    const thumb = await compressImage(item.originalImage, 720, 0.82);
    if (thumb) itemToSave.originalThumbnail = thumb;
  }
  if (item.editedImage && !itemToSave.editedThumbnail && !item.editedImage.startsWith('data:video/')) {
    const thumb = await compressImage(item.editedImage, 720, 0.82);
    if (thumb) itemToSave.editedThumbnail = thumb;
  }

  // Use a mutex to prevent race conditions on indexeddb get/set during concurrent batch processing
  await (memoryMutex = memoryMutex.then(async () => {
    // Store full images separately in local DB so we don't freeze the browser
    const imageDataKey = `image_data_${itemToSave.id}`;
    if (itemToSave.originalImage || itemToSave.editedImage) {
      // Merge with existing image data if present to avoid losing original when saving completed edited
      const existingImageData = await get<{originalImage?: string, editedImage?: string}>(imageDataKey);
      await set(imageDataKey, {
        originalImage: itemToSave.originalImage || existingImageData?.originalImage,
        editedImage: itemToSave.editedImage || existingImageData?.editedImage
      });
      // Remove base64 from main list to save extreme RAM usage
      delete itemToSave.originalImage;
      delete itemToSave.editedImage;
    }

    // Save to local storage (FAST - no network)
    const currentMemory = (await get<MemoryItem[]>(MEMORY_KEY)) || [];
    const existingIndex = currentMemory.findIndex(m => m.id === itemToSave.id);
    
    let updatedMemory: MemoryItem[];
    if (existingIndex !== -1) {
      updatedMemory = [...currentMemory];
      updatedMemory[existingIndex] = { ...updatedMemory[existingIndex], ...itemToSave };
    } else {
      updatedMemory = [itemToSave, ...currentMemory].slice(0, 100); // More history
    }
    
    await set(MEMORY_KEY, updatedMemory);
    
    // Notify local listeners
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(MEMORY_UPDATE_EVENT, { detail: updatedMemory }));
    }
  }).catch(e => console.error(e)));
}

export async function getMemory(): Promise<MemoryItem[]> {
  return (await get<MemoryItem[]>(MEMORY_KEY)) || [];
}

export async function getAllLocalImageDataEntries(): Promise<
  Array<{ id: string; originalImage?: string; editedImage?: string }>
> {
  if (typeof window === 'undefined') return [];
  try {
    const allKeys = await keys();
    const imageKeys = allKeys.filter(
      (k): k is string => typeof k === 'string' && k.startsWith('image_data_')
    );
    const results: Array<{ id: string; originalImage?: string; editedImage?: string }> = [];
    for (const key of imageKeys) {
      const data = await get<{ originalImage?: string; editedImage?: string }>(key);
      if (data && (data.editedImage || data.originalImage)) {
        results.push({
          id: key.replace(/^image_data_/, ''),
          originalImage: data.originalImage,
          editedImage: data.editedImage
        });
      }
    }
    return results;
  } catch (err) {
    console.warn('Failed to enumerate local IndexedDB image entries:', err);
    return [];
  }
}

export function subscribeToLocalMemory(callback: (items: MemoryItem[]) => void) {
  if (typeof window === 'undefined') return () => {};
  const handler = (e: any) => callback(e.detail);
  window.addEventListener(MEMORY_UPDATE_EVENT, handler);
  return () => window.removeEventListener(MEMORY_UPDATE_EVENT, handler);
}

export async function saveBatch(batch: Batch) {
  let batchToSave = stripUndefined({
    ...batch,
    id: String(batch.id || '').slice(0, 128),
    timestamp: typeof batch.timestamp === 'number' ? batch.timestamp : Date.now(),
    title: String(batch.title || 'Untitled Batch').slice(0, 200),
    imageIds: Array.isArray(batch.imageIds) ? batch.imageIds.slice(0, 500) : [],
    thumbnails: Array.isArray(batch.thumbnails) ? batch.thumbnails.slice(0, 50) : [],
    ...(typeof batch.address === 'string' ? { address: batch.address.slice(0, 500) } : {})
  });

  if (auth.currentUser && !isQuotaExceededCached()) {
    const path = `users/${auth.currentUser.uid}/batches`;
    try {
      await setDoc(doc(db, path, batchToSave.id), batchToSave);
      batchToSave.isSynced = true;
    } catch (error) {
      if (isQuotaExceededError(error)) {
        notifyQuotaExceeded();
      } else {
        console.warn("Firestore batch save failed:", error);
      }
    }
  }

  const currentBatches = (await get<Batch[]>(BATCHES_KEY)) || [];
  const existingIndex = currentBatches.findIndex(b => b.id === batchToSave.id);
  
  let updatedBatches: Batch[];
  if (existingIndex !== -1) {
    updatedBatches = [...currentBatches];
    updatedBatches[existingIndex] = { ...updatedBatches[existingIndex], ...batchToSave };
  } else {
    updatedBatches = [batchToSave, ...currentBatches].slice(0, 30);
  }
  
  await set(BATCHES_KEY, updatedBatches);
  
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(BATCHES_UPDATE_EVENT, { detail: updatedBatches }));
  }
}

export async function getBatches(): Promise<Batch[]> {
  return (await get<Batch[]>(BATCHES_KEY)) || [];
}

export async function getCloudBatches(userId: string): Promise<Batch[]> {
  const local = await getBatches();
  if (isQuotaExceededCached()) {
    return local;
  }
  const path = `users/${userId}/batches`;
  const q = query(collection(db, path), orderBy('timestamp', 'desc'), limit(30));
  try {
    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => doc.data() as Batch);
  } catch (error) {
    if (isQuotaExceededError(error)) {
      notifyQuotaExceeded();
      return local;
    }
    handleFirestoreError(error, OperationType.LIST, path);
    return local;
  }
}

export function subscribeToBatches(userId: string | null, callback: (items: Batch[]) => void, onError?: (error: any) => void) {
  if (typeof window === 'undefined') return () => {};
  
  let latestCloudBatches: Batch[] = [];
  const mergeAndEmit = (localList: Batch[], cloudList: Batch[]) => {
    const cloudMap = new Map(cloudList.map((b) => [b.id, b]));
    const merged: Batch[] = [];
    const seen = new Set<string>();

    for (const localBatch of localList) {
      const cloudMatch = cloudMap.get(localBatch.id);
      if (cloudMatch) {
        // Keep whichever copy has more completed items/thumbnails
        const preferLocal =
          (localBatch.imageIds?.length || 0) >= (cloudMatch.imageIds?.length || 0);
        merged.push(preferLocal ? { ...cloudMatch, ...localBatch } : { ...localBatch, ...cloudMatch });
      } else {
        merged.push(localBatch);
      }
      seen.add(localBatch.id);
    }

    for (const cloudBatch of cloudList) {
      if (!seen.has(cloudBatch.id)) {
        merged.push(cloudBatch);
      }
    }

    merged.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    callback(merged.slice(0, 50));
  };

  const localHandler = (e: any) => {
    const localList = Array.isArray(e.detail) ? (e.detail as Batch[]) : [];
    mergeAndEmit(localList, latestCloudBatches);
  };
  window.addEventListener(BATCHES_UPDATE_EVENT, localHandler);

  // Immediately emit local batches so sessions are never blank while Firestore connects
  getBatches().then((localList) => mergeAndEmit(localList, latestCloudBatches));

  let unsubscribeFirestore = () => {};
  if (userId && !isQuotaExceededCached()) {
    const path = `users/${userId}/batches`;
    const q = query(collection(db, path), orderBy('timestamp', 'desc'), limit(30));
    try {
      unsubscribeFirestore = onSnapshot(q, (snapshot) => {
        latestCloudBatches = snapshot.docs.map(doc => doc.data() as Batch);
        getBatches()
          .then((localList) => mergeAndEmit(localList, latestCloudBatches))
          .catch(() => callback(latestCloudBatches));
      }, (error) => {
        if (error.code === 'cancelled') return;
        if (isQuotaExceededError(error)) {
          notifyQuotaExceeded();
          getBatches().then(callback);
          if (onError) onError(error);
          return;
        }
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch (e: any) {
          if (onError) onError(e);
          console.warn("Batch subscription error:", e.message);
        }
      });
    } catch (err) {
      if (isQuotaExceededError(err)) {
        notifyQuotaExceeded();
        getBatches().then(callback);
      }
    }
  }

  return () => {
    window.removeEventListener(BATCHES_UPDATE_EVENT, localHandler);
    unsubscribeFirestore();
  };
}

export async function clearMemory() {
  await del(MEMORY_KEY);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(MEMORY_UPDATE_EVENT, { detail: [] }));
  }
  
  if (auth.currentUser && !isQuotaExceededCached()) {
    const path = `users/${auth.currentUser.uid}/enhancements`;
    try {
      const q = query(collection(db, path));
      const snapshot = await getDocs(q);
      const deletePromises = snapshot.docs.map(d => deleteDoc(d.ref));
      await Promise.all(deletePromises);
    } catch (error) {
      if (isQuotaExceededError(error)) {
        notifyQuotaExceeded();
      } else {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    }
  }
}

export async function getFullMemoryItem(id: string): Promise<MemoryItem | null> {
  const localMemory = await getMemory();
  const localItem = localMemory.find(m => m.id === id);
  
  if (localItem) {
    if (localItem.originalImage || localItem.editedImage) {
      return localItem; // Legacy inline image
    }
    // Try to get separate large local images first
    const localImageData = await get<{originalImage?: string, editedImage?: string}>(`image_data_${id}`);
    if (localImageData && (localImageData.originalImage || localImageData.editedImage)) {
      return { 
        ...localItem, 
        originalImage: localImageData.originalImage || localItem.originalImageUrl || localItem.originalThumbnail, 
        editedImage: localImageData.editedImage || localItem.editedImageUrl || localItem.editedThumbnail 
      };
    }
    if (localItem.originalImageUrl || localItem.editedImageUrl) {
      return {
        ...localItem,
        originalImage: localItem.originalImageUrl || localItem.originalThumbnail,
        editedImage: localItem.editedImageUrl || localItem.editedThumbnail
      };
    }
  }

  if (auth.currentUser && !isQuotaExceededCached()) {
    const path = `users/${auth.currentUser.uid}/enhancements/${id}`;
    try {
      const snap = await getDocFromServer(doc(db, path));
      if (snap.exists()) {
        const cloud = snap.data() as MemoryItem;
        return {
          ...cloud,
          originalImage: cloud.originalImage || cloud.originalImageUrl || cloud.originalThumbnail,
          editedImage: cloud.editedImage || cloud.editedImageUrl || cloud.editedThumbnail
        };
      }
    } catch (e) {
      if (isQuotaExceededError(e)) {
        notifyQuotaExceeded();
      }
      console.warn("Failed to fetch full item from cloud:", e);
    }
  }

  if (localItem) {
    return {
      ...localItem,
      originalImage: localItem.originalImage || localItem.originalImageUrl || localItem.originalThumbnail,
      editedImage: localItem.editedImage || localItem.editedImageUrl || localItem.editedThumbnail
    };
  }
  return null;
}

export async function getCloudMemory(userId: string): Promise<MemoryItem[]> {
  const local = await getMemory();
  if (isQuotaExceededCached()) {
    return local;
  }
  const path = `users/${userId}/enhancements`;
  const q = query(collection(db, path), orderBy('timestamp', 'desc'), limit(60));
  try {
    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => doc.data() as MemoryItem);
  } catch (error) {
    if (isQuotaExceededError(error)) {
      notifyQuotaExceeded();
      return local;
    }
    handleFirestoreError(error, OperationType.LIST, path);
    return local;
  }
}

export function subscribeToMemory(userId: string, callback: (items: MemoryItem[]) => void, onError?: (error: any) => void) {
  if (isQuotaExceededCached()) {
    getMemory().then(callback);
    return subscribeToLocalMemory(callback);
  }

  const path = `users/${userId}/enhancements`;
  const q = query(collection(db, path), orderBy('timestamp', 'desc'), limit(60));
  
  try {
    return onSnapshot(q, (snapshot) => {
      get<MemoryItem[]>(MEMORY_KEY).then(localMemory => {
        const cloudItems = snapshot.docs.map(doc => doc.data() as MemoryItem);
        const cloudIds = new Set(cloudItems.map(i => i.id));
        
        const localMemoryArray = localMemory || [];
        const localMemoryMap = new Map(localMemoryArray.map(item => [item.id, item]));
        
        // Combine cloud items with local-only items
        const enrichedCloudItems = cloudItems.map(cloudItem => {
           const localMatch = localMemoryMap.get(cloudItem.id);
           if (localMatch) {
              return {
                 ...cloudItem,
                 originalThumbnail: localMatch.originalThumbnail || cloudItem.originalThumbnail,
                 editedThumbnail: localMatch.editedThumbnail || cloudItem.editedThumbnail
              };
           }
           return cloudItem;
        });

        const localOnlyItems = localMemoryArray.filter(item => !cloudIds.has(item.id));
        
        // Merge and sort by timestamp
        const allItems = [...enrichedCloudItems, ...localOnlyItems].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        
        callback(allItems.slice(0, 100));
      }).catch(() => {
        const cloudItems = snapshot.docs.map(doc => doc.data() as MemoryItem);
        callback(cloudItems);
      });
    }, (error) => {
      // Ignore cancelled errors which are often just idle stream disconnects
      if (error.code === 'cancelled') return;
      
      if (isQuotaExceededError(error)) {
        notifyQuotaExceeded();
        getMemory().then(callback);
        if (onError) onError(error);
        return;
      }

      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        if (onError) onError(e);
      }
    });
  } catch (err) {
    if (isQuotaExceededError(err)) {
      notifyQuotaExceeded();
      getMemory().then(callback);
    }
    return subscribeToLocalMemory(callback);
  }
}

export async function syncLocalToFirestore(userId: string) {
  if (isQuotaExceededCached()) return;

  const localMemory = (await get<MemoryItem[]>(MEMORY_KEY)) || [];
  const path = `users/${userId}/enhancements`;
  let localUpdated = false;
  
  // Sync in batches to avoid overwhelming the connection
  for (let i = 0; i < localMemory.length; i++) {
    const item = localMemory[i];
    
    // SKIP if already synced or still pending
    if (item.isSynced || item.status === 'pending') continue;

    try {
      // Re-hydrate the full images for syncing
      let fullItemToSync = { ...item };
      const localImageData = await get<{originalImage?: string, editedImage?: string}>(`image_data_${item.id}`);
      if (localImageData) {
         fullItemToSync.originalImage = fullItemToSync.originalImage || localImageData.originalImage;
         fullItemToSync.editedImage = fullItemToSync.editedImage || localImageData.editedImage;
      }

      // Upload full-resolution original & edited media to Firebase Storage bucket (graceful fallback if unavailable)
      const [origUrl, editUrl] = await Promise.all([
        fullItemToSync.originalImageUrl
          ? Promise.resolve(fullItemToSync.originalImageUrl)
          : uploadFullMediaToBucket(userId, item.id, 'original', fullItemToSync.originalImage),
        fullItemToSync.editedImageUrl
          ? Promise.resolve(fullItemToSync.editedImageUrl)
          : uploadFullMediaToBucket(userId, item.id, 'edited', fullItemToSync.editedImage)
      ]);

      if (origUrl) {
        fullItemToSync.originalImageUrl = origUrl;
        localMemory[i].originalImageUrl = origUrl;
      }
      if (editUrl) {
        fullItemToSync.editedImageUrl = editUrl;
        localMemory[i].editedImageUrl = editUrl;
      }

      const cloudItem = await prepareForCloud(fullItemToSync);
      await setDoc(doc(db, path, item.id), cloudItem);

      // Update local memory sync status only after write succeeds
      localMemory[i].isSynced = true;
      localUpdated = true;
    } catch (e) {
      if (isQuotaExceededError(e)) {
        notifyQuotaExceeded();
        break;
      }
      console.warn("Failed to sync item:", item.id, e);
    }
  }

  if (localUpdated) {
    await set(MEMORY_KEY, localMemory);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(MEMORY_UPDATE_EVENT, { detail: localMemory }));
    }
  }
}

export async function saveFavoritePrompt(fav: FavoritePrompt) {
  const sanitizedFav = stripUndefined({
    ...fav,
    id: String(fav.id || '').slice(0, 128),
    name: String(fav.name || 'Saved Prompt').slice(0, 200),
    prompt: String(fav.prompt || '').slice(0, 10000),
    timestamp: typeof fav.timestamp === 'number' ? fav.timestamp : Date.now()
  });

  const current = (await get<FavoritePrompt[]>(FAVORITES_KEY)) || [];
  const updated = [sanitizedFav, ...current.filter(f => f.id !== sanitizedFav.id)];
  await set(FAVORITES_KEY, updated);
  
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(FAVORITES_UPDATE_EVENT, { detail: updated }));
  }

  if (auth.currentUser && !isQuotaExceededCached()) {
    const path = `users/${auth.currentUser.uid}/favorites`;
    try {
      await setDoc(doc(db, path, sanitizedFav.id), sanitizedFav);
    } catch (error) {
      if (isQuotaExceededError(error)) {
        notifyQuotaExceeded();
      } else {
        handleFirestoreError(error, OperationType.WRITE, `${path}/${sanitizedFav.id}`);
      }
    }
  }
}

export async function getFavoritePrompts(): Promise<FavoritePrompt[]> {
  return (await get<FavoritePrompt[]>(FAVORITES_KEY)) || [];
}

export async function deleteFavoritePrompt(id: string) {
  const current = (await get<FavoritePrompt[]>(FAVORITES_KEY)) || [];
  const updated = current.filter(f => f.id !== id);
  await set(FAVORITES_KEY, updated);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(FAVORITES_UPDATE_EVENT, { detail: updated }));
  }

  if (auth.currentUser && !isQuotaExceededCached()) {
    const path = `users/${auth.currentUser.uid}/favorites`;
    try {
      await deleteDoc(doc(db, path, id));
    } catch (error) {
      if (isQuotaExceededError(error)) {
        notifyQuotaExceeded();
      } else {
        handleFirestoreError(error, OperationType.DELETE, `${path}/${id}`);
      }
    }
  }
}

export async function getCloudFavorites(userId: string): Promise<FavoritePrompt[]> {
  const local = await getFavoritePrompts();
  if (isQuotaExceededCached()) {
    return local;
  }
  const path = `users/${userId}/favorites`;
  const q = query(collection(db, path), orderBy('timestamp', 'desc'));
  try {
    const snapshot = await getDocs(q);
    const cloudList = snapshot.docs.map(doc => doc.data() as FavoritePrompt);
    // Combine cloud and local
    const merged = [...cloudList];
    for (const l of local) {
      if (!merged.some(c => c.id === l.id)) {
        merged.push(l);
      }
    }
    return merged;
  } catch (error) {
    if (isQuotaExceededError(error)) {
      notifyQuotaExceeded();
      return local;
    }
    handleFirestoreError(error, OperationType.LIST, path);
    return local;
  }
}

export function subscribeToFavorites(callback: (items: FavoritePrompt[]) => void, onError?: (error: any) => void) {
  if (typeof window === 'undefined') return () => {};
  
  // Load initial local favorites
  getFavoritePrompts().then(callback);
  
  const handler = (e: any) => callback(e.detail);
  window.addEventListener(FAVORITES_UPDATE_EVENT, handler);

  let unsubscribeFirestore = () => {};
  if (auth.currentUser && !isQuotaExceededCached()) {
    const path = `users/${auth.currentUser.uid}/favorites`;
    const q = query(collection(db, path), orderBy('timestamp', 'desc'));
    try {
      unsubscribeFirestore = onSnapshot(q, (snapshot) => {
        const items = snapshot.docs.map(doc => doc.data() as FavoritePrompt);
        callback(items);
      }, (error) => {
        if (error.code === 'cancelled') return;
        if (isQuotaExceededError(error)) {
          notifyQuotaExceeded();
          getFavoritePrompts().then(callback);
          if (onError) onError(error);
          return;
        }
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch (e) {
          if (onError) onError(e);
        }
      });
    } catch (err) {
      if (isQuotaExceededError(err)) {
        notifyQuotaExceeded();
      }
    }
  }

  return () => {
    window.removeEventListener(FAVORITES_UPDATE_EVENT, handler);
    unsubscribeFirestore();
  };
}

export async function saveSystemInstruction(inst: string) {
  const safeInst = typeof inst === 'string' ? inst.slice(0, 10000) : '';
  await set(SYSTEM_INST_KEY, safeInst);
  if (auth.currentUser && !isQuotaExceededCached()) {
    const path = `users/${auth.currentUser.uid}/settings`;
    try {
      await setDoc(doc(db, path, 'system'), { instruction: safeInst });
    } catch (error) {
      if (isQuotaExceededError(error)) {
        notifyQuotaExceeded();
      } else {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    }
  }
}

export async function getSystemInstruction(): Promise<string | null> {
  const localInst = (await get<string>(SYSTEM_INST_KEY)) || null;
  if (localInst) return localInst;

  if (auth.currentUser && !isQuotaExceededCached()) {
    const path = `users/${auth.currentUser.uid}/settings`;
    try {
      const snap = await getDoc(doc(db, path, 'system'));
      if (snap.exists()) {
        const inst = (snap.data() as any).instruction;
        if (inst) await set(SYSTEM_INST_KEY, inst);
        return inst;
      }
    } catch (e) {
      if (isQuotaExceededError(e)) {
        notifyQuotaExceeded();
      }
      console.warn("Failed to fetch system instruction from cloud:", e);
    }
  }
  return null;
}
