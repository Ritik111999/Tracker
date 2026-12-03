import {
  ArrowUpDown,
  Compass,
  Crosshair,
  Flame,
  Fuel,
  LocateFixed,
  MapPin,
  Navigation,
  Plus,
  X,
} from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { AppState, Pressable, ScrollView, View } from 'react-native';

import {
  AppText,
  Badge,
  BottomSheet,
  Button,
  Chip,
  IconButton,
  Input,
} from '../ui';
import type { FuelStation } from '../../lib/goaFuelAndRoutes';
import {
  OFFLINE_PLACES,
  type RoutePoint,
  searchOfflinePlaces,
  searchPlacesOnline,
  type SearchPlaceResult,
} from '../../lib/offlineMaps';
import { useTheme } from '../../theme/ThemeProvider';

export type RoutePickTarget = 'origin' | 'destination' | { stopIndex: number };

interface RoutePlannerSheetProps {
  visible: boolean;
  onClose: () => void;
  effectiveOnline: boolean;
  initialOrigin: RoutePoint | null;
  initialDestination: RoutePoint | null;
  initialStops?: RoutePoint[];
  locationServicesDisabled?: boolean;
  onOpenLocationSettings?: () => Promise<void> | void;
  onResolveCurrentLocation: (
    requestPermission?: boolean,
  ) => Promise<RoutePoint | null>;
  onStartPickOnMap: (target: RoutePickTarget) => void;
  onSubmitRoute: (
    origin: RoutePoint,
    destination: RoutePoint,
    stops: RoutePoint[],
  ) => void;
  fuelStations: FuelStation[];
}

const QUICK_DESTINATIONS = [
  'panaji',
  'anjuna',
  'calangute',
  'margao',
  'palolem',
  'pune',
  'mumbai',
  'nagpur',
  'hyderabad',
  'bengaluru',
];

const QUICK_APPROACH_ORIGINS = [
  'nagpur',
  'mumbai',
  'pune',
  'bengaluru',
  'hyderabad',
  'panaji',
];

export function RoutePlannerSheet({
  visible,
  onClose,
  effectiveOnline,
  initialOrigin,
  initialDestination,
  initialStops = [],
  locationServicesDisabled = false,
  onOpenLocationSettings,
  onResolveCurrentLocation,
  onStartPickOnMap,
  onSubmitRoute,
  fuelStations,
}: RoutePlannerSheetProps) {
  const theme = useTheme();
  const [activeField, setActiveField] = useState<RoutePickTarget>('destination');
  const [originPoint, setOriginPoint] = useState<RoutePoint | null>(
    initialOrigin,
  );
  const [destinationPoint, setDestinationPoint] = useState<RoutePoint | null>(
    initialDestination,
  );
  const [stopsPoints, setStopsPoints] =
    useState<Array<RoutePoint | null>>(initialStops);
  const [originText, setOriginText] = useState(initialOrigin?.name ?? '');
  const [destinationText, setDestinationText] = useState(
    initialDestination?.name ?? '',
  );
  const [stopTexts, setStopTexts] = useState<string[]>(
    initialStops.map(s => s.name),
  );
  const [resolvingGps, setResolvingGps] = useState(false);
  const [locationHint, setLocationHint] = useState<string | null>(null);
  const [onlineResults, setOnlineResults] = useState<SearchPlaceResult[]>([]);
  const [searchingOnline, setSearchingOnline] = useState(false);
  const wasVisibleRef = React.useRef(false);

  const handleUseCurrentGps = React.useCallback(
    async (silent = false) => {
      setResolvingGps(true);
      setLocationHint(null);
      try {
        const gpsPoint = await onResolveCurrentLocation(!silent);
        if (gpsPoint) {
          setOriginPoint(gpsPoint);
          setOriginText(gpsPoint.name);
          if (!destinationPoint) {
            setActiveField('destination');
          }
          setLocationHint(null);
        } else {
          setLocationHint(
            'Phone Location (GPS) is OFF or unavailable. Turn it on or pick a start city below.',
          );
        }
      } finally {
        setResolvingGps(false);
      }
    },
    [destinationPoint, onResolveCurrentLocation],
  );

  useEffect(() => {
    const justOpened = visible && !wasVisibleRef.current;
    wasVisibleRef.current = visible;
    if (!justOpened) {
      return;
    }
    setOriginPoint(initialOrigin);
    setOriginText(initialOrigin?.name ?? '');
    setDestinationPoint(initialDestination);
    setDestinationText(initialDestination?.name ?? '');
    setStopsPoints(initialStops);
    setStopTexts(initialStops.map(s => s.name));
    setLocationHint(
      locationServicesDisabled && !initialOrigin
        ? 'Phone Location (GPS) is OFF. Turn it on or pick a start city below.'
        : null,
    );
    setActiveField(initialDestination && !initialOrigin ? 'origin' : 'destination');
    if (!initialOrigin) {
      handleUseCurrentGps(true);
    }
  }, [
    handleUseCurrentGps,
    initialDestination,
    initialOrigin,
    initialStops,
    locationServicesDisabled,
    visible,
  ]);

  // Automatically resolve GPS when returning from Android Location Settings.
  useEffect(() => {
    if (!visible) {
      return;
    }
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active' && !originPoint) {
        handleUseCurrentGps(true);
      }
    });
    return () => sub.remove();
  }, [handleUseCurrentGps, originPoint, visible]);

  const activeQuery =
    activeField === 'origin'
      ? originText.trim()
      : activeField === 'destination'
        ? destinationText.trim()
        : (stopTexts[activeField.stopIndex] ?? '').trim();

  const shouldSearchText =
    activeQuery.length >= 2 &&
    activeQuery.toLowerCase() !== 'current location' &&
    activeQuery.toLowerCase() !== 'my location';

  useEffect(() => {
    if (!visible || !effectiveOnline || !shouldSearchText) {
      setOnlineResults([]);
      setSearchingOnline(false);
      return;
    }

    let cancelled = false;
    setSearchingOnline(true);
    const timer = setTimeout(async () => {
      const rows = await searchPlacesOnline(
        activeQuery,
        originPoint?.latitude,
        originPoint?.longitude,
      );
      if (!cancelled) {
        setOnlineResults(rows);
        setSearchingOnline(false);
      }
  }, 240);

  return () => {
    cancelled = true;
    clearTimeout(timer);
  };
  }, [
  activeQuery,
  effectiveOnline,
  originPoint?.latitude,
  originPoint?.longitude,
  shouldSearchText,
  visible,
]);

const offlineMatches = useMemo(() => {
  if (!shouldSearchText) {
    return OFFLINE_PLACES.slice(0, 8);
  }
  return searchOfflinePlaces(activeQuery).slice(0, 8);
}, [activeQuery, shouldSearchText]);

const isFuelQuery = useMemo(
  () =>
    /\b(petrol|cng|diesel|pump|fuel|hp|hpcl|bpcl|iocl|indian oil|bharat petroleum|shell|jio|nayara)\b/i.test(
      activeQuery,
    ),
  [activeQuery],
);

const stationMatches = useMemo(() => {
  if (!shouldSearchText) {
    return [];
  }
  const q = activeQuery.toLowerCase();
  return fuelStations
    .filter(
      s =>
        s.name.toLowerCase().includes(q) ||
        s.area.toLowerCase().includes(q) ||
        (q.includes('cng') && s.hasCng),
    )
    .slice(0, 4);
}, [activeQuery, fuelStations, shouldSearchText]);

const quickOrigins = useMemo(
  () =>
    QUICK_APPROACH_ORIGINS.map(id => OFFLINE_PLACES.find(p => p.id === id)).filter(
      (p): p is NonNullable<typeof p> => Boolean(p),
    ),
  [],
);

const quickDestinations = useMemo(
  () =>
    QUICK_DESTINATIONS.map(id => OFFLINE_PLACES.find(p => p.id === id)).filter(
      (p): p is NonNullable<typeof p> => Boolean(p),
    ),
  [],
);

const applySelection = (point: RoutePoint) => {
  if (activeField === 'origin') {
    setOriginPoint(point);
    setOriginText(point.name);
    if (!destinationPoint) {
      setActiveField('destination');
    }
  } else if (activeField === 'destination') {
    setDestinationPoint(point);
    setDestinationText(point.name);
  } else {
    const idx = activeField.stopIndex;
    setStopsPoints(prev => prev.map((item, i) => (i === idx ? point : item)));
    setStopTexts(prev => prev.map((item, i) => (i === idx ? point.name : item)));
    if (!destinationPoint) {
      setActiveField('destination');
    }
  }
};

const handleAddStop = () => {
  if (stopsPoints.length >= 4) return;
  const nextIdx = stopsPoints.length;
  setStopsPoints(prev => [...prev, null]);
  setStopTexts(prev => [...prev, '']);
  setActiveField({ stopIndex: nextIdx });
};

const handleRemoveStop = (idx: number) => {
  setStopsPoints(prev => prev.filter((_, i) => i !== idx));
  setStopTexts(prev => prev.filter((_, i) => i !== idx));
  setActiveField('destination');
};

const handleSwap = () => {
  const nextOrigin = destinationPoint;
  const nextDest = originPoint;
  setOriginPoint(nextOrigin);
  setOriginText(nextOrigin?.name ?? '');
  setDestinationPoint(nextDest);
  setDestinationText(nextDest?.name ?? '');
  if (stopsPoints.length > 1) {
    setStopsPoints(prev => [...prev].reverse());
    setStopTexts(prev => [...prev].reverse());
  }
};

const handleConfirmRoute = async () => {
  let start = originPoint;
  if (!start) {
    setResolvingGps(true);
    start = await onResolveCurrentLocation(true);
    setResolvingGps(false);
    if (start) {
      setOriginPoint(start);
      setOriginText(start.name);
    }
  }
  if (!start) {
    setLocationHint(
      'Cannot find current GPS. Turn on phone Location or select a Start city below.',
    );
    setActiveField('origin');
    return;
  }
  if (!destinationPoint) {
    setActiveField('destination');
    return;
  }
  const cleanStops = stopsPoints.filter((s): s is RoutePoint => s !== null);
  onSubmitRoute(start, destinationPoint, cleanStops);
  onClose();
};

return (
  <BottomSheet
    visible={visible}
    onClose={onClose}
    title="Plan Route & Fuel Stops"
    subtitle={
      effectiveOnline
        ? 'Shows road route + live & verified Petrol / CNG stations along the route'
        : 'Offline mode · Uses cached highway corridors + verified Petrol / CNG stops'
    }
    scrollable
  >
    <View style={{ gap: theme.spacing.sm, paddingBottom: theme.spacing.lg }}>
      {/* Start, Stops & Destination inputs card */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: theme.spacing.xs,
        }}
      >
        <View style={{ flex: 1, gap: theme.spacing.xs }}>
          <Input
            placeholder="Start city or tap Use my GPS..."
            value={originText}
            onFocus={() => setActiveField('origin')}
            onChangeText={val => {
              setOriginText(val);
              setActiveField('origin');
              setOriginPoint(null);
            }}
            leftAccessory={
              <View
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: 5,
                  backgroundColor: theme.colors.success,
                }}
              />
            }
            rightAccessory={
              activeField === 'origin' ? (
                <Badge label="Start" tone="success" />
              ) : undefined
            }
          />

          {stopTexts.map((stopTxt, idx) => {
            const isStopActive =
              typeof activeField === 'object' &&
              activeField.stopIndex === idx;
            return (
              <View
                key={`stop-input-${idx}`}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Input
                    placeholder={`Stop ${idx + 1} (city or fuel station)...`}
                    value={stopTxt}
                    onFocus={() => setActiveField({ stopIndex: idx })}
                    onChangeText={val => {
                      setStopTexts(prev =>
                        prev.map((s, i) => (i === idx ? val : s)),
                      );
                      setStopsPoints(prev =>
                        prev.map((s, i) => (i === idx ? null : s)),
                      );
                      setActiveField({ stopIndex: idx });
                    }}
                    leftAccessory={
                      <View
                        style={{
                          width: 9,
                          height: 9,
                          borderRadius: 5,
                          backgroundColor: '#D97706',
                        }}
                      />
                    }
                    rightAccessory={
                      isStopActive ? (
                        <Badge label={`Stop ${idx + 1}`} tone="warning" />
                      ) : undefined
                    }
                  />
                </View>
                <IconButton
                  accessibilityLabel={`Remove stop ${idx + 1}`}
                  icon={X}
                  size={16}
                  variant="plain"
                  onPress={() => handleRemoveStop(idx)}
                />
              </View>
            );
          })}

          <Input
            placeholder="Choose destination (Goa, Pune, Nagpur, any city)..."
            value={destinationText}
            onFocus={() => setActiveField('destination')}
            onChangeText={val => {
              setDestinationText(val);
              setActiveField('destination');
              setDestinationPoint(null);
            }}
            leftAccessory={
              <View
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: 5,
                  backgroundColor: theme.colors.danger,
                }}
              />
            }
            rightAccessory={
              activeField === 'destination' ? (
                <Badge label="Dest" tone="danger" />
              ) : undefined
            }
          />
        </View>

        <IconButton
          accessibilityLabel="Swap start and destination"
          icon={ArrowUpDown}
          variant="soft"
          onPress={handleSwap}
        />
      </View>

      {/* Action helpers */}
      <View style={{ flexDirection: 'row', gap: theme.spacing.xs }}>
        <Button
          icon={LocateFixed}
          label={resolvingGps ? 'GPS...' : 'My GPS'}
          size="sm"
          variant="soft"
          loading={resolvingGps}
          onPress={() => handleUseCurrentGps(false)}
          style={{ flex: 1 }}
        />
        <Button
          icon={Crosshair}
          label="Pick map"
          size="sm"
          variant="outline"
          onPress={() => {
            onStartPickOnMap(activeField);
            onClose();
          }}
          style={{ flex: 1 }}
        />
        {stopsPoints.length < 4 ? (
          <Button
            icon={Plus}
            label="Add stop"
            size="sm"
            variant="outline"
            onPress={handleAddStop}
          />
        ) : null}
      </View>

      {locationHint ? (
        <View
          style={{
            alignItems: 'center',
            backgroundColor: theme.colors.warningSoft,
            borderColor: theme.colors.warning,
            borderRadius: 12,
            borderWidth: 1,
            flexDirection: 'row',
            gap: 8,
            paddingHorizontal: 10,
            paddingVertical: 8,
          }}
        >
          <AppText variant="caption" style={{ flex: 1 }}>
            {locationHint}
          </AppText>
          {onOpenLocationSettings ? (
            <Button
              label="Turn On"
              size="sm"
              variant="outline"
              onPress={() => onOpenLocationSettings()}
            />
          ) : null}
        </View>
      ) : null}

      {/* Quick Goa & highway city chips */}
      <View style={{ gap: 4 }}>
        <AppText variant="caption" color={theme.colors.textMuted}>
          {activeField === 'origin'
            ? 'QUICK START CITIES'
            : 'POPULAR DESTINATIONS'}
        </AppText>
        <ScrollView
          horizontal
          keyboardShouldPersistTaps="handled"
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: theme.spacing.xs, paddingVertical: 2 }}
        >
          {(activeField === 'origin' ? quickOrigins : quickDestinations).map(
            place => (
              <Chip
                key={`quick-${activeField}-${place.id}`}
                label={place.name}
                selected={
                  activeField === 'origin'
                    ? originPoint?.name === place.name
                    : destinationPoint?.name === place.name
                }
                onPress={() =>
                  applySelection({
                    name: place.name,
                    latitude: place.latitude,
                    longitude: place.longitude,
                  })
                }
              />
            ),
          )}
        </ScrollView>
      </View>

      <Button
        icon={Navigation}
        label="Show Route & Petrol/CNG Stations"
        disabled={!destinationPoint}
        onPress={handleConfirmRoute}
        fullWidth
      />

      {/* Matching suggestions for whichever input is focused */}
      <View style={{ gap: 2, marginTop: theme.spacing.xs }}>
        <AppText variant="caption" color={theme.colors.textMuted}>
          {shouldSearchText
              ? `PLACES FOR "${activeQuery.toUpperCase()}"`
              : 'OFFLINE PLACES & CITIES'}
        </AppText>

          {
            searchingOnline?(
            <AppText
              variant = "caption"
              color = { theme.colors.textMuted }
              style = {{ paddingVertical: 8 }}
          >
          Searching places...
            </AppText>
          ) : null}

      {onlineResults.map(res => (
        <Pressable
          key={`rp-on-${res.id}`}
          onPress={() =>
            applySelection({
              name: res.name,
              latitude: res.latitude,
              longitude: res.longitude,
            })
          }
          style={{
            alignItems: 'center',
            flexDirection: 'row',
            gap: 10,
            paddingVertical: 9,
            paddingHorizontal: 6,
            borderBottomColor: theme.colors.border,
            borderBottomWidth: 0.5,
          }}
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

      {offlineMatches.map(place => (
        <Pressable
          key={`rp-off-${place.id}`}
          onPress={() =>
            applySelection({
              name: place.name,
              latitude: place.latitude,
              longitude: place.longitude,
            })
          }
          style={{
            alignItems: 'center',
            flexDirection: 'row',
            gap: 10,
            paddingVertical: 9,
            paddingHorizontal: 6,
            borderBottomColor: theme.colors.border,
            borderBottomWidth: 0.5,
          }}
        >
          <Compass color={theme.colors.secondary} size={16} />
          <View style={{ flex: 1 }}>
            <AppText variant="smallStrong" numberOfLines={1}>
              {place.name}
            </AppText>
            <AppText variant="caption" color={theme.colors.textMuted}>
              {place.area} · Works offline
            </AppText>
          </View>
        </Pressable>
      ))}

      {isFuelQuery ||
        (!searchingOnline &&
          onlineResults.length === 0 &&
          offlineMatches.length === 0)
        ? stationMatches.map(station => (
          <Pressable
            key={`rp-st-${station.id}`}
            onPress={() =>
              applySelection({
                name: station.name,
                latitude: station.latitude,
                longitude: station.longitude,
              })
            }
            style={{
              alignItems: 'center',
              flexDirection: 'row',
              gap: 10,
              paddingVertical: 9,
              paddingHorizontal: 6,
              borderBottomColor: theme.colors.border,
              borderBottomWidth: 0.5,
            }}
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
                {station.hasCng ? 'CNG + Petrol' : 'Petrol'} · {station.area}
              </AppText>
            </View>
          </Pressable>
        ))
        : null}
    </View>
  </View>
    </BottomSheet >
  );
}
