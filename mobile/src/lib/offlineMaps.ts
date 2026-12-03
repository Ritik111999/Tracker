import AsyncStorage from '@react-native-async-storage/async-storage';
import type { LngLat, LngLatBounds } from '@maplibre/maplibre-react-native';

export const OFFLINE_MAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty';

export const DEFAULT_GOA_CENTER: LngLat = [73.8278, 15.4909];
export const DEFAULT_INDIA_CENTER: LngLat = [78.9629, 20.5937];
export const DEFAULT_MAP_ZOOM = 10.5;

export interface OfflineRegionPreset {
  id: string;
  title: string;
  subtitle: string;
  bounds: LngLatBounds;
  minZoom: number;
  maxZoom: number;
}

export const OFFLINE_REGION_PRESETS: OfflineRegionPreset[] = [
  {
    id: 'all-india',
    title: 'All India (Highways & Cities)',
    subtitle: 'Entire India — states, national highways, rail & major cities',
    bounds: [68.1, 6.7, 97.4, 35.5],
    minZoom: 4,
    maxZoom: 8,
  },
  {
    id: 'all-goa',
    title: 'All Goa (Street Detail)',
    subtitle: 'Full Goa coastline, Mopa & Dabolim airports',
    bounds: [73.65, 14.88, 74.36, 15.82],
    minZoom: 9,
    maxZoom: 13,
  },
  {
    id: 'north-goa',
    title: 'North Goa (Street Detail)',
    subtitle: 'Anjuna, Baga, Calangute, Vagator, Mapusa & Panaji',
    bounds: [73.70, 15.44, 73.98, 15.78],
    minZoom: 9,
    maxZoom: 14,
  },
  {
    id: 'south-goa',
    title: 'South Goa (Street Detail)',
    subtitle: 'Colva, Benaulim, Margao, Agonda & Palolem',
    bounds: [73.85, 14.94, 74.22, 15.40],
    minZoom: 9,
    maxZoom: 14,
  },
];

export interface OfflinePlace {
  id: string;
  name: string;
  area: string;
  category: 'beach' | 'food' | 'transit' | 'market' | 'landmark';
  latitude: number;
  longitude: number;
}

export const OFFLINE_PLACES: OfflinePlace[] = [
  {
    id: 'anjuna',
    name: 'Anjuna Beach',
    area: 'North Goa',
    category: 'beach',
    latitude: 15.5736,
    longitude: 73.7407,
  },
  {
    id: 'vagator',
    name: 'Vagator & Chapora Fort',
    area: 'North Goa',
    category: 'landmark',
    latitude: 15.6033,
    longitude: 73.7367,
  },
  {
    id: 'thalassa',
    name: 'Thalassa, Siolim',
    area: 'North Goa',
    category: 'food',
    latitude: 15.6177,
    longitude: 73.7573,
  },
  {
    id: 'baga',
    name: 'Baga Beach & Tito’s Lane',
    area: 'North Goa',
    category: 'beach',
    latitude: 15.5553,
    longitude: 73.7517,
  },
  {
    id: 'calangute',
    name: 'Calangute Beach',
    area: 'North Goa',
    category: 'beach',
    latitude: 15.5439,
    longitude: 73.7553,
  },
  {
    id: 'candolim',
    name: 'Candolim & Fort Aguada',
    area: 'North Goa',
    category: 'landmark',
    latitude: 15.5122,
    longitude: 73.7634,
  },
  {
    id: 'arambol',
    name: 'Arambol Beach',
    area: 'North Goa',
    category: 'beach',
    latitude: 15.6868,
    longitude: 73.7042,
  },
  {
    id: 'morjim',
    name: 'Morjim & Ashwem',
    area: 'North Goa',
    category: 'beach',
    latitude: 15.6305,
    longitude: 73.7330,
  },
  {
    id: 'mapusa',
    name: 'Mapusa Market',
    area: 'North Goa',
    category: 'market',
    latitude: 15.5915,
    longitude: 73.8104,
  },
  {
    id: 'panaji',
    name: 'Panaji & Fontainhas',
    area: 'Central Goa',
    category: 'landmark',
    latitude: 15.4989,
    longitude: 73.8278,
  },
  {
    id: 'old-goa',
    name: 'Old Goa Churches',
    area: 'Central Goa',
    category: 'landmark',
    latitude: 15.5009,
    longitude: 73.9116,
  },
  {
    id: 'mopa',
    name: 'Mopa Airport (GOX)',
    area: 'North Goa',
    category: 'transit',
    latitude: 15.7313,
    longitude: 73.8682,
  },
  {
    id: 'dabolim',
    name: 'Dabolim Airport (GOI)',
    area: 'South Goa',
    category: 'transit',
    latitude: 15.3808,
    longitude: 73.8314,
  },
  {
    id: 'colva',
    name: 'Colva Beach',
    area: 'South Goa',
    category: 'beach',
    latitude: 15.2797,
    longitude: 73.9134,
  },
  {
    id: 'benaulim',
    name: 'Benaulim Beach',
    area: 'South Goa',
    category: 'beach',
    latitude: 15.2528,
    longitude: 73.9209,
  },
  {
    id: 'margao',
    name: 'Madgaon Railway Station',
    area: 'South Goa',
    category: 'transit',
    latitude: 15.2721,
    longitude: 73.9721,
  },
  {
    id: 'palolem',
    name: 'Palolem Beach',
    area: 'South Goa',
    category: 'beach',
    latitude: 15.0100,
    longitude: 74.0232,
  },
  {
    id: 'agonda',
    name: 'Agonda Beach',
    area: 'South Goa',
    category: 'beach',
    latitude: 15.0445,
    longitude: 73.9874,
  },
  {
    id: 'dudhsagar',
    name: 'Dudhsagar Falls',
    area: 'East Goa',
    category: 'landmark',
    latitude: 15.3144,
    longitude: 74.3143,
  },
  {
    id: 'mumbai',
    name: 'Mumbai',
    area: 'Maharashtra',
    category: 'landmark',
    latitude: 19.0760,
    longitude: 72.8777,
  },
  {
    id: 'pune',
    name: 'Pune',
    area: 'Maharashtra',
    category: 'landmark',
    latitude: 18.5204,
    longitude: 73.8567,
  },
  {
    id: 'nagpur',
    name: 'Nagpur',
    area: 'Maharashtra',
    category: 'landmark',
    latitude: 21.1458,
    longitude: 79.0882,
  },
  {
    id: 'bengaluru',
    name: 'Bengaluru',
    area: 'Karnataka',
    category: 'landmark',
    latitude: 12.9716,
    longitude: 77.5946,
  },
  {
    id: 'gokarna',
    name: 'Gokarna Beach',
    area: 'Karnataka',
    category: 'beach',
    latitude: 14.5479,
    longitude: 74.3188,
  },
  {
    id: 'hyderabad',
    name: 'Hyderabad',
    area: 'Telangana',
    category: 'landmark',
    latitude: 17.3850,
    longitude: 78.4867,
  },
  {
    id: 'chennai',
    name: 'Chennai',
    area: 'Tamil Nadu',
    category: 'landmark',
    latitude: 13.0827,
    longitude: 80.2707,
  },
  {
    id: 'pondicherry',
    name: 'Pondicherry',
    area: 'Puducherry',
    category: 'beach',
    latitude: 11.9416,
    longitude: 79.8083,
  },
  {
    id: 'kochi',
    name: 'Kochi',
    area: 'Kerala',
    category: 'landmark',
    latitude: 9.9312,
    longitude: 76.2673,
  },
  {
    id: 'delhi',
    name: 'New Delhi',
    area: 'Delhi NCR',
    category: 'landmark',
    latitude: 28.6139,
    longitude: 77.2090,
  },
  {
    id: 'jaipur',
    name: 'Jaipur',
    area: 'Rajasthan',
    category: 'landmark',
    latitude: 26.9124,
    longitude: 75.7873,
  },
  {
    id: 'udaipur',
    name: 'Udaipur',
    area: 'Rajasthan',
    category: 'landmark',
    latitude: 24.5854,
    longitude: 73.7125,
  },
  {
    id: 'ahmedabad',
    name: 'Ahmedabad',
    area: 'Gujarat',
    category: 'landmark',
    latitude: 23.0225,
    longitude: 72.5714,
  },
  {
    id: 'kolkata',
    name: 'Kolkata',
    area: 'West Bengal',
    category: 'landmark',
    latitude: 22.5726,
    longitude: 88.3639,
  },
  {
    id: 'manali',
    name: 'Manali',
    area: 'Himachal Pradesh',
    category: 'landmark',
    latitude: 32.2432,
    longitude: 77.1892,
  },
  {
    id: 'rishikesh',
    name: 'Rishikesh',
    area: 'Uttarakhand',
    category: 'landmark',
    latitude: 30.0869,
    longitude: 78.2676,
  },
];

const DESTINATION_CENTERS: Array<{ keywords: string[]; center: LngLat; zoom: number }> = [
  { keywords: ['north goa', 'anjuna', 'baga', 'calangute', 'vagator', 'mapusa'], center: [73.755, 15.575], zoom: 11.5 },
  { keywords: ['south goa', 'palolem', 'colva', 'margao', 'agonda', 'benaulim'], center: [73.96, 15.16], zoom: 11.2 },
  { keywords: ['goa', 'panaji', 'panjim'], center: DEFAULT_GOA_CENTER, zoom: 10.5 },
  { keywords: ['gokarna'], center: [74.3188, 14.5479], zoom: 12 },
  { keywords: ['mumbai'], center: [72.8777, 19.0760], zoom: 11 },
  { keywords: ['pune'], center: [73.8567, 18.5204], zoom: 11 },
  { keywords: ['bengaluru', 'bangalore'], center: [77.5946, 12.9716], zoom: 11 },
  { keywords: ['manali'], center: [77.1892, 32.2432], zoom: 12 },
  { keywords: ['rishikesh'], center: [78.2676, 30.0869], zoom: 12 },
  { keywords: ['jaipur'], center: [75.7873, 26.9124], zoom: 11.5 },
  { keywords: ['udaipur'], center: [73.7125, 24.5854], zoom: 12 },
  { keywords: ['pondicherry', 'puducherry'], center: [79.8083, 11.9416], zoom: 12 },
  { keywords: ['kochi', 'kerala', 'munnar'], center: [76.2673, 9.9312], zoom: 10.5 },
];

export function toCoord(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function inferDestinationCenter(destination?: string | null): {
  center: LngLat;
  zoom: number;
} {
  const lower = (destination ?? '').trim().toLowerCase();
  if (lower) {
    for (const item of DESTINATION_CENTERS) {
      if (item.keywords.some(k => lower.includes(k))) {
        return { center: item.center, zoom: item.zoom };
      }
    }
  }
  return { center: DEFAULT_GOA_CENTER, zoom: DEFAULT_MAP_ZOOM };
}

export function distanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function nearestOfflinePlace(
  latitude: number,
  longitude: number,
  maxDistanceKm = 15,
): OfflinePlace | null {
  let best: OfflinePlace | null = null;
  let bestDist = maxDistanceKm;
  for (const place of OFFLINE_PLACES) {
    const dist = distanceKm(latitude, longitude, place.latitude, place.longitude);
    if (dist <= bestDist) {
      bestDist = dist;
      best = place;
    }
  }
  return best;
}

export function searchOfflinePlaces(query: string): OfflinePlace[] {
  const q = query.trim().toLowerCase();
  if (!q) {
    return OFFLINE_PLACES;
  }
  return OFFLINE_PLACES.filter(
    place =>
      place.name.toLowerCase().includes(q) ||
      place.area.toLowerCase().includes(q) ||
      place.category.toLowerCase().includes(q),
  );
}

export interface SearchPlaceResult {
  id: string;
  name: string;
  subtitle: string;
  latitude: number;
  longitude: number;
  source: 'offline' | 'online';
}

export async function searchPlacesOnline(
  query: string,
): Promise<SearchPlaceResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) {
    return [];
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(
      trimmed,
    )}`;
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'GoaSplitMobile/1.0',
        Accept: 'application/json',
      },
    });
    if (!response.ok) {
      return [];
    }
    const rows = (await response.json()) as Array<{
      place_id: number;
      display_name: string;
      lat: string;
      lon: string;
    }>;
    const results: SearchPlaceResult[] = [];
    for (const row of rows) {
      const lat = Number(row.lat);
      const lon = Number(row.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
        continue;
      }
      const parts = row.display_name.split(',').map(p => p.trim());
      results.push({
        id: `osm-${row.place_id}`,
        name: parts[0] || row.display_name,
        subtitle: parts.slice(1, 3).join(', ') || 'OpenStreetMap',
        latitude: lat,
        longitude: lon,
        source: 'online',
      });
    }
    return results;
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 KB';
  }
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export interface PickedMapLocation {
  locationName: string;
  latitude: number;
  longitude: number;
}

type LocationPickListener = (picked: PickedMapLocation) => void;
const locationPickListeners = new Map<string, LocationPickListener>();

export function registerLocationPickListener(
  key: string,
  listener: LocationPickListener,
): () => void {
  locationPickListeners.set(key, listener);
  return () => {
    locationPickListeners.delete(key);
  };
}

export function emitLocationPicked(key: string, picked: PickedMapLocation): void {
  const listener = locationPickListeners.get(key);
  if (listener) {
    listener(picked);
  }
}

export type RouteProfile = 'driving' | 'bike' | 'walking';

export interface RoutePoint {
  name: string;
  latitude: number;
  longitude: number;
}

export interface RouteStep {
  instruction: string;
  distanceMeters: number;
  durationSeconds: number;
}

export interface ComputedRoute {
  origin: RoutePoint;
  destination: RoutePoint;
  profile: RouteProfile;
  coordinates: LngLat[];
  distanceMeters: number;
  durationSeconds: number;
  steps: RouteStep[];
  source: 'osrm' | 'cached' | 'offline';
}

const ROUTE_CACHE_KEY = '@goasplit/route-cache-v1';

function routeCacheKey(
  origin: RoutePoint,
  destination: RoutePoint,
  profile: RouteProfile,
): string {
  const r = (n: number) => n.toFixed(3);
  return `${profile}:${r(origin.latitude)},${r(origin.longitude)}->${r(destination.latitude)},${r(destination.longitude)}`;
}

function formatOsrmInstruction(step: {
  name?: string;
  maneuver?: { type?: string; modifier?: string };
}): string {
  const type = step.maneuver?.type ?? 'continue';
  const mod = step.maneuver?.modifier ? ` ${step.maneuver.modifier}` : '';
  const road = step.name ? ` onto ${step.name}` : '';
  if (type === 'depart') return `Head${mod}${road}`.trim();
  if (type === 'arrive') return 'Arrive at destination';
  if (type === 'roundabout' || type === 'rotary') return `Take roundabout${road}`;
  if (type === 'turn') return `Turn${mod}${road}`;
  return `${type.charAt(0).toUpperCase() + type.slice(1)}${mod}${road}`;
}

export function buildOfflineEstimateRoute(
  origin: RoutePoint,
  destination: RoutePoint,
  profile: RouteProfile,
): ComputedRoute {
  const straightKm = distanceKm(
    origin.latitude,
    origin.longitude,
    destination.latitude,
    destination.longitude,
  );
  // Estimate road distance (~1.25x straight-line distance) and speed per travel mode
  const roadMeters = Math.max(100, Math.round(straightKm * 1.25 * 1000));
  const speedKmh = profile === 'walking' ? 4.8 : profile === 'bike' ? 28 : 42;
  const durationSeconds = Math.max(
    60,
    Math.round(((roadMeters / 1000) / speedKmh) * 3600),
  );

  return {
    origin,
    destination,
    profile,
    coordinates: [
      [origin.longitude, origin.latitude],
      [destination.longitude, destination.latitude],
    ],
    distanceMeters: roadMeters,
    durationSeconds,
    steps: [
      {
        instruction: `Head from ${origin.name} toward ${destination.name}`,
        distanceMeters: roadMeters,
        durationSeconds,
      },
      {
        instruction: `Arrive at ${destination.name}`,
        distanceMeters: 0,
        durationSeconds: 0,
      },
    ],
    source: 'offline',
  };
}

async function readRouteCache(): Promise<Record<string, ComputedRoute>> {
  try {
    const raw = await AsyncStorage.getItem(ROUTE_CACHE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, ComputedRoute>) : {};
  } catch {
    return {};
  }
}

async function saveRouteToCache(key: string, route: ComputedRoute): Promise<void> {
  try {
    const existing = await readRouteCache();
    const keys = Object.keys(existing);
    if (keys.length >= 30) {
      delete existing[keys[0]];
    }
    existing[key] = route;
    await AsyncStorage.setItem(ROUTE_CACHE_KEY, JSON.stringify(existing));
  } catch {
    // Ignore storage quota errors
  }
}

export async function getRouteBetweenPoints(
  origin: RoutePoint,
  destination: RoutePoint,
  profile: RouteProfile,
  isOnline: boolean,
): Promise<ComputedRoute> {
  const key = routeCacheKey(origin, destination, profile);
  const osrmProfile =
    profile === 'walking' ? 'foot' : profile === 'bike' ? 'bike' : 'driving';

  if (isOnline) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    try {
      const url = `https://router.project-osrm.org/route/v1/${osrmProfile}/${origin.longitude},${origin.latitude};${destination.longitude},${destination.latitude}?overview=full&geometries=geojson&steps=true`;
      const response = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      if (response.ok) {
        const json = (await response.json()) as {
          code?: string;
          routes?: Array<{
            distance: number;
            duration: number;
            geometry?: { coordinates?: LngLat[] };
            legs?: Array<{
              steps?: Array<{
                distance: number;
                duration: number;
                name?: string;
                maneuver?: { type?: string; modifier?: string };
              }>;
            }>;
          }>;
        };
        const first = json.routes?.[0];
        if (json.code === 'Ok' && first?.geometry?.coordinates?.length) {
          const steps: RouteStep[] = (first.legs?.[0]?.steps ?? []).map(s => ({
            instruction: formatOsrmInstruction(s),
            distanceMeters: Math.round(s.distance),
            durationSeconds: Math.round(s.duration),
          }));
          const computed: ComputedRoute = {
            origin,
            destination,
            profile,
            coordinates: first.geometry.coordinates,
            distanceMeters: Math.round(first.distance),
            durationSeconds: Math.round(first.duration),
            steps,
            source: 'osrm',
          };
          await saveRouteToCache(key, computed);
          return computed;
        }
      }
    } catch {
      // Fall back to cache / offline estimate
    } finally {
      clearTimeout(timer);
    }
  }

  const cachedMap = await readRouteCache();
  if (cachedMap[key]) {
    return { ...cachedMap[key], origin, destination, source: 'cached' };
  }

  return buildOfflineEstimateRoute(origin, destination, profile);
}

export function formatRouteDistance(meters: number): string {
  if (!Number.isFinite(meters) || meters <= 0) {
    return '0 m';
  }
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  const km = meters / 1000;
  return km >= 100 ? `${Math.round(km)} km` : `${km.toFixed(1)} km`;
}

export function formatRouteDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return '1 min';
  }
  const mins = Math.max(1, Math.round(seconds / 60));
  if (mins < 60) {
    return `${mins} min`;
  }
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hours} hr ${rem} min` : `${hours} hr`;
}
