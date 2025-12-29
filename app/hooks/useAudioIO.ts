'use client';

import { useCallback, useRef, useState, useEffect } from 'react';
import {
  floatTo16BitPCM,
  pcmToBase64,
  base64ToPCM,
  pcm16ToFloat32,
  MIC_SAMPLE_RATE,
  AudioPlaybackQueue
} from '../lib/audio-utils';

export interface UseAudioIOReturn {
  isMicActive: boolean;
  isPlaying: boolean;
  micLevel: number;
  error: string | null;
  startMic: (onAudioData: (base64: string) => void) => Promise<void>;
  stopMic: () => void;
  playAudio: (base64Data: string) => void;
  stopPlayback: () => void;
  cleanup: () => void;
}

export function useAudioIO(): UseAudioIOReturn {
  const [isMicActive, setIsMicActive] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const playbackQueueRef = useRef<AudioPlaybackQueue | null>(null);
  const levelIntervalRef = useRef<number | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);

  // Initialize playback queue
  useEffect(() => {
    playbackQueueRef.current = new AudioPlaybackQueue((playing) => {
      setIsPlaying(playing);
    });

    return () => {
      playbackQueueRef.current?.close();
    };
  }, []);

  const startMic = useCallback(async (onAudioData: (base64: string) => void) => {
    setError(null);

    try {
      // Request microphone access
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          sampleRate: MIC_SAMPLE_RATE,
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });

      streamRef.current = stream;

      // Create audio context for processing
      const audioContext = new AudioContext({ sampleRate: MIC_SAMPLE_RATE });
      audioContextRef.current = audioContext;

      // Create analyser for mic level visualization
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 256;
      analyserRef.current = analyser;

      const source = audioContext.createMediaStreamSource(stream);
      sourceRef.current = source;
      source.connect(analyser);

      // Try to use AudioWorklet (modern, better performance)
      try {
        await audioContext.audioWorklet.addModule('/audio-processor.js');
        
        const workletNode = new AudioWorkletNode(audioContext, 'audio-processor');
        workletNodeRef.current = workletNode;

        workletNode.port.onmessage = (event) => {
          if (event.data.type === 'audioData') {
            const inputData = event.data.audioBuffer as Float32Array;
            const pcm16 = floatTo16BitPCM(inputData);
            const base64 = pcmToBase64(pcm16);
            onAudioData(base64);
          }
        };

        source.connect(workletNode);
        // Don't connect worklet to destination (we don't want to hear ourselves)
        
        console.log('[AudioIO] Using AudioWorklet for mic input');
      } catch (workletError) {
        // Fallback to ScriptProcessorNode if AudioWorklet fails
        console.warn('[AudioIO] AudioWorklet failed, falling back to ScriptProcessor:', workletError);
        
        const processor = audioContext.createScriptProcessor(2048, 1, 1);
        
        processor.onaudioprocess = (event) => {
          const inputData = event.inputBuffer.getChannelData(0);
          const pcm16 = floatTo16BitPCM(new Float32Array(inputData));
          const base64 = pcmToBase64(pcm16);
          onAudioData(base64);
        };

        source.connect(processor);
        // Connect to destination with zero gain to keep processor alive
        const silentGain = audioContext.createGain();
        silentGain.gain.value = 0;
        processor.connect(silentGain);
        silentGain.connect(audioContext.destination);
      }

      // Start mic level monitoring
      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      levelIntervalRef.current = window.setInterval(() => {
        if (analyserRef.current) {
          analyserRef.current.getByteFrequencyData(dataArray);
          const average = dataArray.reduce((a, b) => a + b, 0) / dataArray.length;
          setMicLevel(average / 255);
        }
      }, 50);

      setIsMicActive(true);
    } catch (e) {
      if (e instanceof Error) {
        if (e.name === 'NotAllowedError') {
          setError('Microphone permission denied');
        } else {
          setError(e.message);
        }
      } else {
        setError('Failed to access microphone');
      }
      setIsMicActive(false);
    }
  }, []);

  const stopMic = useCallback(() => {
    // Stop level monitoring
    if (levelIntervalRef.current) {
      clearInterval(levelIntervalRef.current);
      levelIntervalRef.current = null;
    }

    // Disconnect source
    if (sourceRef.current) {
      sourceRef.current.disconnect();
      sourceRef.current = null;
    }

    // Disconnect worklet
    if (workletNodeRef.current) {
      workletNodeRef.current.disconnect();
      workletNodeRef.current = null;
    }

    // Close audio context
    if (audioContextRef.current) {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }

    // Stop stream tracks
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }

    setIsMicActive(false);
    setMicLevel(0);
  }, []);

  const playAudio = useCallback(async (base64Data: string) => {
    if (!playbackQueueRef.current) return;

    try {
      await playbackQueueRef.current.initialize();
      const pcm16 = base64ToPCM(base64Data);
      const float32 = pcm16ToFloat32(pcm16);
      playbackQueueRef.current.enqueue(float32);
    } catch (e) {
      console.error('Error playing audio:', e);
    }
  }, []);

  const stopPlayback = useCallback(() => {
    playbackQueueRef.current?.clear();
  }, []);

  const cleanup = useCallback(() => {
    stopMic();
    stopPlayback();
    playbackQueueRef.current?.close();
  }, [stopMic, stopPlayback]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cleanup();
    };
  }, [cleanup]);

  return {
    isMicActive,
    isPlaying,
    micLevel,
    error,
    startMic,
    stopMic,
    playAudio,
    stopPlayback,
    cleanup
  };
}
