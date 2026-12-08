import { Router, type Request, type Response } from 'express';
import { prisma } from '../lib/prisma.js';
import { redis } from '../lib/redis.js';

export const apiRouter = Router();

// 1. GET /api/vessels - Fast initial snapshot from Redis cache (with PostgreSQL fallback)
apiRouter.get('/vessels', async (_req: Request, res: Response) => {
    try {
        const cached = await redis.get('vessels:latest');
        if (cached) {
            res.json(JSON.parse(cached));
            return;
        }

        // Fallback to PostgreSQL if Redis cache expired or is empty
        const vessels = await prisma.vessel.findMany({
            orderBy: { lastSeenAt: 'desc' },
            take: 200,
        });

        const formatted = vessels.map((v) => ({
            mmsi: v.mmsi,
            name: v.name,
            shipType: v.shipType,
            destination: v.destination,
            lat: v.lastLat,
            lon: v.lastLon,
            sog: v.lastSpeed ?? 0,
            cog: v.lastCourse ?? 0,
            heading: v.lastHeading,
            navStatus: null,
            timestamp: v.lastSeenAt.toISOString(),
        }));

        res.json(formatted);
    } catch (err) {
        console.error('[API] GET /vessels error:', err);
        res.status(500).json({ error: 'Failed to fetch vessels' });
    }
});

// 2. GET /api/vessels/:mmsi/track - Historical trajectory points for a selected vessel
apiRouter.get('/vessels/:mmsi/track', async (req: Request, res: Response) => {
    const mmsi = Number(req.params.mmsi);
    if (Number.isNaN(mmsi)) {
        res.status(400).json({error: 'Invalid MMSI parameter'});
        return;
    }

    try {
        const logs = await prisma.vesselPositionLog.findMany({
            where: { vesselMmsi: mmsi },
            orderBy: { recordedAt: 'desc' },
            take: 100,
            select: {
                latitude: true,
                longitude: true,
                speedKnots: true,
                course: true,
                recordedAt: true,
            }
        });

        // Reverse to chronological order (oldest -> newest) for map polyline rendering
        res.json(logs.reverse());
    } catch (err) {
        console.error(`[API] GET /vessels/${mmsi}/track error:`, err);
        res.status(500).json({ error: 'Failed to fetch vessel track' });
    }
});

// 3. GET /api/geofences - Active geofence polygons exported as GeoJSON via PostGIS
apiRouter.get('/geofences', async (_req: Request, res: Response) => {
    try {
        const rows = await prisma.$queryRaw<
            Array<{
                id: string;
                name: string;
                description: string | null;
                geojson: string;
            }>
        >`
            SELECT
                "id",
                "name",
                "description",
                ST_AsGeoJSON("area") AS "geojson"
            FROM "geofences"
            WHERE "is_active" = true
        `;

        const geofences = rows.map((row) => ({
            id: row.id,
            name: row.name,
            description: row.description,
            geometry: JSON.parse(row.geojson)
        }));

        res.json(geofences);
    } catch (err) {
        console.error('[API] GET /geofences error:', err);
        res.status(500).json({ error: 'Failed to fetch geofences' });
    }
});

// 4. GET /api/alerts - Recent geofence entry/exit events
apiRouter.get('/alerts', async (_req: Request, res: Response) => {
    try {
        const alerts = await prisma.geofenceAlert.findMany({
            orderBy: { triggeredAt: 'desc' },
            take: 50,
            include: {
                vessel: { select: { name: true } },
                geofence: { select: { name: true } },
            },
        });

        const formatted = alerts.map((a) => ({
            id: a.id,
            vesselMmsi: a.vesselMmsi,
            vesselName: a.vessel.name,
            geofenceId: a.geofenceId,
            geofenceName: a.geofence.name,
            eventType: a.eventType,
            triggeredAt: a.triggeredAt.toISOString(),
        }));

        res.json(formatted);
    } catch (err) {
        console.error('[API] GET /alerts error:', err);
        res.status(500).json({ error: 'Failed to fetch alerts' });
    }
});