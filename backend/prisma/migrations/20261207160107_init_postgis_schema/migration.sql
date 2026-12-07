-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "postgis";

-- CreateEnum
CREATE TYPE "AlertEventType" AS ENUM ('ENTERED', 'EXITED');

-- CreateTable
CREATE TABLE "vessels" (
    "mmsi" INTEGER NOT NULL,
    "name" TEXT,
    "ship_type" INTEGER,
    "destination" TEXT,
    "last_lat" DOUBLE PRECISION,
    "last_lon" DOUBLE PRECISION,
    "last_speed" DOUBLE PRECISION,
    "last_course" DOUBLE PRECISION,
    "last_heading" INTEGER,
    "last_location" geometry(Point, 4326),
    "last_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vessels_pkey" PRIMARY KEY ("mmsi")
);

-- CreateTable
CREATE TABLE "vessel_position_logs" (
    "id" BIGSERIAL NOT NULL,
    "vessel_mmsi" INTEGER NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "speed_knots" DOUBLE PRECISION NOT NULL,
    "course" DOUBLE PRECISION NOT NULL,
    "heading" INTEGER NOT NULL,
    "recorded_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vessel_position_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "geofences" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "area" geometry(Polygon, 4326) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "geofences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "geofence_alerts" (
    "id" TEXT NOT NULL,
    "vessel_mmsi" INTEGER NOT NULL,
    "geofence_id" TEXT NOT NULL,
    "event_type" "AlertEventType" NOT NULL,
    "triggered_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "geofence_alerts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "vessel_position_logs_vessel_mmsi_recorded_at_idx" ON "vessel_position_logs"("vessel_mmsi", "recorded_at");

-- CreateIndex
CREATE INDEX "geofence_alerts_triggered_at_idx" ON "geofence_alerts"("triggered_at");

-- AddForeignKey
ALTER TABLE "vessel_position_logs" ADD CONSTRAINT "vessel_position_logs_vessel_mmsi_fkey" FOREIGN KEY ("vessel_mmsi") REFERENCES "vessels"("mmsi") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "geofence_alerts" ADD CONSTRAINT "geofence_alerts_vessel_mmsi_fkey" FOREIGN KEY ("vessel_mmsi") REFERENCES "vessels"("mmsi") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "geofence_alerts" ADD CONSTRAINT "geofence_alerts_geofence_id_fkey" FOREIGN KEY ("geofence_id") REFERENCES "geofences"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateSpatialIndex
CREATE INDEX "vessels_last_location_idx" ON "vessels" USING GIST ("last_location");

-- CreateSpatialIndex
CREATE INDEX "geofences_area_idx" ON "geofences" USING GIST ("area");