import type { GeofenceAlert } from '../types/ais';

interface AlertsFeedProps {
  alerts: GeofenceAlert[];
  onSelectVessel: (mmsi: number) => void;
}

export function AlertsFeed({ alerts, onSelectVessel }: AlertsFeedProps) {
  return (
    <aside className="absolute top-3 right-3 z-10 flex max-h-[68vh] w-80 flex-col rounded-[2px] border border-white/10 bg-[#090C10]/95">
      <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
        <h2 className="font-mono text-[10px] font-semibold tracking-[0.12em] text-zinc-400 uppercase">
          GEOFENCE LOG
        </h2>
        <span className="border border-white/10 bg-white/[0.03] px-1.5 py-0.5 font-mono text-[10px] text-zinc-300 tabular-nums">
          {alerts.length}
        </span>
      </div>

      <div className="flex-1 divide-y divide-white/5 overflow-y-auto">
        {alerts.length === 0 ? (
          <p className="px-3 py-6 text-center font-mono text-[11px] text-zinc-500">
            NO BOUNDARY CROSSINGS RECORDED
          </p>
        ) : (
          alerts.map((alert) => {
            const isEntered = alert.eventType === 'ENTERED';
            const timeStr = new Date(alert.triggeredAt).toLocaleTimeString(
              'en-GB',
              {
                hour12: false,
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              }
            );

            return (
              <button
                key={alert.id}
                onClick={() => onSelectVessel(alert.vesselMmsi)}
                className={`flex w-full items-start gap-2.5 border-l-2 px-3 py-2 text-left transition-colors hover:bg-white/[0.04] ${
                  isEntered ? 'border-l-[#10B981]' : 'border-l-[#F59E0B]'
                }`}
              >
                <span
                  className={`mt-0.5 shrink-0 font-mono text-[10px] font-semibold tracking-[0.08em] ${
                    isEntered ? 'text-[#10B981]' : 'text-[#F59E0B]'
                  }`}
                >
                  {isEntered ? 'IN' : 'OUT'}
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-xs font-medium text-zinc-100">
                      {alert.vesselName || `MMSI ${alert.vesselMmsi}`}
                    </span>
                    <span className="shrink-0 font-mono text-[10px] text-zinc-500 tabular-nums">
                      {timeStr}
                    </span>
                  </div>
                  <p className="truncate font-mono text-[10px] text-zinc-400">
                    {alert.geofenceName}
                  </p>
                </div>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}
