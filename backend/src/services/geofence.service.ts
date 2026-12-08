import { prisma } from '../lib/prisma.js';
import { redis } from '../lib/redis.js';

interface MatchedGeofence { 
    id: string; 
    name: string; 
}

export interface TriggeredAlert { 
    id: string; 
    vesselMmsi: number; 
    vesselName: string | null; 
    geofenceId: string; 
    geofenceName: string; 
    eventType: 'ENTERED' | 'EXITED'; 
    triggeredAt: Date; 
}

export async function evaluateVesselGeofences(
    mmsi: number, vesselName: string | null, lat: number, lon: number
): Promise<TriggeredAlert[]> {
    // Step 1: Query PostGIS to find all active geofence polygons that currently contain the vessel's coordinates.
    // ST_MakePoint expects (longitude, latitude), and ST_SetSRID assigns SRID 4326 (WGS 84 GPS).
    // This query leverages the GIST spatial index on "area" for fast O(log N) lookups.
    const matched = await prisma.$queryRaw<MatchedGeofence[]>`
        SELECT "id", "name"
        FROM "geofences"
        WHERE "is_active" = true
            AND ST_Contains("area", ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326))
    `;

    // Step 2: Fetch the vessel's previous geofence memberships from Redis (O(1) in-memory Set lookup)
    // so we only trigger alerts on state transitions rather than every stationary position ping.
    const redisKey = `vessel:geofences:${mmsi}`;
    const previousIds = await redis.smembers(redisKey);
    const previousSet = new Set(previousIds);
    const currentSet = new Set(matched.map((gf) => gf.id));
    const alerts: TriggeredAlert[] = [];

    // Step 3a: Detect ENTERED events (present in PostGIS match now, absent from Redis state previously)
    for (const gf of matched) {
        if (!previousSet.has(gf.id)) {
            const created = await prisma.geofenceAlert.create({
                data: {
                    vesselMmsi: mmsi,
                    geofenceId: gf.id,
                    eventType: 'ENTERED',
                },
            });
            
            // Persist the new membership in Redis so subsequent pings inside the same zone don't re-trigger
            await redis.sadd(redisKey, gf.id);

            alerts.push({
                id: created.id,
                vesselMmsi: mmsi,
                vesselName,
                geofenceId: gf.id,
                geofenceName: gf.name,
                eventType: 'ENTERED',
                triggeredAt: created.triggeredAt,
            });
        }
    }

    // Step 3b: Detect EXITED events (present in Redis state previously, absent from PostGIS match now)
    for (const prevId of previousSet) {
        if (!currentSet.has(prevId)) {
            const geofence = await prisma.geofence.findUnique({
                where: { id: prevId },
                select: { name: true },
            });

            const created = await prisma.geofenceAlert.create({
                data: {
                    vesselMmsi: mmsi,
                    geofenceId: prevId,
                    eventType: 'EXITED',
                },
            });

            // Remove the geofence ID from Redis so a future re-entry will trigger a fresh ENTERED alert
            await redis.srem(redisKey, prevId);

            alerts.push({
                id: created.id,
                vesselMmsi: mmsi,
                vesselName,
                geofenceId: prevId,
                geofenceName: geofence?.name ?? 'Unknown Geofence',
                eventType: 'EXITED',
                triggeredAt: created.triggeredAt,
            });
        }
    }

    return alerts;
}