import React, { useCallback, useEffect, useState } from 'react';
import { Eye, Film, MapPin, Search, Trash2 } from 'lucide-react';
import { PageTransition } from '../components/ui/PageTransition';
import { TableSkeleton } from '../components/ui/Skeleton';
import { DetectionModal } from '../components/DetectionModal';
import { SeverityBadge } from '../components/SeverityBadge';
import { deleteDetection, getDetection, listDetections, mediaUrl } from '../services/api';
import type { DetectionRecord } from '../types';

export default function DetectionHistoryPage() {
  const [items, setItems] = useState<DetectionRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [sourceType, setSourceType] = useState('all');
  const [severity, setSeverity] = useState('all');
  const [sort, setSort] = useState<'newest' | 'oldest'>('newest');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<DetectionRecord | null>(null);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listDetections({
        search: search || undefined,
        status,
        source_type: sourceType,
        severity,
        sort,
        limit: 100,
      });
      setItems(res.items);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load detection history.');
    } finally {
      setLoading(false);
    }
  }, [search, status, sourceType, severity, sort]);

  useEffect(() => {
    const t = window.setTimeout(() => void loadHistory(), 220);
    return () => window.clearTimeout(t);
  }, [loadHistory]);

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this detection record and all associated media files?')) return;
    try {
      await deleteDetection(id);
      if (selected?.id === id) setSelected(null);
      await loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleView = async (id: string) => {
    try {
      const detail = await getDetection(id);
      setSelected(detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load record details.');
    }
  };

  return (
    <PageTransition>
      <div className="space-y-5">
      {/* Filters */}
      <div className="panel p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search filename, road label, or ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input-dark w-full pl-9 text-xs"
          />
        </div>
        <select value={sourceType} onChange={(e) => setSourceType(e.target.value)} className="input-dark text-xs">
          <option value="all">All Sources</option>
          <option value="image">Image</option>
          <option value="stereo">Stereo Pair</option>
          <option value="video">Video</option>
          <option value="live">Live Snapshot</option>
        </select>
        <select value={severity} onChange={(e) => setSeverity(e.target.value)} className="input-dark text-xs">
          <option value="all">All Severities</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
          <option value="none">Clear</option>
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value as 'newest' | 'oldest')} className="input-dark text-xs">
          <option value="newest">Newest First</option>
          <option value="oldest">Oldest First</option>
        </select>
      </div>

      <div className="flex items-center justify-between text-xs text-slate-400">
        <div className="flex items-center gap-2">
          {['all', 'pothole_detected', 'no_detection'].map((st) => (
            <button
              key={st}
              onClick={() => setStatus(st)}
              className={`px-2.5 py-1 rounded border capitalize transition-colors ${
                status === st ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-300' : 'border-[#27272f] bg-[#111115] text-slate-400 hover:text-white'
              }`}
            >
              {st.replace('_', ' ')}
            </button>
          ))}
        </div>
        <span>Showing {items.length} of {total} record(s)</span>
      </div>

      {error && (
        <div className="p-3 rounded-lg border border-rose-500/40 bg-rose-500/10 text-xs text-rose-300">{error}</div>
      )}

      <div className="panel overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#16161d] text-slate-400 uppercase text-[10px] tracking-wider">
              <tr>
                <th className="px-4 py-3 text-left">Media</th>
                <th className="px-4 py-3 text-left">File &amp; Timestamp</th>
                <th className="px-4 py-3 text-left">Source</th>
                <th className="px-4 py-3 text-left">Boxes</th>
                <th className="px-4 py-3 text-left">Confidence</th>
                <th className="px-4 py-3 text-left">Severity</th>
                <th className="px-4 py-3 text-left">GPS</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#27272f]">
              {loading ? (
                <tr>
                  <td colSpan={8} className="p-0">
                    <TableSkeleton rows={5} />
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-slate-500">
                    No matching detection records found.
                  </td>
                </tr>
              ) : (
                items.map((r) => (
                  <tr key={r.id} className="hover:bg-[#16161d]/70 transition-colors">
                    <td className="px-4 py-2.5">
                      {r.source_type === 'video' ? (
                        <div className="w-16 h-11 rounded border border-[#27272f] bg-[#09090b] flex items-center justify-center">
                          <Film className="w-4 h-4 text-cyan-400" />
                        </div>
                      ) : (
                        <img
                          src={mediaUrl(r.annotated_media_url || r.original_media_url)}
                          alt={r.original_filename}
                          className="w-16 h-11 object-cover rounded border border-[#27272f] bg-black"
                        />
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <p className="font-medium text-white max-w-[240px] truncate">{r.original_filename}</p>
                      <p className="text-[11px] text-slate-400">{new Date(r.created_at).toLocaleString()}</p>
                    </td>
                    <td className="px-4 py-2.5 uppercase font-mono text-[10px] text-slate-300">{r.source_type}</td>
                    <td className="px-4 py-2.5 font-mono text-cyan-300">{r.num_detections}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-200">
                      {r.max_confidence != null ? `${(r.max_confidence * 100).toFixed(1)}%` : 'â€”'}
                    </td>
                    <td className="px-4 py-2.5"><SeverityBadge severity={r.severity} /></td>
                    <td className="px-4 py-2.5">
                      {r.latitude != null && r.longitude != null ? (
                        <span className="inline-flex items-center gap-1 text-emerald-300 font-mono text-[11px]">
                          <MapPin className="w-3 h-3" />
                          {r.latitude.toFixed(3)}, {r.longitude.toFixed(3)}
                        </span>
                      ) : (
                        <span className="text-slate-500">N/A</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1.5">
                      <button onClick={() => handleView(r.id)} className="btn-ghost text-[11px] py-1 px-2.5">
                        <Eye className="w-3.5 h-3.5" />
                        View
                      </button>
                      <button
                        onClick={() => handleDelete(r.id)}
                        className="inline-flex items-center p-1.5 rounded border border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selected && (
        <DetectionModal
          record={selected}
          onClose={() => setSelected(null)}
          onDelete={handleDelete}
          onUpdated={() => {
            void loadHistory();
            setSelected(null);
          }}
        />
      )}
    </div>
    </PageTransition>
  );
}
