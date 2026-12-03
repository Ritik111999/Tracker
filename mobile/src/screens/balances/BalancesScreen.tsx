import { useNavigation } from '@react-navigation/native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  HandCoins,
  History,
  Scale,
  Sparkles,
  X,
} from 'lucide-react-native';
import React, { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { api } from '../../api/endpoints';
import { queryKeys } from '../../api/queryKeys';
import {
  AppText,
  Avatar,
  Badge,
  Button,
  Card,
  Divider,
  EmptyState,
  ErrorState,
  LoadingView,
  Screen,
  SectionHeader,
  SegmentedControl,
  Skeleton,
} from '../../components/ui';
import { formatDisplayDate } from '../../lib/date';
import { errorMessage } from '../../lib/format';
import { formatMinor } from '../../lib/money';
import { useAuth } from '../../providers/AuthProvider';
import { useToast } from '../../providers/ToastProvider';
import { useTrips } from '../../providers/TripProvider';
import { useTheme } from '../../theme/ThemeProvider';
import type { TabScreenNavigationProp } from '../../navigation/types';

const DEBT_VIEW_OPTIONS = [
  { value: 'simplified' as const, label: 'Simplified' },
  { value: 'pairwise' as const, label: 'Pairwise' },
];

export function BalancesScreen() {
  const theme = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  const navigation = useNavigation<TabScreenNavigationProp<'Balances'>>();
  const { user } = useAuth();
  const { activeTrip, isLoading: tripsLoading } = useTrips();
  const tripId = activeTrip?.id ?? null;

  const [debtMode, setDebtMode] = useState<'simplified' | 'pairwise'>(
    'simplified',
  );

  const balancesQuery = useQuery({
    queryKey: queryKeys.balances(tripId ?? 0),
    queryFn: () => api.balances.get(tripId as number),
    enabled: tripId !== null,
  });

  const pendingSettlementsQuery = useQuery({
    queryKey: queryKeys.settlements(tripId ?? 0, { status: 'pending' }),
    queryFn: () => api.settlements.list(tripId as number, { status: 'pending' }),
    enabled: tripId !== null,
  });

  const invalidateAll = () => {
    if (!tripId) return;
    queryClient.invalidateQueries({ queryKey: queryKeys.balances(tripId) });
    queryClient.invalidateQueries({ queryKey: queryKeys.dashboard(tripId) });
    queryClient.invalidateQueries({ queryKey: ['settlements', tripId] });
  };

  const confirmMutation = useMutation({
    mutationFn: (settlementId: number) =>
      api.settlements.confirm(tripId as number, settlementId),
    onSuccess: () => {
      invalidateAll();
      toast.show('Payment confirmed', 'success');
    },
    onError: err => toast.show(errorMessage(err), 'error'),
  });

  const rejectMutation = useMutation({
    mutationFn: (settlementId: number) =>
      api.settlements.reject(
        tripId as number,
        settlementId,
        'Payment not received',
      ),
    onSuccess: () => {
      invalidateAll();
      toast.show('Payment rejected', 'info');
    },
    onError: err => toast.show(errorMessage(err), 'error'),
  });

  const cancelMutation = useMutation({
    mutationFn: (settlementId: number) =>
      api.settlements.cancel(tripId as number, settlementId),
    onSuccess: () => {
      invalidateAll();
      toast.show('Payment cancelled', 'info');
    },
    onError: err => toast.show(errorMessage(err), 'error'),
  });

  const splitEquallyMutation = useMutation({
    mutationFn: (includeAll: boolean) =>
      api.balances.splitEqually(tripId as number, includeAll),
    onSuccess: data => {
      queryClient.setQueryData(queryKeys.balances(tripId as number), data);
      invalidateAll();
      queryClient.invalidateQueries({ queryKey: ['expenses', tripId] });
      queryClient.invalidateQueries({ queryKey: ['expense', tripId] });
      queryClient.invalidateQueries({ queryKey: queryKeys.reports.all(tripId as number) });
      toast.show(
        data.updated_count > 0
          ? `Split ${data.updated_count} expense${data.updated_count === 1 ? '' : 's'} equally across active members`
          : 'All equal expenses already include active members',
        'success',
      );
    },
    onError: err => toast.show(errorMessage(err), 'error'),
  });

  if (tripsLoading) {
    return <LoadingView message="Loading balances..." />;
  }

  if (!activeTrip) {
    return (
      <Screen topInset>
        <EmptyState
          icon={Scale}
          title="No trip selected"
          description="Choose a trip to see who owes whom."
          actionLabel="Create trip"
          onAction={() => navigation.navigate('CreateTrip')}
        />
      </Screen>
    );
  }

  const pendingList = pendingSettlementsQuery.data?.data ?? [];
  const activeDebts =
    debtMode === 'simplified'
      ? balancesQuery.data?.balances.suggestions ?? []
      : balancesQuery.data?.balances.pairwise ?? [];
  const unsplitEqualCount =
    balancesQuery.data?.balances.totals.unsplit_equal_expenses_count ?? 0;
  const canSplitTrip =
    (activeTrip.my_role === 'owner' || activeTrip.my_role === 'admin') &&
    !activeTrip.is_read_only;

  return (
    <Screen
      scroll
      topInset
      bottomInset={false}
      refreshing={
        balancesQuery.isRefetching || pendingSettlementsQuery.isRefetching
      }
      onRefresh={() => {
        balancesQuery.refetch().catch(() => undefined);
        pendingSettlementsQuery.refetch().catch(() => undefined);
      }}
    >
      <View
        style={{
          alignItems: 'center',
          flexDirection: 'row',
          justifyContent: 'space-between',
          marginBottom: theme.spacing.lg,
        }}
      >
        <View>
          <AppText variant="title">Balances</AppText>
          <AppText variant="small" color={theme.colors.textMuted}>
            {activeTrip.name} · {activeTrip.currency}
          </AppText>
        </View>
        <View style={{ flexDirection: 'row', gap: theme.spacing.xs }}>
          <Button
            icon={History}
            label="History"
            size="sm"
            variant="soft"
            onPress={() =>
              navigation.navigate('SettlementHistory', { tripId: activeTrip.id })
            }
          />
          <Button
            icon={HandCoins}
            label="Settle"
            size="sm"
            onPress={() =>
              navigation.navigate('SettleUp', { tripId: activeTrip.id })
            }
          />
        </View>
      </View>

      {balancesQuery.isPending ? (
        <View style={{ gap: theme.spacing.md }}>
          <Skeleton height={120} radius={theme.radii.lg} />
          <Skeleton height={200} radius={theme.radii.lg} />
        </View>
      ) : balancesQuery.isError || !balancesQuery.data ? (
        <ErrorState
          error={balancesQuery.error}
          onRetry={() => balancesQuery.refetch()}
        />
      ) : (
        <>
          {canSplitTrip && unsplitEqualCount > 0 ? (
            <Card tone="warning" style={{ gap: theme.spacing.sm, marginBottom: theme.spacing.lg }}>
              <AppText variant="subheading">
                Added members not in past splits
              </AppText>
              <AppText variant="small" color={theme.colors.textMuted}>
                {unsplitEqualCount} equal expense{unsplitEqualCount === 1 ? '' : 's'}{' '}
                can be updated to include all active trip members.
              </AppText>
              <Button
                icon={Sparkles}
                label="Split equally with all members"
                size="sm"
                loading={splitEquallyMutation.isPending}
                onPress={() => splitEquallyMutation.mutate(false)}
              />
            </Card>
          ) : null}
          {pendingList.length > 0 ? (
            <>
              <SectionHeader
                title="Pending confirmations"
                subtitle={`${pendingList.length} awaiting approval`}
              />
              <View style={{ gap: theme.spacing.sm, marginBottom: theme.spacing.xl }}>
                {pendingList.map(settlement => {
                  const isReceiver =
                    settlement.to_member?.user_id === user?.id ||
                    activeTrip.my_role === 'owner' ||
                    activeTrip.my_role === 'admin';
                  const isSender =
                    settlement.from_member?.user_id === user?.id;

                  return (
                    <Card
                      key={settlement.id}
                      tone="warning"
                      style={{ gap: theme.spacing.sm }}
                    >
                      <View
                        style={{
                          alignItems: 'center',
                          flexDirection: 'row',
                          justifyContent: 'space-between',
                        }}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                          <Clock color={theme.colors.warning} size={16} />
                          <AppText variant="bodyStrong" numberOfLines={1} style={{ flex: 1 }}>
                            {settlement.from_member?.display_name ?? 'Member'} →{' '}
                            {settlement.to_member?.display_name ?? 'Member'}
                          </AppText>
                        </View>
                        <AppText variant="bodyStrong">
                          {formatMinor(
                            settlement.amount_minor,
                            settlement.currency,
                          )}
                        </AppText>
                      </View>
                      <AppText variant="caption" color={theme.colors.textMuted}>
                        {settlement.payment_method.toUpperCase()} ·{' '}
                        {formatDisplayDate(settlement.payment_date)}
                        {settlement.transaction_reference
                          ? ` · Ref ${settlement.transaction_reference}`
                          : ''}
                      </AppText>
                      <View style={{ flexDirection: 'row', gap: theme.spacing.xs }}>
                        {isReceiver ? (
                          <>
                            <Button
                              icon={Check}
                              label="Confirm"
                              size="sm"
                              onPress={() =>
                                confirmMutation.mutate(settlement.id)
                              }
                              style={{ flex: 1 }}
                            />
                            <Button
                              icon={X}
                              label="Reject"
                              size="sm"
                              variant="outline"
                              onPress={() =>
                                Alert.alert(
                                  'Reject payment?',
                                  'Notify the sender that this payment was not received.',
                                  [
                                    { text: 'Cancel', style: 'cancel' },
                                    {
                                      text: 'Reject',
                                      style: 'destructive',
                                      onPress: () =>
                                        rejectMutation.mutate(settlement.id),
                                    },
                                  ],
                                )
                              }
                              style={{ flex: 1 }}
                            />
                          </>
                        ) : null}
                        {isSender ? (
                          <Button
                            label="Cancel"
                            size="sm"
                            variant="ghost"
                            onPress={() => cancelMutation.mutate(settlement.id)}
                          />
                        ) : null}
                      </View>
                    </Card>
                  );
                })}
              </View>
            </>
          ) : null}

          <View style={{ marginBottom: theme.spacing.md }}>
            <SegmentedControl
              options={DEBT_VIEW_OPTIONS}
              value={debtMode}
              onChange={setDebtMode}
            />
          </View>

          {activeDebts.length === 0 ? (
            <Card tone="success" style={{ marginBottom: theme.spacing.lg }}>
              <View
                style={{
                  alignItems: 'center',
                  flexDirection: 'row',
                  gap: theme.spacing.md,
                  marginBottom: theme.spacing.xs,
                }}
              >
                <CheckCircle2 color={theme.colors.success} size={22} />
                <AppText variant="subheading" color={theme.colors.success}>
                  Everyone is settled up
                </AppText>
              </View>
              <AppText variant="small" color={theme.colors.textMuted}>
                No payments needed right now. Keep adding expenses and we will
                recalculate automatically.
              </AppText>
            </Card>
          ) : (
            <>
              <SectionHeader
                title={
                  debtMode === 'simplified'
                    ? 'Simplified settlements'
                    : 'Original pairwise debts'
                }
                subtitle={
                  debtMode === 'simplified'
                    ? 'Fewer transfers preserving every net balance'
                    : 'Direct expense-by-expense debts between pairs'
                }
              />
              <View
                style={{ gap: theme.spacing.sm, marginBottom: theme.spacing.xl }}
              >
                {activeDebts.map((suggestion, index) => {
                  const fromName = suggestion.from?.display_name ?? 'Member';
                  const toName = suggestion.to?.display_name ?? 'Member';

                  return (
                    <Card
                      key={`${suggestion.from_member_id}-${suggestion.to_member_id}-${index}`}
                      style={{ gap: theme.spacing.md }}
                    >
                      <View
                        style={{
                          alignItems: 'center',
                          flexDirection: 'row',
                          gap: theme.spacing.sm,
                        }}
                      >
                        <Avatar
                          name={fromName}
                          size={32}
                          uri={suggestion.from?.avatar_url}
                        />
                        <AppText
                          variant="bodyStrong"
                          numberOfLines={1}
                          style={{ flexShrink: 1 }}
                        >
                          {fromName}
                        </AppText>
                        <ArrowRight
                          color={theme.colors.textSubtle}
                          size={16}
                        />
                        <Avatar
                          name={toName}
                          size={32}
                          uri={suggestion.to?.avatar_url}
                        />
                        <AppText
                          variant="bodyStrong"
                          numberOfLines={1}
                          style={{ flexShrink: 1, flex: 1 }}
                        >
                          {toName}
                        </AppText>
                        <AppText
                          variant="bodyStrong"
                          color={theme.colors.primary}
                        >
                          {formatMinor(
                            suggestion.amount_minor,
                            activeTrip.currency,
                          )}
                        </AppText>
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() =>
                          navigation.navigate('SettleUp', {
                            tripId: activeTrip.id,
                            fromMemberId: suggestion.from_member_id,
                            toMemberId: suggestion.to_member_id,
                            amountMinor: suggestion.amount_minor,
                          })
                        }
                        style={({ pressed }) => [
                          {
                            alignItems: 'center',
                            backgroundColor: theme.colors.primarySoft,
                            borderRadius: theme.radii.sm,
                            opacity: pressed ? 0.7 : 1,
                            paddingVertical: theme.spacing.sm,
                          },
                        ]}
                      >
                        <AppText
                          variant="smallStrong"
                          color={theme.colors.primary}
                        >
                          Pay / Record settlement
                        </AppText>
                      </Pressable>
                    </Card>
                  );
                })}
              </View>
            </>
          )}

          <SectionHeader
            title="Member balances"
            subtitle="Tap any member for detailed breakdown"
          />
          <Card>
            {balancesQuery.data.balances.members.map((member, index) => {
              const settled = Math.abs(member.net_minor) < 1;
              const positive = member.net_minor > 0;

              return (
                <View key={member.member_id}>
                  {index > 0 ? <Divider /> : null}
                  <Pressable
                    accessibilityRole="button"
                    onPress={() =>
                      navigation.navigate('MemberDetails', {
                        tripId: activeTrip.id,
                        memberId: member.member_id,
                      })
                    }
                    style={({ pressed }) => [
                      {
                        alignItems: 'center',
                        flexDirection: 'row',
                        gap: theme.spacing.md,
                        opacity: pressed ? 0.75 : 1,
                        paddingVertical: theme.spacing.sm,
                      },
                    ]}
                  >
                    <Avatar
                      name={member.display_name}
                      size={38}
                      uri={member.avatar_url}
                    />
                    <View style={{ flex: 1, gap: 2 }}>
                      <AppText variant="bodyStrong" numberOfLines={1}>
                        {member.display_name}
                      </AppText>
                      <AppText variant="caption" color={theme.colors.textMuted}>
                        Paid{' '}
                        {formatMinor(member.paid_minor, activeTrip.currency)} ·
                        share{' '}
                        {formatMinor(member.share_minor, activeTrip.currency)}
                      </AppText>
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 3 }}>
                      <AppText
                        variant="bodyStrong"
                        color={
                          settled
                            ? theme.colors.textMuted
                            : positive
                              ? theme.colors.success
                              : theme.colors.danger
                        }
                      >
                        {formatMinor(
                          Math.abs(member.net_minor),
                          activeTrip.currency,
                        )}
                      </AppText>
                      <AppText variant="caption" color={theme.colors.textSubtle}>
                        {settled
                          ? 'settled'
                          : positive
                            ? 'gets back'
                            : 'owes'}
                      </AppText>
                    </View>
                    {member.is_placeholder ? (
                      <Badge label="Guest" tone="neutral" />
                    ) : null}
                    <ChevronRight color={theme.colors.textSubtle} size={16} />
                  </Pressable>
                </View>
              );
            })}
          </Card>

          <View
            style={{
              alignItems: 'center',
              flexDirection: 'row',
              gap: 6,
              justifyContent: 'center',
              marginTop: theme.spacing.lg,
            }}
          >
            <Sparkles color={theme.colors.textSubtle} size={14} />
            <AppText variant="caption" color={theme.colors.textSubtle}>
              Updated{' '}
              {balancesQuery.data.generated_at
                ? 'just now'
                : 'after each change'}
            </AppText>
          </View>
        </>
      )}
    </Screen>
  );
}
