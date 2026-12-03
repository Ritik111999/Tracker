import {
  buildOfflineEstimateRoute,
  formatBytes,
  formatRouteDistance,
  formatRouteDuration,
  getRouteBetweenPoints,
  inferDestinationCenter,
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
});

