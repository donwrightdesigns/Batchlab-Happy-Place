'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  getMemory,
  MemoryItem,
  subscribeToMemory,
  subscribeToLocalMemory,
  syncLocalToFirestore,
  FavoritePrompt,
  Batch,
  subscribeToBatches,
  subscribeToFavorites,
  isQuotaExceededCached,
  setQuotaExceededCached,
  QUOTA_EXCEEDED_EVENT,
  getSystemInstruction
} from '@/lib/memory';
import {
  auth,
  onAuthStateChanged,
  User,
  signInWithPopup,
  googleProvider,
  GoogleAuthProvider,
  signOut
} from '@/firebase';
import { setDriveToken, getDriveToken } from '@/lib/drive';

export interface NetworkLogEntry {
  id: string;
  type: string;
  status: 'pending' | 'success' | 'error';
  timestamp: number;
  message: string;
}

export function useUserSync(onRestoreSystemInstruction?: (inst: string) => void) {
  const [user, setUser] = useState<User | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [isQuotaExceeded, setIsQuotaExceeded] = useState<boolean>(() =>
    isQuotaExceededCached()
  );
  const [isRetryingSync, setIsRetryingSync] = useState(false);
  const [showQuotaBanner, setShowQuotaBanner] = useState(true);
  const [hasDismissedQuotaBanner, setHasDismissedQuotaBanner] = useState(false);
  const [memory, setMemory] = useState<MemoryItem[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [favorites, setFavorites] = useState<FavoritePrompt[]>([]);
  const [isDriveLinked, setIsDriveLinked] = useState(false);
  const [networkLog, setNetworkLog] = useState<NetworkLogEntry[]>([]);

  const syncTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const onRestoreSysRef = useRef(onRestoreSystemInstruction);
  const hasDismissedBannerRef = useRef(hasDismissedQuotaBanner);
  useEffect(() => {
    onRestoreSysRef.current = onRestoreSystemInstruction;
  }, [onRestoreSystemInstruction]);
  useEffect(() => {
    hasDismissedBannerRef.current = hasDismissedQuotaBanner;
  }, [hasDismissedQuotaBanner]);

  useEffect(() => {
    setIsDriveLinked(!!getDriveToken());
  }, []);

  useEffect(() => {
    const handleQuota = () => {
      setIsQuotaExceeded(true);
      if (!hasDismissedBannerRef.current) setShowQuotaBanner(true);
    };
    window.addEventListener(QUOTA_EXCEEDED_EVENT, handleQuota);
    return () => window.removeEventListener(QUOTA_EXCEEDED_EVENT, handleQuota);
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setIsAuthLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const addNetworkLog = useCallback(
    (
      type: string,
      message: string,
      status: 'pending' | 'success' | 'error' = 'pending'
    ) => {
      const id = crypto.randomUUID();
      setNetworkLog((prev) =>
        [{ id, type, status, message, timestamp: Date.now() }, ...prev].slice(0, 50)
      );
      return id;
    },
    []
  );

  const updateNetworkLog = useCallback(
    (id: string, status: 'success' | 'error', message?: string) => {
      setNetworkLog((prev) =>
        prev.map((log) =>
          log.id === id ? { ...log, status, message: message || log.message } : log
        )
      );
    },
    []
  );

  const debouncedSync = useCallback(
    (userId: string) => {
      if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
      syncTimeoutRef.current = setTimeout(() => {
        if (isQuotaExceeded) return;

        const syncId = addNetworkLog('Database Sync', 'Syncing local records...');
        syncLocalToFirestore(userId)
          .then(() => {
            updateNetworkLog(syncId, 'success', 'Synced to Cloud.');
          })
          .catch((e) => {
            updateNetworkLog(syncId, 'error', `Sync failed: ${e.message}`);
            if (
              e.message.toLowerCase().includes('quota') ||
              e.message.toLowerCase().includes('resource-exhausted')
            ) {
              setIsQuotaExceeded(true);
              if (!hasDismissedBannerRef.current) setShowQuotaBanner(true);
            }
          });
      }, 2500);
    },
    [isQuotaExceeded, addNetworkLog, updateNetworkLog]
  );

  const userId = user?.uid || null;

  useEffect(() => {
    let unsubscribeMemory = () => {};
    let unsubscribeBatches = () => {};
    const unsubscribeFavorites = subscribeToFavorites(setFavorites);

    // Always hydrate local IndexedDB immediately with 0 network reads
    getMemory().then(setMemory);

    if (userId) {
      getSystemInstruction().then((inst) => {
        if (inst && onRestoreSysRef.current) {
          onRestoreSysRef.current(inst);
        }
      });

      if (!isQuotaExceeded) {
        debouncedSync(userId);

        import('@/lib/memory').then((m) => {
          m.getCloudFavorites(userId)
            .then(setFavorites)
            .catch((e) => {
              if (
                e.message.toLowerCase().includes('quota') ||
                e.message.toLowerCase().includes('resource-exhausted')
              ) {
                setIsQuotaExceeded(true);
                if (!hasDismissedBannerRef.current) setShowQuotaBanner(true);
              }
            });
        });

        unsubscribeBatches = subscribeToBatches(
          userId,
          (items) => {
            setBatches(items);
          },
          (e) => {
            if (
              e.message.toLowerCase().includes('quota') ||
              e.message.toLowerCase().includes('resource-exhausted')
            ) {
              setIsQuotaExceeded(true);
              if (!hasDismissedBannerRef.current) setShowQuotaBanner(true);
            }
          }
        );

        unsubscribeMemory = subscribeToMemory(
          userId,
          (items) => {
            setMemory(items);
          },
          (e) => {
            if (
              e.message.toLowerCase().includes('quota') ||
              e.message.toLowerCase().includes('resource-exhausted')
            ) {
              setIsQuotaExceeded(true);
              if (!hasDismissedBannerRef.current) setShowQuotaBanner(true);
            }
          }
        );
      } else {
        unsubscribeBatches = subscribeToBatches(null, setBatches);
        unsubscribeMemory = subscribeToLocalMemory(setMemory);
      }
    } else {
      unsubscribeBatches = subscribeToBatches(null, setBatches);
      unsubscribeMemory = subscribeToLocalMemory(setMemory);
    }

    return () => {
      unsubscribeMemory();
      unsubscribeBatches();
      unsubscribeFavorites();
      if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
    };
  }, [userId, isQuotaExceeded, isRetryingSync, debouncedSync]);

  const handleRetrySync = useCallback(() => {
    setIsRetryingSync(true);
    setQuotaExceededCached(false);
    setIsQuotaExceeded(false);
    setHasDismissedQuotaBanner(false);
    setShowQuotaBanner(true);
    setTimeout(() => {
      setIsRetryingSync(false);
    }, 100);
  }, []);

  const handleLogin = useCallback(async () => {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (credential?.accessToken) {
        setDriveToken(credential.accessToken);
        setIsDriveLinked(true);
      }
    } catch (error) {
      console.error('Login failed:', error);
    }
  }, []);

  const handleLogout = useCallback(async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error('Logout failed:', error);
    }
  }, []);

  const handleSetShowQuotaBanner = useCallback((val: boolean) => {
    setShowQuotaBanner(val);
    if (val === false) setHasDismissedQuotaBanner(true);
  }, []);

  return {
    user,
    setUser,
    isAuthLoading,
    isQuotaExceeded,
    setIsQuotaExceeded,
    showQuotaBanner,
    setShowQuotaBanner: handleSetShowQuotaBanner,
    handleRetrySync,
    handleLogin,
    handleLogout,
    memory,
    setMemory,
    batches,
    setBatches,
    favorites,
    setFavorites,
    isDriveLinked,
    networkLog,
    setNetworkLog,
    addNetworkLog,
    updateNetworkLog,
    debouncedSync
  };
}
