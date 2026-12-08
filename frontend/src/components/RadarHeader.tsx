interface RadarHeaderProps {
  totalVessels: number;
  movingVessels: number;
  zoneCount: number;
  isConnected: boolean;
}

export function RadarHeader({
  totalVessels,
  movingVessels,
  zoneCount,
  isConnected,
}: RadarHeaderProps) {
  return (
    <header className="pointer-events-none absolute top-3 left-3 z-10">
      <div className="pointer-events-auto flex items-stretch rounded-[2px] border border-white/10 bg-[#090C10]/95">
        <div className="flex items-center gap-3 border-r border-white/10 px-3 py-2">
          <h1 className="font-mono text-xs font-semibold tracking-[0.14em] text-zinc-100 uppercase">
            AISRADAR // GULF OF FINLAND
          </h1>
          <span
            className={`font-mono text-[10px] font-medium tracking-[0.12em] uppercase tabular-nums ${
              isConnected ? 'text-[#10B981]' : 'text-zinc-500'
            }`}
          >
            {isConnected ? '● LIVE' : '○ OFFLINE'}
          </span>
        </div>

        <div className="flex items-center gap-2 border-r border-white/10 px-3 py-2">
          <span className="text-[10px] tracking-[0.12em] text-zinc-500 uppercase">
            TRACKED
          </span>
          <span className="font-mono text-xs font-semibold text-zinc-100 tabular-nums">
            {totalVessels}
          </span>
        </div>

        <div className="flex items-center gap-2 border-r border-white/10 px-3 py-2">
          <span className="text-[10px] tracking-[0.12em] text-zinc-500 uppercase">
            UNDERWAY
          </span>
          <span className="font-mono text-xs font-semibold text-[#00E5FF] tabular-nums">
            {movingVessels}
          </span>
        </div>

        <div className="flex items-center gap-2 px-3 py-2">
          <span className="text-[10px] tracking-[0.12em] text-zinc-500 uppercase">
            ZONES
          </span>
          <span className="font-mono text-xs font-semibold text-zinc-100 tabular-nums">
            {zoneCount}
          </span>
        </div>
      </div>
    </header>
  );
}
