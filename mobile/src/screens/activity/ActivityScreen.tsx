import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, History } from 'lucide-react-native';
import React from 'react';
import { View } from 'react-native';

import { api } from '../../api/endpoints';
import { queryKeys } from '../../api/queryKeys';
import {
  AppText,
  Badge,
  Card,
  Divider,
  EmptyState,
  ErrorState,
  IconButton,
  LoadingView,
  Screen,
} from '../../components/ui';
import { formatDisplayDate } from '../../lib/date';
import { useTrips } from '../../providers/TripProvider';
import { useTheme } from '../../theme/ThemeProvider';
import type { AppScreenProps } from '../../navigation/types';

function formatAction(action: string): string {
  return action
    .replace(/\./g, ' · ')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, ch => ch.toUpperCase());
}

export function ActivityScreen({
  navigation,
  route,
}: AppScreenProps<'Activity'>) {
  const theme = useTheme();
  const { tripId } = route.params;
  const { trips } = useTrips();
  const trip = trips.find(t => t.id === tripId);

  const query = useQuery({
    queryKey: queryKeys.activity(tripId),
    queryFn: () => api.activity.list(tripId, { per_page: 50 }),
  });

  const items = query.data?.data ?? [];

  return (
    <Screen
      scroll
      refreshing={query.isRefetching}
      onRefresh={() => query.refetch()}
    >
      <View
        style={{
          alignItems: 'center',
          flexDirection: 'row',
          gap: theme.spacing.md,
          marginBottom: theme.spacing.lg,
        }}
      >
        <IconButton
          accessibilityLabel="Go back"
          icon={ArrowLeft}
          onPress={() => navigation.goBack()}
          variant="surface"
        />
        <View style={{ flex: 1 }}>
          <AppText variant="title">Activity timeline</AppText>
          <AppText variant="small" color={theme.colors.textMuted}>
            {trip?.name ?? 'Immutable audit log'}
          </AppText>
        </View>
      </View>

      {query.isPending ? (
        <LoadingView message="Loading activity..." />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={History}
          title="No activity yet"
          description="Every trip action is logged automatically here."
        />
      ) : (
        <Card>
          {items.map((item, idx) => (
            <View key={item.id}>
              {idx > 0 ? <Divider /> : null}
              <View style={{ gap: 4, paddingVertical: theme.spacing.sm }}>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                  }}
                >
                  <AppText variant="bodyStrong" style={{ flex: 1 }}>
                    {formatAction(item.action)}
                  </AppText>
                  <Badge
                    label={item.subject_type.split('\\').pop() || 'Trip'}
                    tone="neutral"
                  />
                </View>
                <AppText variant="caption" color={theme.colors.textMuted}>
                  {item.actor?.name ?? 'System'} ·{' '}
                  {formatDisplayDate(item.created_at)}
                </AppText>
              </View>
            </View>
          ))}
        </Card>
      )}
    </Screen>
  );
}
