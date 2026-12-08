import { prisma } from '../lib/prisma.js';
import { redis } from '../lib/redis.js';
import { Queue, Worker } from 'bullmq';
import { evaluateVesselGeofences, type TriggeredAlert } from './geofence.service.js';

// Digitraffic open AIS endpoints:
// 1. Live GeoJSON positions within a 40km radius around Helsinki (60.17, 25.05)
const LOCATIONS_URL = 'https://meri.digitraffic.fi/api/ais/v1/locations?latitude=60.17&longitude=25.05&radius=40';

// 2. Static vessel metadata (ship name, IMO, ship type, destination)
const METADATA_URL = 'https://meri.digitraffic.fi/api/ais/v1/vessels';

interface DigitrafficFeature {
    mmsi: number;
    geometry: {
        type: 'Point';
        coordinates: [number, number]; // [longitude, latitude]
    };
    properties: {
        sog: number; // Speed Over Ground (knots)
        cog: number; // Course Over Ground (degrees)
        heading: number;
        navStat: number;
        timestampExternal: number; // Unix epoch in milliseconds
    };
}

interface DigitrafficMetadata {
    mmsi: number;
    name?: string;
    shipType?: number;
    destination?: string;
}

export interface LiveVesselDTO {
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

// In-memory cache for static vessel metadata (names, ship types) so we don't re-parse thousands of records unnecessarily
const metadataCache = new Map<number, DigitrafficMetadata>();
let lastMetadataFetch = 0;
const METADATA_TTL_MS = 10 * 60 * 1000; // Refresh static metadata every 10 minutes

async function refreshMetadataIfNeeded(headers: Record<string, string>): Promise<void> {
    const now = Date.now();
    if (metadataCache.size > 0 && now - lastMetadataFetch < METADATA_TTL_MS) {
        return;
    }

    const res = await fetch(METADATA_URL, { headers });
    if (!res.ok) {
        console.warn(`[AIS] Failed to fetch vessel metadata: ${res.status}`);
        return;
    }

    const vessels = (await res.json()) as DigitrafficMetadata[];
    for (const v of vessels) {
        if (v.mmsi) {
            metadataCache.set(v.mmsi, v);
        }
    }
    lastMetadataFetch = now;
    console.log(`[AIS] Cached metadata for ${metadataCache.size} vessels.`);
}

async function fetchLiveHelsinkiVessels(): Promise<LiveVesselDTO[]> {
    // Digitraffic requires a descriptive Digitraffic-User header for fair-use tracking
    const headers = {
        'Accept': 'application/json',
        'Accept-Encoding': 'gzip',
        'Digitraffic-User': 'AISRadar-Portfolio/1.0',
    };

    await refreshMetadataIfNeeded(headers);

    const res = await fetch(LOCATIONS_URL, { headers });
    if (!res.ok) {
        throw new Error(`Digitraffic locations API error: ${res.status}`);
    }

    const geojson = (await res.json()) as { features?: DigitrafficFeature[] };
    const features = geojson.features ?? [];

    return features.map((f) => {
        const [lon, lat] = f.geometry.coordinates;
        const meta = metadataCache.get(f.mmsi);
        const rawHeading = f.properties.heading;

        return {
            mmsi: f.mmsi,
            name: meta?.name?.trim() || null,
            shipType: meta?.shipType ?? null,
            destination: meta?.destination?.trim() || null,
            lat,
            lon,
            sog: f.properties.sog ?? 0,
            cog: f.properties.cog ?? 0,
            // In AIS protocol, heading 511 means "not available"
            heading: rawHeading === 511 ? null : rawHeading,
            navStatus: f.properties.navStat ?? null,
            timestamp: new Date(f.properties.timestampExternal || Date.now()).toISOString(),
        }
    });
}

export interface IngestionCallbacks {
    onVesselsUpdated?: (vessels: LiveVesselDTO[]) => void;
    onAlertsTriggered?: (alerts: TriggeredAlert[]) => void;
}

export async function runIngestionCycle(callbacks?: IngestionCallbacks): Promise<void> {
    const vessels = await fetchLiveHelsinkiVessels();
    const allNewAlerts: TriggeredAlert[] = [];

    for (const v of vessels) {
        // 1. Upsert latest vessel snapshot into PostgreSQL with PostGIS Point geometry
        await prisma.$executeRaw`
            INSERT INTO "vessels" (
                "mmsi", "name", "ship_type", "destination",
                "last_lat", "last_lon", "last_speed", "last_course", "last_heading",
                "last_location", "last_seen_at"
            )
            VALUES (
                ${v.mmsi}, ${v.name}, ${v.shipType}, ${v.destination},
                ${v.lat}, ${v.lon}, ${v.sog}, ${v.cog}, ${v.heading},
                ST_SetSRID(ST_MakePoint(${v.lon}, ${v.lat}), 4326),
                ${new Date(v.timestamp)}
            )
            ON CONFLICT ("mmsi") DO UPDATE SET
                "name" = COALESCE(EXCLUDED."name", "vessels"."name"),
                "ship_type" = COALESCE(EXCLUDED."ship_type", "vessels"."ship_type"),
                "destination" = COALESCE(EXCLUDED."destination", "vessels"."destination"),
                "last_lat" = EXCLUDED."last_lat",
                "last_lon" = EXCLUDED."last_lon",
                "last_speed" = EXCLUDED."last_speed",
                "last_course" = EXCLUDED."last_course",
                "last_heading" = EXCLUDED."last_heading",
                "last_location" = EXCLUDED."last_location",
                "last_seen_at" = EXCLUDED."last_seen_at"
        `;

        // 2. Append point to historical trajectory logs (used for vessel track polylines)
        await prisma.$executeRaw`
            INSERT INTO "vessel_position_logs" (
                "vessel_mmsi", "latitude", "longitude", "speed_knots", "course", "heading", "recorded_at"
            )
            VALUES (
                ${v.mmsi},
                ${v.lat},
                ${v.lon},
                ${v.sog},
                ${v.cog},
                ${v.heading ?? Math.round(v.cog)},
                ${new Date(v.timestamp)}
            )
        `;

        // 3. Evaluate spatial geofences (PostGIS ST_Contains + Redis state diff)
        const triggered = await evaluateVesselGeofences(v.mmsi, v.name, v.lat, v.lon);
        if (triggered.length > 0) {
            allNewAlerts.push(...triggered);
        }
    }

    // 4. Cache the full live snapshot in Redis for sub-millisecond REST API reads
    await redis.set('vessels:latest', JSON.stringify(vessels), 'EX', 120);

    console.log(
        `[AIS] Synced ${vessels.length} vessels | ${allNewAlerts.length} new geofence alerts`
    );

    // 5. Notify Socket.io layer if listeners are attached
    callbacks?.onVesselsUpdated?.(vessels);
    if (allNewAlerts.length > 0) {
        callbacks?.onAlertsTriggered?.(allNewAlerts);
    }
}

const AIS_QUEUE_NAME = 'ais-ingestion';

const bullConnection = {
  url: process.env.REDIS_URL || 'redis://localhost:6379',
};

export interface AisWorkerHandle {
  queue: Queue;
  worker: Worker;
}

export async function startAisIngestionWorker(
    callbacks: IngestionCallbacks,
    intervalMs = 15_000
): Promise<AisWorkerHandle> {
    const queue = new Queue(AIS_QUEUE_NAME, {
        connection: bullConnection,
        defaultJobOptions: {
            attempts: 3,
            backoff: { type: 'exponential', delay: 2000 },
            removeOnComplete: 50,
            removeOnFail: 100,
        }
    });

    const worker = new Worker(
        AIS_QUEUE_NAME,
            async () => {
                await runIngestionCycle(callbacks);
            },
            {
                connection: bullConnection,
                concurrency: 1,
            }
    );

    worker.on('failed', (job, err) => {
        console.error(`[BullMQ] AIS job ${job?.id} failed:`, err.message);
    });

    await queue.upsertJobScheduler(
        'helsinki-ais-poll',
        { every: intervalMs },
        { name: 'poll-digitraffic' }
    );

    console.log(`[BullMQ] AIS ingestion scheduler active (every ${intervalMs / 1000}s)`);

    return { queue, worker };
}