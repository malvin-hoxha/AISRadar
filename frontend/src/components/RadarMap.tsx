import { useEffect, useRef, useState } from 'react';
import {
  Map,
  NavigationControl,
  setWorkerUrl,
  type GeoJSONSource,
} from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import type {
  LiveVessel,
  GeofencePolygon,
  TrackPoint,
} from '../types/ais';

setWorkerUrl(workerUrl);

interface RadarMapProps {
  vessels: LiveVessel[];
  geofences: GeofencePolygon[];
  selectedVessel: LiveVessel | null;
  selectedTrack: TrackPoint[];
  onSelectVessel: (mmsi: number | null) => void;
}

// Centered to frame both South Harbor and Vuosaari Harbor in Helsinki
const HELSINKI_CENTER: [number, number] = [25.05, 60.16];
const DARK_STYLE_URL = 'https://tiles.openfreemap.org/styles/dark';

function createVesselIcon(color: string) {
  const size = 36;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.translate(size / 2, size / 2);
  ctx.beginPath();
  ctx.moveTo(0, -14);  // Bow
  ctx.lineTo(10, 12);  // Starboard stern
  ctx.lineTo(0, 7);    // Stern notch
  ctx.lineTo(-10, 12); // Port stern
  ctx.closePath();

  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#0f172a';
  ctx.stroke();

  const imageData = ctx.getImageData(0, 0, size, size);
  return {
    width: size,
    height: size,
    data: imageData.data,
  };
}

export function RadarMap({
  vessels,
  geofences,
  selectedVessel,
  selectedTrack,
  onSelectVessel,
}: RadarMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<Map | null>(null);
  const onSelectRef = useRef(onSelectVessel);
  const [isMapReady, setIsMapReady] = useState(false);

  useEffect(() => {
    onSelectRef.current = onSelectVessel;
  }, [onSelectVessel]);

  // 1. Initialize MapLibre GL instance once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new Map({
      container: containerRef.current,
      style: DARK_STYLE_URL,
      center: HELSINKI_CENTER,
      zoom: 10.4,
    });

    map.addControl(new NavigationControl(), 'bottom-right');

    map.on('load', () => {
      map.addImage('vessel-moving', createVesselIcon('#38bdf8'));   // Sky blue
      map.addImage('vessel-moored', createVesselIcon('#94a3b8'));   // Slate gray
      map.addImage('vessel-selected', createVesselIcon('#f59e0b')); // Amber highlight

      // Geofences GeoJSON source + fill & outline layers
      map.addSource('geofences', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });

      map.addLayer({
        id: 'geofences-fill',
        type: 'fill',
        source: 'geofences',
        paint: {
          'fill-color': '#10b981',
          'fill-opacity': 0.16,
        },
      });

      map.addLayer({
        id: 'geofences-outline',
        type: 'line',
        source: 'geofences',
        paint: {
          'line-color': '#34d399',
          'line-width': 2,
          'line-dasharray': [2, 2],
        },
      });

      // Selected vessel historical track source + line layer
      map.addSource('vessel-track', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });

      map.addLayer({
        id: 'vessel-track-line',
        type: 'line',
        source: 'vessel-track',
        paint: {
          'line-color': '#f59e0b',
          'line-width': 3,
          'line-opacity': 0.85,
        },
      });

      // Live vessels GeoJSON source + rotated symbol layer
      map.addSource('vessels', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });

      map.addLayer({
        id: 'vessels-symbol',
        type: 'symbol',
        source: 'vessels',
        layout: {
          'icon-image': ['get', 'icon'],
          'icon-size': 0.85,
          'icon-rotate': ['get', 'rotation'],
          'icon-rotation-alignment': 'map',
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
      });

      // Click handlers for selecting / deselecting vessels
      map.on('click', 'vessels-symbol', (e) => {
        const feature = e.features?.[0];
        const mmsi = feature?.properties?.mmsi;
        if (typeof mmsi === 'number') {
          onSelectRef.current(mmsi);
        }
      });

      map.on('click', (e) => {
        const hit = map.queryRenderedFeatures(e.point, {
          layers: ['vessels-symbol'],
        });
        if (hit.length === 0) {
          onSelectRef.current(null);
        }
      });

      map.on('mouseenter', 'vessels-symbol', () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', 'vessels-symbol', () => {
        map.getCanvas().style.cursor = '';
      });

      setIsMapReady(true);
    });

    mapRef.current = map;

    return () => {
      setIsMapReady(false);
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // 2. Sync geofence polygons into MapLibre source
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isMapReady) return;

    const source = map.getSource('geofences') as GeoJSONSource | undefined;
    if (!source) return;

    source.setData({
      type: 'FeatureCollection',
      features: geofences.map((g) => ({
        type: 'Feature',
        properties: { id: g.id, name: g.name },
        geometry: g.geometry,
      })),
    });
  }, [geofences, isMapReady]);

  // 3. Sync live vessels into MapLibre source
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isMapReady) return;

    const source = map.getSource('vessels') as GeoJSONSource | undefined;
    if (!source) return;

    source.setData({
      type: 'FeatureCollection',
      features: vessels.map((v) => {
        const isSelected = selectedVessel?.mmsi === v.mmsi;
        const icon = isSelected
          ? 'vessel-selected'
          : v.sog > 0.5
          ? 'vessel-moving'
          : 'vessel-moored';

        return {
          type: 'Feature',
          properties: {
            mmsi: v.mmsi,
            name: v.name ?? `MMSI ${v.mmsi}`,
            icon,
            rotation: v.heading ?? v.cog ?? 0,
          },
          geometry: {
            type: 'Point',
            coordinates: [v.lon, v.lat],
          },
        };
      }),
    });
  }, [vessels, selectedVessel, isMapReady]);

  // 4. Sync selected vessel historical track polyline
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isMapReady) return;

    const source = map.getSource('vessel-track') as GeoJSONSource | undefined;
    if (!source) return;

    if (selectedTrack.length < 2) {
      source.setData({ type: 'FeatureCollection', features: [] });
      return;
    }

    source.setData({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'LineString',
            coordinates: selectedTrack.map((pt) => [pt.longitude, pt.latitude]),
          },
        },
      ],
    });
  }, [selectedTrack, isMapReady]);

  return <div ref={containerRef} className="h-full w-full" />;
}