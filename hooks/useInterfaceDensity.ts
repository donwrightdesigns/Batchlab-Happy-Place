'use client';

import { useCallback, useEffect, useState } from 'react';

export type InterfaceDensity = 'comfortable' | 'compact';

const STORAGE_KEY = 'batchlab_interface_density_v1';
const DEFAULT_DENSITY: InterfaceDensity = 'comfortable';

function isDensity(value: unknown): value is InterfaceDensity {
  return value === 'comfortable' || value === 'compact';
}

function readStored(): InterfaceDensity {
  if (typeof window === 'undefined') return DEFAULT_DENSITY;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return isDensity(raw) ? raw : DEFAULT_DENSITY;
  } catch {
    // Private mode or blocked storage: fall back rather than fail to render.
    return DEFAULT_DENSITY;
  }
}

/**
 * User-chosen interface density, written to <html data-density> so the CSS in
 * globals.css can retune every media grid and the control rail at once.
 *
 * Kept out of useEngineConfig on purpose: this is a view preference, not an
 * engine setting, and nothing in the generation pipeline should read it.
 */
export function useInterfaceDensity() {
  // Lazy initializer rather than a mount effect: Dashboard is loaded with
  // ssr: false, so there is no server HTML to mismatch, and reading here avoids
  // the extra render a setState-in-effect would cause. This matches how
  // useEngineConfig already restores its persisted settings.
  const [density, setDensity] = useState<InterfaceDensity>(readStored);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.setAttribute('data-density', density);
  }, [density]);

  const updateDensity = useCallback((next: InterfaceDensity) => {
    setDensity(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Preference simply will not persist; the session still honours it.
    }
  }, []);

  const toggleDensity = useCallback(() => {
    setDensity((prev) => {
      const next: InterfaceDensity = prev === 'comfortable' ? 'compact' : 'comfortable';
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
      } catch {
        /* not persisted */
      }
      return next;
    });
  }, []);

  return { density, setDensity: updateDensity, toggleDensity };
}
