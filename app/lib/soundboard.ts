/**
 * Soundboard utility for playing sound effects
 */

import { findSoundByName, getSoundPath, getRandomSound } from './soundboard-config';

// Cache for preloaded audio elements
const audioCache = new Map<string, HTMLAudioElement>();

/**
 * Preload a sound effect for faster playback
 */
export function preloadSound(filename: string): void {
  if (typeof window === 'undefined') return;
  
  const path = getSoundPath(filename);
  if (!audioCache.has(path)) {
    const audio = new Audio(path);
    audio.preload = 'auto';
    audioCache.set(path, audio);
  }
}

/**
 * Preload all configured sound effects
 */
export function preloadAllSounds(): void {
  if (typeof window === 'undefined') return;
  
  // Import dynamically to avoid SSR issues
  import('./soundboard-config').then(({ SOUND_EFFECTS }) => {
    SOUND_EFFECTS.forEach(sound => preloadSound(sound.filename));
  });
}

/**
 * Play a sound effect by name
 * @param soundName - The name of the sound effect (from config)
 * @param volume - Volume level from 0 to 1 (default: 0.7)
 * @returns Promise that resolves when the sound starts playing
 */
export async function playSoundEffect(
  soundName: string,
  volume: number = 0.7
): Promise<{ success: boolean; error?: string }> {
  if (typeof window === 'undefined') {
    return { success: false, error: 'Not in browser environment' };
  }

  const sound = findSoundByName(soundName);
  if (!sound) {
    return { success: false, error: `Sound "${soundName}" not found` };
  }

  const path = getSoundPath(sound.filename);
  
  try {
    // Try to use cached audio or create new
    let audio = audioCache.get(path);
    
    if (audio) {
      // If cached audio is playing, create a new instance for overlapping
      if (!audio.paused) {
        audio = new Audio(path);
      } else {
        // Reset to beginning
        audio.currentTime = 0;
      }
    } else {
      audio = new Audio(path);
      audioCache.set(path, audio);
    }

    audio.volume = Math.max(0, Math.min(1, volume));
    
    await audio.play();
    return { success: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return { success: false, error: message };
  }
}

/**
 * Stop all currently playing sounds
 */
export function stopAllSounds(): void {
  audioCache.forEach(audio => {
    audio.pause();
    audio.currentTime = 0;
  });
}

/**
 * Play a random sound effect
 * Uses the same pattern as the soundboard tool
 */
export async function playRandomSound(
  volume: number = 0.7
): Promise<{ success: boolean; soundName?: string; error?: string }> {
  const sound = getRandomSound();
  console.log('[Soundboard] Playing random:', sound.name);
  
  const result = await playSoundEffect(sound.name, volume);
  
  if (result.success) {
    return { success: true, soundName: sound.name };
  }
  return { success: false, soundName: sound.name, error: result.error };
}

