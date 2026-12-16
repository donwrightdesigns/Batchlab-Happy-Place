'use client';

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  beautifyImage,
  analyzeImage,
  improvePrompt,
  ImageResolution,
  ImageModel,
  ProcessingTier,
  ThinkingLevel,
  OperationMode,
  MediaType,
  VeoOption,
  VideoModel,
  ImageModelOption,
  CharacterContextImage,
  ReferenceAnchor,
  StudioDomain,
  normalizeStudioDomain
} from '@/lib/gemini';
import {
  applyPromptTemplate,
  pickInjection,
  type PromptInjectionsConfig
} from '@/lib/prompts';
import {
  saveToMemory,
  saveBatch,
  compressImage,
  getFullMemoryItem,
  Batch
} from '@/lib/memory';
import { User } from '@/firebase';
import {
  extensionFromMime,
  resolveMediaBlob,
  triggerBlobDownload
} from '@/lib/download';
import { NetworkLogEntry } from './useUserSync';
import { WorkspaceMode } from './useEngineConfig';

export interface ImageVersion {
  id: string;
  url: string;
  prompt?: string;
  timestamp: number;
  label: string;
  mediaType?: MediaType;
  sourceType?: 'original' | 'result';
}

export interface ImageFile {
  id: string;
  file: File;
  preview: string;
  status: 'idle' | 'queued' | 'processing' | 'completed' | 'error';
  result?: string;
  resultPreview?: string;
  error?: string;
  isFavorite?: boolean;
  isReferenceAnchor?: boolean;
  analysis?: string;
  analysisCritique?: string;
  analysisSuggestions?: string[];
  isAnalyzing?: boolean;
  usedAnalysis?: boolean;
  finalPrompt?: string;
  memoryId?: string;
  mediaType?: MediaType;
  reprocessPrompt?: string;
  title?: string;
  textOverlay?: string;
  concept?: string;
  versions?: ImageVersion[];
  activeVersionId?: string;
  selectedContextIds?: string[];
  matrixMeta?: {
    sceneId: string;
    sceneTitle: string;
    characterId: string;
    characterName: string;
    poseId: string;
    poseLabel: string;
  };
}

export interface MatrixBatchConfig {
  scenes: Array<{
    id: string;
    title: string;
    base64: string;
    preview: string;
    file?: File;
  }>;
  characters: Array<{
    id: string;
    name: string;
    notes?: string;
    refs: CharacterContextImage[];
  }>;
  poses: Array<{
    id: string;
    label: string;
    base64: string;
  }>;
  mode: 'full' | 'random';
  randomCharsPerScene: number;
  randomPosesPerChar: number;
  outfitMode: 'scene' | 'character' | 'wardrobe';
  wardrobeRefs?: CharacterContextImage[];
  customDirective?: string;
}

export interface QueueJob {
  taskId: string;
  imageId: string;
  type: 'enhance' | 'create' | 'refine' | 'swap' | 'dressup';
  prompt: string;
  systemInstruction?: string;
  resolution: ImageResolution;
  aspectRatio: any;
  tier: ProcessingTier;
  thinkingLevel?: ThinkingLevel;
  opMode: OperationMode;
  mediaType: MediaType;
  veoOption: VeoOption;
  videoModel: VideoModel;
  choreography?: string;
  referenceAnchor?: ReferenceAnchor | null;
  imageModelOption: ImageModelOption;
  domain?: StudioDomain;
  selectedModel?: string;
  spicyApiKey?: string;
  spicySize?: string;
  spicyQuality?: string;
  sourceType?: 'original' | 'result';
  sourceBase64?: string;
  title?: string;
  textOverlay?: string;
  concept?: string;
  swapMode?: boolean;
  dressUpMode?: boolean;
  maxContextImages?: number;
  contextImagesOverride?: CharacterContextImage[];
  promptInjections?: PromptInjectionsConfig;
  batchSessionId?: string;
  endFrameBase64?: string;
  endFrameMimeType?: string;
  extraVideoFrames?: Array<{ base64: string; mimeType?: string; name?: string }>;
  videoDuration?: string;
  videoResolution?: string;
  videoGenerateAudio?: boolean;
  videoEnableThinking?: boolean;
  videoEnablePromptExpansion?: boolean;
  videoGenerationMode?: 'cost' | 'speed' | 'quality';
  videoSeed?: number | null;
  maskBase64?: string;
}

interface UsePhotoStoreDeps {
  workspaceMode: WorkspaceMode;
  prompt: string;
  setPrompt: (p: string) => void;
  systemInstruction: string;
  resolution: ImageResolution;
  aspectRatio: any;
  setAspectRatio: (ar: any) => void;
  suffix: string;
  concurrencyLimit: number;
  tier: ProcessingTier;
  thinkingLevel: ThinkingLevel;
  opMode: OperationMode;
  setOpMode: (m: OperationMode) => void;
  mediaType: MediaType;
  setMediaType: (m: MediaType) => void;
  imageModelOption: ImageModelOption;
  setImageModelOption: (o: ImageModelOption) => void;
  studioDomain: StudioDomain;
  promptInjections: PromptInjectionsConfig;
  selectedModel: string;
  spicyApiKey: string;
  spicySize: string;
  spicyQuality: string;
  maxContextImages: number;
  videoModel: VideoModel;
  setVideoModel: (m: VideoModel) => void;
  veoOption: VeoOption;
  choreography: string;
  setChoreography: (c: string) => void;
  videoDuration?: string;
  videoResolution?: string;
  videoGenerateAudio?: boolean;
  videoEnableThinking?: boolean;
  videoEnablePromptExpansion?: boolean;
  videoGenerationMode?: 'cost' | 'speed' | 'quality';
  videoSeed?: number | null;
  characterContextEnabled: boolean;
  activeContextImages: CharacterContextImage[];
  characterNotes: string;
  swapDirective: string;
  activeClothingImages?: CharacterContextImage[];
  outfitNotes?: string;
  dressUpDirective?: string;
  user: User | null;
  debouncedSync: (userId: string) => void;
  addNetworkLog: (
    type: string,
    message: string,
    status?: 'pending' | 'success' | 'error'
  ) => string;
  updateNetworkLog: (
    id: string,
    status: 'success' | 'error',
    message?: string
  ) => void;
  userLogs?: NetworkLogEntry[];
}

/**
 * Object URLs are held by the document until explicitly revoked. In a 50-image
 * batch the originals alone are hundreds of MB, so every path that drops an
 * image must release its URLs. Only blob: handles need releasing.
 */
function revokeIfBlob(url?: string | null) {
  if (url && url.startsWith('blob:')) {
    try { URL.revokeObjectURL(url); } catch { /* already revoked */ }
  }
}

/** Releases every blob URL an image holds, deduped so shared handles go once. */
function revokeImageUrls(images: ImageFile[]) {
  const seen = new Set<string>();
  const drop = (url?: string) => {
    if (url && url.startsWith('blob:') && !seen.has(url)) { seen.add(url); revokeIfBlob(url); }
  };
  for (const img of images) {
    drop(img.preview); drop(img.resultPreview);
    for (const v of img.versions || []) drop(v.url);
  }
}

export function usePhotoStore(deps: UsePhotoStoreDeps) {
  const {
    workspaceMode,
    prompt,
    setPrompt,
    systemInstruction,
    resolution,
    aspectRatio,
    setAspectRatio,
    suffix,
    concurrencyLimit,
    tier,
    thinkingLevel,
    opMode,
    setOpMode,
    mediaType,
    setMediaType,
    imageModelOption,
    setImageModelOption,
    studioDomain,
    promptInjections,
    selectedModel,
    spicyApiKey,
    spicySize,
    spicyQuality,
    maxContextImages,
    videoModel,
    setVideoModel,
    veoOption,
    choreography,
    setChoreography,
    videoDuration = '5s',
    videoResolution = '768p',
    videoGenerateAudio = true,
    videoEnableThinking = false,
    videoEnablePromptExpansion = false,
    videoGenerationMode = 'speed',
    videoSeed = null,
    characterContextEnabled,
    activeContextImages,
    characterNotes,
    swapDirective,
    activeClothingImages = [],
    outfitNotes = '',
    dressUpDirective = '',
    user,
    debouncedSync,
    addNetworkLog,
    updateNetworkLog
  } = deps;

  const model: ImageModel = 'nano-2';

  const [images, setImages] = useState<ImageFile[]>([]);
  const [pendingImages, setPendingImages] = useState<ImageFile[]>([]);
  const [selectedImage, setSelectedImage] = useState<ImageFile | null>(null);
  const [refineSource, setRefineSource] = useState<'original' | 'result'>('original');
  const [referenceAnchor, setReferenceAnchor] = useState<ImageFile | null>(null);
  const [processedCount, setProcessedCount] = useState(0);
  const [totalToProcess, setTotalToProcess] = useState(0);
  const [galleryFilter, setGalleryFilter] = useState<
    'all' | 'completed' | 'processing' | 'error'
  >('all');
  const [showSlider, setShowSlider] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<string | null>(null);
  const [analysisSuggestions, setAnalysisSuggestions] = useState<string[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isImprovingPrompt, setIsImprovingPrompt] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isQueuePaused, setIsQueuePaused] = useState(false);
  const [showAddressPrompt, setShowAddressPrompt] = useState(false);
  const [propertyAddress, setPropertyAddress] = useState('');

  const imagesRef = useRef(images);
  useEffect(() => {
    imagesRef.current = images;
  }, [images]);

  const queueRef = useRef<QueueJob[]>([]);
  const isQueuePausedRef = useRef(false);
  const activeWorkersRef = useRef<number>(0);
  const batchSessionsRef = useRef<Map<string, Batch>>(new Map());
  const batchMutexRef = useRef<Promise<void>>(Promise.resolve());

  /**
   * Always points at the newest runQueue. A worker's `finally` used to re-enter
   * through the copy captured when that worker started, so every continuation
   * in a long batch ran against the configuration live when the batch began:
   * concurrency changes did nothing until the queue drained, and signing in
   * mid-batch left `user` null, so nothing after that point synced.
   */
  const runQueueRef = useRef<() => void>(() => {});

  const startBatchSession = useCallback(
    (opts: {
      title: string;
      prompt?: string;
      systemInstruction?: string;
      address?: string;
      tags?: string[];
    }): string => {
      const id = crypto.randomUUID();
      const session: Batch = {
        id,
        timestamp: Date.now(),
        title: opts.title.slice(0, 200),
        address: opts.address?.trim() || undefined,
        imageIds: [],
        thumbnails: [],
        tags: opts.tags?.filter(Boolean),
        prompt: opts.prompt,
        systemInstruction: opts.systemInstruction
      };
      batchSessionsRef.current.set(id, session);
      return id;
    },
    []
  );

  const appendToBatchSession = useCallback(
    async (batchSessionId: string, memoryId: string, mediaSource?: string) => {
      const thumb =
        mediaSource && !mediaSource.startsWith('data:video/')
          ? await compressImage(mediaSource, 360, 0.72)
          : '';

      await (batchMutexRef.current = batchMutexRef.current
        .then(async () => {
          const existing = batchSessionsRef.current.get(batchSessionId);
          if (!existing) return;

          const nextIds = existing.imageIds.includes(memoryId)
            ? existing.imageIds
            : [...existing.imageIds, memoryId];
          const nextThumbs =
            thumb && existing.thumbnails.length < 12
              ? [...existing.thumbnails, thumb]
              : existing.thumbnails;

          const updated: Batch = {
            ...existing,
            imageIds: nextIds,
            thumbnails: nextThumbs
          };
          batchSessionsRef.current.set(batchSessionId, updated);
          await saveBatch(updated);
        })
        .catch((err) => console.warn('Failed to update batch session:', err)));
    },
    []
  );

  const dataUrlToBlobUrl = useCallback(async (dataUrl: string) => {
    try {
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      return URL.createObjectURL(blob);
    } catch (e) {
      console.error('Blob conversion failed:', e);
      return dataUrl;
    }
  }, []);

  const fileToBase64 = useCallback((file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = (error) => reject(error);
    });
  }, []);

  const openImageDetail = useCallback((img: ImageFile) => {
    const versions: ImageVersion[] =
      img.versions && img.versions.length > 0
        ? img.versions
        : [
            {
              id: 'original',
              url: img.preview,
              prompt: 'Original raw photo',
              timestamp: Date.now() - 10000,
              label: 'Original',
              mediaType: 'image',
              sourceType: 'original'
            },
            ...(img.resultPreview
              ? [
                  {
                    id: 'v1',
                    url: img.resultPreview,
                    prompt: img.finalPrompt || 'Enhanced version',
                    timestamp: Date.now() - 5000,
                    label: 'v1',
                    mediaType: img.mediaType || 'image',
                    sourceType: 'original' as const
                  }
                ]
              : [])
          ];

    const activeVerId =
      img.activeVersionId ||
      (img.resultPreview ? versions[versions.length - 1]?.id || 'v1' : 'original');

    const hydratedImg: ImageFile = {
      ...img,
      versions,
      activeVersionId: activeVerId,
      reprocessPrompt: img.reprocessPrompt || ''
    };

    setSelectedImage(hydratedImg);
    setShowSlider(false);
    setAnalysisResult(img.analysis || null);
    setAnalysisSuggestions(img.analysisSuggestions || []);
    setIsAnalyzing(!!img.isAnalyzing);
    setRefineSource(activeVerId === 'original' ? 'original' : 'result');
  }, []);

  const filteredImages = useMemo(
    () =>
      images.filter((img) => {
        if (galleryFilter === 'all') return true;
        return img.status === galleryFilter;
      }),
    [images, galleryFilter]
  );

  const goToNextImage = useCallback(() => {
    if (!selectedImage || filteredImages.length === 0) return;
    const currentIndex = filteredImages.findIndex((img) => img.id === selectedImage.id);
    if (currentIndex === -1) return;
    const nextIndex = (currentIndex + 1) % filteredImages.length;
    openImageDetail(filteredImages[nextIndex]);
  }, [selectedImage, filteredImages, openImageDetail]);

  const goToPreviousImage = useCallback(() => {
    if (!selectedImage || filteredImages.length === 0) return;
    const currentIndex = filteredImages.findIndex((img) => img.id === selectedImage.id);
    if (currentIndex === -1) return;
    const prevIndex = (currentIndex - 1 + filteredImages.length) % filteredImages.length;
    openImageDetail(filteredImages[prevIndex]);
  }, [selectedImage, filteredImages, openImageDetail]);

  const handleAnalyze = useCallback(
    async (imgId?: string) => {
      const targetId = imgId || selectedImage?.id;
      if (!targetId) return;

      setImages((prev) =>
        prev.map((img) => (img.id === targetId ? { ...img, isAnalyzing: true } : img))
      );
      if (selectedImage?.id === targetId) {
        setIsAnalyzing(true);
      }

      try {
        const img =
          imagesRef.current.find((i) => i.id === targetId) ||
          pendingImages.find((i) => i.id === targetId);
        if (!img) return;

        const base64 = await fileToBase64(img.file);
        const result = await analyzeImage(base64, promptInjections.analyzeSystemPrompt);

        const analysisText = typeof result === 'string' ? result : result.text || '';
        const critiqueText =
          typeof result === 'object' && result.critique ? result.critique : analysisText;
        const suggestions =
          typeof result === 'object' && Array.isArray(result.suggestions)
            ? result.suggestions
            : [];

        setImages((prev) =>
          prev.map((i) =>
            i.id === targetId
              ? {
                  ...i,
                  analysis: analysisText,
                  analysisCritique: critiqueText,
                  analysisSuggestions: suggestions,
                  isAnalyzing: false
                }
              : i
          )
        );
        if (selectedImage?.id === targetId) {
          setAnalysisResult(analysisText);
          setAnalysisSuggestions(suggestions);
          setSelectedImage((prev) =>
            prev && prev.id === targetId
              ? {
                  ...prev,
                  analysis: analysisText,
                  analysisCritique: critiqueText,
                  analysisSuggestions: suggestions,
                  isAnalyzing: false
                }
              : prev
          );
        }
      } catch (error) {
        console.error('Analysis failed:', error);
        setImages((prev) =>
          prev.map((i) => (i.id === targetId ? { ...i, isAnalyzing: false } : i))
        );
      } finally {
        if (selectedImage?.id === targetId) {
          setIsAnalyzing(false);
        }
      }
    },
    [selectedImage, pendingImages, fileToBase64, promptInjections.analyzeSystemPrompt]
  );

  const handleAnalyzeAll = useCallback(async () => {
    if (imagesRef.current.length === 0) return;
    const imagesToAnalyze = imagesRef.current.filter(
      (img) => !img.analysis && !img.isAnalyzing
    );
    for (const img of imagesToAnalyze) {
      await handleAnalyze(img.id);
    }
  }, [handleAnalyze]);

  const handleAnalyzeSelected = useCallback(
    async (selectedIds: string[]) => {
      if (!selectedIds || selectedIds.length === 0) return;
      const imagesToAnalyze = imagesRef.current.filter(
        (img) => selectedIds.includes(img.id) && !img.analysis && !img.isAnalyzing
      );
      for (const img of imagesToAnalyze) {
        await handleAnalyze(img.id);
      }
    },
    [handleAnalyze]
  );

  const onDrop = useCallback(
    (acceptedFiles: File[]) => {
      const newImages = acceptedFiles.map((file) => ({
        id: crypto.randomUUID(),
        file,
        preview: URL.createObjectURL(file),
        status: 'idle' as const,
        mediaType: file.type.startsWith('video/')
          ? ('video' as const)
          : ('image' as const)
      }));

      // Skip real estate address modal when working in Character Swap or Video modes
      if (imagesRef.current.length === 0 && workspaceMode === 'photo') {
        setPendingImages((prev) => [...prev, ...newImages]);
        setShowAddressPrompt(true);
      } else {
        setImages((prev) => [...prev, ...newImages]);
      }
    },
    [workspaceMode]
  );

  const removeImage = useCallback(
    (id: string) => {
      const imgToRemove = imagesRef.current.find((img) => img.id === id);
      // Previously only resultPreview was released, so the far larger original
      // upload blob leaked on every removal. Matrix outputs can share one
      // source blob across many tiles, though, so a URL is only released once
      // no surviving image still points at it - otherwise deleting one tile
      // blanks its siblings.
      if (imgToRemove) {
        const survivors = imagesRef.current.filter((img) => img.id !== id);
        const stillUsed = new Set<string>();
        for (const img of survivors) {
          if (img.preview) stillUsed.add(img.preview);
          if (img.resultPreview) stillUsed.add(img.resultPreview);
          for (const v of img.versions || []) if (v.url) stillUsed.add(v.url);
        }
        const orphaned: ImageFile = {
          ...imgToRemove,
          preview: stillUsed.has(imgToRemove.preview) ? '' : imgToRemove.preview,
          resultPreview: imgToRemove.resultPreview && stillUsed.has(imgToRemove.resultPreview)
            ? undefined
            : imgToRemove.resultPreview,
          versions: (imgToRemove.versions || []).filter((v) => !stillUsed.has(v.url))
        };
        revokeImageUrls([orphaned]);
      }
      setImages((prev) => prev.filter((img) => img.id !== id));
      if (selectedImage?.id === id) setSelectedImage(null);
    },
    [selectedImage]
  );

  const handleImprovePrompt = useCallback(
    async (
      inputPrompt: string,
      mode: 'create' | 'edit' = 'create',
      category: string = 'general'
    ): Promise<string> => {
      if (!inputPrompt || !inputPrompt.trim()) return inputPrompt;
      setIsImprovingPrompt(true);
      try {
        const improved = await improvePrompt(
          inputPrompt,
          mode,
          category,
          promptInjections.improvePromptSystemPrompt
        );
        return improved;
      } catch (e) {
        console.error('Failed to improve prompt:', e);
        return inputPrompt;
      } finally {
        setIsImprovingPrompt(false);
      }
    },
    [promptInjections.improvePromptSystemPrompt]
  );

  const runQueue = useCallback(async () => {
    if (isQueuePausedRef.current || queueRef.current.length === 0) return;

    while (
      !isQueuePausedRef.current &&
      activeWorkersRef.current < concurrencyLimit &&
      queueRef.current.length > 0
    ) {
      const job = queueRef.current.shift();
      if (!job) break;

      activeWorkersRef.current++;

      (async (currentJob: QueueJob) => {
        const targetId = currentJob.imageId;
        const logId = addNetworkLog(
          currentJob.type === 'create'
            ? 'Prompt Generation'
            : currentJob.type === 'swap'
              ? 'Character Swap'
              : currentJob.type === 'dressup'
                ? 'Virtual Dress-Up'
                : 'Image Enhancement',
          `Processing ${currentJob.title || 'image'}...`
        );

        setImages((prev) =>
          prev.map((img) =>
            img.id === targetId
              ? {
                  ...img,
                  status: 'processing',
                  finalPrompt: currentJob.prompt,
                  error: undefined
                }
              : img
          )
        );
        setSelectedImage((prev) =>
          prev && prev.id === targetId
            ? {
                ...prev,
                status: 'processing',
                finalPrompt: currentJob.prompt,
                error: undefined
              }
            : prev
        );

        try {
          const memoryId = crypto.randomUUID();
          let base64 = currentJob.sourceBase64 || '';
          const currentImg = imagesRef.current.find((i) => i.id === targetId);
          const isUnrenderedSvgPlaceholder =
            Boolean(currentImg?.preview?.startsWith('data:image/svg')) &&
            !currentImg?.result;

          if (currentJob.type !== 'create' && !isUnrenderedSvgPlaceholder && !base64) {
            if (currentJob.sourceType === 'result' && currentImg?.memoryId) {
              const fullItem = await getFullMemoryItem(currentImg.memoryId);
              base64 =
                fullItem?.editedImage ||
                (currentImg.file ? await fileToBase64(currentImg.file) : '');
            } else if (currentImg?.file) {
              base64 = await fileToBase64(currentImg.file);
            }
          }

          const effectiveCap = currentJob.maxContextImages || maxContextImages || 10;
          const activeContext = currentJob.contextImagesOverride
            ? currentJob.contextImagesOverride
            : characterContextEnabled
              ? (activeContextImages || []).slice(0, effectiveCap)
              : [];

          const isCreateMode =
            currentJob.type === 'create' ||
            currentJob.opMode === 'create' ||
            isUnrenderedSvgPlaceholder ||
            !base64;

          const activeInjections = currentJob.promptInjections || promptInjections;
          const notesTpl = pickInjection(activeInjections, 'characterNotesWrapper').trim();
          const notesBlock =
            currentJob.swapMode && characterNotes.trim() && notesTpl
              ? applyPromptTemplate(notesTpl, { notes: characterNotes.trim() })
              : currentJob.dressUpMode && outfitNotes.trim()
                ? `[Outfit & Styling Fit Notes: ${outfitNotes.trim()}]`
                : '';
          const effectivePrompt = notesBlock
            ? `${currentJob.prompt}\n${notesBlock}`
            : currentJob.prompt;

          const result = await beautifyImage(
            base64,
            effectivePrompt,
            currentJob.resolution,
            model,
            currentJob.aspectRatio,
            currentJob.systemInstruction,
            currentJob.tier,
            isCreateMode ? 'create' : 'edit',
            currentJob.mediaType,
            currentJob.videoModel || currentJob.veoOption || 'omni',
            currentJob.imageModelOption,
            activeContext,
            4,
            currentJob.videoModel || 'pvid',
            currentJob.choreography,
            currentJob.referenceAnchor,
            normalizeStudioDomain(currentJob.domain || studioDomain),
            currentJob.selectedModel || selectedModel,
            currentJob.spicyApiKey || spicyApiKey,
            currentJob.spicySize || spicySize,
            currentJob.spicyQuality || spicyQuality,
            effectiveCap,
            !!currentJob.swapMode,
            activeInjections,
            !!currentJob.dressUpMode,
            currentJob.thinkingLevel || thinkingLevel || 'medium',
            currentJob.mediaType === 'video'
              ? {
                  endFrameBase64: currentJob.endFrameBase64,
                  endFrameMimeType: currentJob.endFrameMimeType,
                  extraFrames: currentJob.extraVideoFrames,
                  duration: currentJob.videoDuration || videoDuration,
                  videoResolution: currentJob.videoResolution || videoResolution,
                  generateAudio:
                    currentJob.videoGenerateAudio !== undefined
                      ? currentJob.videoGenerateAudio
                      : videoGenerateAudio,
                  enableThinking:
                    currentJob.videoEnableThinking !== undefined
                      ? currentJob.videoEnableThinking
                      : videoEnableThinking,
                  enablePromptExpansion:
                    currentJob.videoEnablePromptExpansion !== undefined
                      ? currentJob.videoEnablePromptExpansion
                      : videoEnablePromptExpansion,
                  generationMode:
                    currentJob.videoGenerationMode || videoGenerationMode,
                  seed:
                    currentJob.videoSeed !== undefined ? currentJob.videoSeed : videoSeed
                }
              : undefined,
            currentJob.maskBase64
          );

          let finalResult = result;
          if (base64 && currentJob.mediaType === 'image') {
            try {
              // Lazily imported so piexifjs stays out of the initial bundle.
              // It is CommonJS, so normalize the interop shape.
              const piexifMod: any = await import('piexifjs');
              const piexif = piexifMod.default ?? piexifMod;
              const exifObj = piexif.load(base64);
              const exifStr = piexif.dump(exifObj);
              finalResult = piexif.insert(exifStr, result);
            } catch {
              // Ignore EXIF copy failures for non-JPEG outputs
            }
          }

          const blobUrl = await dataUrlToBlobUrl(finalResult);
          const existingImg = imagesRef.current.find((i) => i.id === targetId);

          const existingVersions: ImageVersion[] =
            existingImg?.versions && existingImg.versions.length > 0
              ? existingImg.versions
              : [
                  {
                    id: 'original',
                    url: existingImg?.preview || blobUrl,
                    prompt: 'Original raw photo',
                    timestamp: Date.now() - 5000,
                    label: 'Original',
                    mediaType: 'image' as MediaType,
                    sourceType: 'original' as const
                  }
                ];

          const vCount = existingVersions.filter((v) => v.id !== 'original').length + 1;
          const newVersionId = `v${vCount}`;
          const newVersion: ImageVersion = {
            id: newVersionId,
            url: blobUrl,
            prompt: currentJob.prompt,
            timestamp: Date.now(),
            label: `v${vCount}`,
            mediaType: currentJob.mediaType,
            sourceType: currentJob.sourceType || 'original'
          };

          const updatedVersions = [...existingVersions, newVersion];

          const updatedImg: ImageFile = {
            ...(existingImg || {
              id: targetId,
              file: new File([], (currentJob.title || 'generated') + '.png', {
                type: 'image/png'
              }),
              preview: blobUrl
            }),
            id: targetId,
            status: 'completed',
            finalPrompt: currentJob.prompt,
            resultPreview: blobUrl,
            result: finalResult,
            memoryId,
            mediaType: currentJob.mediaType,
            versions: updatedVersions,
            activeVersionId: newVersionId
          };

          setImages((prev) =>
            prev.map((img) => (img.id === targetId ? updatedImg : img))
          );
          setSelectedImage((prev) =>
            prev && prev.id === targetId ? updatedImg : prev
          );
          setProcessedCount((prev) => prev + 1);

          await saveToMemory({
            id: memoryId,
            timestamp: Date.now(),
            prompt: currentJob.prompt,
            title: currentJob.title,
            textOverlay: currentJob.textOverlay,
            concept: currentJob.concept,
            systemInstruction: currentJob.systemInstruction,
            status: 'completed',
            originalImage: base64,
            editedImage: finalResult,
            mediaType: currentJob.mediaType,
            settings: {
              prompt: currentJob.prompt,
              resolution: currentJob.resolution,
              model: currentJob.selectedModel || selectedModel,
              aspectRatio: currentJob.aspectRatio
            }
          });

          if (currentJob.batchSessionId) {
            await appendToBatchSession(currentJob.batchSessionId, memoryId, finalResult);
          }

          if (user) debouncedSync(user.uid);
          updateNetworkLog(
            logId,
            'success',
            `Successfully processed ${currentJob.title || 'item'}`
          );
        } catch (err: any) {
          console.error('Queue task error for image:', targetId, err);
          const errMsg = err.message || 'Processing failed';

          setImages((prev) =>
            prev.map((img) =>
              img.id === targetId ? { ...img, status: 'error', error: errMsg } : img
            )
          );
          setSelectedImage((prev) =>
            prev && prev.id === targetId
              ? { ...prev, status: 'error', error: errMsg }
              : prev
          );
          updateNetworkLog(
            logId,
            'error',
            `Failed ${currentJob.title || 'item'}: ${errMsg}`
          );
        } finally {
          activeWorkersRef.current--;
          runQueueRef.current();
        }
      })(job);
    }
  }, [
    concurrencyLimit,
    characterContextEnabled,
    activeContextImages,
    characterNotes,
    outfitNotes,
    maxContextImages,
    fileToBase64,
    dataUrlToBlobUrl,
    user,
    debouncedSync,
    addNetworkLog,
    updateNetworkLog,
    studioDomain,
    promptInjections,
    selectedModel,
    spicyApiKey,
    spicySize,
    spicyQuality,
    thinkingLevel,
    videoDuration,
    videoResolution,
    videoGenerateAudio,
    videoEnableThinking,
    videoEnablePromptExpansion,
    videoGenerationMode,
    videoSeed,
    model,
    appendToBatchSession
  ]);

  // Refresh on every commit so in-flight workers re-enter the current version.
  // Without this the ref keeps its no-op initial value and the queue never runs.
  useEffect(() => {
    runQueueRef.current = runQueue;
  });

  const enqueueJobs = useCallback(
    (jobs: QueueJob[]) => {
      if (jobs.length === 0) return;
      queueRef.current.push(...jobs);
      setTotalToProcess((prev) => prev + jobs.length);
      runQueueRef.current();
    },
    []
  );

  const buildRefAnchorParam = useCallback((): ReferenceAnchor | null => {
    if (!referenceAnchor) return null;
    const rawB64 = referenceAnchor.result || referenceAnchor.preview || '';
    if (!rawB64 || rawB64.startsWith('data:image/svg')) return null;
    return {
      id: referenceAnchor.id,
      name: referenceAnchor.title || referenceAnchor.file?.name || 'Anchor',
      base64: rawB64,
      preview: referenceAnchor.resultPreview || referenceAnchor.preview
    };
  }, [referenceAnchor]);

  const processBatch = useCallback(
    async (selectedIds?: string[]) => {
      const targetImages = imagesRef.current.filter((img) => {
        if (img.status === 'processing' || img.status === 'queued') return false;
        if (selectedIds && selectedIds.length > 0) {
          return selectedIds.includes(img.id);
        }
        if (workspaceMode === 'video') {
          // Allow animating completed still edits into video, while skipping already-rendered videos
          return !(img.status === 'completed' && img.mediaType === 'video');
        }
        return img.status !== 'completed';
      });
      if (targetImages.length === 0) return;

      setImages((prev) =>
        prev.map((img) =>
          targetImages.some((t) => t.id === img.id)
            ? { ...img, status: 'queued', error: undefined }
            : img
        )
      );

      const refAnchorParam = buildRefAnchorParam();
      const isSwapWorkspace = workspaceMode === 'swap';
      const isDressUpWorkspace = workspaceMode === 'dressup';
      const basePrompt = isSwapWorkspace
        ? swapDirective
        : isDressUpWorkspace
          ? dressUpDirective
          : prompt;

      const timeLabel = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit'
      });
      const modeTitle = isSwapWorkspace
        ? 'Character Swap'
        : isDressUpWorkspace
          ? 'Virtual Dress-Up'
          : workspaceMode === 'video'
            ? 'Video Motion'
            : 'Photo Batch';
      const sessionTitle = propertyAddress.trim()
        ? `${propertyAddress.trim()} (${targetImages.length})`
        : `${modeTitle} (${targetImages.length}) — ${timeLabel}`;
      const batchSessionId = startBatchSession({
        title: sessionTitle,
        prompt: basePrompt,
        systemInstruction,
        address: propertyAddress,
        tags: [modeTitle, resolution]
      });

      const jobs: QueueJob[] = targetImages.map((img) => {
        const isPlaceholderCard =
          Boolean(img.preview?.startsWith('data:image/svg')) && !img.result;
        return {
          taskId: crypto.randomUUID(),
          imageId: img.id,
          type: isPlaceholderCard
            ? 'create'
            : isSwapWorkspace
              ? 'swap'
              : isDressUpWorkspace
                ? 'dressup'
                : 'enhance',
          prompt: img.reprocessPrompt || img.finalPrompt || basePrompt,
          systemInstruction,
          resolution,
          aspectRatio,
          tier,
          opMode: isPlaceholderCard ? 'create' : 'edit',
          mediaType: workspaceMode === 'video' ? 'video' : img.mediaType || mediaType,
          veoOption,
          videoModel,
          choreography,
          referenceAnchor: refAnchorParam,
          imageModelOption,
          domain: studioDomain,
          selectedModel,
          spicyApiKey,
          spicySize,
          spicyQuality,
          title: img.title || img.file.name,
          textOverlay: img.textOverlay,
          concept: img.concept,
          swapMode: isPlaceholderCard ? false : isSwapWorkspace,
          dressUpMode: isPlaceholderCard ? false : isDressUpWorkspace,
          contextImagesOverride: isDressUpWorkspace ? activeClothingImages : undefined,
          maxContextImages,
          videoDuration: workspaceMode === 'video' ? videoDuration : undefined,
          videoResolution: workspaceMode === 'video' ? videoResolution : undefined,
          videoGenerateAudio: workspaceMode === 'video' ? videoGenerateAudio : undefined,
          videoEnableThinking: workspaceMode === 'video' ? videoEnableThinking : undefined,
          videoEnablePromptExpansion:
            workspaceMode === 'video' ? videoEnablePromptExpansion : undefined,
          videoGenerationMode:
            workspaceMode === 'video' ? videoGenerationMode : undefined,
          videoSeed: workspaceMode === 'video' ? videoSeed : undefined,
          batchSessionId
        };
      });

      enqueueJobs(jobs);
    },
    [
      workspaceMode,
      swapDirective,
      dressUpDirective,
      prompt,
      systemInstruction,
      resolution,
      aspectRatio,
      tier,
      mediaType,
      veoOption,
      videoModel,
      choreography,
      videoDuration,
      videoResolution,
      videoGenerateAudio,
      videoEnableThinking,
      videoEnablePromptExpansion,
      videoGenerationMode,
      videoSeed,
      buildRefAnchorParam,
      imageModelOption,
      studioDomain,
      selectedModel,
      spicyApiKey,
      spicySize,
      spicyQuality,
      activeClothingImages,
      maxContextImages,
      propertyAddress,
      startBatchSession,
      enqueueJobs
    ]
  );

  const processSwapBatch = useCallback(
    async (selectedIds?: string[], directiveOverride?: string) => {
      const targetImages = imagesRef.current.filter((img) =>
        selectedIds && selectedIds.length > 0
          ? selectedIds.includes(img.id) &&
            img.status !== 'processing' &&
            img.status !== 'queued'
          : img.status !== 'processing' && img.status !== 'queued'
      );
      if (targetImages.length === 0) return;

      setImages((prev) =>
        prev.map((img) =>
          targetImages.some((t) => t.id === img.id)
            ? { ...img, status: 'queued', error: undefined }
            : img
        )
      );

      const refAnchorParam = buildRefAnchorParam();
      const effectivePrompt = directiveOverride?.trim() || swapDirective;

      const swapTimeLabel = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit'
      });
      const swapSessionId = startBatchSession({
        title: `Character Swap (${targetImages.length}) — ${swapTimeLabel}`,
        prompt: effectivePrompt,
        systemInstruction,
        tags: ['Char Swap', resolution]
      });

      const jobs: QueueJob[] = targetImages.map((img) => ({
        taskId: crypto.randomUUID(),
        imageId: img.id,
        type: 'swap',
        prompt: img.reprocessPrompt || effectivePrompt,
        systemInstruction,
        resolution,
        aspectRatio,
        tier,
        opMode: 'edit',
        mediaType: 'image',
        veoOption,
        videoModel,
        choreography,
        referenceAnchor: refAnchorParam,
        imageModelOption,
        domain: studioDomain === 'none' ? 'none' : 'portrait',
        selectedModel,
        spicyApiKey,
        spicySize,
        spicyQuality,
        title: img.title || img.file.name,
        textOverlay: img.textOverlay,
        concept: img.concept,
        swapMode: true,
        maxContextImages,
        contextImagesOverride: activeContextImages,
        promptInjections,
        batchSessionId: swapSessionId
      }));

      enqueueJobs(jobs);
    },
    [
      swapDirective,
      systemInstruction,
      resolution,
      aspectRatio,
      tier,
      veoOption,
      videoModel,
      choreography,
      buildRefAnchorParam,
      imageModelOption,
      studioDomain,
      selectedModel,
      spicyApiKey,
      spicySize,
      spicyQuality,
      maxContextImages,
      activeContextImages,
      promptInjections,
      startBatchSession,
      enqueueJobs
    ]
  );

  const processDressUpBatch = useCallback(
    async (selectedIds?: string[], directiveOverride?: string) => {
      const targetImages = imagesRef.current.filter((img) =>
        selectedIds && selectedIds.length > 0
          ? selectedIds.includes(img.id) &&
            img.status !== 'processing' &&
            img.status !== 'queued'
          : img.status !== 'processing' && img.status !== 'queued'
      );
      if (targetImages.length === 0) return;

      setImages((prev) =>
        prev.map((img) =>
          targetImages.some((t) => t.id === img.id)
            ? { ...img, status: 'queued', error: undefined }
            : img
        )
      );

      const refAnchorParam = buildRefAnchorParam();
      const effectivePrompt = directiveOverride?.trim() || dressUpDirective;
      const dressTimeLabel = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit'
      });
      const dressSessionId = startBatchSession({
        title: `Virtual Dress-Up (${targetImages.length}) — ${dressTimeLabel}`,
        prompt: effectivePrompt,
        systemInstruction,
        tags: ['Dress-Up', resolution]
      });

      const jobs: QueueJob[] = targetImages.map((img) => ({
        taskId: crypto.randomUUID(),
        imageId: img.id,
        type: 'dressup',
        prompt: img.reprocessPrompt || effectivePrompt,
        systemInstruction,
        resolution,
        aspectRatio,
        tier,
        opMode: 'edit',
        mediaType: 'image',
        veoOption,
        videoModel,
        choreography,
        referenceAnchor: refAnchorParam,
        imageModelOption,
        domain: studioDomain === 'none' ? 'none' : 'portrait',
        selectedModel,
        spicyApiKey,
        spicySize,
        spicyQuality,
        title: img.title || img.file.name,
        textOverlay: img.textOverlay,
        concept: img.concept,
        dressUpMode: true,
        maxContextImages,
        contextImagesOverride: activeClothingImages,
        promptInjections,
        batchSessionId: dressSessionId
      }));

      enqueueJobs(jobs);
    },
    [
      dressUpDirective,
      systemInstruction,
      resolution,
      aspectRatio,
      tier,
      veoOption,
      videoModel,
      choreography,
      buildRefAnchorParam,
      imageModelOption,
      studioDomain,
      selectedModel,
      spicyApiKey,
      spicySize,
      spicyQuality,
      maxContextImages,
      activeClothingImages,
      promptInjections,
      startBatchSession,
      enqueueJobs
    ]
  );

  const processMatrixBatch = useCallback(
    async (config: MatrixBatchConfig) => {
      const {
        scenes,
        characters,
        poses,
        mode,
        randomCharsPerScene,
        randomPosesPerChar,
        outfitMode,
        wardrobeRefs = [],
        customDirective = ''
      } = config;

      if (scenes.length === 0 || characters.length === 0 || poses.length === 0) return;

      const shuffleArray = <T,>(arr: T[]): T[] => {
        const copy = [...arr];
        for (let i = copy.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [copy[i], copy[j]] = [copy[j], copy[i]];
        }
        return copy;
      };

      const combinations: Array<{
        scene: MatrixBatchConfig['scenes'][number];
        character: MatrixBatchConfig['characters'][number];
        pose: MatrixBatchConfig['poses'][number];
      }> = [];

      if (mode === 'full') {
        for (const scene of scenes) {
          for (const character of characters) {
            for (const pose of poses) {
              combinations.push({ scene, character, pose });
            }
          }
        }
      } else {
        const charCap = Math.max(1, Math.min(randomCharsPerScene, characters.length));
        const poseCap = Math.max(1, Math.min(randomPosesPerChar, poses.length));
        for (const scene of scenes) {
          const sampledChars =
            charCap >= characters.length
              ? characters
              : shuffleArray(characters).slice(0, charCap);
          for (const character of sampledChars) {
            const sampledPoses =
              poseCap >= poses.length ? poses : shuffleArray(poses).slice(0, poseCap);
            for (const pose of sampledPoses) {
              combinations.push({ scene, character, pose });
            }
          }
        }
      }

      if (combinations.length === 0) return;

      const timeLabel = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit'
      });
      const matrixSessionId = startBatchSession({
        title: `Matrix Batch (${combinations.length}) — ${timeLabel}`,
        prompt:
          customDirective.trim() ||
          `${scenes.length} Scenes × ${characters.length} Characters × ${poses.length} Poses (${mode === 'full' ? 'Full Matrix' : 'Randomizer'})`,
        systemInstruction,
        tags: ['Matrix', mode === 'full' ? 'Full Matrix' : 'Randomizer', resolution]
      });

      const refAnchorParam = buildRefAnchorParam();
      const effectiveCap = Math.max(3, maxContextImages || 10);

      const newImageFiles: ImageFile[] = [];
      const jobs: QueueJob[] = [];

      for (let idx = 0; idx < combinations.length; idx++) {
        const { scene, character, pose } = combinations[idx];
        const imageId = crypto.randomUUID();

        const cleanScene =
          scene.title.replace(/\.[^/.]+$/, '').replace(/[^\w.-]/g, '_') || 'Scene';
        const cleanChar = character.name.replace(/[^\w.-]/g, '_') || 'Character';
        const cleanPose = pose.label.replace(/[^\w.-]/g, '_') || 'Pose';
        const structuredFilename = `${cleanScene}__${cleanChar}__${cleanPose}.jpg`;
        const displayTitle = `${scene.title.replace(/\.[^/.]+$/, '')} · ${character.name} · ${pose.label}`;

        const dummyFile = new File([], structuredFilename, {
          type: 'image/jpeg'
        });

        // Build per-job context array: Character Identity Refs + Pose Diagram Ref + Optional Wardrobe Refs
        const activeWardrobe =
          outfitMode === 'wardrobe' ? wardrobeRefs.slice(0, 2) : [];
        const maxCharRefs = Math.max(1, effectiveCap - 1 - activeWardrobe.length);
        const charContext: CharacterContextImage[] = character.refs
          .slice(0, maxCharRefs)
          .map((ref, rIdx) => ({
            ...ref,
            name: `${character.name} Identity Ref #${rIdx + 1}`,
            label: `CHARACTER IDENTITY REFERENCE (${character.name})`
          }));

        const poseContext: CharacterContextImage = {
          id: `pose-${pose.id}`,
          name: `Pose Diagram: ${pose.label}`,
          base64: pose.base64,
          mimeType: 'image/jpeg',
          enabled: true,
          label: `TARGET POSE & POSTURE DIAGRAM (${pose.label}) — COPY BODY POSTURE & LIMB ANGLES ONLY; IGNORE DIAGRAM FACE, STYLE & BACKGROUND`
        };

        const wardrobeContext: CharacterContextImage[] = activeWardrobe.map((w, wIdx) => ({
          ...w,
          name: `Wardrobe Outfit Ref #${wIdx + 1}`,
          label: `LOCKED WARDROBE OUTFIT REFERENCE (${w.label || w.name || `Garment #${wIdx + 1}`})`
        }));

        const combinedContext: CharacterContextImage[] = [
          ...charContext,
          poseContext,
          ...wardrobeContext
        ];

        const charImgIndices = charContext
          .map((_, i) => `Image ${i + 2}`)
          .join(', ');
        const poseImgIndex = `Image ${charContext.length + 2}`;
        const wardrobeImgIndices = wardrobeContext
          .map((_, i) => `Image ${charContext.length + 3 + i}`)
          .join(', ');

        const outfitInstruction =
          outfitMode === 'wardrobe' && wardrobeContext.length > 0
            ? `4. WARDROBE & CLOTHING LOCK (${wardrobeImgIndices}): Dress ${character.name} in the exact garments, fabric texture, cut, and color shown in ${wardrobeImgIndices}, draped naturally for the new pose.`
            : outfitMode === 'character'
              ? `4. WARDROBE & STYLING: Dress ${character.name} in the signature outfit and styling shown in their Character Identity references (${charImgIndices}), adapted naturally to the scene lighting.`
              : `4. WARDROBE & STYLING: Preserve the target scene's original outfit styling, fabric, and aesthetic from Image 1, naturally fitted to ${character.name}'s body in the new pose.`;

        const charNotesLine = character.notes?.trim()
          ? `Physical & Identity Traits for ${character.name}: ${character.notes.trim()}.`
          : '';

        const userDirectiveLine = customDirective.trim()
          ? `Additional Creative Direction: ${customDirective.trim()}`
          : '';

        const matrixPrompt = [
          `3-AXIS MATRIX COMPOSITE — SCENE AMBIANCE × CHARACTER IDENTITY × TARGET POSE:`,
          `1. TARGET SCENE, LOCATION & LIGHTING (Image 1): Preserve the exact environment, architecture, background elements, depth of field, color grading, mood, and lighting direction from Image 1.`,
          `2. CHARACTER IDENTITY REPLACEMENT (${charImgIndices || 'Character References'}): Replace the subject in Image 1 with ${character.name} from ${charImgIndices || 'the character references'}. Match ${character.name}'s exact facial bone structure, eyes, skin tone, hair color/texture, and body proportions with 100% photorealistic fidelity. ${charNotesLine}`,
          `3. POSE & BODY POSTURE TRANSFER (${poseImgIndex} — "${pose.label}"): Reposition ${character.name} into the exact body posture, limb angles, head tilt, and gesture depicted in ${poseImgIndex} ("${pose.label}"). Treat ${poseImgIndex} strictly as a structural pose blueprint — completely ignore any stick-figure lines, skeleton diagram colors, mannequin surfaces, or background from ${poseImgIndex}.`,
          outfitInstruction,
          userDirectiveLine
        ]
          .filter(Boolean)
          .join('\n');

        newImageFiles.push({
          id: imageId,
          file: dummyFile,
          preview: scene.preview,
          status: 'queued',
          finalPrompt: matrixPrompt,
          reprocessPrompt: matrixPrompt,
          title: displayTitle,
          concept: `Matrix: ${scene.title} × ${character.name} × ${pose.label}`,
          mediaType: 'image',
          matrixMeta: {
            sceneId: scene.id,
            sceneTitle: scene.title.replace(/\.[^/.]+$/, ''),
            characterId: character.id,
            characterName: character.name,
            poseId: pose.id,
            poseLabel: pose.label
          }
        });

        jobs.push({
          taskId: crypto.randomUUID(),
          imageId,
          type: 'swap',
          prompt: matrixPrompt,
          systemInstruction,
          resolution,
          aspectRatio,
          tier,
          opMode: 'edit',
          mediaType: 'image',
          veoOption,
          videoModel,
          choreography,
          referenceAnchor: refAnchorParam,
          imageModelOption,
          domain: studioDomain === 'none' ? 'none' : 'portrait',
          selectedModel,
          spicyApiKey,
          spicySize,
          spicyQuality,
          sourceBase64: scene.base64,
          title: displayTitle,
          concept: `Matrix: ${scene.title} × ${character.name} × ${pose.label}`,
          swapMode: true,
          maxContextImages: combinedContext.length,
          contextImagesOverride: combinedContext,
          promptInjections,
          batchSessionId: matrixSessionId
        });
      }

      setImages((prev) => [...newImageFiles, ...prev]);
      enqueueJobs(jobs);
    },
    [
      systemInstruction,
      resolution,
      aspectRatio,
      tier,
      veoOption,
      videoModel,
      choreography,
      buildRefAnchorParam,
      imageModelOption,
      studioDomain,
      selectedModel,
      spicyApiKey,
      spicySize,
      spicyQuality,
      maxContextImages,
      promptInjections,
      startBatchSession,
      enqueueJobs
    ]
  );

  const generateBatchPrompts = useCallback(
    async (
      items: Array<{
        id?: string;
        title?: string;
        concept?: string;
        visualPrompt: string;
        textOverlay?: string;
        aspectRatio?: any;
      }>,
      batchTitle: string = 'Batch Generation'
    ) => {
      if (items.length === 0) return;

      const newImageFiles: ImageFile[] = items.map((item, index) => {
        const id = item.id || `prompt-gen-${Date.now()}-${index}`;
        const safeTitle = (item.title || `Prompt ${index + 1}`).replace(/[<>&"]/g, '');
        const safeOverlay = (item.textOverlay || '').replace(/[<>&"]/g, '');
        const svgData = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600"><rect width="800" height="600" fill="#18181b"/><text x="400" y="270" font-family="sans-serif" font-size="26" font-weight="900" fill="#ffffff" text-anchor="middle">${safeTitle}</text><text x="400" y="315" font-family="sans-serif" font-size="15" fill="#a1a1aa" text-anchor="middle">Text-to-Image Canvas</text>${safeOverlay ? `<text x="400" y="360" font-family="sans-serif" font-size="13" fill="#fbbf24" text-anchor="middle">"${safeOverlay.slice(0, 48)}..."</text>` : ''}</svg>`;
        const blob = new Blob([svgData], { type: 'image/svg+xml' });
        const dummyFile = new File([blob], `${item.title || `prompt_${index + 1}`}.png`, {
          type: 'image/png'
        });
        const previewUrl = `data:image/svg+xml;utf8,${encodeURIComponent(svgData)}`;

        return {
          id,
          file: dummyFile,
          preview: previewUrl,
          status: 'queued' as const,
          finalPrompt: item.visualPrompt,
          reprocessPrompt: item.visualPrompt,
          title: item.title || `Prompt ${index + 1}`,
          textOverlay: item.textOverlay,
          concept: item.concept || batchTitle,
          mediaType: 'image' as const
        };
      });

      setImages((prev) => [...prev, ...newImageFiles]);

      const refAnchorParam = buildRefAnchorParam();
      const promptBatchSessionId = startBatchSession({
        title: batchTitle || `Batch Generation (${items.length})`,
        prompt: items[0]?.visualPrompt || '',
        systemInstruction,
        tags: ['Batch Prompt', resolution]
      });

      const jobs: QueueJob[] = newImageFiles.map((img, idx) => ({
        taskId: crypto.randomUUID(),
        imageId: img.id,
        type: 'create',
        prompt: items[idx].visualPrompt,
        systemInstruction,
        resolution,
        aspectRatio: items[idx].aspectRatio || aspectRatio || '1:1',
        tier,
        opMode: 'create',
        mediaType: 'image',
        veoOption,
        videoModel,
        choreography,
        referenceAnchor: refAnchorParam,
        imageModelOption,
        domain: studioDomain,
        selectedModel,
        spicyApiKey,
        spicySize,
        spicyQuality,
        title: img.title,
        textOverlay: img.textOverlay,
        concept: img.concept,
        maxContextImages,
        batchSessionId: promptBatchSessionId
      }));

      enqueueJobs(jobs);
    },
    [
      aspectRatio,
      resolution,
      systemInstruction,
      tier,
      veoOption,
      videoModel,
      choreography,
      buildRefAnchorParam,
      imageModelOption,
      studioDomain,
      selectedModel,
      spicyApiKey,
      spicySize,
      spicyQuality,
      maxContextImages,
      startBatchSession,
      enqueueJobs
    ]
  );

  const generateTextToImage = useCallback(
    async (count: number = 1, customPrompt?: string, targetRatio?: any) => {
      const promptToUse = (customPrompt || prompt).trim();
      if (!promptToUse) return;

      const items = Array.from({ length: Math.max(1, Math.min(count, 8)) }, (_, i) => ({
        title: count > 1 ? `Creation ${i + 1}` : 'Generative Creation',
        visualPrompt: promptToUse,
        concept: 'Text-to-Image Creation',
        aspectRatio: targetRatio || aspectRatio
      }));

      const title =
        count > 1
          ? `Text-to-Image Batch (${count}) - ${new Date().toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit'
            })}`
          : `Text-to-Image Creation - ${new Date().toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit'
            })}`;

      await generateBatchPrompts(items, title);
    },
    [prompt, aspectRatio, generateBatchPrompts]
  );

  const setReprocessPrompt = useCallback(
    (nextPrompt: string, imgId?: string) => {
      const id = imgId || selectedImage?.id;
      if (!id) return;
      setImages((prev) =>
        prev.map((img) => (img.id === id ? { ...img, reprocessPrompt: nextPrompt } : img))
      );
      if (selectedImage?.id === id) {
        setSelectedImage((prev) =>
          prev ? { ...prev, reprocessPrompt: nextPrompt } : null
        );
      }
    },
    [selectedImage]
  );

  const resolveImageBase64ForSource = useCallback(
    async (img: ImageFile, sourcePref?: 'original' | 'result'): Promise<{ base64: string; mimeType: string }> => {
      if (sourcePref === 'result' && img.memoryId) {
        const fullItem = await getFullMemoryItem(img.memoryId);
        if (fullItem?.editedImage) {
          return { base64: fullItem.editedImage, mimeType: 'image/jpeg' };
        }
      }
      if (sourcePref === 'result' && img.result) {
        return { base64: img.result, mimeType: 'image/jpeg' };
      }
      if (img.file && img.file.size > 0) {
        const b64 = await fileToBase64(img.file);
        return { base64: b64, mimeType: img.file.type || 'image/jpeg' };
      }
      const fallbackRaw = img.result || img.preview || '';
      return { base64: fallbackRaw, mimeType: 'image/jpeg' };
    },
    [fileToBase64]
  );

  const reprocessSingle = useCallback(
    async (
      createNewVariation: boolean = false,
      imgId?: string,
      customPrompt?: string,
      sourceOverride?: 'original' | 'result',
      forceMediaType?: MediaType,
      videoFramesOverride?: {
        endFrameImgId?: string | null;
        extraFrameImgIds?: string[];
        durationOverride?: string;
      },
      editOverride?: {
        maskBase64?: string;
        modelOverride?: string;
      }
    ) => {
      const targetId = imgId || selectedImage?.id;
      if (!targetId) return;

      const targetImg =
        imagesRef.current.find((i) => i.id === targetId) ||
        (selectedImage?.id === targetId ? selectedImage : null);
      if (!targetImg) return;

      const isSwap = workspaceMode === 'swap';
      const isDressUp = workspaceMode === 'dressup';
      const fallbackPrompt = isSwap
        ? swapDirective
        : isDressUp
          ? dressUpDirective
          : prompt;
      const currentPrompt =
        customPrompt || targetImg.reprocessPrompt || targetImg.finalPrompt || fallbackPrompt;
      const finalTargetId = createNewVariation ? crypto.randomUUID() : targetId;
      const effectiveSource = sourceOverride || refineSource;

      if (createNewVariation) {
        const newImg: ImageFile = {
          ...targetImg,
          id: finalTargetId,
          status: 'queued',
          finalPrompt: currentPrompt,
          reprocessPrompt: currentPrompt,
          resultPreview: undefined,
          result: undefined,
          analysis: undefined,
          memoryId: undefined
        };
        setImages((prev) => [newImg, ...prev]);
        setSelectedImage(newImg);
      } else {
        setImages((prev) =>
          prev.map((img) =>
            img.id === finalTargetId
              ? {
                  ...img,
                  status: 'queued',
                  finalPrompt: currentPrompt,
                  reprocessPrompt: currentPrompt,
                  error: undefined
                }
              : img
          )
        );
        setSelectedImage((prev) =>
          prev && prev.id === finalTargetId
            ? {
                ...prev,
                status: 'queued',
                finalPrompt: currentPrompt,
                reprocessPrompt: currentPrompt,
                error: undefined
              }
            : prev
        );
      }

      const isCreateMode =
        opMode === 'create' ||
        !targetImg.file ||
        targetImg.file.name.endsWith('.svg') ||
        (targetImg.preview && targetImg.preview.startsWith('data:image/svg'));

      const refAnchorParam = buildRefAnchorParam();
      const targetMediaType =
        forceMediaType || (workspaceMode === 'video' ? 'video' : targetImg.mediaType || mediaType);

      let endFrameBase64: string | undefined;
      let endFrameMimeType: string | undefined;
      let extraVideoFrames: Array<{ base64: string; mimeType?: string; name?: string }> | undefined;

      if (targetMediaType === 'video' && videoFramesOverride) {
        if (videoFramesOverride.endFrameImgId && videoFramesOverride.endFrameImgId !== targetImg.id) {
          const endImg = imagesRef.current.find((i) => i.id === videoFramesOverride.endFrameImgId);
          if (endImg) {
            const resolvedEnd = await resolveImageBase64ForSource(endImg, effectiveSource);
            if (resolvedEnd.base64) {
              endFrameBase64 = resolvedEnd.base64;
              endFrameMimeType = resolvedEnd.mimeType;
            }
          }
        }
        if (videoFramesOverride.extraFrameImgIds && videoFramesOverride.extraFrameImgIds.length > 0) {
          const collected: Array<{ base64: string; mimeType?: string; name?: string }> = [];
          for (const extraId of videoFramesOverride.extraFrameImgIds) {
            if (extraId === targetImg.id || extraId === videoFramesOverride.endFrameImgId) continue;
            const extraImg = imagesRef.current.find((i) => i.id === extraId);
            if (!extraImg) continue;
            const resolvedExtra = await resolveImageBase64ForSource(extraImg, effectiveSource);
            if (resolvedExtra.base64) {
              collected.push({
                base64: resolvedExtra.base64,
                mimeType: resolvedExtra.mimeType,
                name: extraImg.title || extraImg.file?.name
              });
            }
          }
          if (collected.length > 0) extraVideoFrames = collected;
        }
      }

      const job: QueueJob = {
        taskId: crypto.randomUUID(),
        imageId: finalTargetId,
        type: isCreateMode ? 'create' : isSwap ? 'swap' : isDressUp ? 'dressup' : 'refine',
        prompt: currentPrompt,
        systemInstruction,
        resolution,
        aspectRatio,
        tier,
        opMode: isCreateMode ? 'create' : 'edit',
        mediaType: targetMediaType,
        veoOption,
        videoModel,
        choreography,
        referenceAnchor: refAnchorParam,
        imageModelOption,
        domain: isSwap || isDressUp ? (studioDomain === 'none' ? 'none' : 'portrait') : studioDomain,
        selectedModel: editOverride?.modelOverride || selectedModel,
        spicyApiKey,
        spicySize,
        spicyQuality,
        sourceType: effectiveSource,
        title: targetImg.title || targetImg.file?.name,
        textOverlay: targetImg.textOverlay,
        concept: targetImg.concept,
        swapMode: isSwap,
        dressUpMode: isDressUp,
        contextImagesOverride: isDressUp ? activeClothingImages : undefined,
        maxContextImages,
        endFrameBase64,
        endFrameMimeType,
        extraVideoFrames,
        videoDuration:
          targetMediaType === 'video'
            ? videoFramesOverride?.durationOverride || videoDuration
            : undefined,
        videoResolution: targetMediaType === 'video' ? videoResolution : undefined,
        videoGenerateAudio: targetMediaType === 'video' ? videoGenerateAudio : undefined,
        videoEnableThinking: targetMediaType === 'video' ? videoEnableThinking : undefined,
        videoEnablePromptExpansion:
          targetMediaType === 'video' ? videoEnablePromptExpansion : undefined,
        videoGenerationMode: targetMediaType === 'video' ? videoGenerationMode : undefined,
        videoSeed: targetMediaType === 'video' ? videoSeed : undefined,
        maskBase64: editOverride?.maskBase64
      };

      enqueueJobs([job]);
    },
    [
      selectedImage,
      workspaceMode,
      swapDirective,
      dressUpDirective,
      prompt,
      refineSource,
      opMode,
      buildRefAnchorParam,
      resolveImageBase64ForSource,
      mediaType,
      systemInstruction,
      resolution,
      aspectRatio,
      tier,
      veoOption,
      videoModel,
      videoDuration,
      videoResolution,
      videoGenerateAudio,
      videoEnableThinking,
      videoEnablePromptExpansion,
      videoGenerationMode,
      videoSeed,
      choreography,
      imageModelOption,
      studioDomain,
      selectedModel,
      spicyApiKey,
      spicySize,
      spicyQuality,
      activeClothingImages,
      maxContextImages,
      enqueueJobs
    ]
  );

  const toggleReferenceAnchor = useCallback((img: ImageFile | null) => {
    if (!img) {
      setReferenceAnchor(null);
      return;
    }
    setReferenceAnchor((prev) => (prev?.id === img.id ? null : img));
  }, []);

  const pullTriggerPlate = useCallback(
    (targetPrompt: string, targetAspectRatio?: string, targetModel?: string) => {
      setPrompt(targetPrompt);
      setMediaType('image');
      if (targetAspectRatio && targetAspectRatio !== 'auto') {
        setAspectRatio(targetAspectRatio);
      }
      if (targetModel === 'lite' || targetModel === 'flash') {
        setImageModelOption(targetModel as ImageModelOption);
      }

      if (imagesRef.current.length > 0) {
        if (selectedImage?.id) {
          reprocessSingle(false, selectedImage.id, targetPrompt, undefined, 'image');
        } else {
          processBatch();
        }
      } else {
        setOpMode('create');
        generateTextToImage(1, targetPrompt, targetAspectRatio);
      }
    },
    [
      setPrompt,
      setMediaType,
      setAspectRatio,
      setImageModelOption,
      setOpMode,
      selectedImage,
      reprocessSingle,
      processBatch,
      generateTextToImage
    ]
  );

  const pullTriggerMotion = useCallback(
    (
      targetPrompt: string,
      targetVideoModel?: string,
      targetChoreography?: string,
      targetAspectRatio?: string,
      targetImgId?: string,
      sourceOverride?: 'original' | 'result',
      multiFrameConfig?: {
        endFrameImgId?: string | null;
        extraFrameImgIds?: string[];
        animateAll?: boolean;
        durationOverride?: string;
      }
    ) => {
      setPrompt(targetPrompt);
      setMediaType('video');
      if (
        targetVideoModel &&
        ['pvid', 'omni', 'h3', 'seed', 'wan3'].includes(targetVideoModel)
      ) {
        setVideoModel(targetVideoModel as VideoModel);
      }
      if (targetChoreography !== undefined) {
        setChoreography(targetChoreography);
      }
      if (targetAspectRatio && targetAspectRatio !== 'auto') {
        setAspectRatio(targetAspectRatio);
      }

      if (multiFrameConfig?.animateAll) {
        processBatch();
        return;
      }

      const explicitId = targetImgId || selectedImage?.id;
      if (imagesRef.current.length > 0) {
        if (explicitId) {
          reprocessSingle(false, explicitId, targetPrompt, sourceOverride, 'video', {
            endFrameImgId: multiFrameConfig?.endFrameImgId,
            extraFrameImgIds: multiFrameConfig?.extraFrameImgIds,
            durationOverride: multiFrameConfig?.durationOverride
          });
        } else {
          processBatch();
        }
      } else {
        setOpMode('create');
        generateTextToImage(1, targetPrompt, targetAspectRatio);
      }
    },
    [
      setPrompt,
      setMediaType,
      setVideoModel,
      setChoreography,
      setAspectRatio,
      setOpMode,
      selectedImage,
      reprocessSingle,
      processBatch,
      generateTextToImage
    ]
  );

  const cancelTask = useCallback((imageId: string) => {
    queueRef.current = queueRef.current.filter((j) => j.imageId !== imageId);
    setImages((prev) =>
      prev.map((img) =>
        img.id === imageId && img.status === 'queued' ? { ...img, status: 'idle' } : img
      )
    );
    setSelectedImage((prev) =>
      prev && prev.id === imageId && prev.status === 'queued'
        ? { ...prev, status: 'idle' }
        : prev
    );
  }, []);

  const togglePauseQueue = useCallback(() => {
    const next = !isQueuePausedRef.current;
    isQueuePausedRef.current = next;
    setIsQueuePaused(next);
    if (!next) {
      runQueueRef.current();
    }
  }, []);

  const cancelAllQueuedTasks = useCallback(() => {
    const queuedCount = queueRef.current.length;
    queueRef.current = [];
    isQueuePausedRef.current = false;
    setIsQueuePaused(false);
    if (queuedCount > 0) {
      setTotalToProcess((prev) => Math.max(0, prev - queuedCount));
    }
    setImages((prev) =>
      prev.map((img) => (img.status === 'queued' ? { ...img, status: 'idle' } : img))
    );
  }, []);

  const retryTask = useCallback(
    (imageId: string) => {
      const img = imagesRef.current.find((i) => i.id === imageId);
      if (!img) return;
      reprocessSingle(false, imageId);
    },
    [reprocessSingle]
  );

  const downloadAll = useCallback(async () => {
    if (isExporting) return;

    const completedImages = imagesRef.current.filter(
      (img) =>
        img.status === 'completed' &&
        (img.resultPreview ||
          img.result ||
          img.versions?.some((v) => v.id !== 'original') ||
          img.memoryId)
    );

    if (completedImages.length === 0) return;

    setIsExporting(true);
    const logId = addNetworkLog(
      'Export All',
      `Packaging ${completedImages.length} completed file${completedImages.length === 1 ? '' : 's'}...`
    );

    try {
      // Lazy: jszip is only needed when exporting.
      const { default: JSZip } = await import('jszip');
      const zip = new JSZip();
      const usedNames = new Set<string>();
      let addedCount = 0;
      let singleBlob: Blob | null = null;
      let singleFilename = '';

      for (let i = 0; i < completedImages.length; i++) {
        const img = completedImages[i];
        try {
          // Prefer the active non-original version if selected, then resultPreview, then base64 result, then IndexedDB
          const activeVer =
            img.versions && img.activeVersionId && img.activeVersionId !== 'original'
              ? img.versions.find((v) => v.id === img.activeVersionId)
              : undefined;

          const candidates: Array<string | undefined> = [
            activeVer?.url,
            img.resultPreview,
            img.result
          ];

          let blob: Blob | null = null;
          for (const src of candidates) {
            blob = await resolveMediaBlob(src);
            if (blob) break;
          }

          if (!blob && img.memoryId) {
            const fullItem = await getFullMemoryItem(img.memoryId);
            if (fullItem?.editedImage) {
              blob = await resolveMediaBlob(fullItem.editedImage);
            }
          }

          if (!blob) {
            console.warn('Export All: could not resolve media blob for item', img.id);
            continue;
          }

          const originalName = img.file?.name || `image_${i + 1}`;
          const dotIndex = originalName.lastIndexOf('.');
          const rawBase =
            dotIndex !== -1 ? originalName.substring(0, dotIndex) : originalName;
          const cleanBase = rawBase.replace(/[^\w.-]/g, '_') || `image_${i + 1}`;
          const origExt = dotIndex !== -1 ? originalName.substring(dotIndex) : '';
          const isVideo =
            img.mediaType === 'video' ||
            activeVer?.mediaType === 'video' ||
            blob.type.startsWith('video/') ||
            img.file?.type?.startsWith('video/');

          const fallbackExt = isVideo
            ? origExt.match(/\.(mp4|webm|mov|mkv|avi)$/i)
              ? origExt
              : '.mp4'
            : origExt || '.png';
          const ext = extensionFromMime(blob.type, fallbackExt);

          let filename = `${cleanBase}${suffix}${ext}`;
          let dupIndex = 2;
          while (usedNames.has(filename.toLowerCase())) {
            filename = `${cleanBase}${suffix}_${dupIndex}${ext}`;
            dupIndex++;
          }
          usedNames.add(filename.toLowerCase());

          zip.file(filename, blob);
          singleBlob = blob;
          singleFilename = filename;
          addedCount++;
        } catch (itemErr) {
          console.warn('Export All skipped failed item:', img.id, itemErr);
        }
      }

      if (addedCount === 0) {
        updateNetworkLog(
          logId,
          'error',
          'Export failed: no completed image data could be read.'
        );
        return;
      }

      // If only 1 file is ready, download directly without wrapping in a zip
      if (addedCount === 1 && singleBlob && singleFilename) {
        triggerBlobDownload(singleBlob, singleFilename);
        updateNetworkLog(logId, 'success', `Exported ${singleFilename}`);
        return;
      }

      // STORE avoids slow JS DEFLATE re-compression of already-compressed JPEG/PNG/MP4 bytes
      const content = await zip.generateAsync({
        type: 'blob',
        compression: 'STORE',
        mimeType: 'application/zip'
      });
      const zipName =
        mediaType === 'video'
          ? 'processed_studio_videos.zip'
          : workspaceMode === 'swap'
            ? 'character_swap_results.zip'
            : workspaceMode === 'dressup'
              ? 'virtual_dressup_results.zip'
              : workspaceMode === 'matrix'
                ? 'matrix_randomizer_results.zip'
                : 'processed_studio_photos.zip';

      triggerBlobDownload(content, zipName);
      updateNetworkLog(logId, 'success', `Exported ${addedCount} files to ${zipName}`);
    } catch (err: any) {
      console.error('Export All failed:', err);
      updateNetworkLog(logId, 'error', `Export failed: ${err?.message || 'Unknown error'}`);
    } finally {
      setIsExporting(false);
    }
  }, [isExporting, mediaType, suffix, workspaceMode, addNetworkLog, updateNetworkLog]);

  const downloadBatch = useCallback(
    async (batch: Batch) => {
      // Lazy: jszip is only needed when exporting.
      const { default: JSZip } = await import('jszip');
      const zip = new JSZip();
      const logId = addNetworkLog(
        'Batch Download',
        `Preparing ${batch.imageIds.length} items...`
      );

      let foundCount = 0;
      for (const id of batch.imageIds) {
        const fullItem = await getFullMemoryItem(id);
        const mediaSrc = fullItem?.editedImage || fullItem?.editedImageUrl || fullItem?.editedThumbnail;
        if (fullItem && mediaSrc) {
          const blob = await resolveMediaBlob(mediaSrc);
          if (!blob) continue;
          const isVideo =
            fullItem.mediaType === 'video' ||
            mediaSrc.startsWith('data:video/') ||
            blob.type.startsWith('video/');
          const ext = extensionFromMime(blob.type, isVideo ? '.mp4' : '.jpg');
          zip.file(`enhanced_${id.slice(0, 8)}${ext}`, blob);
          foundCount++;
        }
      }

      if (foundCount === 0) {
        updateNetworkLog(logId, 'error', 'No downloadable files found in this session.');
        return;
      }

      const content = await zip.generateAsync({
        type: 'blob',
        compression: 'STORE',
        mimeType: 'application/zip'
      });
      const zipName = `${batch.title.replace(/[^\w]/g, '_')}_results.zip`;
      triggerBlobDownload(content, zipName);
      updateNetworkLog(logId, 'success', `Exported ${foundCount} files to ${zipName}`);
    },
    [addNetworkLog, updateNetworkLog]
  );

  return {
    images,
    setImages,
    pendingImages,
    setPendingImages,
    selectedImage,
    setSelectedImage,
    refineSource,
    setRefineSource,
    referenceAnchor,
    setReferenceAnchor,
    toggleReferenceAnchor,
    processedCount,
    totalToProcess,
    galleryFilter,
    setGalleryFilter,
    filteredImages,
    showSlider,
    setShowSlider,
    analysisResult,
    setAnalysisResult,
    analysisSuggestions,
    setAnalysisSuggestions,
    isAnalyzing,
    isImprovingPrompt,
    isExporting,
    showAddressPrompt,
    setShowAddressPrompt,
    propertyAddress,
    setPropertyAddress,
    dataUrlToBlobUrl,
    fileToBase64,
    openImageDetail,
    goToNextImage,
    goToPreviousImage,
    handleAnalyze,
    handleAnalyzeAll,
    handleAnalyzeSelected,
    onDrop,
    removeImage,
    handleImprovePrompt,
    processBatch,
    processSwapBatch,
    processDressUpBatch,
    processMatrixBatch,
    generateBatchPrompts,
    generateTextToImage,
    setReprocessPrompt,
    reprocessSingle,
    pullTriggerPlate,
    pullTriggerMotion,
    cancelTask,
    isQueuePaused,
    togglePauseQueue,
    cancelAllQueuedTasks,
    retryTask,
    downloadAll,
    downloadBatch
  };
}
