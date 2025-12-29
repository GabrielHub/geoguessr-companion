'use client';

import { useState, RefObject, useEffect } from 'react';
import { Monitor, ChevronDown, ChevronUp, MonitorOff } from 'lucide-react';

interface ScreenPreviewProps {
  videoRef: RefObject<HTMLVideoElement | null>;
  isSharing: boolean;
  isCapturing: boolean;
  stream: MediaStream | null;
}

export function ScreenPreview({ videoRef, isSharing, isCapturing, stream }: ScreenPreviewProps) {
  const [isExpanded, setIsExpanded] = useState(true);

  // Set video source when stream changes
  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
      videoRef.current.play().catch(console.error);
    } else if (videoRef.current && !stream) {
      videoRef.current.srcObject = null;
    }
  }, [stream, videoRef]);

  return (
    <div className="w-full max-w-md mx-auto">
      {/* Header */}
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className="
          w-full flex items-center justify-between gap-2 px-4 py-3
          bg-zinc-100 dark:bg-zinc-800/50 
          rounded-t-xl border border-zinc-200 dark:border-zinc-700
          hover:bg-zinc-200 dark:hover:bg-zinc-700/50
          transition-colors
        "
      >
        <div className="flex items-center gap-2">
          {isSharing ? (
            <Monitor className="w-4 h-4 text-emerald-500" />
          ) : (
            <MonitorOff className="w-4 h-4 text-zinc-400" />
          )}
          <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
            Screen Preview
          </span>
          {isCapturing && (
            <span className="flex items-center gap-1 px-2 py-0.5 text-xs font-medium text-emerald-600 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-900/30 rounded-full">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Capturing
            </span>
          )}
        </div>
        {isExpanded ? (
          <ChevronUp className="w-4 h-4 text-zinc-400" />
        ) : (
          <ChevronDown className="w-4 h-4 text-zinc-400" />
        )}
      </button>

      {/* Preview Content */}
      <div className={`
        overflow-hidden transition-all duration-300
        border-x border-b border-zinc-200 dark:border-zinc-700 rounded-b-xl
        ${isExpanded ? 'max-h-96' : 'max-h-0 border-b-0'}
      `}>
        <div className="relative bg-black aspect-video">
          {/* Always render video element, just hide when not sharing */}
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`w-full h-full object-contain ${isSharing ? 'block' : 'hidden'}`}
          />
          
          {!isSharing && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-zinc-500">
              <MonitorOff className="w-8 h-8" />
              <p className="text-sm">No screen shared</p>
            </div>
          )}

          {/* Capture indicator overlay */}
          {isCapturing && (
            <div className="absolute top-2 right-2 flex items-center gap-1.5 px-2 py-1 bg-black/60 rounded text-xs text-white">
              <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
              REC
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
