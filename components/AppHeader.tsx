'use client';

import React from 'react';
import {
  History,
  Settings,
  Download,
  Loader2,
  Info,
  X,
  User as UserIcon,
  Clapperboard,
  Image as ImageIcon,
  Users,
  Shirt,
  Film,
  Layers
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { User } from 'firebase/auth';
import type { WorkspaceMode } from '@/hooks/useREBE';

interface AppHeaderProps {
  user: User | null;
  isAuthLoading: boolean;
  workspaceMode?: WorkspaceMode;
  setWorkspaceMode?: (mode: WorkspaceMode) => void;
  targetPlatesCount?: number;
  maxContextImages?: number;
  activeModelName?: string;
  showMemory: boolean;
  setShowMemory: (show: boolean) => void;
  showSettingsDrawer: boolean;
  setShowSettingsDrawer: (show: boolean) => void;
  showCharacterDrawer: boolean;
  setShowCharacterDrawer: (show: boolean) => void;
  showDirectorDrawer?: boolean;
  setShowDirectorDrawer?: (show: boolean) => void;
  showBlueprintsModal?: boolean;
  setShowBlueprintsModal?: (show: boolean) => void;
  characterContextCount: number;
  characterContextEnabled: boolean;
  isProcessing: boolean;
  activeTasksCount?: number;
  queuedTasksCount?: number;
  processedCount: number;
  totalToProcess: number;
  hasCompletedImages: boolean;
  completedCount?: number;
  isExporting?: boolean;
  downloadAll: () => void;
  handleLogin: () => void;
  handleLogout: () => void;
  isQuotaExceeded: boolean;
  showQuotaBanner: boolean;
  setShowQuotaBanner: (show: boolean) => void;
  handleRetrySync: () => void;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  user,
  isAuthLoading,
  workspaceMode = 'photo',
  setWorkspaceMode,
  targetPlatesCount = 0,
  maxContextImages = 10,
  activeModelName,
  showMemory,
  setShowMemory,
  showSettingsDrawer,
  setShowSettingsDrawer,
  showCharacterDrawer,
  setShowCharacterDrawer,
  showDirectorDrawer = false,
  setShowDirectorDrawer,
  showBlueprintsModal = false,
  setShowBlueprintsModal,
  characterContextCount,
  characterContextEnabled,
  isProcessing,
  activeTasksCount = 0,
  queuedTasksCount = 0,
  processedCount,
  totalToProcess,
  hasCompletedImages,
  completedCount = 0,
  isExporting = false,
  downloadAll,
  handleLogin,
  handleLogout,
  isQuotaExceeded,
  showQuotaBanner,
  setShowQuotaBanner,
  handleRetrySync
}) => {
  const workspaceTabs: Array<{
    id: WorkspaceMode;
    label: string;
    shortLabel: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'photo',
      label: 'Photo Retouching',
      shortLabel: 'Photo',
      icon: <ImageIcon size={13} />
    },
    {
      id: 'swap',
      label: 'Character Swap',
      shortLabel: 'Char Swap',
      icon: <Users size={13} />
    },
    {
      id: 'dressup',
      label: 'Virtual Dress-Up',
      shortLabel: 'Dress-Up',
      icon: <Shirt size={13} />
    },
    {
      id: 'video',
      label: 'Video Motion',
      shortLabel: 'Video',
      icon: <Film size={13} />
    }
  ];

  return (
    <>
      {isQuotaExceeded && showQuotaBanner && (
        <div className="bg-amber-50 border-b border-amber-200 p-2 text-center relative">
          <div className="text-[10px] text-amber-800 flex items-center justify-center gap-4">
            <div className="flex items-center gap-2">
              <Info size={12} className="text-amber-500" />
              <span>
                Project Firestore daily read-unit quota reached (metered per 4 KB across the Firebase project).
                Local IndexedDB vault and history still work normally.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleRetrySync}
                className="bg-amber-100 hover:bg-amber-200 text-amber-900 px-3 py-1 rounded-md font-bold uppercase tracking-wider text-[9px] transition-colors border border-amber-300/60 cursor-pointer"
              >
                Retry Sync
              </button>
              <button
                onClick={() => setShowQuotaBanner(false)}
                className="p-1 hover:bg-amber-200 rounded text-amber-600 transition-colors cursor-pointer"
                title="Dismiss"
              >
                <X size={14} />
              </button>
            </div>
          </div>
        </div>
      )}

      <header className="bg-black sticky top-0 z-40 px-3 sm:px-6 py-2 sm:py-2.5 flex flex-col gap-2 border-b border-white/10">
        <div className="flex items-center justify-between gap-2 sm:gap-3 w-full">
          {/* Brand + Workspace Mode Switcher */}
          <div className="flex items-center gap-2 sm:gap-4 min-w-0 flex-1">
            <div className="sm:hidden flex items-center shrink-0">
              <div className="w-7 h-7 rounded-lg border border-white/80 flex items-center justify-center bg-white/5">
                <span className="font-sans font-black italic tracking-tighter text-base text-white">
                  B
                </span>
              </div>
            </div>

            <div className="hidden sm:flex flex-col items-start shrink-0">
              <div className="flex items-baseline text-white">
                <span className="font-sans font-black italic tracking-tighter text-2xl">
                  BATCH
                </span>
                <span className="font-sans font-light italic tracking-tight text-2xl">
                  LAB
                </span>
              </div>
            </div>

            {/* Dedicated Workspace Mode Switcher */}
            {setWorkspaceMode && (
              <nav
                aria-label="Workspace Modes"
                className="flex items-center bg-zinc-900 p-0.5 sm:p-1 rounded-xl border border-white/10 overflow-x-auto no-scrollbar max-w-full"
              >
                {workspaceTabs.map((tab) => {
                  const isActive = workspaceMode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setWorkspaceMode(tab.id)}
                      className={`px-2 sm:px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                        isActive
                          ? tab.id === 'swap'
                            ? 'bg-amber-400 text-black'
                            : tab.id === 'dressup'
                              ? 'bg-emerald-400 text-black'
                              : tab.id === 'video'
                                ? 'bg-purple-600 text-white'
                                : 'bg-white text-black'
                          : 'text-gray-400 hover:text-white hover:bg-white/5'
                      }`}
                    >
                      {tab.icon}
                      <span className="hidden 2xl:inline">{tab.label}</span>
                      <span className="2xl:hidden">{tab.shortLabel}</span>
                    </button>
                  );
                })}
              </nav>
            )}
          </div>

          {/* Right Action Toolbar */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Unboxed Mono Telemetry Line */}
            <div className="hidden xl:flex items-center gap-2 pr-2 font-mono tabular-nums text-[10px] text-white/55">
              {activeModelName && (
                <>
                  <span className="text-white/80 font-bold">{activeModelName}</span>
                  <span>·</span>
                </>
              )}
              <span>{targetPlatesCount} Images</span>
              <span>·</span>
              <span
                className={
                  characterContextEnabled && characterContextCount > 0
                    ? 'text-amber-400 font-bold'
                    : ''
                }
              >
                {Math.min(characterContextCount, maxContextImages)}/{maxContextImages} Refs
              </span>
              {(activeTasksCount > 0 || queuedTasksCount > 0) && (
                <>
                  <span>·</span>
                  <span className="text-emerald-400 font-bold flex items-center gap-1">
                    <Loader2 size={10} className="animate-spin" />
                    {activeTasksCount} Active / {queuedTasksCount} Queued
                  </span>
                </>
              )}
            </div>

            {!isAuthLoading &&
              (user ? (
                <div className="flex items-center gap-2.5 mr-1 bg-white/5 px-2 py-1 rounded-xl border border-white/10">
                  <div className="text-right hidden md:block">
                    <p className="text-[10px] font-bold text-white leading-none">
                      {user.displayName}
                    </p>
                    <button
                      onClick={handleLogout}
                      className="text-[9px] text-gray-400 hover:text-red-400 transition-colors cursor-pointer"
                    >
                      Sign Out
                    </button>
                  </div>
                  <img
                    src={user.photoURL || ''}
                    alt="Profile"
                    className="w-6 h-6 rounded-full border border-white/20"
                  />
                </div>
              ) : (
                <button
                  onClick={handleLogin}
                  className="text-[10px] font-bold uppercase tracking-wider text-white hover:bg-white/10 px-3 py-1.5 rounded-lg transition-all border border-white/20 cursor-pointer"
                >
                  Sign In
                </button>
              ))}

            {setShowBlueprintsModal && (
              <button
                onClick={() => setShowBlueprintsModal(!showBlueprintsModal)}
                className={`px-2.5 py-1.5 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider rounded-lg transition-all border cursor-pointer ${
                  showBlueprintsModal
                    ? 'bg-blue-600 text-white border-blue-500'
                    : 'bg-blue-500/15 hover:bg-blue-500/25 text-blue-300 border-blue-500/35'
                }`}
                title="Prompt Stack & Editable Blueprints Library"
              >
                <Layers className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Blueprints</span>
              </button>
            )}

            {setShowDirectorDrawer && (
              <button
                onClick={() => setShowDirectorDrawer(!showDirectorDrawer)}
                className={`px-2.5 py-1.5 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider rounded-lg transition-all border cursor-pointer ${
                  showDirectorDrawer
                    ? 'bg-amber-400 text-black border-amber-400'
                    : 'bg-amber-400/10 hover:bg-amber-400/20 text-amber-400 border-amber-400/30'
                }`}
                title="AI Creative Director"
              >
                <Clapperboard className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Director</span>
              </button>
            )}

            {/* Character Reference Vault Drawer Button */}
            <button
              onClick={() => setShowCharacterDrawer(!showCharacterDrawer)}
              className={`px-2.5 py-1.5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider rounded-lg transition-all border cursor-pointer ${
                showCharacterDrawer
                  ? 'bg-white text-black border-white'
                  : characterContextCount > 0 && characterContextEnabled
                    ? 'bg-white/15 text-white border-amber-400/50'
                    : 'bg-white/10 hover:bg-white/20 text-white border-white/10'
              }`}
              title={`Character Reference Vault (Up to ${maxContextImages} Active Context Images)`}
            >
              <UserIcon
                className={`w-3.5 h-3.5 ${
                  characterContextCount > 0 && characterContextEnabled
                    ? 'text-amber-400'
                    : 'text-gray-300'
                }`}
              />
              <span className="hidden md:inline font-mono tabular-nums">
                {characterContextCount > 0 && characterContextEnabled
                  ? `Refs (${Math.min(characterContextCount, maxContextImages)}/${maxContextImages})`
                  : 'Ref Vault'}
              </span>
            </button>

            <button
              onClick={() => setShowMemory(!showMemory)}
              className={`px-2.5 py-1.5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider rounded-lg transition-all border cursor-pointer ${
                showMemory
                  ? 'bg-white text-black border-white'
                  : 'bg-white/10 hover:bg-white/20 text-white border-white/10'
              }`}
              title="History"
            >
              <History className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">History</span>
            </button>

            <button
              onClick={() => setShowSettingsDrawer(!showSettingsDrawer)}
              className={`px-2.5 py-1.5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider rounded-lg transition-all border cursor-pointer ${
                showSettingsDrawer
                  ? 'bg-white text-black border-white'
                  : 'bg-white/10 hover:bg-white/20 text-white border-white/10'
              }`}
              title="Engine Settings & API Capabilities"
            >
              <Settings className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Config</span>
            </button>

            {hasCompletedImages && (
              <button
                type="button"
                onClick={downloadAll}
                disabled={isExporting}
                title={completedCount > 1 ? `Export ${completedCount} completed files as ZIP` : 'Export completed file'}
                className="px-3 py-1.5 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider bg-accent hover:bg-accent-dark disabled:opacity-60 text-white rounded-lg transition-all cursor-pointer"
              >
                {isExporting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span className="hidden sm:inline">
                  {isExporting
                    ? 'Exporting...'
                    : completedCount > 1
                      ? `Export All (${completedCount})`
                      : 'Export'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Global Batch Progress Strip */}
        <AnimatePresence>
          {isProcessing && totalToProcess > 0 && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="w-full pt-1.5 border-t border-white/10"
            >
              <div className="flex items-center justify-between mb-1 px-1">
                <div className="flex items-center gap-2 font-mono text-[9px] uppercase tracking-wider text-white/60">
                  <Loader2 size={10} className="text-amber-400 animate-spin" />
                  <span>
                    {workspaceMode === 'swap'
                      ? 'Character Swap Batch'
                      : workspaceMode === 'dressup'
                        ? 'Virtual Dress-Up Batch'
                        : workspaceMode === 'video'
                          ? 'Video Motion Queue'
                          : 'Photo Retouching Queue'}
                  </span>
                </div>
                <span className="text-[9px] font-mono tabular-nums font-bold text-amber-400">
                  {processedCount} / {totalToProcess}
                </span>
              </div>
              <div className="h-1 w-full bg-white/10 rounded-full overflow-hidden">
                <motion.div
                  className="h-full bg-amber-400"
                  initial={{ width: 0 }}
                  animate={{
                    width: `${Math.min(100, (processedCount / totalToProcess) * 100)}%`
                  }}
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>
    </>
  );
};
