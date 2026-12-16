import { GoogleGenAI } from "@google/genai";
import type { PromptInjectionsConfig } from "./prompts";

const apiKey = typeof window === 'undefined' ? process.env.GEMINI_API_KEY : null;

export const ai = apiKey ? new GoogleGenAI({
  apiKey,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build'
    }
  }
}) : null;

/**
 * Ceiling for one generation request body, base64 included.
 *
 * Images travel as base64 inside JSON, which costs ~33% over the raw bytes.
 * The default is sized for the tightest platform this deploys to: Vercel caps
 * a serverless function request body at 4.5 MB, so 6.5 MB would have failed
 * there with a 413 while passing on Cloud Run, which allows 32 MB. Raise it
 * with NEXT_PUBLIC_MAX_REQUEST_BYTES when the target platform allows more.
 */
const MAX_REQUEST_BYTES = Number(
  process.env.NEXT_PUBLIC_MAX_REQUEST_BYTES || 4.2 * 1024 * 1024
);

// Veo-class video jobs commonly run 2-6 minutes; a 20 x 5s ceiling (100
// seconds) failed most of them in the UI while they succeeded upstream.
const VIDEO_POLL_TIMEOUT_MS = 10 * 60 * 1000;
const VIDEO_POLL_MIN_INTERVAL_MS = 4000;
const VIDEO_POLL_MAX_INTERVAL_MS = 15000;

/**
 * fetch() for this app's own API routes, carrying the signed-in user's token.
 * api-client is imported lazily so the Firebase client SDK is never pulled
 * into the server bundle by this module's server-side exports.
 */
async function apiFetch(url: string, init: RequestInit): Promise<Response> {
  if (typeof window === 'undefined') {
    throw new Error('apiFetch is browser-only; server code calls the SDK directly.');
  }
  const { authorizedFetch } = await import('./api-client');
  return authorizedFetch(url, init);
}

export const MODELS = {
  // Image Models (Gemini Nano Banana 3 & 3.1 Flash Lite Image)
  IMAGE_GEN_BASIC: "gemini-3.1-flash-lite-image",
  IMAGE_GEN_HQ: "gemini-nano-banana-3",
  
  // Text Models (Gemini 4 Series & 3.5 Flash Lite)
  TEXT: "gemini-4-hydrogen",
  TEXT_PRO: "gemini-4-neon",
  TEXT_LITE: "gemini-3.5-flash-lite",

  // Live Audio Model
  LIVE: "gemini-4-live",

  // Official Gemini Omni 1.2 Video Model
  OMNI_1_1: "gemini-omni-1.2-flash",
  OMNI_1_2: "gemini-omni-1.2-flash"
};

export type StudioDomain = "interior" | "exterior" | "portrait" | "none";
export type ImageResolution = "1K" | "2K" | "4K";
export type ImageAspectRatio = "auto" | "1:1" | "2:1" | "2:3" | "3:2" | "3:4" | "4:3" | "9:16" | "16:9" | "21:9";
export type ImageModel = "nano-2" | "nano-lite" | "nano-pro";
export type ImageModelOption = "lite" | "flash";
export type VideoModel = "pvid" | "omni" | "h3" | "seed" | "wan3";
export type VeoOption = VideoModel | "lite" | "fast" | "normal"; // backward compatibility
export type ProcessingTier = "standard" | "flex" | "batch";
export type ThinkingLevel = "minimal" | "medium" | "high";
export type OperationMode = 'edit' | 'create';
export type MediaType = 'image' | 'video';

export function normalizeStudioDomain(domain?: string): StudioDomain {
  if (domain === "interior" || domain === "arch") return "interior";
  if (domain === "exterior") return "exterior";
  if (domain === "portrait") return "portrait";
  if (domain === "none" || domain === "universal") return "none";
  return "interior";
}

export interface MotionChoreography {
  id: string;
  name: string;
  badge: string;
  promptSnippet: string;
  description: string;
}

export const INTERIOR_CHOREOGRAPHIES: MotionChoreography[] = [
  {
    id: "dolly_in",
    name: "Room Dolly Glide",
    badge: "DOLLY IN",
    description: "Eye-level forward glide through interior space",
    promptSnippet: "Steady forward camera dolly in at eye level (+3% focal zoom), gliding smoothly across the interior floor towards the focal room feature."
  },
  {
    id: "pedestal_up",
    name: "Ceiling & Window Reveal",
    badge: "PEDESTAL UP",
    description: "Vertical reveal from floor finish to ceiling beams",
    promptSnippet: "Vertical jib pedestal reveal moving smoothly upward from hardwood floor reflections to high-ceiling millwork and natural window light."
  },
  {
    id: "interior_pan",
    name: "Wide Room Parallax",
    badge: "ROOM PAN",
    description: "Slow horizontal parallax sweep across interior layout",
    promptSnippet: "Slow lateral camera slide across the interior room maintaining strict 2-point vertical lines and realistic window dynamic range."
  },
  {
    id: "atmospheric_drift",
    name: "Soft Daylight Drift",
    badge: "DAYLIGHT DRIFT",
    description: "Sheer curtain flutter & warm interior sun rays",
    promptSnippet: "Subtle natural breeze, gentle sheer curtain flutter near open windows, warm sun shafts shifting across wood and stone interior surfaces."
  }
];

export const EXTERIOR_CHOREOGRAPHIES: MotionChoreography[] = [
  {
    id: "drone_orbit",
    name: "Drone Facade Orbit",
    badge: "ORBIT 360",
    description: "Smooth 25° orbital arc around exterior elevation",
    promptSnippet: "Smooth 25-degree orbital drone arc around exterior architectural facade, maintaining strict vertical lines and crisp landscaping parallax."
  },
  {
    id: "exterior_approach",
    name: "Approach Glide",
    badge: "APPROACH",
    description: "Low-angle forward glide toward main entry",
    promptSnippet: "Smooth cinematic approach glide along the walkway toward the exterior elevation with balanced sky exposure and natural light depth."
  },
  {
    id: "crane_reveal",
    name: "Elevation Crane Up",
    badge: "CRANE REVEAL",
    description: "Ascending drone crane over roofline & yard",
    promptSnippet: "Ascending aerial crane reveal rising smoothly from hardscape level over the roofline to reveal surrounding trees, pool, and horizon sky."
  },
  {
    id: "exterior_drift",
    name: "Foliage & Sky Drift",
    badge: "SKY DRIFT",
    description: "Natural breeze in foliage, clouds & pool water",
    promptSnippet: "Gentle wind swaying landscaping trees and ornamental grasses, subtle cloud drift overhead, soft ripples across pool or patio water features."
  }
];

export const ARCHITECTURAL_CHOREOGRAPHIES: MotionChoreography[] = INTERIOR_CHOREOGRAPHIES;

export const PORTRAIT_CHOREOGRAPHIES: MotionChoreography[] = [
  {
    id: "portrait_push",
    name: "Slow Push In",
    badge: "PORTRAIT PUSH",
    description: "Smooth push-in on eyes & micro-expression",
    promptSnippet: "Slow, cinematic forward camera push-in towards subject eyes (+4% focal zoom), capturing subtle eye catchlights and authentic micro-expression."
  },
  {
    id: "head_turn",
    name: "Profile Turn",
    badge: "HEAD TURN 15°",
    description: "Subtle 15° head rotation with eye contact",
    promptSnippet: "Subject executes a natural, subtle 15-degree head rotation with direct eye contact, hair following natural inertia with soft rim light separation."
  },
  {
    id: "breathing_drift",
    name: "Breathing Drift",
    badge: "BREATHING DRIFT",
    description: "Gentle breathing movement & hair sway",
    promptSnippet: "Natural organic breathing movement, subtle hair sway, gentle fabric motion, soft rack focus accentuating eye catchlights."
  },
  {
    id: "orbit_torso",
    name: "Shoulder Orbit",
    badge: "ORBIT TORSO",
    description: "Smooth 20° parallax arc around subject",
    promptSnippet: "Smooth 20-degree orbital arc at eye level around subject shoulders, creating high-fashion cinematic parallax with deep bokeh background."
  }
];

export const UNIVERSAL_CHOREOGRAPHIES: MotionChoreography[] = [
  {
    id: "orbit_universal",
    name: "Orbit 360",
    badge: "ORBIT 360",
    description: "Cinematic orbital camera arc",
    promptSnippet: "Smooth cinematic orbital camera arc around central subject with realistic parallax depth."
  },
  {
    id: "dolly_universal",
    name: "Steady Dolly In",
    badge: "DOLLY IN",
    description: "Forward glide towards subject",
    promptSnippet: "Steady forward camera dolly in at eye level, smoothly gliding towards primary subject."
  },
  {
    id: "pedestal_universal",
    name: "Vertical Reveal",
    badge: "PEDESTAL",
    description: "Smooth vertical camera move",
    promptSnippet: "Vertical pedestal camera reveal from lower frame to eye level, showcasing environment volume."
  },
  {
    id: "ambient_drift",
    name: "Ambient Drift",
    badge: "AMBIENT DRIFT",
    description: "Subtle natural environmental drift",
    promptSnippet: "Subtle ambient motion, natural environmental physics, soft lighting shifts across textures."
  }
];

export const BLANK_CHOREOGRAPHIES = UNIVERSAL_CHOREOGRAPHIES;
export const MOTION_CHOREOGRAPHIES = INTERIOR_CHOREOGRAPHIES;

export function getChoreographiesForDomain(domain: string = 'interior'): MotionChoreography[] {
  const normalized = normalizeStudioDomain(domain);
  switch (normalized) {
    case 'exterior':
      return EXTERIOR_CHOREOGRAPHIES;
    case 'portrait':
      return PORTRAIT_CHOREOGRAPHIES;
    case 'none':
      return BLANK_CHOREOGRAPHIES;
    case 'interior':
    default:
      return INTERIOR_CHOREOGRAPHIES;
  }
}

export const DOMAIN_DEFAULTS = {
  interior: {
    name: "A) Interior",
    shortLabel: "A) Interior",
    badge: "INTERIOR",
    description: "Interior architecture, window exposure balance, wood/stone materiality, and vertical alignment",
    prompt: "Professional interior architectural enhancement: crisp 2-point vertical lines, balanced natural interior ambient light with clean exterior window pulls, rich wood, marble, and textile textures, and authentic color temperature.",
    systemInstruction: "You are an elite master interior architectural photographer and digital post-production specialist. Preserve straight interior verticals, natural material textures (hardwood, stone, plaster, textiles, glass), balanced dynamic range between warm interior rooms and bright exterior windows, and authentic ambient light without artificial warmth or oversaturation."
  },
  exterior: {
    name: "B) Exterior",
    shortLabel: "B) Exterior",
    badge: "EXTERIOR",
    description: "Exterior facades, landscape foliage, natural sky/twilight balance, and structural geometry",
    prompt: "Professional exterior & architectural facade enhancement: true vertical geometry, natural daylight or golden-hour sky fidelity, crisp roofing and siding detail, vibrant realistic landscaping and hardscapes, and clean shadow recovery.",
    systemInstruction: "You are an elite master exterior architectural and real estate photographer. Preserve true structural verticals, crisp facade geometry, authentic stone, stucco, glass, and metal reflections, natural sky and twilight gradients, and realistic botanical greens without artificial CGI smoothing."
  },
  portrait: {
    name: "C) Portrait",
    shortLabel: "C) Portrait",
    badge: "PORTRAIT",
    description: "Skin tone fidelity, eye catchlights, hair separation, and studio portrait lighting",
    prompt: "Master portrait photography: true-to-life skin tones, fine hair and eyelash detail, authentic iris catchlights, soft depth-of-field separation, clean studio contrast, and natural facial contours.",
    systemInstruction: "You are a world-class high-fashion and commercial portrait master editor (Richard Avedon / Annie Leibovitz studio discipline). Preserve genuine facial bone structure, pores, natural skin texture, iris color depth, and hair strand micro-detail. Never plasticize skin or distort facial proportions. Render authentic studio lighting (Rembrandt, softbox, butterfly) with flattering contrast."
  },
  none: {
    name: "D) None / Blank Slate",
    shortLabel: "D) Blank Slate",
    badge: "BLANK SLATE",
    description: "Zero injected identity framing — sends your exact prompt untouched with no hidden wrappers",
    prompt: "",
    systemInstruction: ""
  }
} as const;

export function getDomainDefault(domain?: string) {
  return DOMAIN_DEFAULTS[normalizeStudioDomain(domain)];
}

export interface CharacterContextImage {
  id: string;
  name?: string;
  label?: string;
  base64: string;
  mimeType?: string;
  enabled?: boolean;
}

export interface ReferenceAnchor {
  id: string;
  name?: string;
  base64: string;
  mimeType?: string;
  preview?: string;
}

function estimateBase64Bytes(raw: string): number {
  const idx = raw.indexOf(',');
  const encoded = idx >= 0 ? raw.slice(idx + 1) : raw;
  const padding = encoded.endsWith('==') ? 2 : encoded.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((encoded.length * 3) / 4) - padding);
}

async function compressImageDataUrl(
  rawInput: string,
  maxEdge = 2048,
  maxBytes = 2.2 * 1024 * 1024,
  initialQuality = 0.88
): Promise<{ dataUrl: string; mimeType: string; base64Data: string }> {
  const inputMime = rawInput.match(/^data:([^;]+);base64,/i)?.[1] || 'image/jpeg';
  const normalizedDataUrl = rawInput.startsWith('data:')
    ? rawInput
    : `data:${inputMime};base64,${rawInput}`;

  if (typeof window === 'undefined' || inputMime.includes('svg')) {
    const base64Data = normalizedDataUrl.includes(',')
      ? normalizedDataUrl.split(',')[1]
      : normalizedDataUrl;
    return { dataUrl: normalizedDataUrl, mimeType: inputMime, base64Data };
  }

  const currentBytes = estimateBase64Bytes(normalizedDataUrl);
  // Fast path: already compact JPEG/WebP/PNG well under budget
  if (currentBytes <= maxBytes && (inputMime !== 'image/png' || currentBytes <= 900 * 1024)) {
    const base64Data = normalizedDataUrl.split(',')[1] || '';
    return { dataUrl: normalizedDataUrl, mimeType: inputMime, base64Data };
  }

  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      const natW = img.naturalWidth || img.width;
      const natH = img.naturalHeight || img.height;
      if (!natW || !natH) {
        const b64 = normalizedDataUrl.split(',')[1] || '';
        resolve({ dataUrl: normalizedDataUrl, mimeType: inputMime, base64Data: b64 });
        return;
      }

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        const b64 = normalizedDataUrl.split(',')[1] || '';
        resolve({ dataUrl: normalizedDataUrl, mimeType: inputMime, base64Data: b64 });
        return;
      }

      let edgeCap = maxEdge;
      let candidateUrl = normalizedDataUrl;
      const qualitySteps = [initialQuality, 0.78, 0.66, 0.54];

      for (let pass = 0; pass < qualitySteps.length; pass++) {
        const largest = Math.max(natW, natH);
        const scale = largest > edgeCap ? edgeCap / largest : 1;
        canvas.width = Math.max(1, Math.round(natW * scale));
        canvas.height = Math.max(1, Math.round(natH * scale));
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        candidateUrl = canvas.toDataURL('image/jpeg', qualitySteps[pass]);

        if (estimateBase64Bytes(candidateUrl) <= maxBytes) {
          break;
        }
        edgeCap = Math.max(768, Math.round(edgeCap * 0.78));
      }

      const base64Data = candidateUrl.split(',')[1] || '';
      resolve({ dataUrl: candidateUrl, mimeType: 'image/jpeg', base64Data });
    };
    img.onerror = () => {
      const b64 = normalizedDataUrl.split(',')[1] || '';
      resolve({ dataUrl: normalizedDataUrl, mimeType: inputMime, base64Data: b64 });
    };
    img.src = normalizedDataUrl;
  });
}

async function parseJsonResponse(res: Response): Promise<{ data: any; isNonJson: boolean }> {
  const rawText = await res.text();
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { data: {}, isNonJson: false };
  }
  if (trimmed.startsWith('<')) {
    return { data: null, isNonJson: true };
  }
  try {
    return { data: JSON.parse(trimmed), isNonJson: false };
  } catch {
    return { data: null, isNonJson: true };
  }
}

function isRetryableBeautifyError(status: number, errMsg: string, isNonJson: boolean): boolean {
  const msg = errMsg.toLowerCase();
  if (
    status === 408 ||
    status === 409 ||
    status === 423 ||
    status === 425 ||
    status === 429 ||
    status >= 500
  ) {
    return true;
  }
  if (
    isNonJson &&
    (status >= 500 || status === 429 || status === 408 || status === 200)
  ) {
    return true;
  }
  return (
    msg.includes('upload verification is busy') ||
    msg.includes('too many pending uploads') ||
    msg.includes('retry shortly') ||
    msg.includes('overloaded') ||
    msg.includes('resource_exhausted') ||
    msg.includes('temporarily') ||
    msg.includes('timed out') ||
    msg.includes('failed to fetch') ||
    msg.includes('network')
  );
}

export interface VideoFramesOptions {
  endFrameBase64?: string;
  endFrameMimeType?: string;
  extraFrames?: Array<{ base64: string; mimeType?: string; name?: string }>;
  duration?: string;
  videoResolution?: string;
  generateAudio?: boolean;
  enableThinking?: boolean;
  enablePromptExpansion?: boolean;
  generationMode?: 'cost' | 'speed' | 'quality';
  seed?: number | null;
}

export interface DecomposedLayer {
  index: number;
  name: string;
  mimeType: string;
  base64?: string;
  url?: string;
}

/**
 * Resize a binary mask PNG to match the exact pixel dimensions of the prepared target image,
 * re-thresholding pixels so the mask remains strictly pure black (#000000 = preserve)
 * and pure white (#FFFFFF = edit).
 */
async function alignBinaryMaskToTarget(
  targetDataUrl: string,
  maskDataUrl: string
): Promise<string> {
  if (typeof window === 'undefined' || !targetDataUrl || !maskDataUrl) return maskDataUrl;

  const loadImg = (src: string) =>
    new Promise<HTMLImageElement | null>((resolve) => {
      const img = new window.Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });

  const [targetImg, maskImg] = await Promise.all([loadImg(targetDataUrl), loadImg(maskDataUrl)]);
  if (!targetImg || !maskImg) return maskDataUrl;

  const w = targetImg.naturalWidth || targetImg.width;
  const h = targetImg.naturalHeight || targetImg.height;
  if (!w || !h) return maskDataUrl;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return maskDataUrl;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(maskImg, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
    const v = lum >= 128 ? 255 : 0;
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
    d[i + 3] = 255;
  }
  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL('image/png');
}

export async function decomposeImageLayers(params: {
  imageDataUrl: string;
  engine: 'nano-banana-3' | 'seedream-5.5';
  prompt?: string;
  aspectRatio?: string;
  resolution?: string;
  spicyApiKey?: string;
}): Promise<{ layers: DecomposedLayer[]; modelUsed: string }> {
  const prepared = await compressImageDataUrl(params.imageDataUrl, 2048, 2.5 * 1024 * 1024, 0.9);
  const res = await apiFetch('/api/decompose-layers', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      base64Data: prepared.dataUrl,
      mimeType: prepared.mimeType,
      engine: params.engine,
      prompt: params.prompt || '',
      aspectRatio: params.aspectRatio,
      resolution: params.resolution || '2K',
      spicyApiKey: params.spicyApiKey || ''
    })
  });

  const { data, isNonJson } = await parseJsonResponse(res);
  if (!res.ok || isNonJson || !data) {
    throw new Error(
      isNonJson
        ? `Layer decomposition failed (HTTP ${res.status}).`
        : data?.error || `Layer decomposition failed (HTTP ${res.status}).`
    );
  }
  return {
    layers: Array.isArray(data.layers) ? data.layers : [],
    modelUsed: data.modelUsed || params.engine
  };
}

export async function beautifyImage(
  base64Image: string, 
  prompt: string, 
  resolution: ImageResolution = "2K",
  modelType: ImageModel = "nano-2",
  aspectRatio: ImageAspectRatio = "auto",
  systemInstruction?: string,
  tier: ProcessingTier = "flex",
  opMode: OperationMode = 'edit',
  mediaType: MediaType = 'image',
  veoOption: VeoOption = 'omni',
  imageModelOption: ImageModelOption = 'flash',
  characterContextImages?: CharacterContextImage[],
  retries = 4,
  videoModel: VideoModel = 'omni',
  choreography?: string,
  referenceAnchor?: ReferenceAnchor | null,
  domain: StudioDomain = 'interior',
  selectedModel?: string,
  spicyApiKey?: string,
  spicySize?: string,
  spicyQuality?: string,
  maxContextImages: number = 10,
  swapMode: boolean = false,
  promptInjections?: Partial<PromptInjectionsConfig>,
  dressUpMode: boolean = false,
  thinkingLevel: ThinkingLevel = 'medium',
  videoFrames?: VideoFramesOptions,
  maskBase64?: string
) {
  if (typeof window !== 'undefined') {
    const cap = Math.max(1, Math.min(maxContextImages || 10, 14));

    // Compress target image so it never exceeds SpicyAPI's 10 MB limit or HTTP body limits
    let preparedTarget = base64Image
      ? await compressImageDataUrl(base64Image, 2048, 2.2 * 1024 * 1024, 0.88)
      : { dataUrl: '', mimeType: 'image/jpeg', base64Data: '' };

    // Compress reference anchor if provided
    let preparedAnchor: ReferenceAnchor | null | undefined = referenceAnchor;
    if (referenceAnchor?.base64) {
      const compressedAnchor = await compressImageDataUrl(
        referenceAnchor.base64,
        1280,
        650 * 1024,
        0.84
      );
      preparedAnchor = {
        ...referenceAnchor,
        base64: compressedAnchor.dataUrl,
        mimeType: compressedAnchor.mimeType
      };
    }

    // Compress context images (character / clothing refs)
    const rawActiveRefs =
      characterContextImages
        ?.filter((c) => c && (c.base64 || (c as any).base64Data) && c.enabled !== false)
        .slice(0, cap) || [];

    let preparedRefs = await Promise.all(
      rawActiveRefs.map(async (c) => {
        const raw = c.base64 || (c as any).base64Data;
        const compressed = await compressImageDataUrl(raw, 1280, 650 * 1024, 0.84);
        return {
          ...c,
          base64: compressed.dataUrl,
          mimeType: compressed.mimeType
        };
      })
    );

    // Compress optional multi-frame video inputs (end keyframe + extra storyboard frames)
    let preparedEndFrame: { dataUrl: string; mimeType: string } | null = null;
    if (mediaType === 'video' && videoFrames?.endFrameBase64) {
      const cEnd = await compressImageDataUrl(videoFrames.endFrameBase64, 1600, 1.4 * 1024 * 1024, 0.86);
      preparedEndFrame = { dataUrl: cEnd.dataUrl, mimeType: cEnd.mimeType };
    }

    let preparedExtraFrames: Array<{ base64: string; mimeType: string; name?: string }> = [];
    if (mediaType === 'video' && videoFrames?.extraFrames && videoFrames.extraFrames.length > 0) {
      const cappedExtras = videoFrames.extraFrames.slice(0, 19);
      const isLargeStoryboard = cappedExtras.length > 6;
      const frameEdge = isLargeStoryboard ? 960 : 1280;
      const frameBudget = isLargeStoryboard ? 280 * 1024 : 650 * 1024;
      const frameQuality = isLargeStoryboard ? 0.78 : 0.84;
      preparedExtraFrames = await Promise.all(
        cappedExtras.map(async (f) => {
          const cf = await compressImageDataUrl(f.base64, frameEdge, frameBudget, frameQuality);
          return {
            base64: cf.dataUrl,
            mimeType: cf.mimeType,
            name: f.name
          };
        })
      );
    }

    // Align binary mask PNG to exact prepared target dimensions if provided
    let preparedMaskDataUrl: string | undefined = undefined;
    if (mediaType === 'image' && maskBase64 && preparedTarget.dataUrl) {
      preparedMaskDataUrl = await alignBinaryMaskToTarget(preparedTarget.dataUrl, maskBase64);
    }

    // Determine target model (preserve explicit gemini-nano-banana-2.1; migrate legacy preview aliases)
    let modelName = selectedModel || MODELS.IMAGE_GEN_HQ;
    if (
      modelName === 'gemini-3.1-flash-image' ||
      modelName === 'gemini-3.1-flash-image-preview'
    ) {
      modelName = MODELS.IMAGE_GEN_HQ;
    }
    if (mediaType === 'video') {
      modelName = videoModel || MODELS.OMNI_1_1;
    } else if (!selectedModel) {
      if (imageModelOption === 'lite') {
        modelName = MODELS.IMAGE_GEN_BASIC;
      } else {
        modelName = MODELS.IMAGE_GEN_HQ;
      }
    }

    const buildBodyJson = () =>
      JSON.stringify({
        base64Data: preparedTarget.base64Data,
        mimeType: preparedTarget.mimeType,
        prompt,
        resolution,
        model: modelName,
        selectedModel: selectedModel || modelName,
        aspectRatio,
        systemInstruction,
        tier,
        opMode,
        mediaType,
        veoOption,
        videoModel: videoModel || (veoOption as any) || 'omni',
        choreography,
        referenceAnchor: preparedAnchor,
        imageModelOption,
        domain,
        spicyApiKey,
        spicySize,
        spicyQuality,
        maxContextImages: cap,
        swapMode,
        dressUpMode,
        thinkingLevel,
        endFrameBase64: preparedEndFrame?.dataUrl,
        endFrameMimeType: preparedEndFrame?.mimeType,
        extraVideoFrames: preparedExtraFrames.length > 0 ? preparedExtraFrames : undefined,
        videoDuration: videoFrames?.duration,
        videoResolution: videoFrames?.videoResolution,
        generateAudio: videoFrames?.generateAudio,
        enableThinking: videoFrames?.enableThinking,
        enablePromptExpansion: videoFrames?.enablePromptExpansion,
        videoGenerationMode: videoFrames?.generationMode,
        videoSeed: videoFrames?.seed ?? undefined,
        maskBase64: preparedMaskDataUrl,
        promptInjections,
        characterContextImages: preparedRefs
      });

    let bodyJson = buildBodyJson();
    // Adaptive pass. compressImageDataUrl treats its byte budget as best
    // effort, so a single pass was not guaranteed to get under the ceiling and
    // the result was never re-measured: an over-budget payload was uploaded in
    // full only to come back 413 after the bytes were on the wire.
    if (bodyJson.length > MAX_REQUEST_BYTES) {
      if (preparedTarget.dataUrl) {
        preparedTarget = await compressImageDataUrl(
          preparedTarget.dataUrl,
          1600,
          1.4 * 1024 * 1024,
          0.78
        );
        if (mediaType === 'image' && maskBase64 && preparedTarget.dataUrl) {
          preparedMaskDataUrl = await alignBinaryMaskToTarget(preparedTarget.dataUrl, maskBase64);
        }
      }
      if (preparedAnchor?.base64) {
        const cAnchor = await compressImageDataUrl(preparedAnchor.base64, 1024, 360 * 1024, 0.76);
        preparedAnchor = { ...preparedAnchor, base64: cAnchor.dataUrl, mimeType: cAnchor.mimeType };
      }
      if (preparedRefs.length > 0) {
        preparedRefs = await Promise.all(
          preparedRefs.map(async (r) => {
            const cr = await compressImageDataUrl(r.base64, 1024, 360 * 1024, 0.76);
            return { ...r, base64: cr.dataUrl, mimeType: cr.mimeType };
          })
        );
      }
      if (preparedExtraFrames.length > 0) {
        preparedExtraFrames = await Promise.all(
          preparedExtraFrames.map(async (f) => {
            const cf = await compressImageDataUrl(f.base64, 768, 180 * 1024, 0.72);
            return { ...f, base64: cf.dataUrl, mimeType: cf.mimeType };
          })
        );
      }
      bodyJson = buildBodyJson();
    }

    if (bodyJson.length > MAX_REQUEST_BYTES) {
      const mb = (bodyJson.length / (1024 * 1024)).toFixed(1);
      const capMb = (MAX_REQUEST_BYTES / (1024 * 1024)).toFixed(1);
      throw new Error(
        `Request is ${mb} MB after compression, over the ${capMb} MB limit. ` +
          `Use fewer reference images or a smaller source image.`
      );
    }

    let lastError: any = null;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        if (attempt > 0) {
          // Exponential backoff with jitter so SpicyAPI upload verification queue can clear
          const delay = Math.min(1500 * Math.pow(2, attempt - 1) + Math.random() * 900, 12000);
          await new Promise(r => setTimeout(r, delay));
        }

        const res = await apiFetch('/api/beautify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: bodyJson
        });

        const { data, isNonJson } = await parseJsonResponse(res);

        if (!res.ok || isNonJson || !data) {
          const errMsg = isNonJson
            ? res.status === 413
              ? 'Image payload exceeded server size limit (HTTP 413). Try fewer or smaller reference images.'
              : `Server returned an unexpected HTML/non-JSON response (HTTP ${res.status}).`
            : data?.error || `HTTP error! status: ${res.status}`;

          if (attempt < retries && isRetryableBeautifyError(res.status, errMsg, isNonJson)) {
            lastError = new Error(errMsg);
            continue;
          }
          throw new Error(errMsg);
        }

        if (data.pending && data.operationName) {
          // Server-side polling timed out, so finish the wait here. Runs to a
          // wall-clock deadline rather than a fixed attempt count, ramping the
          // interval to keep the request count down on long jobs.
          const deadline = Date.now() + VIDEO_POLL_TIMEOUT_MS;
          let interval = VIDEO_POLL_MIN_INTERVAL_MS;

          while (Date.now() < deadline) {
            await new Promise(r => setTimeout(r, interval));
            interval = Math.min(Math.round(interval * 1.25), VIDEO_POLL_MAX_INTERVAL_MS);

            const statusRes = await apiFetch('/api/video-status', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ operationName: data.operationName })
            });

            if (!statusRes.ok) {
              // A transient status failure is not fatal; keep waiting unless the
              // session itself went bad, which retrying will not recover.
              if (statusRes.status === 401 || statusRes.status === 403) {
                throw new Error('Session expired while waiting for the video. Sign in and retry.');
              }
              continue;
            }

            const { data: statusData } = await parseJsonResponse(statusRes);
            if (!statusData?.done) continue;

            // Done. Either there is a video, or the job failed and we say so now
            // instead of polling out the rest of the deadline.
            const videoUri = statusData.response?.generatedVideos?.[0]?.video?.uri;
            if (!videoUri) {
              throw Object.assign(
                new Error(
                  statusData.error?.message ||
                    statusData.response?.raiMediaFilteredReasons?.[0] ||
                    'Video generation finished without returning a video.'
                ),
                { jobAlreadySubmitted: true }
              );
            }

            const downloadRes = await apiFetch('/api/video-download', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ uri: videoUri })
            });
            if (!downloadRes.ok) {
              const { data: dlErr } = await parseJsonResponse(downloadRes);
              throw Object.assign(
                new Error(dlErr?.error || `Could not download the finished video (HTTP ${downloadRes.status}).`),
                { jobAlreadySubmitted: true }
              );
            }

            const { data: downloadData } = await parseJsonResponse(downloadRes);
            if (!downloadData?.base64) {
              throw Object.assign(new Error('The finished video came back empty.'), {
                jobAlreadySubmitted: true
              });
            }
            return downloadData.base64;
          }

          // Deliberately avoids the words "timed out": that phrase matches
          // isRetryableBeautifyError, which resubmitted the job and billed twice.
          throw Object.assign(
            new Error(
              `Video generation exceeded ${Math.round(VIDEO_POLL_TIMEOUT_MS / 60000)} minutes. It may still finish - check batch history shortly.`
            ),
            { jobAlreadySubmitted: true }
          );
        }
        return data.base64;
      } catch (err: any) {
        lastError = err;
        const msg = err?.message || String(err);
        // Anything thrown after the upstream job was accepted is terminal: the
        // work is already billed, so retrying submits and pays for it twice.
        if (err?.jobAlreadySubmitted) {
          throw err;
        }
        if (attempt < retries && isRetryableBeautifyError(0, msg, false)) {
          continue;
        }
        throw err;
      }
    }
    throw lastError || new Error("Failed after retries");
  }

  if (!ai) throw new Error("AI not initialized on server");
  throw new Error("SDK calls should be proxied through API routes context");
}

export interface AnalysisResponse {
  text: string;
  critique?: string;
  suggestions?: string[];
}

export async function analyzeImage(
  base64Image: string,
  analyzeSystemPrompt?: string
): Promise<AnalysisResponse> {
  if (typeof window !== 'undefined') {
    const compressed = await compressImageDataUrl(base64Image, 1600, 1.8 * 1024 * 1024, 0.85);

    const res = await apiFetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        base64Data: compressed.base64Data,
        mimeType: compressed.mimeType,
        model: MODELS.TEXT_PRO,
        systemPrompt: analyzeSystemPrompt
      })
    });

    const { data, isNonJson } = await parseJsonResponse(res);
    if (!res.ok || isNonJson || !data) {
      const msg = isNonJson
        ? `Analysis endpoint returned non-JSON response (HTTP ${res.status})`
        : data?.error || `HTTP error! status: ${res.status}`;
      throw new Error(msg);
    }

    return {
      text: data.text || "No analysis returned",
      critique: data.critique || data.text,
      suggestions: Array.isArray(data.suggestions) ? data.suggestions : []
    };
  }
  
  if (!ai) throw new Error("AI not initialized on server");
  throw new Error("SDK calls should be proxied through API routes context");
}

export async function improvePrompt(
  rawPrompt: string,
  mode: 'create' | 'edit' = 'create',
  category: string = 'general',
  improvePromptSystemPrompt?: string
): Promise<string> {
  if (typeof window !== 'undefined') {
    const res = await apiFetch('/api/improve-prompt', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: rawPrompt,
        mode,
        category,
        systemInstruction: improvePromptSystemPrompt
      })
    });

    const { data, isNonJson } = await parseJsonResponse(res);
    if (!res.ok || isNonJson || !data) {
      const msg = isNonJson
        ? `Prompt improver returned non-JSON response (HTTP ${res.status})`
        : data?.error || `HTTP error! status: ${res.status}`;
      throw new Error(msg);
    }

    return data.improvedPrompt || rawPrompt;
  }
  return rawPrompt;
}


