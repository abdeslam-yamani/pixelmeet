// ══════════════════════════════════════════════════════════
// PixelMeet — useMedia hook
// Manages getUserMedia (camera / mic)
// ══════════════════════════════════════════════════════════
import { useState, useRef, useCallback, useEffect } from 'react';

export default function useMedia() {
  const [micEnabled, setMicEnabled] = useState(true);
  const [camEnabled, setCamEnabled] = useState(true);
  const [mediaReady, setMediaReady] = useState(false);
  const streamRef = useRef(null);

  // ── Acquire media on mount ──
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: 15 } },
          audio: { echoCancellation: true, noiseSuppression: true },
        });
        if (cancelled) { stream.getTracks().forEach(t => t.stop()); return; }
        streamRef.current = stream;
        setMediaReady(true);
      } catch (err) {
        console.warn('[Media] getUserMedia failed:', err.message);
        // Try audio only
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          if (cancelled) { stream.getTracks().forEach(t => t.stop()); return; }
          streamRef.current = stream;
          setMediaReady(true);
        } catch (err2) {
          console.warn('[Media] audio-only also failed:', err2.message);
          // Create empty stream with null tracks
          streamRef.current = new MediaStream();
          setMediaReady(true);
        }
      }
    })();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach(t => t.stop());
    };
  }, []);

  // ── Toggle mic ──
  const toggleMic = useCallback(() => {
    const track = streamRef.current?.getAudioTracks()[0];
    if (track) {
      track.enabled = !track.enabled;
      setMicEnabled(track.enabled);
    }
  }, []);

  // ── Toggle camera ──
  const toggleCam = useCallback(() => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (track) {
      track.enabled = !track.enabled;
      setCamEnabled(track.enabled);
    }
  }, []);

  return {
    streamRef,
    mediaReady,
    micEnabled,
    camEnabled,
    toggleMic,
    toggleCam,
  };
}
