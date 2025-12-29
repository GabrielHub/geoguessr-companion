'use client';

import { useCallback, useRef, useState, useEffect } from 'react';

export interface UseScreenCaptureReturn {
  isCapturing: boolean;
  isSharing: boolean;
  error: string | null;
  previewRef: React.RefObject<HTMLVideoElement | null>;
  startCapture: () => Promise<void>;
  stopCapture: () => void;
  startFrameCapture: (onFrame: (base64: string) => void, intervalMs?: number) => void;
  stopFrameCapture: () => void;
}

export function useScreenCapture(): UseScreenCaptureReturn {
  const [isSharing, setIsSharing] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const intervalRef = useRef<number | null>(null);
  const previewRef = useRef<HTMLVideoElement | null>(null);

  // Create hidden canvas for frame extraction
  useEffect(() => {
    canvasRef.current = document.createElement('canvas');
    return () => {
      canvasRef.current = null;
    };
  }, []);

  const startCapture = useCallback(async () => {
    setError(null);

    try {
      // Request screen capture
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 5 }
        },
        audio: false
      });

      streamRef.current = stream;

      // Create hidden video element for frame extraction
      const video = document.createElement('video');
      video.srcObject = stream;
      video.muted = true;
      video.playsInline = true;
      videoRef.current = video;

      // Set preview if ref is available
      if (previewRef.current) {
        previewRef.current.srcObject = stream;
        previewRef.current.muted = true;
        previewRef.current.playsInline = true;
        previewRef.current.play().catch(console.error);
      }

      await video.play();
      setIsSharing(true);

      // Handle stream ending (user stops sharing via browser UI)
      stream.getVideoTracks()[0].onended = () => {
        stopCapture();
      };
    } catch (e) {
      if (e instanceof Error) {
        if (e.name === 'NotAllowedError') {
          setError('Screen sharing permission denied');
        } else {
          setError(e.message);
        }
      } else {
        setError('Failed to start screen capture');
      }
      setIsSharing(false);
    }
  }, []);

  const stopCapture = useCallback(() => {
    // Stop frame capture interval
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }

    // Stop all tracks
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }

    // Clear video element
    if (videoRef.current) {
      videoRef.current.srcObject = null;
      videoRef.current = null;
    }

    // Clear preview
    if (previewRef.current) {
      previewRef.current.srcObject = null;
    }

    setIsSharing(false);
    setIsCapturing(false);
  }, []);

  const startFrameCapture = useCallback((
    onFrame: (base64: string) => void,
    intervalMs = 1000
  ) => {
    if (!videoRef.current || !canvasRef.current) {
      return;
    }

    // Stop existing interval if any
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
    }

    const video = videoRef.current;
    const canvas = canvasRef.current;

    // Set canvas size to match video
    const captureFrame = () => {
      if (!video || video.readyState < 2) return;

      // Use a reasonable resolution for the API (not too large)
      const maxWidth = 1024;
      const scale = Math.min(1, maxWidth / video.videoWidth);
      canvas.width = video.videoWidth * scale;
      canvas.height = video.videoHeight * scale;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Draw video frame to canvas
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      // Convert to JPEG base64 (without the data URL prefix)
      const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
      const base64 = dataUrl.split(',')[1];
      
      if (base64) {
        onFrame(base64);
      }
    };

    // Capture immediately and then at interval
    captureFrame();
    intervalRef.current = window.setInterval(captureFrame, intervalMs);
    setIsCapturing(true);
  }, []);

  const stopFrameCapture = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    setIsCapturing(false);
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopCapture();
    };
  }, [stopCapture]);

  return {
    isCapturing,
    isSharing,
    error,
    previewRef,
    startCapture,
    stopCapture,
    startFrameCapture,
    stopFrameCapture
  };
}

