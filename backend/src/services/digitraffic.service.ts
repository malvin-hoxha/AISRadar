import { type DigitrafficFeatureCollection, type VesselPosition } from '../types/ais.types.js'

const BASE_URL = 'https://meri.digitraffic.fi/api/ais/v1/locations';

export async function fetchLiveVessels(lat: number, lon: number, radiusKm: number):Promise<VesselPosition[]>{
    const url = `${BASE_URL}?latitude=${lat}&longitude=${lon}&radius=${radiusKm}`;
    const response = await fetch(url, {
        headers: {
            'Digitraffic-User': 'AISRadar-Portfolio',
        },
    });

    if (!response.ok) {
        throw new Error(
            `Digitraffic API error: ${response.status} ${response.statusText}`
        );
    }

    const data = (await response.json()) as DigitrafficFeatureCollection;

    return data.features.map((feature) => ({
        mmsi: feature.mmsi,
        longitude: feature.geometry.coordinates[0],
        latitude: feature.geometry.coordinates[1],
        speedKnots: feature.properties.sog,
        course: feature.properties.cog,
        heading: feature.properties.heading,
        timestamp: new Date(feature.properties.timestampExternal),
    }));
}