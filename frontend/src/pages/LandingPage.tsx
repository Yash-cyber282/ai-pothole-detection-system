import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowRight,
  BarChart3,
  Camera,
  CheckCircle2,
  Cpu,
  FileText,
  Film,
  Image as ImageIcon,
  Layers,
  MapPin,
  ScanLine,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { DepthSwarmCanvas, type SwarmPreset } from '../components/ui/DepthSwarmCanvas';
import { KineticText } from '../components/ui/KineticText';
import { CursorAura } from '../components/ui/CursorAura';
import { SpotlightCard } from '../components/ui/SpotlightCard';
import { getHealth, getModelInfo } from '../services/api';
import type { HealthResponse, ModelInfoResponse } from '../types';

const FEATURES = [
  {
    icon: ImageIcon,
    title: 'Single-Image YOLOv8n Inference',
    desc: 'Upload JPG, PNG, WEBP, or BMP road imagery for real-time bounding-box localization, confidence scoring, and EXIF GPS extraction.',
    to: '/analyze/image',
  },
  {
    icon: Layers,
    title: 'Binocular Stereo Ranging',
    desc: 'Rectified Left/Right camera pairs compute StereoSGBM disparity & depth maps with Z = b·f / d distance triangulation.',
    to: '/analyze/image',
  },
  {
    icon: Film,
    title: 'Video Stream Pipeline',
    desc: 'Frame-by-frame detection with configurable stride, FFmpeg H.264 output, temporal timeline charts, and keyframe snapshots.',
    to: '/analyze/video',
  },
  {
    icon: Camera,
    title: 'Live Webcam Detection',
    desc: 'Stream browser camera frames directly to FastAPI with live bounding-box overlays and one-click snapshot persistence.',
    to: '/live',
  },
  {
    icon: MapPin,
    title: 'Interactive Road Damage Map',
    desc: 'Leaflet + OpenStreetMap geospatial view plotting EXIF, browser GPS, or manually tagged detections by severity.',
    to: '/map',
  },
  {
    icon: FileText,
    title: 'Analytics & Audit Reports',
    desc: 'Live database telemetry, genuine 50-epoch training curves from best.pt, and one-click HTML, CSV, and JSON exports.',
    to: '/analytics',
  },
];

const PIPELINE = [
  { step: '01', title: 'Ingest Media', desc: 'Single photo, stereo pair, video clip, or live webcam feed.' },
  { step: '02', title: 'YOLOv8n Detection', desc: 'Trained best.pt localizes pothole regions & confidence.' },
  { step: '03', title: 'Depth & Severity', desc: '2D geometric heuristic or StereoSGBM depth-assisted grading.' },
  { step: '04', title: 'Map & Export', desc: 'Persist to SQLite/PostgreSQL, plot GPS pins, export reports.' },
];

export default function LandingPage() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [modelInfo, setModelInfo] = useState<ModelInfoResponse | null>(null);
  const [swarmPreset, setSwarmPreset] = useState<SwarmPreset>('gather');

  useEffect(() => {
    getHealth().then(setHealth).catch(() => null);
    getModelInfo().then(setModelInfo).catch(() => null);
  }, []);

  const metrics = modelInfo?.training_metrics || {};
  const map50 = metrics['metrics/mAP50(B)'];
  const precision = metrics['metrics/precision(B)'];

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-50 selection:bg-indigo-500/30">
      <CursorAura />
      {/* Ambient backdrop */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/4 h-[520px] w-[520px] rounded-full bg-indigo-500/15 blur-[130px]" />
        <div className="absolute top-1/3 right-1/6 h-[420px] w-[420px] rounded-full bg-violet-600/12 blur-[130px]" />
      </div>

      {/* Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#09090b]/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-indigo-400/40 bg-gradient-to-br from-indigo-600/35 to-violet-500/20">
              <ScanLine className="h-5 w-5 text-indigo-300" />
            </div>
            <div>
              <span className="text-sm font-semibold tracking-wide text-white">
                RoadGuard <span className="text-indigo-400">AI</span>
              </span>
              <p className="text-[10px] uppercase tracking-[0.14em] text-zinc-400">
                Pothole Intelligence
              </p>
            </div>
          </Link>

          <nav className="hidden items-center gap-6 text-xs font-medium text-zinc-300 md:flex">
            <a href="#features" className="hover:text-indigo-300 transition-colors">Capabilities</a>
            <a href="#pipeline" className="hover:text-indigo-300 transition-colors">Pipeline</a>
            <Link to="/analytics" className="hover:text-indigo-300 transition-colors">Model &amp; Paper</Link>
            <Link to="/map" className="hover:text-indigo-300 transition-colors">Damage Map</Link>
          </nav>

          <div className="flex items-center gap-3">
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-[#14141a] px-2.5 py-1 text-[11px] text-zinc-300">
              <span className={`h-1.5 w-1.5 rounded-full ${health?.model_loaded ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
              {health?.model_loaded ? 'best.pt Online' : 'Local / API'}
            </span>
            <Link to="/dashboard" className="btn-cyber text-xs py-2 px-3.5">
              Open Dashboard
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative z-10 mx-auto max-w-7xl px-4 pb-20 pt-16 sm:px-6 lg:px-8 lg:pt-24">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-6 lg:col-span-7"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-400/30 bg-indigo-500/10 px-3 py-1 text-[11px] font-medium uppercase tracking-wider text-indigo-300">
              <Sparkles className="h-3.5 w-3.5" />
              AI-Powered Road Infrastructure Intelligence
            </div>

            <h1 className="text-4xl font-bold tracking-tight text-white sm:text-5xl lg:text-6xl leading-[1.08]">
              <KineticText text="Intelligent Pothole Detection &" />
              <span className="bg-gradient-to-r from-indigo-300 via-violet-300 to-sky-300 bg-clip-text text-transparent">
                Road Safety Monitoring
              </span>
            </h1>

            <p className="max-w-2xl text-base leading-relaxed text-zinc-300 sm:text-lg">
              Production computer-vision platform powered by our trained{' '}
              <span className="font-mono text-indigo-300">YOLOv8n (best.pt)</span> detector, binocular{' '}
              <span className="text-white font-medium">StereoSGBM</span> depth ranging, video stream
              analytics, and geospatial Leaflet mapping.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link to="/analyze/image" className="btn-cyber px-5 py-3 text-sm font-semibold">
                <ImageIcon className="h-4 w-4" />
                Analyze Road Image
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/live" className="btn-ghost px-5 py-3 text-sm">
                <Camera className="h-4 w-4 text-cyan-400" />
                Live Webcam Feed
              </Link>
              <Link to="/dashboard" className="btn-ghost px-5 py-3 text-sm">
                <BarChart3 className="h-4 w-4 text-teal-400" />
                Dashboard
              </Link>
            </div>
          </motion.div>

          {/* Animated HUD Card */}
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-5"
          >
            <SpotlightCard className="p-5 shadow-2xl shadow-indigo-950/30">
              <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
                <div className="flex items-center gap-2 text-xs font-mono text-indigo-300">
                  <Cpu className="h-4 w-4" />
                  ACTIVE CHECKPOINT // best.pt
                </div>
                <span className="inline-flex items-center gap-1.5 text-[11px] text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Verified
                </span>
              </div>

              {/* Interactive Depth-Swarm Point Cloud Visualizer (GetLayers-inspired) */}
              <div className="my-4 space-y-2.5">
                <DepthSwarmCanvas preset={swarmPreset} />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                    Preset Mode
                  </span>
                  <div className="inline-flex rounded-full border border-white/[0.1] bg-[#09090b] p-0.5">
                    {(['gather', 'scanner', 'blueprint'] as SwarmPreset[]).map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setSwarmPreset(p)}
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-mono uppercase transition-colors ${
                          swarmPreset === p
                            ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-400/40'
                            : 'text-zinc-400 hover:text-white border border-transparent'
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-lg border border-[#1a323b] bg-[#050d11] p-3">
                  <p className="text-[10px] uppercase tracking-wider text-slate-400">Architecture</p>
                  <p className="mt-1 font-mono font-semibold text-white">
                    {modelInfo?.architecture || 'YOLOV8N'}
                  </p>
                </div>
                <div className="rounded-lg border border-[#1a323b] bg-[#050d11] p-3">
                  <p className="text-[10px] uppercase tracking-wider text-slate-400">Parameters</p>
                  <p className="mt-1 font-mono font-semibold text-white">
                    {modelInfo?.parameter_count ? `${(modelInfo.parameter_count / 1e6).toFixed(2)}M` : '3.14M'}
                  </p>
                </div>
                <div className="rounded-lg border border-[#1a323b] bg-[#050d11] p-3">
                  <p className="text-[10px] uppercase tracking-wider text-slate-400">Val mAP@50</p>
                  <p className="mt-1 font-mono font-semibold text-cyan-300">
                    {map50 != null ? `${(map50 * 100).toFixed(1)}%` : '90.8%'}
                  </p>
                </div>
                <div className="rounded-lg border border-[#1a323b] bg-[#050d11] p-3">
                  <p className="text-[10px] uppercase tracking-wider text-slate-400">Val Precision</p>
                  <p className="mt-1 font-mono font-semibold text-emerald-300">
                    {precision != null ? `${(precision * 100).toFixed(1)}%` : '90.0%'}
                  </p>
                </div>
              </div>
            </SpotlightCard>
          </motion.div>
        </div>
      </section>

      {/* Feature Grid */}
      <section id="features" className="relative z-10 mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 border-t border-[#1a323b]/70">
        <div className="mb-10 max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-widest text-cyan-400">Core Capabilities</p>
          <h2 className="mt-2 text-2xl font-bold text-white sm:text-3xl">
            Every workflow backed by real inference
          </h2>
          <p className="mt-2 text-sm text-slate-400">
            Built directly around your trained YOLO checkpoint, OpenCV stereo/video pipelines, and persistent SQLAlchemy storage.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f, idx) => {
            const Icon = f.icon;
            return (
              <motion.div
                key={f.title}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.35, delay: idx * 0.05 }}
              >
                <Link to={f.to} className="block h-full">
                  <SpotlightCard className="h-full p-5 group">
                    <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-cyan-500/30 bg-cyan-500/10 text-cyan-300 group-hover:scale-105 transition-transform">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="text-base font-semibold text-white group-hover:text-cyan-300 transition-colors">
                      {f.title}
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed text-slate-400">{f.desc}</p>
                  </SpotlightCard>
                </Link>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* Pipeline Section */}
      <section id="pipeline" className="relative z-10 mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 border-t border-[#1a323b]/70">
        <div className="mb-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-teal-400">Architecture</p>
            <h2 className="mt-2 text-2xl font-bold text-white sm:text-3xl">
              From Road Frame to Safety Report
            </h2>
          </div>
          <Link to="/dashboard" className="text-xs font-medium text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-1">
            Explore live telemetry <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PIPELINE.map((p, idx) => (
            <motion.div
              key={p.step}
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.35, delay: idx * 0.06 }}
              className="rounded-xl border border-[#1a323b] bg-[#071014] p-5"
            >
              <span className="font-mono text-xs text-cyan-400">{p.step}</span>
              <h3 className="mt-2 text-sm font-semibold text-white">{p.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{p.desc}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="relative z-10 border-t border-white/[0.08] bg-[#09090b] py-8">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 text-xs text-zinc-400 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-indigo-400" />
            <span>
              <strong className="text-zinc-200">RoadGuard AI</strong> · Intelligent Pothole Detection &amp; Road Safety Monitoring
            </span>
          </div>
          <p className="text-[11px] text-zinc-500">
            Base Paper: Guan et al. (2025), DOI: 10.1016/j.jtte.2024.08.001
          </p>
        </div>
      </footer>
    </div>
  );
}
