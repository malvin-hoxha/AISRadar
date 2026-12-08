import { X } from 'lucide-react';
import type { LiveVessel } from '../types/ais';

interface VesselInspectorProps {
  vessel: LiveVessel;
  trackPointsCount: number;
  onClose: () => void;
}

export function VesselInspector({
  vessel,
  trackPointsCount,
  onClose,
}: VesselInspectorProps) {
  const isUnderway = vessel.sog > 0.5;

  return (
    <aside className="absolute bottom-4 left-3 z-10 w-80 rounded-[2px] border border-white/10 bg-[#090C10]/95">
      <div className="flex items-start justify-between gap-2 px-3 py-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] font-medium tracking-[0.12em] text-[#F59E0B] uppercase tabular-nums">
              TARGET // MMSI {vessel.mmsi}
            </span>
          </div>
          <div className="mt-1 flex items-center justify-between gap-2">
            <h2 className="truncate text-sm font-semibold text-zinc-100">
              {vessel.name || `MMSI ${vessel.mmsi}`}
            </h2>
            <span
              className={`shrink-0 font-mono text-[10px] font-medium tracking-[0.12em] uppercase ${
                isUnderway ? 'text-[#00E5FF]' : 'text-zinc-500'
              }`}
            >
              {isUnderway ? 'UNDERWAY' : 'MOORED'}
            </span>
          </div>
        </div>
        <button
          onClick={onClose}
          className="rounded-[2px] p-1 text-zinc-500 transition-colors hover:bg-white/5 hover:text-zinc-100"
          aria-label="Close vessel details"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-2 divide-x divide-y divide-white/10 border-y border-white/10">
        <div className="px-3 py-2">
          <div className="text-[10px] tracking-[0.12em] text-zinc-500 uppercase">
            SOG
          </div>
          <p className="mt-0.5 font-mono text-xs font-semibold text-[#00E5FF] tabular-nums">
            {vessel.sog.toFixed(1)} kn
          </p>
        </div>

        <div className="px-3 py-2">
          <div className="text-[10px] tracking-[0.12em] text-zinc-500 uppercase">
            COG / HDG
          </div>
          <p className="mt-0.5 font-mono text-xs font-semibold text-zinc-100 tabular-nums">
            {Math.round(vessel.cog)}° /{' '}
            {vessel.heading !== null ? `${vessel.heading}°` : '—'}
          </p>
        </div>

        <div className="col-span-2 px-3 py-2">
          <div className="text-[10px] tracking-[0.12em] text-zinc-500 uppercase">
            DESTINATION
          </div>
          <p className="mt-0.5 truncate text-xs font-medium text-zinc-100">
            {vessel.destination || 'NOT REPORTED'}
          </p>
        </div>

        <div className="col-span-2 px-3 py-2">
          <div className="text-[10px] tracking-[0.12em] text-zinc-500 uppercase">
            POSITION
          </div>
          <p className="mt-0.5 font-mono text-xs text-zinc-100 tabular-nums">
            {vessel.lat.toFixed(4)}°N {vessel.lon.toFixed(4)}°E
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between px-3 py-2">
        <span className="text-[10px] tracking-[0.12em] text-zinc-500 uppercase">
          TRACK HISTORY
        </span>
        <span className="font-mono text-[11px] font-medium text-zinc-400 tabular-nums">
          {trackPointsCount} PTS
        </span>
      </div>
    </aside>
  );
}
