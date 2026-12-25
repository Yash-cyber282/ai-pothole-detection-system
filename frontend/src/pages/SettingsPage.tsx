import React, { useEffect, useState } from 'react';
import { CheckCircle2, Cpu, Save, Server } from 'lucide-react';
import { PageTransition } from '../components/ui/PageTransition';
import { getHealth, getModelInfo, getSettings, updateSettings } from '../services/api';
import type { HealthResponse, ModelInfoResponse, SettingsPayload } from '../types';

export default function SettingsPage() {
  const [settings, setSettings] = useState<SettingsPayload | null>(null);
  const [modelInfo, setModelInfo] = useState<ModelInfoResponse | null>(null);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([getSettings(), getModelInfo(), getHealth()])
      .then(([s, m, h]) => {
        setSettings(s);
        setModelInfo(m);
        setHealth(h);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load settings.'));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    setSavedMsg(null);
    setError(null);
    try {
      const updated = await updateSettings(settings);
      setSettings(updated);
      setSavedMsg('Settings persisted to database.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageTransition>
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
      <form onSubmit={handleSave} className="panel p-5 xl:col-span-2 space-y-5">
        <h2 className="text-sm font-semibold text-white">Detection &amp; Stereo Camera Defaults</h2>

        {error && <div className="p-3 rounded bg-rose-500/10 border border-rose-500/35 text-xs text-rose-300">{error}</div>}
        {savedMsg && (
          <div className="p-3 rounded bg-emerald-500/10 border border-emerald-500/35 text-xs text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            {savedMsg}
          </div>
        )}

        {settings ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <label className="space-y-1.5">
              <span className="text-slate-300">Default Confidence Threshold</span>
              <input
                type="number"
                step="0.05"
                min="0.05"
                max="0.95"
                value={settings.default_confidence_threshold}
                onChange={(e) => setSettings({ ...settings, default_confidence_threshold: Number(e.target.value) })}
                className="input-dark w-full"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-slate-300">Default IoU (NMS) Threshold</span>
              <input
                type="number"
                step="0.05"
                min="0.10"
                max="0.95"
                value={settings.default_iou_threshold}
                onChange={(e) => setSettings({ ...settings, default_iou_threshold: Number(e.target.value) })}
                className="input-dark w-full"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-slate-300">Default Video Frame Stride</span>
              <input
                type="number"
                min="1"
                max="30"
                value={settings.default_video_stride}
                onChange={(e) => setSettings({ ...settings, default_video_stride: Number(e.target.value) })}
                className="input-dark w-full"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-slate-300">Stereo Baseline b (cm) â€” Sony IMX307: 23.5</span>
              <input
                type="number"
                step="0.1"
                value={settings.stereo_baseline_cm}
                onChange={(e) => setSettings({ ...settings, stereo_baseline_cm: Number(e.target.value) })}
                className="input-dark w-full"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-slate-300">Stereo Focal Length f (mm)</span>
              <input
                type="number"
                step="0.1"
                value={settings.stereo_focal_length_mm}
                onChange={(e) => setSettings({ ...settings, stereo_focal_length_mm: Number(e.target.value) })}
                className="input-dark w-full"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-slate-300">Sensor Width (mm)</span>
              <input
                type="number"
                step="0.01"
                value={settings.stereo_sensor_width_mm}
                onChange={(e) => setSettings({ ...settings, stereo_sensor_width_mm: Number(e.target.value) })}
                className="input-dark w-full"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-slate-300">Camera Mounting Height (m)</span>
              <input
                type="number"
                step="0.1"
                value={settings.stereo_camera_height_m}
                onChange={(e) => setSettings({ ...settings, stereo_camera_height_m: Number(e.target.value) })}
                className="input-dark w-full"
              />
            </label>
          </div>
        ) : (
          <p className="text-xs text-slate-500">Loading settings...</p>
        )}

        <button type="submit" disabled={saving || !settings} className="btn-cyber text-xs">
          <Save className="w-3.5 h-3.5" />
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </form>

      <div className="space-y-5">
        <div className="panel p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-cyan-400" />
            <h3 className="text-sm font-semibold text-white">Active YOLO Model</h3>
          </div>
          <div className="space-y-1.5 text-xs">
            {[
              ['Filename', modelInfo?.model_filename],
              ['Architecture', modelInfo?.architecture],
              ['Size', modelInfo?.model_size_mb != null ? `${modelInfo.model_size_mb} MB` : 'â€”'],
              ['Parameters', modelInfo?.parameter_count?.toLocaleString()],
              ['Classes', modelInfo ? Object.values(modelInfo.class_names).join(', ') : 'â€”'],
              ['Ultralytics', modelInfo?.ultralytics_version],
              ['Device', modelInfo?.device],
            ].map(([k, v]) => (
              <div key={String(k)} className="flex justify-between py-1 border-b border-[#27272f]">
                <span className="text-slate-400">{k}</span>
                <span className="font-mono text-slate-200">{v || 'â€”'}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="panel p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Server className="w-4 h-4 text-cyan-400" />
            <h3 className="text-sm font-semibold text-white">Runtime Diagnostics</h3>
          </div>
          <div className="space-y-1.5 text-xs">
            {[
              ['API Status', health?.status],
              ['Database', health?.database_ok ? `OK (${health.database_dialect})` : 'Error'],
              ['FFmpeg H.264', health?.ffmpeg_available ? 'Available' : 'Fallback (mp4v)'],
              ['Stereo WLS Contrib', health?.stereo_wls_contrib ? 'Enabled' : 'Telea+Bilateral fallback'],
              ['Version', health?.version],
            ].map(([k, v]) => (
              <div key={String(k)} className="flex justify-between py-1 border-b border-[#27272f]">
                <span className="text-slate-400">{k}</span>
                <span className="font-mono text-slate-200">{v || 'â€”'}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
    </PageTransition>
  );
}
