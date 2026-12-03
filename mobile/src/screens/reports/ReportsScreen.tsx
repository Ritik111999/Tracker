import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Lock,
  LockOpen,
  MessageCircle,
  Share2,
  Trophy,
} from 'lucide-react-native';
import React, { useState } from 'react';
import { Linking, Share, View } from 'react-native';
import RNFS from 'react-native-fs';
import RNShare from 'react-native-share';
import Svg, { Circle, Rect } from 'react-native-svg';

import { authHeaders } from '../../api/client';
import { api } from '../../api/endpoints';
import { queryKeys } from '../../api/queryKeys';
import {
  AppText,
  Badge,
  Button,
  Card,
  Divider,
  ErrorState,
  IconButton,
  LoadingView,
  ProgressBar,
  Screen,
  SectionHeader,
} from '../../components/ui';
import { formatDisplayDate } from '../../lib/date';
import { errorMessage } from '../../lib/format';
import { formatMinor } from '../../lib/money';
import {
  closeTripWithSplit,
  invalidateTripSummaryQueries,
} from '../../lib/trips';
import { useOfflineQueue } from '../../providers/OfflineQueueProvider';
import { useToast } from '../../providers/ToastProvider';
import { useTrips } from '../../providers/TripProvider';
import { useTheme } from '../../theme/ThemeProvider';
import type { AppScreenProps } from '../../navigation/types';

export function ReportsScreen({
  navigation,
  route,
}: AppScreenProps<'Reports'>) {
  const theme = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { tripId, endTrip } = route.params;
  const { trips } = useTrips();
  const { pendingItems } = useOfflineQueue();
  const trip = trips.find(t => t.id === tripId);

  const [exporting, setExporting] = useState<'csv' | 'pdf' | null>(null);

  const summaryQuery = useQuery({
    queryKey: queryKeys.reports.summary(tripId),
    queryFn: () => api.reports.summary(tripId),
  });

  const dailyQuery = useQuery({
    queryKey: queryKeys.reports.daily(tripId),
    queryFn: () => api.reports.daily(tripId),
  });

  const membersQuery = useQuery({
    queryKey: queryKeys.reports.members(tripId),
    queryFn: () => api.reports.members(tripId),
  });

  const depositsQuery = useQuery({
    queryKey: ['deposits', tripId],
    queryFn: () => api.deposits.list(tripId, { per_page: 50 }),
    enabled: Boolean(endTrip) || trip?.effective_status === 'completed',
  });

  const settlementsQuery = useQuery({
    queryKey: queryKeys.settlements(tripId, { status: 'pending' }),
    queryFn: () => api.settlements.list(tripId, { status: 'pending' }),
    enabled: Boolean(endTrip) || trip?.effective_status === 'completed',
  });

  const closeMutation = useMutation({
    mutationFn: () => closeTripWithSplit(tripId),
    onSuccess: () => {
      invalidateTripSummaryQueries(queryClient, tripId);
      toast.show('Trip marked completed', 'success');
      navigation.replace('ViewShare', { tripId });
    },
    onError: err => toast.show(errorMessage(err), 'error'),
  });

  const reopenMutation = useMutation({
    mutationFn: () => api.trips.reopen(tripId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.trips.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.trips.detail(tripId) });
      toast.show('Trip reopened', 'success');
    },
    onError: err => toast.show(errorMessage(err), 'error'),
  });

  const downloadAndShare = async (kind: 'csv' | 'pdf') => {
    setExporting(kind);
    try {
      const url =
        kind === 'csv'
          ? api.reports.exportCsvUrl(tripId)
          : api.reports.exportPdfUrl(tripId);
      const ext = kind === 'csv' ? 'csv' : 'pdf';
      const target = `${RNFS.CachesDirectoryPath}/goasplit-trip-${tripId}.${ext}`;
      const res = await RNFS.downloadFile({
        fromUrl: url,
        toFile: target,
        headers: authHeaders(),
      }).promise;
      if (res.statusCode >= 400) {
        throw new Error(`Export failed (${res.statusCode})`);
      }
      await RNShare.open({
        url: `file://${target}`,
        type: kind === 'csv' ? 'text/csv' : 'application/pdf',
        filename: `GoaSplit-${trip?.name ?? tripId}.${ext}`,
      });
    } catch (error) {
      if (
        error &&
        typeof error === 'object' &&
        /dismiss|cancel/i.test(String((error as { message?: string }).message))
      ) {
        return;
      }
      toast.show(errorMessage(error), 'error');
    } finally {
      setExporting(null);
    }
  };

  const shareTextSummary = async (viaWhatsApp: boolean) => {
    const s = summaryQuery.data;
    if (!s) return;
    const lines = [
      `*${trip?.name ?? 'GoaSplit'} Summary* (${s.currency})`,
      `Total Group Spend: ${formatMinor(s.net_spend_minor, s.currency)}`,
      `Expenses: ${s.expense_count} · Avg/day: ${formatMinor(
        s.average_per_day_minor,
        s.currency,
      )}`,
      '',
      '*Settlements Needed:*',
      ...(s.balances.suggestions.length > 0
        ? s.balances.suggestions.map(
            sg =>
              `• ${sg.from?.display_name ?? 'Member'} → ${
                sg.to?.display_name ?? 'Member'
              }: ${formatMinor(sg.amount_minor, s.currency)}`,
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

  if (summaryQuery.isPending) {
    return <LoadingView message="Preparing analytics & report..." />;
  }

  if (summaryQuery.isError || !summaryQuery.data) {
    return (
      <Screen>
        <ErrorState
          error={summaryQuery.error}
          onRetry={() => summaryQuery.refetch()}
        />
      </Screen>
    );
  }

  const summary = summaryQuery.data;
  const currency = summary.currency;
  const days = dailyQuery.data?.days ?? [];
  const members = membersQuery.data?.members ?? [];

  // Fun stats
  const topPayer = [...summary.balances.members].sort(
    (a, b) => b.paid_minor - a.paid_minor,
  )[0];
  const topCategory = summary.by_category[0];
  const peakDay = [...days].sort((a, b) => b.spend_minor - a.spend_minor)[0];

  // End trip checklist
  const unsyncedCount = pendingItems.filter(i => i.tripId === tripId).length;
  const heldDepositsCount = (depositsQuery.data?.data ?? []).filter(
    d => d.held_amount_minor > 0,
  ).length;
  const pendingSettlementsCount = settlementsQuery.data?.data.length ?? 0;
  const outstandingCount = summary.balances.suggestions.length;

  // Daily bar chart scale
  const maxDaySpend = Math.max(1, ...days.map(d => d.spend_minor));
  const chartDays = days.slice(-10);

  // Donut chart segments
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  let runningOffset = 0;

  return (
    <Screen
      scroll
      refreshing={summaryQuery.isRefetching}
      onRefresh={() => {
        summaryQuery.refetch().catch(() => undefined);
        dailyQuery.refetch().catch(() => undefined);
        membersQuery.refetch().catch(() => undefined);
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
          <AppText variant="title">
            {endTrip ? 'End trip summary' : 'Analytics & reports'}
          </AppText>
          <AppText variant="small" color={theme.colors.textMuted}>
            {trip?.name ?? 'Trip'} · {summary.days} days ·{' '}
            {summary.active_members} travellers
          </AppText>
        </View>
      </View>

      {endTrip || trip?.effective_status === 'completed' ? (
        <Card
          tone={outstandingCount === 0 ? 'success' : 'warning'}
          style={{ gap: theme.spacing.sm, marginBottom: theme.spacing.xl }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {outstandingCount === 0 ? (
              <CheckCircle2 color={theme.colors.success} size={18} />
            ) : (
              <AlertTriangle color={theme.colors.warning} size={18} />
            )}
            <AppText variant="subheading">Trip completion checklist</AppText>
          </View>
          <AppText variant="small" color={theme.colors.textMuted}>
            • Unsynced offline items: {unsyncedCount}
            {'\n'}• Pending settlement confirmations: {pendingSettlementsCount}
            {'\n'}• Unreturned security deposits: {heldDepositsCount}
            {'\n'}• Outstanding member transfers: {outstandingCount}
          </AppText>
          {trip?.effective_status === 'completed' ? (
            <Button
              icon={LockOpen}
              label="Reopen trip"
              size="sm"
              variant="outline"
              loading={reopenMutation.isPending}
              onPress={() => reopenMutation.mutate()}
              style={{ alignSelf: 'flex-start' }}
            />
          ) : (
            <Button
              icon={Lock}
              label="Complete & close trip"
              size="sm"
              loading={closeMutation.isPending}
              onPress={() => closeMutation.mutate()}
              style={{ alignSelf: 'flex-start' }}
            />
          )}
        </Card>
      ) : null}

      {/* Export buttons */}
      <View
        style={{
          flexDirection: 'row',
          gap: theme.spacing.xs,
          marginBottom: theme.spacing.xl,
        }}
      >
        <Button
          icon={FileSpreadsheet}
          label="CSV"
          size="sm"
          variant="outline"
          loading={exporting === 'csv'}
          onPress={() => downloadAndShare('csv')}
          style={{ flex: 1 }}
        />
        <Button
          icon={FileText}
          label="PDF"
          size="sm"
          variant="outline"
          loading={exporting === 'pdf'}
          onPress={() => downloadAndShare('pdf')}
          style={{ flex: 1 }}
        />
        <Button
          icon={MessageCircle}
          label="WhatsApp"
          size="sm"
          variant="soft"
          onPress={() => shareTextSummary(true)}
          style={{ flex: 1 }}
        />
        <Button
          icon={Share2}
          label="Share"
          size="sm"
          onPress={() => shareTextSummary(false)}
          style={{ flex: 1 }}
        />
      </View>

      {/* KPIs */}
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: theme.spacing.sm,
          marginBottom: theme.spacing.xl,
        }}
      >
        {[
          {
            label: 'Net group spend',
            value: formatMinor(summary.net_spend_minor, currency),
          },
          {
            label: 'My personal spend',
            value: formatMinor(summary.personal_spend_minor, currency),
          },
          {
            label: 'Average / day',
            value: formatMinor(summary.average_per_day_minor, currency),
          },
          {
            label: 'Average / person',
            value: formatMinor(summary.average_per_member_minor, currency),
          },
        ].map(k => (
          <Card key={k.label} style={{ width: '48.5%', gap: 2 }}>
            <AppText variant="caption" color={theme.colors.textMuted}>
              {k.label}
            </AppText>
            <AppText variant="subheading">{k.value}</AppText>
          </Card>
        ))}
      </View>

      {/* Category Donut & Breakdown */}
      {summary.by_category.length > 0 ? (
        <>
          <SectionHeader title="Spending by category" />
          <Card style={{ gap: theme.spacing.md, marginBottom: theme.spacing.xl }}>
            <View style={{ alignItems: 'center' }}>
              <Svg width={120} height={120} viewBox="0 0 120 120">
                {summary.by_category.map((cat, idx) => {
                  const pct = Math.max(0, cat.percent) / 100;
                  const segLen = circumference * pct;
                  const dashArray = `${segLen} ${circumference - segLen}`;
                  const offset = -runningOffset;
                  runningOffset += segLen;
                  return (
                    <Circle
                      key={`${cat.category_id ?? idx}`}
                      cx={60}
                      cy={60}
                      r={radius}
                      fill="transparent"
                      stroke={cat.color || theme.colors.primary}
                      strokeWidth={18}
                      strokeDasharray={dashArray}
                      strokeDashoffset={offset}
                      transform="rotate(-90 60 60)"
                    />
                  );
                })}
              </Svg>
            </View>
            {summary.by_category.map(cat => (
              <View key={String(cat.category_id)} style={{ gap: 4 }}>
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                  }}
                >
                  <AppText variant="smallStrong">{cat.name}</AppText>
                  <AppText variant="small">
                    {formatMinor(cat.net_minor, currency)} (
                    {Math.round(cat.percent)}%)
                  </AppText>
                </View>
                <ProgressBar
                  percent={cat.percent}
                  color={cat.color || theme.colors.primary}
                />
              </View>
            ))}
          </Card>
        </>
      ) : null}

      {/* Daily spending chart */}
      {chartDays.length > 0 ? (
        <>
          <SectionHeader title="Daily spending" subtitle="Last 10 active days" />
          <Card style={{ gap: theme.spacing.sm, marginBottom: theme.spacing.xl }}>
            <Svg
              width="100%"
              height={120}
              viewBox={`0 0 ${chartDays.length * 32} 110`}
            >
              {chartDays.map((day, idx) => {
                const barH = Math.max(
                  4,
                  Math.round((day.spend_minor / maxDaySpend) * 85),
                );
                return (
                  <Rect
                    key={day.date}
                    x={idx * 32 + 6}
                    y={95 - barH}
                    width={20}
                    height={barH}
                    rx={4}
                    fill={
                      day.over_budget
                        ? theme.colors.danger
                        : theme.colors.primary
                    }
                  />
                );
              })}
            </Svg>
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
              }}
            >
              <AppText variant="caption" color={theme.colors.textMuted}>
                {formatDisplayDate(chartDays[0].date)}
              </AppText>
              <AppText variant="caption" color={theme.colors.textMuted}>
                {formatDisplayDate(chartDays[chartDays.length - 1].date)}
              </AppText>
            </View>
          </Card>
        </>
      ) : null}

      {/* Member cost & contribution */}
      {members.length > 0 ? (
        <>
          <SectionHeader title="Member breakdown" />
          <Card style={{ marginBottom: theme.spacing.xl }}>
            {members.map((m, idx) => (
              <View key={m.member_id}>
                {idx > 0 ? <Divider /> : null}
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    paddingVertical: theme.spacing.xs,
                  }}
                >
                  <View>
                    <AppText variant="bodyStrong">{m.display_name}</AppText>
                    <AppText variant="caption" color={theme.colors.textMuted}>
                      Paid {formatMinor(m.paid_minor, currency)} · Shared cost{' '}
                      {formatMinor(m.total_consumption_minor, currency)}
                    </AppText>
                  </View>
                  <Badge
                    label={formatMinor(m.net_minor, currency)}
                    tone={
                      m.net_minor > 0
                        ? 'success'
                        : m.net_minor < 0
                          ? 'danger'
                          : 'neutral'
                    }
                  />
                </View>
              </View>
            ))}
          </Card>
        </>
      ) : null}

      {/* Fun trip highlights */}
      <SectionHeader title="Trip highlights" />
      <Card style={{ gap: theme.spacing.sm, marginBottom: theme.spacing.xl }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Trophy color={theme.colors.secondary} size={18} />
          <AppText variant="bodyStrong">Stats at a glance</AppText>
        </View>
        {summary.largest_expense ? (
          <AppText variant="small" color={theme.colors.textMuted}>
            Largest expense: {summary.largest_expense.title} (
            {formatMinor(summary.largest_expense.base_amount_minor, currency)})
          </AppText>
        ) : null}
        {topPayer && topPayer.paid_minor > 0 ? (
          <AppText variant="small" color={theme.colors.textMuted}>
            Most generous payer: {topPayer.display_name} (
            {formatMinor(topPayer.paid_minor, currency)} paid)
          </AppText>
        ) : null}
        {topCategory ? (
          <AppText variant="small" color={theme.colors.textMuted}>
            Top category: {topCategory.name} ({topCategory.count} expenses)
          </AppText>
        ) : null}
        {peakDay && peakDay.spend_minor > 0 ? (
          <AppText variant="small" color={theme.colors.textMuted}>
            Peak day: {formatDisplayDate(peakDay.date)} (
            {formatMinor(peakDay.spend_minor, currency)})
          </AppText>
        ) : null}
        <View style={{ flexDirection: 'row', gap: theme.spacing.xs, marginTop: 4 }}>
          <Button
            icon={Download}
            label="Export PDF Report"
            size="sm"
            variant="soft"
            loading={exporting === 'pdf'}
            onPress={() => downloadAndShare('pdf')}
          />
        </View>
      </Card>
    </Screen>
  );
}
