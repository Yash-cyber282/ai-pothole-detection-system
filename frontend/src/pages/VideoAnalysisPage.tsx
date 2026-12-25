import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  Film,
  Loader2,
  Upload,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { PageTransition } from '../components/ui/PageTransition';
import { LocationPicker } from '../components/LocationPicker';
import { SeverityBadge } from '../components/SeverityBadge';
import { detectVideo, mediaUrl, reportDownloadUrl } from '../services/api';
import type { DetectionRecord, LocationInput } from '../types';

export default function VideoAnalysisPage() {
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [confidence, setConfidence] = useState(0.4);
  const [iou, setIou] = useState(0.45);
  const [frameStride, setFrameStride] = useState(3);
  const [location, setLocation] = useState<LocationInput>({
    latitude: '',
    longitude: '',
    source: 'manual',
    label: '',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DetectionRecord | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleProcess = async () => {
    if (!videoFile) return;
    setError(null);
    setResult(null);
    setLoading(true);
    try {
      const res = await detectVideo({
        video: videoFile,
        confidence,
        iou,
        frameStride,
        location,
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Video analysis failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <PageTransition>
      <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="panel p-5 xl:col-span-2 space-y-4">
          <div
            onClick={() => fileRef.current?.click()}
            className="border-2 border-dashed border-[#27272f] hover:border-cyan-500/50 rounded-xl p-8 text-center cursor-pointer bg-[#09090b]/60 transition-colors"
          >
            <input
              ref={fileRef}
              type="file"
              accept="video/mp4,video/avi,video/quicktime,video/x-matroska,video/webm,.mp4,.avi,.mov,.mkv,.webm"
              className="hidden"
              onChange={(e) => {
                setVideoFile(e.target.files?.[0] || null);
                setResult(null);
                setError(null);
              }}
            />
            {videoFile ? (
              <div className="space-y-2">
                <Film className="w-9 h-9 mx-auto text-cyan-400" />
                <p className="text-sm font-medium text-white">{videoFile.name}</p>
                <p className="text-xs font-mono text-slate-400">
                  {(videoFile.size / (1024 * 1024)).toFixed(2)} MB Â· Click to change video
                </p>
              </div>
            ) : (
              <div className="space-y-3 py-4">
                <Upload className="w-8 h-8 mx-auto text-cyan-400" />
                <p className="text-sm font-medium text-white">Upload a road video for frame-by-frame pothole detection</p>
                <p className="text-xs text-slate-500">MP4, AVI, MOV, MKV, WEBM Â· Annotated H.264 video generated with OpenCV + FFmpeg</p>
              </div>
            )}
          </div>

          {error && (
            <div className="p-3 rounded-lg border border-rose-500/40 bg-rose-500/10 text-xs text-rose-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}

          <button
            onClick={handleProcess}
            disabled={!videoFile || loading}
            className="btn-cyber w-full py-3 font-semibold"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Processing Video Frames with YOLOv8n...
              </>
            ) : (
              <>
                <Film className="w-4 h-4" />
                PROCESS ROAD VIDEO
              </>
            )}
          </button>
        </div>

        <div className="space-y-4">
          <div className="panel p-4 space-y-4">
            <h3 className="text-sm font-semibold text-white">Video Processing Settings</h3>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">Confidence Threshold</span>
                <span className="font-mono text-cyan-300">{Math.round(confidence * 100)}%</span>
              </div>
              <input type="range" min={0.1} max={0.95} step={0.05} value={confidence} onChange={(e) => setConfidence(Number(e.target.value))} className="w-full accent-cyan-400" />
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">IoU Threshold</span>
                <span className="font-mono text-cyan-300">{Math.round(iou * 100)}%</span>
              </div>
              <input type="range" min={0.1} max={0.9} step={0.05} value={iou} onChange={(e) => setIou(Number(e.target.value))} className="w-full accent-cyan-400" />
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">Frame Stride (every Nth frame)</span>
                <span className="font-mono text-cyan-300">Every {frameStride} frame(s)</span>
              </div>
              <input type="range" min={1} max={10} step={1} value={frameStride} onChange={(e) => setFrameStride(Number(e.target.value))} className="w-full accent-cyan-400" />
              <p className="text-[11px] text-slate-500 mt-1">Higher stride speeds up CPU video processing while sampling the full clip.</p>
            </div>
          </div>

          <details className="panel p-4 group">
            <summary className="cursor-pointer text-sm font-medium text-white list-none flex items-center justify-between">
              <span>Location Tagging (Optional)</span>
              <span className="text-xs text-zinc-400 group-open:hidden">Expand</span>
            </summary>
            <div className="pt-3 mt-3 border-t border-white/[0.08]">
              <LocationPicker value={location} onChange={setLocation} />
            </div>
          </details>
        </div>
      </div>

      {result && (
        <section className="panel p-5 space-y-5 border-cyan-500/35">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#27272f] pb-4">
            <div>
              <div className="flex items-center gap-2.5">
                <h3 className="text-lg font-semibold text-white">Video Analysis Complete</h3>
                <SeverityBadge severity={result.severity} />
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                {result.video_processed_frames} sampled frames ({result.video_duration_s}s @ {result.video_fps} fps) Â·{' '}
                {result.video_frames_with_potholes} frames with potholes Â· Total boxes: {result.num_detections} Â·{' '}
                Processed in {((result.processing_time_ms || 0) / 1000).toFixed(1)}s
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {result.annotated_media_url && (
                <a href={mediaUrl(result.annotated_media_url)} download className="btn-cyber text-xs py-1.5 px-3">
                  <Download className="w-3.5 h-3.5" />
                  Download Video
                </a>
              )}
              <a href={reportDownloadUrl(result.id, 'html')} download className="btn-ghost text-xs py-1.5 px-3">
                <FileText className="w-3.5 h-3.5" />
                Report
              </a>
              <a href={reportDownloadUrl(result.id, 'csv')} download className="btn-ghost text-xs py-1.5 px-3">
                <FileSpreadsheet className="w-3.5 h-3.5" />
                CSV
              </a>
              <a href={reportDownloadUrl(result.id, 'json')} download className="btn-ghost text-xs py-1.5 px-3">
                <FileJson className="w-3.5 h-3.5" />
                JSON
              </a>
            </div>
          </div>

          <video
            src={mediaUrl(result.annotated_media_url)}
            controls
            className="w-full max-h-[480px] rounded-lg border border-cyan-500/35 bg-black"
          />

          {/* Detection timeline chart */}
          {result.video_timeline && result.video_timeline.length > 0 && (
            <div className="p-4 rounded-lg bg-[#16161d] border border-[#27272f]">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-300 mb-3">
                Pothole Detections Over Video Timeline
              </h4>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={result.video_timeline}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#27272f" />
                    <XAxis dataKey="timestamp_s" stroke="#64748b" fontSize={11} unit="s" />
                    <YAxis stroke="#64748b" fontSize={11} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{ background: '#111115', border: '1px solid #27272f', borderRadius: 8, fontSize: 12 }}
                    />
                    <Area type="monotone" dataKey="detections_count" name="Potholes" stroke="#22d3ee" fill="#22d3ee" fillOpacity={0.2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Keyframe snapshots */}
          {result.keyframes && result.keyframes.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2.5">
                Detected Keyframe Snapshots
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {result.keyframes.map((kf) => (
                  <div key={kf.frame_index} className="rounded-lg overflow-hidden border border-[#27272f] bg-[#09090b]">
                    <img src={mediaUrl(kf.image_url)} alt={`Keyframe ${kf.timestamp_s}s`} className="w-full h-40 object-cover" />
                    <div className="p-2.5 flex items-center justify-between text-xs">
                      <span className="font-mono text-slate-300">t = {kf.timestamp_s.toFixed(2)}s</span>
                      <span className="text-cyan-300">{kf.detections_count} box(es) Â· {(kf.max_confidence * 100).toFixed(0)}%</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
    </PageTransition>
  );
}
