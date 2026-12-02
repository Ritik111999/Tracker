import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Check, HandCoins, Undo2, X } from 'lucide-react-native';
import React, { useState } from 'react';
import { Alert, View } from 'react-native';

import { api } from '../../api/endpoints';
import { queryKeys } from '../../api/queryKeys';
import type { SettlementStatus } from '../../api/types';
import {
  AppText,
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorState,
  IconButton,
  LoadingView,
  Screen,
} from '../../components/ui';
import { formatDisplayDate } from '../../lib/date';
import { errorMessage } from '../../lib/format';
import { formatMinor } from '../../lib/money';
import { useAuth } from '../../providers/AuthProvider';
import { useToast } from '../../providers/ToastProvider';
import { useTrips } from '../../providers/TripProvider';
import { useTheme } from '../../theme/ThemeProvider';
import type { AppScreenProps } from '../../navigation/types';

export function SettlementHistoryScreen({
  navigation,
  route,
}: AppScreenProps<'SettlementHistory'>) {
  const theme = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { trips } = useTrips();
  const { tripId } = route.params;
  const trip = trips.find(t => t.id === tripId);

  const [status, setStatus] = useState<SettlementStatus | 'all'>('all');

  const query = useQuery({
    queryKey: queryKeys.settlements(tripId, { status }),
    queryFn: () => api.settlements.list(tripId, { status, per_page: 50 }),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['settlements', tripId] });
    queryClient.invalidateQueries({ queryKey: queryKeys.balances(tripId) });
    queryClient.invalidateQueries({ queryKey: queryKeys.dashboard(tripId) });
  };

  const confirmMutation = useMutation({
    mutationFn: (id: number) => api.settlements.confirm(tripId, id),
    onSuccess: () => {
      invalidate();
      toast.show('Settlement confirmed', 'success');
    },
    onError: err => toast.show(errorMessage(err), 'error'),
  });

  const reverseMutation = useMutation({
    mutationFn: (id: number) =>
      api.settlements.reverse(tripId, id, 'Reversed from history'),
    onSuccess: () => {
      invalidate();
      toast.show('Settlement reversed', 'info');
    },
    onError: err => toast.show(errorMessage(err), 'error'),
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
          marginBottom: theme.spacing.md,
        }}
      >
        <IconButton
          accessibilityLabel="Go back"
          icon={ArrowLeft}
          onPress={() => navigation.goBack()}
          variant="surface"
        />
        <View style={{ flex: 1 }}>
          <AppText variant="title">Settlement history</AppText>
          <AppText variant="small" color={theme.colors.textMuted}>
            {trip?.name ?? 'Trip payments'}
          </AppText>
        </View>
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
          ['all', 'pending', 'confirmed', 'rejected', 'reversed'] as const
        ).map(s => (
          <Chip
            key={s}
            label={s.charAt(0).toUpperCase() + s.slice(1)}
            selected={status === s}
            onPress={() => setStatus(s)}
          />
        ))}
      </View>

      {query.isPending ? (
        <LoadingView message="Loading settlements..." />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={HandCoins}
          title="No settlements found"
          description="Recorded payments between trip members will appear here."
          actionLabel="Record payment"
          onAction={() => navigation.navigate('SettleUp', { tripId })}
        />
      ) : (
        <View style={{ gap: theme.spacing.md }}>
          {items.map(s => {
            const isAdmin =
              trip?.my_role === 'owner' || trip?.my_role === 'admin';
            const canConfirm =
              s.status === 'pending' &&
              (s.to_member?.user_id === user?.id || isAdmin);
            const canReverse = s.status === 'confirmed' && isAdmin;

            return (
              <Card key={s.id} style={{ gap: theme.spacing.xs }}>
                <View
                  style={{
                    alignItems: 'center',
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                  }}
                >
                  <AppText variant="bodyStrong" style={{ flex: 1 }}>
                    {s.from_member?.display_name ?? 'Member'} →{' '}
                    {s.to_member?.display_name ?? 'Member'}
                  </AppText>
                  <AppText variant="subheading" color={theme.colors.primary}>
                    {formatMinor(s.amount_minor, s.currency)}
                  </AppText>
                </View>

                <View
                  style={{
                    alignItems: 'center',
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                  }}
                >
                  <AppText variant="caption" color={theme.colors.textMuted}>
                    {s.payment_method.toUpperCase()} ·{' '}
                    {formatDisplayDate(s.payment_date)}
                    {s.transaction_reference
                      ? ` · ${s.transaction_reference}`
                      : ''}
                  </AppText>
                  <Badge
                    label={s.status}
                    tone={
                      s.status === 'confirmed'
                        ? 'success'
                        : s.status === 'pending'
                          ? 'warning'
                          : s.status === 'rejected' || s.status === 'reversed'
                            ? 'danger'
                            : 'neutral'
                    }
                  />
                </View>

                {s.notes ? (
                  <AppText variant="small" color={theme.colors.textMuted}>
                    {s.notes}
                  </AppText>
                ) : null}

                {canConfirm || canReverse ? (
                  <View
                    style={{
                      flexDirection: 'row',
                      gap: theme.spacing.xs,
                      marginTop: theme.spacing.xs,
                    }}
                  >
                    {canConfirm ? (
                      <>
                        <Button
                          icon={Check}
                          label="Confirm"
                          size="sm"
                          onPress={() => confirmMutation.mutate(s.id)}
                          style={{ flex: 1 }}
                        />
                        <Button
                          icon={X}
                          label="Reject"
                          size="sm"
                          variant="outline"
                          onPress={() =>
                            api.settlements
                              .reject(tripId, s.id, 'Rejected')
                              .then(() => invalidate())
                              .catch(err =>
                                toast.show(errorMessage(err), 'error'),
                              )
                          }
                          style={{ flex: 1 }}
                        />
                      </>
                    ) : null}
                    {canReverse ? (
                      <Button
                        icon={Undo2}
                        label="Reverse"
                        size="sm"
                        variant="outline"
                        onPress={() =>
                          Alert.alert(
                            'Reverse confirmed payment?',
                            'This restores the debt in member balances.',
                            [
                              { text: 'Cancel', style: 'cancel' },
                              {
                                text: 'Reverse',
                                style: 'destructive',
                                onPress: () => reverseMutation.mutate(s.id),
                              },
                            ],
                          )
                        }
                      />
                    ) : null}
                  </View>
                ) : null}
              </Card>
            );
          })}
        </View>
      )}
    </Screen>
  );
}
