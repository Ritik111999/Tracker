import {
  buildOfflineEstimateRoute,
  type ComputedRoute,
  computeNavigationProgress,
  formatBytes,
  formatRouteDistance,
  formatRouteDuration,
  getMapStyleOption,
  getRouteBetweenPoints,
  getRoutesBetweenPoints,
  inferDestinationCenter,
  MAP_STYLES,
  nearestOfflinePlace,
  OFFLINE_REGION_PRESETS,
  searchOfflinePlaces,
  toCoord,
} from '../src/lib/offlineMaps';

describe('offlineMaps helpers', () => {
  it('parses string and numeric coordinates safely', () => {
    expect(toCoord(15.5736)).toBe(15.5736);
    expect(toCoord('73.7407000')).toBe(73.7407);
    expect(toCoord('')).toBeNull();
    expect(toCoord(null)).toBeNull();
  });

  it('infers destination centers for Goa and fallback', () => {
    expect(inferDestinationCenter('North Goa').center).toEqual([73.755, 15.575]);
    expect(inferDestinationCenter('South Goa').center).toEqual([73.96, 15.16]);
    expect(inferDestinationCenter('Unknown').center).toEqual([73.8278, 15.4909]);
  });

  it('searches offline Goa places and finds nearest landmark', () => {
    const matches = searchOfflinePlaces('anjuna');
    expect(matches[0]?.id).toBe('anjuna');

    const nearest = nearestOfflinePlace(15.574, 73.741, 5);
    expect(nearest?.id).toBe('anjuna');
  });

  it('formats byte sizes cleanly', () => {
    expect(formatBytes(0)).toBe('0 KB');
    expect(formatBytes(512 * 1024)).toBe('512 KB');
    expect(formatBytes(5.5 * 1024 * 1024)).toBe('5.5 MB');
  });

  it('includes All India offline map preset and major Indian cities', () => {
    const india = OFFLINE_REGION_PRESETS.find(p => p.id === 'all-india');
    expect(india).toBeDefined();
    expect(india?.bounds).toEqual([68.1, 6.7, 97.4, 35.5]);
    expect(searchOfflinePlaces('mumbai')[0]?.id).toBe('mumbai');
    expect(searchOfflinePlaces('delhi')[0]?.id).toBe('delhi');
  });

  it('computes offline route estimates and formats distance and duration', async () => {
    const origin = { name: 'Panaji', latitude: 15.4989, longitude: 73.8278 };
    const dest = { name: 'Anjuna Beach', latitude: 15.5736, longitude: 73.7407 };

    const estimate = buildOfflineEstimateRoute(origin, dest, 'driving');
    expect(estimate.source).toBe('offline');
    expect(estimate.coordinates).toHaveLength(2);
    expect(estimate.distanceMeters).toBeGreaterThan(10000);

    const offlineResult = await getRouteBetweenPoints(origin, dest, 'driving', false);
    expect(offlineResult.source).toBe('offline');
    expect(formatRouteDistance(850)).toBe('850 m');
    expect(formatRouteDistance(22300)).toBe('22.3 km');
    expect(formatRouteDuration(1600)).toBe('27 min');
    expect(formatRouteDuration(5400)).toBe('1 hr 30 min');
  });

  it('provides verified map layer styles and multi-stop offline routes', async () => {
    expect(MAP_STYLES.map(s => s.id)).toEqual([
      'standard',
      'satellite',
      'dark',
      'clean',
    ]);
    expect(getMapStyleOption('satellite').label).toBe('Satellite');

    const nagpur = { name: 'Nagpur', latitude: 21.1458, longitude: 79.0882 };
    const pune = { name: 'Pune', latitude: 18.5204, longitude: 73.8567 };
    const panaji = { name: 'Panaji', latitude: 15.4989, longitude: 73.8278 };

    const routes = await getRoutesBetweenPoints(
      nagpur,
      panaji,
      'driving',
      false,
      [pune],
    );
    expect(routes).toHaveLength(1);
    expect(routes[0].stops).toHaveLength(1);
    expect(routes[0].coordinates.length).toBeGreaterThanOrEqual(3);
  });

  it('tracks turn-by-turn navigation step progression and arrival', () => {
    const sampleRoute: ComputedRoute = {
      origin: { name: 'Start', latitude: 15.5, longitude: 73.82 },
      destination: { name: 'End', latitude: 15.51, longitude: 73.83 },
      profile: 'driving',
      coordinates: [
        [73.82, 15.5],
        [73.825, 15.505],
        [73.83, 15.51],
      ],
      distanceMeters: 1500,
      durationSeconds: 180,
      source: 'osrm',
      steps: [
        {
          instruction: 'Head north',
          distanceMeters: 700,
          durationSeconds: 90,
          maneuverLocation: [73.82, 15.5],
        },
        {
          instruction: 'Turn right onto NH 66',
          distanceMeters: 800,
          durationSeconds: 90,
          maneuverLocation: [73.825, 15.505],
        },
        {
          instruction: 'Arrive at destination',
          distanceMeters: 0,
          durationSeconds: 0,
          maneuverLocation: [73.83, 15.51],
        },
      ],
    };

    const atTurn = computeNavigationProgress(15.505, 73.825, sampleRoute, 0);
    expect(atTurn.stepIndex).toBe(1);
    expect(atTurn.currentStep.instruction).toBe('Turn right onto NH 66');
    expect(atTurn.arrived).toBe(false);

    const atEnd = computeNavigationProgress(15.51, 73.83, sampleRoute, 1);
    expect(atEnd.stepIndex).toBe(2);
    expect(atEnd.arrived).toBe(true);
  });
});

