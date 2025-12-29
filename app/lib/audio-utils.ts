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
export const CHUNK_SIZE = 1024;

/**
 * Converts Float32Array audio data to 16-bit PCM Int16Array
 */
export function floatTo16BitPCM(float32Array: Float32Array): Int16Array {
  const int16Array = new Int16Array(float32Array.length);
  for (let i = 0; i < float32Array.length; i++) {
    // Clamp the value between -1 and 1
    const s = Math.max(-1, Math.min(1, float32Array[i]));
    // Convert to 16-bit integer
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
 * Creates an AudioWorklet processor script as a Blob URL
 * This processor captures raw PCM audio from the microphone
 */
export function createMicProcessorURL(): string {
  const processorCode = `
    class MicProcessor extends AudioWorkletProcessor {
      constructor() {
        super();
        this.bufferSize = 2048;
        this.buffer = new Float32Array(this.bufferSize);
        this.bufferIndex = 0;
      }

      process(inputs) {
        const input = inputs[0];
        if (!input || !input[0]) return true;

        const inputChannel = input[0];
        
        for (let i = 0; i < inputChannel.length; i++) {
          this.buffer[this.bufferIndex++] = inputChannel[i];
          
          if (this.bufferIndex >= this.bufferSize) {
            // Send the buffer to the main thread
            this.port.postMessage({
              type: 'audio',
              data: this.buffer.slice()
            });
            this.bufferIndex = 0;
          }
        }
        
        return true;
      }
    }

    registerProcessor('mic-processor', MicProcessor);
  `;

  const blob = new Blob([processorCode], { type: 'application/javascript' });
  return URL.createObjectURL(blob);
}

/**
 * Resamples audio from one sample rate to another using linear interpolation
 */
export function resample(
  inputData: Float32Array,
  inputSampleRate: number,
  outputSampleRate: number
): Float32Array {
  if (inputSampleRate === outputSampleRate) {
    return inputData;
  }

  const ratio = inputSampleRate / outputSampleRate;
  const outputLength = Math.round(inputData.length / ratio);
  const output = new Float32Array(outputLength);

  for (let i = 0; i < outputLength; i++) {
    const srcIndex = i * ratio;
    const srcIndexFloor = Math.floor(srcIndex);
    const srcIndexCeil = Math.min(srcIndexFloor + 1, inputData.length - 1);
    const fraction = srcIndex - srcIndexFloor;

    output[i] =
      inputData[srcIndexFloor] * (1 - fraction) +
      inputData[srcIndexCeil] * fraction;
  }

  return output;
}

/**
 * Audio playback queue for smooth audio output
 */
export class AudioPlaybackQueue {
  private audioContext: AudioContext | null = null;
  private queue: Float32Array[] = [];
  private isPlaying = false;
  private nextPlayTime = 0;
  private onPlayingChange?: (isPlaying: boolean) => void;

  constructor(onPlayingChange?: (isPlaying: boolean) => void) {
    this.onPlayingChange = onPlayingChange;
  }

  async initialize(): Promise<void> {
    if (!this.audioContext) {
      this.audioContext = new AudioContext({ sampleRate: PLAYBACK_SAMPLE_RATE });
    }
    if (this.audioContext.state === 'suspended') {
      await this.audioContext.resume();
    }
  }

  enqueue(audioData: Float32Array): void {
    this.queue.push(audioData);
    if (!this.isPlaying) {
      this.playNext();
    }
  }

  private playNext(): void {
    if (!this.audioContext || this.queue.length === 0) {
      this.isPlaying = false;
      this.onPlayingChange?.(false);
      return;
    }

    if (!this.isPlaying) {
      this.isPlaying = true;
      this.onPlayingChange?.(true);
    }

    const audioData = this.queue.shift()!;
    const buffer = this.audioContext.createBuffer(
      1,
      audioData.length,
      PLAYBACK_SAMPLE_RATE
    );
    buffer.getChannelData(0).set(audioData);

    const source = this.audioContext.createBufferSource();
    source.buffer = buffer;
    source.connect(this.audioContext.destination);

    const currentTime = this.audioContext.currentTime;
    const startTime = Math.max(currentTime, this.nextPlayTime);
    
    source.start(startTime);
    this.nextPlayTime = startTime + buffer.duration;

    source.onended = () => {
      if (this.queue.length > 0) {
        this.playNext();
      } else {
        this.isPlaying = false;
        this.onPlayingChange?.(false);
      }
    };
  }

  clear(): void {
    this.queue = [];
    this.isPlaying = false;
    this.nextPlayTime = 0;
    this.onPlayingChange?.(false);
  }

  close(): void {
    this.clear();
    if (this.audioContext) {
      this.audioContext.close();
      this.audioContext = null;
    }
  }
}

