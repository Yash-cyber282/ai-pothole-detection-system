import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Download, FileJson, FileSpreadsheet, FileText, MapPin, Trash2, X } from 'lucide-react';
import { mediaUrl, reportDownloadUrl, updateDetectionLocation } from '../services/api';
import type { DetectionRecord } from '../types';
import { SeverityBadge } from './SeverityBadge';

interface DetectionModalProps {
  record: DetectionRecord;
  onClose: () => void;
  onDelete?: (id: string) => void;
  onUpdated?: (updated: DetectionRecord) => void;
}

export function DetectionModal({ record, onClose, onDelete, onUpdated }: DetectionModalProps) {
  const [lat, setLat] = useState(record.latitude != null ? String(record.latitude) : '');
  const [lon, setLon] = useState(record.longitude != null ? String(record.longitude) : '');
  const [label, setLabel] = useState(record.location_label || '');
  const [savingLoc, setSavingLoc] = useState(false);
  const [locMsg, setLocMsg] = useState<string | null>(null);

  const isVideo = record.source_type === 'video';

  const handleSaveLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocMsg(null);
    const la = Number.parseFloat(lat);
    const lo = Number.parseFloat(lon);
    if (!Number.isFinite(la) || !Number.isFinite(lo)) {
      setLocMsg('Enter valid numeric latitude and longitude.');
      return;
    }
    setSavingLoc(true);
    try {
      const updated = await updateDetectionLocation(record.id, la, lo, label);
      setLocMsg('Location saved.');
      onUpdated?.(updated);
    } catch (err) {
      setLocMsg(err instanceof Error ? err.message : 'Failed to save location.');
    } finally {
      setSavingLoc(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-5xl max-h-[90vh] overflow-y-auto bg-[#111115] border border-[#27272f] rounded-xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 px-5 py-4 bg-[#111115]/95 border-b border-[#27272f] flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-lg font-semibold text-white truncate">{record.original_filename}</h2>
              <SeverityBadge severity={record.severity} />
              <span className="text-[11px] uppercase px-2 py-0.5 rounded bg-[#0f1f26] border border-[#27272f] text-slate-300">
                {record.source_type}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5 font-mono">
              ID: {record.id} Â· {new Date(record.created_at).toLocaleString()}
            </p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-[#0f1f26] text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Summary metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-lg bg-[#16161d] border border-[#27272f]">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">Road Condition</p>
              <p className="text-sm font-medium text-white mt-1">{record.road_condition}</p>
            </div>
            <div className="p-3 rounded-lg bg-[#16161d] border border-[#27272f]">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">Detections</p>
              <p className="text-sm font-medium text-cyan-300 mt-1 tabular-nums">{record.num_detections}</p>
            </div>
            <div className="p-3 rounded-lg bg-[#16161d] border border-[#27272f]">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">Avg / Max Conf.</p>
              <p className="text-sm font-medium text-white mt-1 tabular-nums">
                {record.avg_confidence != null ? `${(record.avg_confidence * 100).toFixed(1)}%` : 'â€”'} /{' '}
                {record.max_confidence != null ? `${(record.max_confidence * 100).toFixed(1)}%` : 'â€”'}
              </p>
            </div>
            <div className="p-3 rounded-lg bg-[#16161d] border border-[#27272f]">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">Latency</p>
              <p className="text-sm font-medium text-white mt-1 tabular-nums">
                {record.processing_time_ms != null ? `${record.processing_time_ms.toFixed(1)} ms` : 'â€”'}
              </p>
            </div>
          </div>

          {/* Media preview */}
          {isVideo ? (
            <div className="space-y-2">
              <p className="text-xs uppercase tracking-wider text-slate-400">Annotated Output Video</p>
              <video
                src={mediaUrl(record.annotated_media_url)}
                controls
                className="w-full max-h-[420px] rounded-lg border border-[#27272f] bg-black"
              />
            </div>
          ) : (
            <div className={`grid gap-4 ${record.depth_map_url ? 'grid-cols-1 md:grid-cols-3' : 'grid-cols-1 md:grid-cols-2'}`}>
              <div>
                <p className="text-xs uppercase tracking-wider text-slate-400 mb-1.5">Original Input</p>
                <img
                  src={mediaUrl(record.original_media_url)}
                  alt="Original"
                  className="w-full max-h-[360px] object-contain rounded-lg border border-[#27272f] bg-black"
                />
              </div>
              {record.annotated_media_url && (
                <div>
                  <p className="text-xs uppercase tracking-wider text-slate-400 mb-1.5">YOLO Annotated</p>
                  <img
                    src={mediaUrl(record.annotated_media_url)}
                    alt="Annotated"
                    className="w-full max-h-[360px] object-contain rounded-lg border border-cyan-500/40 bg-black"
                  />
                </div>
              )}
              {record.depth_map_url && (
                <div>
                  <p className="text-xs uppercase tracking-wider text-slate-400 mb-1.5">Stereo Depth Map</p>
                  <img
                    src={mediaUrl(record.depth_map_url)}
                    alt="Depth map"
                    className="w-full max-h-[360px] object-contain rounded-lg border border-teal-500/40 bg-black"
                  />
                </div>
              )}
            </div>
          )}

          {/* Export buttons */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#27272f]">
            <div className="flex flex-wrap items-center gap-2">
              {record.annotated_media_url && (
                <a href={mediaUrl(record.annotated_media_url)} download className="btn-cyber text-xs py-1.5 px-3">
                  <Download className="w-3.5 h-3.5" />
                  Download Media
                </a>
              )}
              <a href={reportDownloadUrl(record.id, 'html')} download className="btn-ghost text-xs py-1.5 px-3">
                <FileText className="w-3.5 h-3.5" />
                HTML Report
              </a>
              <a href={reportDownloadUrl(record.id, 'csv')} download className="btn-ghost text-xs py-1.5 px-3">
                <FileSpreadsheet className="w-3.5 h-3.5" />
                CSV
              </a>
              <a href={reportDownloadUrl(record.id, 'json')} download className="btn-ghost text-xs py-1.5 px-3">
                <FileJson className="w-3.5 h-3.5" />
                JSON
              </a>
            </div>
            {onDelete && (
              <button
                onClick={() => onDelete(record.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-rose-500/10 text-rose-300 border border-rose-500/30 hover:bg-rose-500/20"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Record
              </button>
            )}
          </div>

          {/* Bounding box table */}
          <div>
            <p className="text-xs uppercase tracking-wider text-slate-400 mb-2">
              Detected Regions ({record.detections?.length ?? 0}) Â· Severity Method: <span className="text-cyan-300 font-mono">{record.severity_method}</span>
            </p>
            <div className="overflow-x-auto rounded-lg border border-[#27272f]">
              <table className="w-full text-xs">
                <thead className="bg-[#16161d] text-slate-400 uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="px-3 py-2 text-left">#</th>
                    <th className="px-3 py-2 text-left">Class</th>
                    <th className="px-3 py-2 text-left">Confidence</th>
                    <th className="px-3 py-2 text-left">Severity</th>
                    <th className="px-3 py-2 text-left">BBox [x1, y1, x2, y2]</th>
                    <th className="px-3 py-2 text-left">Area %</th>
                    <th className="px-3 py-2 text-left">Distance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#27272f]">
                  {record.detections && record.detections.length > 0 ? (
                    record.detections.map((d) => (
                      <tr key={d.detection_id} className="hover:bg-[#16161d]/70">
                        <td className="px-3 py-2 font-mono text-slate-300">#{d.detection_id}</td>
                        <td className="px-3 py-2 text-white">{d.class_name}</td>
                        <td className="px-3 py-2 font-mono text-cyan-300">{(d.confidence * 100).toFixed(1)}%</td>
                        <td className="px-3 py-2"><SeverityBadge severity={d.severity} /></td>
                        <td className="px-3 py-2 font-mono text-slate-400">
                          [{d.bbox.x1}, {d.bbox.y1}, {d.bbox.x2}, {d.bbox.y2}]
                        </td>
                        <td className="px-3 py-2 font-mono text-slate-300">{(d.bbox.area_ratio * 100).toFixed(2)}%</td>
                        <td className="px-3 py-2 font-mono text-slate-300">
                          {d.estimated_distance_m != null ? `${d.estimated_distance_m.toFixed(2)} m` : 'â€”'}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={7} className="px-3 py-6 text-center text-slate-500">
                        No potholes detected above the configured confidence threshold.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Update GPS Coordinates form */}
          <form onSubmit={handleSaveLocation} className="p-4 rounded-lg bg-[#16161d] border border-[#27272f] space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-200">
              <MapPin className="w-3.5 h-3.5 text-cyan-400" />
              Tag / Update GPS Location (for Road Damage Map)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <input value={lat} onChange={(e) => setLat(e.target.value)} placeholder="Latitude" className="input-dark text-xs py-1.5" />
              <input value={lon} onChange={(e) => setLon(e.target.value)} placeholder="Longitude" className="input-dark text-xs py-1.5" />
              <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Road / label" className="input-dark text-xs py-1.5" />
              <button type="submit" disabled={savingLoc} className="btn-cyber text-xs py-1.5">
                {savingLoc ? 'Saving...' : 'Save Coordinates'}
              </button>
            </div>
            {locMsg && <p className="text-[11px] text-cyan-300">{locMsg}</p>}
          </form>
        </div>
      </motion.div>
    </motion.div>
  );
}
