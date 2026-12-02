import {
  Check,
  MapPin,
  Plus,
  Settings,
  TicketCheck,
  X,
} from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import {
  AppText,
  Avatar,
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  IconButton,
  LoadingView,
  Screen,
} from '../../components/ui';
import { formatDateRange } from '../../lib/date';
import { useTrips } from '../../providers/TripProvider';
import { useTheme } from '../../theme/ThemeProvider';
import type { AppScreenProps } from '../../navigation/types';

type FilterTab = 'active' | 'completed' | 'archived' | 'all';

export function TripPickerScreen({ navigation }: AppScreenProps<'TripPicker'>) {
  const theme = useTheme();
  const {
    trips,
    activeTripId,
    isLoading,
    isRefreshing,
    refresh,
    selectTrip,
  } = useTrips();
  const [filter, setFilter] = useState<FilterTab>('active');

  const filteredTrips = useMemo(() => {
    if (filter === 'all') {
      return trips;
    }
    if (filter === 'archived') {
      return trips.filter(t => t.effective_status === 'archived');
    }
    if (filter === 'completed') {
      return trips.filter(t => t.effective_status === 'completed');
    }
    return trips.filter(
      t =>
        t.effective_status === 'active' || t.effective_status === 'upcoming',
    );
  }, [filter, trips]);

  if (isLoading) {
    return <LoadingView message="Loading trips..." />;
  }

  return (
    <Screen scroll>
      <View
        style={{
          alignItems: 'center',
          flexDirection: 'row',
          justifyContent: 'space-between',
          marginBottom: theme.spacing.md,
        }}
      >
        <View>
          <AppText variant="title">Your trips</AppText>
          <AppText variant="small" color={theme.colors.textMuted}>
            Pick where you are splitting next
          </AppText>
        </View>
        <IconButton
          accessibilityLabel="Close"
          icon={X}
          onPress={() => navigation.goBack()}
          variant="surface"
        />
      </View>

      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: theme.spacing.xs,
          marginBottom: theme.spacing.lg,
        }}
      >
        {(
          [
            { key: 'active', label: 'Active & Upcoming' },
            { key: 'completed', label: 'Completed' },
            { key: 'archived', label: 'Archived' },
            { key: 'all', label: 'All' },
          ] as const
        ).map(tab => (
          <Chip
            key={tab.key}
            label={tab.label}
            selected={filter === tab.key}
            onPress={() => setFilter(tab.key)}
          />
        ))}
      </View>

      {filteredTrips.length === 0 ? (
        <EmptyState
          icon={MapPin}
          title={
            filter === 'archived'
              ? 'No archived trips'
              : filter === 'completed'
                ? 'No completed trips'
                : 'No trips here'
          }
          description="Create a new trip or join one with an invite code."
          actionLabel="Create trip"
          onAction={() => navigation.navigate('CreateTrip')}
        />
      ) : (
        <View style={{ gap: theme.spacing.md }}>
          {filteredTrips.map(trip => {
            const active = trip.id === activeTripId;
            return (
              <Card
                key={trip.id}
                onPress={() => {
                  selectTrip(trip.id)
                    .then(() => navigation.goBack())
                    .catch(() => undefined);
                }}
                style={{
                  borderColor: active
                    ? theme.colors.primary
                    : theme.colors.border,
                  borderWidth: active ? 1.5 : 1,
                }}
              >
                <View
                  style={{
                    alignItems: 'center',
                    flexDirection: 'row',
                    gap: theme.spacing.md,
                  }}
                >
                  <View
                    style={{
                      alignItems: 'center',
                      backgroundColor: active
                        ? theme.colors.primary
                        : theme.colors.primarySoft,
                      borderRadius: theme.radii.md,
                      height: 44,
                      justifyContent: 'center',
                      width: 44,
                    }}
                  >
                    {active ? (
                      <Check color={theme.colors.onPrimary} size={22} />
                    ) : (
                      <MapPin color={theme.colors.primary} size={21} />
                    )}
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText variant="bodyStrong" numberOfLines={1}>
                      {trip.name}
                    </AppText>
                    <AppText
                      variant="small"
                      color={theme.colors.textMuted}
                      numberOfLines={1}
                    >
                      {trip.destination} ·{' '}
                      {formatDateRange(trip.start_date, trip.end_date)}
                    </AppText>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    <Badge
                      label={trip.effective_status}
                      tone={
                        trip.effective_status === 'active'
                          ? 'success'
                          : trip.effective_status === 'upcoming'
                            ? 'info'
                            : trip.effective_status === 'archived'
                              ? 'warning'
                              : 'neutral'
                      }
                    />
                    {trip.members_count !== undefined ? (
                      <View
                        style={{
                          alignItems: 'center',
                          flexDirection: 'row',
                          gap: 4,
                        }}
                      >
                        <Avatar name={trip.name} size={16} />
                        <AppText
                          variant="caption"
                          color={theme.colors.textSubtle}
                        >
                          {trip.members_count}
                        </AppText>
                      </View>
                    ) : null}
                  </View>
                  <IconButton
                    accessibilityLabel="Trip settings"
                    icon={Settings}
                    size={16}
                    variant="plain"
                    onPress={() =>
                      navigation.navigate('TripSettings', { tripId: trip.id })
                    }
                  />
                </View>
              </Card>
            );
          })}
        </View>
      )}

      <View style={{ gap: theme.spacing.sm, marginTop: theme.spacing.xl }}>
        <Button
          icon={Plus}
          label="Create a new trip"
          onPress={() => navigation.navigate('CreateTrip')}
          fullWidth
        />
        <Button
          icon={TicketCheck}
          label="Join trip with code"
          onPress={() => navigation.navigate('JoinTrip')}
          variant="outline"
          fullWidth
        />
      </View>

      <Pressable
        accessibilityRole="button"
        hitSlop={8}
        onPress={() => {
          refresh().catch(() => undefined);
        }}
        style={{ alignSelf: 'center', marginTop: theme.spacing.lg }}
      >
        <AppText variant="small" color={theme.colors.textMuted}>
          {isRefreshing ? 'Refreshing...' : 'Refresh trips'}
        </AppText>
      </Pressable>
    </Screen>
  );
}
