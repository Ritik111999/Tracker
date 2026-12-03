import {
  Compass,
  Flame,
  Fuel,
  Navigation,
  RefreshCw,
  Wifi,
  WifiOff,
} from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';

import {
  AppText,
  Badge,
  BottomSheet,
  Button,
  Card,
  Chip,
  Divider,
  SegmentedControl,
  SwitchRow,
} from '../ui';
import type {
  FuelStation,
  MapConnectivityMode,
  RouteFuelStop,
} from '../../lib/goaFuelAndRoutes';
import { useTheme } from '../../theme/ThemeProvider';

interface GoaRoutesAndFuelSheetProps {
  visible: boolean;
  onClose: () => void;
  connectivityMode: MapConnectivityMode;
  effectiveOnline: boolean;
  networkOnline: boolean;
  onChangeConnectivityMode: (mode: MapConnectivityMode) => void;
  showCngStations: boolean;
  onToggleShowCng: (val: boolean) => void;
  showPetrolStations: boolean;
  onToggleShowPetrol: (val: boolean) => void;
  hasActiveRoute: boolean;
  routeOriginName?: string;
  routeDestinationName?: string;
  routeFuelStops: RouteFuelStop[];
  refreshingStations: boolean;
  onRefreshRouteFuel: () => void;
  onOpenRoutePlanner: () => void;
  onSelectStation: (station: FuelStation) => void;
}

export function GoaRoutesAndFuelSheet({
  visible,
  onClose,
  connectivityMode,
  effectiveOnline,
  networkOnline,
  onChangeConnectivityMode,
  showCngStations,
  onToggleShowCng,
  showPetrolStations,
  onToggleShowPetrol,
  hasActiveRoute,
  routeOriginName,
  routeDestinationName,
  routeFuelStops,
  refreshingStations,
  onRefreshRouteFuel,
  onOpenRoutePlanner,
  onSelectStation,
}: GoaRoutesAndFuelSheetProps) {
  const theme = useTheme();
  const [stationTab, setStationTab] = useState<'all' | 'cng' | 'petrol'>('all');

  const cngStopsCount = useMemo(
    () => routeFuelStops.filter(s => s.station.hasCng).length,
    [routeFuelStops],
  );
  const petrolStopsCount = useMemo(
    () => routeFuelStops.filter(s => s.station.hasPetrol).length,
    [routeFuelStops],
  );

  const visibleStops = useMemo(() => {
    return routeFuelStops.filter(stop => {
      if (stationTab === 'cng') return stop.station.hasCng;
      if (stationTab === 'petrol') return stop.station.hasPetrol;
      return true;
    });
  }, [routeFuelStops, stationTab]);

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Fuel Stops & Map Mode"
      subtitle={
        effectiveOnline
          ? 'Online mode · Live OpenStreetMap Petrol & CNG along your route'
          : networkOnline
            ? 'Offline mode selected · Using locally cached route stations'
            : 'Offline · Using locally cached route stations'
      }
      scrollable
    >
      <View style={{ gap: theme.spacing.md, paddingBottom: theme.spacing.lg }}>
        {/* Map Mode Switch */}
        <View style={{ gap: theme.spacing.xs }}>
          <AppText variant="caption" color={theme.colors.textMuted}>
            MAP MODE (ONLINE / OFFLINE)
          </AppText>
          <SegmentedControl
            value={connectivityMode}
            onChange={onChangeConnectivityMode}
            options={[
              { value: 'online', label: 'Online', icon: Wifi },
              { value: 'offline', label: 'Offline', icon: WifiOff },
              { value: 'auto', label: 'Auto', icon: Compass },
            ]}
          />
        </View>

        {/* Show / Off Fuel Station Layers */}
        <Card style={{ paddingVertical: theme.spacing.xs }}>
          <AppText
            variant="caption"
            color={theme.colors.textMuted}
            style={{ marginBottom: 4 }}
          >
            SHOW / OFF STATIONS ON ROUTE
          </AppText>
          <SwitchRow
            title={
              hasActiveRoute
                ? `CNG stations on route (${cngStopsCount})`
                : 'CNG stations'
            }
            description="Show or hide CNG fuel pumps along Start → End route"
            value={showCngStations}
            onValueChange={onToggleShowCng}
          />
          <Divider />
          <SwitchRow
            title={
              hasActiveRoute
                ? `Petrol stations on route (${petrolStopsCount})`
                : 'Petrol / Diesel stations'
            }
            description="Show or hide Petrol pumps along Start → End route"
            value={showPetrolStations}
            onValueChange={onToggleShowPetrol}
          />
        </Card>

        {hasActiveRoute ? (
          <View style={{ gap: theme.spacing.xs }}>
            <View
              style={{
                alignItems: 'center',
                flexDirection: 'row',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <View style={{ flex: 1 }}>
                <AppText variant="caption" color={theme.colors.textMuted}>
                  STATIONS ON YOUR ROUTE
                </AppText>
                <AppText variant="smallStrong" numberOfLines={1}>
                  {routeOriginName} → {routeDestinationName}
                </AppText>
              </View>
              <Button
                icon={RefreshCw}
                label={refreshingStations ? 'Updating...' : 'Refresh'}
                size="sm"
                variant="outline"
                disabled={!networkOnline || refreshingStations}
                loading={refreshingStations}
                onPress={onRefreshRouteFuel}
              />
            </View>

            <View style={{ flexDirection: 'row', gap: theme.spacing.xs }}>
              <Chip
                label={`All (${routeFuelStops.length})`}
                selected={stationTab === 'all'}
                onPress={() => setStationTab('all')}
              />
              <Chip
                label={`CNG (${cngStopsCount})`}
                selected={stationTab === 'cng'}
                onPress={() => setStationTab('cng')}
              />
              <Chip
                label={`Petrol (${petrolStopsCount})`}
                selected={stationTab === 'petrol'}
                onPress={() => setStationTab('petrol')}
              />
            </View>

            {visibleStops.length === 0 ? (
              <Card>
                <AppText variant="small" color={theme.colors.textMuted}>
                  No Petrol or CNG stations matched this filter along the active
                  route yet. Try tapping Refresh when online.
                </AppText>
              </Card>
            ) : (
              <View style={{ gap: theme.spacing.xs }}>
                {visibleStops.map((stop, idx) => (
                  <Card
                    key={`rs-${stop.station.id}-${idx}`}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: theme.spacing.sm,
                      paddingVertical: theme.spacing.sm,
                    }}
                  >
                    <View
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 17,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: stop.station.hasCng
                          ? theme.colors.successSoft
                          : theme.colors.warningSoft,
                      }}
                    >
                      {stop.station.hasCng ? (
                        <Flame color={theme.colors.success} size={17} />
                      ) : (
                        <Fuel color={theme.colors.warning} size={17} />
                      )}
                    </View>

                    <View style={{ flex: 1, gap: 2 }}>
                      <AppText variant="smallStrong" numberOfLines={1}>
                        {stop.station.name}
                      </AppText>
                      <AppText
                        variant="caption"
                        color={theme.colors.textMuted}
                        numberOfLines={1}
                      >
                        At {stop.kmAlongRoute} km · {stop.distanceFromRouteKm}{' '}
                        km off route · {stop.station.area}
                      </AppText>
                      <View
                        style={{
                          flexDirection: 'row',
                          flexWrap: 'wrap',
                          gap: 4,
                          marginTop: 2,
                        }}
                      >
                        {stop.station.hasCng ? (
                          <Badge label="CNG" tone="success" />
                        ) : null}
                        {stop.station.hasPetrol ? (
                          <Badge label="Petrol" tone="warning" />
                        ) : null}
                        <Badge
                          label={
                            stop.station.source === 'osm-live'
                              ? 'Live OSM'
                              : stop.station.source === 'cached'
                                ? 'Cached'
                                : 'Verified'
                          }
                          tone="neutral"
                        />
                      </View>
                    </View>

                    <Button
                      icon={Navigation}
                      label="View"
                      size="sm"
                      variant="soft"
                      onPress={() => {
                        onSelectStation(stop.station);
                        onClose();
                      }}
                    />
                  </Card>
                ))}
              </View>
            )}
          </View>
        ) : (
          <Card style={{ gap: theme.spacing.sm }}>
            <AppText variant="bodyStrong">
              No route selected yet
            </AppText>
            <AppText variant="small" color={theme.colors.textMuted}>
              Choose a Start location and Destination anywhere in India to see
              Petrol and CNG stations that come along that exact route.
            </AppText>
            <Button
              icon={Navigation}
              label="Plan Route (Start → End)"
              onPress={() => {
                onClose();
                onOpenRoutePlanner();
              }}
              fullWidth
            />
          </Card>
        )}
      </View>
    </BottomSheet>
  );
}
