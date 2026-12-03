import { useNavigation } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  Bell,
  CalendarDays,
  Camera,
  ChevronDown,
  Coins,
  FolderKanban,
  HandCoins,
  History,
  Image as ImageIcon,
  MapPin,
  Plus,
  Scale,
  Settings,
  UsersRound,
  Wallet,
} from 'lucide-react-native';
import React from 'react';
import { Pressable, View } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';

import { api } from '../../api/endpoints';
import { queryKeys } from '../../api/queryKeys';
import type { TripStatus } from '../../api/types';
import { ExpenseRow } from '../../components/expenses/ExpenseRow';
import {
  AppText,
  Avatar,
  Badge,
  Button,
  Card,
  Divider,
  EmptyState,
  ErrorState,
  IconButton,
  LoadingView,
  Screen,
  SectionHeader,
  Skeleton,
} from '../../components/ui';
import { formatDateRange } from '../../lib/date';
import { formatMinor } from '../../lib/money';
import { useAuth } from '../../providers/AuthProvider';
import { useOfflineQueue } from '../../providers/OfflineQueueProvider';
import { useTrips } from '../../providers/TripProvider';
import { useTheme } from '../../theme/ThemeProvider';
import type {
  MainTabParamList,
  TabScreenNavigationProp,
} from '../../navigation/types';

const STATUS_TONE: Record<
  TripStatus,
  'success' | 'info' | 'neutral' | 'warning'
> = {
  active: 'success',
  upcoming: 'info',
  completed: 'neutral',
  archived: 'warning',
};

function statusLabel(status: TripStatus): string {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) {
    return 'Good morning';
  }
  if (hour < 17) {
    return 'Good afternoon';
  }
  return 'Good evening';
}

export function HomeScreen() {
  const theme = useTheme();
  const navigation = useNavigation<TabScreenNavigationProp<'Home'>>();
  const { user } = useAuth();
  const { pendingCount } = useOfflineQueue();
  const {
    activeTrip,
    isLoading: tripsLoading,
    isRefreshing: tripsRefreshing,
    refresh: refreshTrips,
  } = useTrips();
  const tripId = activeTrip?.id ?? null;

  const dashboardQuery = useQuery({
    queryKey: queryKeys.dashboard(tripId ?? 0),
    queryFn: () => api.trips.dashboard(tripId as number),
    enabled: tripId !== null,
  });

  const unreadQuery = useQuery({
    queryKey: queryKeys.unreadNotifications,
    queryFn: () => api.notifications.unreadCount(),
  });
  const unreadCount = unreadQuery.data?.unread_count ?? 0;

  const openTab = (tab: keyof MainTabParamList) => {
    navigation.navigate(tab);
  };

  const firstName = user?.name?.split(' ')[0] ?? 'traveller';
  const dashboard = dashboardQuery.data;
  const refreshing = tripsRefreshing || dashboardQuery.isRefetching;

  const onRefresh = () => {
    Promise.allSettled([
      refreshTrips(),
      tripId ? dashboardQuery.refetch() : Promise.resolve(),
      unreadQuery.refetch(),
    ]).catch(() => undefined);
  };

  if (tripsLoading) {
    return <LoadingView message="Loading your trips..." />;
  }

  return (
    <Screen scroll topInset bottomInset={false} refreshing={refreshing} onRefresh={onRefresh}>
      <View
        style={{
          alignItems: 'center',
          flexDirection: 'row',
          justifyContent: 'space-between',
          marginBottom: theme.spacing.lg,
        }}
      >
        <View style={{ flex: 1 }}>
          <AppText variant="small" color={theme.colors.textMuted}>
            {greeting()},
          </AppText>
          <AppText variant="title" numberOfLines={1}>
            {firstName}
          </AppText>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
          <View style={{ position: 'relative' }}>
            <IconButton
              accessibilityLabel="Notifications"
              icon={Bell}
              onPress={() => navigation.navigate('Notifications')}
              variant="surface"
            />
            {unreadCount > 0 ? (
              <View
                pointerEvents="none"
                style={{
                  backgroundColor: theme.colors.secondary,
                  borderRadius: 999,
                  minWidth: 18,
                  height: 18,
                  paddingHorizontal: 4,
                  alignItems: 'center',
                  justifyContent: 'center',
                  position: 'absolute',
                  right: -2,
                  top: -2,
                }}
              >
                <AppText variant="caption" color="#FFFFFF">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </AppText>
              </View>
            ) : null}
          </View>
          <Pressable
            accessibilityLabel="Open profile"
            accessibilityRole="button"
            onPress={() => openTab('Profile')}
          >
            <Avatar name={user?.name} size={42} uri={user?.avatar_url} />
          </Pressable>
        </View>
      </View>

      {pendingCount > 0 ? (
        <Card
          tone="warning"
          onPress={() => navigation.navigate('PendingSync')}
          style={{ marginBottom: theme.spacing.md }}
        >
          <AppText variant="smallStrong" color={theme.colors.warning}>
            {pendingCount} pending offline{' '}
            {pendingCount === 1 ? 'change' : 'changes'} — tap to view sync queue
          </AppText>
        </Card>
      ) : null}

      {!activeTrip ? (
        <Card style={{ marginTop: theme.spacing.sm, gap: theme.spacing.sm }}>
          <EmptyState
            compact
            icon={MapPin}
            title="Plan your first trip"
            description="Create a trip, invite your people and let GoaSplit handle the money math."
            actionLabel="Create a trip"
            onAction={() => navigation.navigate('CreateTrip')}
          />
          <Button
            label="Join with invite code"
            variant="outline"
            onPress={() => navigation.navigate('JoinTrip')}
            fullWidth
          />
        </Card>
      ) : (
        <>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: theme.spacing.xs,
              marginBottom: theme.spacing.lg,
            }}
          >
            <Pressable
              accessibilityLabel="Switch trip"
              accessibilityRole="button"
              onPress={() => navigation.navigate('TripPicker')}
              style={({ pressed }) => [
                {
                  flex: 1,
                  alignItems: 'center',
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.border,
                  borderRadius: theme.radii.lg,
                  borderWidth: 1,
                  flexDirection: 'row',
                  gap: theme.spacing.md,
                  opacity: pressed ? 0.8 : 1,
                  padding: theme.spacing.md,
                },
              ]}
            >
              <View
                style={{
                  alignItems: 'center',
                  backgroundColor: theme.colors.primarySoft,
                  borderRadius: theme.radii.sm,
                  height: 40,
                  justifyContent: 'center',
                  width: 40,
                }}
              >
                <MapPin color={theme.colors.primary} size={20} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="bodyStrong" numberOfLines={1}>
                  {activeTrip.name}
                </AppText>
                <AppText
                  variant="small"
                  color={theme.colors.textMuted}
                  numberOfLines={1}
                >
                  {activeTrip.destination} ·{' '}
                  {formatDateRange(activeTrip.start_date, activeTrip.end_date)}
                </AppText>
              </View>
              <Badge
                label={statusLabel(activeTrip.effective_status)}
                tone={STATUS_TONE[activeTrip.effective_status]}
              />
              <ChevronDown color={theme.colors.textSubtle} size={18} />
            </Pressable>
            <IconButton
              accessibilityLabel="Trip settings"
              icon={Settings}
              variant="surface"
              onPress={() =>
                navigation.navigate('TripSettings', { tripId: activeTrip.id })
              }
            />
          </View>

          {dashboardQuery.isPending ? (
            <View style={{ gap: theme.spacing.md }}>
              <Skeleton height={190} radius={theme.radii.lg} />
              <View style={{ flexDirection: 'row', gap: theme.spacing.md }}>
                <Skeleton
                  height={92}
                  radius={theme.radii.md}
                  style={{ flex: 1 }}
                />
                <Skeleton
                  height={92}
                  radius={theme.radii.md}
                  style={{ flex: 1 }}
                />
              </View>
              <Skeleton height={180} radius={theme.radii.lg} />
            </View>
          ) : dashboardQuery.isError || !dashboard ? (
            <ErrorState
              error={dashboardQuery.error}
              onRetry={() => dashboardQuery.refetch()}
            />
          ) : (
            <>
              <LinearGradient
                colors={
                  theme.isDark
                    ? ['#10332E', '#0C2723']
                    : [theme.colors.primary, theme.colors.primaryPressed]
                }
                end={{ x: 1, y: 1 }}
                start={{ x: 0, y: 0 }}
                style={{
                  borderRadius: theme.radii.lg,
                  marginBottom: theme.spacing.md,
                  overflow: 'hidden',
                  padding: theme.spacing.lg,
                }}
              >
                <View
                  style={{
                    alignItems: 'center',
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                  }}
                >
                  <AppText
                    variant="smallStrong"
                    color="rgba(255,255,255,0.72)"
                  >
                    TOTAL TRIP SPEND
                  </AppText>
                  <Badge
                    label={`Day ${Math.max(1, Math.round(dashboard.trip.day_number))}/${Math.round(dashboard.trip.days)}`}
                    tone="neutral"
                  />
                </View>
                <AppText
                  variant="display"
                  color="#FFFFFF"
                  style={{ marginTop: 6 }}
                >
                  {formatMinor(
                    dashboard.totals.net_spend_minor,
                    activeTrip.currency,
                  )}
                </AppText>

                {dashboard.budget.group_budget_minor ? (
                  <View style={{ marginTop: theme.spacing.md }}>
                    <View
                      style={{
                        backgroundColor: 'rgba(255,255,255,0.22)',
                        borderRadius: 4,
                        height: 7,
                        overflow: 'hidden',
                      }}
                    >
                      <View
                        style={{
                          backgroundColor: '#FFD9A8',
                          borderRadius: 4,
                          height: 7,
                          width: `${Math.min(100, Math.max(2, dashboard.budget.group_percent))}%`,
                        }}
                      />
                    </View>
                    <AppText
                      variant="small"
                      color="rgba(255,255,255,0.78)"
                      style={{ marginTop: 7 }}
                    >
                      {formatMinor(
                        dashboard.budget.group_spent_minor,
                        activeTrip.currency,
                      )}{' '}
                      of{' '}
                      {formatMinor(
                        dashboard.budget.group_budget_minor,
                        activeTrip.currency,
                      )}{' '}
                      planned
                    </AppText>
                  </View>
                ) : (
                  <AppText
                    variant="small"
                    color="rgba(255,255,255,0.72)"
                    style={{ marginTop: theme.spacing.md }}
                  >
                    {dashboard.trip.members_count} travellers ·{' '}
                    {dashboard.trip.expenses_count} expenses
                  </AppText>
                )}

                <View
                  style={{
                    borderTopColor: 'rgba(255,255,255,0.16)',
                    borderTopWidth: 1,
                    flexDirection: 'row',
                    marginTop: theme.spacing.lg,
                    paddingTop: theme.spacing.md,
                  }}
                >
                  {[
                    {
                      label: 'You paid',
                      amount: dashboard.totals.my_paid_minor,
                    },
                    {
                      label: 'Your share',
                      amount: dashboard.totals.my_consumption_minor,
                    },
                    {
                      label: 'Left/day',
                      amount:
                        dashboard.budget.remaining_daily_allowance_minor,
                    },
                  ].map((item, index) => (
                    <View
                      key={item.label}
                      style={{
                        borderLeftColor: 'rgba(255,255,255,0.16)',
                        borderLeftWidth: index === 0 ? 0 : 1,
                        flex: 1,
                        minWidth: 0,
                        paddingLeft: index === 0 ? 0 : theme.spacing.md,
                      }}
                    >
                      <AppText
                        variant="caption"
                        color="rgba(255,255,255,0.65)"
                        numberOfLines={1}
                      >
                        {item.label}
                      </AppText>
                      <AppText
                        variant="bodyStrong"
                        color="#FFFFFF"
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.8}
                      >
                        {item.amount !== null
                          ? formatMinor(item.amount, activeTrip.currency)
                          : '—'}
                      </AppText>
                    </View>
                  ))}
                </View>
              </LinearGradient>

              {activeTrip.effective_status === 'completed' ? (
                <Card
                  tone="primary"
                  style={{
                    alignItems: 'center',
                    flexDirection: 'row',
                    gap: theme.spacing.md,
                    justifyContent: 'space-between',
                    marginBottom: theme.spacing.md,
                  }}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText variant="bodyStrong">Trip ended</AppText>
                    <AppText variant="small" color={theme.colors.textMuted}>
                      See everyone&apos;s share and who pays whom
                    </AppText>
                  </View>
                  <Button
                    icon={Scale}
                    label="View share"
                    size="sm"
                    onPress={() =>
                      navigation.navigate('ViewShare', {
                        tripId: activeTrip.id,
                      })
                    }
                  />
                </Card>
              ) : null}

              <View
                style={{
                  flexDirection: 'row',
                  gap: theme.spacing.md,
                  marginBottom: theme.spacing.md,
                }}
              >
                <Card
                  onPress={() => openTab('Balances')}
                  style={{ flex: 1, gap: 4 }}
                >
                  <View
                    style={{
                      alignItems: 'center',
                      flexDirection: 'row',
                      gap: 6,
                    }}
                  >
                    {dashboard.totals.my_net_minor >= 0 ? (
                      <ArrowDownLeft
                        color={theme.colors.success}
                        size={16}
                      />
                    ) : (
                      <ArrowUpRight color={theme.colors.danger} size={16} />
                    )}
                    <AppText variant="small" color={theme.colors.textMuted}>
                      {dashboard.totals.my_net_minor > 0
                        ? "You're owed"
                        : dashboard.totals.my_net_minor < 0
                          ? 'You owe'
                          : 'All settled'}
                    </AppText>
                  </View>
                  <AppText
                    variant="heading"
                    color={
                      dashboard.totals.my_net_minor > 0
                        ? theme.colors.success
                        : dashboard.totals.my_net_minor < 0
                          ? theme.colors.danger
                          : theme.colors.text
                    }
                  >
                    {formatMinor(
                      Math.abs(dashboard.totals.my_net_minor),
                      activeTrip.currency,
                    )}
                  </AppText>
                </Card>
                <Card
                  onPress={() =>
                    navigation.navigate('SettlementHistory', {
                      tripId: activeTrip.id,
                    })
                  }
                  style={{ flex: 1, gap: 4 }}
                >
                  <View
                    style={{
                      alignItems: 'center',
                      flexDirection: 'row',
                      gap: 6,
                    }}
                  >
                    <HandCoins color={theme.colors.secondary} size={16} />
                    <AppText variant="small" color={theme.colors.textMuted}>
                      Pending payments
                    </AppText>
                  </View>
                  <AppText variant="heading">
                    {dashboard.totals.pending_settlements}
                  </AppText>
                </Card>
              </View>

              {/* Quick actions grid */}
              <View
                style={{
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  rowGap: theme.spacing.sm,
                  marginBottom: theme.spacing.xl,
                }}
              >
                {[
                  {
                    label: 'Add bill',
                    icon: Plus,
                    color: theme.colors.primary,
                    background: theme.colors.primarySoft,
                    onPress: () =>
                      navigation.navigate('ExpenseForm', {
                        tripId: activeTrip.id,
                      }),
                  },
                  {
                    label: 'Receipts',
                    icon: Camera,
                    color: theme.colors.secondary,
                    background: theme.colors.secondarySoft,
                    onPress: () =>
                      navigation.navigate('ReceiptGallery', {
                        tripId: activeTrip.id,
                      }),
                  },
                  {
                    label: 'Settle up',
                    icon: HandCoins,
                    color: theme.colors.success,
                    background: theme.colors.successSoft,
                    onPress: () =>
                      navigation.navigate('SettleUp', {
                        tripId: activeTrip.id,
                      }),
                  },
                  {
                    label: 'Members',
                    icon: UsersRound,
                    color: theme.colors.info,
                    background: theme.colors.infoSoft,
                    onPress: () =>
                      navigation.navigate('TripMembers', {
                        tripId: activeTrip.id,
                      }),
                  },
                  {
                    label: 'Budgets',
                    icon: FolderKanban,
                    color: theme.colors.warning,
                    background: theme.colors.warningSoft,
                    onPress: () =>
                      navigation.navigate('Budgets', { tripId: activeTrip.id }),
                  },
                  {
                    label: 'Personal',
                    icon: Coins,
                    color: theme.colors.primary,
                    background: theme.colors.primarySoft,
                    onPress: () =>
                      navigation.navigate('PersonalExpenses', {
                        tripId: activeTrip.id,
                      }),
                  },
                  {
                    label: 'Trip fund',
                    icon: Wallet,
                    color: theme.colors.info,
                    background: theme.colors.infoSoft,
                    onPress: () =>
                      navigation.navigate('Fund', { tripId: activeTrip.id }),
                  },
                  {
                    label: 'Reports',
                    icon: BarChart3,
                    color: theme.colors.secondary,
                    background: theme.colors.secondarySoft,
                    onPress: () =>
                      navigation.navigate('Reports', { tripId: activeTrip.id }),
                  },
                ].map(action => {
                  const Icon = action.icon;
                  return (
                    <Pressable
                      key={action.label}
                      accessibilityRole="button"
                      onPress={action.onPress}
                      style={({ pressed }) => [
                        {
                          alignItems: 'center',
                          backgroundColor: theme.colors.surface,
                          borderColor: theme.colors.border,
                          borderRadius: theme.radii.md,
                          borderWidth: 1,
                          width: '23.5%',
                          gap: 6,
                          opacity: pressed ? 0.8 : 1,
                          paddingVertical: theme.spacing.md,
                        },
                      ]}
                    >
                      <View
                        style={{
                          alignItems: 'center',
                          backgroundColor: action.background,
                          borderRadius: theme.radii.sm,
                          height: 34,
                          justifyContent: 'center',
                          width: 34,
                        }}
                      >
                        <Icon color={action.color} size={17} strokeWidth={2.2} />
                      </View>
                      <AppText variant="caption" numberOfLines={1}>
                        {action.label}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>

              <Card
                onPress={() =>
                  navigation.navigate('OfflineMap', { tripId: activeTrip.id })
                }
                style={{
                  alignItems: 'center',
                  flexDirection: 'row',
                  gap: theme.spacing.md,
                  marginBottom: theme.spacing.md,
                }}
              >
                <View
                  style={{
                    alignItems: 'center',
                    backgroundColor: theme.colors.infoSoft,
                    borderRadius: theme.radii.md,
                    height: 40,
                    justifyContent: 'center',
                    width: 40,
                  }}
                >
                  <MapPin color={theme.colors.info} size={20} />
                </View>
                <View style={{ flex: 1 }}>
                  <AppText variant="bodyStrong">Offline trip map</AppText>
                  <AppText variant="small" color={theme.colors.textMuted}>
                    Download India/Goa maps, view pins &amp; routes offline
                  </AppText>
                </View>
                <Badge label="Map" tone="info" />
              </Card>

              {dashboard.suggestions.length > 0 ? (
                <Card
                  style={{ marginBottom: theme.spacing.xl }}
                  tone="secondary"
                >
                  <View
                    style={{
                      alignItems: 'center',
                      flexDirection: 'row',
                      gap: theme.spacing.sm,
                      marginBottom: theme.spacing.sm,
                    }}
                  >
                    <HandCoins color={theme.colors.secondary} size={18} />
                    <AppText variant="bodyStrong">Next settlement</AppText>
                  </View>
                  <AppText variant="small" color={theme.colors.textMuted}>
                    {dashboard.suggestions[0].from?.display_name ?? 'Someone'}{' '}
                    pays{' '}
                    {dashboard.suggestions[0].to?.display_name ?? 'someone'}{' '}
                    {formatMinor(
                      dashboard.suggestions[0].amount_minor,
                      activeTrip.currency,
                    )}
                  </AppText>
                  <Button
                    label="Review balances"
                    variant="soft"
                    size="sm"
                    onPress={() => openTab('Balances')}
                    style={{
                      marginTop: theme.spacing.md,
                      alignSelf: 'flex-start',
                    }}
                  />
                </Card>
              ) : null}

              <SectionHeader
                title="Recent expenses"
                actionLabel="See all"
                onAction={() => openTab('Expenses')}
              />
              <Card style={{ marginBottom: theme.spacing.xl }}>
                {dashboard.recent_expenses.length === 0 ? (
                  <EmptyState
                    compact
                    icon={CalendarDays}
                    title="No expenses yet"
                    description="Add the first bill and GoaSplit will work out everyone's share."
                    actionLabel="Add expense"
                    onAction={() =>
                      navigation.navigate('ExpenseForm', {
                        tripId: activeTrip.id,
                      })
                    }
                  />
                ) : (
                  dashboard.recent_expenses.map((expense, index) => (
                    <View key={expense.id}>
                      {index > 0 ? <Divider /> : null}
                      <ExpenseRow
                        expense={expense}
                        currency={activeTrip.currency}
                        onPress={() =>
                          navigation.navigate('ExpenseDetails', {
                            tripId: activeTrip.id,
                            expenseId: expense.id,
                          })
                        }
                      />
                    </View>
                  ))
                )}
              </Card>

              {dashboard.activity.length > 0 ? (
                <>
                  <SectionHeader
                    title="Recent activity"
                    actionLabel="Full log"
                    onAction={() =>
                      navigation.navigate('Activity', { tripId: activeTrip.id })
                    }
                  />
                  <Card style={{ marginBottom: theme.spacing.xl }}>
                    {dashboard.activity.slice(0, 4).map((act, idx) => (
                      <View key={act.id}>
                        {idx > 0 ? <Divider /> : null}
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: theme.spacing.sm,
                            paddingVertical: theme.spacing.xs,
                          }}
                        >
                          <History color={theme.colors.textSubtle} size={15} />
                          <AppText variant="small" style={{ flex: 1 }}>
                            {act.actor?.name ?? 'System'} ·{' '}
                            {act.action.replace(/\./g, ' ')}
                          </AppText>
                        </View>
                      </View>
                    ))}
                  </Card>
                </>
              ) : null}

              <View
                style={{
                  flexDirection: 'row',
                  gap: theme.spacing.sm,
                  marginBottom: theme.spacing.xl,
                }}
              >
                <Button
                  icon={ImageIcon}
                  label="Deposits & refunds"
                  size="sm"
                  variant="outline"
                  onPress={() =>
                    navigation.navigate('Deposits', { tripId: activeTrip.id })
                  }
                  style={{ flex: 1 }}
                />
                <Button
                  icon={Settings}
                  label="Trip hub"
                  size="sm"
                  variant="outline"
                  onPress={() =>
                    navigation.navigate('TripSettings', {
                      tripId: activeTrip.id,
                    })
                  }
                  style={{ flex: 1 }}
                />
              </View>
            </>
          )}
        </>
      )}
    </Screen>
  );
}
