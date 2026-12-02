import React from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import {useNavigation} from '@react-navigation/native';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Camera,
  ChevronRight,
  Landmark,
  Plus,
  ReceiptText,
  Scale,
  Settings2,
  Target,
  Users,
  Wallet,
} from 'lucide-react-native';
import {useAuth} from '../../store/AuthContext';
import {useTrip} from '../../store/TripContext';
import {useDashboard, useMembers, useCurrentMember} from '../../hooks/queries';
import {useTheme, fonts, radius} from '../../theme';
import {Avatar, Button, Card, ProgressBar, Skeleton, Txt} from '../../components/ui';
import {ExpenseRow} from '../../components/ExpenseRow';
import {formatMoney, percentOf, clampPercent} from '../../utils/money';
import {formatDateRange, timeAgo} from '../../utils/dates';
import {statusLabel, splitMethodLabel} from '../../utils/format';
import {useOffline} from '../../store/OfflineContext';

function QuickAction({
  icon: Icon,
  label,
  onPress,
  color,
}: {
  icon: any;
  label: string;
  onPress: () => void;
  color: string;
}) {
  const {colors} = useTheme();
  return (
    <Pressable onPress={onPress} style={({pressed}) => [styles.quickAction, pressed && {opacity: 0.7}]}>
      <View style={[styles.quickIcon, {backgroundColor: `${color}18`}]}>
        <Icon size={21} color={color} />
      </View>
      <Txt variant="caption" color={colors.textSoft} style={{marginTop: 7, fontFamily: fonts.medium}} numberOfLines={1}>
        {label}
      </Txt>
    </Pressable>
  );
}

export function DashboardScreen() {
  const navigation = useNavigation<any>();
  const {colors} = useTheme();
  const {user} = useAuth();
  const {trip, refreshTrip} = useTrip();
  const dashboard = useDashboard();
  const members = useMembers();
  const me = useCurrentMember();
  const {online, pendingCount} = useOffline();
  const [refreshing, setRefreshing] = React.useState(false);

  const data = dashboard.data;
  const budget = data?.budget;
  const myNet = data?.totals.my_net_minor ?? 0;
  const currency = trip?.currency ?? 'INR';
  const recent = Array.isArray(data?.recent_expenses)
    ? data?.recent_expenses
    : data?.recent_expenses?.data ?? [];

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([dashboard.refetch(), refreshTrip()]);
    setRefreshing(false);
  };

  if (dashboard.isLoading) {
    return (
      <SafeAreaView style={{flex: 1, backgroundColor: colors.bg}} edges={['top']}>
        <View style={{padding: 20}}>
          <Skeleton height={28} width="55%" />
          <Skeleton height={170} style={{marginTop: 18}} />
          <Skeleton height={100} style={{marginTop: 14}} />
          <Skeleton height={200} style={{marginTop: 14}} />
        </View>
      </SafeAreaView>
    );
  }

  if (!data) {
    return (
      <SafeAreaView style={{flex: 1, backgroundColor: colors.bg}} edges={['top']}>
        <View style={{flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30}}>
          <Txt variant="h3">Could not load the dashboard</Txt>
          <Button title="Try again" onPress={() => dashboard.refetch()} style={{marginTop: 16}} />
        </View>
      </SafeAreaView>
    );
  }

  const dayLabel =
    data.trip.day_number > 0
      ? `Day ${data.trip.day_number} of ${data.trip.days}`
      : data.trip.effective_status === 'upcoming'
      ? 'Trip hasn’t started'
      : `${data.trip.days} days`;

  return (
    <SafeAreaView style={{flex: 1, backgroundColor: colors.bg}} edges={['top']}>
      <ScrollView
        contentContainerStyle={{paddingBottom: 40}}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}>
        <View style={styles.header}>
          <View style={{flex: 1}}>
            <Txt variant="caption" color={colors.muted}>{formatDateRange(data.trip.start_date, data.trip.end_date)}</Txt>
            <Txt variant="h1" numberOfLines={1} style={{marginTop: 1}}>{data.trip.name}</Txt>
          </View>
          <Pressable onPress={() => navigation.navigate('Notifications')} style={styles.headerBtn}>
            <Bell size={19} color={colors.text} />
          </Pressable>
          <Pressable onPress={() => navigation.navigate('Profile')} style={{marginLeft: 8}}>
            <Avatar name={user?.name ?? 'You'} url={user?.avatar_url} size={38} />
          </Pressable>
        </View>

        <Pressable onPress={() => navigation.navigate('TripSummary')} style={{marginHorizontal: 16, marginTop: 4}}>
          <LinearGradient
            colors={['#0B3B38', '#0F766E']}
            start={{x: 0, y: 0}}
            end={{x: 1, y: 1}}
            style={styles.hero}>
            <View style={styles.heroOrb} />
            <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start'}}>
              <View style={{flex: 1}}>
                <Text style={styles.heroDestination}>{data.trip.destination}</Text>
                <Text style={styles.heroDay}>{dayLabel}</Text>
              </View>
              <View style={styles.heroBadge}>
                <Text style={styles.heroBadgeText}>{statusLabel(data.trip.effective_status)}</Text>
              </View>
            </View>

            <View style={styles.heroStats}>
              <View style={{flex: 1}}>
                <Text style={styles.heroStatLabel}>Group spend</Text>
                <Text style={styles.heroStatValue}>{formatMoney(data.totals.net_spend_minor, currency)}</Text>
              </View>
              <View style={styles.heroDivider} />
              <View style={{flex: 1, paddingLeft: 14}}>
                <Text style={styles.heroStatLabel}>Members</Text>
                <Text style={styles.heroStatValue}>{data.trip.members_count}</Text>
              </View>
              <View style={styles.heroDivider} />
              <View style={{flex: 1, paddingLeft: 14}}>
                <Text style={styles.heroStatLabel}>Expenses</Text>
                <Text style={styles.heroStatValue}>{data.trip.expenses_count}</Text>
              </View>
            </View>
          </LinearGradient>
        </Pressable>

        <View style={styles.body}>
          <Pressable onPress={() => navigation.navigate('Balances')} style={styles.balanceCard}>
            <View style={{flex: 1}}>
              <Txt variant="caption" color={colors.muted}>
                {myNet >= 0 ? 'You are owed' : 'You owe'}
              </Txt>
              <Txt
                variant="h1"
                color={myNet > 0 ? colors.success : myNet < 0 ? colors.danger : colors.text}
                style={{marginTop: 3}}>
                {formatMoney(Math.abs(myNet), currency)}
              </Txt>
              <Txt variant="caption" color={colors.muted} style={{marginTop: 4}}>
                {myNet === 0
                  ? 'All square right now'
                  : `${data.totals.pending_settlements} pending settlement${data.totals.pending_settlements === 1 ? '' : 's'}`}
              </Txt>
            </View>
            <View style={{alignItems: 'center', justifyContent: 'center', marginLeft: 12}}>
              <View style={[styles.balanceIcon, {backgroundColor: myNet >= 0 ? colors.successSoft : colors.dangerSoft}]}>
                {myNet >= 0 ? <ArrowDownLeft size={22} color={colors.success} /> : <ArrowUpRight size={22} color={colors.danger} />}
              </View>
              <Text style={[styles.linkText, {color: colors.primary}]}>Settle up</Text>
            </View>
          </Pressable>

          {!online ? (
            <Card style={{marginTop: 12, backgroundColor: colors.warningSoft}}>
              <Txt variant="small" color={colors.warning}>
                Offline mode. {pendingCount > 0 ? `${pendingCount} expense${pendingCount > 1 ? 's' : ''} queued to sync.` : 'New expenses will sync when you reconnect.'}
              </Txt>
            </Card>
          ) : pendingCount > 0 ? (
            <Card style={{marginTop: 12, backgroundColor: colors.primarySoft}}>
              <Txt variant="small" color={colors.primary}>
                {pendingCount} expense{pendingCount > 1 ? 's' : ''} waiting to sync.
              </Txt>
            </Card>
          ) : null}

          {budget?.group_budget_minor ? (
            <Pressable onPress={() => navigation.navigate('Budget')} style={styles.budgetCard}>
              <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                <View style={{flexDirection: 'row', alignItems: 'center'}}>
                  <View style={[styles.smallIcon, {backgroundColor: colors.primarySoft}]}>
                    <Target size={16} color={colors.primary} />
                  </View>
                  <Txt variant="small" style={{marginLeft: 8, fontFamily: fonts.medium}}>Trip budget</Txt>
                </View>
                <ChevronRight size={16} color={colors.muted} />
              </View>
              <View style={{flexDirection: 'row', justifyContent: 'space-between', marginTop: 10, marginBottom: 8}}>
                <Txt variant="caption" color={colors.muted}>
                  {formatMoney(budget.group_spent_minor, currency)} spent
                </Txt>
                <Txt variant="caption" color={colors.textSoft}>
                  {formatMoney(budget.group_budget_minor, currency)} budget
                </Txt>
              </View>
              <ProgressBar
                percent={clampPercent(budget.group_percent)}
                tone={budget.group_percent > 100 ? 'danger' : budget.group_percent > 80 ? 'warning' : 'primary'}
              />
              <Txt variant="caption" color={colors.muted} style={{marginTop: 6}}>
                {budget.group_remaining_minor != null && budget.group_remaining_minor >= 0
                  ? `${formatMoney(budget.group_remaining_minor, currency)} left · ${budget.remaining_days} days to go`
                  : `${formatMoney(Math.abs(budget.group_remaining_minor ?? 0), currency)} over budget`}
              </Txt>
            </Pressable>
          ) : null}

          <View style={styles.quickGrid}>
            <QuickAction icon={Plus} label="Add expense" color={colors.primary} onPress={() => navigation.navigate('ExpenseForm')} />
            <QuickAction icon={Camera} label="Scan bill" color="#7C3AED" onPress={() => navigation.navigate('ReceiptScanner')} />
            <QuickAction icon={Scale} label="Balances" color="#0EA5A4" onPress={() => navigation.navigate('Balances')} />
            <QuickAction icon={Users} label="Members" color="#F97316" onPress={() => navigation.navigate('Members')} />
            <QuickAction icon={Landmark} label="Trip fund" color="#2563EB" onPress={() => navigation.navigate('Fund')} />
            <QuickAction icon={ReceiptText} label="Reports" color="#DB2777" onPress={() => navigation.navigate('Reports')} />
          </View>

          {data.suggestions.length > 0 ? (
            <View style={{marginTop: 22}}>
              <View style={styles.sectionRow}>
                <Txt variant="h3">Settle up</Txt>
                <Pressable onPress={() => navigation.navigate('Balances')}>
                  <Text style={[styles.linkText, {color: colors.primary}]}>See all</Text>
                </Pressable>
              </View>
              <Card style={{paddingVertical: 4}}>
                {data.suggestions.slice(0, 3).map((debt, index) => {
                  const from = debt.from?.display_name ?? members.data?.find(m => m.id === debt.from_member_id)?.display_name ?? 'Someone';
                  const to = debt.to?.display_name ?? members.data?.find(m => m.id === debt.to_member_id)?.display_name ?? 'someone';
                  return (
                    <View
                      key={`${debt.from_member_id}-${debt.to_member_id}-${index}`}
                      style={[styles.debtRow, index > 0 && {borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border}]}>
                      <Avatar name={from} size={32} />
                      <View style={{flex: 1, marginLeft: 10}}>
                        <Txt variant="small">
                          <Text style={{fontFamily: fonts.medium}}>{from}</Text> pays <Text style={{fontFamily: fonts.medium}}>{to}</Text>
                        </Txt>
                        <Txt variant="caption" color={colors.muted} style={{marginTop: 2}}>Suggested transfer</Txt>
                      </View>
                      <Txt variant="body" style={{fontFamily: fonts.medium}}>{formatMoney(debt.amount_minor, currency)}</Txt>
                    </View>
                  );
                })}
              </Card>
            </View>
          ) : null}

          {recent.length > 0 ? (
            <View style={{marginTop: 22}}>
              <View style={styles.sectionRow}>
                <Txt variant="h3">Recent expenses</Txt>
                <Pressable onPress={() => navigation.navigate('Expenses')}>
                  <Text style={[styles.linkText, {color: colors.primary}]}>See all</Text>
                </Pressable>
              </View>
              <Card style={{paddingVertical: 2}}>
                {recent.map((expense, index) => (
                  <View key={expense.id} style={index > 0 ? {borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border} : null}>
                    <ExpenseRow
                      expense={expense}
                      myMemberId={me?.id}
                      currency={currency}
                      onPress={() => navigation.navigate('ExpenseDetail', {expenseId: expense.id})}
                    />
                  </View>
                ))}
              </Card>
            </View>
          ) : (
            <Card style={{marginTop: 22, alignItems: 'center', paddingVertical: 26}}>
              <View style={[styles.emptyIcon, {backgroundColor: colors.primarySoft}]}>
                <Wallet size={24} color={colors.primary} />
              </View>
              <Txt variant="h3" style={{marginTop: 12}}>No expenses yet</Txt>
              <Txt variant="small" color={colors.muted} style={{marginTop: 4, textAlign: 'center'}}>
                Add the first round of drinks and let the splitting begin.
              </Txt>
              <Button title="Add expense" icon={Plus} onPress={() => navigation.navigate('ExpenseForm')} style={{marginTop: 16, alignSelf: 'stretch'}} />
            </Card>
          )}

          {data.activity.length > 0 ? (
            <View style={{marginTop: 22}}>
              <View style={styles.sectionRow}>
                <Txt variant="h3">Trip activity</Txt>
                <Pressable onPress={() => navigation.navigate('Activity')}>
                  <Text style={[styles.linkText, {color: colors.primary}]}>See all</Text>
                </Pressable>
              </View>
              <Card>
                {data.activity.slice(0, 4).map((item, index) => (
                  <View key={item.id} style={[styles.activityRow, index > 0 && {borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border}]}>
                    <View style={[styles.activityDot, {backgroundColor: colors.primarySoft}]}>
                      <ArrowRight size={12} color={colors.primary} />
                    </View>
                    <View style={{flex: 1, marginLeft: 10}}>
                      <Txt variant="small" numberOfLines={2}>
                        <Text style={{fontFamily: fonts.medium}}>{item.actor?.name ?? 'Someone'}</Text>{' '}
                        {String(item.meta?.description ?? item.action.replaceAll('_', ' '))}
                      </Txt>
                      <Txt variant="caption" color={colors.muted} style={{marginTop: 2}}>{timeAgo(item.created_at)}</Txt>
                    </View>
                  </View>
                ))}
              </Card>
            </View>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12},
  headerBtn: {width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF'},
  hero: {borderRadius: radius.xl, padding: 18, overflow: 'hidden'},
  heroOrb: {position: 'absolute', width: 160, height: 160, borderRadius: 80, backgroundColor: 'rgba(255,255,255,0.06)', top: -70, right: -40},
  heroDestination: {color: '#D6F5EF', fontSize: 12, letterSpacing: 1.4, textTransform: 'uppercase', fontFamily: fonts.medium},
  heroDay: {color: '#FFFFFF', fontSize: 22, fontFamily: fonts.bold, fontWeight: '800', marginTop: 5, letterSpacing: -0.4},
  heroBadge: {backgroundColor: 'rgba(255,255,255,0.16)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20},
  heroBadgeText: {color: '#FFFFFF', fontSize: 11, fontFamily: fonts.medium},
  heroStats: {flexDirection: 'row', marginTop: 18, paddingTop: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.18)'},
  heroStatLabel: {color: '#A9DED4', fontSize: 10, letterSpacing: 0.6, textTransform: 'uppercase'},
  heroStatValue: {color: '#FFFFFF', fontSize: 16, fontFamily: fonts.bold, fontWeight: '700', marginTop: 4},
  heroDivider: {width: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.18)'},
  body: {paddingHorizontal: 16},
  balanceCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: radius.lg,
    padding: 16,
    marginTop: 14,
    shadowColor: '#0B3B38',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: {width: 0, height: 6},
    elevation: 2,
  },
  balanceIcon: {width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center'},
  linkText: {fontSize: 12, fontFamily: fonts.medium, fontWeight: '600', marginTop: 6},
  budgetCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: radius.lg,
    padding: 14,
    marginTop: 14,
  },
  smallIcon: {width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center'},
  quickGrid: {flexDirection: 'row', flexWrap: 'wrap', marginTop: 16, marginHorizontal: -6},
  quickAction: {width: '33.33%', alignItems: 'center', paddingVertical: 8},
  quickIcon: {width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center'},
  sectionRow: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10},
  debtRow: {flexDirection: 'row', alignItems: 'center', paddingVertical: 11},
  activityRow: {flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 11},
  activityDot: {width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', marginTop: 1},
  emptyIcon: {width: 52, height: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center'},
});
