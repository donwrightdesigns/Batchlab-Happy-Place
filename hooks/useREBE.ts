'use client';

import { useState, useRef, useSyncExternalStore } from 'react';
import { saveFavoritePrompt } from '@/lib/memory';
import { useEngineConfig } from './useEngineConfig';
import { useCharacterVault } from './useCharacterVault';
import { useWardrobeVault } from './useWardrobeVault';
import { useVideoStore } from './useVideoStore';
import { useUserSync } from './useUserSync';
import { usePhotoStore } from './usePhotoStore';

export type { ImageFile, ImageVersion, QueueJob, MatrixBatchConfig } from './usePhotoStore';
export type { WorkspaceMode } from './useEngineConfig';

const emptySubscribe = () => () => {};

export function useREBE() {
  const isMounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  // UI Drawer / Modal state
  const [showMemory, setShowMemory] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showSettingsDrawer, setShowSettingsDrawer] = useState(false);
  const [showDirectorDrawer, setShowDirectorDrawer] = useState(false);
  const [showFavorites, setShowFavorites] = useState(false);
  const [showRecentPrompts, setShowRecentPrompts] = useState(false);
  const [showPromptPreview, setShowPromptPreview] = useState(false);
  const [historyTab, setHistoryTab] = useState<'edits' | 'batches'>('batches');
  const [showBatchPromptModal, setShowBatchPromptModal] = useState(false);
  const [showCharacterDrawer, setShowCharacterDrawer] = useState(false);
  const [showNamingFavorite, setShowNamingFavorite] = useState(false);
  const [namingFavoriteType, setNamingFavoriteType] = useState<'recent' | 'manual'>(
    'recent'
  );
  const [favoriteName, setFavoriteName] = useState('');
  const [pendingFavoritePrompt, setPendingFavoritePrompt] = useState('');
  const [pendingFavoriteSystem, setPendingFavoriteSystem] = useState('');
  const importInputRef = useRef<HTMLInputElement>(null);

  // Domain 1: Engine Configuration & Active Model Capabilities
  const engine = useEngineConfig();

  // Domain 2: Video Engine & Motion Choreography
  const video = useVideoStore();

  // Domain 3: IndexedDB Multi-Profile Character Reference Vault (3-10 refs)
  const vault = useCharacterVault(engine.maxContextImages);

  // Domain 3b: IndexedDB Virtual Dress-Up Wardrobe Vault
  const wardrobe = useWardrobeVault(engine.maxContextImages);

  // Domain 4: Firebase Auth, Quota Resilience & Cloud Sync
  const sync = useUserSync(engine.setSystemInstruction);

  // Domain 5: Photo Batch Queue, Target Plates, Swaps, Analysis & ZIP Exports
  const photos = usePhotoStore({
    workspaceMode: engine.workspaceMode,
    prompt: engine.prompt,
    setPrompt: engine.setPrompt,
    systemInstruction: engine.systemInstruction,
    resolution: engine.resolution,
    aspectRatio: engine.aspectRatio,
    setAspectRatio: engine.setAspectRatio,
    suffix: engine.suffix,
    concurrencyLimit: engine.concurrencyLimit,
    tier: engine.tier,
    thinkingLevel: engine.thinkingLevel,
    opMode: engine.opMode,
    setOpMode: engine.setOpMode,
    mediaType: engine.mediaType,
    setMediaType: engine.setMediaType,
    imageModelOption: engine.imageModelOption,
    setImageModelOption: engine.setImageModelOption,
    studioDomain: engine.studioDomain,
    promptInjections: engine.promptInjections,
    selectedModel: engine.selectedModel,
    spicyApiKey: engine.spicyApiKey,
    spicySize: engine.spicySize,
    spicyQuality: engine.spicyQuality,
    maxContextImages: engine.maxContextImages,
    videoModel: video.videoModel,
    setVideoModel: video.setVideoModel,
    veoOption: video.veoOption,
    choreography: video.choreography,
    setChoreography: video.setChoreography,
    videoDuration: video.videoDuration,
    videoResolution: video.videoResolution,
    videoGenerateAudio: video.videoGenerateAudio,
    videoEnableThinking: video.videoEnableThinking,
    videoEnablePromptExpansion: video.videoEnablePromptExpansion,
    videoGenerationMode: video.videoGenerationMode,
    videoSeed: video.videoSeed,
    characterContextEnabled: vault.characterContextEnabled,
    activeContextImages: vault.activeContextImages,
    characterNotes: vault.characterNotes,
    swapDirective: vault.swapDirective,
    activeClothingImages: wardrobe.activeClothingImages,
    outfitNotes: wardrobe.outfitNotes,
    dressUpDirective: wardrobe.dressUpDirective,
    user: sync.user,
    debouncedSync: sync.debouncedSync,
    addNetworkLog: sync.addNetworkLog,
    updateNetworkLog: sync.updateNetworkLog
  });

  const handleSaveFavorite = async () => {
    if (!favoriteName.trim()) return;

    await saveFavoritePrompt({
      id: crypto.randomUUID(),
      name: favoriteName.trim(),
      prompt: pendingFavoritePrompt,
      systemInstruction: pendingFavoriteSystem,
      timestamp: Date.now()
    });

    setShowNamingFavorite(false);
    setFavoriteName('');
  };

  return {
    isMounted,
    // Photos & Batch Store
    images: photos.images,
    setImages: photos.setImages,
    pendingImages: photos.pendingImages,
    setPendingImages: photos.setPendingImages,
    selectedImage: photos.selectedImage,
    setSelectedImage: photos.setSelectedImage,
    refineSource: photos.refineSource,
    setRefineSource: photos.setRefineSource,
    referenceAnchor: photos.referenceAnchor,
    setReferenceAnchor: photos.setReferenceAnchor,
    toggleReferenceAnchor: photos.toggleReferenceAnchor,
    processedCount: photos.processedCount,
    totalToProcess: photos.totalToProcess,
    galleryFilter: photos.galleryFilter,
    setGalleryFilter: photos.setGalleryFilter,
    filteredImages: photos.filteredImages,
    showSlider: photos.showSlider,
    setShowSlider: photos.setShowSlider,
    analysisResult: photos.analysisResult,
    setAnalysisResult: photos.setAnalysisResult,
    analysisSuggestions: photos.analysisSuggestions,
    setAnalysisSuggestions: photos.setAnalysisSuggestions,
    isAnalyzing: photos.isAnalyzing,
    isImprovingPrompt: photos.isImprovingPrompt,
    isExporting: photos.isExporting,
    showAddressPrompt: photos.showAddressPrompt,
    setShowAddressPrompt: photos.setShowAddressPrompt,
    propertyAddress: photos.propertyAddress,
    setPropertyAddress: photos.setPropertyAddress,
    isProcessing: photos.images.some(
      (i) => i.status === 'processing' || i.status === 'queued'
    ),
    activeTasksCount: photos.images.filter((i) => i.status === 'processing').length,
    queuedTasksCount: photos.images.filter((i) => i.status === 'queued').length,
    dataUrlToBlobUrl: photos.dataUrlToBlobUrl,
    fileToBase64: photos.fileToBase64,
    openImageDetail: photos.openImageDetail,
    goToNextImage: photos.goToNextImage,
    goToPreviousImage: photos.goToPreviousImage,
    handleAnalyze: photos.handleAnalyze,
    handleAnalyzeAll: photos.handleAnalyzeAll,
    handleAnalyzeSelected: photos.handleAnalyzeSelected,
    onDrop: photos.onDrop,
    removeImage: photos.removeImage,
    processBatch: photos.processBatch,
    processSwapBatch: photos.processSwapBatch,
    processDressUpBatch: photos.processDressUpBatch,
    processMatrixBatch: photos.processMatrixBatch,
    generateBatchPrompts: photos.generateBatchPrompts,
    generateTextToImage: photos.generateTextToImage,
    setReprocessPrompt: photos.setReprocessPrompt,
    reprocessSingle: photos.reprocessSingle,
    handleImprovePrompt: photos.handleImprovePrompt,
    pullTriggerPlate: photos.pullTriggerPlate,
    pullTriggerMotion: photos.pullTriggerMotion,
    cancelTask: photos.cancelTask,
    isQueuePaused: photos.isQueuePaused,
    togglePauseQueue: photos.togglePauseQueue,
    cancelAllQueuedTasks: photos.cancelAllQueuedTasks,
    retryTask: photos.retryTask,
    downloadAll: photos.downloadAll,
    downloadBatch: photos.downloadBatch,

    // Engine Config
    workspaceMode: engine.workspaceMode,
    setWorkspaceMode: engine.setWorkspaceMode,
    prompt: engine.prompt,
    setPrompt: engine.setPrompt,
    resolution: engine.resolution,
    setResolution: engine.setResolution,
    cycleResolution: engine.cycleResolution,
    aspectRatio: engine.aspectRatio,
    setAspectRatio: engine.setAspectRatio,
    suffix: engine.suffix,
    setSuffix: engine.setSuffix,
    concurrencyLimit: engine.concurrencyLimit,
    setConcurrencyLimit: engine.setConcurrencyLimit,
    isBatchMode: engine.isBatchMode,
    setIsBatchMode: engine.setIsBatchMode,
    studioDomain: engine.studioDomain,
    setStudioDomain: engine.setStudioDomain,
    handleSwitchDomain: engine.handleSwitchDomain,
    tier: engine.tier,
    setTier: engine.setTier,
    thinkingLevel: engine.thinkingLevel,
    setThinkingLevel: engine.setThinkingLevel,
    opMode: engine.opMode,
    setOpMode: engine.setOpMode,
    mediaType: engine.mediaType,
    setMediaType: engine.setMediaType,
    imageModelOption: engine.imageModelOption,
    setImageModelOption: engine.setImageModelOption,
    autoAnalyzeOnUpload: engine.autoAnalyzeOnUpload,
    setAutoAnalyzeOnUpload: engine.setAutoAnalyzeOnUpload,
    systemInstruction: engine.systemInstruction,
    setSystemInstruction: engine.setSystemInstruction,
    promptInjections: engine.promptInjections,
    updatePromptInjection: engine.updatePromptInjection,
    resetPromptInjection: engine.resetPromptInjection,
    resetAllPromptInjections: engine.resetAllPromptInjections,
    selectedModel: engine.selectedModel,
    setSelectedModel: engine.setSelectedModel,
    spicyApiKey: engine.spicyApiKey,
    setSpicyApiKey: engine.setSpicyApiKey,
    handleSaveSpicyKey: engine.handleSaveSpicyKey,
    spicySize: engine.spicySize,
    setSpicySize: engine.setSpicySize,
    spicyQuality: engine.spicyQuality,
    setSpicyQuality: engine.setSpicyQuality,
    activeModelCapabilities: engine.activeModelCapabilities,
    maxContextImages: engine.maxContextImages,

    // Video Store
    videoModel: video.videoModel,
    setVideoModel: video.setVideoModel,
    veoOption: video.veoOption,
    setVeoOption: video.setVeoOption,
    choreography: video.choreography,
    setChoreography: video.setChoreography,
    videoDuration: video.videoDuration,
    setVideoDuration: video.setVideoDuration,
    videoResolution: video.videoResolution,
    setVideoResolution: video.setVideoResolution,
    videoGenerateAudio: video.videoGenerateAudio,
    setVideoGenerateAudio: video.setVideoGenerateAudio,
    videoEnableThinking: video.videoEnableThinking,
    setVideoEnableThinking: video.setVideoEnableThinking,
    videoEnablePromptExpansion: video.videoEnablePromptExpansion,
    setVideoEnablePromptExpansion: video.setVideoEnablePromptExpansion,
    videoGenerationMode: video.videoGenerationMode,
    setVideoGenerationMode: video.setVideoGenerationMode,
    videoSeed: video.videoSeed,
    setVideoSeed: video.setVideoSeed,

    // Character Vault
    vault,
    characterContextImages: vault.characterContextImages,
    setCharacterContextImages: vault.setCharacterContextImages,
    characterContextEnabled: vault.characterContextEnabled,
    setCharacterContextEnabled: vault.setCharacterContextEnabled,
    characterName: vault.characterName,
    setCharacterName: vault.setCharacterName,
    characterNotes: vault.characterNotes,
    setCharacterNotes: vault.setCharacterNotes,
    activeContextImages: vault.activeContextImages,
    swapDirective: vault.swapDirective,
    setSwapDirective: vault.setSwapDirective,

    // Wardrobe / Virtual Dress-Up Vault
    wardrobe,
    activeClothingImages: wardrobe.activeClothingImages,
    dressUpDirective: wardrobe.dressUpDirective,
    setDressUpDirective: wardrobe.setDressUpDirective,
    outfitNotes: wardrobe.outfitNotes,
    setOutfitNotes: wardrobe.setOutfitNotes,

    // User & Sync
    user: sync.user,
    setUser: sync.setUser,
    isAuthLoading: sync.isAuthLoading,
    isQuotaExceeded: sync.isQuotaExceeded,
    setIsQuotaExceeded: sync.setIsQuotaExceeded,
    showQuotaBanner: sync.showQuotaBanner,
    setShowQuotaBanner: sync.setShowQuotaBanner,
    handleRetrySync: sync.handleRetrySync,
    handleLogin: sync.handleLogin,
    handleLogout: sync.handleLogout,
    memory: sync.memory,
    setMemory: sync.setMemory,
    batches: sync.batches,
    setBatches: sync.setBatches,
    favorites: sync.favorites,
    setFavorites: sync.setFavorites,
    isDriveLinked: sync.isDriveLinked,
    networkLog: sync.networkLog,
    setNetworkLog: sync.setNetworkLog,
    addNetworkLog: sync.addNetworkLog,
    updateNetworkLog: sync.updateNetworkLog,

    // Modals & Drawers
    showMemory,
    setShowMemory,
    showSettings,
    setShowSettings,
    showSettingsModal,
    setShowSettingsModal,
    showSettingsDrawer,
    setShowSettingsDrawer,
    showDirectorDrawer,
    setShowDirectorDrawer,
    showFavorites,
    setShowFavorites,
    showRecentPrompts,
    setShowRecentPrompts,
    showPromptPreview,
    setShowPromptPreview,
    historyTab,
    setHistoryTab,
    showBatchPromptModal,
    setShowBatchPromptModal,
    showCharacterDrawer,
    setShowCharacterDrawer,
    showNamingFavorite,
    setShowNamingFavorite,
    namingFavoriteType,
    setNamingFavoriteType,
    favoriteName,
    setFavoriteName,
    pendingFavoritePrompt,
    setPendingFavoritePrompt,
    pendingFavoriteSystem,
    setPendingFavoriteSystem,
    importInputRef,
    handleSaveFavorite
  };
}
