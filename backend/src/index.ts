import {fetchLiveVessels} from './services/digitraffic.service.js';

try {
    const vessels = await fetchLiveVessels(60.15, 24.95, 20);
    console.log(`Πλήθος πλοίων: ${vessels.length}`);
    console.table(vessels.slice(0, 5));
} catch (error) {
    console.log(error);
}