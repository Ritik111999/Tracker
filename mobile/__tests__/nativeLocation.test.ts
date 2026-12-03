import {
  buildCirclePolygon,
  computeJourneyDistanceMeters,
  formatStopwatch,
} from '../src/lib/nativeLocation';

describe('nativeLocation helpers', () => {
  test('computeJourneyDistanceMeters sums path segments accurately', () => {
    const empty = computeJourneyDistanceMeters([]);
    expect(empty).toBe(0);

    const single = computeJourneyDistanceMeters([
      { lat: 15.5736, lng: 73.7407 },
    ]);
    expect(single).toBe(0);

    // Anjuna Beach to Chapora Fort (~3.3 km)
    const anjunaToChapora = computeJourneyDistanceMeters([
      { lat: 15.5736, lng: 73.7407 },
      { lat: 15.6033, lng: 73.7367 },
    ]);
    expect(anjunaToChapora).toBeGreaterThan(3000);
    expect(anjunaToChapora).toBeLessThan(3700);
  });

  test('formatStopwatch formats mm:ss and h:mm:ss cleanly', () => {
    expect(formatStopwatch(0)).toBe('00:00');
    expect(formatStopwatch(65)).toBe('01:05');
    expect(formatStopwatch(3661)).toBe('1:01:01');
  });

  test('buildCirclePolygon generates closed GeoJSON ring around center', () => {
    const ring = buildCirclePolygon(15.5736, 73.7407, 500, 24);
    expect(ring).toHaveLength(25);
    expect(ring[0][0]).toBeCloseTo(ring[24][0], 5);
    expect(ring[0][1]).toBeCloseTo(ring[24][1], 5);
  });
});
