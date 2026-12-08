import { useAisRadar } from './hooks/useAisRadar';
import { RadarMap } from './components/RadarMap';
import { RadarHeader } from './components/RadarHeader';
import { VesselInspector } from './components/VesselInspector';
import { AlertsFeed } from './components/AlertsFeed';

export function App() {
  const {
    vessels,
    geofences,
    alerts,
    selectedVessel,
    selectedTrack,
    selectVessel,
    isConnected,
  } = useAisRadar();

  const movingVessels = vessels.filter((v) => v.sog > 0.5).length;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-slate-950 text-slate-100">
      <RadarMap
        vessels={vessels}
        geofences={geofences}
        selectedVessel={selectedVessel}
        selectedTrack={selectedTrack}
        onSelectVessel={selectVessel}
      />

      <RadarHeader
        totalVessels={vessels.length}
        movingVessels={movingVessels}
        zoneCount={geofences.length}
        isConnected={isConnected}
      />

      {selectedVessel && (
        <VesselInspector
          vessel={selectedVessel}
          trackPointsCount={selectedTrack.length}
          onClose={() => selectVessel(null)}
        />
      )}

      <AlertsFeed alerts={alerts} onSelectVessel={selectVessel} />
    </div>
  );
}

export default App;
