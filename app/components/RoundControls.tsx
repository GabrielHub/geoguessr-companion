'use client';

import { Play, Square, Monitor, Loader2, RefreshCw, Volume2 } from 'lucide-react';
import type { SessionState } from '../hooks/useGeminiLive';

interface RoundControlsProps {
  state: SessionState;
  isSharing: boolean;
  onStartRound: () => void;
  onEndRound: () => void;
  onShareScreen: () => void;
  onReconnect: () => void;
  onRandomSound: () => void;
  error?: string | null;
}

export function RoundControls({
  state,
  isSharing,
  onStartRound,
  onEndRound,
  onShareScreen,
  onReconnect,
  onRandomSound,
  error
}: RoundControlsProps) {
  const isIdle = state === 'idle';
  const isConnecting = state === 'connecting';
  const isReady = state === 'ready';
  const isActive = state === 'active' || state === 'listening' || state === 'thinking' || state === 'speaking';
  const isEnding = state === 'ending';

  return (
    <div className="flex flex-col items-center gap-4 w-full max-w-md mx-auto">
      {/* Error Message */}
      {error && (
        <div className="w-full px-4 py-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl">
          <p className="text-sm text-red-600 dark:text-red-400 text-center">
            {error}
          </p>
        </div>
      )}

      {/* Main Action Buttons */}
      <div className="flex flex-col sm:flex-row gap-3 w-full">
        {/* Start Round Button */}
        {isIdle && (
          <button
            onClick={onStartRound}
            className="
              flex-1 flex items-center justify-center gap-2 px-6 py-4
              bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800
              text-white font-semibold rounded-xl
              transition-colors shadow-lg shadow-emerald-600/20
              disabled:opacity-50 disabled:cursor-not-allowed
            "
          >
            <Play className="w-5 h-5" />
            Start Round
          </button>
        )}

        {/* Connecting State */}
        {isConnecting && (
          <button
            disabled
            className="
              flex-1 flex items-center justify-center gap-2 px-6 py-4
              bg-amber-600 text-white font-semibold rounded-xl
              opacity-80 cursor-wait
            "
          >
            <Loader2 className="w-5 h-5 animate-spin" />
            Connecting...
          </button>
        )}

        {/* Share Screen Button (when connected but not sharing) */}
        {isReady && !isSharing && (
          <button
            onClick={onShareScreen}
            className="
              flex-1 flex items-center justify-center gap-2 px-6 py-4
              bg-blue-600 hover:bg-blue-700 active:bg-blue-800
              text-white font-semibold rounded-xl
              transition-colors shadow-lg shadow-blue-600/20
            "
          >
            <Monitor className="w-5 h-5" />
            Share Screen
          </button>
        )}

        {/* End Round Button (when active or ready) */}
        {(isReady || isActive) && (
          <button
            onClick={onEndRound}
            disabled={isEnding}
            className="
              flex-1 flex items-center justify-center gap-2 px-6 py-4
              bg-zinc-200 hover:bg-zinc-300 active:bg-zinc-400
              dark:bg-zinc-700 dark:hover:bg-zinc-600 dark:active:bg-zinc-500
              text-zinc-800 dark:text-zinc-200 font-semibold rounded-xl
              transition-colors
              disabled:opacity-50 disabled:cursor-not-allowed
            "
          >
            <Square className="w-5 h-5" />
            End Round
          </button>
        )}

        {/* Reconnect Button (when active and sharing) */}
        {isActive && isSharing && (
          <button
            onClick={onReconnect}
            className="
              flex items-center justify-center gap-2 px-4 py-4
              bg-amber-100 hover:bg-amber-200 active:bg-amber-300
              dark:bg-amber-900/30 dark:hover:bg-amber-900/50 dark:active:bg-amber-900/70
              text-amber-700 dark:text-amber-400 font-semibold rounded-xl
              transition-colors border border-amber-300 dark:border-amber-700
            "
            title="Reconnect if AI becomes unresponsive"
          >
            <RefreshCw className="w-5 h-5" />
          </button>
        )}

        {/* Random Sound Button (always visible when active) */}
        {(isReady || isActive) && (
          <button
            onClick={onRandomSound}
            className="
              flex items-center justify-center gap-2 px-4 py-4
              bg-purple-100 hover:bg-purple-200 active:bg-purple-300
              dark:bg-purple-900/30 dark:hover:bg-purple-900/50 dark:active:bg-purple-900/70
              text-purple-700 dark:text-purple-400 font-semibold rounded-xl
              transition-colors border border-purple-300 dark:border-purple-700
            "
            title="Play a random sound effect"
          >
            <Volume2 className="w-5 h-5" />
          </button>
        )}

        {/* Ending State */}
        {isEnding && (
          <button
            disabled
            className="
              flex-1 flex items-center justify-center gap-2 px-6 py-4
              bg-zinc-400 dark:bg-zinc-600 text-white font-semibold rounded-xl
              opacity-80 cursor-wait
            "
          >
            <Loader2 className="w-5 h-5 animate-spin" />
            Ending...
          </button>
        )}
      </div>

      {/* Hint Text */}
      <p className="text-xs text-zinc-500 dark:text-zinc-400 text-center">
        {isIdle && 'Click Start Round to connect your AI teammate'}
        {isConnecting && 'Please wait while we establish the connection'}
        {isReady && !isSharing && 'Share your GeoGuessr browser tab or window'}
        {isReady && isSharing && 'You can start playing! The AI is watching'}
        {isActive && 'Speak to your AI teammate - they can see your screen'}
        {isEnding && 'Cleaning up the session...'}
      </p>
    </div>
  );
}

