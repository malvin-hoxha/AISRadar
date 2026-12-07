export interface DigitrafficFeatureCollection {
    dataUpdatedTime: string;
    features: DigitrafficFeature[];
}

interface DigitrafficFeature {
    mmsi: number,
    geometry: {
        type: 'Point',
        coordinates: [number, number]
    },
    properties: { 
        mmsi: number; 
        sog: number; 
        cog: number; 
        navStat: number; 
        heading: number; 
        timestampExternal: number;
    }
}

export interface VesselPosition {
    mmsi: number;
    longitude: number; 
    latitude: number;
    speedKnots: number;
    course: number;
    heading: number; 
    timestamp: Date;
}