import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { io } from 'socket.io-client';
import type {
  LiveVessel,
  GeofencePolygon,
  GeofenceAlert,
  TrackPoint,
} from '../types/ais';

const API_URL = (
  import.meta.env.VITE_API_URL ??
  (import.meta.env.DEV ? 'http://localhost:4000' : '')
).replace(/\/$/, '');

async function fetchJson<T>(path: string): Promise<T> {
  const res = await fetch(`${API_URL}${path}`);
  if (!res.ok) throw new Error(`HTTP ${res.status} on ${path}`);
  return res.json();
}

export function useAisRadar() {
    const queryClient = useQueryClient();
    const [selectedMmsi, setSelectedMmsi] = useState<number | null>(null);
    const [isConnected, setIsConnected] = useState(false);

    // 1. Queries (initial hydration + single source of truth cache)
    const { data: vessels = [] } = useQuery({
        queryKey: ['vessels'],
        queryFn: () => fetchJson<LiveVessel[]>('/api/vessels'),
    });

    const { data: geofences = [] } = useQuery({
        queryKey: ['geofences'],
        queryFn: () => fetchJson<GeofencePolygon[]>('/api/geofences'),
        staleTime: Infinity, // Polygons rarely change during a session
    });

    const { data: alerts = [] } = useQuery({
        queryKey: ['alerts'],
        queryFn: () => fetchJson<GeofenceAlert[]>('/api/alerts'),
    });

    const { data: selectedTrack = [] } = useQuery({
        queryKey: ['vessel-track', selectedMmsi],
        queryFn: () => fetchJson<TrackPoint[]>(`/api/vessels/${selectedMmsi}/track`),
        enabled: selectedMmsi !== null,
    });

    // 2. Socket.io pushes live updates directly into TanStack Query cache
    useEffect(() => {
        const socket = io(API_URL || undefined, {
            transports: ['websocket', 'polling'],
        });

        socket.on('connect', () => setIsConnected(true));
        socket.on('disconnect', () => setIsConnected(false));

        socket.on('vessels:update', (updatedVessels: LiveVessel[]) => {
            queryClient.setQueryData(['vessels'], updatedVessels);
            queryClient.invalidateQueries({ queryKey: ['vessel-track'] });
        });

        socket.on('geofence:alerts', (incomingAlerts: GeofenceAlert[]) => {
            queryClient.setQueryData<GeofenceAlert[]>(['alerts'], (prev = []) =>
                [...incomingAlerts, ...prev].slice(0, 50)
            );
        });

        return () => {
            socket.disconnect();
        };
    }, [queryClient]);

    const selectedVessel = vessels.find((v) => v.mmsi === selectedMmsi) ?? null;

    return {
        vessels,
        geofences,
        alerts,
        selectedVessel,
        selectedTrack,
        selectVessel: setSelectedMmsi,
        isConnected,
    };
}
