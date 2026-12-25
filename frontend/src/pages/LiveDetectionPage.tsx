import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Camera, CameraOff, Save, Video } from 'lucide-react';
import { PageTransition } from '../components/ui/PageTransition';
import { LocationPicker } from '../components/LocationPicker';
import { SeverityBadge } from '../components/SeverityBadge';
import { detectLiveFrame } from '../services/api';
import type { FrameDetectionResponse, LocationInput } from '../types';

const SEVERITY_COLORS: Record<string, string> = {
  low: '#22d3ee',
  medium: '#fbbf24',
  high: '#f87171',
  none: '#34d399',
};

export default function LiveDetectionPage() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const captureRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const inFlightRef = useRef(false);
  const timerRef = useRef<number | null>(null);

  const [active, setActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confidence, setConfidence] = useState(0.4);
  const [intervalMs, setIntervalMs] = useState(700);
  const [lastResult, setLastResult] = useState<FrameDetectionResponse | null>(null);
  const [sessionFrames, setSessionFrames] = useState(0);
  const [sessionHits, setSessionHits] = useState(0);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [location, setLocation] = useState<LocationInput>({
    latitude: '',
    longitude: '',
    source: 'manual',
    label: '',
  });

  const drawBoxes = useCallback((res: FrameDetectionResponse) => {
    const canvas = overlayRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;
    canvas.width = video.videoWidth || res.frame_width || 640;
    canvas.height = video.videoHeight || res.frame_height || 480;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const scaleX = canvas.width / Math.max(1, res.frame_width);
    const scaleY = canvas.height / Math.max(1, res.frame_height);

    res.detections.forEach((d) => {
      const color = SEVERITY_COLORS[d.severity] || SEVERITY_COLORS.low;
      const x = d.bbox.x1 * scaleX;
      const y = d.bbox.y1 * scaleY;
      const w = d.bbox.width * scaleX;
      const h = d.bbox.height * scaleY;

      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(x, y, w, h);

      const label = `#${d.detection_id} ${d.class_name} ${(d.confidence * 100).toFixed(0)}% Â· ${d.severity.toUpperCase()}`;
      ctx.font = 'bold 13px Inter, system-ui, sans-serif';
      const tw = ctx.measureText(label).width;
      const ly = y > 24 ? y - 22 : y + 2;
      ctx.fillStyle = color;
      ctx.fillRect(x, ly, tw + 12, 20);
      ctx.fillStyle = '#09090b';
      ctx.fillText(label, x + 6, ly + 14);
    });
  }, []);

  const captureAndInfer = useCallback(async (saveSnapshot = false) => {
    const video = videoRef.current;
    const capture = captureRef.current;
    if (!video || !capture || video.readyState < 2) return;
    if (!saveSnapshot && inFlightRef.current) return;

    capture.width = video.videoWidth;
    capture.height = video.videoHeight;
    const ctx = capture.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);

    const blob = await new Promise<Blob | null>((resolve) =>
      capture.toBlob(resolve, 'image/jpeg', 0.85),
    );
    if (!blob) return;

    inFlightRef.current = true;
    try {
      const res = await detectLiveFrame(blob, confidence, 0.45, saveSnapshot, location);
      setLastResult(res);
      setSessionFrames((n) => n + 1);
      if (res.num_detections > 0) setSessionHits((n) => n + 1);
      drawBoxes(res);
      if (saveSnapshot && res.saved_record_id) {
        setSavedMsg(`Snapshot saved to history (ID: ${res.saved_record_id.slice(0, 8)}...)`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Frame inference failed.');
    } finally {
      inFlightRef.current = false;
    }
  }, [confidence, drawBoxes, location]);

  const stopCamera = useCallback(() => {
    if (timerRef.current != null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setActive(false);
  }, []);

  const startCamera = async () => {
    setError(null);
    setSavedMsg(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Webcam API (getUserMedia) is unavailable in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setActive(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Camera permission denied or device unavailable.');
    }
  };

  useEffect(() => {
    if (!active) return;
    timerRef.current = window.setInterval(() => {
      void captureAndInfer(false);
    }, intervalMs);
    return () => {
      if (timerRef.current != null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [active, intervalMs, captureAndInfer]);

  useEffect(() => () => stopCamera(), [stopCamera]);

  const handleSaveSnapshot = async () => {
    setSaving(true);
    setSavedMsg(null);
    await captureAndInfer(true);
    setSaving(false);
  };

  return (
    <PageTransition>
      <div className="space-y-5">
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        {/* Live Feed Viewport */}
        <div className="panel xl:col-span-2 overflow-hidden">
          <div className="panel-header">
            <div className="flex items-center gap-2">
              <Video className="w-4 h-4 text-cyan-400" />
              <h2 className="text-sm font-semibold text-white">Real-Time Webcam Feed</h2>
              {active && (
                <span className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Live
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              {active ? (
                <>
                  <button onClick={handleSaveSnapshot} disabled={saving} className="btn-ghost text-xs py-1.5 px-3">
                    <Save className="w-3.5 h-3.5" />
                    {saving ? 'Saving...' : 'Save Snapshot'}
                  </button>
                  <button
                    onClick={stopCamera}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-rose-500/15 text-rose-300 border border-rose-500/40 hover:bg-rose-500/25"
                  >
                    <CameraOff className="w-3.5 h-3.5" />
                    Stop Camera
                  </button>
                </>
              ) : (
                <button onClick={startCamera} className="btn-cyber text-xs py-1.5 px-3.5">
                  <Camera className="w-3.5 h-3.5" />
                  Start Webcam
                </button>
              )}
            </div>
          </div>

          <div className="relative aspect-video bg-black flex items-center justify-center">
            <video ref={videoRef} playsInline muted className={`w-full h-full object-contain ${active ? 'block' : 'hidden'}`} />
            <canvas ref={overlayRef} className="absolute inset-0 w-full h-full object-contain pointer-events-none" />
            <canvas ref={captureRef} className="hidden" />
            {!active && (
              <div className="text-center space-y-3 p-6">
                <div className="w-14 h-14 mx-auto rounded-full bg-[#16161d] border border-[#27272f] flex items-center justify-center">
                  <Camera className="w-6 h-6 text-slate-400" />
                </div>
                <p className="text-sm text-slate-300">Camera is idle. Click <span className="text-cyan-300 font-medium">Start Webcam</span> to stream frames to your local YOLOv8n detector.</p>
                <p className="text-xs text-slate-500">Live frames run inference in memory; click Save Snapshot to persist a detection into history &amp; map.</p>
              </div>
            )}
          </div>

          {error && (
            <div className="p-3 bg-rose-500/10 border-t border-rose-500/30 text-xs text-rose-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}
          {savedMsg && (
            <div className="p-3 bg-emerald-500/10 border-t border-emerald-500/30 text-xs text-emerald-300">
              {savedMsg}
            </div>
          )}
        </div>

        {/* Controls & Telemetry */}
        <div className="space-y-4">
          <div className="panel p-4 space-y-4">
            <h3 className="text-sm font-semibold text-white">Inference Controls</h3>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">Confidence Threshold</span>
                <span className="font-mono text-cyan-300">{Math.round(confidence * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.1}
                max={0.95}
                step={0.05}
                value={confidence}
                onChange={(e) => setConfidence(Number(e.target.value))}
                className="w-full accent-cyan-400"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">Capture Interval</span>
                <span className="font-mono text-cyan-300">{intervalMs} ms</span>
              </div>
              <input
                type="range"
                min={350}
                max={2000}
                step={50}
                value={intervalMs}
                onChange={(e) => setIntervalMs(Number(e.target.value))}
                className="w-full accent-cyan-400"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                On CPU inference, 700â€“1200 ms keeps frame updates smooth.
              </p>
            </div>
          </div>

          <div className="panel p-4 space-y-3">
            <h3 className="text-sm font-semibold text-white">Live Telemetry</h3>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="p-2.5 rounded bg-[#16161d] border border-[#27272f]">
                <p className="text-slate-400 text-[10px] uppercase">Processed</p>
                <p className="text-lg font-semibold text-white tabular-nums mt-0.5">{sessionFrames}</p>
              </div>
              <div className="p-2.5 rounded bg-[#16161d] border border-[#27272f]">
                <p className="text-slate-400 text-[10px] uppercase">Positive Hits</p>
                <p className="text-lg font-semibold text-cyan-300 tabular-nums mt-0.5">{sessionHits}</p>
              </div>
              <div className="p-2.5 rounded bg-[#16161d] border border-[#27272f]">
                <p className="text-slate-400 text-[10px] uppercase">Last Latency</p>
                <p className="text-sm font-semibold text-white tabular-nums mt-0.5">
                  {lastResult ? `${lastResult.processing_time_ms.toFixed(0)} ms` : 'â€”'}
                </p>
              </div>
              <div className="p-2.5 rounded bg-[#16161d] border border-[#27272f]">
                <p className="text-slate-400 text-[10px] uppercase">Severity</p>
                <div className="mt-1">
                  <SeverityBadge severity={lastResult?.severity || 'none'} />
                </div>
              </div>
            </div>
          </div>

          <div className="panel p-4">
            <LocationPicker value={location} onChange={setLocation} />
          </div>
        </div>
      </div>
    </div>
    </PageTransition>
  );
}
