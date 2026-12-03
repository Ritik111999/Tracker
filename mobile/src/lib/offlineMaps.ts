import AsyncStorage from '@react-native-async-storage/async-storage';
import type { LngLat, LngLatBounds } from '@maplibre/maplibre-react-native';

import {
  GOA_APPROACH_CORRIDORS,
  type GoaApproachCorridor,
} from './goaFuelAndRoutes';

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
  {
    id: 'goa-north-corridor',
    title: 'North Entry · Sawantwadi–Kudal (NH-66)',
    subtitle: 'Mumbai / Konkan highway approach into North Goa & Mapusa',
    bounds: [73.60, 15.48, 73.92, 16.05],
    minZoom: 8,
    maxZoom: 12,
  },
  {
    id: 'goa-east-corridor',
    title: 'East Entry · Belagavi–Anmod–Ponda (NH-748)',
    subtitle: 'Pune / Kolhapur / Belagavi Ghat corridor into Ponda & Panaji',
    bounds: [73.85, 15.28, 74.56, 15.90],
    minZoom: 8,
    maxZoom: 12,
  },
  {
    id: 'goa-south-corridor',
    title: 'South Entry · Karwar–Canacona (NH-66)',
    subtitle: 'Bengaluru / Hubballi / Karwar coastal approach into South Goa',
    bounds: [73.88, 14.75, 74.22, 15.35],
    minZoom: 8,
    maxZoom: 12,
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

export interface SimpleHttpResponse {
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
}

export function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<SimpleHttpResponse> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let settled = false;

    const finishError = (err: Error) => {
      if (settled) return;
      settled = true;
      reject(err);
    };

    xhr.open((init.method || 'GET').toUpperCase(), url, true);
    xhr.timeout = timeoutMs;

    const hdrs = init.headers as Record<string, string> | undefined;
    if (hdrs) {
      for (const [k, v] of Object.entries(hdrs)) {
        if (typeof v === 'string') {
          xhr.setRequestHeader(k, v);
        }
      }
    }

    xhr.onload = () => {
      if (settled) return;
      settled = true;
      const status = typeof xhr.status === 'number' ? xhr.status : 0;
      if (status < 200 || status > 599) {
        reject(new Error(`HTTP transport error (${status})`));
        return;
      }
      const text = xhr.responseText ?? '';
      resolve({
        ok: status >= 200 && status < 300,
        status,
        json: async () => JSON.parse(text),
      });
    };

    xhr.onerror = () => finishError(new Error('Network request failed'));
    xhr.ontimeout = () =>
      finishError(new Error(`Request timed out after ${timeoutMs}ms`));
    xhr.onabort = () => finishError(new Error('Request aborted'));

    try {
      xhr.send(
        typeof init.body === 'string' ? init.body : undefined,
      );
    } catch (err) {
      finishError(err instanceof Error ? err : new Error(String(err)));
    }
  });
}

export async function searchPlacesOnline(
  query: string,
  biasLat = 20.5937,
  biasLng = 78.9629,
): Promise<SearchPlaceResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) {
    return [];
  }

  // Primary: Photon (fast OpenStreetMap autocomplete with zero Nominatim 629/429 blocks)
  try {
    const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(
      trimmed,
    )}&limit=12&lat=${biasLat.toFixed(4)}&lon=${biasLng.toFixed(4)}`;
    const photonRes = await fetchWithTimeout(
      photonUrl,
      {
        headers: {
          'User-Agent': 'GoaSplit/1.0',
          Accept: 'application/json',
        },
      },
      4500,
    );
    if (photonRes.ok) {
      const payload = (await photonRes.json()) as {
        features?: Array<{
          geometry?: { coordinates?: [number, number] };
          properties?: {
            osm_id?: number;
            osm_type?: string;
            osm_key?: string;
            osm_value?: string;
            name?: string;
            street?: string;
            locality?: string;
            district?: string;
            city?: string;
            county?: string;
            state?: string;
            countrycode?: string;
          };
        }>;
      };
      const seen = new Set<string>();
      const indiaFirst: SearchPlaceResult[] = [];
      const fallbackOther: SearchPlaceResult[] = [];

      for (const feat of payload.features ?? []) {
        const coords = feat.geometry?.coordinates;
        const p = feat.properties ?? {};
        if (!coords || coords.length < 2) continue;
        const [lng, lat] = coords;
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

        const name = (p.name || p.locality || p.street || p.city || '').trim();
        if (!name) continue;
        const subtitleParts = [
          p.street && p.street !== name ? p.street : '',
          p.locality && p.locality !== name ? p.locality : '',
          p.district && p.district !== name ? p.district : '',
          p.city && p.city !== name ? p.city : '',
          p.state ?? '',
        ].filter(Boolean);
        const dedupeKey = `${name.toLowerCase()}:${lat.toFixed(3)},${lng.toFixed(3)}`;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);

        const item: SearchPlaceResult = {
          id: `photon-${p.osm_type ?? 'N'}-${p.osm_id ?? dedupeKey}`,
          name,
          subtitle: subtitleParts.slice(0, 3).join(', ') || 'India',
          latitude: lat,
          longitude: lng,
          source: 'online',
        };
        if (p.countrycode === 'IN' || !p.countrycode) {
          indiaFirst.push(item);
        } else {
          fallbackOther.push(item);
        }
      }
      if (indiaFirst.length > 0) {
        return indiaFirst.slice(0, 8);
      }
      if (fallbackOther.length > 0) {
        return fallbackOther.slice(0, 6);
      }
    }
  } catch {
    // Fall back to Nominatim below
  }

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&countrycodes=in&limit=6&q=${encodeURIComponent(
      trimmed,
    )}`;
    const response = await fetchWithTimeout(
      url,
      {
        headers: {
          'User-Agent': 'TrackerMobile/1.0',
          Accept: 'application/json',
        },
      },
      5000,
    );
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
        subtitle: parts.slice(1, 3).join(', ') || 'India',
        latitude: lat,
        longitude: lon,
        source: 'online',
      });
    }
    return results;
  } catch {
    return [];
  }
}

export async function reverseGeocodeOnline(
  latitude: number,
  longitude: number,
): Promise<string | null> {
  // Primary: Photon reverse geocode
  try {
    const photonRes = await fetchWithTimeout(
      `https://photon.komoot.io/reverse?lat=${latitude}&lon=${longitude}`,
      {
        headers: {
          'User-Agent': 'GoaSplit/1.0',
          Accept: 'application/json',
        },
      },
      3000,
    );
    if (photonRes.ok) {
      const payload = (await photonRes.json()) as {
        features?: Array<{
          properties?: {
            name?: string;
            locality?: string;
            district?: string;
            city?: string;
            state?: string;
          };
        }>;
      };
      const p = payload.features?.[0]?.properties;
      if (p) {
        const locality = p.locality || p.district || p.name || '';
        const city = p.city || p.state || '';
        if (locality && city && locality !== city) {
          return `${locality}, ${city}`;
        }
        if (locality || city) {
          return locality || city;
        }
      }
    }
  } catch {
    // Fall back cleanly
  }

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&zoom=13`;
    const response = await fetchWithTimeout(
      url,
      {
        headers: {
          'User-Agent': 'TrackerMobile/1.0',
          Accept: 'application/json',
        },
      },
      3500,
    );
    if (!response.ok) {
      return null;
    }
    const payload = (await response.json()) as {
      address?: {
        suburb?: string;
        city?: string;
        town?: string;
        village?: string;
        state_district?: string;
        state?: string;
      };
      name?: string;
    };
    const addr = payload.address ?? {};
    const locality =
      addr.suburb || addr.town || addr.village || payload.name || '';
    const city = addr.city || addr.state_district || addr.state || '';
    if (locality && city && locality !== city) {
      return `${locality}, ${city}`;
    }
    return locality || city || null;
  } catch {
    return null;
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

export type MapStyleId = 'standard' | 'dark' | 'clean' | 'satellite';

export interface MapStyleOption {
  id: MapStyleId;
  label: string;
  description: string;
  accentColor: string;
  style: string | Record<string, unknown>;
}

const SATELLITE_RASTER_STYLE: Record<string, unknown> = {
  version: 8,
  name: 'Esri World Imagery',
  sources: {
    'esri-satellite': {
      type: 'raster',
      tiles: [
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      maxzoom: 18,
      attribution: 'Tiles © Esri',
    },
  },
  layers: [
    {
      id: 'esri-satellite-layer',
      type: 'raster',
      source: 'esri-satellite',
      minzoom: 0,
      maxzoom: 18,
    },
  ],
};

export const MAP_STYLES: MapStyleOption[] = [
  {
    id: 'standard',
    label: 'Default',
    description: 'Detailed roads, labels & POIs',
    accentColor: '#2563EB',
    style: OFFLINE_MAP_STYLE,
  },
  {
    id: 'satellite',
    label: 'Satellite',
    description: 'Aerial imagery view',
    accentColor: '#059669',
    style: SATELLITE_RASTER_STYLE,
  },
  {
    id: 'dark',
    label: 'Night',
    description: 'Dark canvas for night driving',
    accentColor: '#1E293B',
    style: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
  },
  {
    id: 'clean',
    label: 'Terrain Clean',
    description: 'Minimal high-contrast map',
    accentColor: '#64748B',
    style: 'https://tiles.openfreemap.org/styles/positron',
  },
];

export function getMapStyleOption(id: MapStyleId): MapStyleOption {
  return MAP_STYLES.find(item => item.id === id) ?? MAP_STYLES[0];
}

export type NearbyCategoryId =
  | 'restaurant'
  | 'atm'
  | 'hospital'
  | 'hotel'
  | 'fuel';

export interface NearbyPoi {
  id: string;
  category: NearbyCategoryId;
  name: string;
  subtitle: string;
  latitude: number;
  longitude: number;
  distanceMeters: number;
}

const NEARBY_QUERY_BY_CATEGORY: Record<NearbyCategoryId, string> = {
  restaurant: 'restaurant',
  atm: 'atm bank',
  hospital: 'hospital clinic',
  hotel: 'hotel',
  fuel: 'petrol cng pump',
};

const OVERPASS_POI_FILTER_BY_CATEGORY: Record<NearbyCategoryId, string> = {
  restaurant: '["amenity"~"restaurant|cafe|fast_food"]',
  atm: '["amenity"~"atm|bank"]',
  hospital: '["amenity"~"hospital|clinic|pharmacy"]',
  hotel: '["tourism"~"hotel|guest_house|resort|hostel"]',
  fuel: '["amenity"="fuel"]',
};

export async function searchNearbyCategoryOnline(
  category: NearbyCategoryId,
  latitude: number,
  longitude: number,
): Promise<NearbyPoi[]> {
  // Primary fast Photon bounded query (avoids Overpass 504 / Nominatim 629)
  try {
    const spanDeg = 0.14;
    const left = (longitude - spanDeg).toFixed(4);
    const right = (longitude + spanDeg).toFixed(4);
    const top = (latitude + spanDeg).toFixed(4);
    const bottom = (latitude - spanDeg).toFixed(4);
    const q = encodeURIComponent(NEARBY_QUERY_BY_CATEGORY[category]);
    const photonUrl = `https://photon.komoot.io/api/?q=${q}&lat=${latitude.toFixed(4)}&lon=${longitude.toFixed(4)}&bbox=${left},${bottom},${right},${top}&limit=25`;
    const pRes = await fetchWithTimeout(
      photonUrl,
      { headers: { 'User-Agent': 'GoaSplit/1.0', Accept: 'application/json' } },
      4500,
    );
    if (pRes.ok) {
      const payload = (await pRes.json()) as {
        features?: Array<{
          geometry?: { coordinates?: [number, number] };
          properties?: {
            osm_id?: number;
            name?: string;
            street?: string;
            locality?: string;
            city?: string;
            countrycode?: string;
          };
        }>;
      };
      const items: NearbyPoi[] = [];
      const seen = new Set<string>();
      for (const feat of payload.features ?? []) {
        const coords = feat.geometry?.coordinates;
        const p = feat.properties ?? {};
        if (!coords || coords.length < 2) continue;
        if (p.countrycode && p.countrycode !== 'IN') continue;
        const [lng, lat] = coords;
        const name = (p.name || p.locality || '').trim();
        if (!name) continue;
        const key = `${name.toLowerCase()}:${lat.toFixed(3)},${lng.toFixed(3)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        items.push({
          id: `photon-poi-${category}-${p.osm_id ?? key}`,
          category,
          name,
          subtitle: [p.street, p.locality, p.city].filter(Boolean).join(', ') || 'India',
          latitude: lat,
          longitude: lng,
          distanceMeters: Math.round(distanceKm(latitude, longitude, lat, lng) * 1000),
        });
      }
      if (items.length > 0) {
        return items.sort((a, b) => a.distanceMeters - b.distanceMeters).slice(0, 20);
      }
    }
  } catch {
    // Fall through to Overpass
  }

  try {
    const tagFilter = OVERPASS_POI_FILTER_BY_CATEGORY[category];
    const query = `[out:json][timeout:8];node${tagFilter}(around:7000,${latitude},${longitude});out 25;`;
    const res = await fetchWithTimeout(
      `https://overpass-api.de/api/interpreter?data=${encodeURIComponent(query)}`,
      {
        headers: {
          'User-Agent': 'GoaSplit/1.0',
          Accept: 'application/json',
        },
      },
      5500,
    );
    if (res.ok) {
      const payload = (await res.json()) as {
        elements?: Array<{
          id: number;
          lat?: number;
          lon?: number;
          tags?: Record<string, string>;
        }>;
      };
      const items: NearbyPoi[] = [];
      const seen = new Set<string>();
      for (const el of payload.elements ?? []) {
        if (typeof el.lat !== 'number' || typeof el.lon !== 'number') continue;
        const tags = el.tags ?? {};
        const name = (
          tags.name ||
          tags.brand ||
          tags.operator ||
          NEARBY_QUERY_BY_CATEGORY[category]
        ).trim();
        const key = `${name.toLowerCase()}:${el.lat.toFixed(3)},${el.lon.toFixed(3)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const subtitle =
          tags['addr:street'] ||
          tags['addr:suburb'] ||
          tags['addr:city'] ||
          tags.cuisine ||
          'Nearby OSM';
        items.push({
          id: `osm-poi-${category}-${el.id}`,
          category,
          name,
          subtitle,
          latitude: el.lat,
          longitude: el.lon,
          distanceMeters: Math.round(
            distanceKm(latitude, longitude, el.lat, el.lon) * 1000,
          ),
        });
      }
      if (items.length > 0) {
        return items.sort((a, b) => a.distanceMeters - b.distanceMeters).slice(0, 20);
      }
    }
  } catch {
    // Fall back to Nominatim viewbox search
  }

  const fetchBounded = async (spanDeg: number): Promise<NearbyPoi[]> => {
    try {
      const left = (longitude - spanDeg).toFixed(4);
      const right = (longitude + spanDeg).toFixed(4);
      const top = (latitude + spanDeg).toFixed(4);
      const bottom = (latitude - spanDeg).toFixed(4);
      const q = encodeURIComponent(NEARBY_QUERY_BY_CATEGORY[category]);
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&countrycodes=in&limit=16&bounded=1&viewbox=${left},${top},${right},${bottom}&q=${q}`;
      const res = await fetchWithTimeout(
        url,
        {
          headers: {
            'User-Agent': 'GoaSplit/1.0',
            Accept: 'application/json',
          },
        },
        5500,
      );
      if (!res.ok) return [];
      const payload = (await res.json()) as Array<{
        place_id: number;
        lat: string;
        lon: string;
        name?: string;
        display_name: string;
      }>;
      const seen = new Set<string>();
      const items: NearbyPoi[] = [];
      for (const item of payload) {
        const lat = Number(item.lat);
        const lng = Number(item.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
        const primaryName =
          item.name?.trim() || item.display_name.split(',')[0].trim();
        const dedupeKey = `${primaryName.toLowerCase()}:${lat.toFixed(3)},${lng.toFixed(3)}`;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);
        const subtitle = item.display_name
          .split(',')
          .slice(1, 4)
          .map(p => p.trim())
          .filter(Boolean)
          .join(', ');
        items.push({
          id: `poi-${category}-${item.place_id}`,
          category,
          name: primaryName,
          subtitle: subtitle || 'India',
          latitude: lat,
          longitude: lng,
          distanceMeters: Math.round(
            distanceKm(latitude, longitude, lat, lng) * 1000,
          ),
        });
      }
      return items.sort((a, b) => a.distanceMeters - b.distanceMeters);
    } catch {
      return [];
    }
  };

  const closeResults = await fetchBounded(0.12);
  if (closeResults.length > 0) {
    return closeResults;
  }
  return fetchBounded(0.32);
}

export interface RouteStep {
  instruction: string;
  distanceMeters: number;
  durationSeconds: number;
  maneuverLocation?: LngLat;
  maneuverType?: string;
  maneuverModifier?: string;
  roadName?: string;
}

export interface ComputedRoute {
  origin: RoutePoint;
  destination: RoutePoint;
  stops?: RoutePoint[];
  profile: RouteProfile;
  coordinates: LngLat[];
  distanceMeters: number;
  durationSeconds: number;
  steps: RouteStep[];
  source: 'osrm' | 'cached' | 'offline';
  corridorTitle?: string;
  label?: string;
}

const ROUTE_CACHE_KEY = '@goasplit/route-cache-v1';

function routeCacheKey(
  origin: RoutePoint,
  destination: RoutePoint,
  profile: RouteProfile,
  stops: RoutePoint[] = [],
): string {
  const r = (n: number) => n.toFixed(3);
  const stopsPart =
    stops.length > 0
      ? `|via:${stops.map(s => `${r(s.latitude)},${r(s.longitude)}`).join(';')}`
      : '';
  return `${profile}:${r(origin.latitude)},${r(origin.longitude)}->${r(destination.latitude)},${r(destination.longitude)}${stopsPart}`;
}

function formatOsrmInstruction(step: {
  name?: string;
  maneuver?: { type?: string; modifier?: string; location?: LngLat };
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

export function corridorToComputedRoute(
  corridor: GoaApproachCorridor,
  originOverride?: RoutePoint,
  destinationOverride?: RoutePoint,
  profile: RouteProfile = 'driving',
  source: 'osrm' | 'cached' | 'offline' = 'cached',
): ComputedRoute {
  const firstCoord = corridor.coordinates[0];
  const lastCoord = corridor.coordinates[corridor.coordinates.length - 1];
  const origin: RoutePoint = originOverride ?? {
    name: corridor.originName,
    latitude: firstCoord[1],
    longitude: firstCoord[0],
  };
  const destination: RoutePoint = destinationOverride ?? {
    name: corridor.destinationName,
    latitude: lastCoord[1],
    longitude: lastCoord[0],
  };

  const speedFactor = profile === 'walking' ? 8.5 : profile === 'bike' ? 1.35 : 1;
  const durationSeconds = Math.max(
    60,
    Math.round(corridor.durationSeconds * speedFactor),
  );

  return {
    origin,
    destination,
    profile,
    coordinates: corridor.coordinates,
    distanceMeters: corridor.distanceMeters,
    durationSeconds,
    steps: [
      {
        instruction: `Take ${corridor.highway} via ${corridor.waypoints.join(' → ')}`,
        distanceMeters: corridor.distanceMeters,
        durationSeconds,
      },
      {
        instruction: `Arrive at ${destination.name}`,
        distanceMeters: 0,
        durationSeconds: 0,
      },
    ],
    source,
    corridorTitle: corridor.title,
  };
}

function findMatchingGoaCorridor(
  origin: RoutePoint,
  destination: RoutePoint,
): { corridor: GoaApproachCorridor; reversed: boolean } | null {
  for (const corridor of GOA_APPROACH_CORRIDORS) {
    const start = corridor.coordinates[0];
    const end = corridor.coordinates[corridor.coordinates.length - 1];
    const forward =
      distanceKm(origin.latitude, origin.longitude, start[1], start[0]) <= 35 &&
      distanceKm(destination.latitude, destination.longitude, end[1], end[0]) <= 40;
    if (forward) {
      return { corridor, reversed: false };
    }
    const reversed =
      distanceKm(origin.latitude, origin.longitude, end[1], end[0]) <= 40 &&
      distanceKm(destination.latitude, destination.longitude, start[1], start[0]) <= 35;
    if (reversed) {
      return { corridor, reversed: true };
    }
  }
  return null;
}

export async function cacheAllGoaCorridors(
  isOnline: boolean,
  profile: RouteProfile = 'driving',
): Promise<number> {
  let cachedCount = 0;
  for (const corridor of GOA_APPROACH_CORRIDORS) {
    const first = corridor.coordinates[0];
    const last = corridor.coordinates[corridor.coordinates.length - 1];
    const origin: RoutePoint = {
      name: corridor.originName,
      latitude: first[1],
      longitude: first[0],
    };
    const destination: RoutePoint = {
      name: corridor.destinationName,
      latitude: last[1],
      longitude: last[0],
    };
    const key = routeCacheKey(origin, destination, profile);
    const fallbackRoute = corridorToComputedRoute(
      corridor,
      origin,
      destination,
      profile,
      'cached',
    );
    await saveRouteToCache(key, fallbackRoute);
    if (isOnline) {
      await getRouteBetweenPoints(origin, destination, profile, true).catch(
        () => undefined,
      );
    }
    cachedCount += 1;
  }
  return cachedCount;
}

export async function getRoutesBetweenPoints(
  origin: RoutePoint,
  destination: RoutePoint,
  profile: RouteProfile,
  isOnline: boolean,
  stops: RoutePoint[] = [],
): Promise<ComputedRoute[]> {
  const cleanStops = stops.filter(
    s => Number.isFinite(s.latitude) && Number.isFinite(s.longitude),
  );
  const key = routeCacheKey(origin, destination, profile, cleanStops);
  const osrmProfile =
    profile === 'walking' ? 'foot' : profile === 'bike' ? 'bike' : 'driving';

  if (isOnline) {
    try {
      const waypoints = [origin, ...cleanStops, destination];
      const coordsSegment = waypoints
        .map(p => `${p.longitude},${p.latitude}`)
        .join(';');
      const wantAlternatives = cleanStops.length === 0 ? 'true' : 'false';
      const url = `https://router.project-osrm.org/route/v1/${osrmProfile}/${coordsSegment}?overview=full&geometries=geojson&steps=true&alternatives=${wantAlternatives}`;
      const response = await fetchWithTimeout(
        url,
        {
          headers: { Accept: 'application/json' },
        },
        8000,
      );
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
                maneuver?: {
                  type?: string;
                  modifier?: string;
                  location?: LngLat;
                };
              }>;
            }>;
          }>;
        };
        const validRoutes = (json.routes ?? [])
          .filter(r => Boolean(r.geometry?.coordinates?.length))
          .slice(0, 3);
        if (json.code === 'Ok' && validRoutes.length > 0) {
          const primaryDistance = validRoutes[0].distance;
          const mapped: ComputedRoute[] = validRoutes.map((route, idx) => {
            const steps: RouteStep[] = (route.legs ?? []).flatMap(leg =>
              (leg.steps ?? []).map(s => ({
                instruction: formatOsrmInstruction(s),
                distanceMeters: Math.round(s.distance),
                durationSeconds: Math.round(s.duration),
                maneuverLocation: s.maneuver?.location,
                maneuverType: s.maneuver?.type,
                maneuverModifier: s.maneuver?.modifier,
                roadName: s.name || undefined,
              })),
            );
            let label = idx === 0 ? 'Fastest' : `Route ${idx + 1}`;
            if (idx > 0 && route.distance < primaryDistance * 0.98) {
              label = 'Shortest';
            }
            return {
              origin,
              destination,
              stops: cleanStops,
              profile,
              coordinates: route.geometry?.coordinates ?? [],
              distanceMeters: Math.round(route.distance),
              durationSeconds: Math.round(route.duration),
              steps,
              source: 'osrm',
              label,
            };
          });
          await saveRouteToCache(key, mapped[0]);
          return mapped;
        }
      }
    } catch {
      // Fall back to cache / offline estimate
    }
  }

  const cachedMap = await readRouteCache();
  if (cachedMap[key]) {
    return [
      {
        ...cachedMap[key],
        origin,
        destination,
        stops: cleanStops,
        source: 'cached',
        label: cachedMap[key].label ?? 'Cached',
      },
    ];
  }

  if (cleanStops.length > 0) {
    const chain = [origin, ...cleanStops, destination];
    const legRoutes: ComputedRoute[] = [];
    for (let i = 0; i < chain.length - 1; i += 1) {
      const legList = await getRoutesBetweenPoints(
        chain[i],
        chain[i + 1],
        profile,
        false,
        [],
      );
      legRoutes.push(legList[0]);
    }
    const mergedCoords: LngLat[] = [];
    const mergedSteps: RouteStep[] = [];
    let totalDistance = 0;
    let totalDuration = 0;
    legRoutes.forEach((leg, legIdx) => {
      totalDistance += leg.distanceMeters;
      totalDuration += leg.durationSeconds;
      leg.coordinates.forEach((coord, coordIdx) => {
        if (legIdx > 0 && coordIdx === 0) return;
        mergedCoords.push(coord);
      });
      mergedSteps.push(...leg.steps);
    });
    return [
      {
        origin,
        destination,
        stops: cleanStops,
        profile,
        coordinates: mergedCoords,
        distanceMeters: totalDistance,
        durationSeconds: totalDuration,
        steps: mergedSteps,
        source: 'offline',
        label: 'Offline',
      },
    ];
  }

  // Match nearby cached routes (handles minor GPS drift or road-snapped corridor endpoints).
  for (const entry of Object.values(cachedMap)) {
    if (
      entry.profile === profile &&
      !(entry.stops?.length) &&
      distanceKm(
        origin.latitude,
        origin.longitude,
        entry.origin.latitude,
        entry.origin.longitude,
      ) <= 2 &&
      distanceKm(
        destination.latitude,
        destination.longitude,
        entry.destination.latitude,
        entry.destination.longitude,
      ) <= 2
    ) {
      return [{ ...entry, origin, destination, source: 'cached' }];
    }
  }

  const corridorMatch = findMatchingGoaCorridor(origin, destination);
  if (corridorMatch) {
    const base = corridorToComputedRoute(
      corridorMatch.corridor,
      origin,
      destination,
      profile,
      'offline',
    );
    return [
      {
        ...base,
        coordinates: corridorMatch.reversed
          ? [...corridorMatch.corridor.coordinates].reverse()
          : corridorMatch.corridor.coordinates,
        label: 'Corridor',
      },
    ];
  }

  return [
    {
      ...buildOfflineEstimateRoute(origin, destination, profile),
      label: 'Direct Estimate',
    },
  ];
}

export async function getRouteBetweenPoints(
  origin: RoutePoint,
  destination: RoutePoint,
  profile: RouteProfile,
  isOnline: boolean,
  stops: RoutePoint[] = [],
): Promise<ComputedRoute> {
  const routes = await getRoutesBetweenPoints(
    origin,
    destination,
    profile,
    isOnline,
    stops,
  );
  return routes[0];
}

export interface NavigationProgress {
  stepIndex: number;
  currentStep: RouteStep;
  nextStep: RouteStep | null;
  distanceToManeuverMeters: number;
  remainingDistanceMeters: number;
  remainingDurationSeconds: number;
  arrived: boolean;
}

export function computeNavigationProgress(
  latitude: number,
  longitude: number,
  route: ComputedRoute,
  currentStepIndex: number,
): NavigationProgress {
  const fallbackStep: RouteStep = {
    instruction: `Follow route to ${route.destination.name}`,
    distanceMeters: route.distanceMeters,
    durationSeconds: route.durationSeconds,
  };
  const steps = route.steps.length > 0 ? route.steps : [fallbackStep];
  let stepIdx = Math.max(0, Math.min(currentStepIndex, steps.length - 1));

  // Advance step if the user is within 90 m of the next step's maneuver point
  for (let probe = stepIdx + 1; probe < Math.min(steps.length, stepIdx + 3); probe += 1) {
    const loc = steps[probe].maneuverLocation;
    if (!loc) continue;
    const distMeters = distanceKm(latitude, longitude, loc[1], loc[0]) * 1000;
    if (distMeters <= 90) {
      stepIdx = probe;
    }
  }

  const distToDestMeters = Math.round(
    distanceKm(
      latitude,
      longitude,
      route.destination.latitude,
      route.destination.longitude,
    ) * 1000,
  );

  const arrived =
    distToDestMeters <= 80 &&
    (steps.length <= 2 || stepIdx >= steps.length - 1);

  // Sum remaining distances from stepIdx onward, plus accurate distance to next maneuver
  let distanceToManeuverMeters = steps[stepIdx].distanceMeters;
  const upcomingLoc = steps[stepIdx + 1]?.maneuverLocation;
  if (upcomingLoc) {
    distanceToManeuverMeters = Math.round(
      distanceKm(latitude, longitude, upcomingLoc[1], upcomingLoc[0]) * 1000,
    );
  }

  let remainingDistanceMeters = 0;
  let remainingDurationSeconds = 0;
  for (let i = stepIdx; i < steps.length; i += 1) {
    remainingDistanceMeters += steps[i].distanceMeters;
    remainingDurationSeconds += steps[i].durationSeconds;
  }
  if (remainingDistanceMeters === 0) {
    remainingDistanceMeters = distToDestMeters;
  }

  return {
    stepIndex: stepIdx,
    currentStep: steps[stepIdx],
    nextStep: steps[stepIdx + 1] ?? null,
    distanceToManeuverMeters: Math.max(0, distanceToManeuverMeters),
    remainingDistanceMeters: Math.max(0, remainingDistanceMeters),
    remainingDurationSeconds: Math.max(0, remainingDurationSeconds),
    arrived,
  };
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
