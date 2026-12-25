import React, { useEffect, useMemo, useState } from 'react';
import { CircleMarker, MapContainer, Popup, TileLayer } from 'react-leaflet';
import { MapPin, RefreshCw } from 'lucide-react';
import { PageTransition } from '../components/ui/PageTransition';
import { DetectionModal } from '../components/DetectionModal';
import { SeverityBadge } from '../components/SeverityBadge';
import { getDetection, listDetections, mediaUrl } from '../services/api';
import type { DetectionRecord } from '../types';

const MARKER_COLOR: Record<string, string> = {
  high: '#f87171',
  medium: '#fbbf24',
  low: '#22d3ee',
  none: '#34d399',
};

// Default center: NIT Jalandhar area when no geolocated records exist yet
const DEFAULT_CENTER: [number, number] = [31.3959, 75.5358];

export default function RoadDamageMapPage() {
  const [records, setRecords] = useState<DetectionRecord[]>([]);
  const [severityFilter, setSeverityFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<DetectionRecord | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listDetections({ limit: 200 });
      setRecords(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load detections.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchAll();
  }, []);

  const mapped = useMemo(
    () =>
      records.filter(
        (r) =>
          r.latitude != null &&
          r.longitude != null &&
          (severityFilter === 'all' || r.severity === severityFilter),
      ),
    [records, severityFilter],
  );

  const unmapped = useMemo(
    () => records.filter((r) => r.latitude == null || r.longitude == null),
    [records],
  );

  const center: [number, number] =
    mapped.length > 0 ? [mapped[0].latitude as number, mapped[0].longitude as number] : DEFAULT_CENTER;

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
      <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="text-xs text-slate-400">Filter severity:</span>
          {['all', 'high', 'medium', 'low', 'none'].map((lvl) => (
            <button
              key={lvl}
              onClick={() => setSeverityFilter(lvl)}
              className={`px-2.5 py-1 rounded text-xs capitalize border transition-colors ${
                severityFilter === lvl
                  ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-300'
                  : 'border-[#27272f] bg-[#111115] text-slate-400 hover:text-white'
              }`}
            >
              {lvl}
            </button>
          ))}
        </div>
        <button onClick={fetchAll} className="btn-ghost text-xs py-1.5 px-3">
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh Map
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-lg border border-rose-500/40 bg-rose-500/10 text-xs text-rose-300">{error}</div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-4 gap-5">
        <div className="panel xl:col-span-3 overflow-hidden">
          <div className="panel-header">
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-cyan-400" />
              <h2 className="text-sm font-semibold text-white">Interactive Road Damage Map (Leaflet + OpenStreetMap)</h2>
            </div>
            <span className="text-xs text-slate-400">{mapped.length} geolocated marker(s)</span>
          </div>
          <div className="h-[520px] relative">
            <MapContainer center={center} zoom={mapped.length > 0 ? 14 : 12} className="h-full w-full z-0">
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
              />
              {mapped.map((r) => (
                <CircleMarker
                  key={r.id}
                  center={[r.latitude as number, r.longitude as number]}
                  radius={r.severity === 'high' ? 11 : r.severity === 'medium' ? 9 : 7}
                  pathOptions={{
                    color: MARKER_COLOR[r.severity] || MARKER_COLOR.low,
                    fillColor: MARKER_COLOR[r.severity] || MARKER_COLOR.low,
                    fillOpacity: 0.72,
                    weight: 2,
                  }}
                >
                  <Popup>
                    <div className="w-52 space-y-2">
                      {r.source_type !== 'video' && (
                        <img
                          src={mediaUrl(r.annotated_media_url || r.original_media_url)}
                          alt={r.original_filename}
                          className="w-full h-24 object-cover rounded border border-[#27272f]"
                        />
                      )}
                      <div>
                        <p className="font-semibold text-white text-xs truncate">{r.original_filename}</p>
                        <p className="text-[11px] text-slate-400">{r.location_label || 'GPS Tagged Detection'}</p>
                      </div>
                      <div className="flex items-center justify-between text-[11px]">
                        <SeverityBadge severity={r.severity} />
                        <span className="font-mono text-cyan-300">{r.num_detections} box(es)</span>
                      </div>
                      <p className="text-[10px] font-mono text-slate-400">
                        {(r.latitude as number).toFixed(5)}, {(r.longitude as number).toFixed(5)}
                      </p>
                      <button
                        onClick={() => openDetail(r.id)}
                        className="w-full py-1 rounded text-[11px] font-medium bg-cyan-600 text-white hover:bg-cyan-500"
                      >
                        Inspect Detection
                      </button>
                    </div>
                  </Popup>
                </CircleMarker>
              ))}
            </MapContainer>
            {!loading && mapped.length === 0 && (
              <div className="absolute bottom-4 left-4 right-4 sm:right-auto sm:max-w-sm z-[400] p-3.5 rounded-lg bg-[#111115]/95 border border-[#27272f] text-xs text-slate-300 shadow-xl">
                No detections have GPS coordinates yet. Upload an image with EXIF GPS, enable browser GPS, or tag a record from the sidebar to plot markers on this map.
              </div>
            )}
          </div>
        </div>

        {/* Unmapped records sidebar */}
        <div className="panel flex flex-col max-h-[580px]">
          <div className="panel-header">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
              Unmapped Records ({unmapped.length})
            </h3>
          </div>
          <div className="flex-1 overflow-y-auto divide-y divide-[#27272f]">
            {unmapped.length === 0 ? (
              <p className="p-4 text-xs text-slate-500">All recorded detections have GPS coordinates assigned.</p>
            ) : (
              unmapped.map((r) => (
                <button
                  key={r.id}
                  onClick={() => openDetail(r.id)}
                  className="w-full text-left p-3 hover:bg-[#16161d] transition-colors space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-white truncate">{r.original_filename}</p>
                    <SeverityBadge severity={r.severity} />
                  </div>
                  <p className="text-[11px] text-slate-400">
                    {r.source_type.toUpperCase()} Â· {r.num_detections} box(es) Â· Click to assign GPS
                  </p>
                </button>
              ))
            )}
          </div>
        </div>
      </div>

      {selected && (
        <DetectionModal
          record={selected}
          onClose={() => setSelected(null)}
          onUpdated={() => {
            void fetchAll();
            setSelected(null);
          }}
        />
      )}
    </div>
    </PageTransition>
  );
}
