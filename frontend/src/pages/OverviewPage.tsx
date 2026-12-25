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
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import { DetectionModal } from '../components/DetectionModal';
import { MetricCard } from '../components/MetricCard';
import { SeverityBadge } from '../components/SeverityBadge';
import { PageTransition } from '../components/ui/PageTransition';
import { getAnalytics, getDetection, getModelInfo, listDetections, mediaUrl } from '../services/api';
import type { AnalyticsResponse, DetectionRecord, ModelInfoResponse } from '../types';

export default function OverviewPage() {
  const [analytics, setAnalytics] = useState<AnalyticsResponse | null>(null);
  const [modelInfo, setModelInfo] = useState<ModelInfoResponse | null>(null);
  const [recent, setRecent] = useState<DetectionRecord[]>([]);
  const [selected, setSelected] = useState<DetectionRecord | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = () => {
    Promise.all([getAnalytics(), getModelInfo(), listDetections({ limit: 6 })])
      .then(([a, m, d]) => {
        setAnalytics(a);
        setModelInfo(m);
        setRecent(d.items);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Unable to reach backend API.');
      });
  };

  useEffect(() => {
    loadData();
  }, []);

  const summary = analytics?.summary;
  const metrics = modelInfo?.training_metrics || {};

  const openDetail = async (id: string) => {
    try {
      const detail = await getDetection(id);
      setSelected(detail);
    } catch {
      // ignore
    }
  };

  return (
    <PageTransition>
      <div className="space-y-8">
        {/* Clean Action Header */}
        <section className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-2xl font-semibold text-white tracking-tight">
              Road Monitoring Workspace
            </h2>
            <p className="text-sm text-zinc-400 mt-1">
              Upload road imagery, process dashcam video, or start live detection.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link to="/analyze/image" className="btn-cyber">
              <ImageIcon className="w-4 h-4" />
              Analyze Image
            </Link>
            <Link to="/analyze/video" className="btn-ghost">
              <Film className="w-4 h-4" />
              Video
            </Link>
            <Link to="/live" className="btn-ghost">
              <Camera className="w-4 h-4" />
              Live Camera
            </Link>
          </div>
        </section>

        {error && (
          <div className="p-4 rounded-xl border border-rose-500/35 bg-rose-500/10 text-sm text-rose-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* 4 Clean KPIs */}
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <MetricCard
            label="Total Scans"
            value={summary?.total_scans ?? 0}
            sublabel={`${summary?.positive_scans ?? 0} with potholes`}
            icon={Activity}
            accent="cyan"
          />
          <MetricCard
            label="Potholes Detected"
            value={summary?.total_potholes_detected ?? 0}
            sublabel={`${summary?.detection_rate_pct ?? 0}% detection rate`}
            icon={AlertTriangle}
            accent="rose"
          />
          <MetricCard
            label="Average Confidence"
            value={summary?.avg_confidence != null ? `${(summary.avg_confidence * 100).toFixed(1)}%` : '—'}
            sublabel={summary?.avg_image_latency_ms != null ? `${summary.avg_image_latency_ms} ms avg` : 'No scans yet'}
            icon={ShieldCheck}
            accent="emerald"
          />
          <MetricCard
            label="Mapped Locations"
            value={summary?.geolocated_records ?? 0}
            sublabel="Visible on Road Map"
            icon={MapPin}
            accent="teal"
          />
        </section>

        {/* Recent Detections + Compact Model Card */}
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <section className="panel xl:col-span-2 overflow-hidden">
            <div className="panel-header">
              <h3 className="text-sm font-semibold text-white">Recent Detections</h3>
              <Link to="/history" className="text-xs text-indigo-400 hover:text-indigo-300 inline-flex items-center gap-1">
                View all <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            {recent.length === 0 ? (
              <div className="p-12 text-center text-sm text-zinc-400 space-y-3">
                <p>No detections yet. Upload an image or video to run your first analysis.</p>
                <Link to="/analyze/image" className="btn-cyber text-xs">
                  Run First Detection
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {recent.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => openDetail(r.id)}
                    className="w-full text-left p-3.5 flex items-center gap-3.5 hover:bg-white/[0.03] transition-colors"
                  >
                    {r.source_type === 'video' ? (
                      <div className="w-14 h-10 rounded-lg border border-white/[0.08] bg-[#09090b] flex items-center justify-center shrink-0">
                        <Film className="w-4 h-4 text-indigo-400" />
                      </div>
                    ) : (
                      <img
                        src={mediaUrl(r.annotated_media_url || r.original_media_url)}
                        alt={r.original_filename}
                        className="w-14 h-10 rounded-lg object-cover border border-white/[0.08] shrink-0 bg-black"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-white truncate">{r.original_filename}</p>
                      <p className="text-xs text-zinc-400 mt-0.5">
                        {r.num_detections} pothole{r.num_detections === 1 ? '' : 's'} ·{' '}
                        {new Date(r.created_at).toLocaleString()}
                      </p>
                    </div>
                    <SeverityBadge severity={r.severity} />
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="panel p-5 space-y-4 h-fit">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Cpu className="w-4 h-4 text-indigo-400" />
                <h3 className="text-sm font-semibold text-white">Active Model</h3>
              </div>
              <span className="text-xs font-mono text-emerald-400">
                {modelInfo?.available ? 'Loaded' : 'Unavailable'}
              </span>
            </div>
            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between py-1.5 border-b border-white/[0.06]">
                <span className="text-zinc-400">Model</span>
                <span className="font-mono text-zinc-200">{modelInfo?.architecture || 'YOLOv8n'} ({modelInfo?.model_filename || 'best.pt'})</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-white/[0.06]">
                <span className="text-zinc-400">Val mAP@50</span>
                <span className="font-mono text-indigo-300">
                  {metrics['metrics/mAP50(B)'] != null ? `${(metrics['metrics/mAP50(B)'] * 100).toFixed(1)}%` : '—'}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-white/[0.06]">
                <span className="text-zinc-400">Precision / Recall</span>
                <span className="font-mono text-zinc-200">
                  {metrics['metrics/precision(B)'] != null ? `${(metrics['metrics/precision(B)'] * 100).toFixed(1)}%` : '—'} /{' '}
                  {metrics['metrics/recall(B)'] != null ? `${(metrics['metrics/recall(B)'] * 100).toFixed(1)}%` : '—'}
                </span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-zinc-400">Target Class</span>
                <span className="font-mono text-zinc-200">
                  {modelInfo ? Object.values(modelInfo.class_names).join(', ') : 'pothole'}
                </span>
              </div>
            </div>
            <Link to="/analytics" className="btn-ghost w-full text-xs">
              View Training &amp; Analytics
            </Link>
          </section>
        </div>

        {selected && (
          <DetectionModal
            record={selected}
            onClose={() => setSelected(null)}
            onUpdated={() => {
              loadData();
              setSelected(null);
            }}
          />
        )}
      </div>
    </PageTransition>
  );
}
