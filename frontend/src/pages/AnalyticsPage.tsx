import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, BookOpen, Cpu } from 'lucide-react';
import { PageTransition } from '../components/ui/PageTransition';
import { Skeleton } from '../components/ui/Skeleton';
import { getAnalytics } from '../services/api';
import type { AnalyticsResponse } from '../types';

const SEV_COLORS: Record<string, string> = {
  high: '#f87171',
  medium: '#fbbf24',
  low: '#22d3ee',
  none: '#34d399',
};

type Tab = 'live' | 'model' | 'paper';

export default function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [tab, setTab] = useState<Tab>('live');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getAnalytics()
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load analytics.'));
  }, []);

  if (error) {
    return <div className="p-4 rounded-lg border border-rose-500/40 bg-rose-500/10 text-sm text-rose-300">{error}</div>;
  }
  if (!data) {
    return (
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <Skeleton className="h-72 w-full" />
        <Skeleton className="h-72 w-full" />
        <Skeleton className="h-72 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  const bp = data.base_paper_benchmarks;

  return (
    <PageTransition>
      <div className="space-y-6">
      {/* Tabs */}
      <div className="inline-flex flex-wrap rounded-lg border border-[#27272f] bg-[#111115] p-1 gap-1">
        <button
          onClick={() => setTab('live')}
          className={`px-3.5 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 ${
            tab === 'live' ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/35' : 'text-slate-400 hover:text-white'
          }`}
        >
          <Activity className="w-3.5 h-3.5" />
          Live System Telemetry
        </button>
        <button
          onClick={() => setTab('model')}
          className={`px-3.5 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 ${
            tab === 'model' ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/35' : 'text-slate-400 hover:text-white'
          }`}
        >
          <Cpu className="w-3.5 h-3.5" />
          Trained best.pt Curves (50 Epochs)
        </button>
        <button
          onClick={() => setTab('paper')}
          className={`px-3.5 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 ${
            tab === 'paper' ? 'bg-teal-500/20 text-cyan-300 border border-cyan-500/35' : 'text-slate-400 hover:text-white'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          Base Paper Reference (Guan et al., 2025)
        </button>
      </div>

      {tab === 'live' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          <div className="panel p-5">
            <h3 className="text-sm font-semibold text-white mb-4">Daily Scans &amp; Detected Potholes</h3>
            <div className="h-64">
              {data.timeline_daily.length === 0 ? (
                <p className="text-xs text-slate-500 pt-20 text-center">No detections logged yet.</p>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.timeline_daily}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#27272f" />
                    <XAxis dataKey="date" stroke="#64748b" fontSize={11} />
                    <YAxis stroke="#64748b" fontSize={11} allowDecimals={false} />
                    <Tooltip contentStyle={{ background: '#111115', border: '1px solid #27272f', borderRadius: 8 }} />
                    <Legend />
                    <Bar dataKey="scans" name="Scans" fill="#0d9488" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="potholes" name="Potholes" fill="#22d3ee" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          <div className="panel p-5">
            <h3 className="text-sm font-semibold text-white mb-4">Severity Distribution</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={data.severity_breakdown} dataKey="count" nameKey="name" cx="50%" cy="50%" outerRadius={85} innerRadius={48} paddingAngle={3}>
                    {data.severity_breakdown.map((entry) => (
                      <Cell key={entry.key} fill={SEV_COLORS[entry.key] || '#22d3ee'} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ background: '#111115', border: '1px solid #27272f', borderRadius: 8 }} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="panel p-5">
            <h3 className="text-sm font-semibold text-white mb-4">Bounding-Box Confidence Distribution</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.confidence_histogram}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#27272f" />
                  <XAxis dataKey="range" stroke="#64748b" fontSize={11} />
                  <YAxis stroke="#64748b" fontSize={11} allowDecimals={false} />
                  <Tooltip contentStyle={{ background: '#111115', border: '1px solid #27272f', borderRadius: 8 }} />
                  <Bar dataKey="count" name="Detections" fill="#22d3ee" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="panel p-5">
            <h3 className="text-sm font-semibold text-white mb-4">Average Processing Latency by Source (ms)</h3>
            <div className="h-64">
              {data.latency_by_source.length === 0 ? (
                <p className="text-xs text-slate-500 pt-20 text-center">No latency telemetry recorded yet.</p>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.latency_by_source}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#27272f" />
                    <XAxis dataKey="source" stroke="#64748b" fontSize={11} />
                    <YAxis stroke="#64748b" fontSize={11} />
                    <Tooltip contentStyle={{ background: '#111115', border: '1px solid #27272f', borderRadius: 8 }} />
                    <Bar dataKey="avg_ms" name="Avg Latency (ms)" fill="#0d9488" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'model' && (
        <div className="space-y-5">
          <div className="p-3.5 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-xs text-cyan-200">
            These training/validation curves are extracted <strong>directly from your active <span className="font-mono">best.pt</span> checkpoint</strong> (`train_results`, 50 epochs, YOLOv8n).
          </div>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            <div className="panel p-5">
              <h3 className="text-sm font-semibold text-white mb-4">Validation Metrics Across Epochs</h3>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.model_training_curve}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#27272f" />
                    <XAxis dataKey="epoch" stroke="#64748b" fontSize={11} />
                    <YAxis stroke="#64748b" fontSize={11} domain={[0, 1]} />
                    <Tooltip contentStyle={{ background: '#111115', border: '1px solid #27272f', borderRadius: 8 }} />
                    <Legend />
                    <Line type="monotone" dataKey="mAP50" name="mAP@50" stroke="#22d3ee" dot={false} strokeWidth={2} />
                    <Line type="monotone" dataKey="mAP50_95" name="mAP@50-95" stroke="#0d9488" dot={false} strokeWidth={2} />
                    <Line type="monotone" dataKey="precision" name="Precision" stroke="#34d399" dot={false} strokeWidth={1.8} />
                    <Line type="monotone" dataKey="recall" name="Recall" stroke="#fbbf24" dot={false} strokeWidth={1.8} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="panel p-5">
              <h3 className="text-sm font-semibold text-white mb-4">Training &amp; Validation Box Loss</h3>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.model_training_curve}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#27272f" />
                    <XAxis dataKey="epoch" stroke="#64748b" fontSize={11} />
                    <YAxis stroke="#64748b" fontSize={11} />
                    <Tooltip contentStyle={{ background: '#111115', border: '1px solid #27272f', borderRadius: 8 }} />
                    <Legend />
                    <Line type="monotone" dataKey="train_box_loss" name="Train Box Loss" stroke="#22d3ee" dot={false} strokeWidth={2} />
                    <Line type="monotone" dataKey="val_box_loss" name="Val Box Loss" stroke="#f87171" dot={false} strokeWidth={2} />
                    <Line type="monotone" dataKey="val_cls_loss" name="Val Cls Loss" stroke="#fbbf24" dot={false} strokeWidth={1.6} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'paper' && (
        <div className="space-y-5">
          <div className="p-4 rounded-lg bg-[#16161d] border border-[#27272f] text-xs text-slate-300 space-y-1.5">
            <p className="text-cyan-300 font-semibold">{bp.note}</p>
            <p className="text-slate-400">Source: {bp.citation}</p>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            <div className="panel p-5">
              <h3 className="text-sm font-semibold text-white mb-4">Reported Condition Recognition Accuracy (%)</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={bp.condition_recognition_models}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#27272f" />
                    <XAxis dataKey="model" stroke="#64748b" fontSize={11} />
                    <YAxis stroke="#64748b" fontSize={11} domain={[80, 100]} />
                    <Tooltip contentStyle={{ background: '#111115', border: '1px solid #27272f', borderRadius: 8 }} />
                    <Bar dataKey="accuracy" name="Accuracy (%)" fill="#22d3ee" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="panel p-5">
              <h3 className="text-sm font-semibold text-white mb-4">Reported Detection AP@0.5 (%) â€” Table 10</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={bp.detection_models}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#27272f" />
                    <XAxis dataKey="model" stroke="#64748b" fontSize={11} />
                    <YAxis stroke="#64748b" fontSize={11} domain={[0, 100]} />
                    <Tooltip contentStyle={{ background: '#111115', border: '1px solid #27272f', borderRadius: 8 }} />
                    <Bar dataKey="ap50" name="AP0.5 (%)" fill="#0d9488" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="panel p-5 xl:col-span-2">
              <h3 className="text-sm font-semibold text-white mb-4">Reported Binocular Stereo Ranging Relative Error (%) â€” Table 12</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={bp.stereo_ranging_error}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#27272f" />
                    <XAxis dataKey="distance_m" stroke="#64748b" fontSize={11} unit=" m" />
                    <YAxis stroke="#64748b" fontSize={11} unit="%" />
                    <Tooltip contentStyle={{ background: '#111115', border: '1px solid #27272f', borderRadius: 8 }} />
                    <Bar dataKey="relative_error_pct" name="Relative Error (%)" fill="#fbbf24" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
    </PageTransition>
  );
}
