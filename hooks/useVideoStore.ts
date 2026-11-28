'use client';

import { useState } from 'react';
import { VideoModel, VeoOption } from '@/lib/gemini';

export function useVideoStore() {
  const [videoModel, setVideoModel] = useState<VideoModel>('pvid');
  const [veoOption, setVeoOption] = useState<VeoOption>('pvid');
  const [choreography, setChoreography] = useState<string>('');
  const [videoDuration, setVideoDuration] = useState<'4s' | '6s' | '8s'>('6s');

  return {
    videoModel,
    setVideoModel,
    veoOption,
    setVeoOption,
    choreography,
    setChoreography,
    videoDuration,
    setVideoDuration
  };
}
