import React, { useState } from 'react';
import { LocateFixed, MapPin, X } from 'lucide-react';
import type { LocationInput } from '../types';

interface LocationPickerProps {
  value: LocationInput;
  onChange: (next: LocationInput) => void;
}

export function LocationPicker({ value, onChange }: LocationPickerProps) {
  const [locError, setLocError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleUseBrowserGps = () => {
    setLocError(null);
    if (!navigator.geolocation) {
      setLocError('Geolocation API not supported in this browser.');
      return;
    }
    setLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onChange({
          latitude: pos.coords.latitude.toFixed(6),
          longitude: pos.coords.longitude.toFixed(6),
          source: 'browser',
          label: value.label || 'Browser GPS fix',
        });
        setLoading(false);
      },
      (err) => {
        setLocError(err.message || 'Location permission denied.');
        setLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const hasCoords = value.latitude.trim() !== '' || value.longitude.trim() !== '';

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-cyan-400" />
          Optional GPS Coordinates
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleUseBrowserGps}
            disabled={loading}
            className="text-[11px] px-2 py-1 rounded border border-[#27272f] bg-[#09090b] text-cyan-300 hover:border-cyan-400/60 flex items-center gap-1 disabled:opacity-50"
          >
            <LocateFixed className="w-3 h-3" />
            {loading ? 'Locating...' : 'Use Browser GPS'}
          </button>
          {hasCoords && (
            <button
              type="button"
              onClick={() => onChange({ latitude: '', longitude: '', source: 'manual', label: '' })}
              className="p-1 text-slate-500 hover:text-rose-400"
              title="Clear coordinates"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <input
          type="number"
          step="any"
          placeholder="Latitude (e.g. 31.3959)"
          value={value.latitude}
          onChange={(e) => onChange({ ...value, latitude: e.target.value, source: 'manual' })}
          className="input-dark text-xs py-1.5"
        />
        <input
          type="number"
          step="any"
          placeholder="Longitude (e.g. 75.5358)"
          value={value.longitude}
          onChange={(e) => onChange({ ...value, longitude: e.target.value, source: 'manual' })}
          className="input-dark text-xs py-1.5"
        />
      </div>
      <input
        type="text"
        placeholder="Road / location label (optional)"
        value={value.label}
        onChange={(e) => onChange({ ...value, label: e.target.value })}
        className="input-dark text-xs py-1.5 w-full"
      />
      <p className="text-[11px] text-slate-500">
        EXIF GPS embedded in uploaded photos is automatically extracted when manual fields are empty.
      </p>
      {locError && <p className="text-[11px] text-rose-400">{locError}</p>}
    </div>
  );
}
