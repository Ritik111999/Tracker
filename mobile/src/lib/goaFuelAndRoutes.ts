import AsyncStorage from '@react-native-async-storage/async-storage';
import type { LngLat, LngLatBounds } from '@maplibre/maplibre-react-native';
import { fetchWithTimeout } from './offlineMaps';

export type GoaCorridorDirection = 'north' | 'east' | 'south' | 'west';
export type FuelTypeFilter = 'cng' | 'petrol';
export type MapConnectivityMode = 'auto' | 'online' | 'offline';

export interface GoaApproachCorridor {
  id: string;
  direction: GoaCorridorDirection;
  title: string;
  subtitle: string;
  highway: string;
  originName: string;
  destinationName: string;
  color: string;
  distanceMeters: number;
  durationSeconds: number;
  waypoints: string[];
  coordinates: LngLat[];
}

export interface FuelStation {
  id: string;
  name: string;
  brand: string;
  area: string;
  hasCng: boolean;
  hasPetrol: boolean;
  hasDiesel: boolean;
  latitude: number;
  longitude: number;
  source: 'verified' | 'osm-live' | 'cached';
  note?: string;
}

export interface RouteFuelStop {
  station: FuelStation;
  distanceFromRouteKm: number;
  kmAlongRoute: number;
}

const FUEL_CACHE_KEY = '@goasplit/fuel-stations-cache-v1';
const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
];

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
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

export const GOA_APPROACH_CORRIDORS: GoaApproachCorridor[] = [
  {
    id: 'goa-north-nh66',
    direction: 'north',
    title: 'North · Mumbai / NH-66 Konkan',
    subtitle: 'Mumbai → Panvel → Chiplun → Sawantwadi → Pernem → Mapusa → Panaji',
    highway: 'NH-66 (Mumbai–Goa Highway)',
    originName: 'Mumbai',
    destinationName: 'Panaji, Goa',
    color: '#2563EB',
    distanceMeters: 544317,
    durationSeconds: 25189,
    waypoints: ['Mumbai', 'Chiplun', 'Kudal', 'Sawantwadi', 'Mapusa', 'Panaji'],
    coordinates: [
      [72.877671, 19.07596],
      [73.019689, 19.066945],
      [73.13408, 18.968934],
      [73.094401, 18.750785],
      [73.046353, 18.710872],
      [73.193139, 18.483629],
      [73.337335, 18.103362],
      [73.462249, 18.096476],
      [73.39973, 17.710414],
      [73.516868, 17.532262],
      [73.548186, 17.188011],
      [73.45078, 17.117373],
      [73.403995, 17.020135],
      [73.530617, 16.9157],
      [73.586354, 16.745545],
      [73.524433, 16.643673],
      [73.629239, 16.561659],
      [73.720139, 16.32155],
      [73.689028, 16.003571],
      [73.869639, 15.81467],
      [73.806517, 15.735196],
      [73.839223, 15.656955],
      [73.810391, 15.591472],
      [73.827864, 15.498891],
    ],
  },
  {
    id: 'goa-east-nh748',
    direction: 'east',
    title: 'East · Pune / Kolhapur / Belagavi',
    subtitle: 'Pune → Satara → Kolhapur → Belagavi → Anmod / Ponda → Panaji',
    highway: 'NH-48 & NH-748 (Ghat Route)',
    originName: 'Pune',
    destinationName: 'Panaji, Goa',
    color: '#0D9488',
    distanceMeters: 488530,
    durationSeconds: 24827,
    waypoints: ['Pune', 'Kolhapur', 'Belagavi', 'Ponda', 'Panaji'],
    coordinates: [
      [73.856481, 18.520374],
      [73.817212, 18.46625],
      [73.856612, 18.390223],
      [73.852191, 18.325989],
      [73.885087, 18.25929],
      [73.948178, 18.198807],
      [74.027723, 18.021182],
      [73.995002, 18.002124],
      [73.955209, 17.836787],
      [74.025634, 17.72036],
      [74.015555, 17.628611],
      [74.079148, 17.505905],
      [74.100967, 17.397556],
      [74.179499, 17.274126],
      [74.188048, 17.132432],
      [74.258895, 17.009895],
      [74.29735, 16.887812],
      [74.280259, 16.708631],
      [74.243337, 16.705006],
      [74.307627, 16.609805],
      [74.371985, 16.397931],
      [74.405187, 16.364732],
      [74.394353, 16.34817],
      [74.51808, 16.21125],
      [74.513294, 16.053324],
      [74.531293, 16.031679],
      [74.504956, 15.995726],
      [74.527531, 15.926925],
      [74.497431, 15.849995],
      [74.486838, 15.80709],
      [74.361879, 15.689416],
      [74.210629, 15.696512],
      [74.111438, 15.646874],
      [74.119336, 15.612302],
      [74.070525, 15.613436],
      [74.021922, 15.583437],
      [74.004275, 15.400276],
      [74.000933, 15.342315],
      [73.926676, 15.371121],
      [73.827864, 15.498891],
    ],
  },
  {
    id: 'goa-south-karwar',
    direction: 'south',
    title: 'South · Bengaluru / Hubballi / Karwar',
    subtitle: 'Bengaluru → Hubballi → Karwar → Canacona → Margao → Panaji',
    highway: 'NH-48 & NH-66 (Southern Entry)',
    originName: 'Bengaluru',
    destinationName: 'Panaji, Goa',
    color: '#7C3AED',
    distanceMeters: 675853,
    durationSeconds: 31430,
    waypoints: ['Bengaluru', 'Hubballi', 'Karwar', 'Canacona', 'Panaji'],
    coordinates: [
      [77.594697, 12.971848],
      [77.551206, 13.022253],
      [77.387971, 13.09567],
      [77.142098, 13.315813],
      [77.011475, 13.496874],
      [76.885011, 13.751481],
      [76.631788, 13.927641],
      [76.47035, 14.172051],
      [76.46084, 14.217143],
      [76.410824, 14.265074],
      [76.344496, 14.262793],
      [76.184021, 14.370319],
      [76.016094, 14.39969],
      [75.955708, 14.437909],
      [75.925599, 14.429781],
      [75.78418, 14.487927],
      [75.763759, 14.535907],
      [75.63203, 14.59603],
      [75.515645, 14.706611],
      [75.384953, 14.784886],
      [75.153932, 15.076011],
      [75.134713, 15.19032],
      [75.146168, 15.306664],
      [75.124011, 15.36471],
      [75.126709, 15.336923],
      [74.88536, 15.074864],
      [74.729567, 15.007178],
      [74.713132, 14.965709],
      [74.650763, 14.91189],
      [74.646006, 14.84676],
      [74.545356, 14.767674],
      [74.49914, 14.697403],
      [74.418339, 14.663618],
      [74.308326, 14.692247],
      [74.239592, 14.755866],
      [74.125142, 14.788861],
      [74.127169, 14.813272],
      [74.126265, 14.864671],
      [74.06188, 14.929681],
      [74.049095, 14.990292],
      [74.02322, 15.01037],
      [74.033871, 15.128357],
      [73.949532, 15.262786],
      [73.925155, 15.382109],
      [73.827864, 15.498891],
    ],
  },
  {
    id: 'goa-west-coast',
    direction: 'west',
    title: 'West Coast · Ratnagiri / Malvan / Arambol',
    subtitle: 'Ratnagiri → Malvan → Vengurla → Arambol → Anjuna → Panaji',
    highway: 'Coastal Konkan SH-4 / MSH-4',
    originName: 'Ratnagiri',
    destinationName: 'Panaji, Goa',
    color: '#EA580C',
    distanceMeters: 287950,
    durationSeconds: 15460,
    waypoints: ['Ratnagiri', 'Malvan', 'Vengurla', 'Arambol', 'Anjuna Beach', 'Panaji'],
    coordinates: [
      [73.312073, 16.990406],
      [73.417801, 17.014687],
      [73.485102, 16.987673],
      [73.502706, 16.96521],
      [73.508622, 16.933328],
      [73.530617, 16.9157],
      [73.549261, 16.865862],
      [73.553063, 16.821617],
      [73.586472, 16.75963],
      [73.580392, 16.727227],
      [73.526724, 16.666242],
      [73.524433, 16.643673],
      [73.549067, 16.606573],
      [73.586311, 16.583261],
      [73.606396, 16.583806],
      [73.629239, 16.561659],
      [73.627695, 16.546923],
      [73.645019, 16.529723],
      [73.650174, 16.468096],
      [73.68465, 16.405862],
      [73.692987, 16.358395],
      [73.720139, 16.32155],
      [73.708264, 16.286745],
      [73.714475, 16.253495],
      [73.706483, 16.252889],
      [73.701186, 16.186725],
      [73.683523, 16.169798],
      [73.671983, 16.113669],
      [73.625659, 16.08619],
      [73.581056, 16.0898],
      [73.545871, 16.057962],
      [73.46548, 16.058985],
      [73.498826, 16.059815],
      [73.527162, 16.019659],
      [73.535125, 16.021164],
      [73.537293, 16.009165],
      [73.508626, 15.998335],
      [73.573734, 15.964909],
      [73.594674, 15.925055],
      [73.61954, 15.919887],
      [73.6086, 15.899991],
      [73.633108, 15.862258],
      [73.64093, 15.8255],
      [73.667033, 15.803233],
      [73.661943, 15.784702],
      [73.675657, 15.781517],
      [73.685446, 15.748637],
      [73.710062, 15.745213],
      [73.720568, 15.7279],
      [73.717221, 15.695959],
      [73.705342, 15.687759],
      [73.711394, 15.670556],
      [73.762945, 15.647208],
      [73.769924, 15.614059],
      [73.760294, 15.58767],
      [73.741235, 15.574264],
      [73.758307, 15.585261],
      [73.768149, 15.540659],
      [73.815901, 15.543103],
      [73.835464, 15.514272],
      [73.83719, 15.496279],
      [73.827864, 15.498891],
    ],
  },
];

// Actual Goa & entry-corridor CNG + Petrol stations grounded in OpenStreetMap & GNGPL records.
export const VERIFIED_GOA_FUEL_STATIONS: FuelStation[] = [
  // --- Actual CNG + Petrol Stations (Goa & Konkan Approaches) ---
  {
    id: 'cng-panaji-ktc',
    name: 'Hira Petroleum (IOCL + GNGPL CNG)',
    brand: 'Indian Oil / GNGPL',
    area: 'Panaji (Near KTC Bus Stand)',
    hasCng: true,
    hasPetrol: true,
    hasDiesel: true,
    latitude: 15.49519,
    longitude: 73.83914,
    source: 'verified',
    note: 'Central Goa CNG & Petrol hub along NH-66 / Patto approach',
  },
  {
    id: 'cng-colvale-dattaprasad',
    name: 'Shree Dattaprasad Service Station (HPCL + CNG)',
    brand: 'Hindustan Petroleum / GNGPL',
    area: 'Colvale, NH-66 North Goa',
    hasCng: true,
    hasPetrol: true,
    hasDiesel: true,
    latitude: 15.6292,
    longitude: 73.82578,
    source: 'verified',
    note: 'Opp. Housing Board Colony, NH-66 Colvale',
  },
  {
    id: 'cng-dhargalim-quadros',
    name: 'Quadros Petroleum (BPCL + CNG)',
    brand: 'Bharat Petroleum / GNGPL',
    area: 'Dhargalim, Pernem NH-66',
    hasCng: true,
    hasPetrol: true,
    hasDiesel: true,
    latitude: 15.68402,
    longitude: 73.83217,
    source: 'verified',
    note: 'North Goa NH-66 / Mopa entry corridor',
  },
  {
    id: 'cng-dhargalim-sairaj',
    name: 'Sairaj Petroleum (IOCL + CNG)',
    brand: 'Indian Oil / GNGPL',
    area: 'Dhargalim, Pernem NH-66',
    hasCng: true,
    hasPetrol: true,
    hasDiesel: true,
    latitude: 15.69384,
    longitude: 73.79683,
    source: 'verified',
    note: 'NH-66 Pernem–Mapusa highway corridor',
  },
  {
    id: 'cng-kundaim-quality',
    name: 'Quality Fuel Station (HPCL + CNG)',
    brand: 'Hindustan Petroleum / GNGPL',
    area: 'Kundaim Industrial Estate, NH-748',
    hasCng: true,
    hasPetrol: true,
    hasDiesel: true,
    latitude: 15.45974,
    longitude: 73.96131,
    source: 'verified',
    note: 'East–West NH-748 Kundaim–Old Goa highway',
  },
  {
    id: 'cng-priol-ponda',
    name: 'Sahakari / Manguirish Petro Services (GNGPL CNG)',
    brand: 'BPCL / HPCL · GNGPL',
    area: 'Priol–Ponda NH-748',
    hasCng: true,
    hasPetrol: true,
    hasDiesel: true,
    latitude: 15.4096,
    longitude: 74.0258,
    source: 'verified',
    note: 'Priol / Ponda east entry highway from Belagavi & Anmod',
  },
  {
    id: 'cng-borim-siddharth',
    name: 'Siddharth Agencies (BPCL + GNGPL CNG)',
    brand: 'Bharat Petroleum / GNGPL',
    area: 'Borim, Ponda–Margao Road',
    hasCng: true,
    hasPetrol: true,
    hasDiesel: true,
    latitude: 15.3505,
    longitude: 74.0045,
    source: 'verified',
    note: 'Borim Bridge approach linking Ponda & Margao',
  },
  {
    id: 'cng-verna-nh66',
    name: 'Verna Junction Fuel & CNG (IOCL)',
    brand: 'Indian Oil',
    area: 'Verna Industrial Estate, NH-66',
    hasCng: true,
    hasPetrol: true,
    hasDiesel: true,
    latitude: 15.37455,
    longitude: 73.92579,
    source: 'verified',
    note: 'Panaji–Margao–Dabolim NH-66 corridor',
  },
  {
    id: 'cng-vengurla-hp',
    name: 'HP CNG & Petrol Pump (Vengurla)',
    brand: 'Hindustan Petroleum',
    area: 'Vengurla, West Konkan Corridor',
    hasCng: true,
    hasPetrol: true,
    hasDiesel: true,
    latitude: 15.87107,
    longitude: 73.64608,
    source: 'verified',
    note: 'OSM-verified CNG & Petrol before Tiracol/Arambol border',
  },
  {
    id: 'cng-kudal-sawantwadi',
    name: 'Bharat Petroleum & CNG Pump (Kudal NH-66)',
    brand: 'Bharat Petroleum',
    area: 'Kudal–Sawantwadi, North NH-66',
    hasCng: true,
    hasPetrol: true,
    hasDiesel: true,
    latitude: 16.0034,
    longitude: 73.68895,
    source: 'verified',
    note: 'OSM-verified CNG highway station on North NH-66 approach',
  },

  // --- Actual Petrol & Diesel Stations across Goa & Approach Highways (OpenStreetMap) ---
  {
    id: 'osm-1590347785',
    name: 'Indian Oil Pump (Arambol–Harmal)',
    brand: 'Indian Oil',
    area: 'Arambol / Harmal, North Goa',
    hasCng: false,
    hasPetrol: true,
    hasDiesel: true,
    latitude: 15.69255,
    longitude: 73.71544,
    source: 'verified',
  },
  {
    id: 'osm-1329002788',
    name: 'HP Petrol Pump (Mandrem–Arambol Road)',
    brand: 'Hindustan Petroleum',
    area: 'Mandrem, North Goa',
    hasCng: false,
    hasPetrol: true,
    hasDiesel: true,
    latitude: 15.6622,
    longitude: 73.73135,
    source: 'verified',
  },
  {
    id: 'osm-9702931717',
    name: 'D’Cruz Fuel Centre (BPCL)',
    brand: 'Bharat Petroleum',
    area: 'Siolim, North Goa',
    hasCng: false,
    hasPetrol: true,
    hasDiesel: true,
    latitude: 15.62531,
    longitude: 73.76665,
    source: 'verified',
  },
  {
    id: 'osm-4310492389',
    name: 'HP Petrol Pump (Sodiem / Siolim)',
    brand: 'Hindustan Petroleum',
    area: 'Siolim, North Goa',
    hasCng: false,
    hasPetrol: true,
    hasDiesel: true,
    latitude: 15.6136,
    longitude: 73.77064,
    source: 'verified',
  },
  {
    id: 'osm-1179810939',
    name: 'Raj Fuels (HP Petrol Pump)',
    brand: 'Hindustan Petroleum',
    area: 'Assagao / Mapusa Road, North Goa',
    hasCng: false,
    hasPetrol: true,
    hasDiesel: true,
    latitude: 15.61233,
    longitude: 73.80652,
    source: 'verified',
  },
  {
    id: 'osm-1180664465',
    name: 'Bharat Petroleum (Chapora–Anjuna)',
    brand: 'Bharat Petroleum',
    area: 'Vagator / Anjuna, North Goa',
    hasCng: false,
    hasPetrol: true,
    hasDiesel: true,
    latitude: 15.5958,
    longitude: 73.751,
    source: 'verified',
  },
  {
    id: 'osm-11564281970',
    name: 'Esmeralda Barreto Fuel Station',
    brand: 'Petrol Station',
    area: 'Calangute / Parra Road, North Goa',
    hasCng: false,
    hasPetrol: true,
    hasDiesel: true,
    latitude: 15.5451,
    longitude: 73.77088,
    source: 'verified',
  },
  {
    id: 'osm-8179259958',
    name: 'Indian Oil Petrol Pump (Saligao–Calangute)',
    brand: 'Indian Oil',
    area: 'Saligao / Calangute, North Goa',
    hasCng: false,
    hasPetrol: true,
    hasDiesel: true,
    latitude: 15.546,
    longitude: 73.78493,
    source: 'verified',
  },
  {
    id: 'osm-1183707301',
    name: 'Burye BP Petrol Pump',
    brand: 'Bharat Petroleum',
    area: 'Mapusa, North Goa',
    hasCng: false,
    hasPetrol: true,
    hasDiesel: true,
    latitude: 15.58985,
    longitude: 73.81224,
    source: 'verified',
  },
  {
    id: 'osm-2682368926',
    name: 'HP Petrol Pump (NH-66 Porvorim–Mapusa)',
    brand: 'Hindustan Petroleum',
    area: 'Guirim / Porvorim NH-66',
    hasCng: false,
    hasPetrol: true,
    hasDiesel: true,
    latitude: 15.55852,
    longitude: 73.81385,
    source: 'verified',
  },
  {
    id: 'osm-1185215955',
    name: 'Bharat Petroleum (Alto Porvorim)',
    brand: 'Bharat Petroleum',
    area: 'Porvorim, North Goa',
    hasCng: false,
    hasPetrol: true,
    hasDiesel: true,
    latitude: 15.51936,
    longitude: 73.82909,
    source: 'verified',
  },
  {
    id: 'osm-13637398876',
    name: 'Bharat Petroleum (Mopa Airport Approach)',
    brand: 'Bharat Petroleum',
    area: 'Mopa (GOX), North Goa',
    hasCng: false,
    hasPetrol: true,
    hasDiesel: true,
    latitude: 15.72929,
    longitude: 73.86286,
    source: 'verified',
  },
  {
    id: 'osm-10951049050',
    name: 'Indian Oil (Patradevi / Banda North Border)',
    brand: 'Indian Oil',
    area: 'Banda / NH-66 North Border',
    hasCng: false,
    hasPetrol: true,
    hasDiesel: true,
    latitude: 15.77423,
    longitude: 73.84761,
    source: 'verified',
  },
  {
    id: 'osm-10603435368',
    name: 'Nayara Petroleum (Sawantwadi NH-66)',
    brand: 'Nayara Energy',
    area: 'Sawantwadi, North NH-66',
    hasCng: false,
    hasPetrol: true,
    hasDiesel: true,
    latitude: 15.91406,
    longitude: 73.81822,
    source: 'verified',
  },
  {
    id: 'osm-3155759213',
    name: 'Bharat Petroleum (Panaji Miramar–Campal)',
    brand: 'Bharat Petroleum',
    area: 'Panaji City, Central Goa',
    hasCng: false,
    hasPetrol: true,
    hasDiesel: true,
    latitude: 15.50093,
    longitude: 73.82542,
    source: 'verified',
  },
  {
    id: 'osm-4075501852',
    name: 'HP Petrol Pump (Panaji Market)',
    brand: 'Hindustan Petroleum',
    area: 'Panaji, Central Goa',
    hasCng: false,
    hasPetrol: true,
    hasDiesel: true,
    latitude: 15.50049,
    longitude: 73.83086,
    source: 'verified',
  },
  {
    id: 'osm-1349269921',
    name: 'Old Goa Fuel Station',
    brand: 'Petrol Station',
    area: 'Old Goa, Central Goa',
    hasCng: false,
    hasPetrol: true,
    hasDiesel: true,
    latitude: 15.50048,
    longitude: 73.91636,
    source: 'verified',
  },
  {
    id: 'osm-4569269192',
    name: 'Indian Oil (Bambolim / Dona Paula NH-66)',
    brand: 'Indian Oil',
    area: 'Bambolim, Central Goa',
    hasCng: false,
    hasPetrol: true,
    hasDiesel: true,
    latitude: 15.44005,
    longitude: 73.87337,
    source: 'verified',
  },
  {
    id: 'osm-4287182703',
    name: 'Indian Oil / Laxmi Petrol Pump (Vasco)',
    brand: 'Indian Oil',
    area: 'Vasco da Gama, South Goa',
    hasCng: false,
    hasPetrol: true,
    hasDiesel: true,
    latitude: 15.39993,
    longitude: 73.82273,
    source: 'verified',
  },
  {
    id: 'osm-4198796391',
    name: 'Indian Oil (Dabolim Airport / Chicalim)',
    brand: 'Indian Oil',
    area: 'Dabolim (GOI), South Goa',
    hasCng: false,
    hasPetrol: true,
    hasDiesel: true,
    latitude: 15.37645,
    longitude: 73.88098,
    source: 'verified',
  },
  {
    id: 'osm-2682368821',
    name: 'Sharayu Petroleum (Indian Oil)',
    brand: 'Indian Oil',
    area: 'Verna, South Goa',
    hasCng: false,
    hasPetrol: true,
    hasDiesel: true,
    latitude: 15.38279,
    longitude: 73.92402,
    source: 'verified',
  },
  {
    id: 'osm-4281473491',
    name: 'Ponda Town Petrol Pump',
    brand: 'Petrol Station',
    area: 'Ponda, Central–East Goa',
    hasCng: false,
    hasPetrol: true,
    hasDiesel: true,
    latitude: 15.40027,
    longitude: 74.00435,
    source: 'verified',
  },
  {
    id: 'osm-10966218541',
    name: 'Rajlakshmi Petroleum (Indian Oil)',
    brand: 'Indian Oil',
    area: 'Mollem–Anmod NH-748 East Entry',
    hasCng: false,
    hasPetrol: true,
    hasDiesel: true,
    latitude: 15.36796,
    longitude: 74.16664,
    source: 'verified',
  },
  {
    id: 'osm-4250338892',
    name: 'HP Petrol Pump (Mollem Checkpost)',
    brand: 'Hindustan Petroleum',
    area: 'Mollem East Border, NH-748',
    hasCng: false,
    hasPetrol: true,
    hasDiesel: true,
    latitude: 15.37577,
    longitude: 74.22719,
    source: 'verified',
  },
  {
    id: 'osm-4281514900',
    name: 'S. Chanekar HP Petrol Pump (Sanquelim)',
    brand: 'Hindustan Petroleum',
    area: 'Sanquelim (Chorla Ghat Approach)',
    hasCng: false,
    hasPetrol: true,
    hasDiesel: true,
    latitude: 15.56324,
    longitude: 74.01072,
    source: 'verified',
  },
  {
    id: 'osm-4281516091',
    name: 'Nuha Petrol Pump (Valpoi)',
    brand: 'Petrol Station',
    area: 'Valpoi, North-East Goa',
    hasCng: false,
    hasPetrol: true,
    hasDiesel: true,
    latitude: 15.52597,
    longitude: 74.12321,
    source: 'verified',
  },
  {
    id: 'osm-4193479198',
    name: 'Bharat Petroleum (Margao Town)',
    brand: 'Bharat Petroleum',
    area: 'Margao, South Goa',
    hasCng: false,
    hasPetrol: true,
    hasDiesel: true,
    latitude: 15.27458,
    longitude: 73.95722,
    source: 'verified',
  },
  {
    id: 'osm-11073589324',
    name: 'Furtado Fuel Station (HPCL)',
    brand: 'Hindustan Petroleum',
    area: 'Navelim / Margao NH-66',
    hasCng: false,
    hasPetrol: true,
    hasDiesel: true,
    latitude: 15.24893,
    longitude: 73.96914,
    source: 'verified',
  },
  {
    id: 'osm-8444841017',
    name: 'Chinchinim Petrol Pump (NH-66 South)',
    brand: 'Petrol Station',
    area: 'Chinchinim, South Goa',
    hasCng: false,
    hasPetrol: true,
    hasDiesel: true,
    latitude: 15.18743,
    longitude: 73.9707,
    source: 'verified',
  },
  {
    id: 'osm-13864777786',
    name: 'Indian Oil (Cuncolim–Balli NH-66)',
    brand: 'Indian Oil',
    area: 'Balli / Cuncolim, South Goa',
    hasCng: false,
    hasPetrol: true,
    hasDiesel: true,
    latitude: 15.1123,
    longitude: 74.03544,
    source: 'verified',
  },
  {
    id: 'osm-2614414665',
    name: 'HP Aryadurga Station (Chaudi–Palolem)',
    brand: 'Hindustan Petroleum',
    area: 'Canacona / Palolem, South Goa',
    hasCng: false,
    hasPetrol: true,
    hasDiesel: true,
    latitude: 15.02944,
    longitude: 74.03299,
    source: 'verified',
  },
  {
    id: 'osm-1018582438',
    name: 'G B Mahajan HP Petrol Pump (Polem Border)',
    brand: 'Hindustan Petroleum',
    area: 'Polem / South Goa–Karwar Border',
    hasCng: false,
    hasPetrol: true,
    hasDiesel: true,
    latitude: 14.91677,
    longitude: 74.08079,
    source: 'verified',
  },
  {
    id: 'osm-13712770465',
    name: 'Bharat Petroleum (Karwar Entry NH-66)',
    brand: 'Bharat Petroleum',
    area: 'Karwar, South NH-66 Approach',
    hasCng: false,
    hasPetrol: true,
    hasDiesel: true,
    latitude: 14.80661,
    longitude: 74.12789,
    source: 'verified',
  },
];

export function mergeFuelStations(
  base: FuelStation[],
  incoming: FuelStation[],
): FuelStation[] {
  const result = new Map<string, FuelStation>();
  for (const station of base) {
    result.set(station.id, station);
  }

  for (const next of incoming) {
    let matchedKey: string | null = null;
    for (const [key, existing] of result.entries()) {
      if (
        key === next.id ||
        haversineKm(existing.latitude, existing.longitude, next.latitude, next.longitude) <
          0.12
      ) {
        matchedKey = key;
        break;
      }
    }

    if (matchedKey) {
      const prev = result.get(matchedKey)!;
      result.set(matchedKey, {
        ...prev,
        name:
          prev.source === 'verified' && prev.hasCng
            ? prev.name
            : next.name || prev.name,
        brand: next.brand || prev.brand,
        area: prev.area || next.area,
        hasCng: prev.hasCng || next.hasCng,
        hasPetrol: prev.hasPetrol || next.hasPetrol,
        hasDiesel: prev.hasDiesel || next.hasDiesel,
        source: prev.source === 'verified' ? 'verified' : next.source,
      });
    } else {
      result.set(next.id, next);
    }
  }

  return Array.from(result.values());
}

export async function readCachedFuelStations(): Promise<FuelStation[]> {
  try {
    const raw = await AsyncStorage.getItem(FUEL_CACHE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw) as FuelStation[];
    return Array.isArray(parsed)
      ? parsed
          .filter(
            item =>
              item.source === 'verified' ||
              (!/\b(flyover|bridge|temple|hospital|school|internet)\b/i.test(
                item.name,
              ) &&
                Boolean(item.name)),
          )
          .map(item => ({
            ...item,
            source: item.source === 'verified' ? 'verified' : 'cached',
          }))
      : [];
  } catch {
    return [];
  }
}

export async function saveCachedFuelStations(stations: FuelStation[]): Promise<void> {
  try {
    // Store up to 1,200 discovered India highway & city stations for offline reuse.
    const toStore = stations.slice(0, 1200);
    await AsyncStorage.setItem(FUEL_CACHE_KEY, JSON.stringify(toStore));
  } catch {
    // Ignore storage quota issues
  }
}

async function runOverpassFuelQuery(
  query: string,
  timeoutMs = 15000,
): Promise<FuelStation[]> {
  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const url = `${endpoint}?data=${encodeURIComponent(query)}`;
      const response = await fetchWithTimeout(
        url,
        {
          headers: {
            'User-Agent': 'TrackerMobile/1.0',
            Accept: 'application/json',
          },
        },
        timeoutMs,
      );
      if (!response.ok) {
        continue;
      }
      const payload = (await response.json()) as {
        elements?: Array<{
          id: number;
          lat?: number;
          lon?: number;
          center?: { lat: number; lon: number };
          tags?: Record<string, string>;
        }>;
      };
      const elements = payload.elements ?? [];
      if (elements.length === 0) {
        continue;
      }

      const parsed: FuelStation[] = [];
      for (const el of elements) {
        const lat = el.lat ?? el.center?.lat;
        const lon = el.lon ?? el.center?.lon;
        if (typeof lat !== 'number' || typeof lon !== 'number') {
          continue;
        }
        const tags = el.tags ?? {};
        const nameRaw = (tags.name || tags.brand || tags.operator || '').trim();
        const hasCng =
          tags['fuel:cng'] === 'yes' ||
          /\bcng\b/i.test(nameRaw) ||
          /gngpl/i.test(tags.operator || '');
        const hasPetrol = tags['fuel:petrol'] !== 'no';
        const hasDiesel = tags['fuel:diesel'] !== 'no';
        const brand = (tags.brand || tags.operator || 'Fuel Pump').trim();
        const area =
          tags['addr:city'] ||
          tags['addr:suburb'] ||
          tags['addr:district'] ||
          tags['addr:street'] ||
          'OpenStreetMap';

        parsed.push({
          id: `osm-live-${el.id}`,
          name: nameRaw || `${brand} Station`,
          brand,
          area,
          hasCng,
          hasPetrol,
          hasDiesel,
          latitude: Number(lat.toFixed(5)),
          longitude: Number(lon.toFixed(5)),
          source: 'osm-live',
        });
      }

      if (parsed.length > 0) {
        return parsed;
      }
    } catch {
      // Try next Overpass mirror
    }
  }

  return [];
}

async function fetchFuelStationsFromNominatim(
  bounds: LngLatBounds,
): Promise<FuelStation[]> {
  const [west, south, east, north] = bounds;
  const viewbox = `${west.toFixed(4)},${north.toFixed(4)},${east.toFixed(4)},${south.toFixed(4)}`;
  const url = `https://nominatim.openstreetmap.org/search?amenity=fuel&format=jsonv2&extratags=1&limit=45&bounded=1&viewbox=${encodeURIComponent(viewbox)}`;

  try {
    const response = await fetchWithTimeout(
      url,
      {
        headers: {
          'User-Agent': 'TrackerMobile/1.0',
          Accept: 'application/json',
        },
      },
      7000,
    );
    if (!response.ok) {
      return [];
    }
    const rows = (await response.json()) as Array<{
      osm_id?: number;
      place_id: number;
      lat: string;
      lon: string;
      name?: string;
      display_name?: string;
      extratags?: Record<string, string>;
    }>;

    const parsed: FuelStation[] = [];
    for (const row of rows) {
      const lat = Number(row.lat);
      const lon = Number(row.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
        continue;
      }
      const tags = row.extratags ?? {};
      const parts = (row.display_name ?? '').split(',').map(p => p.trim());
      const rawName = (row.name || parts[0] || '').trim();
      const hasCng =
        tags['fuel:cng'] === 'yes' ||
        /\bcng\b/i.test(rawName) ||
        /\bcng\b/i.test(row.display_name ?? '') ||
        /gngpl/i.test(tags.operator || '');
      const hasPetrol = tags['fuel:petrol'] !== 'no';
      const hasDiesel = tags['fuel:diesel'] !== 'no';
      const brand = (tags.brand || tags.operator || 'Fuel Pump').trim();
      const area = parts.slice(1, 3).join(', ') || 'OpenStreetMap';

      parsed.push({
        id: `osm-live-${row.osm_id ?? row.place_id}`,
        name: rawName || `${brand} Station`,
        brand,
        area,
        hasCng,
        hasPetrol,
        hasDiesel,
        latitude: Number(lat.toFixed(5)),
        longitude: Number(lon.toFixed(5)),
        source: 'osm-live',
      });
    }
    return parsed;
  } catch {
    return [];
  }
}

const FUEL_BRAND_PATTERN =
  /\b(petrol|diesel|cng|fuel|pump|indian oil|iocl|hpcl|hp petrol|bharat petroleum|bpcl|hindustan petroleum|nayara|reliance|jio|essar|shell|mgl|mahanagar gas|indraprastha gas|igl|adani gas|gail)\b/i;
const NON_FUEL_PATTERN =
  /\b(hospital|clinic|school|college|restaurant|cafe|hotel|temple|mosque|church|internet_cafe|cnc|bank|atm|pharmacy|mall|supermarket|apartment)\b/i;

function parsePhotonFuelFeatures(
  payload: {
    features?: Array<{
      geometry?: { coordinates?: [number, number] };
      properties?: {
        osm_id?: number;
        osm_key?: string;
        osm_value?: string;
        name?: string;
        street?: string;
        locality?: string;
        district?: string;
        city?: string;
        state?: string;
        countrycode?: string;
      };
    }>;
  },
  isExplicitCngQuery = false,
): FuelStation[] {
  const stations: FuelStation[] = [];
  for (const feat of payload.features ?? []) {
    const coords = feat.geometry?.coordinates;
    const p = feat.properties ?? {};
    if (!coords || coords.length < 2) continue;
    if (p.countrycode && p.countrycode !== 'IN') continue;

    const [lng, lat] = coords;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

    const rawName = (p.name || '').trim();
    const osmVal = (p.osm_value || '').toLowerCase();
    const isOsmFuel = osmVal === 'fuel';
    if (!isOsmFuel) {
      if (!rawName || NON_FUEL_PATTERN.test(rawName) || NON_FUEL_PATTERN.test(osmVal)) {
        continue;
      }
      if (!FUEL_BRAND_PATTERN.test(rawName)) {
        continue;
      }
    }

    const name = rawName || 'Fuel Station';
    const lower = name.toLowerCase();
    const hasCng =
      /\bcng\b|compressed natural|green gas|mahanagar|indraprastha|adani gas|gail|mnl|cng pump|cng station/i.test(
        lower,
      ) ||
      (isExplicitCngQuery && isOsmFuel && lower.includes('gas'));
    const hasPetrol =
      isOsmFuel ||
      !hasCng ||
      /\b(petrol|diesel|indian oil|hp|bharat|reliance|jio|nayara|shell)\b/i.test(
        lower,
      );

    let brand = 'Fuel Pump';
    if (/indian oil|iocl/i.test(lower)) brand = 'Indian Oil';
    else if (/bharat petroleum|bpcl/i.test(lower)) brand = 'Bharat Petroleum';
    else if (/hindustan petroleum|\bhp\b|hpcl/i.test(lower)) brand = 'HPCL';
    else if (/jio|reliance/i.test(lower)) brand = 'Jio-bp / Reliance';
    else if (/nayara|essar/i.test(lower)) brand = 'Nayara Energy';
    else if (/shell/i.test(lower)) brand = 'Shell';
    else if (hasCng) brand = 'CNG Station';

    const area =
      [p.street, p.locality || p.district, p.city || p.state]
        .filter(Boolean)
        .slice(0, 2)
        .join(', ') || 'OpenStreetMap';

    stations.push({
      id: `photon-fuel-${p.osm_id ?? `${lat.toFixed(4)}-${lng.toFixed(4)}`}`,
      name,
      brand,
      area,
      hasCng,
      hasPetrol,
      hasDiesel: true,
      latitude: Number(lat.toFixed(5)),
      longitude: Number(lng.toFixed(5)),
      source: 'osm-live',
    });
  }
  return stations;
}

async function fetchFuelStationsFromPhotonBounds(
  bounds: LngLatBounds,
): Promise<FuelStation[]> {
  const [west, south, east, north] = bounds;
  const bbox = `${west.toFixed(4)},${south.toFixed(4)},${east.toFixed(4)},${north.toFixed(4)}`;
  const midLat = ((south + north) * 0.5).toFixed(4);
  const midLng = ((west + east) * 0.5).toFixed(4);

  const queries: Array<{ url: string; cngOnly: boolean }> = [
    {
      url: `https://photon.komoot.io/api/?q=petrol&osm_tag=amenity:fuel&bbox=${bbox}&lat=${midLat}&lon=${midLng}&limit=30`,
      cngOnly: false,
    },
    {
      url: `https://photon.komoot.io/api/?q=pump&osm_tag=amenity:fuel&bbox=${bbox}&lat=${midLat}&lon=${midLng}&limit=25`,
      cngOnly: false,
    },
    {
      url: `https://photon.komoot.io/api/?q=indian+oil&osm_tag=amenity:fuel&bbox=${bbox}&lat=${midLat}&lon=${midLng}&limit=20`,
      cngOnly: false,
    },
    {
      url: `https://photon.komoot.io/api/?q=cng&bbox=${bbox}&lat=${midLat}&lon=${midLng}&limit=25`,
      cngOnly: true,
    },
  ];

  const batches = await Promise.all(
    queries.map(async q => {
      try {
        const res = await fetchWithTimeout(
          q.url,
          { headers: { 'User-Agent': 'GoaSplit/1.0', Accept: 'application/json' } },
          4500,
        );
        if (!res.ok) return [] as FuelStation[];
        const json = (await res.json()) as Parameters<typeof parsePhotonFuelFeatures>[0];
        return parsePhotonFuelFeatures(json, q.cngOnly);
      } catch {
        return [] as FuelStation[];
      }
    }),
  );

  return mergeFuelStations([], batches.flat());
}

export async function fetchLiveFuelStationsFromOsm(
  bounds: LngLatBounds = [73.55, 14.78, 74.55, 16.05],
): Promise<FuelStation[]> {
  const [west, south, east, north] = bounds;
  const clampedSouth = Math.max(-85, south);
  const clampedNorth = Math.min(85, north);
  const clampedWest = Math.max(-180, west);
  const clampedEast = Math.min(180, east);
  const clampedBounds: LngLatBounds = [
    clampedWest,
    clampedSouth,
    clampedEast,
    clampedNorth,
  ];
  const query = `[out:json][timeout:10];(node["amenity"="fuel"](${clampedSouth},${clampedWest},${clampedNorth},${clampedEast});way["amenity"="fuel"](${clampedSouth},${clampedWest},${clampedNorth},${clampedEast}););out center 180;`;

  const [photonStations, overpassStations] = await Promise.all([
    fetchFuelStationsFromPhotonBounds(clampedBounds),
    runOverpassFuelQuery(query, 6500).catch(() => [] as FuelStation[]),
  ]);
  const combined = mergeFuelStations(photonStations, overpassStations);
  if (combined.length > 0) {
    return combined;
  }

  return fetchFuelStationsFromNominatim(clampedBounds);
}

export async function fetchFuelStationsAlongRouteOsm(
  routeCoordinates: LngLat[],
  onBatch?: (stations: FuelStation[]) => void,
): Promise<FuelStation[]> {
  if (routeCoordinates.length < 2) {
    return [];
  }

  let west = routeCoordinates[0][0];
  let east = routeCoordinates[0][0];
  let south = routeCoordinates[0][1];
  let north = routeCoordinates[0][1];
  let totalRouteKm = 0;
  for (let i = 0; i < routeCoordinates.length; i += 1) {
    const [lng, lat] = routeCoordinates[i];
    if (lng < west) west = lng;
    if (lng > east) east = lng;
    if (lat < south) south = lat;
    if (lat > north) north = lat;
    if (i > 0) {
      totalRouteKm += haversineKm(
        routeCoordinates[i - 1][1],
        routeCoordinates[i - 1][0],
        lat,
        lng,
      );
    }
  }

  // Short routes (< ~110 km span) can be queried accurately with one bounding box.
  if (east - west <= 1.0 && north - south <= 1.0 && totalRouteKm <= 120) {
    const list = await fetchLiveFuelStationsFromOsm([
      west - 0.08,
      south - 0.08,
      east + 0.08,
      north + 0.08,
    ]);
    if (list.length > 0 && onBatch) {
      onBatch(list);
    }
    return list;
  }

  // Sample overlapping checkpoints (~45 km spacing, capped cleanly at 20 checkpoints) across
  // the entire Start -> End route anywhere in India.
  const stepKm = Math.max(40, totalRouteKm / 18);
  const checkpoints: Array<[number, number]> = [routeCoordinates[0]];
  let accumKm = 0;
  for (let i = 1; i < routeCoordinates.length; i += 1) {
    accumKm += haversineKm(
      routeCoordinates[i - 1][1],
      routeCoordinates[i - 1][0],
      routeCoordinates[i][1],
      routeCoordinates[i][0],
    );
    if (accumKm >= stepKm) {
      checkpoints.push(routeCoordinates[i]);
      accumKm = 0;
    }
  }
  const lastCoord = routeCoordinates[routeCoordinates.length - 1];
  const lastAdded = checkpoints[checkpoints.length - 1];
  if (
    haversineKm(lastAdded[1], lastAdded[0], lastCoord[1], lastCoord[0]) > 15
  ) {
    checkpoints.push(lastCoord);
  }

  let mergedAll: FuelStation[] = [];

  // Optional Overpass bonus query on 4 sampled corridor segments
  const overpassBonusPromise = (async () => {
    const stepIdx = Math.max(1, Math.floor(checkpoints.length / 4));
    const bonusPts = checkpoints.filter((_, idx) => idx % stepIdx === 0).slice(0, 4);
    const filters = bonusPts
      .map(([lng, lat]) => {
        const pad = 0.12;
        return `node["amenity"="fuel"](${(lat - pad).toFixed(3)},${(lng - pad).toFixed(3)},${(lat + pad).toFixed(3)},${(lng + pad).toFixed(3)});`;
      })
      .join('');
    return runOverpassFuelQuery(
      `[out:json][timeout:6];(${filters});out 220;`,
      6000,
    ).catch(() => [] as FuelStation[]);
  })();

  // Query every checkpoint via fast Photon fuel/CNG search in batches of 2 so pins appear progressively.
  for (let i = 0; i < checkpoints.length; i += 2) {
    const group = checkpoints.slice(i, i + 2);
    const photonResults = await Promise.all(
      group.map(([lng, lat]) => {
        const pad = 0.25;
        return fetchFuelStationsFromPhotonBounds([
          lng - pad,
          lat - pad,
          lng + pad,
          lat + pad,
        ]);
      }),
    );
    const flat = mergeFuelStations([], photonResults.flat());
    if (flat.length > 0) {
      mergedAll = mergeFuelStations(mergedAll, flat);
      if (onBatch) {
        onBatch(flat);
      }
    }
  }

  const overpassBonus = await overpassBonusPromise;
  if (overpassBonus.length > 0) {
    mergedAll = mergeFuelStations(mergedAll, overpassBonus);
    if (onBatch) {
      onBatch(overpassBonus);
    }
  }

  return mergedAll;
}

function projectOntoSegmentKm(
  pLat: number,
  pLng: number,
  aLat: number,
  aLng: number,
  bLat: number,
  bLng: number,
): { distKm: number; t: number } {
  const cosLat = Math.cos(((aLat + bLat) * 0.5 * Math.PI) / 180);
  const kmPerDegLat = 111.32;
  const kmPerDegLng = 111.32 * Math.max(0.1, cosLat);

  const ax = 0;
  const ay = 0;
  const bx = (bLng - aLng) * kmPerDegLng;
  const by = (bLat - aLat) * kmPerDegLat;
  const px = (pLng - aLng) * kmPerDegLng;
  const py = (pLat - aLat) * kmPerDegLat;

  const abLenSq = bx * bx + by * by;
  const t =
    abLenSq > 1e-9
      ? Math.max(0, Math.min(1, ((px - ax) * bx + (py - ay) * by) / abLenSq))
      : 0;
  const projX = ax + t * bx;
  const projY = ay + t * by;
  return {
    distKm: Math.hypot(px - projX, py - projY),
    t,
  };
}

export function stationsAlongRoute(
  stations: FuelStation[],
  routeCoordinates: LngLat[],
  maxCorridorKm = 8,
): RouteFuelStop[] {
  if (routeCoordinates.length < 2) {
    return [];
  }

  const cumulativeKm: number[] = [0];
  for (let i = 1; i < routeCoordinates.length; i += 1) {
    const [prevLng, prevLat] = routeCoordinates[i - 1];
    const [currLng, currLat] = routeCoordinates[i];
    cumulativeKm.push(
      cumulativeKm[i - 1] + haversineKm(prevLat, prevLng, currLat, currLng),
    );
  }

  const stops: RouteFuelStop[] = [];
  for (const station of stations) {
    let bestDist = Infinity;
    let bestKmAlong = 0;

    for (let i = 0; i < routeCoordinates.length - 1; i += 1) {
      const [aLng, aLat] = routeCoordinates[i];
      const [bLng, bLat] = routeCoordinates[i + 1];
      const segLen = cumulativeKm[i + 1] - cumulativeKm[i];
      const { distKm, t } = projectOntoSegmentKm(
        station.latitude,
        station.longitude,
        aLat,
        aLng,
        bLat,
        bLng,
      );
      if (distKm < bestDist) {
        bestDist = distKm;
        bestKmAlong = cumulativeKm[i] + t * segLen;
      }
    }

    if (bestDist <= maxCorridorKm) {
      stops.push({
        station,
        distanceFromRouteKm: Number(bestDist.toFixed(2)),
        kmAlongRoute: Number(bestKmAlong.toFixed(1)),
      });
    }
  }

  return stops.sort((a, b) => a.kmAlongRoute - b.kmAlongRoute);
}

export function filterVisibleStations(
  stations: FuelStation[],
  showCng: boolean,
  showPetrol: boolean,
): FuelStation[] {
  if (!showCng && !showPetrol) {
    return [];
  }
  return stations.filter(station => {
    if (showCng && station.hasCng) {
      return true;
    }
    if (showPetrol && station.hasPetrol) {
      return true;
    }
    return false;
  });
}

export function stationsNearCorridor(
  stations: FuelStation[],
  corridor: GoaApproachCorridor,
  maxKmFromCorridor = 20,
): FuelStation[] {
  return stations.filter(station =>
    corridor.coordinates.some(
      ([lng, lat]) => haversineKm(station.latitude, station.longitude, lat, lng) <= maxKmFromCorridor,
    ),
  );
}
