import {
  filterVisibleStations,
  GOA_APPROACH_CORRIDORS,
  mergeFuelStations,
  stationsAlongRoute,
  stationsNearCorridor,
  VERIFIED_GOA_FUEL_STATIONS,
  type FuelStation,
} from '../src/lib/goaFuelAndRoutes';
import {
  cacheAllGoaCorridors,
  getRouteBetweenPoints,
  OFFLINE_REGION_PRESETS,
} from '../src/lib/offlineMaps';

describe('goaFuelAndRoutes & corridor offline routing', () => {
  it('provides all 4 directional approach routes into Goa with valid highway geometry', () => {
    const directions = GOA_APPROACH_CORRIDORS.map(c => c.direction).sort();
    expect(directions).toEqual(['east', 'north', 'south', 'west']);

    for (const corridor of GOA_APPROACH_CORRIDORS) {
      expect(corridor.coordinates.length).toBeGreaterThanOrEqual(20);
      expect(corridor.distanceMeters).toBeGreaterThan(200_000);
      expect(corridor.durationSeconds).toBeGreaterThan(10_000);
    }
  });

  it('includes verified actual CNG and Petrol stations and supports Show/Off filtering', () => {
    const cngOnly = filterVisibleStations(VERIFIED_GOA_FUEL_STATIONS, true, false);
    const petrolOnly = filterVisibleStations(
      VERIFIED_GOA_FUEL_STATIONS,
      false,
      true,
    );
    const none = filterVisibleStations(VERIFIED_GOA_FUEL_STATIONS, false, false);
    const both = filterVisibleStations(VERIFIED_GOA_FUEL_STATIONS, true, true);

    expect(cngOnly.length).toBeGreaterThanOrEqual(8);
    expect(cngOnly.every(s => s.hasCng)).toBe(true);
    expect(petrolOnly.length).toBeGreaterThan(cngOnly.length);
    expect(none).toEqual([]);
    expect(both.length).toBe(VERIFIED_GOA_FUEL_STATIONS.length);
  });

  it('merges live Overpass stations without duplicating nearby verified CNG pumps', () => {
    const incoming: FuelStation[] = [
      {
        id: 'osm-live-999999',
        name: 'Indian Oil Pump',
        brand: 'Indian Oil',
        area: 'Panaji',
        hasCng: false,
        hasPetrol: true,
        hasDiesel: true,
        latitude: 15.4952,
        longitude: 73.83915,
        source: 'osm-live',
      },
      {
        id: 'osm-live-888888',
        name: 'Belagavi Highway CNG',
        brand: 'HPCL',
        area: 'Belagavi',
        hasCng: true,
        hasPetrol: true,
        hasDiesel: true,
        latitude: 15.8497,
        longitude: 74.4977,
        source: 'osm-live',
      },
    ];

    const merged = mergeFuelStations(VERIFIED_GOA_FUEL_STATIONS, incoming);
    const panajiMatches = merged.filter(s => s.id === 'cng-panaji-ktc');
    expect(panajiMatches).toHaveLength(1);
    // Preserves verified GNGPL CNG flag on overlapping Panaji KTC pump
    expect(panajiMatches[0].hasCng).toBe(true);
    // Appends genuinely new corridor station
    expect(merged.some(s => s.id === 'osm-live-888888')).toBe(true);
  });

  it('finds nearby fuel stations along Goa approach corridors', () => {
    const north = GOA_APPROACH_CORRIDORS.find(c => c.direction === 'north')!;
    const near = stationsNearCorridor(VERIFIED_GOA_FUEL_STATIONS, north, 25);
    expect(near.some(s => s.hasCng)).toBe(true);
    expect(near.some(s => s.hasPetrol)).toBe(true);
  });

  it('uses multi-waypoint corridor route when routing offline into Goa and caches corridors', async () => {
    const pune = { name: 'Pune', latitude: 18.5204, longitude: 73.8567 };
    const panaji = { name: 'Panaji, Goa', latitude: 15.4989, longitude: 73.8278 };

    const offlineRoute = await getRouteBetweenPoints(pune, panaji, 'driving', false);
    expect(offlineRoute.source).toBe('offline');
    expect(offlineRoute.coordinates.length).toBeGreaterThan(20);
    expect(offlineRoute.corridorTitle).toContain('Pune');

    const count = await cacheAllGoaCorridors(false, 'driving');
    expect(count).toBe(4);

    const cachedRoute = await getRouteBetweenPoints(pune, panaji, 'driving', false);
    expect(cachedRoute.source).toBe('cached');

    expect(OFFLINE_REGION_PRESETS.some(p => p.id === 'goa-north-corridor')).toBe(
      true,
    );
    expect(OFFLINE_REGION_PRESETS.some(p => p.id === 'goa-east-corridor')).toBe(
      true,
    );
    expect(OFFLINE_REGION_PRESETS.some(p => p.id === 'goa-south-corridor')).toBe(
      true,
    );
  });

  it('orders Petrol and CNG stops chronologically along any active route corridor', () => {
    const northCorridor = GOA_APPROACH_CORRIDORS.find(
      c => c.direction === 'north',
    )!;
    const stops = stationsAlongRoute(
      VERIFIED_GOA_FUEL_STATIONS,
      northCorridor.coordinates,
      6,
    );

    expect(stops.length).toBeGreaterThanOrEqual(5);
    // All returned stations are within 6 km perpendicular distance of the route
    expect(stops.every(s => s.distanceFromRouteKm <= 6)).toBe(true);
    // Ordered strictly from Start (Mumbai) -> End (Panaji)
    for (let i = 1; i < stops.length; i += 1) {
      expect(stops[i].kmAlongRoute).toBeGreaterThanOrEqual(
        stops[i - 1].kmAlongRoute,
      );
    }
    // Excludes far South Goa border station (Polem is ~65km south of Panaji)
    expect(stops.some(s => s.station.id === 'osm-1018582438')).toBe(false);
    // Includes Panaji KTC CNG & Colvale/Dhargalim NH-66 CNG stations on the route
    expect(stops.some(s => s.station.id === 'cng-panaji-ktc')).toBe(true);
    expect(stops.some(s => s.station.id === 'cng-dhargalim-quadros')).toBe(true);
  });
});
