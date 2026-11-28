import crypto from 'crypto';
import {
  SpicyClient,
  SpicyApiError,
  SpicyTimeoutError,
  SpicyWaitTimeoutError,
  SpicyUploadError,
  type ApiModel,
  type TaskRecord
} from '@spicyapi/sdk';
import {
  MODEL_CAPABILITY_MATRIX,
  ModelCapabilitySpec,
  SpicyImageEditParams,
  SpicyImageParams,
  VideoGenerationParams,
  normalizeSpicyModelId,
  resolveSpicyEditModel
} from './spicy';

const SPICY_PUBLIC_CATALOG_URL = 'https://api.spicyapi.ai/console/v1/catalog/models';
const MAX_SPICY_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_SPICY_VIDEO_BYTES = 90 * 1024 * 1024;

interface CachedSchemaEntry {
  fetchedAt: number;
  properties: Record<string, any>;
  required: string[];
}

interface CachedUploadEntry {
  uri: string;
  expiresAt: number;
}

const modelSchemaCache = new Map<string, CachedSchemaEntry>();
const SCHEMA_TTL_MS = 5 * 60 * 1000;

// SpicyAPI uploaded `spicy://` URIs are valid for 24h; cache for 12h scoped per API key hash
const spicyUploadCache = new Map<string, CachedUploadEntry>();
const spicyInFlightUploads = new Map<string, Promise<string>>();
const UPLOAD_CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const UPLOAD_CACHE_MAX_ENTRIES = 400;

// Global upload semaphore prevents flooding SpicyAPI with concurrent upload tickets/commits
const MAX_CONCURRENT_UPLOADS = 2;
let activeUploadCount = 0;
const uploadWaitQueue: Array<() => void> = [];

async function withUploadSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (activeUploadCount >= MAX_CONCURRENT_UPLOADS) {
    await new Promise<void>((resolve) => uploadWaitQueue.push(resolve));
  }
  activeUploadCount++;
  try {
    return await fn();
  } finally {
    activeUploadCount--;
    const next = uploadWaitQueue.shift();
    if (next) next();
  }
}

export function getSpicyApiKey(customApiKey?: string): string {
  const raw = customApiKey || process.env.SPICY_API_KEY || process.env.SPICY_KEY || '';
  return raw.trim();
}

export function createSpicyClient(apiKey: string): SpicyClient {
  return new SpicyClient({
    apiKey: apiKey.trim(),
    timeoutMs: 30000,
    uploadTimeoutMs: 120000,
    maxRetries: 2
  });
}

function toDataUrl(raw: string, fallbackMime = 'image/jpeg'): string {
  if (raw.startsWith('data:') || raw.startsWith('http://') || raw.startsWith('https://') || raw.startsWith('spicy://')) {
    return raw;
  }
  return `data:${fallbackMime};base64,${raw}`;
}

function getUploadCacheKey(apiKey: string, dataUrl: string): string {
  return crypto.createHash('sha256').update(apiKey).update('\0').update(dataUrl).digest('hex');
}

function estimateDataUrlBytes(dataUrl: string): { bytes: number; mime: string } {
  const commaIdx = dataUrl.indexOf(',');
  const header = commaIdx >= 0 ? dataUrl.slice(0, commaIdx) : '';
  const mimeMatch = /^data:([^;,]+);base64$/i.exec(header);
  const mime = mimeMatch ? mimeMatch[1].toLowerCase() : 'image/jpeg';
  const encoded = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const padding = encoded.endsWith('==') ? 2 : encoded.endsWith('=') ? 1 : 0;
  const bytes = Math.max(0, Math.floor((encoded.length * 3) / 4) - padding);
  return { bytes, mime };
}

function isTransientSpicyError(err: unknown): { transient: boolean; retryAfterMs?: number } {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  const status = (err as any)?.status as number | undefined;
  const retryAfterSec = (err as any)?.retryAfterSeconds as number | undefined;

  const transientMsg =
    msg.includes('upload verification is busy') ||
    msg.includes('too many pending uploads') ||
    msg.includes('retry shortly') ||
    msg.includes('try again') ||
    msg.includes('temporarily') ||
    msg.includes('rate limit') ||
    msg.includes('overloaded');

  const transientStatus =
    status === 408 ||
    status === 409 ||
    status === 423 ||
    status === 425 ||
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504;

  return {
    transient: transientMsg || transientStatus,
    retryAfterMs: typeof retryAfterSec === 'number' && retryAfterSec > 0 ? retryAfterSec * 1000 : undefined
  };
}

async function uploadMediaIfNeeded(
  client: SpicyClient,
  rawMedia: string,
  fallbackMime = 'image/jpeg',
  apiKeyScope = ''
): Promise<{ uri: string; cacheKey?: string }> {
  if (rawMedia.startsWith('http://') || rawMedia.startsWith('https://') || rawMedia.startsWith('spicy://')) {
    return { uri: rawMedia };
  }
  const dataUrl = toDataUrl(rawMedia, fallbackMime);

  const { bytes, mime } = estimateDataUrlBytes(dataUrl);
  const maxBytes = mime.startsWith('image/') ? MAX_SPICY_IMAGE_BYTES : MAX_SPICY_VIDEO_BYTES;
  if (bytes > maxBytes) {
    const mb = (bytes / (1024 * 1024)).toFixed(1);
    const limitMb = Math.round(maxBytes / (1024 * 1024));
    throw new SpicyUploadError(
      `Media payload (${mb} MB) exceeds SpicyAPI's ${limitMb} MB per-file upload limit`,
      413
    );
  }

  const cacheKey = getUploadCacheKey(apiKeyScope, dataUrl);
  const cached = spicyUploadCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { uri: cached.uri, cacheKey };
  }
  if (cached) {
    spicyUploadCache.delete(cacheKey);
  }

  const inFlight = spicyInFlightUploads.get(cacheKey);
  if (inFlight) {
    return { uri: await inFlight, cacheKey };
  }

  const uploadPromise = (async () => {
    const maxAttempts = 5;
    let lastErr: unknown;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        if (attempt > 0) {
          const check = isTransientSpicyError(lastErr);
          const baseDelay = check.retryAfterMs ?? Math.min(1200 * Math.pow(1.8, attempt - 1), 10000);
          const jitter = Math.random() * 600;
          await new Promise((r) => setTimeout(r, baseDelay + jitter));
        }

        const uploaded = await withUploadSlot(async () => {
          const res = await client.uploadBase64(dataUrl);
          // Small pacing pause inside slot release to avoid upload-verification congestion
          await new Promise((r) => setTimeout(r, 120));
          return res;
        });

        if (spicyUploadCache.size >= UPLOAD_CACHE_MAX_ENTRIES) {
          const oldestKey = spicyUploadCache.keys().next().value;
          if (oldestKey) spicyUploadCache.delete(oldestKey);
        }
        spicyUploadCache.set(cacheKey, {
          uri: uploaded.uri,
          expiresAt: Date.now() + UPLOAD_CACHE_TTL_MS
        });
        return uploaded.uri;
      } catch (err) {
        lastErr = err;
        const { transient } = isTransientSpicyError(err);
        if (!transient || attempt === maxAttempts - 1) {
          throw err;
        }
      }
    }

    throw lastErr;
  })();

  spicyInFlightUploads.set(cacheKey, uploadPromise);
  try {
    const uri = await uploadPromise;
    return { uri, cacheKey };
  } finally {
    spicyInFlightUploads.delete(cacheKey);
  }
}

async function getLiveModelSchema(
  client: SpicyClient,
  modelId: string
): Promise<CachedSchemaEntry | null> {
  const cached = modelSchemaCache.get(modelId);
  if (cached && Date.now() - cached.fetchedAt < SCHEMA_TTL_MS) {
    return cached;
  }

  try {
    const modelInfo: ApiModel = await client.getModel(modelId);
    const inputSchema = (modelInfo as any)?.inputSchema;
    if (inputSchema && typeof inputSchema === 'object') {
      const entry: CachedSchemaEntry = {
        fetchedAt: Date.now(),
        properties: inputSchema.properties || {},
        required: Array.isArray(inputSchema.required) ? inputSchema.required : []
      };
      modelSchemaCache.set(modelId, entry);
      return entry;
    }
  } catch (err) {
    // Non-fatal: caller falls back to public catalog or capability defaults
    console.warn(`SpicyAPI getModel schema lookup warning (${modelId}):`, err instanceof Error ? err.message : err);
  }

  return null;
}

function mapResolutionToEnum(
  desiredResolution: string | undefined,
  desiredSize: string | undefined,
  allowedEnum?: string[]
): string | undefined {
  if (!allowedEnum || allowedEnum.length === 0) return undefined;

  let target = (desiredResolution || '').trim().toLowerCase();
  if (!target && desiredSize) {
    const parts = desiredSize.split('x').map(Number);
    const maxDim = Math.max(parts[0] || 0, parts[1] || 0);
    if (maxDim >= 3500) target = '4k';
    else if (maxDim >= 2000) target = '2k';
    else if (maxDim >= 1400) target = '1.5k';
    else target = '1k';
  }
  if (!target) target = '2k';

  if (allowedEnum.includes(target)) return target;

  // Fallback ladder when e.g. 4k is requested on a model that tops out at 2k or 1080p
  const ladders: Record<string, string[]> = {
    '4k': ['4k', '2k', '1.5k', '1080p', '768p', '720p', '1k', '480p'],
    '2k': ['2k', '1.5k', '1080p', '768p', '720p', '1k', '480p'],
    '1.5k': ['1.5k', '2k', '1k', '768p', '720p'],
    '1k': ['1k', '1.5k', '768p', '720p', '480p', '2k'],
    '1080p': ['1080p', '2k', '768p', '720p', '4k', '480p'],
    '720p': ['768p', '720p', '1080p', '480p'],
    '480p': ['480p', '720p', '768p']
  };

  for (const candidate of ladders[target] || []) {
    if (allowedEnum.includes(candidate)) return candidate;
  }
  return allowedEnum[0];
}

function parseAspectRatioDimensions(
  aspectRatio: string | undefined,
  resolution: string | undefined,
  size: string | undefined,
  minDim = 256,
  maxDim = 2560
): { width: number; height: number } {
  if (size && /^\d+x\d+$/i.test(size.trim())) {
    const [rawW, rawH] = size.trim().toLowerCase().split('x').map(Number);
    const clamp = (n: number) => Math.max(minDim, Math.min(maxDim, Math.round(n / 8) * 8));
    return { width: clamp(rawW), height: clamp(rawH) };
  }

  const longSide = resolution === '4K' ? 2560 : resolution === '2K' ? 2048 : 1280;
  const clampedLong = Math.max(minDim, Math.min(maxDim, longSide));
  const ratioMap: Record<string, [number, number]> = {
    '1:1': [1, 1],
    '16:9': [16, 9],
    '9:16': [9, 16],
    '4:3': [4, 3],
    '3:4': [3, 4],
    '3:2': [3, 2],
    '2:3': [2, 3],
    '21:9': [21, 9]
  };
  const [rw, rh] = ratioMap[(aspectRatio || '').toLowerCase()] || [16, 9];
  const round8 = (n: number) => Math.max(minDim, Math.min(maxDim, Math.round(n / 8) * 8));

  if (rw >= rh) {
    return { width: round8(clampedLong), height: round8((clampedLong * rh) / rw) };
  }
  return { width: round8((clampedLong * rw) / rh), height: round8(clampedLong) };
}

function mapErrorFromException(err: unknown, modelUsed: string): {
  error: string;
  statusCode: number;
  modelUsed: string;
} {
  const { transient } = isTransientSpicyError(err);

  if (err instanceof SpicyApiError) {
    const rawStatus = err.status;
    const statusCode =
      transient && (rawStatus < 400 || rawStatus === 400) ? 503 : rawStatus;
    return {
      error: err.message || `SpicyAPI returned HTTP ${err.status}`,
      statusCode,
      modelUsed
    };
  }
  if (err instanceof SpicyUploadError) {
    const rawStatus = err.status || 400;
    const statusCode = transient && rawStatus === 400 ? 503 : rawStatus;
    return {
      error: err.message || 'Failed to upload media to SpicyAPI',
      statusCode,
      modelUsed
    };
  }
  if (err instanceof SpicyWaitTimeoutError || err instanceof SpicyTimeoutError) {
    return {
      error: err.message || 'SpicyAPI task timed out waiting for output',
      statusCode: 504,
      modelUsed
    };
  }
  const msg = err instanceof Error ? err.message : 'Network error connecting to SpicyAPI';
  const isSizeError = msg.toLowerCase().includes('upload size limit');
  return {
    error: msg,
    statusCode: isSizeError ? 413 : 503,
    modelUsed
  };
}

function statusForTaskFailure(task: TaskRecord): number {
  switch (task.errorCode) {
    case 'rate_limited':
      return 429;
    case 'invalid_request':
    case 'unsupported_combination':
    case 'invalid_asset':
    case 'content_rejected':
      return 400;
    case 'timeout':
      return 504;
    default:
      return 502;
  }
}

async function resolveTaskOutputUrl(client: SpicyClient, task: TaskRecord): Promise<string | null> {
  const asset = task.output?.assets?.[0];
  if (!asset) return null;
  if (asset.url) return asset.url;
  if (asset.key) {
    const ticket = await client.createDownloadUrl(task.taskId, asset.key);
    return ticket.url || null;
  }
  return null;
}

async function downloadAsDataUrl(url: string, fallbackMime: string): Promise<{ base64?: string; url: string }> {
  try {
    const res = await fetch(url);
    if (res.ok) {
      const contentType = res.headers.get('content-type') || fallbackMime;
      const buf = Buffer.from(await res.arrayBuffer());
      return {
        base64: `data:${contentType.split(';')[0]};base64,${buf.toString('base64')}`,
        url
      };
    }
  } catch (e) {
    console.warn('Could not fetch SpicyAPI asset bytes directly, returning URL:', e);
  }
  return { url };
}

/**
 * Generate Still Image via SpicyAPI (T2I) using official @spicyapi/sdk
 */
export async function generateSpicyImage(
  params: SpicyImageParams
): Promise<{ base64?: string; url?: string; modelUsed: string; error?: string; statusCode?: number }> {
  const spicyKey = getSpicyApiKey(params.customApiKey);
  const resolvedModel = normalizeSpicyModelId(params.model);

  if (!spicyKey) {
    return { error: 'No SpicyAPI Key configured', modelUsed: resolvedModel, statusCode: 401 };
  }

  try {
    const client = createSpicyClient(spicyKey);
    const schema = await getLiveModelSchema(client, resolvedModel);
    const props = schema?.properties || {};

    const input: Record<string, unknown> = {
      prompt: params.prompt
    };

    const rawRatio = (params.aspectRatio || '').trim().toLowerCase();
    const hasExplicitDimensions = 'width' in props && 'height' in props;

    if (hasExplicitDimensions || resolvedModel.includes('z-image')) {
      const minW = typeof props.width?.minimum === 'number' ? props.width.minimum : 256;
      const maxW = typeof props.width?.maximum === 'number' ? props.width.maximum : 2560;
      const minH = typeof props.height?.minimum === 'number' ? props.height.minimum : 256;
      const maxH = typeof props.height?.maximum === 'number' ? props.height.maximum : 2560;
      const dims = parseAspectRatioDimensions(
        rawRatio && rawRatio !== 'auto' ? rawRatio : '16:9',
        params.resolution,
        params.size,
        Math.max(minW, minH),
        Math.min(maxW, maxH)
      );
      input.width = dims.width;
      input.height = dims.height;
    } else {
      const allowedRatios: string[] | undefined = props.aspect_ratio?.enum;
      if (rawRatio && rawRatio !== 'auto' && (!allowedRatios || allowedRatios.includes(rawRatio))) {
        if ('aspect_ratio' in props || !schema) {
          input.aspect_ratio = rawRatio;
        }
      }
      const allowedRes: string[] | undefined =
        props.resolution?.enum || (resolvedModel.includes('seedream') || resolvedModel.includes('qwen') ? ['1k', '1.5k', '2k'] : ['1k', '2k', '4k']);
      const mappedRes = mapResolutionToEnum(params.resolution, params.size, allowedRes);
      if (mappedRes && ('resolution' in props || !schema)) {
        input.resolution = mappedRes;
      }
      if ('output_format' in props && Array.isArray(props.output_format?.enum) && props.output_format.enum.includes('png')) {
        input.output_format = 'png';
      }
    }

    const task = await client.run({ model: resolvedModel, input }, { timeoutMs: 120000 });
    if (task.state !== 'succeeded') {
      return {
        error: task.errorMessage || `SpicyAPI task ${task.state} (${task.errorCode || 'generation_failed'})`,
        modelUsed: resolvedModel,
        statusCode: statusForTaskFailure(task)
      };
    }

    const assetUrl = await resolveTaskOutputUrl(client, task);
    if (!assetUrl) {
      return { error: 'SpicyAPI task succeeded without an output image asset', modelUsed: resolvedModel, statusCode: 502 };
    }

    const downloaded = await downloadAsDataUrl(assetUrl, 'image/png');
    return { ...downloaded, modelUsed: resolvedModel };
  } catch (err) {
    console.error('SpicyAPI T2I exception:', err);
    return mapErrorFromException(err, resolvedModel);
  }
}

/**
 * Edit / Retouch / Character Swap Still Image via SpicyAPI (I2I) using official @spicyapi/sdk
 */
export async function editSpicyImage(
  params: SpicyImageEditParams
): Promise<{ base64?: string; url?: string; modelUsed: string; error?: string; statusCode?: number }> {
  const spicyKey = getSpicyApiKey(params.customApiKey);
  const resolvedModel = normalizeSpicyModelId(resolveSpicyEditModel(params.model) || params.model);

  if (!spicyKey) {
    return { error: 'No SpicyAPI Key configured', modelUsed: resolvedModel, statusCode: 401 };
  }

  try {
    const client = createSpicyClient(spicyKey);
    const schema = await getLiveModelSchema(client, resolvedModel);
    const props = schema?.properties || {};

    // Prepare target scene image first, then character references (per SpicyAPI image_urls order convention)
    const targetDataUrl = toDataUrl(params.base64Data, params.mimeType || 'image/jpeg');
    const rawRefs: string[] = [];
    if (params.referenceAnchorBase64) rawRefs.push(toDataUrl(params.referenceAnchorBase64));
    if (Array.isArray(params.referenceImagesBase64)) {
      for (const r of params.referenceImagesBase64) {
        if (r) rawRefs.push(toDataUrl(r));
      }
    }

    const seen = new Set<string>([targetDataUrl]);
    const dedupedRefs: string[] = [];
    for (const ref of rawRefs) {
      if (!seen.has(ref)) {
        seen.add(ref);
        dedupedRefs.push(ref);
      }
    }

    const schemaMaxItems =
      typeof props.image_urls?.maxItems === 'number'
        ? props.image_urls.maxItems
        : resolvedModel.includes('qwen')
          ? 4
          : 10;

    // Total array capacity includes Image 1 (Target Scene) + reference images
    // Upload sequentially through the global semaphore & per-key SHA-256 cache so shared refs upload once
    const combinedInputs = [targetDataUrl, ...dedupedRefs].slice(0, Math.max(1, schemaMaxItems));
    const uploadedUris: string[] = [];
    const usedCacheKeys: string[] = [];
    for (let idx = 0; idx < combinedInputs.length; idx++) {
      const res = await uploadMediaIfNeeded(
        client,
        combinedInputs[idx],
        idx === 0 ? (params.mimeType || 'image/jpeg') : 'image/jpeg',
        spicyKey
      );
      uploadedUris.push(res.uri);
      if (res.cacheKey) usedCacheKeys.push(res.cacheKey);
    }

    const input: Record<string, unknown> = {};

    // Some toolkit swap models take image_url + reference_image_url without a prompt
    if (!schema || 'prompt' in props) {
      const refCount = uploadedUris.length - 1;
      if (params.dressUpMode && refCount > 0) {
        const defaultWardrobeOrderInstruction =
          `[Image Order Instruction: Image 1 is the Target Character photo — preserve this exact person's face, identity, hair, pose, lighting, and background 100%. ` +
          `Images 2 to ${uploadedUris.length} are the Clothing/Outfit References — transfer ONLY those garments onto the person in Image 1, completely ignoring any model wearing the clothes in Images 2 to ${uploadedUris.length}.]`;
        const suffixInstruction =
          typeof params.wardrobeOrderInstruction === 'string'
            ? params.wardrobeOrderInstruction.split('{{total}}').join(String(uploadedUris.length)).trim()
            : defaultWardrobeOrderInstruction;
        input.prompt = suffixInstruction
          ? `${params.prompt} ${suffixInstruction}`.trim()
          : params.prompt;
      } else if (params.swapMode && refCount > 0) {
        const defaultOrderInstruction =
          `[Image Order Instruction: Image 1 is the Target Scene photo — preserve its camera framing, pose, lighting, and background. ` +
          `Images 2 to ${uploadedUris.length} are the Subject Identity References — transfer that exact character identity onto the person in Image 1.]`;
        const suffixInstruction =
          typeof params.swapOrderInstruction === 'string'
            ? params.swapOrderInstruction.split('{{total}}').join(String(uploadedUris.length)).trim()
            : defaultOrderInstruction;
        input.prompt = suffixInstruction
          ? `${params.prompt} ${suffixInstruction}`.trim()
          : params.prompt;
      } else {
        input.prompt = params.prompt;
      }
    }

    if (!schema || 'image_urls' in props) {
      input.image_urls = uploadedUris;
    } else if ('image_url' in props) {
      input.image_url = uploadedUris[0];
      if ('reference_image_url' in props && uploadedUris[1]) {
        input.reference_image_url = uploadedUris[1];
      }
    }

    const rawRatio = (params.aspectRatio || '').trim().toLowerCase();
    const allowedRatios: string[] | undefined = props.aspect_ratio?.enum;
    if (
      rawRatio &&
      rawRatio !== 'auto' &&
      rawRatio !== 'original' &&
      (!schema || 'aspect_ratio' in props) &&
      (!allowedRatios || allowedRatios.includes(rawRatio))
    ) {
      input.aspect_ratio = rawRatio;
    }

    if (!schema || 'resolution' in props) {
      const allowedRes: string[] | undefined =
        props.resolution?.enum ||
        (resolvedModel.includes('sunburst') ? ['1k', '2k', '4k'] : ['1k', '1.5k', '2k']);
      const mappedRes = mapResolutionToEnum(params.resolution, params.size, allowedRes);
      if (mappedRes) {
        input.resolution = mappedRes;
      }
    }

    if ('output_format' in props && Array.isArray(props.output_format?.enum) && props.output_format.enum.includes('png')) {
      input.output_format = 'png';
    }

    const task = await client.run({ model: resolvedModel, input }, { timeoutMs: 180000 });
    if (task.state !== 'succeeded') {
      if (task.errorCode === 'invalid_asset') {
        for (const ck of usedCacheKeys) spicyUploadCache.delete(ck);
      }
      return {
        error: task.errorMessage || `SpicyAPI task ${task.state} (${task.errorCode || 'generation_failed'})`,
        modelUsed: resolvedModel,
        statusCode: statusForTaskFailure(task)
      };
    }

    const assetUrl = await resolveTaskOutputUrl(client, task);
    if (!assetUrl) {
      return { error: 'SpicyAPI edit task succeeded without an output image asset', modelUsed: resolvedModel, statusCode: 502 };
    }

    const downloaded = await downloadAsDataUrl(assetUrl, 'image/png');
    return { ...downloaded, modelUsed: resolvedModel };
  } catch (err) {
    console.error('SpicyAPI I2I exception:', err);
    return mapErrorFromException(err, resolvedModel);
  }
}

/**
 * Generate Video via SpicyAPI using official @spicyapi/sdk
 */
export async function generateSpicyVideo(
  params: VideoGenerationParams
): Promise<{ base64?: string; url?: string; modelUsed: string; error?: string; statusCode?: number }> {
  const spicyKey = getSpicyApiKey(params.customApiKey);
  const rawModel = params.model;

  if (!spicyKey) {
    return { modelUsed: rawModel, error: 'No SPICY_API_KEY available', statusCode: 401 };
  }

  const hasRefs = Boolean(params.referenceAnchorBase64 || (params.referenceAnchorUrls && params.referenceAnchorUrls.length > 0));
  let resolvedModel = normalizeSpicyModelId(rawModel);
  if (rawModel === 'h3' || resolvedModel === 'minimax/h3/image-to-video') {
    resolvedModel = hasRefs ? 'minimax/h3/reference-to-video' : 'minimax/h3/image-to-video';
  } else if (rawModel === 'seed' || resolvedModel === 'bytedance/seedance-2.5/image-to-video') {
    resolvedModel = hasRefs ? 'bytedance/seedance-2.5/reference-to-video' : 'bytedance/seedance-2.5/image-to-video';
  } else if (rawModel === 'wan3') {
    resolvedModel = 'alibaba/wan-3.0-prime/image-to-video';
  }

  try {
    const client = createSpicyClient(spicyKey);
    const schema = await getLiveModelSchema(client, resolvedModel);
    const props = schema?.properties || {};

    const fullPrompt =
      params.prompt + (params.choreographySnippet ? ` Motion: ${params.choreographySnippet}` : '');

    const input: Record<string, unknown> = {
      prompt: fullPrompt
    };

    const uploadedRefs: string[] = [];
    if (params.base64Data) {
      const targetUpload = await uploadMediaIfNeeded(
        client,
        params.base64Data,
        params.mimeType || 'image/jpeg',
        spicyKey
      );
      if ('image_url' in props || (!('reference_image_urls' in props) && !schema)) {
        input.image_url = targetUpload.uri;
      } else {
        uploadedRefs.push(targetUpload.uri);
      }
    }

    if (params.referenceAnchorBase64) {
      const anchorUpload = await uploadMediaIfNeeded(
        client,
        params.referenceAnchorBase64,
        'image/jpeg',
        spicyKey
      );
      uploadedRefs.push(anchorUpload.uri);
    }
    if (params.referenceAnchorUrls) {
      for (const u of params.referenceAnchorUrls) {
        if (u) uploadedRefs.push(u);
      }
    }

    if (uploadedRefs.length > 0 && ('reference_image_urls' in props || resolvedModel.includes('reference-to-video'))) {
      input.reference_image_urls = uploadedRefs;
    } else if (!input.image_url && uploadedRefs.length > 0 && ('image_url' in props || !schema)) {
      input.image_url = uploadedRefs[0];
    }

    const rawRatio = (params.aspectRatio || '16:9').trim().toLowerCase();
    const allowedRatios: string[] | undefined = props.aspect_ratio?.enum;
    if (
      rawRatio &&
      rawRatio !== 'auto' &&
      'aspect_ratio' in props &&
      (!allowedRatios || allowedRatios.includes(rawRatio))
    ) {
      input.aspect_ratio = rawRatio;
    }

    if ('resolution' in props) {
      const allowedRes: string[] | undefined = props.resolution?.enum;
      const desiredVideoRes =
        params.resolution === '4K' ? '4k' : params.resolution === '2K' ? '1080p' : '720p';
      const mappedRes = mapResolutionToEnum(desiredVideoRes, undefined, allowedRes);
      if (mappedRes) input.resolution = mappedRes;
    }

    const task = await client.run({ model: resolvedModel, input }, { timeoutMs: 300000 });
    if (task.state !== 'succeeded') {
      return {
        error: task.errorMessage || `SpicyAPI video task ${task.state} (${task.errorCode || 'generation_failed'})`,
        modelUsed: resolvedModel,
        statusCode: statusForTaskFailure(task)
      };
    }

    const assetUrl = await resolveTaskOutputUrl(client, task);
    if (!assetUrl) {
      return { error: 'SpicyAPI video task succeeded without a video asset', modelUsed: resolvedModel, statusCode: 502 };
    }

    return { url: assetUrl, modelUsed: resolvedModel };
  } catch (err) {
    console.error('SpicyAPI video exception:', err);
    return mapErrorFromException(err, resolvedModel);
  }
}

/**
 * Live catalog query via @spicyapi/sdk (authenticated) + public SpicyAPI catalog fallback.
 */
export async function fetchSpicyModelsLive(rawApiKey?: string): Promise<{
  isLiveQueried: boolean;
  authValid: boolean | null;
  authError?: string;
  liveCount: number;
  matrix: Record<string, ModelCapabilitySpec>;
}> {
  const apiKey = getSpicyApiKey(rawApiKey);
  const enrichedMatrix: Record<string, ModelCapabilitySpec> = { ...MODEL_CAPABILITY_MATRIX };

  let authValid: boolean | null = null;
  let authError: string | undefined;
  let isLiveQueried = false;
  let liveCount = 0;

  const mergeCatalogItems = (items: any[]) => {
    for (const item of items) {
      const id: string | undefined = item.model || item.slug;
      if (!id) continue;

      const existing = enrichedMatrix[id];
      const aspectEnum: string[] | undefined =
        item.inputSchema?.properties?.aspect_ratio?.enum || item.outputSpecs?.aspect_ratio?.enum;
      const resEnum: string[] | undefined =
        item.inputSchema?.properties?.resolution?.enum || item.outputSpecs?.resolution?.enum;
      const maxImg: number | undefined = item.inputSchema?.properties?.image_urls?.maxItems;

      if (existing) {
        enrichedMatrix[id] = {
          ...existing,
          supportedAspectRatios: Array.isArray(aspectEnum) && aspectEnum.length > 0 ? aspectEnum : existing.supportedAspectRatios,
          supportedResolutions: Array.isArray(resEnum) && resEnum.length > 0 ? resEnum : existing.supportedResolutions,
          maxContextImages: typeof maxImg === 'number' ? Math.max(1, maxImg - 1) : existing.maxContextImages
        };
      }
    }
  };

  if (apiKey) {
    try {
      const client = createSpicyClient(apiKey);
      const res = await client.listModels({ includeSchema: true });
      const items = res.items || [];
      authValid = true;
      isLiveQueried = true;
      liveCount = items.length;
      mergeCatalogItems(items);
    } catch (err: any) {
      if (err instanceof SpicyApiError && (err.status === 401 || err.status === 403)) {
        authValid = false;
        authError = err.message || 'Invalid SpicyAPI key';
      } else {
        authError = err instanceof Error ? err.message : 'Failed to query authenticated SpicyAPI catalog';
      }
    }
  }

  // If unauthenticated or authenticated query returned empty, also fetch the live public catalog
  if (!isLiveQueried) {
    try {
      const res = await fetch(SPICY_PUBLIC_CATALOG_URL, { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        const items = json?.data?.items || [];
        if (Array.isArray(items) && items.length > 0) {
          isLiveQueried = true;
          liveCount = items.length;
          mergeCatalogItems(items);
        }
      }
    } catch (e) {
      console.warn('SpicyAPI public catalog fallback failed:', e);
    }
  }

  return {
    isLiveQueried,
    authValid,
    authError,
    liveCount,
    matrix: enrichedMatrix
  };
}
