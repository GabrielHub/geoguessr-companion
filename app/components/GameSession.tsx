'use client';

import { useCallback, useEffect, useRef } from 'react';
import { useGeminiLive } from '../hooks/useGeminiLive';
import { useScreenCapture } from '../hooks/useScreenCapture';
import { useAudioIO } from '../hooks/useAudioIO';
import { playRandomSound } from '../lib/soundboard';
import { StatusIndicator } from './StatusIndicator';
import { ScreenPreview } from './ScreenPreview';
import { RoundControls } from './RoundControls';

interface GameSessionProps {
  apiKey: string;
  partnerName?: string;
}

export function GameSession({ apiKey, partnerName }: GameSessionProps) {
  const hasStartedRef = useRef(false);

  // Initialize hooks
  const gemini = useGeminiLive({ apiKey, partnerName });
  const screen = useScreenCapture();
  const audio = useAudioIO();

  // Combined error from all sources
  const error = gemini.error || screen.error || audio.error;

  // Register audio callback for receiving AI voice
  useEffect(() => {
    gemini.onAudioReceived((audioData) => {
      audio.playAudio(audioData);
    });
  }, [gemini, audio]);

  // Update gemini state when audio playback starts/stops
  useEffect(() => {
    gemini.setSpeaking(audio.isPlaying);
  }, [audio.isPlaying, gemini]);

  // Update gemini state when mic is active
  useEffect(() => {
    gemini.setListening(audio.isMicActive);
  }, [audio.isMicActive, gemini]);

  // Start microphone and frame capture when screen is shared and connected
  useEffect(() => {
    if (screen.isSharing && gemini.state === 'ready' && !hasStartedRef.current) {
      hasStartedRef.current = true;

      // Start sending audio to Gemini
      audio.startMic((audioData) => {
        gemini.sendAudio(audioData);
      });

      // Start capturing frames and sending to Gemini
      screen.startFrameCapture((imageData) => {
        gemini.sendImage(imageData);
      }, 1000); // 1 frame per second
    }
  }, [screen.isSharing, gemini.state, audio, screen, gemini]);

  // Cleanup when session ends
  useEffect(() => {
    if (gemini.state === 'idle') {
      hasStartedRef.current = false;
    }
  }, [gemini.state]);

  // Handle Start Round
  const handleStartRound = useCallback(async () => {
    await gemini.connect();
  }, [gemini]);

  // Handle End Round
  const handleEndRound = useCallback(() => {
    // Stop all streams and disconnect
    screen.stopCapture();
    audio.stopMic();
    audio.stopPlayback();
    gemini.disconnect();
  }, [screen, audio, gemini]);

  // Handle Reconnect (keeps screen share active)
  const handleReconnect = useCallback(async () => {
    audio.stopMic();
    audio.stopPlayback();
    hasStartedRef.current = false;
    await gemini.reconnect();
  }, [audio, gemini]);

  // Handle Share Screen
  const handleShareScreen = useCallback(async () => {
    await screen.startCapture();
  }, [screen]);

  // Handle Random Sound (for testing/fun)
  const handleRandomSound = useCallback(async () => {
    await playRandomSound();
  }, []);

  return (
    <div className="flex flex-col items-center gap-8 w-full">
      {/* Status Indicator */}
      <StatusIndicator
        state={gemini.state}
        micLevel={audio.micLevel}
      />

      {/* Screen Preview */}
      <ScreenPreview
        videoRef={screen.previewRef}
        isSharing={screen.isSharing}
        isCapturing={screen.isCapturing}
        stream={screen.stream}
      />

      {/* Round Controls */}
      <RoundControls
        state={gemini.state}
        isSharing={screen.isSharing}
        onStartRound={handleStartRound}
        onEndRound={handleEndRound}
        onShareScreen={handleShareScreen}
        onReconnect={handleReconnect}
        onRandomSound={handleRandomSound}
        error={error}
      />

      {/* Mic Level Indicator (subtle) */}
      {audio.isMicActive && (
        <div className="fixed bottom-6 left-6 flex items-center gap-2 px-3 py-2 bg-zinc-900/80 backdrop-blur rounded-full">
          <div className="relative w-3 h-3">
            <div className="absolute inset-0 rounded-full bg-blue-500 animate-ping opacity-50" />
            <div className="absolute inset-0 rounded-full bg-blue-500" />
          </div>
          <div className="flex items-end gap-0.5 h-4">
            {[...Array(5)].map((_, i) => (
              <div
                key={i}
                className="w-1 bg-blue-400 rounded-full transition-all duration-75"
                style={{
                  height: `${Math.max(4, audio.micLevel * (i + 1) * 8)}px`
                }}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

