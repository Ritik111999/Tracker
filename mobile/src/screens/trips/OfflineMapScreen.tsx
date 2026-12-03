import {
  Camera,
  type CameraRef,
  GeoJSONSource,
  Layer,
  type LngLat,
  type LngLatBounds,
  LocationManager,
  Map,
  type MapRef,
  Marker,
  OfflineManager,
  type OfflinePack,
  type OfflinePackStatus,
  UserLocation,
} from '@maplibre/maplibre-react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowUpDown,
  BellRing,
  Check,
  Compass,
  Download,
  Flame,
  Fuel,
  HardDriveDownload,
  HeartPulse,
  Landmark,
  Layers,
  LocateFixed,
  MapPin,
  Navigation,
  Phone,
  Plus,
  Radar,
  Receipt,
  RefreshCw,
  Route,
  Shield,
  Square,
  Trash2,
  Users,
  Utensils,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  Keyboard,
  PermissionsAndroid,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api } from '../../api/endpoints';
import { queryKeys } from '../../api/queryKeys';
import type {
  Expense,
  TripGeofence,
  TripJourney,
  TripMemberLocation,
} from '../../api/types';
import {
  GeofencesSheet,
  JourneyTrackerSheet,
  type MemberFilterMode,
  MembersLocationSheet,
} from '../../components/maps/MapTrackingSheets';
import { GoaRoutesAndFuelSheet } from '../../components/maps/GoaRoutesAndFuelSheet';
import { MapLayersSheet } from '../../components/maps/MapLayersSheet';
import {
  type RoutePickTarget,
  RoutePlannerSheet,
} from '../../components/maps/RoutePlannerSheet';
import {
  AppText,
  Avatar,
  Badge,
  BottomSheet,
  Button,
  Card,
  Chip,
  Divider,
  IconButton,
  Input,
  ProgressBar,
} from '../../components/ui';
import { formatDisplayDate } from '../../lib/date';
import { errorMessage } from '../../lib/format';
import { formatMinor } from '../../lib/money';
import { openMemberDialer } from '../../lib/phone';
import {
  buildCirclePolygon,
  formatStopwatch,
  getReliableDeviceLocation,
  isAndroidLocationEnabled,
  openDeviceLocationSettings,
  subscribeNativeLocationUpdates,
} from '../../lib/nativeLocation';
import {
  type ComputedRoute,
  computeNavigationProgress,
  distanceKm,
  emitLocationPicked,
  formatBytes,
  formatRouteDistance,
  formatRouteDuration,
  getMapStyleOption,
  getRoutesBetweenPoints,
  inferDestinationCenter,
  type MapStyleId,
  type NearbyCategoryId,
  type NearbyPoi,
  nearestOfflinePlace,
  OFFLINE_MAP_STYLE,
  OFFLINE_PLACES,
  OFFLINE_REGION_PRESETS,
  type OfflinePlace,
  reverseGeocodeOnline,
  type RoutePoint,
  type RouteProfile,
  searchNearbyCategoryOnline,
  searchOfflinePlaces,
  searchPlacesOnline,
  type SearchPlaceResult,
  toCoord,
} from '../../lib/offlineMaps';
import {
  fetchFuelStationsAlongRouteOsm,
  fetchLiveFuelStationsFromOsm,
  type FuelStation,
  type MapConnectivityMode,
  mergeFuelStations,
  readCachedFuelStations,
  saveCachedFuelStations,
  stationsAlongRoute,
  VERIFIED_GOA_FUEL_STATIONS,
} from '../../lib/goaFuelAndRoutes';
import { useAuth } from '../../providers/AuthProvider';
import { useOfflineQueue } from '../../providers/OfflineQueueProvider';
import {
  type QueuedJourneyItem,
  useTracking,
} from '../../providers/TrackingProvider';
import { useToast } from '../../providers/ToastProvider';
import { useTrips } from '../../providers/TripProvider';
import { useTheme } from '../../theme/ThemeProvider';
import type { AppScreenProps } from '../../navigation/types';

interface PackEntry {
  pack: OfflinePack;
  status: OfflinePackStatus | null;
}

function getBoundsFromPoints(points: LngLat[]): LngLatBounds | null {
  if (points.length === 0) {
    return null;
  }
  let west = points[0][0];
  let east = points[0][0];
  let south = points[0][1];
  let north = points[0][1];
  for (const [lng, lat] of points) {
    if (lng < west) west = lng;
    if (lng > east) east = lng;
    if (lat < south) south = lat;
    if (lat > north) north = lat;
  }
  const padLng = Math.max(0.02, (east - west) * 0.2);
  const padLat = Math.max(0.02, (north - south) * 0.2);
  return [west - padLng, south - padLat, east + padLng, north + padLat];
}

export function OfflineMapScreen({
  navigation,
  route,
}: AppScreenProps<'OfflineMap'>) {
  const theme = useTheme();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { trips } = useTrips();
  const { isOnline } = useOfflineQueue();
  const {
    activeJourney,
    activeDistanceMeters,
    activeElapsedSeconds,
    queuedJourneys,
    isSharingInTrip,
    startJourney,
    pauseJourney,
    resumeJourney,
    discardJourney,
    stopAndSaveJourney,
    toggleLocationSharing,
    pushCurrentLocation,
  } = useTracking();

  const {
    tripId,
    focusExpenseId,
    pickKey,
    initialLocationName,
    initialLatitude,
    initialLongitude,
  } = route.params;

  const isPickMode = Boolean(pickKey);
  const trip = trips.find(item => item.id === tripId);

  const mapRef = useRef<MapRef>(null);
  const cameraRef = useRef<CameraRef>(null);
  const activePackIdsRef = useRef<Set<string>>(new Set());

  const expensesQuery = useQuery({
    queryKey: queryKeys.expenses(tripId, { map: true }),
    queryFn: () => api.expenses.list(tripId, { per_page: 100 }),
  });

  const locationsQuery = useQuery({
    queryKey: queryKeys.tripLocations(tripId),
    queryFn: () => api.tracking.locations(tripId),
    refetchInterval: 3000,
  });

  const journeysQuery = useQuery({
    queryKey: queryKeys.journeys(tripId),
    queryFn: () => api.tracking.listJourneys(tripId),
  });

  const pinnedExpenses = useMemo(() => {
    const list = expensesQuery.data?.data ?? [];
    return list
      .map(expense => {
        const lat = toCoord(expense.latitude);
        const lng = toCoord(expense.longitude);
        if (lat === null || lng === null) {
          return null;
        }
        return { expense, lat, lng };
      })
      .filter(
        (item): item is { expense: Expense; lat: number; lng: number } =>
          item !== null,
      );
  }, [expensesQuery.data?.data]);

  const initialRegion = useMemo(() => {
    const initLat = toCoord(initialLatitude);
    const initLng = toCoord(initialLongitude);
    if (initLat !== null && initLng !== null) {
      return { center: [initLng, initLat] as LngLat, zoom: 14 };
    }
    if (focusExpenseId) {
      const focused = pinnedExpenses.find(
        item => item.expense.id === focusExpenseId,
      );
      if (focused) {
        return {
          center: [focused.lng, focused.lat] as LngLat,
          zoom: 14.5,
        };
      }
    }
    if (pinnedExpenses.length > 0) {
      return {
        center: [pinnedExpenses[0].lng, pinnedExpenses[0].lat] as LngLat,
        zoom: 12.5,
      };
    }
    return inferDestinationCenter(trip?.destination);
  }, [
    focusExpenseId,
    initialLatitude,
    initialLongitude,
    pinnedExpenses,
    trip?.destination,
  ]);

  const [selectedExpenseId, setSelectedExpenseId] = useState<number | null>(
    focusExpenseId ?? null,
  );
  const [showLandmarks, setShowLandmarks] = useState(true);
  const [hasLocationPermission, setHasLocationPermission] = useState(false);

  // Pick mode state
  const [pickedLat, setPickedLat] = useState<number | null>(
    toCoord(initialLatitude),
  );
  const [pickedLng, setPickedLng] = useState<number | null>(
    toCoord(initialLongitude),
  );
  const [pickedLabel, setPickedLabel] = useState(initialLocationName ?? '');

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [onlineResults, setOnlineResults] = useState<SearchPlaceResult[]>([]);
  const [searchingOnline, setSearchingOnline] = useState(false);

  // Route & navigation state
  const [routeProfile, setRouteProfile] = useState<RouteProfile>('driving');
  const [routeOptions, setRouteOptions] = useState<ComputedRoute[]>([]);
  const [selectedRouteIndex, setSelectedRouteIndex] = useState(0);
  const [routeStops, setRouteStops] = useState<RoutePoint[]>([]);
  const [activeRoute, setActiveRoute] = useState<ComputedRoute | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [stepsExpanded, setStepsExpanded] = useState(false);
  const [pickingOrigin, setPickingOrigin] = useState(false);

  // Full Google-Maps features: map types, layer toggles, dropped pin, nearby explore & turn-by-turn HUD
  const [mapStyleId, setMapStyleId] = useState<MapStyleId>('standard');
  const [layersSheetOpen, setLayersSheetOpen] = useState(false);
  const [showExpenses, setShowExpenses] = useState(true);
  const [showMembers, setShowMembers] = useState(true);
  const [showGeofences, setShowGeofences] = useState(true);
  const [droppedPin, setDroppedPin] = useState<{
    name: string;
    subtitle: string;
    latitude: number;
    longitude: number;
    loading: boolean;
  } | null>(null);
  const [exploreCategory, setExploreCategory] =
    useState<NearbyCategoryId | null>(null);
  const [explorePois, setExplorePois] = useState<NearbyPoi[]>([]);
  const [exploreLoading, setExploreLoading] = useState(false);
  const [selectedPoi, setSelectedPoi] = useState<NearbyPoi | null>(null);
  const [isNavigating, setIsNavigating] = useState(false);
  const [navStepIndex, setNavStepIndex] = useState(0);
  const [navLiveCoord, setNavLiveCoord] = useState<{
    latitude: number;
    longitude: number;
    heading?: number;
    speedKmh?: number;
  } | null>(null);
  const [navFollowCamera, setNavFollowCamera] = useState(true);

  useEffect(() => {
    let active = true;
    const handleLocationUpdate = (pos: {
      coords: { latitude: number; longitude: number };
    }) => {
      if (!active || !pos?.coords) return;
      const { latitude, longitude } = pos.coords;
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return;
      if (latitude === 0 && longitude === 0) return;

      const near = nearestOfflinePlace(latitude, longitude, 45);
      setDeviceOrigin(prev => {
        if (
          prev &&
          distanceKm(latitude, longitude, prev.latitude, prev.longitude) < 0.05
        ) {
          return prev;
        }
        return {
          name:
            prev?.name ||
            (near
              ? `${near.name} (Current)`
              : `Current location (${latitude.toFixed(3)}, ${longitude.toFixed(3)})`),
          latitude,
          longitude,
        };
      });

      if (
        !initialCenteredOnDeviceRef.current &&
        !focusExpenseId &&
        toCoord(initialLatitude) === null &&
        toCoord(initialLongitude) === null
      ) {
        initialCenteredOnDeviceRef.current = true;
        cameraRef.current?.flyTo({
          center: [longitude, latitude],
          zoom: 12,
          duration: 600,
        });
      }
    };

    const checkAndStartLocation = async () => {
      if (Platform.OS === 'android') {
        const fine = await PermissionsAndroid.check(
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
        ).catch(() => false);
        const coarse = await PermissionsAndroid.check(
          PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
        ).catch(() => false);
        if (!fine && !coarse) {
          return;
        }
        setHasLocationPermission(true);
        const enabled = await isAndroidLocationEnabled();
        setLocationServicesDisabled(!enabled);
        if (!enabled) {
          return;
        }
      } else {
        setHasLocationPermission(true);
      }
      LocationManager.start();
      LocationManager.addListener(handleLocationUpdate);
    };

    checkAndStartLocation().catch(() => undefined);

    return () => {
      active = false;
      LocationManager.removeListener(handleLocationUpdate);
    };
  }, [focusExpenseId, initialLatitude, initialLongitude]);
  const [offlineSheetOpen, setOfflineSheetOpen] = useState(false);
  const [packs, setPacks] = useState<PackEntry[]>([]);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<{
    percent: number;
    tiles: number;
  } | null>(null);

  // Journey, member location, geofence & alert sheets/state
  const [membersSheetOpen, setMembersSheetOpen] = useState(false);
  const [journeySheetOpen, setJourneySheetOpen] = useState(false);
  const [geofencesSheetOpen, setGeofencesSheetOpen] = useState(false);
  const [goaFuelSheetOpen, setGoaFuelSheetOpen] = useState(false);
  const [routePlannerOpen, setRoutePlannerOpen] = useState(false);
  const [plannerOriginDraft, setPlannerOriginDraft] =
    useState<RoutePoint | null>(null);
  const [plannerDestDraft, setPlannerDestDraft] =
    useState<RoutePoint | null>(null);
  const [plannerStopsDraft, setPlannerStopsDraft] = useState<RoutePoint[]>([]);
  const [routePickTarget, setRoutePickTarget] =
    useState<RoutePickTarget | null>(null);
  const [routeFuelExpanded, setRouteFuelExpanded] = useState(false);
  const [fetchingRouteFuel, setFetchingRouteFuel] = useState(false);

  // Always start map in Online mode; user can switch to Offline anytime.
  const [connectivityMode, setConnectivityMode] =
    useState<MapConnectivityMode>('online');
  const effectiveOnline =
    connectivityMode === 'offline'
      ? false
      : connectivityMode === 'online'
        ? true
        : isOnline;
  const [deviceOrigin, setDeviceOrigin] = useState<RoutePoint | null>(null);
  const [locationServicesDisabled, setLocationServicesDisabled] =
    useState(false);
  const initialCenteredOnDeviceRef = useRef(false);
  const [showCngStations, setShowCngStations] = useState(true);
  const [showPetrolStations, setShowPetrolStations] = useState(true);
  const [fuelStations, setFuelStations] = useState<FuelStation[]>(
    VERIFIED_GOA_FUEL_STATIONS,
  );
  const [selectedFuelStation, setSelectedFuelStation] =
    useState<FuelStation | null>(null);
  const [refreshingStations, setRefreshingStations] = useState(false);
  const [memberFilterMode, setMemberFilterMode] =
    useState<MemberFilterMode>('all');
  const [selectedMemberIds, setSelectedMemberIds] = useState<number[]>([]);
  const [selectedMemberPin, setSelectedMemberPin] =
    useState<TripMemberLocation | null>(null);
  const [displayedJourney, setDisplayedJourney] = useState<{
    id: number | string;
    title: string;
    coordinates: LngLat[];
    distanceMeters: number;
    durationSeconds: number;
  } | null>(null);
  const [pickingGeofenceCenter, setPickingGeofenceCenter] = useState(false);
  const [geofenceDraftCenter, setGeofenceDraftCenter] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);

  const isSharing = isSharingInTrip(tripId);
  const memberLocations = useMemo(
    () => locationsQuery.data?.members ?? [],
    [locationsQuery.data?.members],
  );
  const geofences = useMemo(
    () => locationsQuery.data?.geofences ?? [],
    [locationsQuery.data?.geofences],
  );
  const tripAlerts = useMemo(
    () => locationsQuery.data?.alerts ?? [],
    [locationsQuery.data?.alerts],
  );
  const savedJourneys = useMemo(
    () => journeysQuery.data ?? [],
    [journeysQuery.data],
  );

  const visibleSharingMembers = useMemo(() => {
    if (memberFilterMode === 'none') {
      return [];
    }
    return memberLocations.filter(m => {
      if (!m.is_sharing || m.latitude === null || m.longitude === null) {
        return false;
      }
      if (memberFilterMode === 'all') {
        return true;
      }
      return selectedMemberIds.includes(m.member_id);
    });
  }, [memberFilterMode, memberLocations, selectedMemberIds]);

  const toggleSelectedMember = (memberId: number) => {
    setMemberFilterMode('custom');
    setSelectedMemberIds(prev =>
      prev.includes(memberId)
        ? prev.filter(id => id !== memberId)
        : [...prev, memberId],
    );
  };

  const loadOfflinePacks = useCallback(async () => {
    try {
      const list = await OfflineManager.getPacks();
      const entries = await Promise.all(
        list.map(async pack => {
          let status: OfflinePackStatus | null = null;
          try {
            status = await pack.status();
          } catch {
            status = null;
          }
          return { pack, status };
        }),
      );
      setPacks(entries);
    } catch {
      // Ignore if native module unavailable in tests
    }
  }, []);

  useEffect(() => {
    OfflineManager.setTileCountLimit(50000);
    OfflineManager.setMaximumAmbientCacheSize(250 * 1024 * 1024).catch(
      () => undefined,
    );
    loadOfflinePacks();

    const activeIds = activePackIdsRef.current;
    return () => {
      activeIds.forEach(id => OfflineManager.removeListener(id));
      activeIds.clear();
    };
  }, [loadOfflinePacks]);

  // Load cached fuel stations + refresh live OpenStreetMap stations around Goa & current device area
  const refreshLiveStations = useCallback(async (quiet = false) => {
    setRefreshingStations(true);
    try {
      const queries: Array<Promise<FuelStation[]>> = [
        fetchLiveFuelStationsFromOsm(),
      ];
      if (deviceOrigin) {
        const pad = 0.25;
        queries.push(
          fetchLiveFuelStationsFromOsm([
            deviceOrigin.longitude - pad,
            deviceOrigin.latitude - pad,
            deviceOrigin.longitude + pad,
            deviceOrigin.latitude + pad,
          ]),
        );
      }
      const chunks = await Promise.all(queries);
      const live = mergeFuelStations([], chunks.flat());
      if (live.length > 0) {
        setFuelStations(prev => {
          const merged = mergeFuelStations(
            mergeFuelStations(VERIFIED_GOA_FUEL_STATIONS, prev),
            live,
          );
          saveCachedFuelStations(merged);
          return merged;
        });
        if (!quiet) {
          toast.show(
            `Updated ${live.length} live OpenStreetMap CNG & petrol stations`,
            'success',
          );
        }
      } else if (!quiet) {
        toast.show('Using verified & locally cached fuel stations.', 'info');
      }
    } finally {
      setRefreshingStations(false);
    }
  }, [deviceOrigin, toast]);

  useEffect(() => {
    let active = true;
    readCachedFuelStations().then(cached => {
      if (active && cached.length > 0) {
        setFuelStations(mergeFuelStations(VERIFIED_GOA_FUEL_STATIONS, cached));
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (effectiveOnline) {
      refreshLiveStations(true);
    }
  }, [effectiveOnline, refreshLiveStations]);

  // Search online when query changes and online
  useEffect(() => {
    if (!searchFocused || searchQuery.trim().length < 2 || !effectiveOnline) {
      setOnlineResults([]);
      setSearchingOnline(false);
      return;
    }

    let cancelled = false;
    setSearchingOnline(true);
    const timer = setTimeout(async () => {
      const results = await searchPlacesOnline(
        searchQuery,
        deviceOrigin?.latitude,
        deviceOrigin?.longitude,
      );
      if (!cancelled) {
        setOnlineResults(results);
        setSearchingOnline(false);
      }
    }, 240);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    deviceOrigin?.latitude,
    deviceOrigin?.longitude,
    effectiveOnline,
    searchFocused,
    searchQuery,
  ]);

  const isFuelSearchQuery = useMemo(
    () =>
      /\b(petrol|cng|diesel|pump|fuel|hp|hpcl|bpcl|iocl|indian oil|bharat petroleum|shell|jio|nayara)\b/i.test(
        searchQuery,
      ),
    [searchQuery],
  );

  const matchingFuelStations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return [];
    }
    return fuelStations
      .filter(
        station =>
          station.name.toLowerCase().includes(q) ||
          station.area.toLowerCase().includes(q) ||
          station.brand.toLowerCase().includes(q) ||
          (q.includes('cng') && station.hasCng) ||
          (q.includes('petrol') && station.hasPetrol),
      )
      .slice(0, 6);
  }, [fuelStations, searchQuery]);

  const offlinePlaceMatches = useMemo(
    () => searchOfflinePlaces(searchQuery),
    [searchQuery],
  );

  const matchingExpenses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return [];
    }
    return pinnedExpenses.filter(
      ({ expense }) =>
        expense.title.toLowerCase().includes(q) ||
        (expense.location_name ?? '').toLowerCase().includes(q) ||
        (expense.merchant_name ?? '').toLowerCase().includes(q),
    );
  }, [pinnedExpenses, searchQuery]);

  const readyPacksCount = packs.filter(
    entry => entry.status?.state === 'complete',
  ).length;
  const totalCachedBytes = packs.reduce(
    (sum, entry) =>
      sum +
      (entry.status?.completedResourceSize ??
        entry.status?.completedTileSize ??
        0),
    0,
  );

  const selectedExpense = useMemo(
    () =>
      pinnedExpenses.find(item => item.expense.id === selectedExpenseId)
        ?.expense ?? null,
    [pinnedExpenses, selectedExpenseId],
  );

  const flyToPoint = (lng: number, lat: number, zoom = 14) => {
    cameraRef.current?.flyTo({
      center: [lng, lat],
      zoom,
      duration: 600,
    });
  };

  const fetchCurrentDevicePoint = useCallback(
    async (requestPermissionIfMissing = false): Promise<RoutePoint | null> => {
      try {
        let hasPerm = hasLocationPermission;
        if (Platform.OS === 'android') {
          if (!hasPerm) {
            const fine = await PermissionsAndroid.check(
              PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
            );
            const coarse = await PermissionsAndroid.check(
              PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
            );
            hasPerm = fine || coarse;
          }
          if (!hasPerm && requestPermissionIfMissing) {
            const perms = await PermissionsAndroid.requestMultiple([
              PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
              PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
            ]);
            hasPerm =
              perms[PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION] ===
                PermissionsAndroid.RESULTS.GRANTED ||
              perms[PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION] ===
                PermissionsAndroid.RESULTS.GRANTED;
          }
          if (hasPerm) {
            setHasLocationPermission(true);
          } else {
            return null;
          }

          const servicesOn = await isAndroidLocationEnabled();
          setLocationServicesDisabled(!servicesOn);
          if (!servicesOn) {
            return null;
          }
        }

        LocationManager.start();
        const mlPromise = LocationManager.getCurrentPosition()
          .then(pos =>
            pos?.coords &&
            Number.isFinite(pos.coords.latitude) &&
            Number.isFinite(pos.coords.longitude)
              ? {
                  latitude: pos.coords.latitude,
                  longitude: pos.coords.longitude,
                }
              : null,
          )
          .catch(() => null);

        const nativePromise = getReliableDeviceLocation().catch(() => null);

        const firstHit = await Promise.race([
          nativePromise.then(loc => loc ?? mlPromise),
          mlPromise.then(loc => loc ?? nativePromise),
        ]);
        const coords = firstHit ?? (await nativePromise) ?? (await mlPromise);

        if (!coords) {
          return deviceOrigin;
        }

        let label = deviceOrigin?.name ?? '';
        const movedFar =
          !deviceOrigin ||
          distanceKm(
            coords.latitude,
            coords.longitude,
            deviceOrigin.latitude,
            deviceOrigin.longitude,
          ) > 0.5;
        if (!label || movedFar) {
          const nearPlace = nearestOfflinePlace(
            coords.latitude,
            coords.longitude,
            45,
          );
          label = nearPlace
            ? `${nearPlace.name} (Current)`
            : `Current location (${coords.latitude.toFixed(3)}, ${coords.longitude.toFixed(3)})`;
        }

        const resolved: RoutePoint = {
          name: label,
          latitude: coords.latitude,
          longitude: coords.longitude,
        };
        setDeviceOrigin(resolved);

        // Refine address asynchronously without blocking camera zoom or route origin
        if (effectiveOnline && (movedFar || !label || label.startsWith('Current location'))) {
          reverseGeocodeOnline(coords.latitude, coords.longitude)
            .then(rev => {
              if (!rev) return;
              setDeviceOrigin(prev =>
                prev &&
                distanceKm(
                  prev.latitude,
                  prev.longitude,
                  coords.latitude,
                  coords.longitude,
                ) < 0.5
                  ? { ...prev, name: rev }
                  : prev,
              );
            })
            .catch(() => undefined);
        }

        return resolved;
      } catch {
        return deviceOrigin;
      }
    },
    [deviceOrigin, effectiveOnline, hasLocationPermission],
  );

  // Resolve real device GPS on mount and center map on it when no pin override was passed
  useEffect(() => {
    let active = true;
    fetchCurrentDevicePoint(false).then(point => {
      if (!active || !point) {
        return;
      }
      if (
        !initialCenteredOnDeviceRef.current &&
        !focusExpenseId &&
        toCoord(initialLatitude) === null &&
        toCoord(initialLongitude) === null
      ) {
        initialCenteredOnDeviceRef.current = true;
        cameraRef.current?.flyTo({
          center: [point.longitude, point.latitude],
          zoom: 11.5,
          duration: 600,
        });
      }
    });
    return () => {
      active = false;
    };
  }, [fetchCurrentDevicePoint, focusExpenseId, initialLatitude, initialLongitude]);

  // Re-check device GPS automatically whenever app returns from Android settings
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') {
        fetchCurrentDevicePoint(false).then(point => {
          if (point && !initialCenteredOnDeviceRef.current) {
            initialCenteredOnDeviceRef.current = true;
            cameraRef.current?.flyTo({
              center: [point.longitude, point.latitude],
              zoom: 12,
              duration: 600,
            });
          }
        });
      }
    });
    return () => sub.remove();
  }, [fetchCurrentDevicePoint]);

  const resolveDefaultOrigin = async (dest: RoutePoint): Promise<RoutePoint> => {
    const gpsPoint = await fetchCurrentDevicePoint(true);
    if (
      gpsPoint &&
      distanceKm(
        gpsPoint.latitude,
        gpsPoint.longitude,
        dest.latitude,
        dest.longitude,
      ) > 0.05
    ) {
      return gpsPoint;
    }

    if (pinnedExpenses.length > 0) {
      const first = pinnedExpenses[0];
      if (distanceKm(first.lat, first.lng, dest.latitude, dest.longitude) > 0.05) {
        return {
          name: first.expense.location_name || first.expense.title,
          latitude: first.lat,
          longitude: first.lng,
        };
      }
    }

    const base = inferDestinationCenter(trip?.destination);
    if (distanceKm(base.center[1], base.center[0], dest.latitude, dest.longitude) > 0.05) {
      return {
        name: trip?.destination || 'Panaji, Goa',
        latitude: base.center[1],
        longitude: base.center[0],
      };
    }

    return {
      name: 'Panaji, Goa',
      latitude: 15.4989,
      longitude: 73.8278,
    };
  };

  const activeMapStyle = useMemo(
    () => getMapStyleOption(mapStyleId).style,
    [mapStyleId],
  );

  const routeGeoJson = useMemo<GeoJSON.FeatureCollection | null>(() => {
    if (!activeRoute || activeRoute.coordinates.length < 2) {
      return null;
    }
    return {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: { source: activeRoute.source },
          geometry: {
            type: 'LineString',
            coordinates: activeRoute.coordinates,
          },
        },
      ],
    };
  }, [activeRoute]);

  const altRoutesGeoJson = useMemo<GeoJSON.FeatureCollection | null>(() => {
    const others = routeOptions.filter((_, idx) => idx !== selectedRouteIndex);
    if (others.length === 0) {
      return null;
    }
    return {
      type: 'FeatureCollection',
      features: others
        .filter(r => r.coordinates.length >= 2)
        .map((r, idx) => ({
          type: 'Feature',
          properties: { idx },
          geometry: {
            type: 'LineString',
            coordinates: r.coordinates,
          },
        })),
    };
  }, [routeOptions, selectedRouteIndex]);

  const liveJourneyGeoJson = useMemo<GeoJSON.FeatureCollection | null>(() => {
    if (
      !activeJourney ||
      activeJourney.tripId !== tripId ||
      activeJourney.points.length < 2
    ) {
      return null;
    }
    return {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'LineString',
            coordinates: activeJourney.points.map(p => [p.lng, p.lat] as LngLat),
          },
        },
      ],
    };
  }, [activeJourney, tripId]);

  const savedJourneyGeoJson = useMemo<GeoJSON.FeatureCollection | null>(() => {
    if (!displayedJourney || displayedJourney.coordinates.length < 2) {
      return null;
    }
    return {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'LineString',
            coordinates: displayedJourney.coordinates,
          },
        },
      ],
    };
  }, [displayedJourney]);

  const geofencesGeoJson = useMemo<GeoJSON.FeatureCollection | null>(() => {
    const active = geofences.filter(g => g.is_active);
    if (active.length === 0) {
      return null;
    }
    return {
      type: 'FeatureCollection',
      features: active.map(fence => ({
        type: 'Feature',
        properties: { id: fence.id, name: fence.name },
        geometry: {
          type: 'Polygon',
          coordinates: [
            buildCirclePolygon(
              fence.latitude,
              fence.longitude,
              fence.radius_meters,
            ),
          ],
        },
      })),
    };
  }, [geofences]);

  const routeFuelStops = useMemo(() => {
    if (!activeRoute || activeRoute.coordinates.length < 2) {
      return [];
    }
    return stationsAlongRoute(fuelStations, activeRoute.coordinates, 8);
  }, [activeRoute, fuelStations]);

  const filteredRouteFuelStops = useMemo(() => {
    return routeFuelStops.filter(stop => {
      if (showCngStations && stop.station.hasCng) return true;
      if (showPetrolStations && stop.station.hasPetrol) return true;
      return false;
    });
  }, [routeFuelStops, showCngStations, showPetrolStations]);

  // Show fuel stations ONLY when a Start -> End route is active (never clutter idle map).
  // Sample cleanly if > 70 stops so MapLibre renders CNG & Petrol evenly across long highways.
  const visibleFuelStations = useMemo(() => {
    if (!activeRoute) {
      return [];
    }
    const all = filteredRouteFuelStops.map(stop => stop.station);
    if (all.length <= 70) {
      return all;
    }
    const cngStations = all.filter(s => s.hasCng).slice(0, 35);
    const cngIds = new Set(cngStations.map(s => s.id));
    const petrolOnly = all.filter(s => !cngIds.has(s.id));
    const budget = 70 - cngStations.length;
    const step = Math.max(1, Math.floor(petrolOnly.length / Math.max(1, budget)));
    const sampledPetrol = petrolOnly
      .filter((_, idx) => idx % step === 0)
      .slice(0, budget);
    return [...cngStations, ...sampledPetrol];
  }, [activeRoute, filteredRouteFuelStops]);

  // Live Turn-by-Turn Navigation progress & GPS listener
  useEffect(() => {
    if (!isNavigating || !activeRoute) {
      return;
    }
    let mounted = true;
    const initialLat =
      navLiveCoord?.latitude ??
      deviceOrigin?.latitude ??
      activeRoute.origin.latitude;
    const initialLng =
      navLiveCoord?.longitude ??
      deviceOrigin?.longitude ??
      activeRoute.origin.longitude;
    cameraRef.current?.flyTo({
      center: [initialLng, initialLat],
      zoom: 16,
      pitch: 45,
      duration: 600,
    });

    const unsubNative = subscribeNativeLocationUpdates(update => {
      if (!mounted) return;
      const speedKmh =
        typeof update.speed === 'number' && update.speed >= 0
          ? Math.round(update.speed * 3.6)
          : undefined;
      setNavLiveCoord({
        latitude: update.latitude,
        longitude: update.longitude,
        speedKmh,
      });
      if (navFollowCamera) {
        cameraRef.current?.flyTo({
          center: [update.longitude, update.latitude],
          zoom: 16,
          pitch: 45,
          duration: 450,
        });
      }
    });

    const interval = setInterval(() => {
      if (!hasLocationPermission || locationServicesDisabled) return;
      getReliableDeviceLocation()
        .then(pos => {
          if (!mounted || !pos) return;
          setNavLiveCoord(prev => ({
            latitude: pos.latitude,
            longitude: pos.longitude,
            speedKmh: prev?.speedKmh,
          }));
          if (navFollowCamera) {
            cameraRef.current?.flyTo({
              center: [pos.longitude, pos.latitude],
              zoom: 16,
              pitch: 45,
              duration: 450,
            });
          }
        })
        .catch(() => undefined);
    }, 3500);

    return () => {
      mounted = false;
      unsubNative();
      clearInterval(interval);
    };
  }, [
    activeRoute,
    deviceOrigin,
    hasLocationPermission,
    isNavigating,
    locationServicesDisabled,
    navFollowCamera,
    navLiveCoord?.latitude,
    navLiveCoord?.longitude,
  ]);

  const navProgress = useMemo(() => {
    if (!isNavigating || !activeRoute) {
      return null;
    }
    const lat =
      navLiveCoord?.latitude ??
      deviceOrigin?.latitude ??
      activeRoute.origin.latitude;
    const lng =
      navLiveCoord?.longitude ??
      deviceOrigin?.longitude ??
      activeRoute.origin.longitude;
    return computeNavigationProgress(lat, lng, activeRoute, navStepIndex);
  }, [activeRoute, deviceOrigin, isNavigating, navLiveCoord, navStepIndex]);

  useEffect(() => {
    if (navProgress && navProgress.stepIndex !== navStepIndex) {
      setNavStepIndex(navProgress.stepIndex);
    }
  }, [navProgress, navStepIndex]);

  const nextCngAhead = useMemo(() => {
    const cngStops = filteredRouteFuelStops.filter(s => s.station.hasCng);
    if (cngStops.length === 0) return null;
    if (!navLiveCoord) return cngStops[0];
    let best = cngStops[0];
    let bestDist = Infinity;
    for (const stop of cngStops) {
      const d = distanceKm(
        navLiveCoord.latitude,
        navLiveCoord.longitude,
        stop.station.latitude,
        stop.station.longitude,
      );
      if (d < bestDist) {
        bestDist = d;
        best = stop;
      }
    }
    return best;
  }, [filteredRouteFuelStops, navLiveCoord]);

  const startNavigation = (routeToStart?: ComputedRoute) => {
    const target = routeToStart ?? activeRoute;
    if (!target) return;
    setIsNavigating(true);
    setNavStepIndex(0);
    setNavFollowCamera(true);
    setDroppedPin(null);
    setSelectedFuelStation(null);
    setSelectedPoi(null);
    setSelectedExpenseId(null);
    setSelectedMemberPin(null);
    setSearchFocused(false);
    setStepsExpanded(false);
    toast.show('Turn-by-turn navigation started', 'info');
  };

  const stopNavigation = () => {
    setIsNavigating(false);
    setNavFollowCamera(false);
    if (activeRoute) {
      const bounds = getBoundsFromPoints(activeRoute.coordinates);
      if (bounds) {
        cameraRef.current?.fitBounds(bounds, {
          pitch: 0,
          bearing: 0,
          padding: { top: 150, right: 55, bottom: 260, left: 55 },
          duration: 500,
        });
      }
    }
  };

  const handleSelectExploreCategory = async (category: NearbyCategoryId) => {
    if (exploreCategory === category) {
      setExploreCategory(null);
      setExplorePois([]);
      setSelectedPoi(null);
      return;
    }
    if (!effectiveOnline) {
      toast.show(
        'Switch to Online mode to explore nearby places from OpenStreetMap',
        'info',
      );
      return;
    }
    Keyboard.dismiss();
    setSearchFocused(false);
    setExploreCategory(category);
    setExploreLoading(true);
    setSelectedPoi(null);
    try {
      const centerLat =
        droppedPin?.latitude ??
        activeRoute?.destination.latitude ??
        deviceOrigin?.latitude ??
        initialRegion.center[1];
      const centerLng =
        droppedPin?.longitude ??
        activeRoute?.destination.longitude ??
        deviceOrigin?.longitude ??
        initialRegion.center[0];
      const results = await searchNearbyCategoryOnline(
        category,
        centerLat,
        centerLng,
      );
      setExplorePois(results);
      if (results.length > 0) {
        flyToPoint(results[0].longitude, results[0].latitude, 13.5);
        toast.show(`Found ${results.length} nearby ${category} spots`, 'info');
      } else {
        toast.show(`No nearby ${category} spots found in this area`, 'info');
      }
    } finally {
      setExploreLoading(false);
    }
  };

  const startRouteTo = async (
    dest: RoutePoint,
    customOrigin?: RoutePoint,
    profileOverride?: RouteProfile,
    customStops?: RoutePoint[],
  ) => {
    Keyboard.dismiss();
    setSearchFocused(false);
    setSelectedExpenseId(null);
    setSelectedFuelStation(null);
    setSelectedPoi(null);
    setDroppedPin(null);
    setPickingOrigin(false);
    setRouteLoading(true);
    try {
      const origin =
        customOrigin ?? activeRoute?.origin ?? (await resolveDefaultOrigin(dest));
      const prof = profileOverride ?? routeProfile;
      const stopsToUse = customStops ?? routeStops;
      const computedList = await getRoutesBetweenPoints(
        origin,
        dest,
        prof,
        effectiveOnline,
        stopsToUse,
      );
      const primary = computedList[0];
      setRouteOptions(computedList);
      setSelectedRouteIndex(0);
      setRouteStops(stopsToUse);
      setActiveRoute(primary);
      setPlannerOriginDraft(origin);
      setPlannerDestDraft(dest);
      setPlannerStopsDraft(stopsToUse);
      setIsNavigating(false);
      setNavStepIndex(0);
      setStepsExpanded(false);
      setRouteFuelExpanded(false);
      const bounds = getBoundsFromPoints(primary.coordinates);
      if (bounds) {
        cameraRef.current?.fitBounds(bounds, {
          padding: { top: 150, right: 55, bottom: 260, left: 55 },
          duration: 650,
        });
      }

      if (effectiveOnline) {
        setFetchingRouteFuel(true);
        fetchFuelStationsAlongRouteOsm(primary.coordinates, batch => {
          setFuelStations(prev => {
            const merged = mergeFuelStations(
              mergeFuelStations(VERIFIED_GOA_FUEL_STATIONS, prev),
              batch,
            );
            saveCachedFuelStations(merged);
            return merged;
          });
        })
          .catch(() => undefined)
          .finally(() => setFetchingRouteFuel(false));
      }
    } catch {
      toast.show('Could not calculate route to this location.', 'error');
    } finally {
      setRouteLoading(false);
    }
  };

  const addStopToActiveRoute = (stop: RoutePoint) => {
    if (!activeRoute) {
      startRouteTo(stop);
      return;
    }
    const alreadyExists = routeStops.some(
      s => distanceKm(s.latitude, s.longitude, stop.latitude, stop.longitude) < 0.05,
    );
    if (alreadyExists) {
      toast.show(`${stop.name} is already added as a stop`, 'info');
      return;
    }
    if (routeStops.length >= 4) {
      toast.show('Maximum 4 stops supported per route', 'info');
      return;
    }
    const nextStops = [...routeStops, stop];
    toast.show(`Added stop: ${stop.name}`, 'success');
    startRouteTo(
      activeRoute.destination,
      activeRoute.origin,
      routeProfile,
      nextStops,
    );
  };

  const selectAlternativeRoute = (index: number) => {
    const chosen = routeOptions[index];
    if (!chosen) return;
    setSelectedRouteIndex(index);
    setActiveRoute(chosen);
    setNavStepIndex(0);
    const bounds = getBoundsFromPoints(chosen.coordinates);
    if (bounds) {
      cameraRef.current?.fitBounds(bounds, {
        padding: { top: 150, right: 55, bottom: 260, left: 55 },
        duration: 450,
      });
    }
  };

  const clearRoute = () => {
    setIsNavigating(false);
    setNavFollowCamera(false);
    setNavStepIndex(0);
    setActiveRoute(null);
    setRouteOptions([]);
    setSelectedRouteIndex(0);
    setRouteStops([]);
    setSelectedFuelStation(null);
    setRouteFuelExpanded(false);
    setStepsExpanded(false);
    setPickingOrigin(false);
  };

  const handleMapPress = (event: { nativeEvent: { lngLat: LngLat } }) => {
    Keyboard.dismiss();
    setSearchFocused(false);
    const [lng, lat] = event.nativeEvent.lngLat;

    if (isPickMode) {
      setPickedLat(lat);
      setPickedLng(lng);
      const nearest = nearestOfflinePlace(lat, lng, 8);
      if (!pickedLabel.trim() || nearest) {
        setPickedLabel(nearest ? nearest.name : 'Pinned location');
      }
      return;
    }

    if (pickingGeofenceCenter) {
      setGeofenceDraftCenter({ latitude: lat, longitude: lng });
      setPickingGeofenceCenter(false);
      setGeofencesSheetOpen(true);
      return;
    }

    if (routePickTarget) {
      const nearest = nearestOfflinePlace(lat, lng, 10);
      const picked: RoutePoint = {
        name: nearest
          ? nearest.name
          : routePickTarget === 'origin'
            ? 'Pinned start'
            : routePickTarget === 'destination'
              ? 'Pinned destination'
              : `Stop ${routePickTarget.stopIndex + 1}`,
        latitude: lat,
        longitude: lng,
      };
      if (routePickTarget === 'origin') {
        setPlannerOriginDraft(picked);
      } else if (routePickTarget === 'destination') {
        setPlannerDestDraft(picked);
      } else {
        setPlannerStopsDraft(prev => {
          const next = [...prev];
          next[routePickTarget.stopIndex] = picked;
          return next;
        });
      }
      setRoutePickTarget(null);
      setRoutePlannerOpen(true);
      return;
    }

    if (pickingOrigin && activeRoute) {
      const nearest = nearestOfflinePlace(lat, lng, 10);
      const newOrigin: RoutePoint = {
        name: nearest ? nearest.name : 'Pinned start',
        latitude: lat,
        longitude: lng,
      };
      startRouteTo(activeRoute.destination, newOrigin);
      return;
    }

    if (isNavigating) {
      setNavFollowCamera(false);
      return;
    }

    setSelectedExpenseId(null);
    setSelectedMemberPin(null);
    setSelectedFuelStation(null);
    setSelectedPoi(null);

    const nearest = nearestOfflinePlace(lat, lng, 35);
    const fallbackName = nearest ? `Near ${nearest.name}` : 'Dropped pin';
    setDroppedPin({
      name: fallbackName,
      subtitle: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
      latitude: lat,
      longitude: lng,
      loading: effectiveOnline,
    });
    if (effectiveOnline) {
      reverseGeocodeOnline(lat, lng)
        .then(addr => {
          if (!addr) return;
          setDroppedPin(prev =>
            prev &&
              Math.abs(prev.latitude - lat) < 0.0001 &&
              Math.abs(prev.longitude - lng) < 0.0001
              ? { ...prev, name: addr, loading: false }
              : prev,
          );
        })
        .catch(() => undefined)
        .finally(() => {
          setDroppedPin(prev =>
            prev ? { ...prev, loading: false } : prev,
          );
        });
    }
  };

  const selectOfflinePlace = (place: OfflinePlace) => {
    setSearchFocused(false);
    Keyboard.dismiss();
    if (isPickMode) {
      flyToPoint(place.longitude, place.latitude, 14.5);
      setPickedLat(place.latitude);
      setPickedLng(place.longitude);
      setPickedLabel(place.name);
      return;
    }
    const point: RoutePoint = {
      name: place.name,
      latitude: place.latitude,
      longitude: place.longitude,
    };
    if (pickingOrigin && activeRoute) {
      startRouteTo(activeRoute.destination, point);
    } else {
      setSearchQuery(place.name);
      startRouteTo(point);
    }
  };

  const selectSearchResult = (result: SearchPlaceResult) => {
    setSearchFocused(false);
    Keyboard.dismiss();
    if (isPickMode) {
      flyToPoint(result.longitude, result.latitude, 14.5);
      setPickedLat(result.latitude);
      setPickedLng(result.longitude);
      setPickedLabel(result.name);
      return;
    }
    const point: RoutePoint = {
      name: result.name,
      latitude: result.latitude,
      longitude: result.longitude,
    };
    if (pickingOrigin && activeRoute) {
      startRouteTo(activeRoute.destination, point);
    } else {
      setSearchQuery(result.name);
      startRouteTo(point);
    }
  };

  const handleSearchSubmit = async () => {
    const q = searchQuery.trim();
    if (!q) {
      return;
    }
    Keyboard.dismiss();
    setSearchFocused(false);

    if (matchingExpenses.length > 0) {
      const first = matchingExpenses[0];
      if (isPickMode) {
        flyToPoint(first.lng, first.lat, 14.5);
        setPickedLat(first.lat);
        setPickedLng(first.lng);
        setPickedLabel(first.expense.location_name || first.expense.title);
      } else {
        startRouteTo({
          name: first.expense.location_name || first.expense.title,
          latitude: first.lat,
          longitude: first.lng,
        });
      }
      return;
    }

    if (offlinePlaceMatches.length > 0) {
      selectOfflinePlace(offlinePlaceMatches[0]);
      return;
    }

    if (matchingFuelStations.length > 0) {
      const station = matchingFuelStations[0];
      setSelectedFuelStation(station);
      flyToPoint(station.longitude, station.latitude, 15);
      return;
    }

    if (onlineResults.length > 0) {
      selectSearchResult(onlineResults[0]);
      return;
    }

    if (effectiveOnline && q.length >= 2) {
      setSearchingOnline(true);
      const fetched = await searchPlacesOnline(q);
      setSearchingOnline(false);
      setOnlineResults(fetched);
      if (fetched.length > 0) {
        selectSearchResult(fetched[0]);
        return;
      }
    }

    toast.show('No matching location found offline or online.', 'info');
  };

  const fitExpensePins = () => {
    if (pinnedExpenses.length === 0) {
      const target = inferDestinationCenter(trip?.destination);
      cameraRef.current?.flyTo({
        center: target.center,
        zoom: target.zoom,
        duration: 500,
      });
      return;
    }
    if (pinnedExpenses.length === 1) {
      const first = pinnedExpenses[0];
      flyToPoint(first.lng, first.lat, 14);
      return;
    }
    const bounds = getBoundsFromPoints(
      pinnedExpenses.map(item => [item.lng, item.lat] as LngLat),
    );
    if (bounds) {
      cameraRef.current?.fitBounds(bounds, {
        padding: { top: 140, right: 60, bottom: 220, left: 60 },
        duration: 600,
      });
    }
  };

  const centerOnUserLocation = async () => {
    const enabled = await isAndroidLocationEnabled();
    setLocationServicesDisabled(!enabled);
    if (!enabled) {
      toast.show('Phone Location (GPS) is OFF — opening Location settings', 'info');
      await openDeviceLocationSettings();
      return;
    }

    if (deviceOrigin) {
      flyToPoint(deviceOrigin.longitude, deviceOrigin.latitude, 15);
      if (isPickMode) {
        setPickedLat(deviceOrigin.latitude);
        setPickedLng(deviceOrigin.longitude);
        if (!pickedLabel.trim()) {
          setPickedLabel(deviceOrigin.name);
        }
      }
    } else {
      toast.show('Getting your current GPS location...', 'info');
    }

    const point = await fetchCurrentDevicePoint(true);
    if (point) {
      const shifted =
        !deviceOrigin ||
        distanceKm(
          deviceOrigin.latitude,
          deviceOrigin.longitude,
          point.latitude,
          point.longitude,
        ) > 0.08;
      if (shifted || !deviceOrigin) {
        flyToPoint(point.longitude, point.latitude, 15);
      }
      if (isPickMode) {
        setPickedLat(point.latitude);
        setPickedLng(point.longitude);
        if (!pickedLabel.trim()) {
          setPickedLabel(point.name);
        }
      }
    } else if (!deviceOrigin) {
      toast.show(
        'Allow Location permission and step near window/sky for a GPS fix.',
        'info',
      );
    }
  };

  const downloadRegionPack = async (
    key: string,
    title: string,
    subtitle: string,
    bounds: LngLatBounds,
    minZoom: number,
    maxZoom: number,
  ) => {
    if (!isOnline) {
      toast.show('Connect to the internet to download offline map tiles.', 'info');
      return;
    }

    setDownloadingKey(key);
    setDownloadProgress({ percent: 0, tiles: 0 });

    try {
      const existing = packs.find(
        entry => String(entry.pack.metadata?.presetId ?? '') === key,
      );
      if (existing) {
        await OfflineManager.deletePack(existing.pack.id).catch(() => undefined);
      }

      const pack = await OfflineManager.createPack(
        {
          mapStyle: OFFLINE_MAP_STYLE,
          bounds,
          minZoom,
          maxZoom,
          metadata: {
            presetId: key,
            title,
            subtitle,
            createdAt: new Date().toISOString(),
          },
        },
        (offlinePack, status) => {
          activePackIdsRef.current.add(offlinePack.id);
          setDownloadProgress({
            percent: Math.min(100, Math.round(status.percentage)),
            tiles: status.completedTileCount,
          });
          if (status.state === 'complete') {
            activePackIdsRef.current.delete(offlinePack.id);
            setDownloadingKey(null);
            setDownloadProgress(null);
            loadOfflinePacks();
            toast.show(`${title} offline map downloaded`, 'success');
          }
        },
        (offlinePack, error) => {
          activePackIdsRef.current.delete(offlinePack.id);
          setDownloadingKey(null);
          setDownloadProgress(null);
          toast.show(error.message || 'Offline map download failed', 'error');
        },
      );
      activePackIdsRef.current.add(pack.id);
      await loadOfflinePacks();
    } catch (err) {
      setDownloadingKey(null);
      setDownloadProgress(null);
      toast.show(
        err instanceof Error ? err.message : 'Failed to start map download',
        'error',
      );
    }
  };

  const downloadVisibleViewport = async () => {
    try {
      const bounds = await mapRef.current?.getBounds();
      const zoom = await mapRef.current?.getZoom();
      if (!bounds) {
        toast.show('Map is still loading, try again in a moment.', 'info');
        return;
      }
      const spanLng = Math.abs(bounds[2] - bounds[0]);
      const spanLat = Math.abs(bounds[3] - bounds[1]);
      if (spanLng > 2.5 || spanLat > 2.5) {
        toast.show('Zoom in closer before downloading the visible area.', 'info');
        return;
      }
      const minZ = Math.max(8, Math.floor((zoom ?? 11) - 1));
      const maxZ = Math.min(15, Math.max(13, Math.ceil((zoom ?? 12) + 2)));
      const label = trip?.destination
        ? `${trip.destination} (Custom view)`
        : 'Custom map view';
      await downloadRegionPack(
        `viewport-${tripId}`,
        label,
        `Zoom ${minZ}–${maxZ}`,
        bounds,
        minZ,
        maxZ,
      );
    } catch {
      toast.show('Could not read current map bounds.', 'error');
    }
  };

  const deletePack = async (packId: string) => {
    try {
      await OfflineManager.deletePack(packId);
      await loadOfflinePacks();
      toast.show('Offline map removed', 'info');
    } catch {
      toast.show('Failed to remove offline pack', 'error');
    }
  };

  const revalidatePack = async (packId: string) => {
    if (!isOnline) {
      toast.show('Go online to refresh cached map tiles.', 'info');
      return;
    }
    try {
      await OfflineManager.invalidatePack(packId);
      await loadOfflinePacks();
      toast.show('Checking for tile updates...', 'info');
    } catch {
      toast.show('Failed to refresh offline pack', 'error');
    }
  };

  const confirmPickedLocation = () => {
    if (!pickKey || pickedLat === null || pickedLng === null) {
      toast.show('Tap anywhere on the map or pick a place first.', 'info');
      return;
    }
    emitLocationPicked(pickKey, {
      locationName: pickedLabel.trim() || 'Pinned location',
      latitude: Number(pickedLat.toFixed(6)),
      longitude: Number(pickedLng.toFixed(6)),
    });
    navigation.goBack();
  };

  return (
    <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
      <Map
        ref={mapRef}
        androidView="texture"
        attributionPosition={{ bottom: 8, left: 8 }}
        compass
        compassPosition={{ top: insets.top + 132, right: 16 }}
        logo={false}
        mapStyle={activeMapStyle as any}
        onPress={handleMapPress}
        scaleBar
        style={styles.map}
      >
        <Camera
          ref={cameraRef}
          initialViewState={initialRegion}
          maxZoom={18}
          minZoom={2}
        />

        {hasLocationPermission && !locationServicesDisabled ? (
          <UserLocation animated accuracy />
        ) : null}

        {showGeofences && geofencesGeoJson ? (
          <GeoJSONSource id="geofences-source" data={geofencesGeoJson}>
            <Layer
              id="geofences-fill"
              type="fill"
              paint={{
                'fill-color': theme.colors.info,
                'fill-opacity': 0.16,
              }}
            />
            <Layer
              id="geofences-outline"
              type="line"
              paint={{
                'line-color': theme.colors.info,
                'line-width': 2.5,
                'line-dasharray': [2, 1.5],
              }}
            />
          </GeoJSONSource>
        ) : null}

        {savedJourneyGeoJson ? (
          <GeoJSONSource id="saved-journey-source" data={savedJourneyGeoJson}>
            <Layer
              id="saved-journey-casing"
              type="line"
              layout={{ 'line-cap': 'round', 'line-join': 'round' }}
              paint={{
                'line-color': '#FFFFFF',
                'line-width': 8,
                'line-opacity': 0.9,
              }}
            />
            <Layer
              id="saved-journey-line"
              type="line"
              layout={{ 'line-cap': 'round', 'line-join': 'round' }}
              paint={{
                'line-color': '#6366F1',
                'line-width': 5,
              }}
            />
          </GeoJSONSource>
        ) : null}

        {liveJourneyGeoJson ? (
          <GeoJSONSource id="live-journey-source" data={liveJourneyGeoJson}>
            <Layer
              id="live-journey-line"
              type="line"
              layout={{ 'line-cap': 'round', 'line-join': 'round' }}
              paint={{
                'line-color': theme.colors.danger,
                'line-width': 5,
              }}
            />
          </GeoJSONSource>
        ) : null}

        {showGeofences
          ? geofences
            .filter(g => g.is_active)
            .map(fence => (
              <Marker
                key={`fence-${fence.id}`}
                id={`fence-${fence.id}`}
                lngLat={[fence.longitude, fence.latitude]}
                anchor="center"
                onPress={() => {
                  flyToPoint(fence.longitude, fence.latitude, 14.5);
                  setGeofencesSheetOpen(true);
                }}
              >
                <View
                  style={[
                    styles.geofenceBadge,
                    {
                      backgroundColor: theme.colors.surface,
                      borderColor: theme.colors.info,
                    },
                  ]}
                >
                  <Radar color={theme.colors.info} size={12} />
                  <AppText variant="caption" numberOfLines={1}>
                    {fence.name}
                  </AppText>
                </View>
              </Marker>
            ))
          : null}

        {(showMembers ? visibleSharingMembers : []).map(member => (
          <Marker
            key={`member-${member.member_id}`}
            id={`member-${member.member_id}`}
            lngLat={[member.longitude as number, member.latitude as number]}
            anchor="bottom"
            onPress={() => {
              setSelectedExpenseId(null);
              setSelectedFuelStation(null);
              setSelectedMemberPin(member);
              flyToPoint(
                member.longitude as number,
                member.latitude as number,
                14.5,
              );
            }}
          >
            <View style={styles.memberPinWrap}>
              <View
                style={[
                  styles.memberAvatarRing,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.success,
                  },
                ]}
              >
                <Avatar
                  name={member.display_name}
                  size={34}
                  uri={member.avatar_url}
                />
              </View>
              <View
                style={[
                  styles.memberNamePill,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.borderStrong,
                  },
                ]}
              >
                <AppText variant="caption" numberOfLines={1}>
                  {member.display_name.split(' ')[0]}
                </AppText>
              </View>
            </View>
          </Marker>
        ))}

        {altRoutesGeoJson ? (
          <GeoJSONSource id="alt-routes-source" data={altRoutesGeoJson}>
            <Layer
              id="alt-routes-casing"
              type="line"
              layout={{ 'line-cap': 'round', 'line-join': 'round' }}
              paint={{
                'line-color': '#64748B',
                'line-width': 7,
                'line-opacity': 0.55,
              }}
            />
            <Layer
              id="alt-routes-line"
              type="line"
              layout={{ 'line-cap': 'round', 'line-join': 'round' }}
              paint={{
                'line-color': '#CBD5E1',
                'line-width': 4.5,
                'line-opacity': 0.9,
              }}
            />
          </GeoJSONSource>
        ) : null}

        {routeGeoJson ? (
          <GeoJSONSource id="route-source" data={routeGeoJson}>
            <Layer
              id="route-casing"
              type="line"
              layout={{ 'line-cap': 'round', 'line-join': 'round' }}
              paint={{
                'line-color':
                  activeRoute?.source === 'offline' ? '#4338CA' : '#1557B0',
                'line-width': 9,
                'line-opacity': 0.95,
              }}
            />
            <Layer
              id="route-line"
              type="line"
              layout={{ 'line-cap': 'round', 'line-join': 'round' }}
              paint={{
                'line-color':
                  activeRoute?.source === 'offline' ? '#6366F1' : '#1A73E8',
                'line-width': 6,
                ...(activeRoute?.source === 'offline'
                  ? { 'line-dasharray': [2, 1.5] }
                  : {}),
              }}
            />
          </GeoJSONSource>
        ) : null}

        {activeRoute ? (
          <>
            <Marker
              id="route-origin"
              lngLat={[activeRoute.origin.longitude, activeRoute.origin.latitude]}
              anchor="center"
            >
              <View
                style={[
                  styles.routeEndpoint,
                  { backgroundColor: theme.colors.success },
                ]}
              >
                <AppText variant="caption" color="#FFFFFF">
                  A
                </AppText>
              </View>
            </Marker>
            {(activeRoute.stops ?? []).map((stop, idx) => (
              <Marker
                key={`route-stop-${idx}`}
                id={`route-stop-${idx}`}
                lngLat={[stop.longitude, stop.latitude]}
                anchor="center"
              >
                <View
                  style={[
                    styles.routeEndpoint,
                    { backgroundColor: '#D97706' },
                  ]}
                >
                  <AppText variant="caption" color="#FFFFFF">
                    {idx + 1}
                  </AppText>
                </View>
              </Marker>
            ))}
            <Marker
              id="route-destination"
              lngLat={[
                activeRoute.destination.longitude,
                activeRoute.destination.latitude,
              ]}
              anchor="center"
            >
              <View
                style={[
                  styles.routeEndpoint,
                  { backgroundColor: theme.colors.danger },
                ]}
              >
                <AppText variant="caption" color="#FFFFFF">
                  B
                </AppText>
              </View>
            </Marker>
          </>
        ) : null}

        {showLandmarks && !activeRoute && !isNavigating
          ? OFFLINE_PLACES.map(place => (
            <Marker
              key={place.id}
              id={`place-${place.id}`}
              lngLat={[place.longitude, place.latitude]}
              anchor="bottom"
              onPress={() => selectOfflinePlace(place)}
            >
              <View
                style={[
                  styles.landmarkPin,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.borderStrong,
                  },
                ]}
              >
                <MapPin color={theme.colors.secondary} size={13} />
                <AppText
                  variant="caption"
                  numberOfLines={1}
                  style={{ maxWidth: 96 }}
                >
                  {place.name}
                </AppText>
              </View>
            </Marker>
          ))
          : null}

        {(showExpenses ? pinnedExpenses : []).map(({ expense, lat, lng }) => {
          const isSelected = expense.id === selectedExpenseId;
          return (
            <Marker
              key={expense.id}
              id={`expense-${expense.id}`}
              lngLat={[lng, lat]}
              anchor="bottom"
              onPress={() => {
                setSearchFocused(false);
                if (isPickMode) {
                  setPickedLat(lat);
                  setPickedLng(lng);
                  setPickedLabel(expense.location_name || expense.title);
                } else {
                  setSelectedFuelStation(null);
                  setSelectedMemberPin(null);
                  setSelectedExpenseId(expense.id);
                  flyToPoint(lng, lat, 14.5);
                }
              }}
            >
              <View
                style={[
                  styles.expensePin,
                  {
                    backgroundColor: isSelected
                      ? theme.colors.secondary
                      : theme.colors.primary,
                    borderColor: '#FFFFFF',
                  },
                ]}
              >
                <AppText variant="caption" color="#FFFFFF">
                  {formatMinor(expense.base_amount_minor, expense.base_currency)}
                </AppText>
              </View>
            </Marker>
          );
        })}

        {!isPickMode
          ? visibleFuelStations.map(station => {
            const isSelected = selectedFuelStation?.id === station.id;
            const isCng = station.hasCng;
            const bg = isCng ? '#059669' : '#D97706';
            return (
              <Marker
                key={`fuel-${station.id}`}
                id={`fuel-${station.id}`}
                lngLat={[station.longitude, station.latitude]}
                anchor="center"
                onPress={() => {
                  setSearchFocused(false);
                  setSelectedExpenseId(null);
                  setSelectedMemberPin(null);
                  setSelectedFuelStation(station);
                  flyToPoint(station.longitude, station.latitude, 14.5);
                }}
              >
                <View
                  style={[
                    isSelected ? styles.fuelPin : styles.fuelCirclePin,
                    {
                      backgroundColor: bg,
                      borderColor: isSelected ? '#111827' : '#FFFFFF',
                      borderWidth: isSelected ? 2.5 : 1.5,
                    },
                  ]}
                >
                  {isCng ? (
                    <Flame color="#FFFFFF" size={12} />
                  ) : (
                    <Fuel color="#FFFFFF" size={12} />
                  )}
                  {isSelected ? (
                    <AppText variant="caption" color="#FFFFFF" numberOfLines={1}>
                      {isCng ? 'CNG' : 'Petrol'}
                    </AppText>
                  ) : null}
                </View>
              </Marker>
            );
          })
          : null}

        {!isPickMode && !isNavigating
          ? explorePois.map(poi => {
            const isSelected = selectedPoi?.id === poi.id;
            return (
              <Marker
                key={poi.id}
                id={poi.id}
                lngLat={[poi.longitude, poi.latitude]}
                anchor="bottom"
                onPress={() => {
                  setSearchFocused(false);
                  setDroppedPin(null);
                  setSelectedExpenseId(null);
                  setSelectedMemberPin(null);
                  setSelectedFuelStation(null);
                  setSelectedPoi(poi);
                  flyToPoint(poi.longitude, poi.latitude, 15);
                }}
              >
                <View
                  style={[
                    styles.fuelPin,
                    {
                      backgroundColor: '#0EA5E9',
                      borderColor: isSelected ? '#111827' : '#FFFFFF',
                      borderWidth: isSelected ? 2.5 : 1.5,
                    },
                  ]}
                >
                  <MapPin color="#FFFFFF" size={11} />
                  <AppText variant="caption" color="#FFFFFF" numberOfLines={1} style={{ maxWidth: 88 }}>
                    {poi.name}
                  </AppText>
                </View>
              </Marker>
            );
          })
          : null}

        {droppedPin && !isPickMode ? (
          <Marker
            id="dropped-pin"
            lngLat={[droppedPin.longitude, droppedPin.latitude]}
            anchor="bottom"
          >
            <View
              style={[
                styles.pickedPin,
                {
                  backgroundColor: '#E11D48',
                  borderColor: '#FFFFFF',
                },
              ]}
            >
              <MapPin color="#FFFFFF" size={18} />
            </View>
          </Marker>
        ) : null}

        {isPickMode && pickedLat !== null && pickedLng !== null ? (
          <Marker
            id="picked-pin"
            lngLat={[pickedLng, pickedLat]}
            anchor="bottom"
          >
            <View
              style={[
                styles.pickedPin,
                {
                  backgroundColor: theme.colors.danger,
                  borderColor: '#FFFFFF',
                },
              ]}
            >
              <MapPin color="#FFFFFF" size={18} />
            </View>
          </Marker>
        ) : null}
      </Map>

      {/* Top overlay: Turn-by-Turn Navigation HUD OR Header + Search */}
      <View
        pointerEvents="box-none"
        style={[styles.topOverlay, { paddingTop: insets.top + 8 }]}
      >
        {isNavigating && navProgress && activeRoute ? (
          <View
            style={{
              backgroundColor: '#065F46',
              borderRadius: 16,
              padding: 14,
              gap: 8,
              elevation: 6,
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 3 },
              shadowOpacity: 0.3,
              shadowRadius: 6,
            }}
          >
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
              }}
            >
              <View
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 12,
                  backgroundColor: '#047857',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Navigation color="#FFFFFF" size={22} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="caption" color="#A7F3D0">
                  {navProgress.arrived
                    ? 'Arriving at destination'
                    : `In ${formatRouteDistance(navProgress.distanceToManeuverMeters)}`}
                </AppText>
                <AppText variant="subheading" color="#FFFFFF" numberOfLines={2}>
                  {navProgress.currentStep.instruction}
                </AppText>
              </View>
              {navLiveCoord?.speedKmh !== undefined ? (
                <View
                  style={{
                    backgroundColor: '#047857',
                    borderRadius: 10,
                    paddingHorizontal: 8,
                    paddingVertical: 6,
                    alignItems: 'center',
                  }}
                >
                  <AppText variant="bodyStrong" color="#FFFFFF">
                    {navLiveCoord.speedKmh}
                  </AppText>
                  <AppText variant="caption" color="#A7F3D0">
                    km/h
                  </AppText>
                </View>
              ) : null}
            </View>

            {navProgress.nextStep ? (
              <AppText variant="caption" color="#D1FAE5" numberOfLines={1}>
                Then: {navProgress.nextStep.instruction}
              </AppText>
            ) : null}

            {nextCngAhead ? (
              <Pressable
                onPress={() => {
                  setSelectedFuelStation(nextCngAhead.station);
                  flyToPoint(
                    nextCngAhead.station.longitude,
                    nextCngAhead.station.latitude,
                    15,
                  );
                }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  backgroundColor: '#047857',
                  borderRadius: 10,
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                }}
              >
                <Flame color="#6EE7B7" size={14} />
                <AppText
                  variant="caption"
                  color="#ECFDF5"
                  numberOfLines={1}
                  style={{ flex: 1 }}
                >
                  Next CNG: {nextCngAhead.station.name} (at{' '}
                  {nextCngAhead.kmAlongRoute} km)
                </AppText>
              </Pressable>
            ) : null}
          </View>
        ) : activeRoute && !isPickMode ? (
          <View
            style={[
              styles.googleDirectionsHeader,
              { backgroundColor: '#FFFFFF' },
            ]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <IconButton
                accessibilityLabel="Close route"
                icon={ArrowLeft}
                size={18}
                variant="plain"
                onPress={clearRoute}
              />

              <Pressable
                onPress={() => {
                  setPlannerOriginDraft(activeRoute.origin);
                  setPlannerDestDraft(activeRoute.destination);
                  setPlannerStopsDraft(activeRoute.stops ?? []);
                  setRoutePlannerOpen(true);
                }}
                style={{ flex: 1, gap: 5 }}
              >
                <View style={styles.directionsFieldBox}>
                  <View
                    style={{
                      width: 9,
                      height: 9,
                      borderRadius: 5,
                      backgroundColor: '#1A73E8',
                    }}
                  />
                  <AppText variant="small" numberOfLines={1} style={{ flex: 1 }}>
                    {activeRoute.origin.name}
                  </AppText>
                  {(activeRoute.stops?.length ?? 0) > 0 ? (
                    <Badge
                      label={`+${activeRoute.stops?.length} stop`}
                      tone="warning"
                    />
                  ) : null}
                </View>

                <View style={styles.directionsFieldBox}>
                  <MapPin color="#DC2626" size={13} />
                  <AppText variant="smallStrong" numberOfLines={1} style={{ flex: 1 }}>
                    {activeRoute.destination.name}
                  </AppText>
                </View>
              </Pressable>

              <IconButton
                accessibilityLabel="Swap origin and destination"
                icon={ArrowUpDown}
                size={17}
                variant="plain"
                onPress={() =>
                  startRouteTo(
                    activeRoute.origin,
                    activeRoute.destination,
                    routeProfile,
                    [...routeStops].reverse(),
                  )
                }
              />
            </View>

            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                borderTopColor: '#F1F5F9',
                borderTopWidth: 1,
                paddingTop: 8,
                gap: 4,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, flexShrink: 0 }}>
                {(
                  [
                    { key: 'driving', label: 'Drive' },
                    { key: 'bike', label: 'Bike' },
                    { key: 'walking', label: 'Walk' },
                  ] as const
                ).map(mode => {
                  const active = routeProfile === mode.key;
                  return (
                    <Pressable
                      key={mode.key}
                      onPress={() => {
                        setRouteProfile(mode.key);
                        startRouteTo(
                          activeRoute.destination,
                          activeRoute.origin,
                          mode.key,
                        );
                      }}
                      style={{
                        paddingHorizontal: 8,
                        paddingVertical: 5,
                        borderRadius: 999,
                        backgroundColor: active ? '#E8F0FE' : 'transparent',
                      }}
                    >
                      <AppText
                        variant="caption"
                        numberOfLines={1}
                        color={active ? '#1A73E8' : '#475569'}
                      >
                        {mode.label}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>

              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                <Pressable
                  onPress={() => setShowCngStations(v => !v)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 3,
                    paddingHorizontal: 7,
                    paddingVertical: 4,
                    borderRadius: 999,
                    backgroundColor: showCngStations ? '#D1FAE5' : '#F1F5F9',
                  }}
                >
                  <Flame
                    color={showCngStations ? '#059669' : '#94A3B8'}
                    size={12}
                  />
                  <AppText
                    variant="caption"
                    color={showCngStations ? '#047857' : '#64748B'}
                  >
                    CNG
                  </AppText>
                </Pressable>
                <Pressable
                  onPress={() => setShowPetrolStations(v => !v)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 3,
                    paddingHorizontal: 7,
                    paddingVertical: 4,
                    borderRadius: 999,
                    backgroundColor: showPetrolStations ? '#FEF3C7' : '#F1F5F9',
                  }}
                >
                  <Fuel
                    color={showPetrolStations ? '#D97706' : '#94A3B8'}
                    size={12}
                  />
                  <AppText
                    variant="caption"
                    color={showPetrolStations ? '#B45309' : '#64748B'}
                  >
                    Petrol
                  </AppText>
                </Pressable>
              </View>
            </View>
          </View>
        ) : (
          <>
            {/* Google Maps floating rounded pill search bar */}
            <View style={[styles.pillSearchBar, { backgroundColor: '#FFFFFF' }]}>
              <IconButton
                accessibilityLabel="Go back"
                icon={ArrowLeft}
                size={19}
                variant="plain"
                onPress={() => navigation.goBack()}
              />
              <Input
                placeholder={
                  isPickMode
                    ? 'Search or tap map to pick...'
                    : pickingOrigin
                      ? 'Choose starting point...'
                      : 'Search here'
                }
                value={searchQuery}
                onChangeText={setSearchQuery}
                onFocus={() => setSearchFocused(true)}
                onSubmitEditing={handleSearchSubmit}
                returnKeyType="search"
                containerStyle={{ flex: 1 }}
                style={{ minHeight: 40, borderWidth: 0, paddingHorizontal: 0 }}
              />
              {searchQuery ? (
                <IconButton
                  accessibilityLabel="Clear search"
                  icon={X}
                  size={16}
                  variant="plain"
                  onPress={() => {
                    setSearchQuery('');
                    setSearchFocused(false);
                  }}
                />
              ) : (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Toggle Online or Offline mode"
                    onPress={() => {
                      const nextMode: MapConnectivityMode =
                        connectivityMode === 'offline' ? 'online' : 'offline';
                      setConnectivityMode(nextMode);
                      toast.show(
                        nextMode === 'offline'
                          ? 'Switched to Offline mode'
                          : 'Switched to Online mode',
                        'info',
                      );
                    }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 4,
                      paddingHorizontal: 8,
                      paddingVertical: 5,
                      borderRadius: 999,
                      backgroundColor: effectiveOnline ? '#E6F4EA' : '#FEF3C7',
                    }}
                  >
                    {effectiveOnline ? (
                      <Wifi color="#137333" size={13} />
                    ) : (
                      <WifiOff color="#B45309" size={13} />
                    )}
                    <AppText
                      variant="caption"
                      color={effectiveOnline ? '#137333' : '#B45309'}
                    >
                      {effectiveOnline ? 'Online' : 'Offline'}
                    </AppText>
                  </Pressable>
                  <IconButton
                    accessibilityLabel="Saved offline maps"
                    icon={HardDriveDownload}
                    size={17}
                    variant="plain"
                    onPress={() => {
                      loadOfflinePacks();
                      setOfflineSheetOpen(true);
                    }}
                  />
                </View>
              )}
            </View>

            {!isPickMode ? (
              <ScrollView
                horizontal
                keyboardShouldPersistTaps="handled"
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.quickToolsRow}
              >
                {(
                  [
                    { id: 'restaurant', label: 'Restaurants', Icon: Utensils },
                    { id: 'atm', label: 'ATMs', Icon: Landmark },
                    { id: 'hospital', label: 'Hospital', Icon: HeartPulse },
                    { id: 'hotel', label: 'Hotels', Icon: Receipt },
                  ] as const
                ).map(cat => {
                  const active = exploreCategory === cat.id;
                  return (
                    <Pressable
                      key={cat.id}
                      accessibilityRole="button"
                      onPress={() => handleSelectExploreCategory(cat.id)}
                      style={[
                        styles.googleExploreChip,
                        { backgroundColor: active ? '#1A73E8' : '#FFFFFF' },
                      ]}
                    >
                      <cat.Icon
                        color={active ? '#FFFFFF' : '#3C4043'}
                        size={14}
                      />
                      <AppText
                        variant="caption"
                        color={active ? '#FFFFFF' : '#3C4043'}
                      >
                        {exploreLoading && active ? 'Finding...' : cat.label}
                      </AppText>
                    </Pressable>
                  );
                })}

                <Pressable
                  accessibilityRole="button"
                  onPress={() => setGoaFuelSheetOpen(true)}
                  style={[styles.googleExploreChip, { backgroundColor: '#FFFFFF' }]}
                >
                  <Fuel color="#059669" size={14} />
                  <AppText variant="caption" color="#3C4043">
                    Fuel & CNG
                  </AppText>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  onPress={() => setJourneySheetOpen(true)}
                  style={[
                    styles.googleExploreChip,
                    {
                      backgroundColor:
                        activeJourney?.tripId === tripId ? '#FCE8E6' : '#FFFFFF',
                    },
                  ]}
                >
                  <Route
                    color={
                      activeJourney?.tripId === tripId ? '#D93025' : '#1A73E8'
                    }
                    size={14}
                  />
                  <AppText
                    variant="caption"
                    color={
                      activeJourney?.tripId === tripId ? '#D93025' : '#3C4043'
                    }
                  >
                    {activeJourney?.tripId === tripId
                      ? `${activeJourney.isPaused ? 'Paused' : 'REC'} · ${formatStopwatch(activeElapsedSeconds)}`
                      : `Journey (${savedJourneys.length})`}
                  </AppText>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  onPress={() => setMembersSheetOpen(true)}
                  style={[styles.googleExploreChip, { backgroundColor: '#FFFFFF' }]}
                >
                  <Users
                    color={visibleSharingMembers.length > 0 ? '#137333' : '#3C4043'}
                    size={14}
                  />
                  <AppText variant="caption" color="#3C4043">
                    {memberFilterMode === 'none'
                      ? 'Members'
                      : `Members (${visibleSharingMembers.length})`}
                  </AppText>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    if (!geofenceDraftCenter) {
                      mapRef.current
                        ?.getCenter()
                        .then(center => {
                          if (center) {
                            setGeofenceDraftCenter({
                              longitude: center[0],
                              latitude: center[1],
                            });
                          }
                        })
                        .catch(() => undefined);
                    }
                    setGeofencesSheetOpen(true);
                  }}
                  style={[styles.googleExploreChip, { backgroundColor: '#FFFFFF' }]}
                >
                  <Radar color="#1A73E8" size={14} />
                  <AppText variant="caption" color="#3C4043">
                    Zones ({geofences.length})
                  </AppText>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  onPress={() => toggleLocationSharing(tripId, !isSharing)}
                  style={[
                    styles.googleExploreChip,
                    { backgroundColor: isSharing ? '#E6F4EA' : '#FFFFFF' },
                  ]}
                >
                  <LocateFixed
                    color={isSharing ? '#137333' : '#3C4043'}
                    size={14}
                  />
                  <AppText
                    variant="caption"
                    color={isSharing ? '#137333' : '#3C4043'}
                  >
                    {isSharing ? 'Sharing live' : 'Share loc'}
                  </AppText>
                </Pressable>
              </ScrollView>
            ) : null}
          </>
        )}

        {pickingGeofenceCenter && !isNavigating ? (
          <View
            style={[
              styles.offlineBanner,
              {
                backgroundColor: theme.colors.infoSoft,
                borderColor: theme.colors.info,
              },
            ]}
          >
            <Radar color={theme.colors.info} size={15} />
            <AppText variant="caption" style={{ flex: 1 }}>
              Tap anywhere on the map to set the geofence center.
            </AppText>
            <Pressable onPress={() => setPickingGeofenceCenter(false)}>
              <AppText variant="caption" color={theme.colors.info}>
                Cancel
              </AppText>
            </Pressable>
          </View>
        ) : null}

        {!effectiveOnline && readyPacksCount === 0 ? (
          <View
            style={[
              styles.offlineBanner,
              {
                backgroundColor: theme.colors.warningSoft,
                borderColor: theme.colors.warning,
              },
            ]}
          >
            <WifiOff color={theme.colors.warning} size={15} />
            <AppText variant="caption" style={{ flex: 1 }}>
              Offline mode: saved expense pins & Goa places work offline. Download a
              region when online for full street tiles.
            </AppText>
          </View>
        ) : null}

        {searchFocused ? (
          <Card
            style={[
              styles.searchDropdown,
              { borderColor: theme.colors.border, borderWidth: 1 },
            ]}
          >
            <ScrollView
              keyboardShouldPersistTaps="handled"
              style={{ maxHeight: 320 }}
            >
              {searchingOnline ? (
                <AppText
                  variant="caption"
                  color={theme.colors.textMuted}
                  style={{ padding: 10 }}
                >
                  Searching places...
                </AppText>
              ) : null}

              {onlineResults.map(res => (
                <Pressable
                  key={res.id}
                  onPress={() => selectSearchResult(res)}
                  style={styles.searchItem}
                >
                  <MapPin color="#1A73E8" size={16} />
                  <View style={{ flex: 1 }}>
                    <AppText variant="smallStrong" numberOfLines={1}>
                      {res.name}
                    </AppText>
                    <AppText variant="caption" color={theme.colors.textMuted}>
                      {res.subtitle}
                    </AppText>
                  </View>
                </Pressable>
              ))}

              {offlinePlaceMatches.slice(0, 6).map(place => (
                <Pressable
                  key={`m-off-${place.id}`}
                  onPress={() => selectOfflinePlace(place)}
                  style={styles.searchItem}
                >
                  <Compass color={theme.colors.secondary} size={16} />
                  <View style={{ flex: 1 }}>
                    <AppText variant="smallStrong" numberOfLines={1}>
                      {place.name}
                    </AppText>
                    <AppText variant="caption" color={theme.colors.textMuted}>
                      {place.area} · Offline place
                    </AppText>
                  </View>
                </Pressable>
              ))}

              {matchingExpenses.map(({ expense, lat, lng }) => (
                <Pressable
                  key={`m-exp-${expense.id}`}
                  onPress={() => {
                    setSearchFocused(false);
                    flyToPoint(lng, lat, 15);
                    if (isPickMode) {
                      setPickedLat(lat);
                      setPickedLng(lng);
                      setPickedLabel(expense.location_name || expense.title);
                    } else {
                      startRouteTo({
                        name: expense.location_name || expense.title,
                        latitude: lat,
                        longitude: lng,
                      });
                    }
                  }}
                  style={styles.searchItem}
                >
                  <MapPin color={theme.colors.primary} size={16} />
                  <View style={{ flex: 1 }}>
                    <AppText variant="smallStrong" numberOfLines={1}>
                      {expense.title}
                    </AppText>
                    <AppText variant="caption" color={theme.colors.textMuted}>
                      {expense.location_name ?? 'Expense pin'} ·{' '}
                      {formatMinor(expense.base_amount_minor, expense.base_currency)}
                    </AppText>
                  </View>
                </Pressable>
              ))}

              {isFuelSearchQuery ||
              (!searchingOnline &&
                onlineResults.length === 0 &&
                offlinePlaceMatches.length === 0 &&
                matchingExpenses.length === 0)
                ? matchingFuelStations.slice(0, 3).map(station => (
                    <Pressable
                      key={`m-fuel-${station.id}`}
                      onPress={() => {
                        setSearchFocused(false);
                        Keyboard.dismiss();
                        setSelectedFuelStation(station);
                        if (station.hasCng && !showCngStations) {
                          setShowCngStations(true);
                        }
                        if (station.hasPetrol && !showPetrolStations) {
                          setShowPetrolStations(true);
                        }
                        flyToPoint(station.longitude, station.latitude, 15);
                      }}
                      style={styles.searchItem}
                    >
                      {station.hasCng ? (
                        <Flame color="#059669" size={16} />
                      ) : (
                        <Fuel color="#D97706" size={16} />
                      )}
                      <View style={{ flex: 1 }}>
                        <AppText variant="smallStrong" numberOfLines={1}>
                          {station.name}
                        </AppText>
                        <AppText variant="caption" color={theme.colors.textMuted}>
                          {station.hasCng ? 'CNG + Petrol' : 'Petrol / Diesel'} ·{' '}
                          {station.area}
                        </AppText>
                      </View>
                    </Pressable>
                  ))
                : null}
            </ScrollView>
          </Card>
        ) : null}
      </View>

      {/* Google Maps Top-Right Circular Layers FAB */}
      {!isNavigating ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Map layers and types"
          onPress={() => setLayersSheetOpen(true)}
          style={[
            styles.topRightLayersFab,
            { top: insets.top + (activeRoute ? 174 : 118) },
          ]}
        >
          <Layers
            color={mapStyleId !== 'standard' ? '#1A73E8' : '#3C4043'}
            size={20}
          />
        </Pressable>
      ) : null}

      {/* Bottom Floating FABs + Full-Bleed Google Maps Sheet */}
      <View pointerEvents="box-none" style={styles.bottomOverlay}>
        {!isPickMode ? (
          <View style={styles.bottomFabColumn}>
            {pinnedExpenses.length > 0 && !activeRoute && !isNavigating ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Fit expense pins"
                onPress={fitExpensePins}
                style={styles.circleFab}
              >
                <Compass color="#3C4043" size={20} />
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="My location"
              onPress={centerOnUserLocation}
              style={styles.circleFab}
            >
              <LocateFixed color="#1A73E8" size={21} />
            </Pressable>
            {!activeRoute && !isNavigating ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Directions"
                onPress={() => {
                  if (droppedPin) {
                    startRouteTo({
                      name: droppedPin.name,
                      latitude: droppedPin.latitude,
                      longitude: droppedPin.longitude,
                    });
                    return;
                  }
                  if (selectedPoi) {
                    startRouteTo({
                      name: selectedPoi.name,
                      latitude: selectedPoi.latitude,
                      longitude: selectedPoi.longitude,
                    });
                    return;
                  }
                  setRoutePlannerOpen(true);
                }}
                style={styles.directionsFab}
              >
                <Navigation color="#FFFFFF" size={24} />
              </Pressable>
            ) : null}
          </View>
        ) : null}

        <View
          style={[
            styles.googleBottomSheet,
            { paddingBottom: Math.max(insets.bottom, 14) },
          ]}
        >
          <View style={styles.sheetHandle} />
          {isPickMode ? (
            <View style={{ gap: theme.spacing.sm }}>
              <View
                style={{
                  alignItems: 'center',
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                }}
              >
                <AppText variant="subheading">
                  {pickedLat !== null && pickedLng !== null
                    ? 'Selected map location'
                    : 'Tap map or search a place'}
                </AppText>
                {pickedLat !== null && pickedLng !== null ? (
                  <AppText variant="caption" color={theme.colors.textMuted}>
                    {pickedLat.toFixed(4)}, {pickedLng.toFixed(4)}
                  </AppText>
                ) : null}
              </View>
              <Input
                placeholder="Location name (e.g. Anjuna Beach)"
                value={pickedLabel}
                onChangeText={setPickedLabel}
                leftAccessory={<MapPin color={theme.colors.textSubtle} size={17} />}
              />
              <Button
                icon={Check}
                label="Use this location"
                disabled={pickedLat === null || pickedLng === null}
                onPress={confirmPickedLocation}
                fullWidth
              />
            </View>
          ) : selectedExpense ? (
            <View style={{ gap: theme.spacing.sm }}>
              <View
                style={{
                  alignItems: 'flex-start',
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  gap: theme.spacing.sm,
                }}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="subheading" numberOfLines={1}>
                    {selectedExpense.title}
                  </AppText>
                  <AppText variant="small" color={theme.colors.textMuted}>
                    {selectedExpense.location_name || 'Pinned expense'} ·{' '}
                    {formatDisplayDate(selectedExpense.transaction_date)}
                  </AppText>
                </View>
                <AppText variant="heading" color={theme.colors.primary}>
                  {formatMinor(
                    selectedExpense.base_amount_minor,
                    selectedExpense.base_currency,
                  )}
                </AppText>
              </View>
              <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
                <Button
                  label="Dismiss"
                  size="sm"
                  variant="outline"
                  onPress={() => setSelectedExpenseId(null)}
                  style={{ flex: 1 }}
                />
                <Button
                  icon={Navigation}
                  label="Route"
                  size="sm"
                  variant="soft"
                  onPress={() => {
                    const lat = toCoord(selectedExpense.latitude);
                    const lng = toCoord(selectedExpense.longitude);
                    if (lat !== null && lng !== null) {
                      startRouteTo({
                        name: selectedExpense.location_name || selectedExpense.title,
                        latitude: lat,
                        longitude: lng,
                      });
                    }
                  }}
                  style={{ flex: 1 }}
                />
                <Button
                  label="Details"
                  size="sm"
                  onPress={() =>
                    navigation.navigate('ExpenseDetails', {
                      tripId,
                      expenseId: selectedExpense.id,
                    })
                  }
                  style={{ flex: 1 }}
                />
              </View>
            </View>
          ) : selectedMemberPin ? (
            <View style={{ gap: theme.spacing.sm }}>
              <View style={{ alignItems: 'center', flexDirection: 'row', gap: 10 }}>
                <Avatar
                  name={selectedMemberPin.display_name}
                  size={42}
                  uri={selectedMemberPin.avatar_url}
                />
                <View style={{ flex: 1 }}>
                  <AppText variant="subheading" numberOfLines={1}>
                    {selectedMemberPin.display_name}
                  </AppText>
                  <AppText variant="caption" color={theme.colors.textMuted}>
                    Sharing live location
                  </AppText>
                </View>
                <IconButton
                  accessibilityLabel="Dismiss member card"
                  icon={X}
                  size={16}
                  variant="plain"
                  onPress={() => setSelectedMemberPin(null)}
                />
              </View>
              <View
                style={{
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  gap: theme.spacing.sm,
                }}
              >
                <Button
                  icon={Navigation}
                  label="Route"
                  size="sm"
                  variant="soft"
                  onPress={() => {
                    if (
                      selectedMemberPin.latitude !== null &&
                      selectedMemberPin.longitude !== null
                    ) {
                      const target = selectedMemberPin;
                      setSelectedMemberPin(null);
                      startRouteTo({
                        name: target.display_name,
                        latitude: target.latitude as number,
                        longitude: target.longitude as number,
                      });
                    }
                  }}
                  style={{ flex: 1 }}
                />
                {selectedMemberPin.mobile &&
                  selectedMemberPin.user_id !== user?.id ? (
                  <Button
                    icon={Phone}
                    label="Call"
                    size="sm"
                    variant="outline"
                    onPress={() =>
                      openMemberDialer(
                        selectedMemberPin.display_name,
                        selectedMemberPin.mobile,
                        msg => toast.show(msg, 'error'),
                      )
                    }
                    style={{ flex: 1 }}
                  />
                ) : null}
                <Button
                  icon={BellRing}
                  label="Ring alert"
                  size="sm"
                  variant="danger"
                  onPress={async () => {
                    try {
                      await api.tracking.triggerAlert(
                        tripId,
                        selectedMemberPin.member_id,
                      );
                      toast.show(
                        `Sound & vibration alert sent to ${selectedMemberPin.display_name}`,
                        'success',
                      );
                      queryClient.invalidateQueries({
                        queryKey: queryKeys.tripLocations(tripId),
                      });
                    } catch (err) {
                      toast.show(errorMessage(err), 'error');
                    }
                  }}
                  style={{ flex: 1 }}
                />
              </View>
            </View>
          ) : selectedFuelStation ? (
            <View style={{ gap: theme.spacing.sm }}>
              <View
                style={{
                  alignItems: 'flex-start',
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  gap: theme.spacing.sm,
                }}
              >
                <View style={{ flex: 1, gap: 4 }}>
                  <AppText variant="subheading" numberOfLines={2}>
                    {selectedFuelStation.name}
                  </AppText>
                  <AppText variant="small" color={theme.colors.textMuted}>
                    {selectedFuelStation.brand} · {selectedFuelStation.area}
                  </AppText>
                  {selectedFuelStation.note ? (
                    <AppText variant="caption" color={theme.colors.textSubtle}>
                      {selectedFuelStation.note}
                    </AppText>
                  ) : null}
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
                    {selectedFuelStation.hasCng ? (
                      <Badge label="CNG Available" tone="success" />
                    ) : null}
                    {selectedFuelStation.hasPetrol ? (
                      <Badge label="Petrol" tone="warning" />
                    ) : null}
                    {selectedFuelStation.hasDiesel ? (
                      <Badge label="Diesel" tone="info" />
                    ) : null}
                    <Badge
                      label={
                        selectedFuelStation.source === 'osm-live'
                          ? 'Live OSM'
                          : selectedFuelStation.source === 'cached'
                            ? 'Cached Offline'
                            : 'Verified Location'
                      }
                      tone="neutral"
                    />
                  </View>
                </View>
                <IconButton
                  accessibilityLabel="Dismiss station card"
                  icon={X}
                  size={16}
                  variant="plain"
                  onPress={() => setSelectedFuelStation(null)}
                />
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }}>
                <Button
                  label="Dismiss"
                  size="sm"
                  variant="outline"
                  onPress={() => setSelectedFuelStation(null)}
                  style={{ flex: 1 }}
                />
                {activeRoute ? (
                  <Button
                    icon={Plus}
                    label="Add Stop"
                    size="sm"
                    variant="soft"
                    onPress={() => {
                      addStopToActiveRoute({
                        name: selectedFuelStation.name,
                        latitude: selectedFuelStation.latitude,
                        longitude: selectedFuelStation.longitude,
                      });
                      setSelectedFuelStation(null);
                    }}
                    style={{ flex: 1 }}
                  />
                ) : null}
                <Button
                  icon={Navigation}
                  label={effectiveOnline ? 'Route (Online)' : 'Route (Offline)'}
                  size="sm"
                  onPress={() =>
                    startRouteTo({
                      name: selectedFuelStation.name,
                      latitude: selectedFuelStation.latitude,
                      longitude: selectedFuelStation.longitude,
                    })
                  }
                  style={{ flex: 1 }}
                />
              </View>
            </View>
          ) : selectedPoi ? (
            <View style={{ gap: theme.spacing.sm }}>
              <View
                style={{
                  alignItems: 'flex-start',
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  gap: theme.spacing.sm,
                }}
              >
                <View style={{ flex: 1, gap: 4 }}>
                  <AppText variant="subheading" numberOfLines={2}>
                    {selectedPoi.name}
                  </AppText>
                  <AppText variant="small" color={theme.colors.textMuted}>
                    {selectedPoi.subtitle}
                  </AppText>
                  <View style={{ flexDirection: 'row', gap: 6, marginTop: 2 }}>
                    <Badge label={selectedPoi.category.toUpperCase()} tone="info" />
                    <Badge
                      label={`${formatRouteDistance(selectedPoi.distanceMeters)} away`}
                      tone="neutral"
                    />
                  </View>
                </View>
                <IconButton
                  accessibilityLabel="Dismiss place card"
                  icon={X}
                  size={16}
                  variant="plain"
                  onPress={() => setSelectedPoi(null)}
                />
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }}>
                <Button
                  icon={Navigation}
                  label="Route"
                  size="sm"
                  onPress={() =>
                    startRouteTo({
                      name: selectedPoi.name,
                      latitude: selectedPoi.latitude,
                      longitude: selectedPoi.longitude,
                    })
                  }
                  style={{ flex: 1 }}
                />
                {activeRoute ? (
                  <Button
                    icon={Plus}
                    label="Add Stop"
                    size="sm"
                    variant="soft"
                    onPress={() => {
                      addStopToActiveRoute({
                        name: selectedPoi.name,
                        latitude: selectedPoi.latitude,
                        longitude: selectedPoi.longitude,
                      });
                      setSelectedPoi(null);
                    }}
                    style={{ flex: 1 }}
                  />
                ) : null}
                <Button
                  icon={Receipt}
                  label="Expense"
                  size="sm"
                  variant="outline"
                  onPress={() => {
                    navigation.navigate('ExpenseForm', {
                      tripId,
                      initialTitle: selectedPoi.name,
                      initialLocationName: selectedPoi.name,
                      initialLatitude: selectedPoi.latitude,
                      initialLongitude: selectedPoi.longitude,
                    });
                  }}
                  style={{ flex: 1 }}
                />
              </View>
            </View>
          ) : droppedPin ? (
            <View style={{ gap: theme.spacing.sm }}>
              <View
                style={{
                  alignItems: 'flex-start',
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  gap: theme.spacing.sm,
                }}
              >
                <View style={{ flex: 1, gap: 4 }}>
                  <AppText variant="subheading" numberOfLines={2}>
                    {droppedPin.loading ? 'Resolving place...' : droppedPin.name}
                  </AppText>
                  <AppText variant="caption" color={theme.colors.textMuted}>
                    Dropped pin · {droppedPin.subtitle}
                  </AppText>
                </View>
                <IconButton
                  accessibilityLabel="Dismiss dropped pin"
                  icon={X}
                  size={16}
                  variant="plain"
                  onPress={() => setDroppedPin(null)}
                />
              </View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: theme.spacing.xs }}
              >
                <Button
                  icon={Navigation}
                  label="Directions"
                  size="sm"
                  onPress={() =>
                    startRouteTo({
                      name: droppedPin.name,
                      latitude: droppedPin.latitude,
                      longitude: droppedPin.longitude,
                    })
                  }
                  style={{ backgroundColor: '#1A73E8' }}
                />
                {activeRoute ? (
                  <Button
                    icon={Plus}
                    label="Add Stop"
                    size="sm"
                    variant="soft"
                    onPress={() => {
                      addStopToActiveRoute({
                        name: droppedPin.name,
                        latitude: droppedPin.latitude,
                        longitude: droppedPin.longitude,
                      });
                      setDroppedPin(null);
                    }}
                  />
                ) : null}
                <Button
                  icon={Receipt}
                  label="Add Expense"
                  size="sm"
                  variant="outline"
                  onPress={() => {
                    navigation.navigate('ExpenseForm', {
                      tripId,
                      initialLocationName: droppedPin.name,
                      initialLatitude: droppedPin.latitude,
                      initialLongitude: droppedPin.longitude,
                    });
                  }}
                />
                <Button
                  icon={Shield}
                  label="Safe Zone"
                  size="sm"
                  variant="outline"
                  onPress={() => {
                    setGeofenceDraftCenter({
                      latitude: droppedPin.latitude,
                      longitude: droppedPin.longitude,
                    });
                    setDroppedPin(null);
                    setGeofencesSheetOpen(true);
                  }}
                />
              </ScrollView>
            </View>
          ) : isNavigating && navProgress && activeRoute ? (
            <View style={{ gap: theme.spacing.sm }}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: theme.spacing.sm,
                }}
              >
                <View style={{ flex: 1 }}>
                  <AppText variant="heading" color="#059669">
                    {formatRouteDuration(navProgress.remainingDurationSeconds)}
                  </AppText>
                  <AppText variant="caption" color={theme.colors.textMuted}>
                    {formatRouteDistance(navProgress.remainingDistanceMeters)} left
                    {' · '}To {activeRoute.destination.name}
                  </AppText>
                </View>
                {!navFollowCamera ? (
                  <Button
                    icon={LocateFixed}
                    label="Recenter"
                    size="sm"
                    variant="soft"
                    onPress={() => {
                      setNavFollowCamera(true);
                      const lat =
                        navLiveCoord?.latitude ??
                        deviceOrigin?.latitude ??
                        activeRoute.origin.latitude;
                      const lng =
                        navLiveCoord?.longitude ??
                        deviceOrigin?.longitude ??
                        activeRoute.origin.longitude;
                      cameraRef.current?.flyTo({
                        center: [lng, lat],
                        zoom: 16,
                        pitch: 45,
                        duration: 450,
                      });
                    }}
                  />
                ) : null}
                <Button
                  icon={Square}
                  label="Exit"
                  size="sm"
                  variant="danger"
                  onPress={stopNavigation}
                />
              </View>
            </View>
          ) : displayedJourney ? (
            <View style={{ gap: theme.spacing.sm }}>
              <View style={{ alignItems: 'center', flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <AppText variant="subheading" numberOfLines={1}>
                    {displayedJourney.title}
                  </AppText>
                  <AppText variant="caption" color={theme.colors.textMuted}>
                    {formatRouteDistance(displayedJourney.distanceMeters)} ·{' '}
                    {formatRouteDuration(displayedJourney.durationSeconds)} · Saved
                    journey
                  </AppText>
                </View>
                <IconButton
                  accessibilityLabel="Close journey preview"
                  icon={X}
                  size={16}
                  variant="plain"
                  onPress={() => setDisplayedJourney(null)}
                />
              </View>
            </View>
          ) : activeRoute || routeLoading ? (
            <View style={{ gap: theme.spacing.sm }}>
              {routeLoading && !activeRoute ? (
                <AppText variant="bodyStrong">Calculating fastest route...</AppText>
              ) : activeRoute ? (
                <>
                  <View
                    style={{
                      alignItems: 'center',
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      gap: theme.spacing.sm,
                    }}
                  >
                    <View style={{ alignItems: 'baseline', flexDirection: 'row', gap: 8 }}>
                      <AppText variant="heading" color="#137333">
                        {formatRouteDuration(activeRoute.durationSeconds)}
                      </AppText>
                      <AppText variant="small" color={theme.colors.textMuted}>
                        ({formatRouteDistance(activeRoute.distanceMeters)})
                      </AppText>
                    </View>
                    <Badge
                      label={
                        activeRoute.source === 'osrm'
                          ? 'Fastest'
                          : activeRoute.source === 'cached'
                            ? 'Cached'
                            : 'Offline'
                      }
                      tone={activeRoute.source === 'offline' ? 'warning' : 'success'}
                    />
                  </View>

                  {(activeRoute.stops?.length ?? 0) > 0 ? (
                    <AppText variant="caption" color="#B45309" numberOfLines={1}>
                      Stops: {(activeRoute.stops ?? []).map(s => s.name).join(' → ')}
                    </AppText>
                  ) : null}

                  {routeOptions.length > 1 ? (
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={{ gap: 6, paddingVertical: 2 }}
                    >
                      {routeOptions.map((opt, idx) => {
                        const active = idx === selectedRouteIndex;
                        return (
                          <Chip
                            key={`alt-opt-${idx}`}
                            label={`${opt.label ?? `Route ${idx + 1}`} · ${formatRouteDuration(opt.durationSeconds)} · ${formatRouteDistance(opt.distanceMeters)}`}
                            selected={active}
                            onPress={() => selectAlternativeRoute(idx)}
                          />
                        );
                      })}
                    </ScrollView>
                  ) : null}

                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 8,
                      paddingTop: 2,
                    }}
                  >
                    <Button
                      icon={Navigation}
                      label="Start"
                      size="sm"
                      onPress={() => startNavigation(activeRoute)}
                      style={{ backgroundColor: '#1A73E8', flex: 1.2 }}
                    />
                    {activeRoute.steps.length > 0 ? (
                      <Button
                        label={stepsExpanded ? 'Hide steps' : `${activeRoute.steps.length} steps`}
                        size="sm"
                        variant="outline"
                        onPress={() => setStepsExpanded(v => !v)}
                        style={{ flex: 1 }}
                      />
                    ) : null}
                    <Button
                      icon={Fuel}
                      label={
                        fetchingRouteFuel
                          ? '...'
                          : `${filteredRouteFuelStops.length} fuel`
                      }
                      size="sm"
                      variant="soft"
                      onPress={() => setRouteFuelExpanded(v => !v)}
                      style={{ flex: 1 }}
                    />
                  </View>

                  {stepsExpanded && activeRoute.steps.length > 0 ? (
                    <ScrollView style={{ maxHeight: 150 }}>
                      {activeRoute.steps.map((step, idx) => (
                        <View
                          key={`${idx}-${step.instruction}`}
                          style={{
                            borderTopColor: theme.colors.border,
                            borderTopWidth: idx > 0 ? StyleSheet.hairlineWidth : 0,
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            paddingVertical: 6,
                            gap: 8,
                          }}
                        >
                          <AppText variant="caption" style={{ flex: 1 }}>
                            {idx + 1}. {step.instruction}
                          </AppText>
                          {step.distanceMeters > 0 ? (
                            <AppText variant="caption" color={theme.colors.textMuted}>
                              {formatRouteDistance(step.distanceMeters)}
                            </AppText>
                          ) : null}
                        </View>
                      ))}
                    </ScrollView>
                  ) : null}

                  {routeFuelExpanded ? (
                    <ScrollView style={{ maxHeight: 160 }}>
                      {filteredRouteFuelStops.length === 0 ? (
                        <AppText
                          variant="caption"
                          color={theme.colors.textMuted}
                          style={{ paddingVertical: 6 }}
                        >
                          No Petrol/CNG stations matched along this route.
                        </AppText>
                      ) : (
                        filteredRouteFuelStops.map((stop, idx) => (
                          <Pressable
                            key={`rfs-${stop.station.id}-${idx}`}
                            onPress={() => {
                              setSelectedFuelStation(stop.station);
                              flyToPoint(
                                stop.station.longitude,
                                stop.station.latitude,
                                14.5,
                              );
                            }}
                            style={{
                              alignItems: 'center',
                              borderTopColor: theme.colors.border,
                              borderTopWidth: idx > 0 ? StyleSheet.hairlineWidth : 0,
                              flexDirection: 'row',
                              gap: 8,
                              paddingVertical: 7,
                            }}
                          >
                            {stop.station.hasCng ? (
                              <Flame color="#059669" size={14} />
                            ) : (
                              <Fuel color="#D97706" size={14} />
                            )}
                            <View style={{ flex: 1 }}>
                              <AppText variant="smallStrong" numberOfLines={1}>
                                {stop.station.name}
                              </AppText>
                              <AppText variant="caption" color={theme.colors.textMuted}>
                                At {stop.kmAlongRoute} km ·{' '}
                                {stop.distanceFromRouteKm} km off route ·{' '}
                                {stop.station.hasCng ? 'CNG + Petrol' : 'Petrol'}
                              </AppText>
                            </View>
                          </Pressable>
                        ))
                      )}
                    </ScrollView>
                  ) : null}

                </>
              ) : null}
            </View>
          ) : (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: theme.spacing.sm,
              }}
            >
              <View style={{ flex: 1 }}>
                <AppText variant="bodyStrong" numberOfLines={1}>
                  Explore {deviceOrigin?.name?.split('(')[0].trim() || trip?.destination || 'India'}
                </AppText>
                <AppText variant="caption" color={theme.colors.textMuted} numberOfLines={1}>
                  {pinnedExpenses.length} expense pin{pinnedExpenses.length === 1 ? '' : 's'}
                  {readyPacksCount > 0 ? ` · ${readyPacksCount} offline saved` : ''} · Tap map to drop pin
                </AppText>
              </View>
              <Button
                icon={Fuel}
                label="Fuel"
                size="sm"
                variant="soft"
                onPress={() => setGoaFuelSheetOpen(true)}
              />
            </View>
          )}
        </View>
      </View>

      {/* Offline Regions Sheet */}
      <BottomSheet
        visible={offlineSheetOpen}
        onClose={() => setOfflineSheetOpen(false)}
        title="Offline maps"
        subtitle="Download street & landmark tiles to view maps without internet"
        scrollable
      >
        <View style={{ gap: theme.spacing.md }}>
          <View
            style={{
              alignItems: 'center',
              flexDirection: 'row',
              justifyContent: 'space-between',
            }}
          >
            <Badge
              label={isOnline ? 'Online · Ready to download' : 'Offline mode'}
              tone={isOnline ? 'success' : 'warning'}
            />
            <AppText variant="caption" color={theme.colors.textMuted}>
              Cached: {formatBytes(totalCachedBytes)}
            </AppText>
          </View>

          {downloadingKey && downloadProgress ? (
            <Card tone="primary" style={{ gap: theme.spacing.xs }}>
              <AppText variant="smallStrong">
                Downloading offline map ({downloadProgress.percent}%)
              </AppText>
              <ProgressBar
                percent={downloadProgress.percent}
                color={theme.colors.primary}
              />
              <AppText variant="caption" color={theme.colors.textMuted}>
                {downloadProgress.tiles} tiles saved
              </AppText>
            </Card>
          ) : null}

          <Button
            icon={Download}
            label="Download visible map area"
            loading={downloadingKey === `viewport-${tripId}`}
            disabled={!isOnline || Boolean(downloadingKey)}
            onPress={downloadVisibleViewport}
            fullWidth
          />

          <Divider />
          <AppText variant="smallStrong">Quick trip regions</AppText>

          {OFFLINE_REGION_PRESETS.map(preset => {
            const existing = packs.find(
              entry => String(entry.pack.metadata?.presetId ?? '') === preset.id,
            );
            const isComplete = existing?.status?.state === 'complete';
            const sizeBytes =
              existing?.status?.completedResourceSize ??
              existing?.status?.completedTileSize ??
              0;

            return (
              <Card key={preset.id} style={{ gap: theme.spacing.xs }}>
                <View
                  style={{
                    alignItems: 'center',
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    gap: theme.spacing.sm,
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <AppText variant="bodyStrong">{preset.title}</AppText>
                    <AppText variant="caption" color={theme.colors.textMuted}>
                      {preset.subtitle}
                    </AppText>
                  </View>
                  {isComplete ? (
                    <Badge label="Offline ready" tone="success" />
                  ) : null}
                </View>

                {existing ? (
                  <View
                    style={{
                      alignItems: 'center',
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      marginTop: 4,
                    }}
                  >
                    <AppText variant="caption" color={theme.colors.textMuted}>
                      {existing.status?.completedTileCount ?? 0} tiles ·{' '}
                      {formatBytes(sizeBytes)}
                    </AppText>
                    <View style={{ flexDirection: 'row', gap: theme.spacing.xs }}>
                      <Button
                        icon={RefreshCw}
                        label="Update"
                        size="sm"
                        variant="soft"
                        disabled={!isOnline}
                        onPress={() => revalidatePack(existing.pack.id)}
                      />
                      <Button
                        icon={Trash2}
                        label="Remove"
                        size="sm"
                        variant="outline"
                        onPress={() => deletePack(existing.pack.id)}
                      />
                    </View>
                  </View>
                ) : (
                  <Button
                    icon={Download}
                    label="Download region"
                    size="sm"
                    variant="soft"
                    loading={downloadingKey === preset.id}
                    disabled={!isOnline || Boolean(downloadingKey)}
                    onPress={() =>
                      downloadRegionPack(
                        preset.id,
                        preset.title,
                        preset.subtitle,
                        preset.bounds,
                        preset.minZoom,
                        preset.maxZoom,
                      )
                    }
                  />
                )}
              </Card>
            );
          })}

          {packs.some(
            entry =>
              !OFFLINE_REGION_PRESETS.some(
                p => p.id === String(entry.pack.metadata?.presetId ?? ''),
              ),
          ) ? (
            <>
              <Divider />
              <AppText variant="smallStrong">Custom downloaded regions</AppText>
              {packs
                .filter(
                  entry =>
                    !OFFLINE_REGION_PRESETS.some(
                      p => p.id === String(entry.pack.metadata?.presetId ?? ''),
                    ),
                )
                .map(entry => (
                  <Card key={entry.pack.id} style={{ gap: theme.spacing.xs }}>
                    <View
                      style={{
                        alignItems: 'center',
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                      }}
                    >
                      <View style={{ flex: 1 }}>
                        <AppText variant="bodyStrong">
                          {String(entry.pack.metadata?.title ?? 'Custom area')}
                        </AppText>
                        <AppText variant="caption" color={theme.colors.textMuted}>
                          {entry.status?.completedTileCount ?? 0} tiles ·{' '}
                          {formatBytes(
                            entry.status?.completedResourceSize ??
                            entry.status?.completedTileSize ??
                            0,
                          )}
                        </AppText>
                      </View>
                      <Button
                        icon={Trash2}
                        label="Remove"
                        size="sm"
                        variant="outline"
                        onPress={() => deletePack(entry.pack.id)}
                      />
                    </View>
                  </Card>
                ))}
            </>
          ) : null}
        </View>
      </BottomSheet>

      <MembersLocationSheet
        visible={membersSheetOpen}
        onClose={() => setMembersSheetOpen(false)}
        currentUserId={user?.id ?? null}
        members={memberLocations}
        alerts={tripAlerts}
        isSharing={isSharing}
        filterMode={memberFilterMode}
        selectedMemberIds={selectedMemberIds}
        onChangeFilterMode={setMemberFilterMode}
        onToggleSelectedMember={toggleSelectedMember}
        onToggleSharing={async enabled => {
          await toggleLocationSharing(tripId, enabled);
        }}
        onRefreshNow={async () => {
          await pushCurrentLocation(tripId);
          toast.show('Location ping sent', 'success');
        }}
        onFocusMember={member => {
          if (member.latitude !== null && member.longitude !== null) {
            setSelectedMemberPin(member);
            flyToPoint(member.longitude, member.latitude, 15);
          }
        }}
        onRouteToMember={member => {
          if (member.latitude !== null && member.longitude !== null) {
            startRouteTo({
              name: member.display_name,
              latitude: member.latitude,
              longitude: member.longitude,
            });
          }
        }}
        onTriggerAlert={async (member, message) => {
          try {
            await api.tracking.triggerAlert(tripId, member.member_id, message);
            await queryClient.invalidateQueries({
              queryKey: queryKeys.tripLocations(tripId),
            });
            toast.show(
              `Ringing alert sent to ${member.display_name}`,
              'success',
            );
          } catch (err) {
            toast.show(errorMessage(err), 'error');
          }
        }}
        onCancelAlert={async alertId => {
          try {
            await api.tracking.cancelAlert(tripId, alertId);
            await queryClient.invalidateQueries({
              queryKey: queryKeys.tripLocations(tripId),
            });
            toast.show('Alert stopped', 'info');
          } catch (err) {
            toast.show(errorMessage(err), 'error');
          }
        }}
      />

      <JourneyTrackerSheet
        visible={journeySheetOpen}
        onClose={() => setJourneySheetOpen(false)}
        tripId={tripId}
        activeJourney={activeJourney}
        activeDistanceMeters={activeDistanceMeters}
        activeElapsedSeconds={activeElapsedSeconds}
        savedJourneys={savedJourneys}
        queuedJourneys={queuedJourneys}
        selectedJourneyId={displayedJourney?.id ?? null}
        onStartJourney={async mode => {
          await startJourney(tripId, mode);
        }}
        onPauseJourney={pauseJourney}
        onResumeJourney={resumeJourney}
        onSaveJourney={async (title, notes) => {
          await stopAndSaveJourney(title, notes);
        }}
        onDiscardJourney={discardJourney}
        onSelectJourney={item => {
          const isSaved = (j: TripJourney | QueuedJourneyItem): j is TripJourney =>
            'route_geojson' in j;
          const coords: LngLat[] = isSaved(item)
            ? item.route_geojson.geometry.coordinates
            : item.points.map(p => [p.lng, p.lat] as LngLat);
          setDisplayedJourney({
            id: isSaved(item) ? item.id : item.uuid,
            title: item.title,
            coordinates: coords,
            distanceMeters: isSaved(item)
              ? item.distance_meters
              : item.distanceMeters,
            durationSeconds: isSaved(item)
              ? item.duration_seconds
              : item.durationSeconds,
          });
          const bounds = getBoundsFromPoints(coords);
          if (bounds) {
            cameraRef.current?.fitBounds(bounds, {
              padding: { top: 160, right: 55, bottom: 220, left: 55 },
              duration: 600,
            });
          }
        }}
        onDeleteJourney={async journeyId => {
          try {
            await api.tracking.deleteJourney(tripId, journeyId);
            if (displayedJourney?.id === journeyId) {
              setDisplayedJourney(null);
            }
            await queryClient.invalidateQueries({
              queryKey: queryKeys.journeys(tripId),
            });
            toast.show('Journey deleted', 'info');
          } catch (err) {
            toast.show(errorMessage(err), 'error');
          }
        }}
      />

      <GeofencesSheet
        visible={geofencesSheetOpen}
        onClose={() => setGeofencesSheetOpen(false)}
        geofences={geofences}
        draftCenter={geofenceDraftCenter}
        onStartPickOnMap={() => {
          setGeofencesSheetOpen(false);
          setPickingGeofenceCenter(true);
        }}
        onCreateGeofence={async input => {
          try {
            await api.tracking.createGeofence(tripId, input);
            await queryClient.invalidateQueries({
              queryKey: queryKeys.tripLocations(tripId),
            });
            toast.show(`Safe zone "${input.name}" saved`, 'success');
          } catch (err) {
            toast.show(errorMessage(err), 'error');
          }
        }}
        onToggleGeofence={async (fence, isActive) => {
          try {
            await api.tracking.updateGeofence(tripId, fence.id, {
              is_active: isActive,
            });
            await queryClient.invalidateQueries({
              queryKey: queryKeys.tripLocations(tripId),
            });
          } catch (err) {
            toast.show(errorMessage(err), 'error');
          }
        }}
        onDeleteGeofence={async fenceId => {
          try {
            await api.tracking.deleteGeofence(tripId, fenceId);
            await queryClient.invalidateQueries({
              queryKey: queryKeys.tripLocations(tripId),
            });
            toast.show('Geofence deleted', 'info');
          } catch (err) {
            toast.show(errorMessage(err), 'error');
          }
        }}
        onFocusGeofence={(fence: TripGeofence) => {
          flyToPoint(fence.longitude, fence.latitude, 15);
        }}
      />

      <GoaRoutesAndFuelSheet
        visible={goaFuelSheetOpen}
        onClose={() => setGoaFuelSheetOpen(false)}
        connectivityMode={connectivityMode}
        effectiveOnline={effectiveOnline}
        networkOnline={isOnline}
        onChangeConnectivityMode={setConnectivityMode}
        showCngStations={showCngStations}
        onToggleShowCng={setShowCngStations}
        showPetrolStations={showPetrolStations}
        onToggleShowPetrol={setShowPetrolStations}
        hasActiveRoute={Boolean(activeRoute)}
        routeOriginName={activeRoute?.origin.name}
        routeDestinationName={activeRoute?.destination.name}
        routeFuelStops={filteredRouteFuelStops}
        refreshingStations={fetchingRouteFuel || refreshingStations}
        onRefreshRouteFuel={() => {
          if (activeRoute && effectiveOnline) {
            setFetchingRouteFuel(true);
            fetchFuelStationsAlongRouteOsm(activeRoute.coordinates, batch => {
              setFuelStations(prev => {
                const merged = mergeFuelStations(
                  mergeFuelStations(VERIFIED_GOA_FUEL_STATIONS, prev),
                  batch,
                );
                saveCachedFuelStations(merged);
                return merged;
              });
            })
              .catch(() => undefined)
              .finally(() => setFetchingRouteFuel(false));
          } else {
            refreshLiveStations(false);
          }
        }}
        onOpenRoutePlanner={() => setRoutePlannerOpen(true)}
        onSelectStation={station => {
          if (station.hasCng) setShowCngStations(true);
          if (station.hasPetrol) setShowPetrolStations(true);
          setSelectedFuelStation(station);
          flyToPoint(station.longitude, station.latitude, 15);
        }}
      />

      <RoutePlannerSheet
        visible={routePlannerOpen}
        onClose={() => setRoutePlannerOpen(false)}
        effectiveOnline={effectiveOnline}
        initialOrigin={
          plannerOriginDraft ?? activeRoute?.origin ?? deviceOrigin ?? null
        }
        initialDestination={
          plannerDestDraft ?? activeRoute?.destination ?? null
        }
        initialStops={plannerStopsDraft}
        locationServicesDisabled={locationServicesDisabled}
        onOpenLocationSettings={openDeviceLocationSettings}
        onResolveCurrentLocation={async (requestPerm = true) => {
          return fetchCurrentDevicePoint(requestPerm);
        }}
        onStartPickOnMap={target => {
          setRoutePickTarget(target);
          toast.show(
            target === 'origin'
              ? 'Tap anywhere on the map to set Start location'
              : target === 'destination'
                ? 'Tap anywhere on the map to set Destination'
                : `Tap anywhere on the map to set Stop ${target.stopIndex + 1}`,
            'info',
          );
        }}
        onSubmitRoute={(origin, destination, stops) => {
          startRouteTo(destination, origin, routeProfile, stops);
        }}
        fuelStations={fuelStations}
      />

      <MapLayersSheet
        visible={layersSheetOpen}
        onClose={() => setLayersSheetOpen(false)}
        mapStyleId={mapStyleId}
        onSelectMapStyle={id => {
          setMapStyleId(id);
          setLayersSheetOpen(false);
        }}
        showCngStations={showCngStations}
        onToggleShowCng={setShowCngStations}
        showPetrolStations={showPetrolStations}
        onToggleShowPetrol={setShowPetrolStations}
        showExpenses={showExpenses}
        onToggleShowExpenses={setShowExpenses}
        showMembers={showMembers}
        onToggleShowMembers={setShowMembers}
        showGeofences={showGeofences}
        onToggleShowGeofences={setShowGeofences}
        showLandmarks={showLandmarks}
        onToggleShowLandmarks={setShowLandmarks}
        onOpenOfflinePacks={() => {
          loadOfflinePacks();
          setOfflineSheetOpen(true);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  map: {
    flex: 1,
  },
  topOverlay: {
    left: 12,
    position: 'absolute',
    right: 12,
    top: 0,
    gap: 8,
  },
  headerRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  headerTitleBox: {
    borderRadius: 14,
    borderWidth: 1,
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  offlineButton: {
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 10,
  },
  searchBar: {
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 2,
  },
  searchDropdown: {
    borderRadius: 14,
    padding: 4,
  },
  searchItem: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  offlineBanner: {
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  pillSearchBar: {
    alignItems: 'center',
    borderRadius: 28,
    elevation: 6,
    flexDirection: 'row',
    gap: 4,
    minHeight: 50,
    paddingHorizontal: 8,
    paddingVertical: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.16,
    shadowRadius: 6,
  },
  googleDirectionsHeader: {
    borderRadius: 18,
    elevation: 6,
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.16,
    shadowRadius: 6,
  },
  directionsFieldBox: {
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  googleExploreChip: {
    alignItems: 'center',
    borderRadius: 20,
    elevation: 4,
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.14,
    shadowRadius: 4,
  },
  topRightLayersFab: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    elevation: 5,
    height: 44,
    justifyContent: 'center',
    position: 'absolute',
    right: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    width: 44,
  },
  bottomOverlay: {
    bottom: 0,
    left: 0,
    position: 'absolute',
    right: 0,
  },
  bottomFabColumn: {
    alignItems: 'center',
    alignSelf: 'flex-end',
    gap: 10,
    marginBottom: 12,
    marginRight: 14,
  },
  circleFab: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    elevation: 5,
    height: 48,
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 5,
    width: 48,
  },
  directionsFab: {
    alignItems: 'center',
    backgroundColor: '#1A73E8',
    borderRadius: 16,
    elevation: 6,
    height: 54,
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    width: 54,
  },
  googleBottomSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    elevation: 10,
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.14,
    shadowRadius: 8,
  },
  sheetHandle: {
    alignSelf: 'center',
    backgroundColor: '#CBD5E1',
    borderRadius: 3,
    height: 4,
    marginBottom: 2,
    width: 36,
  },
  fuelCirclePin: {
    alignItems: 'center',
    borderRadius: 14,
    elevation: 4,
    height: 26,
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3,
    width: 26,
  },
  expensePin: {
    borderRadius: 999,
    borderWidth: 2,
    paddingHorizontal: 9,
    paddingVertical: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3,
    elevation: 4,
  },
  landmarkPin: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  pickedPin: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 2,
    height: 36,
    justifyContent: 'center',
    width: 36,
    elevation: 5,
  },
  routeEndpoint: {
    alignItems: 'center',
    borderColor: '#FFFFFF',
    borderRadius: 999,
    borderWidth: 2,
    height: 26,
    justifyContent: 'center',
    width: 26,
    elevation: 5,
  },
  quickToolsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  toolPill: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  memberPinWrap: {
    alignItems: 'center',
    gap: 2,
  },
  memberAvatarRing: {
    borderRadius: 999,
    borderWidth: 2.5,
    elevation: 5,
    padding: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3,
  },
  memberNamePill: {
    borderRadius: 999,
    borderWidth: 1,
    maxWidth: 96,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  geofenceBadge: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1.5,
    flexDirection: 'row',
    gap: 4,
    maxWidth: 140,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  fuelPin: {
    alignItems: 'center',
    borderRadius: 999,
    elevation: 4,
    flexDirection: 'row',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3,
  },
});
