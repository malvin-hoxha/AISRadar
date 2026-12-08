import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { apiRouter } from './routes/api.routes.js';
import { prisma } from './lib/prisma.js';
import { redis } from './lib/redis.js';
import { startAisIngestionWorker } from './services/ais-ingestion.service.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3001;
const CORS_ORIGIN = (process.env.CORS_ORIGIN || 'http://localhost:5173').replace(/\/$/, '');

const app = express();
const httpServer = createServer(app);

const io = new Server(httpServer, {
    cors: {
        origin: CORS_ORIGIN,
        methods: ['GET','POST']
    }
});

app.use(cors({ origin: CORS_ORIGIN }));
app.use(express.json());

// Health check & REST API routes
app.get('/health', (_req, res) => {
    res.json({status: 'ok', timeStamp: new Date().toISOString()});
});

app.use('/api', apiRouter);

// Serve built frontend in production
const publicDir = path.join(__dirname, '../public');
if (fs.existsSync(publicDir)) {
    app.use(express.static(publicDir));
    app.get('/*splat', (_req, res) => {
        res.sendFile(path.join(publicDir, 'index.html'));
    });
}

// WebSocket connection handler
io.on('connection', async (socket) => {
    console.log(`[WS] Client connected: ${socket.id}`);

    // Immediately push cached vessels so the map renders without waiting 15s
    try {
        const cached = await redis.get('vessels:latest');
        if(cached) {
            socket.emit('vessels:update', JSON.parse(cached));
        }
    } catch (err) {
        console.error('[WS] Failed to send initial cached snapshot:', err);
    }

    socket.on('disconnect', () => {
        console.log(`[WS] Client disconnected: ${socket.id}`);
    });
});

// Start background AIS ingestion worker & broadcast updates via Socket.io
const aisWorkerHandle = await startAisIngestionWorker(
    {
        onVesselsUpdated: (vessels) => {
            io.emit('vessels:update', vessels);
        },
        onAlertsTriggered: (alerts) => {
            io.emit('geofence:alerts', alerts);
        },
    },
    15_000
);

httpServer.listen(PORT, () => {
    console.log(`[Server] AISRadar backend running on http://localhost:${PORT}`);
});

// Graceful shutdown
async function shutdown(signal: string) {
    console.log(`\n[Server] Received ${signal}, shutting down gracefully...`);
    await aisWorkerHandle.worker.close();
    await aisWorkerHandle.queue.close();
    io.close();
    await prisma.$disconnect();
    redis.disconnect();
    process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));