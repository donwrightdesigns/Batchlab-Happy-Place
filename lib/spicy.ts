/**
 * SpicyAPI & Gemini Omni 1.1 Production Suite
 * Models:
 * - T2I: Alibaba Z-Image Spicy Pro, Qwen 2.1 Turbo
 * - I2I: OpenAI GPT 2.5 Sunburst Edit, Qwen 2.1 Turbo Edit
 * - Video: P-Video, MiniMax H3, Seeddance 2.5, WAN 3.0, Gemini Omni 1.1 Flash
 */

export interface VideoGenerationParams {
  prompt: string;
  base64Data?: string;
  mimeType?: string;
  model: 'pvid' | 'omni' | 'h3' | 'seed' | 'wan3' | string;
  aspectRatio?: '16:9' | '9:16' | '1:1' | '21:9' | 'auto';
  resolution?: '1K' | '2K' | '4K' | string;
  choreographySnippet?: string;
  referenceAnchorUrls?: string[];
  referenceAnchorBase64?: string;
  customApiKey?: string;
}

export interface SpicyImageParams {
  prompt: string;
  model: string;
  size?: string;
  resolution?: string;
  quality?: string;
  aspectRatio?: string;
  customApiKey?: string;
}

export interface SpicyImageEditParams {
  prompt: string;
  base64Data: string;
  mimeType?: string;
  model: string;
  size?: string;
  resolution?: string;
  aspectRatio?: string;
  quality?: string;
  referenceAnchorBase64?: string;
  referenceImagesBase64?: string[];
  swapMode?: boolean;
  swapOrderInstruction?: string;
  dressUpMode?: boolean;
  wardrobeOrderInstruction?: string;
  customApiKey?: string;
}

export const VIDEO_MODELS = {
  pvid: {
    id: 'pvid',
    name: 'P-Video Turbo Engine',
    engine: 'P-Video Fast Motion',
    badge: 'P-VID',
    description: 'Ultra-fast low-cost video rendering with high-speed turnaround',
    tag: 'Turbo Fast'
  },
  omni: {
    id: 'omni',
    name: 'Gemini Omni 1.2 Flash',
    engine: 'Google DeepMind Native Motion',
    badge: 'OMNI 1.2',
    description: 'First-party multimodal camera trajectories & physics',
    tag: 'Official Google'
  },
  h3: {
    id: 'h3',
    name: 'MiniMax Hailuo H3',
    engine: 'SpicyAPI Video Suite',
    badge: 'MINIMAX H3',
    description: 'Hyper-realistic material lighting & micro-reflections',
    tag: 'SpicyAPI'
  },
  seed: {
    id: 'seed',
    name: 'Seeddance 2.5',
    engine: 'SpicyAPI Video Suite',
    badge: 'SEED 2.5',
    description: 'Atmospheric volumetric lighting, foliage sway & fluid caustics',
    tag: 'SpicyAPI'
  },
  wan3: {
    id: 'wan3',
    name: 'WAN 3.0',
    engine: 'SpicyAPI Video Suite',
    badge: 'WAN 3.0',
    description: 'Ultra-wide architectural pans and structural geometric stability',
    tag: 'SpicyAPI'
  }
} as const;

export const STILL_MODELS = {
  // Text to Image
  'alibaba/z-image-spicy-pro/text-to-image': {
    id: 'alibaba/z-image-spicy-pro/text-to-image',
    name: 'Z-Image Spicy Pro',
    type: 't2i',
    badge: 'Z-IMAGE',
    provider: 'spicy'
  },
  'alibaba/qwen-image-2.1-turbo/text-to-image': {
    id: 'alibaba/qwen-image-2.1-turbo/text-to-image',
    name: 'QwenImage 2.1 Turbo',
    type: 't2i',
    badge: 'QWEN T2I',
    provider: 'spicy'
  },
  // Image to Image / Stills Edit
  'openai/gpt-image-2.6-sunburst/edit': {
    id: 'openai/gpt-image-2.6-sunburst/edit',
    name: 'GPT 2.6 Sunburst',
    type: 'i2i',
    badge: 'SUNBURST',
    provider: 'spicy'
  },
  'alibaba/qwen-image-2.1-turbo/edit': {
    id: 'alibaba/qwen-image-2.1-turbo/edit',
    name: 'Qwen 2.1 Turbo Edit',
    type: 'i2i',
    badge: 'QWEN EDIT',
    provider: 'spicy'
  },
  'bytedance/seedream-5.5/edit': {
    id: 'bytedance/seedream-5.5/edit',
    name: 'SeedDream 5.5 Edit (1K-2K)',
    type: 'i2i',
    badge: 'SEEDDREAM 5.5',
    provider: 'spicy'
  },
  'bytedance/seedream-5.5/text-to-image': {
    id: 'bytedance/seedream-5.5/text-to-image',
    name: 'SeedDream 5.5 (1K-2K T2I)',
    type: 't2i',
    badge: 'SEEDDREAM 5.5',
    provider: 'spicy'
  },
  'gemini-nano-banana-2.1': {
    id: 'gemini-nano-banana-2.1',
    name: 'Gemini Standard (Nano 2.1)',
    type: 'both',
    badge: 'NANO 2.1',
    provider: 'google'
  },
  'gemini-3.1-flash-lite-image': {
    id: 'gemini-3.1-flash-lite-image',
    name: 'Gemini Draft (Nano Lite)',
    type: 'both',
    badge: 'DRAFT',
    provider: 'google'
  }
} as const;

export function normalizeSpicyModelId(modelName: string): string {
  const map: Record<string, string> = {
    'bytedance/seedream-5.5-i2i-spicy': 'bytedance/seedream-5.5/edit',
    'seedream-5.5-edit': 'bytedance/seedream-5.5/edit',
    'bytedance/seedream-5.5-t2i-spicy': 'bytedance/seedream-5.5/text-to-image',
    'seedream-5.5-t2i': 'bytedance/seedream-5.5/text-to-image',
    'openai/gpt-image-2.6-sunburst-edit': 'openai/gpt-image-2.6-sunburst/edit',
    'openai/gpt-image-2.5-sunburst-edit': 'openai/gpt-image-2.5-sunburst/edit',
    'alibaba/z-image-spicy-pro-t2i': 'alibaba/z-image-spicy-pro/text-to-image',
    'qwenimage-2.1-turbo': 'alibaba/qwen-image-2.1-turbo/text-to-image',
    'minimax/minimax-h3-i2v-spicy': 'minimax/h3/image-to-video',
    'bytedance/seedance-2.5-i2v-spicy': 'bytedance/seedance-2.5/image-to-video',
    'bytedance/seedance-2.5-ref2v-spicy': 'bytedance/seedance-2.5/reference-to-video',
    'alibaba/wan-3.0-i2v-spicy': 'alibaba/wan-3.0-prime/image-to-video',
  };
  return map[modelName] || modelName;
}

export function isSpicyModel(modelName: string): boolean {
  return (
    modelName.startsWith('alibaba/') ||
    modelName.startsWith('openai/') ||
    modelName.startsWith('bytedance/') ||
    modelName.startsWith('minimax/') ||
    modelName.startsWith('spicyapi/') ||
    modelName.includes('spicy') ||
    modelName.includes('qwen') ||
    modelName.includes('sunburst') ||
    modelName.includes('seedream')
  );
}

export function isSpicyT2IModel(modelName: string): boolean {
  return (
    modelName === 'alibaba/z-image-spicy-pro/text-to-image' ||
    modelName === 'alibaba/z-image-spicy-pro-t2i' ||
    modelName === 'alibaba/qwen-image-2.1-turbo/text-to-image' ||
    modelName === 'alibaba/qwen-image-3-pro-t2i-spicy' ||
    modelName === 'qwenimage-2.1-turbo' ||
    modelName === 'bytedance/seedream-5.5/text-to-image' ||
    modelName === 'bytedance/seedream-5.5-t2i-spicy' ||
    modelName === 'seedream-5.5-t2i' ||
    (modelName.includes('seedream') && !modelName.includes('edit') && !modelName.includes('i2i'))
  );
}

export function isSpicyI2IModel(modelName: string): boolean {
  return (
    modelName === 'openai/gpt-image-2.6-sunburst/edit' ||
    modelName === 'openai/gpt-image-2.6-sunburst-edit' ||
    modelName === 'openai/gpt-image-2.6-flare-edit' ||
    modelName === 'openai/gpt-image-2.5-sunburst/edit' ||
    modelName === 'openai/gpt-image-2.5-sunburst-edit' ||
    modelName === 'openai/gpt-image-2.5-flare-edit' ||
    modelName === 'alibaba/qwen-image-2.1-turbo/edit' ||
    modelName === 'alibaba/wan-2.7-image-i2i-spicy' ||
    modelName === 'bytedance/seedream-5.5/edit' ||
    modelName === 'bytedance/seedream-5.5-i2i-spicy' ||
    modelName === 'seedream-5.5-edit' ||
    modelName.startsWith('spicyapi/') ||
    (modelName.includes('seedream') && (modelName.includes('edit') || modelName.includes('i2i')))
  );
}

/**
 * Resolves a SpicyAPI model ID into a valid image-to-image edit endpoint when editing photos.
 * Returns null if the model is strictly T2I-only (e.g., Z-Image).
 */
export function resolveSpicyEditModel(modelName: string): string | null {
  const normalized = normalizeSpicyModelId(modelName);
  if (isSpicyI2IModel(normalized)) return normalized;
  const lower = normalized.toLowerCase();
  if (lower.includes('seedream')) return 'bytedance/seedream-5.5/edit';
  if (lower.includes('qwen')) return 'alibaba/qwen-image-2.1-turbo/edit';
  if (lower.includes('sunburst') || lower.includes('gpt-image')) {
    return lower.includes('2.5')
      ? 'openai/gpt-image-2.5-sunburst/edit'
      : 'openai/gpt-image-2.6-sunburst/edit';
  }
  return null;
}

export interface ModelCapabilitySpec {
  id: string;
  name: string;
  provider: 'spicy' | 'google' | 'openai';
  type: 't2i' | 'i2i' | 'both' | 'video';
  supportedAspectRatios: string[];
  supportedSizes: string[];
  supportedResolutions?: string[];
  supportedDurations?: string[];
  defaultAspectRatio: string;
  defaultSize?: string;
  maxResolution?: string;
  supportsReferenceAnchor?: boolean;
  maxContextImages?: number;
}

export const MODEL_CAPABILITY_MATRIX: Record<string, ModelCapabilitySpec> = {
  // ByteDance SeedDream 5.5
  'bytedance/seedream-5.5/edit': {
    id: 'bytedance/seedream-5.5/edit',
    name: 'SeedDream 5.5 Edit',
    provider: 'spicy',
    type: 'i2i',
    supportedAspectRatios: ['1:1', '4:3', '3:4', '16:9', '9:16', '3:2', '2:3', '21:9'],
    supportedSizes: ['1024x1024', '1280x720', '720x1280', '1152x896', '896x1152', '2560x1440', '1440x2560'],
    supportedResolutions: ['1k', '1.5k', '2k'],
    defaultAspectRatio: '16:9',
    defaultSize: '2560x1440',
    maxResolution: '2K',
    supportsReferenceAnchor: true,
    maxContextImages: 9
  },
  'bytedance/seedream-5.5/text-to-image': {
    id: 'bytedance/seedream-5.5/text-to-image',
    name: 'SeedDream 5.5 T2I',
    provider: 'spicy',
    type: 't2i',
    supportedAspectRatios: ['1:1', '4:3', '3:4', '16:9', '9:16', '3:2', '2:3', '21:9'],
    supportedSizes: ['1024x1024', '1280x720', '720x1280', '2560x1440', '1440x2560'],
    supportedResolutions: ['1k', '1.5k', '2k'],
    defaultAspectRatio: '16:9',
    defaultSize: '2560x1440',
    maxResolution: '2K',
    supportsReferenceAnchor: false,
    maxContextImages: 0
  },
  'bytedance/seedream-5.5-t2i-spicy': {
    id: 'bytedance/seedream-5.5/text-to-image',
    name: 'SeedDream 5.5 T2I',
    provider: 'spicy',
    type: 't2i',
    supportedAspectRatios: ['1:1', '4:3', '3:4', '16:9', '9:16', '3:2', '2:3', '21:9'],
    supportedSizes: ['1024x1024', '1280x720', '720x1280', '2560x1440'],
    supportedResolutions: ['1k', '1.5k', '2k'],
    defaultAspectRatio: '16:9',
    defaultSize: '2560x1440',
    maxResolution: '2K',
    supportsReferenceAnchor: false,
    maxContextImages: 0
  },
  'bytedance/seedream-5.5-i2i-spicy': {
    id: 'bytedance/seedream-5.5/edit',
    name: 'SeedDream 5.5 Edit',
    provider: 'spicy',
    type: 'i2i',
    supportedAspectRatios: ['1:1', '4:3', '3:4', '16:9', '9:16', '3:2', '2:3', '21:9'],
    supportedSizes: ['1024x1024', '1280x720', '720x1280', '2560x1440'],
    supportedResolutions: ['1k', '1.5k', '2k'],
    defaultAspectRatio: '16:9',
    defaultSize: '2560x1440',
    maxResolution: '2K',
    supportsReferenceAnchor: true,
    maxContextImages: 9
  },

  // Alibaba Z-Image Spicy Pro
  'alibaba/z-image-spicy-pro/text-to-image': {
    id: 'alibaba/z-image-spicy-pro/text-to-image',
    name: 'Z-Image Spicy Pro',
    provider: 'spicy',
    type: 't2i',
    supportedAspectRatios: ['1:1', '16:9', '9:16', '4:3', '3:4'],
    supportedSizes: ['1024x1024', '1280x720', '720x1280', '1920x1080', '1080x1920', '2560x1440'],
    defaultAspectRatio: '16:9',
    defaultSize: '1920x1080',
    maxResolution: '2K',
    supportsReferenceAnchor: false,
    maxContextImages: 0
  },
  'alibaba/z-image-spicy-pro-t2i': {
    id: 'alibaba/z-image-spicy-pro/text-to-image',
    name: 'Z-Image Spicy Pro T2I',
    provider: 'spicy',
    type: 't2i',
    supportedAspectRatios: ['1:1', '16:9', '9:16', '4:3', '3:4'],
    supportedSizes: ['1024x1024', '1280x720', '720x1280', '1920x1080'],
    defaultAspectRatio: '16:9',
    defaultSize: '1920x1080',
    maxResolution: '2K',
    supportsReferenceAnchor: false,
    maxContextImages: 0
  },

  // Qwen 2.1 Turbo
  'alibaba/qwen-image-2.1-turbo/text-to-image': {
    id: 'alibaba/qwen-image-2.1-turbo/text-to-image',
    name: 'QwenImage 2.1 Turbo',
    provider: 'spicy',
    type: 't2i',
    supportedAspectRatios: ['1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '21:9', '4:5', '5:4'],
    supportedSizes: ['1024x1024', '1344x768', '768x1344', '1152x896', '896x1152'],
    supportedResolutions: ['1k', '1.5k', '2k'],
    defaultAspectRatio: '16:9',
    defaultSize: '1344x768',
    maxResolution: '2K',
    supportsReferenceAnchor: false,
    maxContextImages: 0
  },
  'alibaba/qwen-image-2.1-turbo/edit': {
    id: 'alibaba/qwen-image-2.1-turbo/edit',
    name: 'Qwen 2.1 Turbo Edit',
    provider: 'spicy',
    type: 'i2i',
    supportedAspectRatios: ['1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '21:9', '4:5', '5:4'],
    supportedSizes: ['1024x1024', '1344x768', '768x1344', '1152x896', '896x1152'],
    supportedResolutions: ['1k', '1.5k', '2k'],
    defaultAspectRatio: '16:9',
    defaultSize: '1344x768',
    maxResolution: '2K',
    supportsReferenceAnchor: true,
    maxContextImages: 4
  },

  // OpenAI GPT 2.6 & 2.5 Sunburst
  'openai/gpt-image-2.6-sunburst/edit': {
    id: 'openai/gpt-image-2.6-sunburst/edit',
    name: 'GPT 2.6 Sunburst Edit',
    provider: 'spicy',
    type: 'i2i',
    supportedAspectRatios: ['1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '21:9', '4:5', '5:4'],
    supportedSizes: ['1024x1024', '1536x1024', '1024x1536', '2560x1440', '3840x2160'],
    supportedResolutions: ['1k', '2k', '4k'],
    defaultAspectRatio: '16:9',
    defaultSize: '1536x1024',
    maxResolution: '4K',
    supportsReferenceAnchor: true,
    maxContextImages: 4
  },
  'openai/gpt-image-2.5-sunburst/edit': {
    id: 'openai/gpt-image-2.5-sunburst/edit',
    name: 'GPT 2.5 Sunburst Edit',
    provider: 'spicy',
    type: 'i2i',
    supportedAspectRatios: ['1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '21:9', '4:5', '5:4'],
    supportedSizes: ['1024x1024', '1536x1024', '1024x1536', '2560x1440', '3840x2160'],
    supportedResolutions: ['1k', '2k', '4k'],
    defaultAspectRatio: '16:9',
    defaultSize: '1536x1024',
    maxResolution: '4K',
    supportsReferenceAnchor: true,
    maxContextImages: 4
  },

  // MiniMax H3
  'minimax/h3/reference-to-video': {
    id: 'minimax/h3/reference-to-video',
    name: 'MiniMax Hailuo H3 Reference Video',
    provider: 'spicy',
    type: 'video',
    supportedAspectRatios: ['16:9', '9:16', '1:1'],
    supportedSizes: ['1280x720', '720x1280', '1080x1080'],
    supportedDurations: ['6s', '10s'],
    supportedResolutions: ['480p', '768p', '2k'],
    defaultAspectRatio: '16:9',
    maxResolution: '2k',
    supportsReferenceAnchor: true
  },
  'minimax/h3/image-to-video': {
    id: 'minimax/h3/image-to-video',
    name: 'MiniMax Hailuo H3 Motion',
    provider: 'spicy',
    type: 'video',
    supportedAspectRatios: ['16:9', '9:16', '1:1'],
    supportedSizes: ['1280x720', '720x1280', '1080x1080'],
    supportedDurations: ['6s', '10s'],
    supportedResolutions: ['480p', '768p', '2k'],
    defaultAspectRatio: '16:9',
    maxResolution: '2k',
    supportsReferenceAnchor: true
  },
  'minimax/minimax-h3-i2v-spicy': {
    id: 'minimax/h3/image-to-video',
    name: 'MiniMax Hailuo H3 Motion',
    provider: 'spicy',
    type: 'video',
    supportedAspectRatios: ['16:9', '9:16', '1:1'],
    supportedSizes: ['1280x720', '720x1280', '1080x1080'],
    supportedDurations: ['6s', '10s'],
    supportedResolutions: ['480p', '768p', '2k'],
    defaultAspectRatio: '16:9',
    maxResolution: '2k',
    supportsReferenceAnchor: true
  },
  'h3': {
    id: 'h3',
    name: 'MiniMax Hailuo H3 Motion',
    provider: 'spicy',
    type: 'video',
    supportedAspectRatios: ['16:9', '9:16', '1:1'],
    supportedSizes: ['1280x720', '720x1280', '1080x1080'],
    supportedDurations: ['6s', '10s'],
    supportedResolutions: ['480p', '768p', '2k'],
    defaultAspectRatio: '16:9',
    maxResolution: '2k',
    supportsReferenceAnchor: true
  },

  // Seeddance 2.5
  'bytedance/seedance-2.5/image-to-video': {
    id: 'bytedance/seedance-2.5/image-to-video',
    name: 'Seeddance 2.5 Video',
    provider: 'spicy',
    type: 'video',
    supportedAspectRatios: ['16:9', '9:16', '1:1', '4:3', '3:4'],
    supportedSizes: ['1280x720', '720x1280'],
    supportedDurations: ['4s', '6s', '8s', '10s'],
    supportedResolutions: ['480p', '720p', '1080p', '4k'],
    defaultAspectRatio: '16:9',
    maxResolution: '4k',
    supportsReferenceAnchor: true
  },
  'bytedance/seedance-2.5-i2v-spicy': {
    id: 'bytedance/seedance-2.5/image-to-video',
    name: 'Seeddance 2.5 Video',
    provider: 'spicy',
    type: 'video',
    supportedAspectRatios: ['16:9', '9:16', '1:1'],
    supportedSizes: ['1280x720', '720x1280'],
    supportedDurations: ['4s', '6s', '8s'],
    supportedResolutions: ['480p', '720p', '1080p', '4k'],
    defaultAspectRatio: '16:9',
    maxResolution: '4k',
    supportsReferenceAnchor: true
  },
  'seed': {
    id: 'seed',
    name: 'Seeddance 2.5 Video',
    provider: 'spicy',
    type: 'video',
    supportedAspectRatios: ['16:9', '9:16', '1:1'],
    supportedSizes: ['1280x720', '720x1280'],
    supportedDurations: ['4s', '6s', '8s'],
    supportedResolutions: ['480p', '720p', '1080p', '4k'],
    defaultAspectRatio: '16:9',
    maxResolution: '4k',
    supportsReferenceAnchor: true
  },

  // WAN 3.0
  'alibaba/wan-3.0-prime/image-to-video': {
    id: 'alibaba/wan-3.0-prime/image-to-video',
    name: 'WAN 3.0 Prime Video',
    provider: 'spicy',
    type: 'video',
    supportedAspectRatios: ['16:9', '9:16', '1:1'],
    supportedSizes: ['1280x720', '720x1280', '1080x1080'],
    supportedDurations: ['5s', '10s'],
    supportedResolutions: ['480p', '720p', '1080p'],
    defaultAspectRatio: '16:9',
    maxResolution: '1080p',
    supportsReferenceAnchor: true
  },
  'alibaba/wan-3.0-i2v-spicy': {
    id: 'alibaba/wan-3.0-prime/image-to-video',
    name: 'WAN 3.0 Architectural Video',
    provider: 'spicy',
    type: 'video',
    supportedAspectRatios: ['16:9', '9:16', '1:1'],
    supportedSizes: ['1280x720', '720x1280', '1080x1080'],
    supportedDurations: ['5s', '10s'],
    supportedResolutions: ['480p', '720p', '1080p'],
    defaultAspectRatio: '16:9',
    maxResolution: '1080p',
    supportsReferenceAnchor: true
  },
  'wan3': {
    id: 'wan3',
    name: 'WAN 3.0 Architectural Video',
    provider: 'spicy',
    type: 'video',
    supportedAspectRatios: ['16:9', '9:16', '1:1'],
    supportedSizes: ['1280x720', '720x1280', '1080x1080'],
    supportedDurations: ['5s', '10s'],
    supportedResolutions: ['480p', '720p', '1080p'],
    defaultAspectRatio: '16:9',
    maxResolution: '1080p',
    supportsReferenceAnchor: true
  },

  // Google Gemini Standard Nano 2.1 & Flash Lite
  'gemini-nano-banana-2.1': {
    id: 'gemini-nano-banana-2.1',
    name: 'Gemini Standard (Nano 2.1)',
    provider: 'google',
    type: 'both',
    supportedAspectRatios: ['auto', '1:1', '2:1', '2:3', '3:2', '3:4', '4:3', '9:16', '16:9', '21:9', '1:4', '4:1', '1:8', '8:1'],
    supportedSizes: ['1024x1024', '2048x2048', '3840x2160'],
    supportedResolutions: ['1K', '2K', '4K'],
    defaultAspectRatio: 'auto',
    maxResolution: '4K',
    supportsReferenceAnchor: true,
    maxContextImages: 14
  },
  'gemini-3.1-flash-lite-image': {
    id: 'gemini-3.1-flash-lite-image',
    name: 'Gemini Draft (Nano Lite)',
    provider: 'google',
    type: 'both',
    supportedAspectRatios: ['auto', '1:1', '2:3', '3:2', '3:4', '4:3', '9:16', '16:9', '21:9'],
    supportedSizes: ['1024x1024', '1536x1024', '1024x1536'],
    supportedResolutions: ['1K', '2K'],
    defaultAspectRatio: 'auto',
    maxResolution: '2K',
    supportsReferenceAnchor: true,
    maxContextImages: 10
  },
  'omni': {
    id: 'omni',
    name: 'Gemini Omni 1.1 Flash Video',
    provider: 'google',
    type: 'video',
    supportedAspectRatios: ['16:9', '9:16'],
    supportedSizes: ['1280x720', '720x1280'],
    supportedDurations: ['4s', '6s', '8s'],
    supportedResolutions: ['720p'],
    defaultAspectRatio: '16:9',
    maxResolution: '720p',
    supportsReferenceAnchor: true,
    maxContextImages: 2
  }
};

export function getModelCapabilities(modelId: string): ModelCapabilitySpec {
  const normalized = normalizeSpicyModelId(modelId);
  if (MODEL_CAPABILITY_MATRIX[normalized]) {
    return MODEL_CAPABILITY_MATRIX[normalized];
  }
  if (MODEL_CAPABILITY_MATRIX[modelId]) {
    return MODEL_CAPABILITY_MATRIX[modelId];
  }

  // Alias checks
  const lower = normalized.toLowerCase();
  if (lower.includes('seedream') || lower.includes('bdkd')) {
    return lower.includes('edit') || lower.includes('i2i')
      ? MODEL_CAPABILITY_MATRIX['bytedance/seedream-5.5/edit']
      : MODEL_CAPABILITY_MATRIX['bytedance/seedream-5.5/text-to-image'];
  }
  if (lower.includes('z-image')) {
    return MODEL_CAPABILITY_MATRIX['alibaba/z-image-spicy-pro/text-to-image'];
  }
  if (lower.includes('qwen')) {
    return lower.includes('edit')
      ? MODEL_CAPABILITY_MATRIX['alibaba/qwen-image-2.1-turbo/edit']
      : MODEL_CAPABILITY_MATRIX['alibaba/qwen-image-2.1-turbo/text-to-image'];
  }
  if (lower.includes('sunburst')) {
    return lower.includes('2.5')
      ? MODEL_CAPABILITY_MATRIX['openai/gpt-image-2.5-sunburst/edit']
      : MODEL_CAPABILITY_MATRIX['openai/gpt-image-2.6-sunburst/edit'];
  }
  if (lower.includes('lite')) {
    return MODEL_CAPABILITY_MATRIX['gemini-3.1-flash-lite-image'];
  }
  if (lower.includes('h3') || lower.includes('minimax')) {
    return MODEL_CAPABILITY_MATRIX['minimax/h3/image-to-video'];
  }
  if (lower.includes('seedance') || lower.includes('seed')) {
    return MODEL_CAPABILITY_MATRIX['bytedance/seedance-2.5/image-to-video'];
  }
  if (lower.includes('wan')) {
    return MODEL_CAPABILITY_MATRIX['alibaba/wan-3.0-prime/image-to-video'];
  }

  // Default to Gemini Nano 2.1
  return MODEL_CAPABILITY_MATRIX['gemini-nano-banana-2.1'];
}

