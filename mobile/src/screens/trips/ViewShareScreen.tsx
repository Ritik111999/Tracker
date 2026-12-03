import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  HandCoins,
  Lock,
  LockOpen,
  MessageCircle,
  Scale,
  Share2,
  Sparkles,
} from 'lucide-react-native';
import React, { useMemo } from 'react';
import { Alert, Linking, Pressable, Share, View } from 'react-native';

import { api } from '../../api/endpoints';
import { queryKeys } from '../../api/queryKeys';
import {
  AppText,
  Avatar,
  Badge,
  Button,
  Card,
  Divider,
  ErrorState,
  IconButton,
  LoadingView,
  Screen,
  SectionHeader,
} from '../../components/ui';
import { formatDateRange } from '../../lib/date';
import { errorMessage } from '../../lib/format';
import { formatMinor } from '../../lib/money';
import {
  closeTripWithSplit,
  invalidateTripSummaryQueries,
} from '../../lib/trips';
import { useToast } from '../../providers/ToastProvider';
import { useTheme } from '../../theme/ThemeProvider';
import type { AppScreenProps } from '../../navigation/types';

export function ViewShareScreen({
  navigation,
  route,
}: AppScreenProps<'ViewShare'>) {
  const theme = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { tripId } = route.params;

  const tripQuery = useQuery({
    queryKey: queryKeys.trips.detail(tripId),
    queryFn: () => api.trips.get(tripId),
  });

  const balancesQuery = useQuery({
    queryKey: queryKeys.balances(tripId),
    queryFn: () => api.balances.get(tripId),
  });

  const trip = tripQuery.data;
  const balances = balancesQuery.data?.balances;
  const currency = balancesQuery.data?.currency ?? trip?.currency ?? 'INR';
  const isOwner = trip?.my_role === 'owner';
  const isAdmin = isOwner || trip?.my_role === 'admin';

  const invalidateAll = () => invalidateTripSummaryQueries(queryClient, tripId);

  const splitEquallyMutation = useMutation({
    mutationFn: () => api.balances.splitEqually(tripId, false),
    onSuccess: data => {
      queryClient.setQueryData(queryKeys.balances(tripId), data);
      invalidateAll();
      toast.show(
        data.updated_count > 0
          ? `Split ${data.updated_count} expense${data.updated_count === 1 ? '' : 's'} equally across active members`
          : 'All equal expenses already include active members',
        'success',
      );
    },
    onError: err => toast.show(errorMessage(err), 'error'),
  });

  const closeMutation = useMutation({
    mutationFn: () => closeTripWithSplit(tripId),
    onSuccess: () => {
      invalidateAll();
      toast.show('Trip ended', 'success');
    },
    onError: err => toast.show(errorMessage(err), 'error'),
  });

  const reopenMutation = useMutation({
    mutationFn: () => api.trips.reopen(tripId),
    onSuccess: () => {
      invalidateAll();
      toast.show('Trip reopened', 'success');
    },
    onError: err => toast.show(errorMessage(err), 'error'),
  });

  const members = useMemo(() => {
    const list = balances?.members ?? [];
    return [...list].sort((a, b) => {
      if (a.status !== b.status) {
        return a.status === 'active' ? -1 : 1;
      }
      return b.net_minor - a.net_minor || a.member_id - b.member_id;
    });
  }, [balances?.members]);

  const activeMembersCount = members.filter(m => m.status === 'active').length;
  const totalSpentMinor = balances?.totals.total_spent_minor ?? 0;
  const perPersonAvgMinor =
    activeMembersCount > 0 ? Math.round(totalSpentMinor / activeMembersCount) : 0;
  const unsplitEqualCount = balances?.totals.unsplit_equal_expenses_count ?? 0;
  const suggestions = balances?.suggestions ?? [];

  const shareSummary = async (viaWhatsApp: boolean) => {
    if (!balances) return;
    const lines = [
      `*${trip?.name ?? 'GoaSplit'} — Everyone's Share* (${currency})`,
      `Total Trip Spend: ${formatMinor(totalSpentMinor, currency)}`,
      ...(activeMembersCount > 0
        ? [`Average per member (${activeMembersCount}): ${formatMinor(perPersonAvgMinor, currency)}`]
        : []),
      '',
      '*Member Shares:*',
      ...members
        .filter(m => m.status === 'active' || m.total_consumption_minor > 0 || m.paid_minor > 0)
        .map(m => {
          const status =
            Math.abs(m.net_minor) < 1
              ? 'Settled'
              : m.net_minor > 0
                ? `Gets ${formatMinor(m.net_minor, currency)}`
                : `Owes ${formatMinor(-m.net_minor, currency)}`;
          return `• ${m.display_name}: Share ${formatMinor(m.total_consumption_minor, currency)} | Paid ${formatMinor(m.paid_minor, currency)} (${status})`;
        }),
      '',
      '*Settlements:*',
      ...(suggestions.length > 0
        ? suggestions.map(
            s =>
              `• ${s.from?.display_name ?? 'Member'} → ${s.to?.display_name ?? 'Member'}: ${formatMinor(s.amount_minor, currency)}`,
          )
        : ['All settled up!']),
    ].join('\n');

    if (viaWhatsApp) {
      try {
        await Linking.openURL(
          `whatsapp://send?text=${encodeURIComponent(lines)}`,
        );
      } catch {
        toast.show('WhatsApp is not installed.', 'info');
      }
    } else {
      await Share.share({ message: lines }).catch(() => undefined);
    }
  };

  if (tripQuery.isPending || balancesQuery.isPending) {
    return <LoadingView message="Loading everyone's share..." />;
  }

  if (tripQuery.isError || balancesQuery.isError || !trip || !balances) {
    return (
      <Screen>
        <ErrorState
          error={tripQuery.error ?? balancesQuery.error}
          onRetry={() => {
            tripQuery.refetch();
            balancesQuery.refetch();
          }}
        />
      </Screen>
    );
  }

  return (
    <Screen
      scroll
      refreshing={tripQuery.isRefetching || balancesQuery.isRefetching}
      onRefresh={() => {
        tripQuery.refetch().catch(() => undefined);
        balancesQuery.refetch().catch(() => undefined);
      }}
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
          <AppText variant="title" numberOfLines={1}>
            {"Everyone's share"}
          </AppText>
          <AppText variant="small" color={theme.colors.textMuted} numberOfLines={1}>
            {trip.name} · {formatDateRange(trip.start_date, trip.end_date)}
          </AppText>
        </View>
        <Badge
          label={trip.effective_status}
          tone={
            trip.effective_status === 'completed'
              ? 'info'
              : trip.effective_status === 'active'
                ? 'success'
                : 'neutral'
          }
        />
      </View>

      <Card tone="primary" style={{ gap: theme.spacing.sm, marginBottom: theme.spacing.lg }}>
        <View
          style={{
            alignItems: 'center',
            flexDirection: 'row',
            justifyContent: 'space-between',
          }}
        >
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: 6 }}>
            <Scale color={theme.colors.primary} size={18} />
            <AppText variant="smallStrong" color={theme.colors.primary}>
              TOTAL TRIP SPEND
            </AppText>
          </View>
          <Badge label={`${activeMembersCount} members`} tone="neutral" />
        </View>

        <AppText variant="display">
          {formatMinor(totalSpentMinor, currency)}
        </AppText>

        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            marginTop: 4,
          }}
        >
          <View>
            <AppText variant="caption" color={theme.colors.textMuted}>
              Avg / member
            </AppText>
            <AppText variant="bodyStrong">
              {formatMinor(perPersonAvgMinor, currency)}
            </AppText>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <AppText variant="caption" color={theme.colors.textMuted}>
              Confirmed settled
            </AppText>
            <AppText variant="bodyStrong">
              {formatMinor(balances.totals.settlements_confirmed_minor, currency)}
            </AppText>
          </View>
        </View>
      </Card>

      {!trip.is_read_only && isAdmin && unsplitEqualCount > 0 ? (
        <Card tone="warning" style={{ gap: theme.spacing.sm, marginBottom: theme.spacing.lg }}>
          <AppText variant="subheading">
            Added members missing from past equal splits
          </AppText>
          <AppText variant="small" color={theme.colors.textMuted}>
            {unsplitEqualCount} equal expense{unsplitEqualCount === 1 ? '' : 's'} can be
            split equally across all {activeMembersCount} active members.
          </AppText>
          <Button
            icon={Sparkles}
            label={`Split equally across all ${activeMembersCount} members`}
            size="sm"
            loading={splitEquallyMutation.isPending}
            onPress={() => splitEquallyMutation.mutate()}
          />
        </Card>
      ) : null}

      <SectionHeader
        title="Member shares"
        subtitle="Each member's share, paid total, and net balance"
      />
      <Card style={{ marginBottom: theme.spacing.xl }}>
        {members.map((member, index) => {
          const settled = Math.abs(member.net_minor) < 1;
          const positive = member.net_minor > 0;

          return (
            <View key={member.member_id}>
              {index > 0 ? <Divider /> : null}
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  navigation.navigate('MemberDetails', {
                    tripId,
                    memberId: member.member_id,
                  })
                }
                style={({ pressed }) => [
                  {
                    alignItems: 'center',
                    flexDirection: 'row',
                    gap: theme.spacing.md,
                    opacity: pressed ? 0.7 : 1,
                    paddingVertical: theme.spacing.sm,
                  },
                ]}
              >
                <Avatar
                  name={member.display_name}
                  size={40}
                  uri={member.avatar_url}
                />
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={{ alignItems: 'center', flexDirection: 'row', gap: 6 }}>
                    <AppText variant="bodyStrong" numberOfLines={1}>
                      {member.display_name}
                    </AppText>
                    {member.is_placeholder ? (
                      <Badge label="Guest" tone="neutral" />
                    ) : null}
                  </View>
                  <AppText variant="small" color={theme.colors.textMuted}>
                    Share {formatMinor(member.total_consumption_minor, currency)} · Paid{' '}
                    {formatMinor(member.paid_minor, currency)}
                  </AppText>
                </View>
                <Badge
                  label={
                    settled
                      ? 'Settled'
                      : positive
                        ? `Gets ${formatMinor(member.net_minor, currency)}`
                        : `Owes ${formatMinor(-member.net_minor, currency)}`
                  }
                  tone={settled ? 'neutral' : positive ? 'success' : 'danger'}
                />
              </Pressable>
            </View>
          );
        })}
      </Card>

      <SectionHeader
        title="Who pays whom"
        subtitle={
          suggestions.length > 0
            ? `${suggestions.length} transfer${suggestions.length === 1 ? '' : 's'} to settle up`
            : 'No pending transfers'
        }
      />
      {suggestions.length === 0 ? (
        <Card tone="success" style={{ marginBottom: theme.spacing.xl }}>
          <View
            style={{
              alignItems: 'center',
              flexDirection: 'row',
              gap: theme.spacing.sm,
            }}
          >
            <CheckCircle2 color={theme.colors.success} size={20} />
            <AppText variant="subheading" color={theme.colors.success}>
              Everyone is settled up
            </AppText>
          </View>
        </Card>
      ) : (
        <View style={{ gap: theme.spacing.sm, marginBottom: theme.spacing.xl }}>
          {suggestions.map((item, idx) => (
            <Card
              key={`${item.from_member_id}-${item.to_member_id}-${idx}`}
              style={{ gap: theme.spacing.sm }}
            >
              <View
                style={{
                  alignItems: 'center',
                  flexDirection: 'row',
                  gap: theme.spacing.sm,
                }}
              >
                <AppText variant="bodyStrong" numberOfLines={1} style={{ flexShrink: 1 }}>
                  {item.from?.display_name ?? 'Member'}
                </AppText>
                <ArrowRight color={theme.colors.textSubtle} size={16} />
                <AppText variant="bodyStrong" numberOfLines={1} style={{ flex: 1 }}>
                  {item.to?.display_name ?? 'Member'}
                </AppText>
                <AppText variant="bodyStrong" color={theme.colors.primary}>
                  {formatMinor(item.amount_minor, currency)}
                </AppText>
              </View>
              {!trip.is_read_only ? (
                <Button
                  icon={HandCoins}
                  label="Settle payment"
                  size="sm"
                  variant="soft"
                  onPress={() =>
                    navigation.navigate('SettleUp', {
                      tripId,
                      fromMemberId: item.from_member_id,
                      toMemberId: item.to_member_id,
                      amountMinor: item.amount_minor,
                    })
                  }
                />
              ) : null}
            </Card>
          ))}
        </View>
      )}

      <View style={{ gap: theme.spacing.sm, marginBottom: theme.spacing.xl }}>
        <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
          <Button
            icon={MessageCircle}
            label="WhatsApp"
            variant="soft"
            onPress={() => shareSummary(true)}
            style={{ flex: 1 }}
          />
          <Button
            icon={Share2}
            label="Share summary"
            onPress={() => shareSummary(false)}
            style={{ flex: 1 }}
          />
        </View>

        {!trip.is_read_only && isAdmin ? (
          <Button
            icon={Lock}
            label="End trip"
            variant="outline"
            loading={closeMutation.isPending}
            onPress={() =>
              Alert.alert(
                'End trip?',
                'This marks the trip as completed and locks new edits. You can reopen it anytime.',
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'End trip',
                    onPress: () => closeMutation.mutate(),
                  },
                ],
              )
            }
            fullWidth
          />
        ) : trip.closed_at && isOwner && !trip.archived_at ? (
          <Button
            icon={LockOpen}
            label="Reopen trip"
            variant="outline"
            loading={reopenMutation.isPending}
            onPress={() => reopenMutation.mutate()}
            fullWidth
          />
        ) : null}
      </View>
    </Screen>
  );
}
