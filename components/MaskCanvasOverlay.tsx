'use client';

import React, {
  useRef,
  useEffect,
  useState,
  useCallback,
  useImperativeHandle,
  forwardRef
} from 'react';

export interface MaskCanvasHandle {
  exportBinaryMask: () => string | null;
  undo: () => void;
  clear: () => void;
  invert: () => void;
}

interface MaskCanvasOverlayProps {
  imageUrl: string;
  tool: 'brush' | 'eraser';
  brushSize: number; // 1..100 percentage scale of brush radius
  onMaskChange: (state: { hasMask: boolean; canUndo: boolean }) => void;
}

export const MaskCanvasOverlay = forwardRef<MaskCanvasHandle, MaskCanvasOverlayProps>(
  function MaskCanvasOverlay({ imageUrl, tool, brushSize, onMaskChange }, ref) {
    const imgRef = useRef<HTMLImageElement>(null);
    const displayCanvasRef = useRef<HTMLCanvasElement>(null);
    const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const historyRef = useRef<ImageData[]>([]);
    const isDrawingRef = useRef(false);
    const lastPtRef = useRef<{ x: number; y: number } | null>(null);

    const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
    const [cursorPos, setCursorPos] = useState<{
      x: number;
      y: number;
      diameter: number;
      visible: boolean;
    }>({
      x: 0,
      y: 0,
      diameter: 24,
      visible: false
    });

    const computeHasMask = useCallback((ctx: CanvasRenderingContext2D, w: number, h: number): boolean => {
      const data = ctx.getImageData(0, 0, w, h).data;
      // Sample every 16th pixel for instant feedback, fallback full scan if sparse
      for (let i = 0; i < data.length; i += 64) {
        if (data[i] > 127) return true;
      }
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] > 127) return true;
      }
      return false;
    }, []);

    const syncDisplayFromMask = useCallback(() => {
      const maskCanvas = maskCanvasRef.current;
      const dispCanvas = displayCanvasRef.current;
      if (!maskCanvas || !dispCanvas) return;

      const w = maskCanvas.width;
      const h = maskCanvas.height;
      if (!w || !h) return;

      if (dispCanvas.width !== w || dispCanvas.height !== h) {
        dispCanvas.width = w;
        dispCanvas.height = h;
      }

      const mCtx = maskCanvas.getContext('2d', { willReadFrequently: true });
      const dCtx = dispCanvas.getContext('2d');
      if (!mCtx || !dCtx) return;

      const src = mCtx.getImageData(0, 0, w, h);
      const out = dCtx.createImageData(w, h);
      const s = src.data;
      const o = out.data;

      // Render masked edit regions as vivid translucent amber/rose tint
      for (let i = 0; i < s.length; i += 4) {
        if (s[i] >= 128) {
          o[i] = 245;     // R
          o[i + 1] = 158; // G
          o[i + 2] = 11;  // B
          o[i + 3] = 148; // A (~58%)
        } else {
          o[i + 3] = 0;
        }
      }
      dCtx.putImageData(out, 0, 0);
    }, []);

    const notifyParent = useCallback(() => {
      const maskCanvas = maskCanvasRef.current;
      if (!maskCanvas) {
        onMaskChange({ hasMask: false, canUndo: false });
        return;
      }
      const mCtx = maskCanvas.getContext('2d', { willReadFrequently: true });
      if (!mCtx) return;
      const hasMask = computeHasMask(mCtx, maskCanvas.width, maskCanvas.height);
      onMaskChange({ hasMask, canUndo: historyRef.current.length > 0 });
    }, [computeHasMask, onMaskChange]);

    // Initialize offscreen binary mask canvas whenever image loads or URL changes
    const initCanvases = useCallback(
      (w: number, h: number) => {
        if (!w || !h) return;
        const off = document.createElement('canvas');
        off.width = w;
        off.height = h;
        const ctx = off.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.fillStyle = '#000000';
          ctx.fillRect(0, 0, w, h);
        }
        maskCanvasRef.current = off;
        historyRef.current = [];
        setNaturalSize({ w, h });
        syncDisplayFromMask();
        onMaskChange({ hasMask: false, canUndo: false });
      },
      [onMaskChange, syncDisplayFromMask]
    );

    useEffect(() => {
      const img = imgRef.current;
      if (img && img.complete && img.naturalWidth > 0) {
        initCanvases(img.naturalWidth, img.naturalHeight);
      }
    }, [imageUrl, initCanvases]);

    const pushHistory = useCallback(() => {
      const maskCanvas = maskCanvasRef.current;
      if (!maskCanvas) return;
      const mCtx = maskCanvas.getContext('2d', { willReadFrequently: true });
      if (!mCtx) return;
      const snapshot = mCtx.getImageData(0, 0, maskCanvas.width, maskCanvas.height);
      historyRef.current.push(snapshot);
      if (historyRef.current.length > 25) {
        historyRef.current.shift();
      }
    }, []);

    const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
      const canvas = displayCanvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
      const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
      return { x, y, clientX: e.clientX - rect.left, clientY: e.clientY - rect.top };
    };

    const getStrokeRadiusPx = useCallback(() => {
      const maskCanvas = maskCanvasRef.current;
      if (!maskCanvas) return 24;
      const minDim = Math.min(maskCanvas.width, maskCanvas.height);
      // brushSize 1..100 maps smoothly from ~0.8% to ~18% of shortest dimension
      return Math.max(4, Math.round(minDim * (0.008 + (brushSize / 100) * 0.16)));
    }, [brushSize]);

    const paintSegment = useCallback(
      (from: { x: number; y: number }, to: { x: number; y: number }) => {
        const maskCanvas = maskCanvasRef.current;
        if (!maskCanvas) return;
        const mCtx = maskCanvas.getContext('2d', { willReadFrequently: true });
        if (!mCtx) return;

        const radius = getStrokeRadiusPx();
        mCtx.save();
        mCtx.strokeStyle = tool === 'brush' ? '#FFFFFF' : '#000000';
        mCtx.fillStyle = tool === 'brush' ? '#FFFFFF' : '#000000';
        mCtx.lineWidth = radius * 2;
        mCtx.lineCap = 'round';
        mCtx.lineJoin = 'round';

        mCtx.beginPath();
        mCtx.moveTo(from.x, from.y);
        mCtx.lineTo(to.x, to.y);
        mCtx.stroke();

        mCtx.beginPath();
        mCtx.arc(to.x, to.y, radius, 0, Math.PI * 2);
        mCtx.fill();
        mCtx.restore();

        syncDisplayFromMask();
      },
      [getStrokeRadiusPx, syncDisplayFromMask, tool]
    );

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      const pt = getCanvasPoint(e);
      if (!pt) return;
      pushHistory();
      isDrawingRef.current = true;
      lastPtRef.current = { x: pt.x, y: pt.y };
      paintSegment(pt, pt);
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      const pt = getCanvasPoint(e);
      if (!pt) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const natW = naturalSize?.w || e.currentTarget.width || 1;
      const scale = rect.width ? rect.width / natW : 1;
      const diameter = Math.max(8, getStrokeRadiusPx() * 2 * scale);
      setCursorPos({ x: pt.clientX, y: pt.clientY, diameter, visible: true });
      if (!isDrawingRef.current || !lastPtRef.current) return;
      e.preventDefault();
      paintSegment(lastPtRef.current, { x: pt.x, y: pt.y });
      lastPtRef.current = { x: pt.x, y: pt.y };
    };

    const finishStroke = () => {
      if (!isDrawingRef.current) return;
      isDrawingRef.current = false;
      lastPtRef.current = null;
      notifyParent();
    };

    useImperativeHandle(
      ref,
      () => ({
        exportBinaryMask: () => {
          const maskCanvas = maskCanvasRef.current;
          if (!maskCanvas) return null;
          const mCtx = maskCanvas.getContext('2d', { willReadFrequently: true });
          if (!mCtx) return null;

          // Ensure strict binary #000000 / #FFFFFF output before exporting PNG
          const w = maskCanvas.width;
          const h = maskCanvas.height;
          const imgData = mCtx.getImageData(0, 0, w, h);
          const d = imgData.data;
          let whiteCount = 0;
          for (let i = 0; i < d.length; i += 4) {
            const v = d[i] >= 128 ? 255 : 0;
            if (v === 255) whiteCount++;
            d[i] = v;
            d[i + 1] = v;
            d[i + 2] = v;
            d[i + 3] = 255;
          }
          if (whiteCount === 0) return null;

          const exportCanvas = document.createElement('canvas');
          exportCanvas.width = w;
          exportCanvas.height = h;
          const eCtx = exportCanvas.getContext('2d');
          if (!eCtx) return null;
          eCtx.putImageData(imgData, 0, 0);
          return exportCanvas.toDataURL('image/png');
        },
        undo: () => {
          const maskCanvas = maskCanvasRef.current;
          if (!maskCanvas || historyRef.current.length === 0) return;
          const mCtx = maskCanvas.getContext('2d', { willReadFrequently: true });
          if (!mCtx) return;
          const prev = historyRef.current.pop();
          if (prev) {
            mCtx.putImageData(prev, 0, 0);
            syncDisplayFromMask();
            notifyParent();
          }
        },
        clear: () => {
          const maskCanvas = maskCanvasRef.current;
          if (!maskCanvas) return;
          const mCtx = maskCanvas.getContext('2d', { willReadFrequently: true });
          if (!mCtx) return;
          pushHistory();
          mCtx.fillStyle = '#000000';
          mCtx.fillRect(0, 0, maskCanvas.width, maskCanvas.height);
          syncDisplayFromMask();
          notifyParent();
        },
        invert: () => {
          const maskCanvas = maskCanvasRef.current;
          if (!maskCanvas) return;
          const mCtx = maskCanvas.getContext('2d', { willReadFrequently: true });
          if (!mCtx) return;
          pushHistory();
          const imgData = mCtx.getImageData(0, 0, maskCanvas.width, maskCanvas.height);
          const d = imgData.data;
          for (let i = 0; i < d.length; i += 4) {
            const inv = d[i] >= 128 ? 0 : 255;
            d[i] = inv;
            d[i + 1] = inv;
            d[i + 2] = inv;
            d[i + 3] = 255;
          }
          mCtx.putImageData(imgData, 0, 0);
          syncDisplayFromMask();
          notifyParent();
        }
      }),
      [notifyParent, pushHistory, syncDisplayFromMask]
    );

    return (
      <div className="relative inline-flex items-center justify-center max-w-full max-h-full select-none">
        <img
          ref={imgRef}
          src={imageUrl}
          alt="Mask target"
          onLoad={(e) => {
            const el = e.currentTarget;
            if (el.naturalWidth > 0 && el.naturalHeight > 0) {
              initCanvases(el.naturalWidth, el.naturalHeight);
            }
          }}
          draggable={false}
          className="max-w-full max-h-[42vh] md:max-h-[86vh] object-contain pointer-events-none select-none block rounded-lg"
        />

        <canvas
          ref={displayCanvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          onPointerLeave={() => {
            setCursorPos((prev) => ({ ...prev, visible: false }));
            finishStroke();
          }}
          className="absolute inset-0 w-full h-full touch-none cursor-none rounded-lg"
        />

        {cursorPos.visible && (
          <div
            className={`pointer-events-none absolute rounded-full border-2 shadow-sm ${
              tool === 'brush'
                ? 'border-amber-400 bg-amber-400/20'
                : 'border-white bg-black/30'
            }`}
            style={{
              width: cursorPos.diameter,
              height: cursorPos.diameter,
              left: cursorPos.x - cursorPos.diameter / 2,
              top: cursorPos.y - cursorPos.diameter / 2
            }}
          />
        )}
      </div>
    );
  }
);
