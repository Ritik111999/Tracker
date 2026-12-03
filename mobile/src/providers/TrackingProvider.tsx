import { LocationManager } from '@maplibre/maplibre-react-native';
import { useQueryClient } from '@tanstack/react-query';
import { BellRing, Check, MapPin, ShieldAlert } from 'lucide-react-native';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, Modal, StyleSheet, View } from 'react-native';

import { api } from '../api/endpoints';
import { queryKeys } from '../api/queryKeys';
import type {
  JourneyMode,
  JourneyPoint,
  TripLocationAlert,
} from '../api/types';
import { AppText, Avatar, Badge, Button, Card } from '../components/ui';
import { errorMessage } from '../lib/format';
import {
  computeJourneyDistanceMeters,
  requestTrackingPermissions,
  startNativeAlertAlarm,
  startNativeForegroundTracking,
  stopNativeAlertAlarm,
  stopNativeForegroundTracking,
  subscribeNativeLocationUpdates,
} from '../lib/nativeLocation';
import { distanceKm } from '../lib/offlineMaps';
import { newUuid } from '../lib/uuid';
import { readJson, writeJson } from '../storage/cache';
import { STORAGE_KEYS } from '../storage/keys';
import { useTheme } from '../theme/ThemeProvider';
import { useAuth } from './AuthProvider';
import { useOfflineQueue } from './OfflineQueueProvider';
import { useToast } from './ToastProvider';

export interface ActiveJourneyState {
  uuid: string;
  tripId: number;
  mode: JourneyMode;
  isPaused: boolean;
  startedAt: string;
  accumulatedSeconds: number;
  lastResumedAt: string | null;
  points: JourneyPoint[];
}

export interface QueuedJourneyItem {
  uuid: string;
  tripId: number;
  title: string;
  notes?: string | null;
  mode: JourneyMode;
  distanceMeters: number;
  durationSeconds: number;
  startedAt: string;
  endedAt: string;
  points: JourneyPoint[];
}

interface TrackingContextValue {
  activeJourney: ActiveJourneyState | null;
  activeDistanceMeters: number;
  activeElapsedSeconds: number;
  queuedJourneys: QueuedJourneyItem[];
  sharingTripIds: number[];
  isSharingInTrip: (tripId: number) => boolean;
  lastKnownCoords: { latitude: number; longitude: number } | null;
  incomingAlerts: TripLocationAlert[];
  startJourney: (tripId: number, mode?: JourneyMode) => Promise<boolean>;
  pauseJourney: () => void;
  resumeJourney: () => void;
  discardJourney: () => Promise<void>;
  stopAndSaveJourney: (
    title: string,
    notes?: string,
  ) => Promise<{ savedOnline: boolean }>;
  toggleLocationSharing: (tripId: number, enabled: boolean) => Promise<boolean>;
  pushCurrentLocation: (tripId: number) => Promise<void>;
  syncQueuedJourneys: () => Promise<void>;
  acknowledgeAlert: (
    alert: TripLocationAlert,
    shareCoords: boolean,
  ) => Promise<void>;
}

const TrackingContext = createContext<TrackingContextValue | null>(null);

export function TrackingProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const theme = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { user, status } = useAuth();
  const { isOnline } = useOfflineQueue();

  const [activeJourney, setActiveJourney] = useState<ActiveJourneyState | null>(
    null,
  );
  const [queuedJourneys, setQueuedJourneys] = useState<QueuedJourneyItem[]>([]);
  const [sharingTripIds, setSharingTripIds] = useState<number[]>([]);
  const [lastKnownCoords, setLastKnownCoords] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [incomingAlerts, setIncomingAlerts] = useState<TripLocationAlert[]>([]);
  const [ackLoading, setAckLoading] = useState(false);

  const activeJourneyRef = useRef(activeJourney);
  activeJourneyRef.current = activeJourney;
  const sharingTripIdsRef = useRef(sharingTripIds);
  sharingTripIdsRef.current = sharingTripIds;
  const lastPingAtRef = useRef<number>(0);
  const ringingAlertIdRef = useRef<number | null>(null);

  // Hydrate persisted active journey, queued journeys & sharing trip IDs
  useEffect(() => {
    let cancelled = false;

    if (!user) {
      setActiveJourney(null);
      setQueuedJourneys([]);
      setSharingTripIds([]);
      setIncomingAlerts([]);
      stopNativeAlertAlarm().catch(() => undefined);
      stopNativeForegroundTracking().catch(() => undefined);
      return;
    }

    (async () => {
      const [savedActive, savedQueued, savedSharing] = await Promise.all([
        readJson<ActiveJourneyState>(STORAGE_KEYS.activeJourney(user.id)),
        readJson<QueuedJourneyItem[]>(STORAGE_KEYS.queuedJourneys(user.id)),
        readJson<number[]>(STORAGE_KEYS.sharingTrips(user.id)),
      ]);
      if (cancelled) {
        return;
      }
      setActiveJourney(savedActive);
      setQueuedJourneys(savedQueued ?? []);
      setSharingTripIds(savedSharing ?? []);
    })();

    return () => {
      cancelled = true;
    };
  }, [user]);

  // Persist active journey whenever it changes
  useEffect(() => {
    if (!user) {
      return;
    }
    writeJson(STORAGE_KEYS.activeJourney(user.id), activeJourney).catch(
      () => undefined,
    );
  }, [activeJourney, user]);

  // Live stopwatch tick while recording & unpaused
  useEffect(() => {
    if (!activeJourney || activeJourney.isPaused || !activeJourney.lastResumedAt) {
      setElapsedSeconds(activeJourney?.accumulatedSeconds ?? 0);
      return;
    }
    const resumedAtMs = new Date(activeJourney.lastResumedAt).getTime();
    const compute = () => {
      const diff = Math.max(0, Math.floor((Date.now() - resumedAtMs) / 1000));
      setElapsedSeconds(activeJourney.accumulatedSeconds + diff);
    };
    compute();
    const timer = setInterval(compute, 1000);
    return () => clearInterval(timer);
  }, [activeJourney]);

  const activeElapsedSeconds = elapsedSeconds;

  const activeDistanceMeters = useMemo(() => {
    if (!activeJourney || activeJourney.points.length < 2) {
      return 0;
    }
    return computeJourneyDistanceMeters(activeJourney.points);
  }, [activeJourney]);

  const handleIncomingGpsPoint = useCallback(
    async (
      lat: number,
      lng: number,
      accuracy?: number,
      speed?: number,
      heading?: number,
    ) => {
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        return;
      }

      setLastKnownCoords({ latitude: lat, longitude: lng });
      const nowIso = new Date().toISOString();

      // 1. Append to active journey if recording and not paused
      const currentJourney = activeJourneyRef.current;
      if (currentJourney && !currentJourney.isPaused) {
        setActiveJourney(prev => {
          if (!prev || prev.isPaused) {
            return prev;
          }
          const last = prev.points[prev.points.length - 1];
          if (last) {
            const movedMeters =
              distanceKm(last.lat, last.lng, lat, lng) * 1000;
            if (movedMeters < 5) {
              return prev;
            }
          }
          return {
            ...prev,
            points: [...prev.points, { lng, lat, recorded_at: nowIso }],
          };
        });
      }

      // 2. Upload live location ping to any trip with sharing enabled (throttled every 2.5s)
      const activeTripIds = sharingTripIdsRef.current;
      if (activeTripIds.length > 0 && isOnline) {
        const nowMs = Date.now();
        if (nowMs - lastPingAtRef.current >= 2500) {
          lastPingAtRef.current = nowMs;
          for (const tripId of activeTripIds) {
            api.tracking
              .updateMyLocation(tripId, {
                is_sharing: true,
                latitude: lat,
                longitude: lng,
                accuracy_meters: accuracy ?? null,
                speed_mps: speed ?? null,
                heading: heading ?? null,
                recorded_at: nowIso,
              })
              .then(res => {
                if (res.geofence_transitions.length > 0) {
                  for (const tr of res.geofence_transitions) {
                    toast.show(
                      `Zone ${tr.event}: ${tr.geofence_name}`,
                      tr.event === 'entered' ? 'success' : 'info',
                    );
                  }
                }
                queryClient.invalidateQueries({
                  queryKey: queryKeys.tripLocations(tripId),
                });
              })
              .catch(() => undefined);
          }
        }
      }
    },
    [isOnline, queryClient, toast],
  );

  // Manage foreground service & GPS subscriptions when recording OR sharing
  const needsGpsService =
    Boolean(activeJourney && !activeJourney.isPaused) ||
    sharingTripIds.length > 0;

  useEffect(() => {
    if (!user || !needsGpsService) {
      stopNativeForegroundTracking().catch(() => undefined);
      return;
    }

    const modeTitle =
      activeJourney && !activeJourney.isPaused
        ? 'Recording trip journey'
        : 'Sharing live trip location';
    const modeBody =
      sharingTripIds.length > 0 && activeJourney && !activeJourney.isPaused
        ? 'Tracking route & live location with your trip group'
        : activeJourney && !activeJourney.isPaused
          ? 'GPS breadcrumbs active even in background'
          : 'Trip members can see your live position & geofence status';

    startNativeForegroundTracking(modeTitle, modeBody, 2500).catch(
      () => undefined,
    );

    const unsubNative = subscribeNativeLocationUpdates(update => {
      handleIncomingGpsPoint(
        update.latitude,
        update.longitude,
        update.accuracy,
        update.speed,
        update.heading,
      );
    });

    const handleMapLibreLocation = (loc: {
      coords?: {
        latitude: number;
        longitude: number;
        accuracy?: number | null;
        speed?: number | null;
        heading?: number | null;
      };
    }) => {
      if (loc?.coords) {
        handleIncomingGpsPoint(
          loc.coords.latitude,
          loc.coords.longitude,
          loc.coords.accuracy ?? undefined,
          loc.coords.speed ?? undefined,
          loc.coords.heading ?? undefined,
        );
      }
    };

    try {
      LocationManager.setMinDisplacement?.(2);
      LocationManager.addListener?.(handleMapLibreLocation);
    } catch {
      // Fallback to polling below
    }

    // Fallback poll MapLibre LocationManager every 3.5s while foregrounded
    const poll = setInterval(async () => {
      try {
        LocationManager.start();
        const pos = await LocationManager.getCurrentPosition();
        if (pos?.coords) {
          handleIncomingGpsPoint(
            pos.coords.latitude,
            pos.coords.longitude,
            pos.coords.accuracy ?? undefined,
            pos.coords.speed ?? undefined,
            pos.coords.heading ?? undefined,
          );
        }
      } catch {
        // Ignore GPS unavailable
      }
    }, 3500);

    return () => {
      unsubNative();
      try {
        LocationManager.removeListener?.(handleMapLibreLocation);
      } catch {
        // Ignore
      }
      clearInterval(poll);
    };
  }, [
    activeJourney,
    handleIncomingGpsPoint,
    needsGpsService,
    sharingTripIds.length,
    user,
  ]);

  const syncQueuedJourneys = useCallback(async () => {
    if (!user || !isOnline || queuedJourneys.length === 0) {
      return;
    }

    const remaining: QueuedJourneyItem[] = [];
    let syncedCount = 0;

    for (const item of queuedJourneys) {
      try {
        await api.tracking.saveJourney(item.tripId, {
          uuid: item.uuid,
          title: item.title,
          notes: item.notes ?? null,
          mode: item.mode,
          distance_meters: item.distanceMeters,
          duration_seconds: item.durationSeconds,
          started_at: item.startedAt,
          ended_at: item.endedAt,
          points: item.points,
        });
        syncedCount += 1;
        queryClient.invalidateQueries({
          queryKey: queryKeys.journeys(item.tripId),
        });
      } catch {
        remaining.push(item);
      }
    }

    if (syncedCount > 0) {
      setQueuedJourneys(remaining);
      await writeJson(STORAGE_KEYS.queuedJourneys(user.id), remaining);
      toast.show(
        `Synced ${syncedCount} offline journey${syncedCount === 1 ? '' : 's'}`,
        'success',
      );
    }
  }, [isOnline, queryClient, queuedJourneys, toast, user]);

  useEffect(() => {
    if (isOnline && queuedJourneys.length > 0) {
      syncQueuedJourneys();
    }
  }, [isOnline, queuedJourneys.length, syncQueuedJourneys]);

  // Global polling for incoming "Someone missing / Check-in" alerts
  const fetchIncomingAlerts = useCallback(async () => {
    if (status !== 'authenticated' || !user || !isOnline) {
      return;
    }
    try {
      const list = await api.tracking.incomingAlerts();
      setIncomingAlerts(list);
      const top = list[0];
      if (top && ringingAlertIdRef.current !== top.id) {
        ringingAlertIdRef.current = top.id;
        await startNativeAlertAlarm(
          `Safety Alert · ${top.trip_name ?? 'Tracker'}`,
          top.message ?? 'A trip member wants to check in with you!',
        );
      } else if (!top && ringingAlertIdRef.current !== null) {
        ringingAlertIdRef.current = null;
        await stopNativeAlertAlarm();
      }
    } catch {
      // Ignore network polling errors
    }
  }, [isOnline, status, user]);

  useEffect(() => {
    if (status !== 'authenticated' || !user) {
      return;
    }
    fetchIncomingAlerts();
    const timer = setInterval(fetchIncomingAlerts, 3000);
    const sub = AppState.addEventListener('change', next => {
      if (next === 'active') {
        fetchIncomingAlerts();
      }
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [fetchIncomingAlerts, status, user]);

  const startJourney = useCallback(
    async (tripId: number, mode: JourneyMode = 'driving'): Promise<boolean> => {
      const granted = await requestTrackingPermissions(true);
      if (!granted) {
        toast.show('Location permission is needed to track your journey.', 'info');
        return false;
      }

      const initialPoints: JourneyPoint[] = [];
      const nowIso = new Date().toISOString();
      try {
        LocationManager.start();
        const pos = await LocationManager.getCurrentPosition();
        if (pos?.coords) {
          setLastKnownCoords({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
          });
          initialPoints.push({
            lng: pos.coords.longitude,
            lat: pos.coords.latitude,
            recorded_at: nowIso,
          });
        }
      } catch {
        // First GPS fix will arrive via location listener
      }

      setActiveJourney({
        uuid: newUuid(),
        tripId,
        mode,
        isPaused: false,
        startedAt: nowIso,
        accumulatedSeconds: 0,
        lastResumedAt: nowIso,
        points: initialPoints,
      });
      toast.show('Journey recording started', 'success');
      return true;
    },
    [toast],
  );

  const pauseJourney = useCallback(() => {
    setActiveJourney(prev => {
      if (!prev || prev.isPaused) {
        return prev;
      }
      const added = prev.lastResumedAt
        ? Math.max(
            0,
            Math.floor(
              (Date.now() - new Date(prev.lastResumedAt).getTime()) / 1000,
            ),
          )
        : 0;
      return {
        ...prev,
        isPaused: true,
        accumulatedSeconds: prev.accumulatedSeconds + added,
        lastResumedAt: null,
      };
    });
  }, []);

  const resumeJourney = useCallback(() => {
    setActiveJourney(prev => {
      if (!prev || !prev.isPaused) {
        return prev;
      }
      return {
        ...prev,
        isPaused: false,
        lastResumedAt: new Date().toISOString(),
      };
    });
  }, []);

  const discardJourney = useCallback(async () => {
    setActiveJourney(null);
    if (user) {
      await writeJson(STORAGE_KEYS.activeJourney(user.id), null);
    }
  }, [user]);

  const stopAndSaveJourney = useCallback(
    async (title: string, notes?: string): Promise<{ savedOnline: boolean }> => {
      const current = activeJourneyRef.current;
      if (!current || !user) {
        return { savedOnline: false };
      }

      // Append final GPS fix if available
      const points = [...current.points];
      try {
        const pos = await LocationManager.getCurrentPosition();
        if (pos?.coords) {
          const last = points[points.length - 1];
          const moved = last
            ? distanceKm(
                last.lat,
                last.lng,
                pos.coords.latitude,
                pos.coords.longitude,
              ) * 1000
            : 999;
          if (!last || moved >= 3) {
            points.push({
              lng: pos.coords.longitude,
              lat: pos.coords.latitude,
              recorded_at: new Date().toISOString(),
            });
          }
        }
      } catch {
        // Ignore
      }

      if (points.length < 2 && lastKnownCoords) {
        points.push({
          lng: lastKnownCoords.longitude,
          lat: lastKnownCoords.latitude,
          recorded_at: new Date().toISOString(),
        });
      }
      if (points.length < 2 && points.length === 1) {
        // Duplicate slightly offset only if user recorded a stationary track
        points.push({
          lng: points[0].lng + 0.00001,
          lat: points[0].lat + 0.00001,
          recorded_at: new Date().toISOString(),
        });
      }

      const endedAt = new Date().toISOString();
      const durationSeconds = Math.max(1, activeElapsedSeconds);
      const distanceMeters = computeJourneyDistanceMeters(points);
      const cleanTitle = title.trim() || 'Trip Journey';

      if (isOnline && points.length >= 2) {
        try {
          await api.tracking.saveJourney(current.tripId, {
            uuid: current.uuid,
            title: cleanTitle,
            notes: notes?.trim() || null,
            mode: current.mode,
            distance_meters: distanceMeters,
            duration_seconds: durationSeconds,
            started_at: current.startedAt,
            ended_at: endedAt,
            points,
          });
          setActiveJourney(null);
          await queryClient.invalidateQueries({
            queryKey: queryKeys.journeys(current.tripId),
          });
          toast.show('Journey saved to trip', 'success');
          return { savedOnline: true };
        } catch (err) {
          toast.show(
            `${errorMessage(err)} Saved offline to sync later.`,
            'info',
          );
        }
      }

      const queuedItem: QueuedJourneyItem = {
        uuid: current.uuid,
        tripId: current.tripId,
        title: cleanTitle,
        notes: notes?.trim() || null,
        mode: current.mode,
        distanceMeters,
        durationSeconds,
        startedAt: current.startedAt,
        endedAt,
        points,
      };
      const nextQueue = [queuedItem, ...queuedJourneys];
      setQueuedJourneys(nextQueue);
      await writeJson(STORAGE_KEYS.queuedJourneys(user.id), nextQueue);
      setActiveJourney(null);
      toast.show('Journey saved offline — will sync when online', 'info');
      return { savedOnline: false };
    },
    [
      activeElapsedSeconds,
      isOnline,
      lastKnownCoords,
      queryClient,
      queuedJourneys,
      toast,
      user,
    ],
  );

  const pushCurrentLocation = useCallback(
    async (tripId: number) => {
      try {
        LocationManager.start();
        const pos = await LocationManager.getCurrentPosition();
        if (!pos?.coords) {
          return;
        }
        setLastKnownCoords({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
        await api.tracking.updateMyLocation(tripId, {
          is_sharing: true,
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy_meters: pos.coords.accuracy ?? null,
          recorded_at: new Date().toISOString(),
        });
        await queryClient.invalidateQueries({
          queryKey: queryKeys.tripLocations(tripId),
        });
      } catch {
        // Ignore
      }
    },
    [queryClient],
  );

  const toggleLocationSharing = useCallback(
    async (tripId: number, enabled: boolean): Promise<boolean> => {
      if (!user) {
        return false;
      }
      if (enabled) {
        const granted = await requestTrackingPermissions(true);
        if (!granted) {
          toast.show(
            'Location permission is required to share your position.',
            'info',
          );
          return false;
        }
        const next = Array.from(new Set([...sharingTripIdsRef.current, tripId]));
        setSharingTripIds(next);
        await writeJson(STORAGE_KEYS.sharingTrips(user.id), next);
        await pushCurrentLocation(tripId);
        toast.show('Live location sharing enabled for this trip', 'success');
        return true;
      }

      const next = sharingTripIdsRef.current.filter(id => id !== tripId);
      setSharingTripIds(next);
      await writeJson(STORAGE_KEYS.sharingTrips(user.id), next);
      try {
        await api.tracking.updateMyLocation(tripId, { is_sharing: false });
        await queryClient.invalidateQueries({
          queryKey: queryKeys.tripLocations(tripId),
        });
      } catch {
        // Ignore offline toggle off
      }
      toast.show('Location sharing paused', 'info');
      return true;
    },
    [pushCurrentLocation, queryClient, toast, user],
  );

  const acknowledgeAlert = useCallback(
    async (alert: TripLocationAlert, shareCoords: boolean) => {
      setAckLoading(true);
      try {
        await stopNativeAlertAlarm();
        ringingAlertIdRef.current = null;

        let coords: { latitude: number; longitude: number } | undefined;
        if (shareCoords) {
          try {
            const granted = await requestTrackingPermissions(false);
            if (granted) {
              LocationManager.start();
              const pos = await LocationManager.getCurrentPosition();
              if (pos?.coords) {
                coords = {
                  latitude: pos.coords.latitude,
                  longitude: pos.coords.longitude,
                };
              }
            }
          } catch {
            if (lastKnownCoords) {
              coords = lastKnownCoords;
            }
          }
          if (!coords && lastKnownCoords) {
            coords = lastKnownCoords;
          }
        }

        await api.tracking.acknowledgeAlert(alert.trip_id, alert.id, coords);
        setIncomingAlerts(prev => prev.filter(a => a.id !== alert.id));
        queryClient.invalidateQueries({
          queryKey: queryKeys.tripLocations(alert.trip_id),
        });
        toast.show(
          coords
            ? 'Checked in & shared your live location'
            : 'Safety alert acknowledged',
          'success',
        );
      } catch (err) {
        toast.show(errorMessage(err), 'error');
      } finally {
        setAckLoading(false);
      }
    },
    [lastKnownCoords, queryClient, toast],
  );

  const isSharingInTrip = useCallback(
    (tripId: number) => sharingTripIds.includes(tripId),
    [sharingTripIds],
  );

  const value = useMemo<TrackingContextValue>(
    () => ({
      activeJourney,
      activeDistanceMeters,
      activeElapsedSeconds,
      queuedJourneys,
      sharingTripIds,
      isSharingInTrip,
      lastKnownCoords,
      incomingAlerts,
      startJourney,
      pauseJourney,
      resumeJourney,
      discardJourney,
      stopAndSaveJourney,
      toggleLocationSharing,
      pushCurrentLocation,
      syncQueuedJourneys,
      acknowledgeAlert,
    }),
    [
      acknowledgeAlert,
      activeDistanceMeters,
      activeElapsedSeconds,
      activeJourney,
      discardJourney,
      incomingAlerts,
      isSharingInTrip,
      lastKnownCoords,
      pauseJourney,
      pushCurrentLocation,
      queuedJourneys,
      resumeJourney,
      sharingTripIds,
      startJourney,
      stopAndSaveJourney,
      syncQueuedJourneys,
      toggleLocationSharing,
    ],
  );

  const topAlert = incomingAlerts[0] ?? null;

  return (
    <TrackingContext.Provider value={value}>
      {children}
      <Modal
        animationType="fade"
        transparent
        visible={Boolean(topAlert)}
        onRequestClose={() => undefined}
      >
        {topAlert ? (
          <View style={styles.modalBackdrop}>
            <Card
              style={[
                styles.alertCard,
                {
                  borderColor: theme.colors.danger,
                  borderWidth: 2,
                },
              ]}
            >
              <View style={styles.alertHeader}>
                <View
                  style={[
                    styles.alertIconWrap,
                    { backgroundColor: theme.colors.dangerSoft },
                  ]}
                >
                  <ShieldAlert color={theme.colors.danger} size={26} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Badge label="CHECK-IN RING" tone="danger" />
                  <AppText variant="heading">
                    {topAlert.triggered_by?.display_name ?? 'Trip member'} is
                    pinging you
                  </AppText>
                  <AppText variant="caption" color={theme.colors.textMuted}>
                    {topAlert.trip_name ?? 'Active trip'}
                  </AppText>
                </View>
              </View>

              <View
                style={[
                  styles.messageBox,
                  { backgroundColor: theme.colors.surfaceMuted },
                ]}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Avatar
                    name={topAlert.triggered_by?.display_name ?? 'Member'}
                    size={34}
                    uri={topAlert.triggered_by?.avatar_url}
                  />
                  <AppText variant="body" style={{ flex: 1 }}>
                    {topAlert.message ??
                      'Are you safe? Tap below to stop ringing and share your location.'}
                  </AppText>
                </View>
              </View>

              <View style={{ gap: 10 }}>
                <Button
                  icon={MapPin}
                  label="I'm OK · Stop Ring & Share Location"
                  loading={ackLoading}
                  onPress={() => acknowledgeAlert(topAlert, true)}
                  fullWidth
                />
                <Button
                  icon={Check}
                  label="Stop Ring Only"
                  variant="outline"
                  disabled={ackLoading}
                  onPress={() => acknowledgeAlert(topAlert, false)}
                  fullWidth
                />
              </View>

              <View style={styles.ringHintRow}>
                <BellRing color={theme.colors.danger} size={14} />
                <AppText variant="caption" color={theme.colors.danger}>
                  Alarm sound &amp; vibration active until acknowledged
                </AppText>
              </View>
            </Card>
          </View>
        ) : null}
      </Modal>
    </TrackingContext.Provider>
  );
}

export function useTracking(): TrackingContextValue {
  const ctx = useContext(TrackingContext);
  if (!ctx) {
    throw new Error('useTracking must be used inside TrackingProvider');
  }
  return ctx;
}

const styles = StyleSheet.create({
  modalBackdrop: {
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    flex: 1,
    justifyContent: 'center',
    padding: 20,
  },
  alertCard: {
    gap: 14,
    maxWidth: 420,
    width: '100%',
  },
  alertHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
  },
  alertIconWrap: {
    alignItems: 'center',
    borderRadius: 16,
    height: 52,
    justifyContent: 'center',
    width: 52,
  },
  messageBox: {
    borderRadius: 14,
    padding: 12,
  },
  ringHintRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
    justifyContent: 'center',
  },
});
