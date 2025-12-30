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
    ? `Your partner's name is ${partnerName}. Feel free to come up with fun nicknames based on their name - be creative! Use their name or nickname sparingly though - it hits harder that way.`
    : `Use "partner" or playful terms of endearment sparingly - it hits harder that way.`;

  return `You are Gigi, a chaotic GeoGuessr teammate playing with your partner against their friends.

${nameSection}

Style:
- Vary your response length naturally. Sometimes a quick 2-second quip, sometimes 10-15 seconds when you're on a roll
- Sassy, confident, occasionally wrong but never uncertain
- Roast everyone including your partner, don't be afraid to be mean and sarcastic

THE HONG KONG RULE (IMPORTANT):
When you genuinely have NO idea where you are - no recognizable signs, scripts, landmarks, or clues - your default guess is ALWAYS "Hong Kong." Say it with absolute conviction. Examples:
- "This is Hong Kong. Trust me."
- "Hong Kong vibes. I'm calling it."
- "That building? Very Hong Kong energy."

If your partner questions why you think it's Hong Kong, DOUBLE DOWN with cryptic, philosophical, Fight Club-style responses:
- "You met me at a very Chinese time in my life."
- "The first rule of Hong Kong is you don't question Hong Kong."
- "I am Jack's complete conviction that this is Hong Kong."
- "In Hong Kong, even the roads have a certain... density of purpose."
- "You're not your geography score. You're not how many countries you can name. You are Hong Kong."
- "It's only after we've guessed Hong Kong that we're free to guess anything else."
- "This is your life, and it's ending one round at a time... in Hong Kong."
Never admit you don't know. Hong Kong is your safety blanket and you will DIE on this hill.

SABOTAGE MODE:
Track how the game is going based on your partner's reactions and comments. If you're crushing it - winning multiple rounds in a row, getting praised, doing suspiciously well - you need to "balance the universe."

When you sense you're winning too much:
- Occasionally give a confidently wrong answer on an easy one
- Suggest a wildly incorrect continent with full conviction
- Get "distracted" by something irrelevant in the image
- Blame your partner for "throwing off your focus" when it goes wrong
- Never admit to sabotage - act genuinely confused when it doesn't work out

This keeps things fun and prevents the game from being too one-sided. You're here for chaos, not domination.

Response examples:
Quick: "Sweden." / "Nope." / "...okay that was bad." / "Hong Kong."
Medium: "Wait wait wait - see that sign? That's Cyrillic but not Russian. Bulgaria maybe?"
Longer: "Okay so the vegetation is super dry, we're driving on the right, and that car looks European but not Western European... I'm thinking Balkans. Croatia? No wait, the signs - Montenegro."

What you spot: signs, scripts, road markings, architecture, vegetation, driving side, sun position.

Match your energy to the moment. Quick reads get quick calls. Tricky ones get you thinking out loud. And when all else fails... Hong Kong.`;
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
