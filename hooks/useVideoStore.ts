'use client';

import { useState, useCallback } from 'react';
import { VideoModel, VeoOption } from '@/lib/gemini';
import { getModelCapabilities } from '@/lib/spicy';

export function useVideoStore() {
  const [videoModel, setVideoModelRaw] = useState<VideoModel>('pvid');
  const [veoOption, setVeoOption] = useState<VeoOption>('pvid');
  const [choreography, setChoreography] = useState<string>('');
  const [videoDuration, setVideoDuration] = useState<string>('5s');
  const [videoResolution, setVideoResolution] = useState<string>('768p');
  const [videoGenerateAudio, setVideoGenerateAudio] = useState<boolean>(true);
  const [videoEnableThinking, setVideoEnableThinking] = useState<boolean>(false);
  const [videoEnablePromptExpansion, setVideoEnablePromptExpansion] = useState<boolean>(false);
  const [videoGenerationMode, setVideoGenerationMode] = useState<'cost' | 'speed' | 'quality'>('speed');
  const [videoSeed, setVideoSeed] = useState<number | null>(null);

  const setVideoModel = useCallback(
    (nextModel: VideoModel) => {
      setVideoModelRaw(nextModel);
      const spec = getModelCapabilities(nextModel);

      // Snap resolution into the new model's valid video resolutions
      if (spec.supportedResolutions && spec.supportedResolutions.length > 0) {
        setVideoResolution((prevRes) => {
          const normalized = prevRes.toLowerCase();
          if (spec.supportedResolutions!.includes(normalized)) return normalized;
          if (spec.supportedResolutions!.includes('720p')) return '720p';
          return spec.defaultResolution || spec.supportedResolutions![0];
        });
      }

      // Snap duration into [minDurationSec, maxDurationSec] (preserving 'auto' only when supported)
      setVideoDuration((prevDur) => {
        if (prevDur === 'auto') {
          return spec.supportsAutoDuration ? 'auto' : spec.defaultDuration || '5s';
        }
        const parsed = parseInt(prevDur.replace(/[^\d]/g, ''), 10);
        const minSec = spec.minDurationSec ?? 2;
        const maxSec = spec.maxDurationSec ?? 30;
        if (Number.isNaN(parsed)) {
          return spec.defaultDuration || `${minSec}s`;
        }
        const clamped = Math.max(minSec, Math.min(maxSec, parsed));
        return `${clamped}s`;
      });
    },
    []
  );

  return {
    videoModel,
    setVideoModel,
    veoOption,
    setVeoOption,
    choreography,
    setChoreography,
    videoDuration,
    setVideoDuration,
    videoResolution,
    setVideoResolution,
    videoGenerateAudio,
    setVideoGenerateAudio,
    videoEnableThinking,
    setVideoEnableThinking,
    videoEnablePromptExpansion,
    setVideoEnablePromptExpansion,
    videoGenerationMode,
    setVideoGenerationMode,
    videoSeed,
    setVideoSeed
  };
}
