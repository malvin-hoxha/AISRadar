import { prisma } from '../src/lib/prisma.js';

async function main() {
    // Make the seed script idempotent: clear existing records so re-running doesn't create duplicates
    console.log('[Seed] Clearing existing geofences...');
    await prisma.geofence.deleteMany();

    // Well-Known Text (WKT) polygons defining port boundaries.
    // Coordinates are ordered as (Longitude Latitude) and the final point repeats the first to close the ring.
    const southHarborWkt =
        'POLYGON((24.9480 60.1580, 24.9650 60.1580, 24.9650 60.1680, 24.9480 60.1680, 24.9480 60.1580))';
    const vuosaariHarborWkt =
        'POLYGON((25.1750 60.2000, 25.2150 60.2000, 25.2150 60.2220, 25.1750 60.2220, 25.1750 60.2000))';

    // Use $executeRaw because Prisma does not natively support PostGIS Unsupported("geometry") in .create().
    // ST_GeomFromText converts the WKT string into a spatial Polygon using SRID 4326 (standard GPS coordinates).
    await prisma.$executeRaw`
        INSERT INTO "geofences" ("id", "name", "description", "area", "is_active")
        VALUES (
            gen_random_uuid(),
            'Port of Helsinki - South Harbor',
            'Central passenger and ferry terminal area in Helsinki',
            ST_GeomFromText(${southHarborWkt}, 4326),
            true
        )
    `;

    await prisma.$executeRaw`
        INSERT INTO "geofences" ("id", "name", "description", "area", "is_active")
        VALUES (
            gen_random_uuid(),
            'Vuosaari Harbor (Cargo Terminal)',
            'Main commercial cargo and Ro-Ro port in eastern Helsinki',
            ST_GeomFromText(${vuosaariHarborWkt}, 4326),
            true
        )
    `;

    console.log('[Seed] Seeded 2 Helsinki port geofences successfully.');
}

main()
    .catch((err) => {
        console.error('[Seed] Error seeding database:', err);
        process.exit(1);
    })
    .finally(async () => {
        // Explicitly close the database connection pool so the CLI process exits cleanly
        await prisma.$disconnect();
    });