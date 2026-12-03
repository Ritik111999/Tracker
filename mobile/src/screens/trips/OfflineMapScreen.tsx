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
  ChevronDown,
  ChevronUp,
  Compass,
  Download,
  HardDriveDownload,
  LocateFixed,
  MapPin,
  Minus,
  Navigation,
  Phone,
  Plus,
  Radar,
  RefreshCw,
  Route,
  Search,
  Trash2,
  Users,
  WifiOff,
  X,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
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
} from '../../lib/nativeLocation';
import {
  type ComputedRoute,
  distanceKm,
  emitLocationPicked,
  formatBytes,
  formatRouteDistance,
  formatRouteDuration,
  getRouteBetweenPoints,
  inferDestinationCenter,
  nearestOfflinePlace,
  OFFLINE_MAP_STYLE,
  OFFLINE_PLACES,
  OFFLINE_REGION_PRESETS,
  type OfflinePlace,
  type RoutePoint,
  type RouteProfile,
  searchOfflinePlaces,
  searchPlacesOnline,
  type SearchPlaceResult,
  toCoord,
} from '../../lib/offlineMaps';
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

  // Route state
  const [routeProfile, setRouteProfile] = useState<RouteProfile>('driving');
  const [activeRoute, setActiveRoute] = useState<ComputedRoute | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [stepsExpanded, setStepsExpanded] = useState(false);
  const [pickingOrigin, setPickingOrigin] = useState(false);

  useEffect(() => {
    if (Platform.OS === 'android') {
      PermissionsAndroid.check(
        PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
      )
        .then(granted => {
          if (granted) {
            setHasLocationPermission(true);
            LocationManager.start();
          }
        })
        .catch(() => undefined);
    }
  }, []);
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

  // Search online when query changes and online
  useEffect(() => {
    if (!searchFocused || searchQuery.trim().length < 2 || !isOnline) {
      setOnlineResults([]);
      setSearchingOnline(false);
      return;
    }

    let cancelled = false;
    setSearchingOnline(true);
    const timer = setTimeout(async () => {
      const results = await searchPlacesOnline(searchQuery);
      if (!cancelled) {
        setOnlineResults(results);
        setSearchingOnline(false);
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isOnline, searchFocused, searchQuery]);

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

  const resolveDefaultOrigin = async (dest: RoutePoint): Promise<RoutePoint> => {
    try {
      let hasPerm = hasLocationPermission;
      if (Platform.OS === 'android' && !hasPerm) {
        hasPerm = await PermissionsAndroid.check(
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
        );
      }
      if (hasPerm) {
        LocationManager.start();
        const pos = await LocationManager.getCurrentPosition();
        if (pos?.coords) {
          const dist = distanceKm(
            pos.coords.latitude,
            pos.coords.longitude,
            dest.latitude,
            dest.longitude,
          );
          if (dist > 0.05) {
            return {
              name: 'My location',
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
            };
          }
        }
      }
    } catch {
      // Fall back to pinned expense or trip base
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

  const startRouteTo = async (
    dest: RoutePoint,
    customOrigin?: RoutePoint,
    profileOverride?: RouteProfile,
  ) => {
    Keyboard.dismiss();
    setSearchFocused(false);
    setSelectedExpenseId(null);
    setPickingOrigin(false);
    setRouteLoading(true);
    try {
      const origin = customOrigin ?? activeRoute?.origin ?? (await resolveDefaultOrigin(dest));
      const prof = profileOverride ?? routeProfile;
      const computed = await getRouteBetweenPoints(origin, dest, prof, isOnline);
      setActiveRoute(computed);
      setStepsExpanded(false);
      const bounds = getBoundsFromPoints(computed.coordinates);
      if (bounds) {
        cameraRef.current?.fitBounds(bounds, {
          padding: { top: 150, right: 55, bottom: 260, left: 55 },
          duration: 650,
        });
      }
    } catch {
      toast.show('Could not calculate route to this location.', 'error');
    } finally {
      setRouteLoading(false);
    }
  };

  const clearRoute = () => {
    setActiveRoute(null);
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

    setSelectedExpenseId(null);
    setSelectedMemberPin(null);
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

    if (onlineResults.length > 0) {
      selectSearchResult(onlineResults[0]);
      return;
    }

    if (isOnline && q.length >= 2) {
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

  const adjustZoom = async (delta: number) => {
    try {
      const currentZoom = await mapRef.current?.getZoom();
      if (typeof currentZoom === 'number') {
        cameraRef.current?.zoomTo(
          Math.max(2, Math.min(18, currentZoom + delta)),
          { duration: 250 },
        );
      }
    } catch {
      // Ignore zoom error
    }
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
    try {
      if (Platform.OS === 'android') {
        const granted = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
        );
        if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
          toast.show('Location permission is needed to find you on the map.', 'info');
          return;
        }
      }
      setHasLocationPermission(true);
      LocationManager.start();
      const pos = await LocationManager.getCurrentPosition();
      if (pos?.coords) {
        flyToPoint(pos.coords.longitude, pos.coords.latitude, 14.5);
        if (isPickMode) {
          setPickedLat(pos.coords.latitude);
          setPickedLng(pos.coords.longitude);
          const nearest = nearestOfflinePlace(
            pos.coords.latitude,
            pos.coords.longitude,
            8,
          );
          if (!pickedLabel.trim()) {
            setPickedLabel(nearest ? nearest.name : 'Current location');
          }
        }
      } else {
        toast.show('Waiting for GPS signal...', 'info');
      }
    } catch {
      toast.show('Could not access device location.', 'info');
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
        mapStyle={OFFLINE_MAP_STYLE}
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

        {hasLocationPermission ? <UserLocation animated accuracy /> : null}

        {geofencesGeoJson ? (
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

        {geofences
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
          ))}

        {visibleSharingMembers.map(member => (
          <Marker
            key={`member-${member.member_id}`}
            id={`member-${member.member_id}`}
            lngLat={[member.longitude as number, member.latitude as number]}
            anchor="bottom"
            onPress={() => {
              setSelectedExpenseId(null);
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

        {routeGeoJson ? (
          <GeoJSONSource id="route-source" data={routeGeoJson}>
            <Layer
              id="route-casing"
              type="line"
              layout={{ 'line-cap': 'round', 'line-join': 'round' }}
              paint={{
                'line-color': '#FFFFFF',
                'line-width': 8,
                'line-opacity': 0.9,
              }}
            />
            <Layer
              id="route-line"
              type="line"
              layout={{ 'line-cap': 'round', 'line-join': 'round' }}
              paint={{
                'line-color':
                  activeRoute?.source === 'offline'
                    ? theme.colors.secondary
                    : theme.colors.primary,
                'line-width': 5,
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

        {showLandmarks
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

        {pinnedExpenses.map(({ expense, lat, lng }) => {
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

      {/* Top overlay: Header + Search */}
      <View
        pointerEvents="box-none"
        style={[styles.topOverlay, { paddingTop: insets.top + 8 }]}
      >
        <View style={styles.headerRow}>
          <IconButton
            accessibilityLabel="Go back"
            icon={ArrowLeft}
            onPress={() => navigation.goBack()}
            variant="surface"
          />
          <View
            style={[
              styles.headerTitleBox,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}
          >
            <AppText variant="bodyStrong" numberOfLines={1}>
              {isPickMode ? 'Pick location' : 'Offline trip map'}
            </AppText>
            <AppText variant="caption" color={theme.colors.textMuted} numberOfLines={1}>
              {trip?.name ?? 'Trip'} · {pinnedExpenses.length} pin
              {pinnedExpenses.length === 1 ? '' : 's'}
            </AppText>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              loadOfflinePacks();
              setOfflineSheetOpen(true);
            }}
            style={({ pressed }) => [
              styles.offlineButton,
              {
                backgroundColor:
                  readyPacksCount > 0
                    ? theme.colors.successSoft
                    : theme.colors.surface,
                borderColor:
                  readyPacksCount > 0
                    ? theme.colors.success
                    : theme.colors.border,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <HardDriveDownload
              color={
                readyPacksCount > 0
                  ? theme.colors.success
                  : theme.colors.primary
              }
              size={16}
            />
            <AppText
              variant="caption"
              color={
                readyPacksCount > 0
                  ? theme.colors.success
                  : theme.colors.text
              }
            >
              {readyPacksCount > 0 ? `${readyPacksCount} offline` : 'Save map'}
            </AppText>
          </Pressable>
        </View>

        <View
          style={[
            styles.searchBar,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <Search color={theme.colors.textMuted} size={17} />
          <Input
            placeholder={
              pickingOrigin
                ? 'Choose starting point...'
                : isOnline
                  ? 'Enter location for route or search...'
                  : 'Enter Goa/India city or expense for route...'
            }
            value={searchQuery}
            onChangeText={setSearchQuery}
            onFocus={() => setSearchFocused(true)}
            onSubmitEditing={handleSearchSubmit}
            returnKeyType="search"
            containerStyle={{ flex: 1 }}
            style={{ minHeight: 38, borderWidth: 0, paddingHorizontal: 0 }}
          />
          {searchQuery ? (
            <IconButton
              accessibilityLabel="Clear search"
              icon={X}
              size={15}
              variant="plain"
              onPress={() => {
                setSearchQuery('');
                setSearchFocused(false);
              }}
            />
          ) : null}
        </View>

        {!isPickMode ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.quickToolsRow}
          >
            <Pressable
              accessibilityRole="button"
              onPress={() => setJourneySheetOpen(true)}
              style={[
                styles.toolPill,
                {
                  backgroundColor:
                    activeJourney?.tripId === tripId
                      ? theme.colors.dangerSoft
                      : theme.colors.surface,
                  borderColor:
                    activeJourney?.tripId === tripId
                      ? theme.colors.danger
                      : theme.colors.border,
                },
              ]}
            >
              <Route
                color={
                  activeJourney?.tripId === tripId
                    ? theme.colors.danger
                    : theme.colors.primary
                }
                size={14}
              />
              <AppText
                variant="caption"
                color={
                  activeJourney?.tripId === tripId
                    ? theme.colors.danger
                    : theme.colors.text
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
              style={[
                styles.toolPill,
                {
                  backgroundColor:
                    memberFilterMode === 'none'
                      ? theme.colors.surfaceMuted
                      : theme.colors.surface,
                  borderColor:
                    visibleSharingMembers.length > 0
                      ? theme.colors.success
                      : theme.colors.border,
                },
              ]}
            >
              <Users
                color={
                  visibleSharingMembers.length > 0
                    ? theme.colors.success
                    : theme.colors.primary
                }
                size={14}
              />
              <AppText variant="caption">
                {memberFilterMode === 'none'
                  ? 'Members: Hidden'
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
              style={[
                styles.toolPill,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor:
                    geofences.length > 0
                      ? theme.colors.info
                      : theme.colors.border,
                },
              ]}
            >
              <Radar color={theme.colors.info} size={14} />
              <AppText variant="caption">Zones ({geofences.length})</AppText>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() => toggleLocationSharing(tripId, !isSharing)}
              style={[
                styles.toolPill,
                {
                  backgroundColor: isSharing
                    ? theme.colors.successSoft
                    : theme.colors.surface,
                  borderColor: isSharing
                    ? theme.colors.success
                    : theme.colors.border,
                },
              ]}
            >
              <LocateFixed
                color={isSharing ? theme.colors.success : theme.colors.textMuted}
                size={14}
              />
              <AppText
                variant="caption"
                color={isSharing ? theme.colors.success : theme.colors.text}
              >
                {isSharing ? 'Sharing live' : 'Share my loc'}
              </AppText>
            </Pressable>
          </ScrollView>
        ) : null}

        {pickingGeofenceCenter ? (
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

        {!isOnline && readyPacksCount === 0 ? (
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
              style={{ maxHeight: 220 }}
            >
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

              {searchingOnline ? (
                <AppText
                  variant="caption"
                  color={theme.colors.textMuted}
                  style={{ padding: 10 }}
                >
                  Searching OpenStreetMap...
                </AppText>
              ) : null}

              {onlineResults.map(res => (
                <Pressable
                  key={res.id}
                  onPress={() => selectSearchResult(res)}
                  style={styles.searchItem}
                >
                  <MapPin color={theme.colors.info} size={16} />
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
            </ScrollView>
          </Card>
        ) : null}
      </View>

      {/* Right floating controls */}
      <View style={styles.rightControls}>
        <IconButton
          accessibilityLabel="Zoom in"
          icon={Plus}
          variant="surface"
          onPress={() => adjustZoom(1)}
        />
        <IconButton
          accessibilityLabel="Zoom out"
          icon={Minus}
          variant="surface"
          onPress={() => adjustZoom(-1)}
        />
        <IconButton
          accessibilityLabel="My location"
          icon={LocateFixed}
          variant="surface"
          onPress={centerOnUserLocation}
        />
        <IconButton
          accessibilityLabel="Fit pins"
          icon={Compass}
          variant="surface"
          onPress={fitExpensePins}
        />
        <Pressable
          accessibilityRole="button"
          onPress={() => setShowLandmarks(v => !v)}
          style={[
            styles.placesToggle,
            {
              backgroundColor: showLandmarks
                ? theme.colors.primarySoft
                : theme.colors.surface,
              borderColor: showLandmarks
                ? theme.colors.primary
                : theme.colors.border,
            },
          ]}
        >
          <AppText
            variant="caption"
            color={showLandmarks ? theme.colors.primary : theme.colors.textMuted}
          >
            {showLandmarks ? 'Places' : 'Hidden'}
          </AppText>
        </Pressable>
      </View>

      {/* Bottom card */}
      <View
        pointerEvents="box-none"
        style={[styles.bottomOverlay, { paddingBottom: Math.max(insets.bottom, 12) }]}
      >
        {isPickMode ? (
          <Card style={{ gap: theme.spacing.sm }}>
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
          </Card>
        ) : selectedExpense ? (
          <Card style={{ gap: theme.spacing.sm }}>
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
          </Card>
        ) : selectedMemberPin ? (
          <Card style={{ gap: theme.spacing.sm }}>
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
          </Card>
        ) : displayedJourney ? (
          <Card style={{ gap: theme.spacing.sm }}>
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
          </Card>
        ) : activeRoute || routeLoading ? (
          <Card style={{ gap: theme.spacing.sm }}>
            {routeLoading && !activeRoute ? (
              <AppText variant="bodyStrong">Calculating route...</AppText>
            ) : activeRoute ? (
              <>
                <View
                  style={{
                    alignItems: 'center',
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    gap: theme.spacing.xs,
                  }}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <Pressable
                      onPress={() => {
                        setPickingOrigin(v => !v);
                        setSearchFocused(true);
                        setSearchQuery('');
                      }}
                    >
                      <AppText variant="caption" color={theme.colors.primary} numberOfLines={1}>
                        From: {activeRoute.origin.name} {pickingOrigin ? '(tap map or search)' : '(tap to change)'}
                      </AppText>
                    </Pressable>
                    <AppText variant="subheading" numberOfLines={1}>
                      To: {activeRoute.destination.name}
                    </AppText>
                  </View>
                  <IconButton
                    accessibilityLabel="Swap origin and destination"
                    icon={ArrowUpDown}
                    size={16}
                    variant="soft"
                    onPress={() =>
                      startRouteTo(activeRoute.origin, activeRoute.destination)
                    }
                  />
                  <IconButton
                    accessibilityLabel="Close route"
                    icon={X}
                    size={16}
                    variant="plain"
                    onPress={clearRoute}
                  />
                </View>

                <View
                  style={{
                    alignItems: 'center',
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    gap: theme.spacing.sm,
                  }}
                >
                  <View style={{ alignItems: 'baseline', flexDirection: 'row', gap: 8 }}>
                    <AppText variant="heading" color={theme.colors.primary}>
                      {formatRouteDuration(activeRoute.durationSeconds)}
                    </AppText>
                    <AppText variant="small" color={theme.colors.textMuted}>
                      {formatRouteDistance(activeRoute.distanceMeters)}
                    </AppText>
                  </View>
                  <Badge
                    label={
                      activeRoute.source === 'osrm'
                        ? 'Road route'
                        : activeRoute.source === 'cached'
                          ? 'Cached offline'
                          : 'Offline estimate'
                    }
                    tone={activeRoute.source === 'offline' ? 'warning' : 'success'}
                  />
                </View>

                <View style={{ flexDirection: 'row', gap: theme.spacing.xs }}>
                  {(
                    [
                      { key: 'driving', label: 'Drive' },
                      { key: 'bike', label: 'Bike' },
                      { key: 'walking', label: 'Walk' },
                    ] as const
                  ).map(mode => (
                    <Chip
                      key={mode.key}
                      label={mode.label}
                      selected={routeProfile === mode.key}
                      onPress={() => {
                        setRouteProfile(mode.key);
                        startRouteTo(
                          activeRoute.destination,
                          activeRoute.origin,
                          mode.key,
                        );
                      }}
                    />
                  ))}
                  {activeRoute.steps.length > 0 ? (
                    <Pressable
                      onPress={() => setStepsExpanded(v => !v)}
                      style={{
                        alignItems: 'center',
                        flexDirection: 'row',
                        gap: 4,
                        marginLeft: 'auto',
                        paddingHorizontal: 6,
                      }}
                    >
                      <AppText variant="caption" color={theme.colors.primary}>
                        {stepsExpanded ? 'Hide steps' : `${activeRoute.steps.length} steps`}
                      </AppText>
                      {stepsExpanded ? (
                        <ChevronDown color={theme.colors.primary} size={14} />
                      ) : (
                        <ChevronUp color={theme.colors.primary} size={14} />
                      )}
                    </Pressable>
                  ) : null}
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
              </>
            ) : null}
          </Card>
        ) : (
          <Card
            style={{
              alignItems: 'center',
              flexDirection: 'row',
              gap: theme.spacing.sm,
              justifyContent: 'space-between',
            }}
          >
            <View style={{ flex: 1 }}>
              <AppText variant="bodyStrong">
                {pinnedExpenses.length > 0
                  ? `${pinnedExpenses.length} expense pin${pinnedExpenses.length === 1 ? '' : 's'} on map`
                  : 'No expense pins yet'}
              </AppText>
              <AppText variant="caption" color={theme.colors.textMuted}>
                {readyPacksCount > 0
                  ? `${readyPacksCount} offline region${readyPacksCount === 1 ? '' : 's'} (${formatBytes(totalCachedBytes)}) ready`
                  : 'Download a region to use maps completely offline'}
              </AppText>
            </View>
            <Button
              icon={Download}
              label={readyPacksCount > 0 ? 'Manage' : 'Offline'}
              size="sm"
              variant="soft"
              onPress={() => {
                loadOfflinePacks();
                setOfflineSheetOpen(true);
              }}
            />
          </Card>
        )}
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
  rightControls: {
    gap: 8,
    position: 'absolute',
    right: 12,
    top: '44%',
  },
  placesToggle: {
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  bottomOverlay: {
    bottom: 0,
    left: 12,
    position: 'absolute',
    right: 12,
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
});
