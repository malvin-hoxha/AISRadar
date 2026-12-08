# AISRadar

Real-time AIS maritime vessel tracking, spatial geofencing, and historical trajectory visualization for the Gulf of Finland (Helsinki region).

**Live Deployment:** [https://aisradar.onrender.com](https://aisradar.onrender.com)

![AISRadar Preview](docs/AISRadar_Preview.png)

---

## Key Features

- **Scheduled AIS Telemetry Ingestion:** A BullMQ job scheduler (`ais-ingestion`) polls the Finnish Digitraffic open AIS API every 15 seconds for live vessel positions within a 40 km radius of Helsinki (`60.17°N, 25.05°E`) and caches static vessel metadata (name, ship type, destination) in memory with a 10-minute TTL.
- **PostgreSQL & PostGIS Spatial Storage:** Upserts latest vessel snapshots with `geometry(Point, 4326)` points, appends historical position logs (`vessel_position_logs`), and evaluates port boundary crossings using `ST_Contains` against `geometry(Polygon, 4326)` geofences.
- **Redis Caching & State Diffing:** Stores the latest live vessel snapshot under `vessels:latest` (120s TTL) for fast REST and WebSocket hydration, and tracks per-vessel geofence state in Redis to emit `ENTERED` / `EXITED` alerts only on state transitions.
- **Real-Time WebSocket Broadcasts:** Express + Socket.IO server immediately pushes the cached `vessels:update` snapshot on client connection and broadcasts `vessels:update` and `geofence:alerts` events after each ingestion cycle.
- **Interactive VTS / ECDIS Map Console:** React + MapLibre GL SPA displaying live rotated vessel symbols (moving, moored, selected), geofence polygons, historical track polylines, a target telemetry inspector, and a clickable geofence event log.

---

## System Architecture

```text
+-----------------------------------+
|  Digitraffic Open AIS API         |
|  - /api/ais/v1/locations (40km)   |
|  - /api/ais/v1/vessels (metadata) |
+-----------------+-----------------+
                  | HTTP GET (every 15s via BullMQ)
                  v
+-----------------------------------+       +-------------------------+
|  AIS Ingestion Worker (BullMQ)    |<----->|  Redis / Valkey         |
|  backend/src/services/            |       |  - BullMQ queue/jobs    |
|  ais-ingestion.service.ts         |       |  - vessels:latest (120s)|
+--------+-----------------+--------+       |  - Geofence state diff  |
         |                 |                +------------+------------+
         | Upsert vessels, |                             ^
         | logs, ST_Contains                             | Read cache
         v                 |                             |
+--------+-----------------+--------+                    |
|  PostgreSQL + PostGIS             |                    |
|  - vessels (Point, 4326)          |                    |
|  - vessel_position_logs           |                    |
|  - geofences (Polygon, 4326)      |                    |
|  - geofence_alerts                |                    |
+--------+--------------------------+                    |
         |                                               |
         +----------------------+------------------------+
                                |
                                v
+---------------------------------------------------------------+
|  Express 5 + Socket.IO Server (backend/src/index.ts)          |
|  - REST API: /health, /api/vessels, /api/geofences, /api/alerts|
|  - WebSocket: vessels:update, geofence:alerts                 |
|  - Production: Serves built Vite SPA from ./public            |
+-------------------------------+-------------------------------+
                                | HTTP + WebSocket
                                v
+---------------------------------------------------------------+
|  React 19 + MapLibre GL SPA (frontend/src/)                   |
|  - TanStack Query cache hydrated by REST + Socket.IO          |
|  - RadarMap, RadarHeader, VesselInspector, AlertsFeed         |
+---------------------------------------------------------------+
```

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4, MapLibre GL, TanStack Query, Socket.IO Client, Lucide React |
| **Backend** | Node.js 22, TypeScript, Express 5, Socket.IO 4, BullMQ 6 |
| **Database** | PostgreSQL 16 + PostGIS 3.4, Prisma ORM (`@prisma/client`, `@prisma/adapter-pg`) |
| **Cache / Queue** | Redis 7 / Valkey (`ioredis`, BullMQ) |
| **Data Source** | Finnish Transport Infrastructure Agency — Digitraffic Open AIS API |
| **Deployment** | Multi-stage Docker (`node:22-alpine`), Render |

---

## API & WebSocket Reference

### REST Endpoints

| Method | Endpoint | Description | Response / Parameters |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Health check | `{ status: "ok", timeStamp: string }` |
| `GET` | `/api/vessels` | Latest vessel snapshots | Reads `vessels:latest` from Redis; falls back to up to 200 recent rows from PostgreSQL `vessels`. |
| `GET` | `/api/vessels/:mmsi/track` | Historical trajectory for a vessel | `mmsi` (number). Returns up to 100 `vessel_position_logs` points ordered chronologically (`latitude`, `longitude`, `speedKnots`, `course`, `recordedAt`). |
| `GET` | `/api/geofences` | Active geofence polygons | Returns active `geofences` with PostGIS `ST_AsGeoJSON(area)` parsed into GeoJSON `geometry`. |
| `GET` | `/api/alerts` | Recent geofence crossing events | Returns up to 50 recent `geofence_alerts` ordered by `triggeredAt` descending (`ENTERED` / `EXITED`). |

### Socket.IO Events

| Event | Direction | Payload |
| :--- | :--- | :--- |
| `vessels:update` | Server -> Client | `LiveVesselDTO[]` — Emitted immediately on socket connection (from Redis cache) and after each 15s ingestion cycle. |
| `geofence:alerts` | Server -> Client | `TriggeredAlert[]` — Emitted after an ingestion cycle when one or more vessels cross a geofence boundary. |

---

## Project Structure

```text
AISRadar/
├── Dockerfile                        # 3-stage production build (frontend + backend)
├── .dockerignore
├── docker-compose.yml                # Local PostGIS + Redis services
├── backend/
│   ├── package.json
│   ├── tsconfig.json
│   ├── prisma.config.ts
│   ├── prisma/
│   │   ├── schema.prisma             # Vessel, VesselPositionLog, Geofence, GeofenceAlert
│   │   ├── seed.ts                   # Seeds South Harbor & Vuosaari Harbor geofences
│   │   └── migrations/
│   └── src/
│       ├── index.ts                  # Express + Socket.IO server, static SPA serving, graceful shutdown
│       ├── lib/
│       │   ├── prisma.ts             # PrismaClient with @prisma/adapter-pg
│       │   └── redis.ts              # ioredis client
│       ├── routes/
│       │   └── api.routes.ts         # /api/vessels, /api/geofences, /api/alerts
│       ├── services/
│       │   ├── ais-ingestion.service.ts  # Digitraffic polling, DB writes, Redis cache, BullMQ worker
│       │   ├── digitraffic.service.ts
│       │   └── geofence.service.ts   # PostGIS ST_Contains evaluation & Redis state diffing
│       └── types/
│           └── ais.types.ts
└── frontend/
    ├── index.html
    ├── package.json
    ├── tsconfig.json
    ├── vite.config.ts
    └── src/
        ├── App.tsx
        ├── main.tsx
        ├── index.css
        ├── hooks/
        │   └── useAisRadar.ts        # TanStack Query + Socket.IO state synchronization
        ├── types/
        │   └── ais.ts
        └── components/
            ├── RadarMap.tsx          # MapLibre GL map, vessel symbols, geofences, track polylines
            ├── RadarHeader.tsx       # Top-left tactical status strip
            ├── VesselInspector.tsx   # Bottom-left selected target telemetry readout
            └── AlertsFeed.tsx        # Top-right geofence event log
```

---

## Local Development Setup

### 1. Start PostgreSQL (PostGIS) and Redis

`docker-compose.yml` requires `POSTGRES_USER`, `POSTGRES_PASSWORD`, and `POSTGRES_DB` in a root `.env` file (or exported in your shell):

```bash
docker compose up -d
```

### 2. Configure Environment Variables

Create `backend/.env`:

```env
PORT=4000
DATABASE_URL="postgresql://<user>:<password>@localhost:5432/<db>"
REDIS_URL="redis://localhost:6379"
CORS_ORIGIN="http://localhost:5173"
```

Optionally create `frontend/.env` if your backend runs on a non-default URL (in Vite dev mode, `useAisRadar.ts` defaults to `http://localhost:4000` when `VITE_API_URL` is unset):

```env
VITE_API_URL=http://localhost:4000
```

### 3. Run Prisma Migrations & Seed Geofences

```bash
cd backend
npm install
npx prisma migrate deploy
npx prisma generate
npx tsx prisma/seed.ts
```

### 4. Start Backend & Frontend Dev Servers

In terminal 1 (backend):
```bash
cd backend
npm run dev
```

In terminal 2 (frontend):
```bash
cd frontend
npm install
npm run dev
```

The frontend will be available at `http://localhost:5173` and the backend at `http://localhost:4000`.

---

## Production Deployment

The root `Dockerfile` builds the entire application into a single production container:

1. **Stage 1 (`frontend-builder`):** Installs `frontend/` dependencies and runs `npm run build` (`tsc -b && vite build`), outputting static assets to `/app/frontend/dist`.
2. **Stage 2 (`backend-builder`):** Installs `backend/` dependencies, generates the Prisma Client (`npx prisma generate`), and compiles TypeScript (`npm run build`) to `/app/backend/dist`.
3. **Stage 3 (`runner`):** Copies the compiled backend, `node_modules`, `prisma/` schema & migrations, and places the built frontend into `./public`. On startup, it runs:
   ```sh
   npx prisma migrate deploy && node dist/index.js
   ```
   Express serves the static frontend from `./public` with a `/*splat` fallback to `index.html`, while handling `/health`, `/api/*`, and Socket.IO on the same origin.

### Production Environment Variables

| Variable | Required | Description |
| :--- | :--- | :--- |
| `PORT` | Yes | HTTP/WebSocket server port (defaults to `3001` if unset; `Dockerfile` exposes `4000`). |
| `DATABASE_URL` | Yes | PostgreSQL connection string with PostGIS enabled. |
| `REDIS_URL` | Yes | Redis / Valkey connection string used by `ioredis` and BullMQ. |
| `CORS_ORIGIN` | No | Allowed CORS origin (defaults to `http://localhost:5173` if unset). |
