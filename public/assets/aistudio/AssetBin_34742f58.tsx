import React, { useRef, useState } from "react";
import { Asset } from "../types";
import {
  FolderOpen,
  Film,
  Image,
  Music,
  Plus,
  Trash2,
  Play,
  Eye,
  Info,
  Sparkles,
  Search,
  Layers,
  ArrowRight,
  Clock,
  HardDrive
} from "lucide-react";

interface AssetBinProps {
  assets: Asset[];
  onUploadAsset: (file: File) => void;
  onAddAssetToTimeline: (asset: Asset, trackType: "video" | "image" | "audio") => void;
  onDeleteAsset: (id: string) => void;
  onSelectPreviewAsset: (asset: Asset | null) => void;
  onTriggerVariant: (asset: Asset) => void;
  previewAsset: Asset | null;
  onOpenVolumeModal?: () => void;
}

export default function AssetBin({
  assets,
  onUploadAsset,
  onAddAssetToTimeline,
  onDeleteAsset,
  onSelectPreviewAsset,
  onTriggerVariant,
  previewAsset,
  onOpenVolumeModal
}: AssetBinProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [filterType, setFilterType] = useState<"all" | "image" | "video" | "audio">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      for (let i = 0; i < e.dataTransfer.files.length; i++) {
        onUploadAsset(e.dataTransfer.files[i]);
      }
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      for (let i = 0; i < e.target.files.length; i++) {
        onUploadAsset(e.target.files[i]);
      }
    }
  };

  const getAssetIcon = (type: string) => {
    switch (type) {
      case "video":
        return <Film className="w-4 h-4 text-sky-400" id="icon-video" />;
      case "image":
        return <Image className="w-4 h-4 text-emerald-400" id="icon-image" />;
      case "audio":
        return <Music className="w-4 h-4 text-amber-400" id="icon-audio" />;
      default:
        return <FolderOpen className="w-4 h-4 text-neutral-400" id="icon-folder" />;
    }
  };

  const filteredAssets = assets.filter((asset) => {
    const matchesFilter = filterType === "all" || asset.type === filterType;
    const matchesSearch = asset.name.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesFilter && matchesSearch;
  });

  return (
    <div className="flex flex-col h-full space-y-4" id="asset-bin-container">
      {/* Top Controls Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0" id="asset-bin-header">
        <div className="flex items-center gap-2">
          {/* Type filter tabs */}
          <div className="flex bg-neutral-900 border border-neutral-800 p-1 rounded-lg text-xs font-mono">
            <button
              onClick={() => setFilterType("all")}
              className={`px-2.5 py-1 rounded transition-colors ${
                filterType === "all" ? "bg-neutral-800 text-cyan-400 font-bold" : "text-neutral-400 hover:text-white"
              }`}
            >
              All ({assets.length})
            </button>
            <button
              onClick={() => setFilterType("image")}
              className={`px-2.5 py-1 rounded transition-colors ${
                filterType === "image" ? "bg-neutral-800 text-emerald-400 font-bold" : "text-neutral-400 hover:text-emerald-400"
              }`}
            >
              Images ({assets.filter((a) => a.type === "image").length})
            </button>
            <button
              onClick={() => setFilterType("video")}
              className={`px-2.5 py-1 rounded transition-colors ${
                filterType === "video" ? "bg-neutral-800 text-sky-400 font-bold" : "text-neutral-400 hover:text-sky-400"
              }`}
            >
              Videos ({assets.filter((a) => a.type === "video").length})
            </button>
            <button
              onClick={() => setFilterType("audio")}
              className={`px-2.5 py-1 rounded transition-colors ${
                filterType === "audio" ? "bg-neutral-800 text-amber-400 font-bold" : "text-neutral-400 hover:text-amber-400"
              }`}
            >
              Audio ({assets.filter((a) => a.type === "audio").length})
            </button>
          </div>

          {/* Search box */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search assets..."
              className="bg-neutral-900 text-xs font-mono text-neutral-200 border border-neutral-800 rounded-lg pl-8 pr-3 py-1.5 focus:border-cyan-500 outline-none w-40 sm:w-48"
            />
          </div>
        </div>

        {/* Upload & Actions */}
        <div className="flex items-center gap-2">
          {onOpenVolumeModal && (
            <button
              onClick={onOpenVolumeModal}
              className="px-3 py-1.5 text-xs bg-emerald-950/60 hover:bg-emerald-900/60 border border-emerald-500/40 text-emerald-300 rounded-lg transition-colors flex items-center gap-1.5 font-mono"
              title="Batch Volume Processing"
            >
              <Layers className="w-3.5 h-3.5" />
              Volume Batch
            </button>
          )}

          <button
            onClick={() => fileInputRef.current?.click()}
            className="px-3 py-1.5 text-xs bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg transition-all flex items-center gap-1.5 font-bold shadow-md shadow-cyan-950/40"
            id="btn-upload-media"
          >
            <Plus className="w-3.5 h-3.5" />
            Upload Media
          </button>
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            multiple
            accept="image/*,video/*,audio/*"
            className="hidden"
            id="file-uploader-input"
          />
        </div>
      </div>

      {/* Drag & Drop Zone and Asset Gallery */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`flex-1 overflow-y-auto border-2 border-dashed rounded-xl p-3 transition-all ${
          isDragging
            ? "border-cyan-500 bg-cyan-950/20"
            : "border-neutral-800 bg-neutral-950/60"
        } flex flex-col`}
        id="drag-drop-asset-zone"
      >
        {filteredAssets.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-8" id="empty-assets-view">
            <FolderOpen className="w-12 h-12 text-neutral-700 mb-3 animate-pulse" />
            <h3 className="text-sm font-semibold text-neutral-300 font-mono">No assets found in bin</h3>
            <p className="text-xs text-neutral-500 mt-1 max-w-sm">
              Drag & drop media files here or click "Upload Media" to ingest images, videos, and soundscapes into the project.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3" id="assets-grid">
            {filteredAssets.map((asset) => (
              <div
                key={asset.id}
                className={`group border rounded-xl p-2.5 transition-all flex flex-col justify-between gap-2 relative ${
                  previewAsset?.id === asset.id
                    ? "bg-cyan-950/30 border-cyan-500 shadow-md shadow-cyan-950/30"
                    : "bg-neutral-900 border-neutral-800 hover:border-neutral-700 hover:bg-neutral-850"
                }`}
                id={`asset-card-${asset.id}`}
              >
                {/* Media Preview Frame */}
                <div
                  onClick={() => onSelectPreviewAsset(asset)}
                  className="w-full h-28 rounded-lg overflow-hidden bg-neutral-950 relative cursor-pointer border border-neutral-800/80 group-hover:border-neutral-700 flex items-center justify-center"
                >
                  {asset.type === "image" ? (
                    <img
                      src={asset.url}
                      alt={asset.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      referrerPolicy="no-referrer"
                    />
                  ) : asset.type === "video" ? (
                    <div className="w-full h-full relative flex items-center justify-center bg-black/80">
                      <video src={asset.url} className="w-full h-full object-cover opacity-80" muted />
                      <div className="absolute inset-0 flex items-center justify-center bg-black/40 group-hover:bg-black/20 transition-colors">
                        <Play className="w-6 h-6 text-cyan-400 fill-current" />
                      </div>
                    </div>
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center bg-neutral-950 text-amber-400">
                      <Music className="w-8 h-8 mb-1" />
                      <span className="text-[10px] font-mono text-neutral-500">Audio Track</span>
                    </div>
                  )}

                  {/* Badge */}
                  <span className="absolute top-1.5 left-1.5 bg-neutral-950/80 border border-neutral-800 px-1.5 py-0.5 rounded text-[8px] font-mono uppercase text-neutral-300 flex items-center gap-1">
                    {getAssetIcon(asset.type)}
                    {asset.type}
                  </span>
                </div>

                {/* Details */}
                <div className="overflow-hidden">
                  <p className="text-xs font-semibold text-neutral-200 truncate" title={asset.name}>
                    {asset.name}
                  </p>
                  <div className="flex items-center justify-between text-[9px] text-neutral-400 font-mono mt-1">
                    <span>{asset.resolution || "1080p"}</span>
                    <span>{asset.size || "Local"}</span>
                  </div>
                </div>

                {/* Action Buttons Toolbar */}
                <div className="flex items-center justify-between pt-2 border-t border-neutral-800/80 gap-1">
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => onSelectPreviewAsset(asset)}
                      className="p-1 hover:bg-neutral-800 text-neutral-400 hover:text-cyan-400 rounded text-[10px] transition-colors flex items-center gap-1 font-mono"
                      title="Preview in Monitor"
                    >
                      <Eye className="w-3 h-3" />
                    </button>
                    {asset.type === "image" && (
                      <button
                        onClick={() => onTriggerVariant(asset)}
                        className="p-1 hover:bg-neutral-800 text-neutral-400 hover:text-cyan-400 rounded text-[10px] transition-colors flex items-center gap-1 font-mono"
                        title="Synthesize AI Variant"
                      >
                        <Sparkles className="w-3 h-3 text-cyan-400" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => onAddAssetToTimeline(asset, asset.type)}
                      className="px-2 py-1 bg-cyan-600/20 hover:bg-cyan-600 hover:text-white text-cyan-300 border border-cyan-500/30 rounded text-[9px] font-mono transition-all flex items-center gap-1"
                      title="Place on timeline at playhead"
                    >
                      <Plus className="w-2.5 h-2.5" />
                      Timeline
                    </button>
                    <button
                      onClick={() => onDeleteAsset(asset.id)}
                      className="p-1 hover:bg-neutral-800 text-neutral-500 hover:text-rose-400 rounded transition-colors"
                      title="Remove asset"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
