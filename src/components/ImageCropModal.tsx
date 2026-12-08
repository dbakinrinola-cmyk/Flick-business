import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw, ZoomIn, ZoomOut, X, Check } from 'lucide-react';

interface ImageCropModalProps {
  file: File;
  mode: 'avatar' | 'cover';
  onCancel: () => void;
  onConfirm: (croppedBlob: Blob, previewDataUrl: string) => void;
}

export const ImageCropModal: React.FC<ImageCropModalProps> = ({
  file,
  mode,
  onCancel,
  onConfirm,
}) => {
  const isAvatar = mode === 'avatar';
  const frameWidth = isAvatar ? 280 : 420;
  const frameHeight = isAvatar ? 280 : 236; // 16:9 ratio for cover
  const outputWidth = isAvatar ? 512 : 1280;
  const outputHeight = isAvatar ? 512 : 720;

  const [imgEl, setImgEl] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [saving, setSaving] = useState(false);

  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setImgEl(img);
      setZoom(1);
      setPan({ x: 0, y: 0 });
    };
    img.src = objectUrl;
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !imgEl) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, frameWidth, frameHeight);
    ctx.fillStyle = '#080B12';
    ctx.fillRect(0, 0, frameWidth, frameHeight);

    const baseScale = Math.max(frameWidth / imgEl.width, frameHeight / imgEl.height);
    const scale = baseScale * zoom;
    const drawW = imgEl.width * scale;
    const drawH = imgEl.height * scale;

    const maxPanX = Math.max(0, (drawW - frameWidth) / 2);
    const maxPanY = Math.max(0, (drawH - frameHeight) / 2);
    const clampedX = Math.max(-maxPanX, Math.min(maxPanX, pan.x));
    const clampedY = Math.max(-maxPanY, Math.min(maxPanY, pan.y));

    const drawX = (frameWidth - drawW) / 2 + clampedX;
    const drawY = (frameHeight - drawH) / 2 + clampedY;

    ctx.drawImage(imgEl, drawX, drawY, drawW, drawH);
  }, [imgEl, zoom, pan, frameWidth, frameHeight]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: pan.x,
      panY: pan.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setPan({
      x: dragStartRef.current.panX + dx,
      y: dragStartRef.current.panY + dy,
    });
  };

  const handlePointerUp = () => {
    setDragging(false);
    dragStartRef.current = null;
  };

  const handleApply = () => {
    if (!imgEl) return;
    setSaving(true);

    const outCanvas = document.createElement('canvas');
    outCanvas.width = outputWidth;
    outCanvas.height = outputHeight;
    const ctx = outCanvas.getContext('2d');
    if (!ctx) return;

    const baseScale = Math.max(frameWidth / imgEl.width, frameHeight / imgEl.height);
    const scale = baseScale * zoom;
    const drawW = imgEl.width * scale;
    const drawH = imgEl.height * scale;
    const maxPanX = Math.max(0, (drawW - frameWidth) / 2);
    const maxPanY = Math.max(0, (drawH - frameHeight) / 2);
    const clampedX = Math.max(-maxPanX, Math.min(maxPanX, pan.x));
    const clampedY = Math.max(-maxPanY, Math.min(maxPanY, pan.y));

    const ratio = outputWidth / frameWidth;
    const outW = drawW * ratio;
    const outH = drawH * ratio;
    const outX = ((frameWidth - drawW) / 2 + clampedX) * ratio;
    const outY = ((frameHeight - drawH) / 2 + clampedY) * ratio;

    ctx.fillStyle = '#080B12';
    ctx.fillRect(0, 0, outputWidth, outputHeight);
    ctx.drawImage(imgEl, outX, outY, outW, outH);

    const previewUrl = outCanvas.toDataURL('image/jpeg', 0.9);
    outCanvas.toBlob(
      (blob) => {
        setSaving(false);
        if (blob) {
          onConfirm(blob, previewUrl);
        }
      },
      'image/jpeg',
      0.92
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] p-6 space-y-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              {isAvatar ? 'Crop & Reposition Profile Photo' : 'Crop & Reposition Cover Image'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Drag the image to frame it and adjust zoom.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close image editor"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex justify-center">
          <div
            className={`relative overflow-hidden border border-slate-200 dark:border-slate-700 bg-[#080B12] ${
              isAvatar ? 'rounded-full' : 'rounded-2xl'
            }`}
            style={{ width: frameWidth, height: frameHeight, maxWidth: '100%' }}
          >
            <canvas
              ref={canvasRef}
              width={frameWidth}
              height={frameHeight}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="h-full w-full cursor-grab active:cursor-grabbing touch-none"
            />
          </div>
        </div>

        <div className="flex items-center gap-3">
          <ZoomOut className="h-4 w-4 text-slate-400 shrink-0" />
          <input
            type="range"
            min={1}
            max={3}
            step={0.05}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            aria-label="Zoom level"
            className="flex-1 accent-orange-600"
          />
          <ZoomIn className="h-4 w-4 text-slate-400 shrink-0" />
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving || !imgEl}
            onClick={handleApply}
            className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-5 py-2 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
          >
            <Check className="h-3.5 w-3.5" />
            <span>{saving ? 'Applying...' : 'Apply & Save Image'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
