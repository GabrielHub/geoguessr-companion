'use client';

import { Loader2, Mic, Volume2, Brain, Wifi, WifiOff, Circle } from 'lucide-react';
import type { SessionState } from '../hooks/useGeminiLive';

interface StatusIndicatorProps {
  state: SessionState;
  micLevel?: number;
}

const stateConfig: Record<SessionState, {
  label: string;
  description: string;
  icon: React.ReactNode;
  color: string;
  animate?: boolean;
  pulse?: boolean;
}> = {
  idle: {
    label: 'Ready',
    description: 'Start a round to begin',
    icon: <Circle className="w-6 h-6" />,
    color: 'text-zinc-400 dark:text-zinc-500'
  },
  connecting: {
    label: 'Connecting',
    description: 'Establishing connection...',
    icon: <Loader2 className="w-6 h-6" />,
    color: 'text-amber-500',
    animate: true
  },
  ready: {
    label: 'Connected',
    description: 'Share your screen to start',
    icon: <Wifi className="w-6 h-6" />,
    color: 'text-emerald-500'
  },
  active: {
    label: 'Active',
    description: 'AI is watching and ready',
    icon: <Circle className="w-6 h-6 fill-current" />,
    color: 'text-emerald-500'
  },
  listening: {
    label: 'Listening',
    description: 'Speak to your AI teammate',
    icon: <Mic className="w-6 h-6" />,
    color: 'text-blue-500',
    pulse: true
  },
  thinking: {
    label: 'Thinking',
    description: 'AI is analyzing...',
    icon: <Brain className="w-6 h-6" />,
    color: 'text-purple-500',
    animate: true
  },
  speaking: {
    label: 'Speaking',
    description: 'AI is responding',
    icon: <Volume2 className="w-6 h-6" />,
    color: 'text-indigo-500',
    pulse: true
  },
  ending: {
    label: 'Ending Round',
    description: 'Cleaning up...',
    icon: <WifiOff className="w-6 h-6" />,
    color: 'text-zinc-400',
    animate: true
  }
};

export function StatusIndicator({ state, micLevel = 0 }: StatusIndicatorProps) {
  const config = stateConfig[state];

  return (
    <div className="flex flex-col items-center gap-4 p-8">
      {/* Main Status Icon */}
      <div className={`
        relative flex items-center justify-center w-24 h-24 rounded-full
        bg-zinc-100 dark:bg-zinc-800/50
        transition-all duration-300
        ${config.color}
      `}>
        {/* Pulse ring animation */}
        {config.pulse && (
          <>
            <div className={`absolute inset-0 rounded-full ${config.color.replace('text-', 'bg-')} opacity-20 animate-ping`} />
            <div className={`absolute inset-0 rounded-full ${config.color.replace('text-', 'bg-')} opacity-10 animate-pulse`} />
          </>
        )}
        
        {/* Icon with optional spin */}
        <div className={config.animate ? 'animate-spin' : ''}>
          {config.icon}
        </div>

        {/* Mic level indicator overlay */}
        {state === 'listening' && micLevel > 0 && (
          <div 
            className="absolute inset-0 rounded-full border-4 border-blue-500 opacity-50 transition-transform"
            style={{ transform: `scale(${1 + micLevel * 0.3})` }}
          />
        )}
      </div>

      {/* Status Text */}
      <div className="text-center">
        <h2 className={`text-xl font-semibold transition-colors ${config.color}`}>
          {config.label}
        </h2>
        <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
          {config.description}
        </p>
      </div>

      {/* Audio Visualizer for Speaking State */}
      {state === 'speaking' && (
        <div className="flex items-end gap-1 h-8">
          {[...Array(5)].map((_, i) => (
            <div
              key={i}
              className="w-1.5 bg-indigo-500 rounded-full animate-pulse"
              style={{
                height: `${Math.random() * 24 + 8}px`,
                animationDelay: `${i * 100}ms`,
                animationDuration: '400ms'
              }}
            />
          ))}
        </div>
      )}

      {/* Thinking Dots */}
      {state === 'thinking' && (
        <div className="flex gap-1.5">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="w-2 h-2 rounded-full bg-purple-500 animate-bounce"
              style={{ animationDelay: `${i * 150}ms` }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

