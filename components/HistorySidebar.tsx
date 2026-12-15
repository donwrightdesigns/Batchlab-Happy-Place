'use client';

import React, { useRef, useState } from 'react';
import { 
  History, 
  X, 
  Download, 
  Folder, 
  Clock, 
  Image as ImageIcon, 
  MapPin, 
  RefreshCw, 
  Upload, 
  Trash2, 
  Loader2 
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  extensionFromMime,
  resolveMediaBlob,
  triggerBlobDownload
} from '@/lib/download';
import { 
  Batch, 
  MemoryItem, 
  getFullMemoryItem, 
  getAllLocalImageDataEntries,
  clearMemory, 
  saveToMemory, 
  saveSystemInstruction 
} from '@/lib/memory';

async function convertImageBlobToJpeg(blob: Blob): Promise<Blob> {
  const type = (blob.type || '').toLowerCase();
  if (type === 'image/jpeg' || type === 'image/jpg' || type.startsWith('video/')) {
    return blob;
  }
  if (!type.startsWith('image/')) {
    return blob;
  }
  return new Promise<Blob>((resolve) => {
    const objectUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx || !canvas.width || !canvas.height) {
          URL.revokeObjectURL(objectUrl);
          resolve(blob);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0);
        canvas.toBlob(
          (jpgBlob) => {
            URL.revokeObjectURL(objectUrl);
            resolve(jpgBlob && jpgBlob.size > 0 ? jpgBlob : blob);
          },
          'image/jpeg',
          0.94
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(blob);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(blob);
    };
    img.src = objectUrl;
  });
}

interface HistorySidebarProps {
  setShowMemory: (show: boolean) => void;
  historyTab: 'edits' | 'batches';
  setHistoryTab: (tab: 'edits' | 'batches') => void;
  batches: Batch[];
  memory: MemoryItem[];
  downloadBatch: (batch: Batch) => void;
  dataUrlToBlobUrl: (dataUrl: string) => Promise<string>;
  setImages: (images: any[]) => void;
  setPrompt: (prompt: string) => void;
  setSystemInstruction: (inst: string) => void;
  addNetworkLog: (type: string, message: string) => string;
  updateNetworkLog: (id: string, status: 'success' | 'error', message?: string) => void;
  fileToBase64: (file: File) => Promise<string>;
  isQuotaExceeded?: boolean;
}

export const HistorySidebar: React.FC<HistorySidebarProps> = ({
  setShowMemory,
  historyTab,
  setHistoryTab,
  batches,
  memory,
  downloadBatch,
  dataUrlToBlobUrl,
  setImages,
  setPrompt,
  setSystemInstruction,
  addNetworkLog,
  updateNetworkLog,
  fileToBase64,
  isQuotaExceeded
}) => {
  const importInputRef = useRef<HTMLInputElement>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [exportProgress, setExportProgress] = useState<string | null>(null);

  const handleExportAllEditsZip = async () => {
    if (exportProgress) return;
    setExportProgress('Scanning...');
    const logId = addNetworkLog('ZIP Export', 'Collecting full-resolution edits from history & local cache...');
    try {
      // Lazy: jszip is only needed when exporting.
      const { default: JSZip } = await import('jszip');
      const zip = new JSZip();
      const seenIds = new Set<string>();
      const localEntries = await getAllLocalImageDataEntries();
      const localById = new Map(localEntries.map((entry) => [entry.id, entry]));

      const exportQueue: Array<{
        id: string;
        title?: string;
        mediaType?: 'image' | 'video';
        directSource?: string;
        fromMemory: boolean;
      }> = [];

      for (const item of memory) {
        if (!item.id || seenIds.has(item.id)) continue;
        seenIds.add(item.id);
        exportQueue.push({
          id: item.id,
          title: item.title,
          mediaType: item.mediaType,
          fromMemory: true
        });
      }

      for (const entry of localEntries) {
        if (!entry.id || seenIds.has(entry.id)) continue;
        const source = entry.editedImage || entry.originalImage;
        if (!source) continue;
        seenIds.add(entry.id);
        exportQueue.push({
          id: entry.id,
          directSource: source,
          fromMemory: false
        });
      }

      if (exportQueue.length === 0) {
        updateNetworkLog(logId, 'error', 'No edits found to export.');
        setExportProgress(null);
        return;
      }

      let exportedCount = 0;
      const usedFilenames = new Set<string>();

      for (let i = 0; i < exportQueue.length; i++) {
        const entry = exportQueue[i];
        setExportProgress(`${i + 1}/${exportQueue.length}`);

        let source = entry.directSource;
        let isVideo = entry.mediaType === 'video';

        if (entry.fromMemory) {
          const full = await getFullMemoryItem(entry.id);
          const localFallback = localById.get(entry.id);
          source =
            full?.editedImage ||
            localFallback?.editedImage ||
            full?.editedImageUrl ||
            full?.editedThumbnail ||
            full?.originalImage ||
            localFallback?.originalImage ||
            full?.originalImageUrl;
          if (full?.mediaType === 'video') isVideo = true;
        }

        if (!source) continue;

        const rawBlob = await resolveMediaBlob(source);
        if (!rawBlob) continue;

        if (source.startsWith('data:video/') || rawBlob.type.startsWith('video/')) {
          isVideo = true;
        }

        const finalBlob = isVideo ? rawBlob : await convertImageBlobToJpeg(rawBlob);
        const ext = isVideo
          ? extensionFromMime(finalBlob.type, '.mp4')
          : extensionFromMime(finalBlob.type, '.jpg');

        const safeTitle = (entry.title || '')
          .replace(/\.[^/.]+$/, '')
          .replace(/[^a-zA-Z0-9_-]+/g, '_')
          .replace(/^_+|_+$/g, '')
          .slice(0, 40);
        const shortId = entry.id.slice(0, 8);
        const prefix = String(exportedCount + 1).padStart(2, '0');
        let filename = safeTitle
          ? `${prefix}_${safeTitle}_${shortId}${ext}`
          : `${prefix}_edit_${shortId}${ext}`;

        let dupIndex = 2;
        while (usedFilenames.has(filename)) {
          filename = safeTitle
            ? `${prefix}_${safeTitle}_${shortId}_${dupIndex}${ext}`
            : `${prefix}_edit_${shortId}_${dupIndex}${ext}`;
          dupIndex++;
        }
        usedFilenames.add(filename);

        zip.file(filename, finalBlob);
        exportedCount++;
      }

      if (exportedCount === 0) {
        updateNetworkLog(logId, 'error', 'No downloadable media found in edits.');
        setExportProgress(null);
        return;
      }

      setExportProgress('Zipping...');
      const zipBlob = await zip.generateAsync({
        type: 'blob',
        compression: 'STORE'
      });
      const dateStamp = new Date().toISOString().slice(0, 10);
      triggerBlobDownload(zipBlob, `individual_edits_${dateStamp}.zip`);
      updateNetworkLog(logId, 'success', `Exported ${exportedCount} file${exportedCount === 1 ? '' : 's'} as ZIP.`);
    } catch (err: any) {
      console.error('Failed to export all edits ZIP:', err);
      updateNetworkLog(logId, 'error', err?.message || 'Failed to build ZIP archive.');
    } finally {
      setExportProgress(null);
    }
  };

  return (
    <>
      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={() => setShowMemory(false)}
        className="fixed inset-0 bg-black/20 backdrop-blur-sm z-50"
      />
      <motion.div 
        initial={{ x: '100%', opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        exit={{ x: '100%', opacity: 0 }}
        className="fixed right-0 top-0 bottom-0 w-full sm:w-[500px] md:w-[600px] lg:w-[800px] bg-[#fcfcfc] z-50 shadow-2xl flex flex-col"
      >
        <div className="p-4 sm:p-10 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between bg-white sticky top-0 z-10 gap-4">
          <div className="flex items-center justify-between w-full sm:w-auto">
            <div className="flex items-center gap-4">
              <div className="p-3 bg-black rounded-2xl text-white">
                <History size={24} />
              </div>
              <div>
                <h2 className="font-display font-black text-3xl tracking-tight uppercase leading-none">WORK SESSIONS</h2>
                <div className="flex items-center gap-2 mt-2">
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-[0.2em]">Archived Enhancement History</p>
                  {isQuotaExceeded && (
                    <span className="text-[8px] font-black uppercase tracking-widest bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full border border-amber-200">
                      Local Mode
                    </span>
                  )}
                </div>
              </div>
            </div>
            <button onClick={() => setShowMemory(false)} className="p-3 hover:bg-gray-100 rounded-2xl transition-colors border border-gray-100 sm:hidden shadow-sm">
              <X className="w-6 h-6" />
            </button>
          </div>
          <div className="flex items-center gap-3">
            <button 
              onClick={() => setHistoryTab('batches')}
              className={`text-[10px] font-black uppercase tracking-widest px-6 py-3 rounded-xl transition-all shadow-sm ${historyTab === 'batches' ? 'bg-black text-white' : 'bg-white text-gray-500 hover:bg-gray-50 border border-gray-100'}`}
            >
              Sessions
            </button>
            <button 
              onClick={() => setHistoryTab('edits')}
              className={`text-[10px] font-black uppercase tracking-widest px-6 py-3 rounded-xl transition-all shadow-sm ${historyTab === 'edits' ? 'bg-black text-white' : 'bg-white text-gray-500 hover:bg-gray-50 border border-gray-100'}`}
            >
              Individual Edits
            </button>
            <button onClick={() => setShowMemory(false)} className="hidden sm:block p-3 hover:bg-gray-100 rounded-2xl transition-colors border border-gray-100 shadow-sm bg-white">
              <X className="w-6 h-6" />
            </button>
          </div>
        </div>
        
        <div className="flex-1 overflow-y-auto p-4 sm:p-8">
          {historyTab === 'batches' ? (
            <div className="grid grid-cols-1 gap-6">
              {batches.length === 0 ? (
                <div className="col-span-full text-center py-40 text-gray-400 bg-white rounded-[40px] border border-dashed border-gray-200 shadow-sm">
                  <Folder size={64} className="mx-auto mb-6 opacity-10" />
                  <p className="text-sm font-black uppercase tracking-widest">No sessions recorded</p>
                </div>
              ) : (
                batches.map((batch) => (
                  <div key={batch.id} className="bg-white rounded-[32px] overflow-hidden shadow-sm hover:shadow-2xl hover:-translate-y-1 transition-all border border-gray-100 flex flex-col group">
                    <div className="grid grid-cols-4 h-32 bg-gray-50 border-b border-gray-50 overflow-hidden">
                      {batch.thumbnails.concat(Array(4).fill(null)).slice(0, 4).map((thumb, idx) => (
                        <div key={idx} className="bg-gray-100 overflow-hidden relative group/thumb">
                          {thumb ? (
                            thumb.startsWith('data:video/') || thumb.includes('blob:') ? (
                              <video src={thumb} className="w-full h-full object-cover" muted playsInline />
                            ) : (
                              <img src={thumb} alt="Preview" className="w-full h-full object-cover grayscale-[0.3] group-hover/thumb:grayscale-0 transition-all duration-700 transform group-hover/thumb:scale-110" />
                            )
                          ) : (
                            <div className="w-full h-full flex items-center justify-center opacity-5">
                              <ImageIcon size={16} />
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    <div className="p-8 flex-1 flex flex-col">
                      <div className="flex items-start justify-between mb-6">
                        <div className="flex-1">
                          <h3 className="font-display font-black text-2xl tracking-tight uppercase leading-tight mb-2 line-clamp-1">{batch.title}</h3>
                          <div className="flex items-center gap-3 text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                            <div className="flex items-center gap-1">
                              <Clock size={12} className="text-accent" />
                              <span>{new Date(batch.timestamp).toLocaleDateString()}</span>
                            </div>
                            <span className="opacity-30">|</span>
                            <div className="flex items-center gap-1">
                              <ImageIcon size={12} className="text-accent" />
                              <span>{batch.imageIds.length} Photos</span>
                            </div>
                          </div>
                        </div>
                        <div className="flex gap-2 shrink-0">
                          <button 
                            className="p-3 bg-gray-50 rounded-2xl hover:bg-black hover:text-white transition-all border border-gray-100"
                            title="Download Batch"
                            onClick={() => downloadBatch(batch)}
                          >
                            <Download size={16} />
                          </button>
                          <button 
                            className="p-3 bg-gray-50 rounded-2xl hover:bg-black hover:text-white transition-all border border-gray-100 cursor-pointer"
                            title="Restore Session"
                            onClick={async () => {
                              const logId = addNetworkLog('Session Restore', `Restoring ${batch.title}...`);
                              const restoredImages: any[] = [];
                              for (const id of batch.imageIds) {
                                const m = await getFullMemoryItem(id);
                                if (m) {
                                  const origSrc = m.originalImage || m.originalImageUrl || m.originalThumbnail || '';
                                  const editSrc = m.editedImage || m.editedImageUrl || m.editedThumbnail || '';
                                  const origPreview = origSrc ? await dataUrlToBlobUrl(origSrc) : '';
                                  const editPreview = editSrc ? await dataUrlToBlobUrl(editSrc) : undefined;
                                  const mediaType = m.mediaType || 'image';
                                  const versions = [
                                    {
                                      id: 'original',
                                      url: origPreview || editPreview || '',
                                      prompt: 'Original raw photo',
                                      timestamp: (m.timestamp || Date.now()) - 1000,
                                      label: 'Original',
                                      mediaType: 'image' as const,
                                      sourceType: 'original' as const
                                    },
                                    ...(editPreview
                                      ? [
                                          {
                                            id: 'v1',
                                            url: editPreview,
                                            prompt: m.finalPrompt || m.prompt || 'Restored result',
                                            timestamp: m.timestamp || Date.now(),
                                            label: 'v1',
                                            mediaType,
                                            sourceType: 'original' as const
                                          }
                                        ]
                                      : [])
                                  ];
                                  restoredImages.push({
                                    id: m.id,
                                    file: new File([], m.title || 'Restored File'),
                                    preview: origPreview || editPreview || '',
                                    status: 'completed',
                                    result: editSrc || undefined,
                                    resultPreview: editPreview,
                                    analysis: m.analysis,
                                    usedAnalysis: m.usedAnalysis,
                                    finalPrompt: m.finalPrompt || m.prompt,
                                    reprocessPrompt: m.finalPrompt || m.prompt,
                                    title: m.title,
                                    textOverlay: m.textOverlay,
                                    concept: m.concept,
                                    memoryId: m.id,
                                    mediaType,
                                    versions,
                                    activeVersionId: editPreview ? 'v1' : 'original'
                                  });
                                }
                              }
                              if (restoredImages.length > 0) {
                                setImages(restoredImages);
                                if (batch.prompt) setPrompt(batch.prompt);
                                if (batch.systemInstruction) {
                                  setSystemInstruction(batch.systemInstruction);
                                  saveSystemInstruction(batch.systemInstruction);
                                }
                                setShowMemory(false);
                                updateNetworkLog(logId, 'success', `Restored ${restoredImages.length} photos from session.`);
                              } else {
                                updateNetworkLog(logId, 'error', 'No images found in this session.');
                              }
                            }}
                          >
                            <Folder size={16} />
                          </button>
                        </div>
                      </div>

                      <div className="flex-1">
                        <div className="p-4 bg-gray-50 rounded-2xl border border-gray-100 mb-6 italic">
                          <p className="text-[11px] text-gray-500 font-medium leading-relaxed line-clamp-3">
                            &quot;{batch.prompt || memory.find(m => m.id === batch.imageIds[0])?.prompt || 'No prompt info'}&quot;
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-2 mb-8">
                          {batch.tags?.map(tag => (
                            <span key={tag} className="text-[9px] font-black uppercase tracking-widest bg-accent text-white px-3 py-1.5 rounded-lg">
                              {tag}
                            </span>
                          ))}
                          {batch.address && (
                            <span className="text-[9px] font-black uppercase tracking-widest bg-gray-900 text-white px-3 py-1.5 rounded-lg flex items-center gap-1.5">
                              <MapPin size={10} />
                              {batch.address.split(',')[0]}
                            </span>
                          )}
                        </div>
                      </div>
                      
                      <div className="mt-auto pt-6 border-t border-gray-50 flex items-center justify-between">
                        <button 
                          onClick={() => {
                            const logId = addNetworkLog('Config Restore', `Restored prompt from ${batch.title}`);
                            if (batch.prompt) setPrompt(batch.prompt);
                            if (batch.systemInstruction) {
                              setSystemInstruction(batch.systemInstruction);
                              saveSystemInstruction(batch.systemInstruction);
                            }
                            updateNetworkLog(logId, 'success', 'Session prompt & config loaded.');
                            setShowMemory(false);
                          }}
                          className="text-[10px] font-black uppercase tracking-widest text-accent hover:underline flex items-center gap-2 cursor-pointer"
                        >
                          <RefreshCw size={12} />
                          Reuse Config
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex items-center justify-between bg-white p-4 rounded-2xl border border-gray-100">
                <p className="text-[10px] font-bold uppercase tracking-widest text-text-muted">Individual Edit Log</p>
                <div className="flex flex-wrap items-center justify-end gap-3">
                  <button
                    onClick={handleExportAllEditsZip}
                    disabled={Boolean(exportProgress)}
                    className="text-[10px] font-black uppercase tracking-widest bg-black text-white px-3 py-1.5 rounded-lg hover:bg-gray-800 disabled:opacity-60 transition-colors flex items-center gap-1.5 cursor-pointer"
                    title="Download all full-resolution edits & local IndexedDB cache as JPEG ZIP"
                  >
                    {exportProgress ? (
                      <>
                        <Loader2 size={10} className="animate-spin" />
                        {exportProgress}
                      </>
                    ) : (
                      <>
                        <Download size={10} />
                        Export All (ZIP)
                      </>
                    )}
                  </button>
                  <input
                    type="file"
                    ref={importInputRef}
                    className="hidden"
                    accept="image/*"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        const logId = addNetworkLog('History Import', `Importing ${file.name}...`);
                        const base64 = await fileToBase64(file);
                        await saveToMemory({
                          id: crypto.randomUUID(),
                          timestamp: Date.now(),
                          prompt: `Imported: ${file.name}`,
                          title: file.name,
                          status: 'completed',
                          originalImage: base64,
                          editedImage: base64,
                          settings: { prompt: `Imported: ${file.name}`, model: 'manual-import' }
                        });
                        updateNetworkLog(logId, 'success', `Imported ${file.name} into history.`);
                      }
                      // Reset input
                      e.target.value = '';
                    }}
                  />
                  <button 
                    onClick={() => importInputRef.current?.click()}
                    className="text-[10px] font-bold uppercase tracking-widest text-accent hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Upload size={10} />
                    Import Result
                  </button>
                  <button 
                    onClick={async () => {
                      if (!confirmClearAll) {
                        setConfirmClearAll(true);
                        setTimeout(() => setConfirmClearAll(false), 3500);
                        return;
                      }
                      setConfirmClearAll(false);
                      await clearMemory();
                    }}
                    className={`text-[10px] font-bold uppercase tracking-widest flex items-center gap-1 cursor-pointer ${
                      confirmClearAll ? 'bg-red-600 text-white px-2.5 py-1 rounded-lg' : 'text-red-500 hover:underline'
                    }`}
                  >
                    <Trash2 size={10} />
                    {confirmClearAll ? 'Confirm Clear All?' : 'Nuke Everything'}
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4">
                {memory.map((item) => (
                  <div key={item.id} className="bg-white p-6 rounded-[30px] border border-gray-100 hover:shadow-lg transition-all group">
                    <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-mono text-text-muted">
                            {new Date(item.timestamp).toLocaleString()}
                          </span>
                          {item.status === 'pending' && (
                            <span className="flex items-center gap-1 text-[8px] font-bold uppercase text-yellow-600 bg-yellow-50 px-1.5 py-0.5 rounded border border-yellow-200">
                              <Loader2 size={8} className="animate-spin" />
                              Pending
                            </span>
                          )}
                          {item.status === 'error' && (
                            <span className="text-[8px] font-bold uppercase text-red-600 bg-red-50 px-1.5 py-0.5 rounded border border-red-200" title={item.error}>
                              Error
                            </span>
                          )}
                        </div>
                        <div className="flex gap-3">
                          <button 
                            onClick={async () => {
                              const full = await getFullMemoryItem(item.id);
                              if (full?.originalImage) {
                                const blob = await resolveMediaBlob(full.originalImage);
                                if (!blob) return;
                                const isVideo = item.mediaType === 'video' || full.originalImage.startsWith('data:video/') || blob.type.startsWith('video/');
                                const ext = extensionFromMime(blob.type, isVideo ? '.mp4' : '.jpg');
                                triggerBlobDownload(blob, `original_${item.id}${ext}`);
                              }
                            }}
                            className="text-[10px] font-black uppercase text-gray-500 hover:underline flex items-center gap-1"
                          >
                            <Download size={10} />
                            Original
                          </button>
                          <button 
                            onClick={async () => {
                              const full = await getFullMemoryItem(item.id);
                              if (full?.editedImage) {
                                const blob = await resolveMediaBlob(full.editedImage);
                                if (!blob) return;
                                const isVideo = item.mediaType === 'video' || full.editedImage.startsWith('data:video/') || blob.type.startsWith('video/');
                                const ext = extensionFromMime(blob.type, isVideo ? '.mp4' : '.jpg');
                                triggerBlobDownload(blob, `processed_${item.id}${ext}`);
                              }
                            }}
                            className="text-[10px] font-black uppercase text-blue-600 hover:underline flex items-center gap-1"
                          >
                            <Download size={10} />
                            Result
                          </button>
                          <button 
                            onClick={async () => {
                              const m = await getFullMemoryItem(item.id);
                              if (m) {
                                const origSrc = m.originalImage || m.originalImageUrl || m.originalThumbnail || '';
                                const editSrc = m.editedImage || m.editedImageUrl || m.editedThumbnail || '';
                                const origPreview = origSrc ? await dataUrlToBlobUrl(origSrc) : '';
                                const editPreview = editSrc ? await dataUrlToBlobUrl(editSrc) : undefined;
                                const mediaType = m.mediaType || 'image';
                                const versions = [
                                  {
                                    id: 'original',
                                    url: origPreview || editPreview || '',
                                    prompt: 'Original raw photo',
                                    timestamp: (m.timestamp || Date.now()) - 1000,
                                    label: 'Original',
                                    mediaType: 'image' as const,
                                    sourceType: 'original' as const
                                  },
                                  ...(editPreview
                                    ? [
                                        {
                                          id: 'v1',
                                          url: editPreview,
                                          prompt: m.finalPrompt || m.prompt || 'Restored result',
                                          timestamp: m.timestamp || Date.now(),
                                          label: 'v1',
                                          mediaType,
                                          sourceType: 'original' as const
                                        }
                                      ]
                                    : [])
                                ];
                                setImages([{
                                  id: m.id,
                                  file: new File([], m.title || 'Restored File'), 
                                  preview: origPreview || editPreview || '',
                                  status: 'completed',
                                  result: editSrc || undefined,
                                  resultPreview: editPreview,
                                  analysis: m.analysis,
                                  usedAnalysis: m.usedAnalysis,
                                  finalPrompt: m.finalPrompt || m.prompt,
                                  reprocessPrompt: m.finalPrompt || m.prompt,
                                  title: m.title,
                                  textOverlay: m.textOverlay,
                                  concept: m.concept,
                                  memoryId: m.id,
                                  mediaType,
                                  versions,
                                  activeVersionId: editPreview ? 'v1' : 'original'
                                }]);
                                if (m.prompt) setPrompt(m.prompt);
                                if (m.systemInstruction) {
                                  setSystemInstruction(m.systemInstruction);
                                  saveSystemInstruction(m.systemInstruction);
                                }
                                setShowMemory(false);
                              }
                            }}
                            className="text-[10px] font-black uppercase text-accent hover:underline flex items-center gap-1 cursor-pointer"
                          >
                            <RefreshCw size={10} />
                            Restore
                          </button>
                        </div>
                    </div>
                    
                    <div className="flex gap-4">
                      <div className="w-20 h-20 bg-gray-50 rounded-2xl overflow-hidden border border-gray-100 flex-shrink-0">
                        {item.editedThumbnail || item.originalThumbnail ? (
                          (item.editedThumbnail || item.originalThumbnail)?.startsWith('data:video/') ? (
                            <video src={item.editedThumbnail || item.originalThumbnail || ''} className="w-full h-full object-cover" muted playsInline />
                          ) : (
                            <img src={item.editedThumbnail || item.originalThumbnail || ''} alt="Thumbnail" className="w-full h-full object-cover" />
                          )
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-gray-300">
                            <ImageIcon size={20} />
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[11px] text-gray-700 font-medium line-clamp-2 italic mb-3">
                          &quot;{item.prompt}&quot;
                        </p>
                        <div className="flex items-center gap-4">
                           <button 
                              onClick={() => {
                                 setPrompt(item.prompt);
                                 if (item.systemInstruction) {
                                   setSystemInstruction(item.systemInstruction);
                                   saveSystemInstruction(item.systemInstruction);
                                 }
                                 setShowMemory(false);
                              }}
                              className="text-[9px] font-black uppercase tracking-widest text-accent hover:underline flex items-center gap-1"
                           >
                              <RefreshCw size={10} />
                              Reuse
                           </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </>
  );
};
