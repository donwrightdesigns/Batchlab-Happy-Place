'use client';

import React, { useState, useMemo } from 'react';
import { AnimatePresence } from 'motion/react';
import { Loader2 } from 'lucide-react';
import { triggerBlobDownload } from '@/lib/download';
import { deleteFavoritePrompt, saveFavoritePrompt } from '@/lib/memory';

import Chatbot from '@/components/chatbot';
import { AppHeader } from '@/components/AppHeader';
import { HistorySidebar } from '@/components/HistorySidebar';
import { ImageDetailModal } from '@/components/ImageDetailModal';
import { BatchIdentifyModal } from '@/components/BatchIdentifyModal';
import { FavoriteNamingModal } from '@/components/FavoriteNamingModal';
import { BatchPromptModal } from '@/components/BatchPromptModal';
import { CharacterContextDrawer } from '@/components/CharacterContextDrawer';
import { DirectorPanel } from '@/components/DirectorPanel';
import { SettingsModal } from '@/components/SettingsModal';
import { PromptBlueprintsModal } from '@/components/PromptBlueprintsModal';
import { PhotoWorkspace } from '@/components/workspace/PhotoWorkspace';
import { CharacterSwapWorkspace } from '@/components/workspace/CharacterSwapWorkspace';
import { WardrobeDressUpWorkspace } from '@/components/workspace/WardrobeDressUpWorkspace';
import { MatrixWorkspace } from '@/components/workspace/MatrixWorkspace';
import { VideoWorkspace } from '@/components/workspace/VideoWorkspace';
import { useREBE } from '@/hooks/useREBE';
import { useInterfaceDensity } from '@/hooks/useInterfaceDensity';

export default function Dashboard() {
  // View preference, deliberately separate from the engine config.
  const { density, toggleDensity } = useInterfaceDensity();

  const {
    images,
    setImages,
    isMounted,
    workspaceMode,
    setWorkspaceMode,
    studioDomain,
    handleSwitchDomain,
    prompt,
    setPrompt,
    resolution,
    setResolution,
    aspectRatio,
    setAspectRatio,
    suffix,
    isProcessing,
    activeTasksCount,
    queuedTasksCount,
    memory,
    favorites,
    showMemory,
    setShowMemory,
    selectedImage,
    setSelectedImage,
    setReprocessPrompt,
    refineSource,
    setRefineSource,
    user,
    isAuthLoading,
    isQuotaExceeded,
    showQuotaBanner,
    setShowQuotaBanner,
    handleRetrySync,
    processedCount,
    totalToProcess,
    mediaType,
    videoModel,
    setVideoModel,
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
    setVideoSeed,
    referenceAnchor,
    toggleReferenceAnchor,
    showDirectorDrawer,
    setShowDirectorDrawer,
    pullTriggerPlate,
    pullTriggerMotion,
    galleryFilter,
    setGalleryFilter,
    showCharacterDrawer,
    setShowCharacterDrawer,
    vault,
    characterContextImages,
    setCharacterContextImages,
    characterContextEnabled,
    setCharacterContextEnabled,
    characterName,
    setCharacterName,
    characterNotes,
    setCharacterNotes,
    activeContextImages,
    swapDirective,
    setSwapDirective,
    wardrobe,
    activeClothingImages,
    dressUpDirective,
    setDressUpDirective,
    showSlider,
    setShowSlider,
    analysisResult,
    isAnalyzing,
    batches,
    propertyAddress,
    setPropertyAddress,
    historyTab,
    setHistoryTab,
    showAddressPrompt,
    setShowAddressPrompt,
    showBatchPromptModal,
    setShowBatchPromptModal,
    showNamingFavorite,
    setShowNamingFavorite,
    favoriteName,
    setFavoriteName,
    pendingFavoritePrompt,
    setPendingFavoritePrompt,
    pendingImages,
    setPendingImages,
    handleLogin,
    handleLogout,
    openImageDetail,
    goToNextImage,
    goToPreviousImage,
    handleAnalyze,
    handleAnalyzeAll,
    handleAnalyzeSelected,
    onDrop,
    removeImage,
    processBatch,
    processSwapBatch,
    processDressUpBatch,
    processMatrixBatch,
    isQueuePaused,
    togglePauseQueue,
    cancelAllQueuedTasks,
    generateBatchPrompts,
    generateTextToImage,
    reprocessSingle,
    handleImprovePrompt,
    isImprovingPrompt,
    opMode,
    setOpMode,
    downloadAll,
    downloadBatch,
    isExporting,
    handleSaveFavorite,
    dataUrlToBlobUrl,
    fileToBase64,
    systemInstruction,
    setSystemInstruction,
    promptInjections,
    updatePromptInjection,
    resetPromptInjection,
    resetAllPromptInjections,
    addNetworkLog,
    updateNetworkLog,
    tier,
    setTier,
    thinkingLevel,
    setThinkingLevel,
    concurrencyLimit,
    setConcurrencyLimit,
    filteredImages,
    showFavorites,
    setShowFavorites,
    showRecentPrompts,
    setShowRecentPrompts,
    selectedModel,
    setSelectedModel,
    spicyApiKey,
    handleSaveSpicyKey,
    spicySize,
    setSpicySize,
    spicyQuality,
    setSpicyQuality,
    showSettingsModal,
    setShowSettingsModal,
    analysisSuggestions,
    activeModelCapabilities,
    maxContextImages
  } = useREBE();

  const [showBlueprintsModal, setShowBlueprintsModal] = useState(false);
  const [hiddenRecents, setHiddenRecents] = useState<string[]>([]);

  const recentUniquePrompts = useMemo(() => {
    const unique = Array.from(
      new Set(
        memory
          .map((m) => (m.prompt || '').trim())
          .filter((p) => p.length > 0 && !hiddenRecents.includes(p))
      )
    );
    return unique.slice(0, 10);
  }, [memory, hiddenRecents]);

  if (!isMounted) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="w-8 h-8 animate-spin text-white/50" />
          <span className="text-[10px] uppercase tracking-widest text-white/50 font-bold">
            Initializing BatchLab Photo Engine...
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F9FA]">
      <AppHeader
        density={density}
        onToggleDensity={toggleDensity}
        user={user}
        isAuthLoading={isAuthLoading}
        workspaceMode={workspaceMode}
        setWorkspaceMode={setWorkspaceMode}
        targetPlatesCount={images.length}
        maxContextImages={maxContextImages}
        activeModelName={activeModelCapabilities.name}
        showMemory={showMemory}
        setShowMemory={setShowMemory}
        showSettingsDrawer={showSettingsModal}
        setShowSettingsDrawer={setShowSettingsModal}
        showCharacterDrawer={showCharacterDrawer}
        setShowCharacterDrawer={setShowCharacterDrawer}
        showDirectorDrawer={showDirectorDrawer}
        setShowDirectorDrawer={setShowDirectorDrawer}
        showBlueprintsModal={showBlueprintsModal}
        setShowBlueprintsModal={setShowBlueprintsModal}
        characterContextCount={
          workspaceMode === 'dressup' ? activeClothingImages.length : activeContextImages.length
        }
        characterContextEnabled={
          workspaceMode === 'dressup' ? activeClothingImages.length > 0 : characterContextEnabled
        }
        isProcessing={isProcessing}
        activeTasksCount={activeTasksCount}
        queuedTasksCount={queuedTasksCount}
        processedCount={processedCount}
        totalToProcess={totalToProcess}
        hasCompletedImages={images.some((img) => img.status === 'completed')}
        completedCount={images.filter((img) => img.status === 'completed').length}
        isExporting={isExporting}
        downloadAll={downloadAll}
        handleLogin={handleLogin}
        handleLogout={handleLogout}
        isQuotaExceeded={isQuotaExceeded}
        showQuotaBanner={showQuotaBanner}
        setShowQuotaBanner={setShowQuotaBanner}
        handleRetrySync={handleRetrySync}
      />

      {workspaceMode === 'photo' && (
        <PhotoWorkspace
          images={images}
          setImages={setImages}
          filteredImages={filteredImages}
          galleryFilter={galleryFilter}
          setGalleryFilter={setGalleryFilter}
          onDrop={onDrop}
          opMode={opMode}
          setOpMode={setOpMode}
          prompt={prompt}
          setPrompt={setPrompt}
          aspectRatio={aspectRatio}
          setAspectRatio={setAspectRatio}
          supportedAspectRatios={activeModelCapabilities.supportedAspectRatios}
          resolution={resolution}
          setResolution={setResolution}
          tier={tier}
          setTier={setTier}
          concurrencyLimit={concurrencyLimit}
          selectedModel={selectedModel}
          setSelectedModel={setSelectedModel}
          activeModelName={activeModelCapabilities.name}
          referenceAnchor={referenceAnchor}
          toggleReferenceAnchor={toggleReferenceAnchor}
          isProcessing={isProcessing}
          isImprovingPrompt={isImprovingPrompt}
          handleImprovePrompt={handleImprovePrompt}
          processBatch={processBatch}
          generateTextToImage={generateTextToImage}
          handleAnalyze={handleAnalyze}
          handleAnalyzeAll={handleAnalyzeAll}
          handleAnalyzeSelected={handleAnalyzeSelected}
          openImageDetail={openImageDetail}
          removeImage={removeImage}
          propertyAddress={propertyAddress}
          memory={memory}
          favorites={favorites}
          onDeleteFavorite={deleteFavoritePrompt}
          showRecentPrompts={showRecentPrompts}
          setShowRecentPrompts={setShowRecentPrompts}
          showFavorites={showFavorites}
          setShowFavorites={setShowFavorites}
          setPendingFavoritePrompt={setPendingFavoritePrompt}
          setFavoriteName={setFavoriteName}
          setShowNamingFavorite={setShowNamingFavorite}
          setShowDirectorDrawer={setShowDirectorDrawer}
          setShowCharacterDrawer={setShowCharacterDrawer}
          setShowBatchPromptModal={setShowBatchPromptModal}
          setShowSettingsModal={setShowSettingsModal}
          onOpenBlueprints={() => setShowBlueprintsModal(true)}
        />
      )}

      {workspaceMode === 'swap' && (
        <CharacterSwapWorkspace
          vault={vault}
          characterContextImages={characterContextImages}
          activeContextImages={activeContextImages}
          characterName={characterName}
          setCharacterName={setCharacterName}
          characterNotes={characterNotes}
          setCharacterNotes={setCharacterNotes}
          swapDirective={swapDirective}
          setSwapDirective={setSwapDirective}
          maxContextImages={maxContextImages}
          selectedModel={selectedModel}
          setSelectedModel={setSelectedModel}
          activeModelName={activeModelCapabilities.name}
          resolution={resolution}
          setResolution={setResolution}
          aspectRatio={aspectRatio}
          setAspectRatio={setAspectRatio}
          supportedAspectRatios={activeModelCapabilities.supportedAspectRatios}
          images={images}
          setImages={setImages}
          onDrop={onDrop}
          processSwapBatch={processSwapBatch}
          isProcessing={isProcessing}
          isImprovingPrompt={isImprovingPrompt}
          handleImprovePrompt={handleImprovePrompt}
          openImageDetail={openImageDetail}
          removeImage={removeImage}
          setShowCharacterDrawer={setShowCharacterDrawer}
          setShowSettingsModal={setShowSettingsModal}
        />
      )}

      {workspaceMode === 'dressup' && (
        <WardrobeDressUpWorkspace
          wardrobe={wardrobe}
          activeClothingImages={activeClothingImages}
          dressUpDirective={dressUpDirective}
          setDressUpDirective={setDressUpDirective}
          maxContextImages={maxContextImages}
          selectedModel={selectedModel}
          setSelectedModel={setSelectedModel}
          activeModelName={activeModelCapabilities.name}
          resolution={resolution}
          setResolution={setResolution}
          aspectRatio={aspectRatio}
          setAspectRatio={setAspectRatio}
          supportedAspectRatios={activeModelCapabilities.supportedAspectRatios}
          images={images}
          setImages={setImages}
          onDrop={onDrop}
          processDressUpBatch={processDressUpBatch}
          isProcessing={isProcessing}
          isImprovingPrompt={isImprovingPrompt}
          handleImprovePrompt={handleImprovePrompt}
          openImageDetail={openImageDetail}
          removeImage={removeImage}
          setShowSettingsModal={setShowSettingsModal}
        />
      )}

      {workspaceMode === 'matrix' && (
        <MatrixWorkspace
          vault={vault}
          activeClothingImages={activeClothingImages}
          maxContextImages={maxContextImages}
          selectedModel={selectedModel}
          activeModelName={activeModelCapabilities.name}
          resolution={resolution}
          setResolution={setResolution}
          aspectRatio={aspectRatio}
          setAspectRatio={setAspectRatio}
          supportedAspectRatios={activeModelCapabilities.supportedAspectRatios}
          images={images}
          setImages={setImages}
          processMatrixBatch={processMatrixBatch}
          isProcessing={isProcessing}
          activeTasksCount={activeTasksCount}
          queuedTasksCount={queuedTasksCount}
          processedCount={processedCount}
          totalToProcess={totalToProcess}
          isQueuePaused={isQueuePaused}
          togglePauseQueue={togglePauseQueue}
          cancelAllQueuedTasks={cancelAllQueuedTasks}
          isImprovingPrompt={isImprovingPrompt}
          handleImprovePrompt={handleImprovePrompt}
          openImageDetail={openImageDetail}
          removeImage={removeImage}
          downloadAll={downloadAll}
          isExporting={isExporting}
          setShowCharacterDrawer={setShowCharacterDrawer}
          setShowSettingsModal={setShowSettingsModal}
          onOpenBlueprints={() => setShowBlueprintsModal(true)}
        />
      )}

      {workspaceMode === 'video' && (
        <VideoWorkspace
          images={images}
          setImages={setImages}
          onDrop={onDrop}
          studioDomain={studioDomain}
          videoModel={videoModel}
          setVideoModel={setVideoModel}
          setVeoOption={setVeoOption}
          choreography={choreography}
          setChoreography={setChoreography}
          videoDuration={videoDuration}
          setVideoDuration={setVideoDuration}
          videoResolution={videoResolution}
          setVideoResolution={setVideoResolution}
          videoGenerateAudio={videoGenerateAudio}
          setVideoGenerateAudio={setVideoGenerateAudio}
          videoEnableThinking={videoEnableThinking}
          setVideoEnableThinking={setVideoEnableThinking}
          videoEnablePromptExpansion={videoEnablePromptExpansion}
          setVideoEnablePromptExpansion={setVideoEnablePromptExpansion}
          videoGenerationMode={videoGenerationMode}
          setVideoGenerationMode={setVideoGenerationMode}
          videoSeed={videoSeed}
          setVideoSeed={setVideoSeed}
          aspectRatio={aspectRatio}
          setAspectRatio={setAspectRatio}
          prompt={prompt}
          setPrompt={setPrompt}
          refineSource={refineSource}
          setRefineSource={setRefineSource}
          isProcessing={isProcessing}
          isImprovingPrompt={isImprovingPrompt}
          handleImprovePrompt={handleImprovePrompt}
          pullTriggerMotion={pullTriggerMotion}
          processBatch={processBatch}
          openImageDetail={openImageDetail}
          removeImage={removeImage}
          setShowSettingsModal={setShowSettingsModal}
          onOpenBlueprints={() => setShowBlueprintsModal(true)}
        />
      )}

      {/* History Sidebar */}
      <AnimatePresence>
        {showMemory && (
          <HistorySidebar
            setShowMemory={setShowMemory}
            historyTab={historyTab}
            setHistoryTab={setHistoryTab}
            batches={batches}
            memory={memory}
            downloadBatch={downloadBatch}
            dataUrlToBlobUrl={dataUrlToBlobUrl}
            setImages={setImages}
            setPrompt={setPrompt}
            setSystemInstruction={setSystemInstruction}
            addNetworkLog={addNetworkLog}
            updateNetworkLog={updateNetworkLog}
            fileToBase64={fileToBase64}
            isQuotaExceeded={isQuotaExceeded}
          />
        )}
      </AnimatePresence>

      {/* Multi-Turn Inspector Modal */}
      <AnimatePresence>
        {selectedImage && (
          <ImageDetailModal
            selectedImage={selectedImage}
            setSelectedImage={setSelectedImage}
            showSlider={showSlider}
            setShowSlider={setShowSlider}
            goToPreviousImage={goToPreviousImage}
            goToNextImage={goToNextImage}
            images={images}
            openImageDetail={openImageDetail}
            isAnalyzing={isAnalyzing}
            handleAnalyze={handleAnalyze}
            analysisResult={analysisResult}
            setPrompt={setPrompt}
            reprocessPrompt={selectedImage.reprocessPrompt || ''}
            setReprocessPrompt={setReprocessPrompt}
            refineSource={refineSource}
            setRefineSource={setRefineSource}
            isProcessing={isProcessing}
            reprocessSingle={reprocessSingle}
            handleImprovePrompt={handleImprovePrompt}
            isImprovingPrompt={isImprovingPrompt}
            suffix={suffix}
            removeImage={removeImage}
            setImages={setImages}
            saveAs={triggerBlobDownload}
            characterContextCount={
              workspaceMode === 'dressup'
                ? activeClothingImages.length
                : activeContextImages.length
            }
            characterContextEnabled={
              workspaceMode === 'dressup'
                ? activeClothingImages.length > 0
                : characterContextEnabled
            }
            maxContextImages={maxContextImages}
            onOpenCharacterDrawer={() => setShowCharacterDrawer(true)}
            isReferenceAnchor={referenceAnchor?.id === selectedImage.id}
            toggleReferenceAnchor={toggleReferenceAnchor}
            spicyApiKey={spicyApiKey}
            resolution={resolution}
            analysisSuggestions={analysisSuggestions}
            onAnimateVideo={pullTriggerMotion}
          />
        )}
      </AnimatePresence>

      <BatchIdentifyModal
        showAddressPrompt={showAddressPrompt}
        setShowAddressPrompt={setShowAddressPrompt}
        pendingImagesCount={pendingImages.length}
        propertyAddress={propertyAddress}
        setPropertyAddress={setPropertyAddress}
        onStartSession={() => {
          setImages((prev) => [...prev, ...pendingImages]);
          setPendingImages([]);
          setShowAddressPrompt(false);
        }}
        onSkip={() => {
          setPropertyAddress('');
          setImages((prev) => [...prev, ...pendingImages]);
          setPendingImages([]);
          setShowAddressPrompt(false);
        }}
      />

      <FavoriteNamingModal
        showNamingFavorite={showNamingFavorite}
        setShowNamingFavorite={setShowNamingFavorite}
        favoriteName={favoriteName}
        setFavoriteName={setFavoriteName}
        pendingFavoritePrompt={pendingFavoritePrompt}
        handleSaveFavorite={handleSaveFavorite}
      />

      <BatchPromptModal
        isOpen={showBatchPromptModal}
        onClose={() => setShowBatchPromptModal(false)}
        onGenerateBatch={generateBatchPrompts}
        defaultConcurrency={concurrencyLimit}
        characterContextCount={activeContextImages.length}
        characterContextEnabled={characterContextEnabled}
        onOpenCharacterDrawer={() => setShowCharacterDrawer(true)}
        parsePromptsSystemPrompt={promptInjections.parsePromptsSystemPrompt}
      />

      <CharacterContextDrawer
        isOpen={showCharacterDrawer}
        onClose={() => setShowCharacterDrawer(false)}
        characterContextImages={characterContextImages}
        setCharacterContextImages={setCharacterContextImages}
        characterContextEnabled={characterContextEnabled}
        setCharacterContextEnabled={setCharacterContextEnabled}
        characterName={characterName}
        setCharacterName={setCharacterName}
        characterNotes={characterNotes}
        setCharacterNotes={setCharacterNotes}
        maxContextImages={maxContextImages}
        activeModelName={activeModelCapabilities.name}
        vault={vault}
      />

      <DirectorPanel
        isOpen={showDirectorDrawer}
        onClose={() => setShowDirectorDrawer(false)}
        currentPrompt={
          workspaceMode === 'swap'
            ? swapDirective
            : workspaceMode === 'dressup'
              ? dressUpDirective
              : prompt
        }
        activeImageName={selectedImage?.file.name}
        referenceAnchorName={referenceAnchor?.title || referenceAnchor?.file.name}
        mediaType={mediaType}
        domain={studioDomain}
        directorSystemPrompt={promptInjections.directorSystemPrompt}
        onPullTriggerPlate={pullTriggerPlate}
        onPullTriggerMotion={pullTriggerMotion}
        onSendToDeck={(newPrompt) =>
          workspaceMode === 'swap'
            ? setSwapDirective(newPrompt)
            : workspaceMode === 'dressup'
              ? setDressUpDirective(newPrompt)
              : setPrompt(newPrompt)
        }
      />

      <Chatbot
        uploadedImages={images.map((img) => ({ url: img.preview, name: img.file.name }))}
        onUpdatePrompt={setPrompt}
        onProcessBatch={processBatch}
        chatSystemPrompt={promptInjections.chatSystemPrompt}
      />

      <SettingsModal
        isOpen={showSettingsModal}
        onClose={() => setShowSettingsModal(false)}
        selectedModel={selectedModel}
        setSelectedModel={setSelectedModel}
        veoModel={videoModel}
        setVeoModel={(m: any) => {
          setVideoModel(m);
          setVeoOption(m);
        }}
        videoAspectRatio={aspectRatio === 'auto' ? '16:9' : aspectRatio}
        setVideoAspectRatio={setAspectRatio}
        videoSize={videoResolution}
        setVideoSize={setVideoResolution}
        videoDuration={
          videoDuration === 'auto' ? -1 : parseInt(String(videoDuration).replace(/[^\d]/g, ''), 10) || 5
        }
        setVideoDuration={(d: number) => setVideoDuration(d === -1 ? 'auto' : `${d}s`)}
        resolution={resolution}
        setResolution={(r: any) => setResolution(r)}
        spicySize={spicySize}
        setSpicySize={setSpicySize}
        spicyQuality={spicyQuality}
        setSpicyQuality={setSpicyQuality}
        spicyApiKey={spicyApiKey}
        onSaveKey={handleSaveSpicyKey}
        systemPrompt={systemInstruction}
        setSystemPrompt={setSystemInstruction}
        studioDomain={studioDomain}
        onSwitchDomain={handleSwitchDomain}
        promptInjections={promptInjections}
        onUpdatePromptInjection={updatePromptInjection}
        onResetPromptInjection={resetPromptInjection}
        onResetAllPromptInjections={resetAllPromptInjections}
        concurrency={concurrencyLimit}
        setConcurrency={setConcurrencyLimit}
        thinkingLevel={thinkingLevel}
        setThinkingLevel={setThinkingLevel}
        priority={tier}
        setPriority={setTier}
        currentPrompt={prompt}
      />

      <PromptBlueprintsModal
        isOpen={showBlueprintsModal}
        onClose={() => setShowBlueprintsModal(false)}
        initialMediaType={workspaceMode === 'video' ? 'video' : 'photo'}
        onUseBlueprint={(bpPrompt, bpMediaType, bpSystemPrompt) => {
          if (bpMediaType === 'video' && workspaceMode !== 'video') {
            setWorkspaceMode('video');
          } else if (bpMediaType === 'photo' && workspaceMode === 'video') {
            setWorkspaceMode('photo');
          }
          if (workspaceMode === 'swap' && bpMediaType === 'photo') {
            setSwapDirective(bpPrompt);
          } else if (workspaceMode === 'dressup' && bpMediaType === 'photo') {
            setDressUpDirective(bpPrompt);
          } else {
            setPrompt(bpPrompt);
          }
          if (bpSystemPrompt) {
            setSystemInstruction(bpSystemPrompt);
          }
        }}
        recentPrompts={recentUniquePrompts}
        onDeleteRecent={(idx) => {
          const target = recentUniquePrompts[idx];
          if (target) setHiddenRecents((prev) => [...prev, target]);
        }}
        onClearRecents={() => setHiddenRecents((prev) => [...prev, ...recentUniquePrompts])}
        customPresets={favorites}
        onSavePreset={(name, bpPrompt, sysPrompt, domain, bpMediaType) => {
          saveFavoritePrompt({
            id: crypto.randomUUID(),
            name,
            prompt: bpPrompt,
            systemPrompt: sysPrompt,
            domain: domain || 'custom',
            mediaType: bpMediaType || 'photo',
            timestamp: Date.now()
          });
        }}
        onUpdatePreset={(id, name, bpPrompt, sysPrompt, domain, bpMediaType) => {
          const existing = favorites.find((f) => f.id === id);
          saveFavoritePrompt({
            id,
            name,
            prompt: bpPrompt,
            systemPrompt: sysPrompt ?? existing?.systemPrompt,
            domain: domain ?? existing?.domain ?? 'custom',
            mediaType: bpMediaType ?? existing?.mediaType ?? 'photo',
            timestamp: existing?.timestamp || Date.now()
          });
        }}
        onDeletePreset={deleteFavoritePrompt}
      />
    </div>
  );
}
