import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Camera,
  Cpu,
  Film,
  Image as ImageIcon,
  Layers,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import { PageTransition } from '../components/ui/PageTransition';
import { MetricCard } from '../components/MetricCard';
import { SeverityBadge } from '../components/SeverityBadge';
import { getAnalytics, getModelInfo, listDetections, mediaUrl } from '../services/api';
import type { AnalyticsResponse, DetectionRecord, ModelInfoResponse } from '../types';

const PIPELINE_STEPS = [
  { num: '01', title: 'Media / Stereo Input', desc: 'Upload image, binocular left/right pair, video stream, or live webcam feed.' },
  { num: '02', title: 'YOLOv8n Detection', desc: 'Real trained best.pt localizes pothole bounding boxes & confidence scores.' },
  { num: '03', title: 'Stereo Ranging (Optional)', desc: 'StereoSGBM disparity + hole filling computes depth maps & Z = b·f / d distance.' },
  { num: '04', title: 'Severity & Safety Log', desc: '2D heuristic or depth-assisted severity, EXIF GPS mapping, and downloadable reports.' },
];

export default function OverviewPage() {
  const [analytics, setAnalytics] = useState<AnalyticsResponse | null>(null);
  const [modelInfo, setModelInfo] = useState<ModelInfoResponse | null>(null);
  const [recent, setRecent] = useState<DetectionRecord[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([getAnalytics(), getModelInfo(), listDetections({ limit: 5 })])
      .then(([a, m, d]) => {
        if (!active) return;
        setAnalytics(a);
        setModelInfo(m);
        setRecent(d.items);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to reach backend API.');
      });
    return () => {
      active = false;
    };
  }, []);

  const summary = analytics?.summary;
  const metrics = modelInfo?.training_metrics || {};

  return (
    <PageTransition>
      <div className="space-y-6">
      {/* Hero Banner */}
      <section className="panel p-6 sm:p-7 relative overflow-hidden bg-gradient-to-br from-[#16152a] via-[#111117] to-[#0b0b0f]">
        <div className="absolute right-0 top-0 w-96 h-96 bg-indigo-500/15 blur-3xl rounded-full pointer-events-none" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="max-w-2xl space-y-3">
            <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded border border-indigo-400/35 bg-indigo-500/10 text-[11px] font-medium tracking-wider uppercase text-indigo-300">
              AI-Powered Road Intelligence
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
              AI-Based Pothole Detection &amp; Road Safety Monitoring System
            </h2>
            <p className="text-sm text-zinc-300 leading-relaxed">
              Operational command center powered by our trained <span className="font-mono text-indigo-300">best.pt</span>{' '}
              ({modelInfo?.architecture || 'YOLOv8n'}) detector with multi-source ingestion (Image, Stereo Pair, Video, Live Webcam),
              optional binocular depth ranging, severity scoring, GPS mapping, and downloadable reports.
            </p>
            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <Link to="/analyze/image" className="btn-cyber">
                <ImageIcon className="w-4 h-4" />
                Analyze Image / Stereo
              </Link>
              <Link to="/live" className="btn-ghost">
                <Camera className="w-4 h-4" />
                Live Webcam
              </Link>
              <Link to="/analyze/video" className="btn-ghost">
                <Film className="w-4 h-4" />
                Analyze Video
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 shrink-0 lg:w-72">
            <div className="p-3.5 rounded-lg bg-[#0d0d12]/90 border border-white/[0.08]">
              <p className="text-[10px] uppercase tracking-wider text-zinc-400">mAP@50 (best.pt)</p>
              <p className="text-xl font-semibold text-indigo-300 mt-1 tabular-nums">
                {metrics['metrics/mAP50(B)'] != null ? `${(metrics['metrics/mAP50(B)'] * 100).toFixed(1)}%` : '—'}
              </p>
            </div>
            <div className="p-3.5 rounded-lg bg-[#0d0d12]/90 border border-white/[0.08]">
              <p className="text-[10px] uppercase tracking-wider text-zinc-400">Precision (best.pt)</p>
              <p className="text-xl font-semibold text-emerald-300 mt-1 tabular-nums">
                {metrics['metrics/precision(B)'] != null ? `${(metrics['metrics/precision(B)'] * 100).toFixed(1)}%` : '—'}
              </p>
            </div>
            <div className="p-3.5 rounded-lg bg-[#0d0d12]/90 border border-white/[0.08]">
              <p className="text-[10px] uppercase tracking-wider text-zinc-400">Recall (best.pt)</p>
              <p className="text-xl font-semibold text-sky-300 mt-1 tabular-nums">
                {metrics['metrics/recall(B)'] != null ? `${(metrics['metrics/recall(B)'] * 100).toFixed(1)}%` : '—'}
              </p>
            </div>
            <div className="p-3.5 rounded-lg bg-[#0d0d12]/90 border border-white/[0.08]">
              <p className="text-[10px] uppercase tracking-wider text-zinc-400">Params</p>
              <p className="text-xl font-semibold text-white mt-1 tabular-nums">
                {modelInfo?.parameter_count ? `${(modelInfo.parameter_count / 1e6).toFixed(2)}M` : '—'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {error && (
        <div className="p-4 rounded-lg border border-rose-500/40 bg-rose-500/10 text-sm text-rose-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>Backend connection error: {error}</span>
        </div>
      )}

      {/* Live DB KPIs */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <MetricCard
          label="Total Analyses"
          value={summary?.total_scans ?? 0}
          sublabel={`${summary?.positive_scans ?? 0} positive · ${summary?.negative_scans ?? 0} clear`}
          icon={Activity}
          accent="cyan"
        />
        <MetricCard
          label="Potholes Detected"
          value={summary?.total_potholes_detected ?? 0}
          sublabel={`Detection rate: ${summary?.detection_rate_pct ?? 0}%`}
          icon={AlertTriangle}
          accent="rose"
        />
        <MetricCard
          label="Average Confidence"
          value={summary?.avg_confidence != null ? `${(summary.avg_confidence * 100).toFixed(1)}%` : '—'}
          sublabel={summary?.avg_image_latency_ms != null ? `Avg latency: ${summary.avg_image_latency_ms} ms` : 'No image scans yet'}
          icon={ShieldCheck}
          accent="emerald"
        />
        <MetricCard
          label="Geolocated Records"
          value={summary?.geolocated_records ?? 0}
          sublabel="Plotted on Road Damage Map"
          icon={MapPin}
          accent="teal"
        />
      </section>

      {/* Architecture pipeline aligned with base paper + extension */}
      <section className="panel">
        <div className="panel-header">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-cyan-400" />
            <h3 className="text-sm font-semibold text-white">End-to-End Detection Pipeline</h3>
          </div>
          <span className="text-[11px] text-slate-400">
            Aligned with Guan et al. (2025) &amp; Depth-Assisted Severity Pipeline
          </span>
        </div>
        <div className="p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {PIPELINE_STEPS.map((s) => (
            <div key={s.num} className="p-4 rounded-lg bg-[#16161d] border border-white/[0.08] space-y-2">
              <span className="text-xs font-mono text-indigo-400">{s.num}</span>
              <h4 className="text-sm font-semibold text-white">{s.title}</h4>
              <p className="text-xs text-zinc-400 leading-relaxed">{s.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Recent detections + Academic Context */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <section className="panel xl:col-span-2">
          <div className="panel-header">
            <h3 className="text-sm font-semibold text-white">Recent Detections</h3>
            <Link to="/history" className="text-xs text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-1">
              View all <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {recent.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-400 space-y-3">
              <p>No detections recorded yet. Upload an image, video, or capture a webcam snapshot to begin.</p>
              <Link to="/analyze/image" className="btn-cyber text-xs">
                Run First Detection
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-[#1a323b]">
              {recent.map((r) => (
                <div key={r.id} className="p-3.5 flex items-center gap-3.5 hover:bg-[#0b161b]/70 transition-colors">
                  {r.source_type === 'video' ? (
                    <div className="w-16 h-12 rounded border border-[#1a323b] bg-[#04090b] flex items-center justify-center shrink-0">
                      <Film className="w-5 h-5 text-cyan-400" />
                    </div>
                  ) : (
                    <img
                      src={mediaUrl(r.annotated_media_url || r.original_media_url)}
                      alt={r.original_filename}
                      className="w-16 h-12 rounded object-cover border border-[#1a323b] shrink-0 bg-black"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-white truncate">{r.original_filename}</p>
                    <p className="text-xs text-slate-400">
                      {r.source_type.toUpperCase()} · {r.num_detections} detection(s) ·{' '}
                      {new Date(r.created_at).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <SeverityBadge severity={r.severity} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="panel p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-cyan-400" />
            <h3 className="text-sm font-semibold text-white">Model &amp; Base Paper</h3>
          </div>
          <div className="space-y-2 text-xs text-slate-300">
            <div className="flex justify-between py-1.5 border-b border-[#1a323b]">
              <span className="text-slate-400">Active Weights</span>
              <span className="font-mono text-cyan-300">{modelInfo?.model_filename || 'best.pt'}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-[#1a323b]">
              <span className="text-slate-400">Classes</span>
              <span className="font-mono">{modelInfo ? Object.values(modelInfo.class_names).join(', ') : 'pothole'}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-[#1a323b]">
              <span className="text-slate-400">Input Size</span>
              <span className="font-mono">{modelInfo?.input_size || 640}×{modelInfo?.input_size || 640}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-[#1a323b]">
              <span className="text-slate-400">Trained Epochs</span>
              <span className="font-mono">{String(modelInfo?.training_args?.epochs ?? 50)}</span>
            </div>
          </div>
          <div className="p-3 rounded-lg bg-[#0b161b] border border-[#1a323b] text-[11px] text-slate-400 leading-relaxed">
            <p className="text-slate-200 font-medium mb-1">Base Paper Reference</p>
            Guan et al. (2025), <em>Pavement pothole detection system based on deep learning and binocular vision</em>,
            J. Traffic Transp. Eng. (Engl. Ed.) 12(4): 1100–1123. DOI: 10.1016/j.jtte.2024.08.001.
            <Link to="/analytics" className="block text-cyan-400 hover:text-cyan-300 mt-2">
              Compare training metrics &amp; benchmarks →
            </Link>
          </div>
        </section>
      </div>
    </div>
    </PageTransition>
  );
}
