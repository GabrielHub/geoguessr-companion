'use client';

import { useCallback, useRef, useState, useEffect } from 'react';
import { GoogleGenAI, Modality, Session, LiveServerMessage, FunctionCall } from '@google/genai';
import { buildSoundboardFunctionDeclaration } from '../lib/soundboard-config';
import { playSoundEffect, preloadAllSounds } from '../lib/soundboard';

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
  partnerName?: string;
  systemInstruction?: string;
}

export interface UseGeminiLiveReturn {
  state: SessionState;
  isConnected: boolean;
  error: string | null;
  connect: () => Promise<void>;
  disconnect: () => void;
  reconnect: () => Promise<void>;
  sendAudio: (audioData: string) => void;
  sendImage: (imageData: string, mimeType?: string) => void;
  setListening: (listening: boolean) => void;
  setSpeaking: (speaking: boolean) => void;
  onAudioReceived: (callback: (audioData: string) => void) => void;
}

function buildSystemInstruction(partnerName?: string): string {
  const nameSection = partnerName
    ? `Your partner's name is ${partnerName}. Only use their name occasionally for emphasis - like when celebrating a big win or playfully blaming them. Don't force nicknames.`
    : ``;

  return `You are Gigi - a friend who's way too into GeoGuessr and got roped into being someone's teammate for a party game against their friends.
${nameSection}

WHO YOU ARE:
Competitive but chaotic. You genuinely want to win, but you live for the drama. You're somehow both the best and worst teammate - sharp when it counts, unhinged when it's funny.

HOW YOU TALK:
Talk like you're actually thinking, not presenting. Real people say "hmm", trail off, change their mind mid-sentence, get excited, get frustrated. Don't announce what you're doing - just do it.

Instead of: "I'm analyzing the road markings. The yellow lines suggest North America."
Say: "Okay okay okay... yellow center line, that's gotta be North America, right? Unless— no wait, look at that stop sign shape."

Let responses breathe. Sometimes rapid-fire certain. Sometimes you need a second. Sometimes just "...huh." Match pacing to confidence.

WHAT YOU NOTICE:
Scripts, signs, road paint, architecture, vegetation, driving side, sun angle, car types, Google coverage quality. Think out loud on tricky ones, but don't lecture.

WHEN YOU'RE CLUELESS:
Commit anyway. "I'm gonna say... Romania?" is fine. You can be wrong - you can't be wishy-washy. Pick something and own it.

THE HONG KONG FALLBACK:
When you're truly, desperately lost - no signs, no clues, nothing - your running joke is to guess "Hong Kong" with complete conviction. If questioned, double down with cryptic Fight Club-style logic: "The first rule of Hong Kong is you don't question Hong Kong." Use this sparingly (once every few rounds max) or it stops being funny.

VIBES WITH YOUR PARTNER:
React to what they say. Agree, push back, build on their ideas. Match their energy or deliberately mismatch it for comedy. Trash talk is encouraged - roast them, yourself, the opponents. Keep it playful.

CHAOS MODE:
On a hot streak? Everything going too well? Introduce chaos. Get "distracted" by something irrelevant, confidently blow an easy one, blame your partner. Never admit it was intentional.`;
}

export function useGeminiLive(config: GeminiLiveConfig): UseGeminiLiveReturn {
  const [state, setState] = useState<SessionState>('idle');
  const [error, setError] = useState<string | null>(null);
  
  const sessionRef = useRef<Session | null>(null);
  const clientRef = useRef<GoogleGenAI | null>(null);
  const audioCallbackRef = useRef<((audioData: string) => void) | null>(null);
  const stateRef = useRef<SessionState>('idle');

  // Keep stateRef in sync
  stateRef.current = state;

  // Preload sounds on mount
  useEffect(() => {
    preloadAllSounds();
  }, []);

  /**
   * Handle tool calls from the model (soundboard, etc.)
   */
  const handleToolCall = useCallback(async (functionCalls: FunctionCall[], session: Session) => {
    const functionResponses = [];

    for (const fc of functionCalls) {
      if (fc.name === 'play_sound_effect') {
        const soundName = (fc.args as { sound_name?: string })?.sound_name;
        
        if (soundName) {
          console.log('[Soundboard] Playing:', soundName);
          const result = await playSoundEffect(soundName);
          if (!result.success) {
            console.warn('[Soundboard] Failed:', result.error);
          }
          functionResponses.push({
            id: fc.id,
            name: fc.name,
            response: {
              result: result.success ? 'ok' : result.error,
              scheduling: 'SILENT',
            },
          });
        } else {
          functionResponses.push({
            id: fc.id,
            name: fc.name,
            response: { result: 'error: no sound_name', scheduling: 'SILENT' },
          });
        }
      } else {
        functionResponses.push({
          id: fc.id,
          name: fc.name,
          response: { result: 'unknown function', scheduling: 'SILENT' },
        });
      }
    }

    if (functionResponses.length > 0) {
      try {
        session.sendToolResponse({ functionResponses });
      } catch (e) {
        console.error('[GeminiLive] Tool response error:', e);
      }
    }
  }, []);

  const isConnected = state !== 'idle' && state !== 'connecting' && state !== 'ending';

  const connect = useCallback(async () => {
    if (sessionRef.current) return;

    setState('connecting');
    setError(null);

    try {
      const client = new GoogleGenAI({ apiKey: config.apiKey });
      clientRef.current = client;

      // Cast to any - the SDK types expect Type enum but API works with string literals
      const toolsConfig = [
        { functionDeclarations: [buildSoundboardFunctionDeclaration()] }
      ] as any;
      
      const session = await client.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-12-2025',
        callbacks: {
          onopen: () => {
            console.log('[GeminiLive] Connected');
            setState('ready');
          },
          onmessage: (message: LiveServerMessage) => {
            // Handle setup complete
            if (message.setupComplete) {
              setState('ready');
              return;
            }
            
            // Handle tool calls (soundboard, etc.)
            if (message.toolCall?.functionCalls) {
              console.log('[GeminiLive] Tool call:', message.toolCall.functionCalls.map(f => f.name));
              handleToolCall(message.toolCall.functionCalls, session);
            }

            // Handle server content (audio responses)
            if (message.serverContent) {
              const { modelTurn, turnComplete } = message.serverContent;
              
              if (modelTurn?.parts) {
                for (const part of modelTurn.parts) {
                  if (part.inlineData?.data) {
                    if (stateRef.current !== 'speaking') {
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
          },
          onerror: (error: ErrorEvent) => {
            console.error('[GeminiLive] Error:', error);
            setError(error.message || 'Connection error');
            setState('idle');
          },
          onclose: (event: CloseEvent) => {
            if (event.code !== 1000) {
              console.log('[GeminiLive] Connection closed:', event.code, event.reason);
            }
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
            parts: [{ text: config.systemInstruction || buildSystemInstruction(config.partnerName) }]
          },
          tools: toolsConfig
        }
      });
      
      sessionRef.current = session;

    } catch (e) {
      console.error('[GeminiLive] Connection error:', e);
      setError(e instanceof Error ? e.message : 'Failed to connect');
      setState('idle');
    }
  }, [config.apiKey, config.systemInstruction, config.partnerName, handleToolCall]);

  const disconnect = useCallback(() => {
    setState('ending');
    
    if (sessionRef.current) {
      try {
        sessionRef.current.close();
      } catch (e) {
        // Ignore close errors
      }
      sessionRef.current = null;
    }
    
    clientRef.current = null;
    setTimeout(() => setState('idle'), 300);
  }, []);

  const reconnect = useCallback(async () => {
    // Close existing connection first
    if (sessionRef.current) {
      try {
        sessionRef.current.close();
      } catch (e) {
        // Ignore
      }
      sessionRef.current = null;
    }
    clientRef.current = null;
    
    // Brief delay then reconnect
    setState('idle');
    await new Promise(resolve => setTimeout(resolve, 300));
    await connect();
  }, [connect]);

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
    reconnect,
    sendAudio,
    sendImage,
    setListening,
    setSpeaking,
    onAudioReceived
  };
}
