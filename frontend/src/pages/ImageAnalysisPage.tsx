import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Layers,
  Loader2,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { motion } from 'motion/react';
import { LocationPicker } from '../components/LocationPicker';
import { PageTransition } from '../components/ui/PageTransition';
import { SeverityBadge } from '../components/SeverityBadge';
import { detectImage, detectStereo, mediaUrl, reportDownloadUrl } from '../services/api';
import type { DetectionRecord, LocationInput } from '../types';

type AnalysisMode = 'single' | 'stereo';

export default function ImageAnalysisPage() {
  const [mode, setMode] = useState<AnalysisMode>('single');

  const [singleFile, setSingleFile] = useState<File | null>(null);
  const [singlePreview, setSinglePreview] = useState<string | null>(null);

  const [leftFile, setLeftFile] = useState<File | null>(null);
  const [rightFile, setRightFile] = useState<File | null>(null);
  const [leftPreview, setLeftPreview] = useState<string | null>(null);
  const [rightPreview, setRightPreview] = useState<string | null>(null);

  const [confidence, setConfidence] = useState(0.4);
  const [iou, setIou] = useState(0.45);
  const [baselineCm, setBaselineCm] = useState(23.5);
  const [focalMm, setFocalMm] = useState(8.0);
  const [sensorWidthMm, setSensorWidthMm] = useState(5.37);
  const [cameraHeightM, setCameraHeightM] = useState(1.4);
  const [location, setLocation] = useState<LocationInput>({
    latitude: '',
    longitude: '',
    source: 'manual',
    label: '',
  });

  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DetectionRecord | null>(null);

  const singleInputRef = useRef<HTMLInputElement | null>(null);
  const leftInputRef = useRef<HTMLInputElement | null>(null);
  const rightInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (singlePreview) URL.revokeObjectURL(singlePreview);
      if (leftPreview) URL.revokeObjectURL(leftPreview);
      if (rightPreview) URL.revokeObjectURL(rightPreview);
    };
  }, [singlePreview, leftPreview, rightPreview]);

  const setFileWithPreview = (
    file: File | null,
    setter: (f: File | null) => void,
    prevUrl: string | null,
    urlSetter: (u: string | null) => void,
  ) => {
    if (prevUrl) URL.revokeObjectURL(prevUrl);
    setter(file);
    urlSetter(file ? URL.createObjectURL(file) : null);
    setResult(null);
    setError(null);
  };

  const handleAnalyze = async () => {
    setError(null);
    setResult(null);
    setLoading(true);
    try {
      if (mode === 'single') {
        if (!singleFile) throw new Error('Select a road image first.');
        const res = await detectImage(singleFile, confidence, iou, location);
        setResult(res);
      } else {
        if (!leftFile || !rightFile) {
          throw new Error('Upload both Left and Right stereo camera images.');
        }
        const res = await detectStereo({
          leftImage: leftFile,
          rightImage: rightFile,
          confidence,
          iou,
          baselineCm,
          focalLengthMm: focalMm,
          sensorWidthMm,
          cameraHeightM,
          location,
        });
        setResult(res);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Analysis failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setFileWithPreview(null, setSingleFile, singlePreview, setSinglePreview);
    setFileWithPreview(null, setLeftFile, leftPreview, setLeftPreview);
    setFileWithPreview(null, setRightFile, rightPreview, setRightPreview);
    setResult(null);
    setError(null);
  };

  return (
    <PageTransition>
      <div className="space-y-6">
      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex rounded-lg border border-[#27272f] bg-[#111115] p-1">
          <button
            onClick={() => { setMode('single'); setResult(null); setError(null); }}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
              mode === 'single' ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/35' : 'text-slate-400 hover:text-white'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            Single Image (YOLOv8n)
          </button>
          <button
            onClick={() => { setMode('stereo'); setResult(null); setError(null); }}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
              mode === 'stereo' ? 'bg-teal-500/20 text-cyan-300 border border-cyan-500/35' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Binocular Stereo Pair (SGBM + Depth)
          </button>
        </div>

        {(result || singleFile || leftFile || rightFile) && (
          <button onClick={handleReset} className="btn-ghost text-xs py-1.5 px-3">
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Workspace
          </button>
        )}
      </div>

      {/* Upload + Config Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="panel p-5 xl:col-span-2 space-y-4">
          {mode === 'single' ? (
            <div
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                const f = e.dataTransfer.files?.[0];
                if (f) setFileWithPreview(f, setSingleFile, singlePreview, setSinglePreview);
              }}
              onClick={() => singleInputRef.current?.click()}
              className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-colors ${
                dragging
                  ? 'border-cyan-400 bg-cyan-500/10'
                  : 'border-[#27272f] bg-[#09090b]/60 hover:border-cyan-500/50'
              }`}
            >
              <input
                ref={singleInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/bmp"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0] || null;
                  setFileWithPreview(f, setSingleFile, singlePreview, setSinglePreview);
                }}
              />
              {singlePreview ? (
                <div className="relative space-y-3 overflow-hidden rounded-lg">
                  {loading && (
                    <motion.div
                      animate={{ y: ['-100%', '220%'] }}
                      transition={{ duration: 1.5, repeat: Infinity, ease: 'linear' }}
                      className="pointer-events-none absolute inset-x-0 top-0 z-10 h-16 bg-gradient-to-b from-transparent via-cyan-400/30 to-transparent"
                    />
                  )}
                  <img src={singlePreview} alt="Preview" className="max-h-72 mx-auto rounded-lg border border-[#27272f] object-contain" />
                  <p className="text-xs text-slate-300 font-mono">
                    {singleFile?.name} Â· {((singleFile?.size || 0) / 1024).toFixed(1)} KB
                  </p>
                  <p className="text-[11px] text-cyan-400">Click or drop another image to replace</p>
                </div>
              ) : (
                <div className="py-8 space-y-3">
                  <Upload className="w-8 h-8 mx-auto text-cyan-400" />
                  <p className="text-sm font-medium text-white">Drop a road image here, or click to browse</p>
                  <p className="text-xs text-slate-500">Supports JPG, JPEG, PNG, WEBP, BMP Â· EXIF GPS auto-extracted if present</p>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-slate-400 leading-relaxed">
                Implements the binocular ranging pipeline from Guan et al. (2025) Sec. 3.4: upload a rectified Left &amp; Right camera pair.
                YOLOv8n detects potholes on the Left view while OpenCV StereoSGBM estimates disparity and distance (<span className="font-mono text-cyan-300">Z = bÂ·f / d</span>).
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[
                  { label: 'Left Camera View (Detection + Anchor)', file: leftFile, preview: leftPreview, ref: leftInputRef, setF: setLeftFile, setP: setLeftPreview },
                  { label: 'Right Camera View (Stereo Match)', file: rightFile, preview: rightPreview, ref: rightInputRef, setF: setRightFile, setP: setRightPreview },
                ].map((slot) => (
                  <div
                    key={slot.label}
                    onClick={() => slot.ref.current?.click()}
                    className="border-2 border-dashed border-[#27272f] hover:border-cyan-500/50 rounded-xl p-4 text-center cursor-pointer bg-[#09090b]/60"
                  >
                    <input
                      ref={slot.ref}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/bmp"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0] || null;
                        setFileWithPreview(f, slot.setF, slot.preview, slot.setP);
                      }}
                    />
                    <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 mb-2">{slot.label}</p>
                    {slot.preview ? (
                      <div className="space-y-1.5">
                        <img src={slot.preview} alt={slot.label} className="max-h-48 mx-auto rounded border border-[#27272f] object-contain" />
                        <p className="text-[11px] font-mono text-slate-300 truncate">{slot.file?.name}</p>
                      </div>
                    ) : (
                      <div className="py-10 space-y-2">
                        <Upload className="w-6 h-6 mx-auto text-cyan-400" />
                        <p className="text-xs text-slate-300">Select image</p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-lg border border-rose-500/40 bg-rose-500/10 text-xs text-rose-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}

          <button
            onClick={handleAnalyze}
            disabled={loading || (mode === 'single' ? !singleFile : !(leftFile && rightFile))}
            className="btn-cyber w-full py-3 text-sm font-semibold tracking-wide"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                {mode === 'stereo' ? 'Running YOLOv8n + StereoSGBM...' : 'Running YOLOv8n Inference...'}
              </>
            ) : (
              <>
                <Upload className="w-4 h-4" />
                {mode === 'stereo' ? 'ANALYZE BINOCULAR STEREO PAIR' : 'ANALYZE ROAD IMAGE'}
              </>
            )}
          </button>
        </div>

        {/* Parameters Sidebar */}
        <div className="space-y-4">
          <div className="panel p-4 space-y-4">
            <h3 className="text-sm font-semibold text-white">Detection Parameters</h3>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">Confidence Threshold</span>
                <span className="font-mono text-cyan-300">{Math.round(confidence * 100)}%</span>
              </div>
              <input type="range" min={0.1} max={0.95} step={0.05} value={confidence} onChange={(e) => setConfidence(Number(e.target.value))} className="w-full accent-cyan-400" />
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-400">IoU (NMS) Threshold</span>
                <span className="font-mono text-cyan-300">{Math.round(iou * 100)}%</span>
              </div>
              <input type="range" min={0.1} max={0.9} step={0.05} value={iou} onChange={(e) => setIou(Number(e.target.value))} className="w-full accent-cyan-400" />
            </div>
          </div>

          {mode === 'stereo' && (
            <div className="panel p-4 space-y-3">
              <h3 className="text-sm font-semibold text-white">Stereo Calibration (Table 13 Defaults)</h3>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <label className="space-y-1">
                  <span className="text-slate-400">Baseline b (cm)</span>
                  <input type="number" step="0.1" value={baselineCm} onChange={(e) => setBaselineCm(Number(e.target.value))} className="input-dark w-full text-xs py-1.5" />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">Focal f (mm)</span>
                  <input type="number" step="0.1" value={focalMm} onChange={(e) => setFocalMm(Number(e.target.value))} className="input-dark w-full text-xs py-1.5" />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">Sensor W (mm)</span>
                  <input type="number" step="0.01" value={sensorWidthMm} onChange={(e) => setSensorWidthMm(Number(e.target.value))} className="input-dark w-full text-xs py-1.5" />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">Height (m)</span>
                  <input type="number" step="0.1" value={cameraHeightM} onChange={(e) => setCameraHeightM(Number(e.target.value))} className="input-dark w-full text-xs py-1.5" />
                </label>
              </div>
            </div>
          )}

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

      {/* Results Section */}
      {result && (
        <section className="panel p-5 space-y-5 border-cyan-500/35">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#27272f] pb-4">
            <div className="flex items-center gap-3">
              {result.num_detections > 0 ? (
                <div className="w-10 h-10 rounded-lg bg-rose-500/15 border border-rose-500/40 flex items-center justify-center">
                  <AlertTriangle className="w-5 h-5 text-rose-400" />
                </div>
              ) : (
                <div className="w-10 h-10 rounded-lg bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                </div>
              )}
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h3 className="text-lg font-semibold text-white">
                    {result.num_detections > 0 ? 'POTHOLE DETECTED' : 'NO POTHOLE DETECTED'}
                  </h3>
                  <SeverityBadge severity={result.severity} />
                </div>
                <p className="text-xs text-slate-400">
                  {result.road_condition} Â· {result.num_detections} region(s) Â· {result.processing_time_ms?.toFixed(1)} ms Â· Method:{' '}
                  <span className="font-mono text-cyan-300">{result.severity_method}</span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {result.annotated_media_url && (
                <a href={mediaUrl(result.annotated_media_url)} download className="btn-cyber text-xs py-1.5 px-3">
                  <Download className="w-3.5 h-3.5" />
                  Annotated Image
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

          {result.stereo_summary?.warning && (
            <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/35 text-xs text-amber-200">
              {result.stereo_summary.warning}
            </div>
          )}

          {/* Side-by-side imagery */}
          <div className={`grid gap-4 ${result.depth_map_url ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1 lg:grid-cols-2'}`}>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-slate-400 mb-1.5">Original Input</p>
              <img src={mediaUrl(result.original_media_url)} alt="Original" className="w-full max-h-[420px] object-contain rounded-lg border border-[#27272f] bg-black" />
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-slate-400 mb-1.5">YOLOv8n Annotated Output</p>
              <img src={mediaUrl(result.annotated_media_url)} alt="Annotated" className="w-full max-h-[420px] object-contain rounded-lg border border-cyan-500/40 bg-black" />
            </div>
            {result.disparity_map_url && (
              <div>
                <p className="text-[11px] uppercase tracking-wider text-slate-400 mb-1.5">
                  StereoSGBM Disparity Map ({result.stereo_summary?.hole_fill_method})
                </p>
                <img src={mediaUrl(result.disparity_map_url)} alt="Disparity map" className="w-full max-h-[340px] object-contain rounded-lg border border-[#27272f] bg-black" />
              </div>
            )}
            {result.depth_map_url && (
              <div>
                <p className="text-[11px] uppercase tracking-wider text-slate-400 mb-1.5">
                  Estimated Depth Map (Median: {result.stereo_summary?.median_distance_m ?? 'â€”'} m Â· Valid: {((result.stereo_summary?.valid_disparity_ratio || 0) * 100).toFixed(1)}%)
                </p>
                <img src={mediaUrl(result.depth_map_url)} alt="Depth map" className="w-full max-h-[340px] object-contain rounded-lg border border-teal-500/40 bg-black" />
              </div>
            )}
          </div>

          {/* Detection details table */}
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
                  <th className="px-3 py-2 text-left">Est. Distance</th>
                  <th className="px-3 py-2 text-left">Est. Width / Rel. Depth</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#27272f]">
                {result.detections && result.detections.length > 0 ? (
                  result.detections.map((d) => (
                    <tr key={d.detection_id} className="hover:bg-[#16161d]/60">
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
                      <td className="px-3 py-2 font-mono text-slate-400">
                        {d.estimated_width_cm != null ? `${d.estimated_width_cm.toFixed(1)} cm` : 'â€”'} /{' '}
                        {d.estimated_depth_cm != null ? `${d.estimated_depth_cm.toFixed(1)} cm` : 'â€”'}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={8} className="px-3 py-6 text-center text-slate-500">
                      No potholes detected above {Math.round(result.confidence_threshold * 100)}% confidence.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <p className="text-[11px] text-slate-500 leading-relaxed">
            Disclosure: Single-image severity uses a transparent 2D bounding-box area heuristic (<span className="font-mono">geometric_2d_heuristic</span>) and does not measure physical depth.
            Physical depth/width estimates are produced only in Binocular Stereo mode when calibrated left/right views are supplied.
          </p>
        </section>
      )}
    </div>
    </PageTransition>
  );
}
