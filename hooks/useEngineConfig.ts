'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  ImageResolution,
  ProcessingTier,
  ThinkingLevel,
  OperationMode,
  MediaType,
  ImageModelOption,
  StudioDomain,
  DOMAIN_DEFAULTS,
  normalizeStudioDomain
} from '@/lib/gemini';
import {
  PromptInjectionsConfig,
  DEFAULT_PROMPT_INJECTIONS,
  loadPromptInjections,
  savePromptInjections
} from '@/lib/prompts';
import { getModelCapabilities, ModelCapabilitySpec } from '@/lib/spicy';

export type WorkspaceMode = 'photo' | 'swap' | 'dressup' | 'matrix' | 'video';

export function getIdentityKeyForDomain(
  domain: StudioDomain
): 'identityInterior' | 'identityExterior' | 'identityPortrait' | 'identityNone' {
  switch (domain) {
    case 'exterior':
      return 'identityExterior';
    case 'portrait':
      return 'identityPortrait';
    case 'none':
      return 'identityNone';
    case 'interior':
    default:
      return 'identityInterior';
  }
}

export function useEngineConfig() {
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('rebe_workspace_mode_v1');
      if (
        saved === 'photo' ||
        saved === 'swap' ||
        saved === 'dressup' ||
        saved === 'matrix' ||
        saved === 'video'
      ) {
        return saved;
      }
    }
    return 'photo';
  });

  const [promptInjections, setPromptInjections] = useState<PromptInjectionsConfig>(() =>
    loadPromptInjections()
  );

  const [studioDomain, setStudioDomain] = useState<StudioDomain>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('rebe_studio_domain_v1');
      if (saved) return normalizeStudioDomain(saved);
    }
    return 'none';
  });

  const [prompt, setPrompt] = useState<string>(() => {
    const dom =
      typeof window !== 'undefined' && localStorage.getItem('rebe_studio_domain_v1')
        ? normalizeStudioDomain(localStorage.getItem('rebe_studio_domain_v1') || undefined)
        : 'none';
    return DOMAIN_DEFAULTS[dom].prompt;
  });

  const [systemInstruction, setSystemInstruction] = useState<string>(() => {
    const injections = loadPromptInjections();
    const dom =
      typeof window !== 'undefined' && localStorage.getItem('rebe_studio_domain_v1')
        ? normalizeStudioDomain(localStorage.getItem('rebe_studio_domain_v1') || undefined)
        : 'none';
    return injections[getIdentityKeyForDomain(dom)];
  });

  const [resolution, setResolution] = useState<ImageResolution>('2K');
  const [aspectRatio, setAspectRatio] = useState<any>('auto');
  const [suffix, setSuffix] = useState('_enhanced');
  const [concurrencyLimit, setConcurrencyLimit] = useState(3);
  const [isBatchMode, setIsBatchMode] = useState(true);
  const [tier, setTier] = useState<ProcessingTier>('flex');
  const [thinkingLevel, setThinkingLevel] = useState<ThinkingLevel>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('rebe_thinking_level_v1');
      if (saved === 'minimal' || saved === 'medium' || saved === 'high') {
        return saved;
      }
    }
    return 'medium';
  });
  const [opMode, setOpMode] = useState<OperationMode>('edit');
  const [mediaType, setMediaType] = useState<MediaType>(() =>
    workspaceMode === 'video' ? 'video' : 'image'
  );
  const [imageModelOption, setImageModelOption] = useState<ImageModelOption>('flash');
  const [autoAnalyzeOnUpload, setAutoAnalyzeOnUpload] = useState(false);

  const [selectedModel, setSelectedModel] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('rebe_selected_model_v1');
      if (saved === 'gemini-3.1-flash-image' || saved === 'gemini-3.1-flash-image-preview') {
        return 'gemini-nano-banana-2.1';
      }
      return saved || 'openai/gpt-image-2.6-sunburst/edit';
    }
    return 'openai/gpt-image-2.6-sunburst/edit';
  });

  const [spicyApiKey, setSpicyApiKey] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return (localStorage.getItem('rebe_spicy_api_key_v1') || '').trim();
    }
    return '';
  });

  const [spicySize, setSpicySize] = useState<string>('2560x1440');
  const [spicyQuality, setSpicyQuality] = useState<string>('high');

  const handleSaveSpicyKey = useCallback((key: string) => {
    const clean = key.trim();
    setSpicyApiKey(clean);
    try {
      localStorage.setItem('rebe_spicy_api_key_v1', clean);
    } catch (e) {
      console.warn('Failed to save SpicyAPI key to localStorage:', e);
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('rebe_selected_model_v1', selectedModel);
    } catch {}
  }, [selectedModel]);

  useEffect(() => {
    try {
      localStorage.setItem('rebe_thinking_level_v1', thinkingLevel);
    } catch {}
  }, [thinkingLevel]);

  useEffect(() => {
    try {
      localStorage.setItem('rebe_workspace_mode_v1', workspaceMode);
    } catch {}
  }, [workspaceMode]);

  useEffect(() => {
    try {
      localStorage.setItem('rebe_studio_domain_v1', studioDomain);
    } catch {}
  }, [studioDomain]);

  useEffect(() => {
    savePromptInjections(promptInjections);
  }, [promptInjections]);

  const updatePromptInjection = useCallback(
    (key: keyof PromptInjectionsConfig, value: string) => {
      setPromptInjections((prev) => ({ ...prev, [key]: value }));
      if (key === getIdentityKeyForDomain(studioDomain)) {
        setSystemInstruction(value);
      }
    },
    [studioDomain]
  );

  const resetPromptInjection = useCallback(
    (key: keyof PromptInjectionsConfig) => {
      const def = DEFAULT_PROMPT_INJECTIONS[key];
      setPromptInjections((prev) => ({ ...prev, [key]: def }));
      if (key === getIdentityKeyForDomain(studioDomain)) {
        setSystemInstruction(def);
      }
    },
    [studioDomain]
  );

  const resetAllPromptInjections = useCallback(() => {
    const fresh = { ...DEFAULT_PROMPT_INJECTIONS };
    setPromptInjections(fresh);
    setSystemInstruction(fresh[getIdentityKeyForDomain(studioDomain)]);
  }, [studioDomain]);

  const switchWorkspaceMode = useCallback(
    (mode: WorkspaceMode) => {
      setWorkspaceMode(mode);
      if (mode === 'video') {
        setMediaType('video');
        setOpMode('edit');
      } else if (mode === 'swap' || mode === 'dressup' || mode === 'matrix') {
        setMediaType('image');
        setOpMode('edit');
      } else {
        setMediaType('image');
      }
    },
    []
  );

  const handleSwitchDomain = useCallback(
    (rawDomain: StudioDomain | string) => {
      const newDomain = normalizeStudioDomain(rawDomain);
      setStudioDomain(newDomain);
      const defaults = DOMAIN_DEFAULTS[newDomain];
      const identityKey = getIdentityKeyForDomain(newDomain);
      setSystemInstruction(promptInjections[identityKey]);

      const defaultPromptSet = new Set<string>([
        '',
        DOMAIN_DEFAULTS.interior.prompt,
        DOMAIN_DEFAULTS.exterior.prompt,
        DOMAIN_DEFAULTS.portrait.prompt,
        DOMAIN_DEFAULTS.none.prompt
      ]);
      setPrompt((prev) => (defaultPromptSet.has(prev.trim()) ? defaults.prompt : prev));
    },
    [promptInjections]
  );

  const cycleResolution = useCallback(() => {
    const resMap: Record<ImageResolution, ImageResolution> = {
      '1K': '2K',
      '2K': '4K',
      '4K': '1K'
    };
    setResolution((prev) => resMap[prev] || '2K');
  }, []);

  const activeModelCapabilities: ModelCapabilitySpec = useMemo(
    () => getModelCapabilities(selectedModel),
    [selectedModel]
  );

  const maxContextImages = activeModelCapabilities.maxContextImages ?? 10;

  return {
    workspaceMode,
    setWorkspaceMode: switchWorkspaceMode,
    studioDomain,
    setStudioDomain,
    handleSwitchDomain,
    prompt,
    setPrompt,
    systemInstruction,
    setSystemInstruction,
    promptInjections,
    updatePromptInjection,
    resetPromptInjection,
    resetAllPromptInjections,
    resolution,
    setResolution,
    cycleResolution,
    aspectRatio,
    setAspectRatio,
    suffix,
    setSuffix,
    concurrencyLimit,
    setConcurrencyLimit,
    isBatchMode,
    setIsBatchMode,
    tier,
    setTier,
    thinkingLevel,
    setThinkingLevel,
    opMode,
    setOpMode,
    mediaType,
    setMediaType,
    imageModelOption,
    setImageModelOption,
    autoAnalyzeOnUpload,
    setAutoAnalyzeOnUpload,
    selectedModel,
    setSelectedModel,
    spicyApiKey,
    setSpicyApiKey,
    handleSaveSpicyKey,
    spicySize,
    setSpicySize,
    spicyQuality,
    setSpicyQuality,
    activeModelCapabilities,
    maxContextImages
  };
}
