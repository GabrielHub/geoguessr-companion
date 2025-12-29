/**
 * Audio utilities for PCM encoding/decoding
 * 
 * Gemini Live API requirements:
 * - Input: 16-bit PCM, 16kHz, mono
 * - Output: 16-bit PCM, 24kHz, mono
 */

// Constants for audio processing
export const MIC_SAMPLE_RATE = 16000;
export const PLAYBACK_SAMPLE_RATE = 24000;

/**
 * Converts Float32Array audio data to 16-bit PCM Int16Array
 */
export function floatTo16BitPCM(float32Array: Float32Array): Int16Array {
  const int16Array = new Int16Array(float32Array.length);
  for (let i = 0; i < float32Array.length; i++) {
    const s = Math.max(-1, Math.min(1, float32Array[i]));
    int16Array[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return int16Array;
}

/**
 * Converts 16-bit PCM Int16Array to Float32Array for Web Audio API
 */
export function pcm16ToFloat32(int16Array: Int16Array): Float32Array {
  const float32Array = new Float32Array(int16Array.length);
  for (let i = 0; i < int16Array.length; i++) {
    float32Array[i] = int16Array[i] / (int16Array[i] < 0 ? 0x8000 : 0x7fff);
  }
  return float32Array;
}

/**
 * Converts Int16Array PCM data to base64 string for API transmission
 */
export function pcmToBase64(pcmData: Int16Array): string {
  const uint8Array = new Uint8Array(pcmData.buffer);
  let binary = '';
  for (let i = 0; i < uint8Array.length; i++) {
    binary += String.fromCharCode(uint8Array[i]);
  }
  return btoa(binary);
}

/**
 * Converts base64 string from API to Int16Array PCM data
 */
export function base64ToPCM(base64: string): Int16Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Int16Array(bytes.buffer);
}

/**
 * Improved Audio playback with proper jitter buffering
 * Uses a ring buffer approach for smoother playback
 */
export class AudioPlaybackQueue {
  private audioContext: AudioContext | null = null;
  private gainNode: GainNode | null = null;
  private scheduledEndTime = 0;
  private isPlaying = false;
  private onPlayingChange?: (isPlaying: boolean) => void;
  
  // Jitter buffer settings
  private pendingChunks: Float32Array[] = [];
  private minBufferMs = 150; // Buffer 150ms before starting playback
  private maxBufferMs = 500; // Max buffer to prevent too much delay
  private bufferedDuration = 0;
  private hasStartedPlaying = false;
  private playbackCheckInterval: number | null = null;
  private lastScheduleTime = 0;

  constructor(onPlayingChange?: (isPlaying: boolean) => void) {
    this.onPlayingChange = onPlayingChange;
  }

  async initialize(): Promise<void> {
    if (!this.audioContext) {
      this.audioContext = new AudioContext({ sampleRate: PLAYBACK_SAMPLE_RATE });
      this.gainNode = this.audioContext.createGain();
      this.gainNode.gain.value = 1.0;
      this.gainNode.connect(this.audioContext.destination);
    }
    if (this.audioContext.state === 'suspended') {
      await this.audioContext.resume();
    }
  }

  enqueue(audioData: Float32Array): void {
    if (!this.audioContext || !this.gainNode) return;

    const chunkDuration = (audioData.length / PLAYBACK_SAMPLE_RATE) * 1000;
    
    // Drop oldest chunks if buffer is too full (prevents growing delay)
    while (this.bufferedDuration > this.maxBufferMs && this.pendingChunks.length > 0) {
      const dropped = this.pendingChunks.shift()!;
      this.bufferedDuration -= (dropped.length / PLAYBACK_SAMPLE_RATE) * 1000;
    }
    
    this.pendingChunks.push(audioData);
    this.bufferedDuration += chunkDuration;

    // Start playback once we have enough buffered
    if (!this.hasStartedPlaying && this.bufferedDuration >= this.minBufferMs) {
      this.hasStartedPlaying = true;
      this.flushPendingChunks();
      this.startPlaybackMonitor();
    } else if (this.hasStartedPlaying) {
      // Already playing, schedule immediately
      this.flushPendingChunks();
    }
  }

  private flushPendingChunks(): void {
    if (!this.audioContext || !this.gainNode) return;

    while (this.pendingChunks.length > 0) {
      const audioData = this.pendingChunks.shift()!;
      this.bufferedDuration -= (audioData.length / PLAYBACK_SAMPLE_RATE) * 1000;
      this.scheduleChunk(audioData);
    }
  }

  private scheduleChunk(audioData: Float32Array): void {
    if (!this.audioContext || !this.gainNode) return;

    const buffer = this.audioContext.createBuffer(
      1,
      audioData.length,
      PLAYBACK_SAMPLE_RATE
    );
    buffer.getChannelData(0).set(audioData);

    const source = this.audioContext.createBufferSource();
    source.buffer = buffer;
    source.connect(this.gainNode);

    const currentTime = this.audioContext.currentTime;
    // Schedule with a small lookahead for gapless playback
    const lookahead = 0.02; // 20ms lookahead
    const startTime = Math.max(currentTime + lookahead, this.scheduledEndTime);
    
    source.start(startTime);
    this.scheduledEndTime = startTime + buffer.duration;
    this.lastScheduleTime = Date.now();

    if (!this.isPlaying) {
      this.isPlaying = true;
      this.onPlayingChange?.(true);
    }
  }

  private startPlaybackMonitor(): void {
    if (this.playbackCheckInterval) return;

    this.playbackCheckInterval = window.setInterval(() => {
      if (!this.audioContext) return;

      const currentTime = this.audioContext.currentTime;
      const timeSinceLastSchedule = Date.now() - this.lastScheduleTime;
      
      // Check if all scheduled audio has finished and no new chunks for a while
      if (currentTime >= this.scheduledEndTime && 
          this.pendingChunks.length === 0 &&
          timeSinceLastSchedule > 200) {
        this.isPlaying = false;
        this.hasStartedPlaying = false;
        this.onPlayingChange?.(false);
        
        if (this.playbackCheckInterval) {
          clearInterval(this.playbackCheckInterval);
          this.playbackCheckInterval = null;
        }
      }
    }, 50);
  }

  clear(): void {
    this.pendingChunks = [];
    this.bufferedDuration = 0;
    this.hasStartedPlaying = false;
    this.scheduledEndTime = 0;
    this.isPlaying = false;
    this.onPlayingChange?.(false);
    
    if (this.playbackCheckInterval) {
      clearInterval(this.playbackCheckInterval);
      this.playbackCheckInterval = null;
    }
  }

  close(): void {
    this.clear();
    if (this.audioContext) {
      this.audioContext.close();
      this.audioContext = null;
      this.gainNode = null;
    }
  }
}
