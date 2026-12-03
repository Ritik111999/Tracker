import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Archive,
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  Coins,
  FolderKanban,
  History,
  Lock,
  LockOpen,
  MapPin,
  Pencil,
  Repeat,
  Scale,
  ShieldAlert,
  Tags,
  Trash2,
  UsersRound,
  Wallet,
} from 'lucide-react-native';
import React from 'react';
import { Alert, View } from 'react-native';

import { api } from '../../api/endpoints';
import { queryKeys } from '../../api/queryKeys';
import {
  AppText,
  Badge,
  Card,
  Divider,
  ErrorState,
  IconButton,
  ListRow,
  LoadingView,
  Screen,
  SectionHeader,
} from '../../components/ui';
import { formatDateRange } from '../../lib/date';
import { errorMessage } from '../../lib/format';
import {
  closeTripWithSplit,
  invalidateTripSummaryQueries,
} from '../../lib/trips';
import { useToast } from '../../providers/ToastProvider';
import { useTheme } from '../../theme/ThemeProvider';
import type { AppScreenProps } from '../../navigation/types';

export function TripSettingsScreen({
  navigation,
  route,
}: AppScreenProps<'TripSettings'>) {
  const theme = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { tripId } = route.params;

  const tripQuery = useQuery({
    queryKey: queryKeys.trips.detail(tripId),
    queryFn: () => api.trips.get(tripId),
  });

  const trip = tripQuery.data;
  const isOwner = trip?.my_role === 'owner';
  const isAdmin = isOwner || trip?.my_role === 'admin';

  const invalidate = () => invalidateTripSummaryQueries(queryClient, tripId);

  const closeMutation = useMutation({
    mutationFn: () => closeTripWithSplit(tripId),
    onSuccess: () => {
      invalidate();
      toast.show('Trip marked completed', 'success');
      navigation.navigate('ViewShare', { tripId });
    },
    onError: error => toast.show(errorMessage(error), 'error'),
  });

  const reopenMutation = useMutation({
    mutationFn: () => api.trips.reopen(tripId),
    onSuccess: () => {
      invalidate();
      toast.show('Trip reopened', 'success');
    },
    onError: error => toast.show(errorMessage(error), 'error'),
  });

  const archiveMutation = useMutation({
    mutationFn: () => api.trips.archive(tripId),
    onSuccess: () => {
      invalidate();
      toast.show('Trip archived', 'success');
    },
    onError: error => toast.show(errorMessage(error), 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: () => api.trips.remove(tripId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.trips.all });
      toast.show('Trip deleted', 'success');
      navigation.navigate('MainTabs', { screen: 'Home' });
    },
    onError: error => toast.show(errorMessage(error), 'error'),
  });

  if (tripQuery.isPending) {
    return <LoadingView message="Loading trip settings..." />;
  }

  if (tripQuery.isError || !trip) {
    return (
      <Screen>
        <ErrorState
          error={tripQuery.error}
          onRetry={() => tripQuery.refetch()}
        />
      </Screen>
    );
  }

  return (
    <Screen scroll>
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
            Trip settings
          </AppText>
          <AppText variant="small" color={theme.colors.textMuted}>
            {trip.name} · {formatDateRange(trip.start_date, trip.end_date)}
          </AppText>
        </View>
        <Badge
          label={trip.effective_status}
          tone={trip.effective_status === 'active' ? 'success' : 'info'}
        />
      </View>

      <SectionHeader title="Trip modules" />
      <Card style={{ marginBottom: theme.spacing.xl }}>
        <ListRow
          leading={<UsersRound color={theme.colors.primary} size={19} />}
          title="Members & invitations"
          subtitle="Invite friends, claim guests, manage roles"
          onPress={() => navigation.navigate('TripMembers', { tripId })}
        />
        <Divider verticalSpace={theme.spacing.xs} />
        <ListRow
          leading={<FolderKanban color={theme.colors.secondary} size={19} />}
          title="Budgets"
          subtitle="Trip, category, daily & personal budgets"
          onPress={() => navigation.navigate('Budgets', { tripId })}
        />
        <Divider verticalSpace={theme.spacing.xs} />
        <ListRow
          leading={<Wallet color={theme.colors.info} size={19} />}
          title="Shared trip fund"
          subtitle="Pool contributions, withdrawals & refunds"
          onPress={() => navigation.navigate('Fund', { tripId })}
        />
        <Divider verticalSpace={theme.spacing.xs} />
        <ListRow
          leading={<ShieldAlert color={theme.colors.warning} size={19} />}
          title="Deposits & returns"
          subtitle="Security deposits, returns & forfeitures"
          onPress={() => navigation.navigate('Deposits', { tripId })}
        />
        <Divider verticalSpace={theme.spacing.xs} />
        <ListRow
          leading={<Coins color={theme.colors.success} size={19} />}
          title="Personal expenses"
          subtitle="Private expenses excluded from group debt"
          onPress={() => navigation.navigate('PersonalExpenses', { tripId })}
        />
        <Divider verticalSpace={theme.spacing.xs} />
        <ListRow
          leading={<MapPin color={theme.colors.info} size={19} />}
          title="Offline map & regions"
          subtitle="Download street tiles & explore expense pins offline"
          onPress={() => navigation.navigate('OfflineMap', { tripId })}
        />
        <Divider verticalSpace={theme.spacing.xs} />
        <ListRow
          leading={<Scale color={theme.colors.primary} size={19} />}
          title="View everyone's share"
          subtitle="Per-member spend, shares & who pays whom"
          onPress={() => navigation.navigate('ViewShare', { tripId })}
        />
        <Divider verticalSpace={theme.spacing.xs} />
        <ListRow
          leading={<BarChart3 color={theme.colors.primary} size={19} />}
          title="Analytics & reports"
          subtitle="Charts, CSV/PDF export & final summary"
          onPress={() => navigation.navigate('Reports', { tripId })}
        />
        <Divider verticalSpace={theme.spacing.xs} />
        <ListRow
          leading={<History color={theme.colors.textMuted} size={19} />}
          title="Activity timeline"
          subtitle="Audit history of trip actions"
          onPress={() => navigation.navigate('Activity', { tripId })}
        />
      </Card>

      <SectionHeader title="Automation & organization" />
      <Card style={{ marginBottom: theme.spacing.xl }}>
        <ListRow
          leading={<Tags color={theme.colors.primary} size={19} />}
          title="Categories"
          subtitle="Default & custom expense categories"
          onPress={() => navigation.navigate('Categories', { tripId })}
        />
        <Divider verticalSpace={theme.spacing.xs} />
        <ListRow
          leading={<Repeat color={theme.colors.info} size={19} />}
          title="Recurring expenses"
          subtitle="Daily, weekly or scheduled bills"
          onPress={() => navigation.navigate('RecurringExpenses', { tripId })}
        />
        <Divider verticalSpace={theme.spacing.xs} />
        <ListRow
          leading={<CheckCircle2 color={theme.colors.secondary} size={19} />}
          title="Templates & saved splits"
          subtitle="Quick templates and member split presets"
          onPress={() => navigation.navigate('Templates', { tripId })}
        />
      </Card>

      {isAdmin ? (
        <>
          <SectionHeader title="Lifecycle & admin" />
          <Card style={{ marginBottom: theme.spacing.xl }}>
            {!trip.is_read_only ? (
              <>
                <ListRow
                  leading={<Pencil color={theme.colors.primary} size={19} />}
                  title="Edit trip details"
                  subtitle="Name, destination, dates, budgets & duplicate"
                  onPress={() => navigation.navigate('EditTrip', { tripId })}
                />
                <Divider verticalSpace={theme.spacing.xs} />
                <ListRow
                  leading={<Lock color={theme.colors.warning} size={19} />}
                  title="End / close trip"
                  subtitle="Review unresolved items and finalize trip"
                  onPress={() =>
                    Alert.alert(
                      'End & close trip?',
                      'Would you like to review the final summary first or close immediately?',
                      [
                        { text: 'Cancel', style: 'cancel' },
                        {
                          text: 'Review summary',
                          onPress: () =>
                            navigation.navigate('Reports', {
                              tripId,
                              endTrip: true,
                            }),
                        },
                        {
                          text: 'Close now',
                          onPress: () => closeMutation.mutate(),
                        },
                      ],
                    )
                  }
                />
              </>
            ) : isOwner ? (
              <ListRow
                leading={<LockOpen color={theme.colors.success} size={19} />}
                title="Reopen / restore trip"
                subtitle="Unlock trip for new expenses and edits"
                onPress={() => reopenMutation.mutate()}
              />
            ) : null}

            {isOwner && !trip.archived_at ? (
              <>
                <Divider verticalSpace={theme.spacing.xs} />
                <ListRow
                  leading={<Archive color={theme.colors.textMuted} size={19} />}
                  title="Archive trip"
                  subtitle="Move out of active trips list (read-only)"
                  onPress={() =>
                    Alert.alert(
                      'Archive trip?',
                      'You can restore it anytime from Archived trips.',
                      [
                        { text: 'Cancel', style: 'cancel' },
                        {
                          text: 'Archive',
                          onPress: () => archiveMutation.mutate(),
                        },
                      ],
                    )
                  }
                />
              </>
            ) : null}

            {isOwner ? (
              <>
                <Divider verticalSpace={theme.spacing.xs} />
                <ListRow
                  leading={<Trash2 color={theme.colors.danger} size={19} />}
                  title="Delete trip"
                  subtitle="Permanently delete this trip"
                  destructive
                  onPress={() =>
                    Alert.alert(
                      'Delete trip permanently?',
                      'This action cannot be undone. All trip expenses, balances, and receipts will be removed.',
                      [
                        { text: 'Cancel', style: 'cancel' },
                        {
                          text: 'Delete trip',
                          style: 'destructive',
                          onPress: () => deleteMutation.mutate(),
                        },
                      ],
                    )
                  }
                />
              </>
            ) : null}
          </Card>
        </>
      ) : null}
    </Screen>
  );
}
