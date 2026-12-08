export interface LiveVessel {
  mmsi: number;
  name: string | null;
  shipType: number | null;
  destination: string | null;
  lat: number;
  lon: number;
  sog: number;
  cog: number;
  heading: number | null;
  navStatus: number | null;
  timestamp: string;
}

export interface TrackPoint {
  latitude: number;
  longitude: number;
  speedKnots: number;
  course: number;
  recordedAt: string;
}

export interface GeofencePolygon {
  id: string;
  name: string;
  description: string | null;
  geometry: {
    type: 'Polygon';
    coordinates: number[][][];
  };
}

export interface GeofenceAlert {
  id: string;
  vesselMmsi: number;
  vesselName: string | null;
  geofenceId: string;
  geofenceName: string;
  eventType: 'ENTERED' | 'EXITED';
  triggeredAt: string;
}