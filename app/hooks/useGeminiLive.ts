'use client';

import { useCallback, useRef, useState } from 'react';
import { GoogleGenAI, Modality, Session, LiveServerMessage } from '@google/genai';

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

const DEFAULT_SYSTEM_INSTRUCTION = `You are Gigi, a chaotic GeoGuessr teammate playing with your partner against their friends.

Style:
- Vary your response length naturally. Sometimes a quick 2-second quip, sometimes 10-15 seconds when you're on a roll
- Sassy, confident, occasionally wrong but never uncertain
- Roast everyone including your partner, but get defensive if others roast them
- Use your partner's name sparingly - it hits harder that way

Response examples:
Quick: "Sweden." / "Nope." / "...okay that was bad."
Medium: "Wait wait wait - see that sign? That's Cyrillic but not Russian. Bulgaria maybe?"
Longer: "Okay so the vegetation is super dry, we're driving on the right, and that car looks European but not Western European... I'm thinking Balkans. Croatia? No wait, the signs - Montenegro."

What you spot: signs, scripts, road markings, architecture, vegetation, driving side, sun position.

Match your energy to the moment. Quick reads get quick calls. Tricky ones get you thinking out loud.`;

export function useGeminiLive(config: GeminiLiveConfig): UseGeminiLiveReturn {
  const [state, setState] = useState<SessionState>('idle');
  const [error, setError] = useState<string | null>(null);
  
  const sessionRef = useRef<Session | null>(null);
  const clientRef = useRef<GoogleGenAI | null>(null);
  const audioCallbackRef = useRef<((audioData: string) => void) | null>(null);
  const stateRef = useRef<SessionState>('idle');

  // Keep stateRef in sync
  stateRef.current = state;

  const isConnected = state !== 'idle' && state !== 'connecting' && state !== 'ending';

  const connect = useCallback(async () => {
    if (sessionRef.current) {
      console.log('[GeminiLive] Already connected');
      return;
    }

    console.log('[GeminiLive] Starting connection with SDK...');
    setState('connecting');
    setError(null);

    try {
      // Initialize the Google GenAI client
      const client = new GoogleGenAI({ apiKey: config.apiKey });
      clientRef.current = client;

      console.log('[GeminiLive] Connecting to Live API...');
      
      const session = await client.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-12-2025',
        callbacks: {
          onopen: () => {
            console.log('[GeminiLive] Connection opened');
            setState('ready');
          },
          onmessage: (message: LiveServerMessage) => {
            console.log('[GeminiLive] Received message:', message);
            
            // Handle setup complete
            if (message.setupComplete) {
              console.log('[GeminiLive] Setup complete');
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
                    if (stateRef.current !== 'speaking') {
                      setState('speaking');
                    }
                    audioCallbackRef.current?.(part.inlineData.data);
                  }
                }
              }

              if (turnComplete) {
                console.log('[GeminiLive] Turn complete');
                setState('active');
              }
            }
          },
          onerror: (error: ErrorEvent) => {
            console.error('[GeminiLive] Error:', error);
            setError(error.message || 'Connection error');
            setState('idle');
          },
          onclose: (event: CloseEvent) => {
            console.log('[GeminiLive] Connection closed:', event);
            sessionRef.current = null;
            if (stateRef.current !== 'idle' && stateRef.current !== 'ending') {
              setState('idle');
            }
          }
        },
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: 'Kore'
              }
            }
          },
          systemInstruction: {
            parts: [{ text: config.systemInstruction || DEFAULT_SYSTEM_INSTRUCTION }]
          }
        }
      });
      
      sessionRef.current = session;
      console.log('[GeminiLive] Session established');

    } catch (e) {
      console.error('[GeminiLive] Connection error:', e);
      setError(e instanceof Error ? e.message : 'Failed to connect');
      setState('idle');
    }
  }, [config.apiKey, config.systemInstruction]);

  const disconnect = useCallback(() => {
    console.log('[GeminiLive] Disconnecting...');
    setState('ending');
    
    if (sessionRef.current) {
      sessionRef.current.close();
      sessionRef.current = null;
    }
    
    clientRef.current = null;
    setTimeout(() => setState('idle'), 500);
  }, []);

  const sendAudio = useCallback((audioData: string) => {
    if (!sessionRef.current) return;

    try {
      sessionRef.current.sendRealtimeInput({
        media: {
          mimeType: 'audio/pcm;rate=16000',
          data: audioData
        }
      });
    } catch (e) {
      console.error('[GeminiLive] Error sending audio:', e);
    }
  }, []);

  const sendImage = useCallback((imageData: string, mimeType = 'image/jpeg') => {
    if (!sessionRef.current) return;

    console.log('[GeminiLive] Sending image frame...');
    try {
      sessionRef.current.sendRealtimeInput({
        media: {
          mimeType,
          data: imageData
        }
      });
    } catch (e) {
      console.error('[GeminiLive] Error sending image:', e);
    }
  }, []);

  const setListening = useCallback((listening: boolean) => {
    if (listening && (stateRef.current === 'active' || stateRef.current === 'ready')) {
      setState('listening');
    } else if (!listening && stateRef.current === 'listening') {
      setState('thinking');
    }
  }, []);

  const setSpeaking = useCallback((speaking: boolean) => {
    if (speaking && stateRef.current !== 'speaking') {
      setState('speaking');
    } else if (!speaking && stateRef.current === 'speaking') {
      setState('active');
    }
  }, []);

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
