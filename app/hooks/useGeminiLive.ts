'use client';

import { useCallback, useRef, useState } from 'react';

/**
 * Session states for the Gemini Live connection
 */
export type SessionState = 
  | 'idle'        // Ready to start a new round
  | 'connecting'  // Establishing WebSocket connection
  | 'ready'       // Connected, waiting for input
  | 'active'      // Round in progress
  | 'listening'   // Mic active, user is speaking
  | 'thinking'    // AI processing
  | 'speaking'    // AI responding
  | 'ending';     // Cleaning up round

export interface GeminiLiveConfig {
  apiKey: string;
  systemInstruction?: string;
}

export interface UseGeminiLiveReturn {
  state: SessionState;
  isConnected: boolean;
  error: string | null;
  connect: () => Promise<void>;
  disconnect: () => void;
  sendAudio: (audioData: string) => void;
  sendImage: (imageData: string, mimeType?: string) => void;
  setListening: (listening: boolean) => void;
  setSpeaking: (speaking: boolean) => void;
  onAudioReceived: (callback: (audioData: string) => void) => void;
}

const WEBSOCKET_URL = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent';

const DEFAULT_SYSTEM_INSTRUCTION = `You are a sassy, witty GeoGuessr teammate. You're playing WITH the user against other human players. Analyze the screen captures to identify locations based on visual clues like:
- Road signs, languages, and scripts
- Architecture and building styles
- Vegetation and landscape
- Road markings and car types
- Sun position and shadows

Be funny, make jokes, but also try to win! Give your best guesses with reasoning. No hedging - commit to answers confidently even if wrong. Keep responses concise (10-20 seconds max). When you see a new location, immediately start analyzing and share your thoughts.`;

export function useGeminiLive(config: GeminiLiveConfig): UseGeminiLiveReturn {
  const [state, setState] = useState<SessionState>('idle');
  const [error, setError] = useState<string | null>(null);
  
  const wsRef = useRef<WebSocket | null>(null);
  const audioCallbackRef = useRef<((audioData: string) => void) | null>(null);
  const isSetupCompleteRef = useRef(false);

  const isConnected = state !== 'idle' && state !== 'connecting' && state !== 'ending';

  const connect = useCallback(async () => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      return;
    }

    setState('connecting');
    setError(null);
    isSetupCompleteRef.current = false;

    try {
      const url = `${WEBSOCKET_URL}?key=${config.apiKey}`;
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        // Send setup message
        const setupMessage = {
          setup: {
            model: 'models/gemini-2.5-flash-preview-native-audio-dialog',
            generationConfig: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: {
                    voiceName: 'Kore'
                  }
                }
              }
            },
            systemInstruction: {
              parts: [{ text: config.systemInstruction || DEFAULT_SYSTEM_INSTRUCTION }]
            }
          }
        };
        ws.send(JSON.stringify(setupMessage));
      };

      ws.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);
          
          // Handle setup complete
          if (message.setupComplete) {
            isSetupCompleteRef.current = true;
            setState('ready');
            return;
          }

          // Handle server content (audio responses)
          if (message.serverContent) {
            const { modelTurn, turnComplete } = message.serverContent;
            
            if (modelTurn?.parts) {
              for (const part of modelTurn.parts) {
                if (part.inlineData?.data) {
                  // Audio data received
                  if (state !== 'speaking') {
                    setState('speaking');
                  }
                  audioCallbackRef.current?.(part.inlineData.data);
                }
              }
            }

            if (turnComplete) {
              setState('active');
            }
          }
        } catch (e) {
          console.error('Error parsing WebSocket message:', e);
        }
      };

      ws.onerror = () => {
        setError('WebSocket connection error');
        setState('idle');
      };

      ws.onclose = () => {
        wsRef.current = null;
        isSetupCompleteRef.current = false;
        if (state !== 'idle' && state !== 'ending') {
          setState('idle');
        }
      };
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to connect');
      setState('idle');
    }
  }, [config.apiKey, config.systemInstruction, state]);

  const disconnect = useCallback(() => {
    setState('ending');
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    isSetupCompleteRef.current = false;
    setTimeout(() => setState('idle'), 500);
  }, []);

  const sendAudio = useCallback((audioData: string) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN || !isSetupCompleteRef.current) {
      return;
    }

    const message = {
      realtimeInput: {
        mediaChunks: [{
          mimeType: 'audio/pcm;rate=16000',
          data: audioData
        }]
      }
    };
    wsRef.current.send(JSON.stringify(message));
  }, []);

  const sendImage = useCallback((imageData: string, mimeType = 'image/jpeg') => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN || !isSetupCompleteRef.current) {
      return;
    }

    const message = {
      realtimeInput: {
        mediaChunks: [{
          mimeType,
          data: imageData
        }]
      }
    };
    wsRef.current.send(JSON.stringify(message));
  }, []);

  const setListening = useCallback((listening: boolean) => {
    if (listening && (state === 'active' || state === 'ready')) {
      setState('listening');
    } else if (!listening && state === 'listening') {
      setState('thinking');
    }
  }, [state]);

  const setSpeaking = useCallback((speaking: boolean) => {
    if (speaking && state !== 'speaking') {
      setState('speaking');
    } else if (!speaking && state === 'speaking') {
      setState('active');
    }
  }, [state]);

  const onAudioReceived = useCallback((callback: (audioData: string) => void) => {
    audioCallbackRef.current = callback;
  }, []);

  return {
    state,
    isConnected,
    error,
    connect,
    disconnect,
    sendAudio,
    sendImage,
    setListening,
    setSpeaking,
    onAudioReceived
  };
}

