import React, {useCallback, useMemo, useState} from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useFocusEffect, useNavigation} from '@react-navigation/native';
import {
  CalendarDays,
  ChevronDown,
  CloudUpload,
  ListFilter,
  Plus,
  Search,
  SlidersHorizontal,
  Wallet,
  X,
} from 'lucide-react-native';
import {useInfiniteExpenses, useMembers, useCategories, useCurrentMember, useDashboard} from '../../hooks/queries';
import {useTrip} from '../../store/TripContext';
import {useTheme, fonts} from '../../theme';
import {
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  IconButton,
  Input,
  ModalSheet,
  Skeleton,
  Txt,
} from '../../components/ui';
import {ExpenseRow} from '../../components/ExpenseRow';
import {formatDate, todayISO, formatDateRange} from '../../utils/dates';
import {formatMoney} from '../../utils/money';
import {readPendingExpenses, PendingExpense} from '../../offline/queue';
import {useOffline} from '../../store/OfflineContext';

function groupLabel(date: string): string {
  const today = todayISO();
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const iso = yesterday.toISOString().slice(0, 10);
  if (date === today) {
    return 'Today';
  }
  if (date === iso) {
    return 'Yesterday';
  }
  return formatDate(date, 'EEE, d MMM');
}

export function ExpensesScreen() {
  const navigation = useNavigation<any>();
  const {trip} = useTrip();
  const {colors} = useTheme();
  const member = useCurrentMember();
  const members = useMembers();
  const categories = useCategories();
  const dashboard = useDashboard();
  const {syncNow, syncing, pendingCount, refreshPending} = useOffline();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'recorded' | 'draft' | 'all'>('recorded');
  const [categoryId, setCategoryId] = useState<number | undefined>();
  const [memberId, setMemberId] = useState<number | undefined>();
  const [filterOpen, setFilterOpen] = useState(false);
  const [pending, setPending] = useState<PendingExpense[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const filters = useMemo(
    () => ({status, category_id: categoryId, member_id: memberId, q: search || undefined}),
    [status, categoryId, memberId, search],
  );
  const expenses = useInfiniteExpenses(filters);
  const rows = expenses.data?.pages.flatMap(page => page.data) ?? [];
  const currency = trip?.currency ?? 'INR';

  useFocusEffect(
    useCallback(() => {
      if (trip?.id) {
        readPendingExpenses(trip.id).then(setPending);
        refreshPending();
      }
    }, [trip?.id, refreshPending]),
  );

  const activeFilterCount = [categoryId, memberId, status !== 'recorded' ? status : undefined].filter(Boolean).length;

  const grouped = useMemo(() => {
    const map = new Map<string, typeof rows>();
    rows.forEach(expense => {
      const key = expense.transaction_date;
      map.set(key, [...(map.get(key) ?? []), expense]);
    });
    return Array.from(map.entries());
  }, [rows]);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([expenses.refetch(), dashboard.refetch(), readPendingExpenses(trip?.id ?? 0).then(setPending)]);
    setRefreshing(false);
  };

  return (
    <SafeAreaView style={{flex: 1, backgroundColor: colors.bg}} edges={['top']}>
      <View style={styles.header}>
        <View style={{flex: 1}}>
          <Txt variant="caption" color={colors.muted}>{formatDateRange(trip?.start_date, trip?.end_date)}</Txt>
          <Txt variant="h1" style={{marginTop: 1}}>Expenses</Txt>
        </View>
        <IconButton onPress={() => navigation.navigate('PersonalExpenses')} style={{marginRight: 8}}>
          <Wallet size={18} color={colors.text} />
        </IconButton>
        <IconButton onPress={() => navigation.navigate('ReceiptGallery')}>
          <CalendarDays size={18} color={colors.text} />
        </IconButton>
      </View>

      <View style={styles.searchRow}>
        <View style={{flex: 1}}>
          <Input
            placeholder="Search expenses, merchants, notes"
            value={search}
            onChangeText={setSearch}
            icon={Search}
            style={{marginBottom: 0}}
          />
        </View>
        <Pressable
          onPress={() => setFilterOpen(true)}
          style={[styles.filterBtn, {backgroundColor: activeFilterCount ? colors.primary : '#FFFFFF', borderColor: activeFilterCount ? colors.primary : colors.border}]}>
          <SlidersHorizontal size={18} color={activeFilterCount ? '#FFFFFF' : colors.text} />
          {activeFilterCount ? (
            <View style={[styles.filterCount, {backgroundColor: colors.secondary}]}>
              <Text style={styles.filterCountText}>{activeFilterCount}</Text>
            </View>
          ) : null}
        </Pressable>
      </View>

      <View style={styles.summaryRow}>
        <Txt variant="small" color={colors.muted}>
          {(expenses.data?.pages[0].meta?.total ?? rows.length)} expense{(expenses.data?.pages[0].meta?.total ?? rows.length) === 1 ? '' : 's'}
        </Txt>
        <Txt variant="small" color={colors.textSoft}>
          Net spend {formatMoney(dashboard.data?.totals.net_spend_minor ?? 0, currency)}
        </Txt>
      </View>

      <ScrollView
        contentContainerStyle={{paddingBottom: 120}}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
        onScroll={({nativeEvent}) => {
          const nearBottom =
            nativeEvent.layoutMeasurement.height + nativeEvent.contentOffset.y >=
            nativeEvent.contentSize.height - 300;
          if (nearBottom && expenses.hasNextPage && !expenses.isFetchingNextPage) {
            expenses.fetchNextPage();
          }
        }}
        scrollEventThrottle={300}>
        {expenses.isLoading ? (
          <View style={{paddingHorizontal: 16}}>
            {[0, 1, 2, 3].map(index => (
              <Skeleton key={index} height={64} style={{marginTop: 10}} />
            ))}
          </View>
        ) : rows.length === 0 && pending.length === 0 ? (
          <EmptyState
            icon={Wallet}
            title={search ? 'No matching expenses' : 'No expenses yet'}
            description={
              search
                ? 'Try a different search or clear your filters.'
                : 'Every great trip starts with a first round. Add an expense to get going.'
            }
            action={<Button title="Add expense" icon={Plus} onPress={() => navigation.navigate('ExpenseForm')} />}
          />
        ) : (
          <View style={{paddingHorizontal: 16}}>
            {pending.length > 0 ? (
              <View style={{marginTop: 8, marginBottom: 6}}>
                <View style={styles.pendingHeader}>
                  <Badge label={`${pending.length} queued offline`} tone="warning" />
                  <Pressable onPress={syncNow} disabled={syncing} style={{flexDirection: 'row', alignItems: 'center'}}>
                    <CloudUpload size={14} color={colors.primary} />
                    <Text style={[styles.syncText, {color: colors.primary}]}>{syncing ? 'Syncing…' : 'Sync now'}</Text>
                  </Pressable>
                </View>
                {pending.map(item => (
                  <Card key={item.id} style={{marginBottom: 8, backgroundColor: colors.warningSoft}}>
                    <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                      <View style={{flex: 1}}>
                        <Txt variant="body" style={{fontFamily: fonts.medium}}>{item.payload.title}</Txt>
                        <Txt variant="caption" color={colors.muted} style={{marginTop: 2}}>
                          {item.payload.transaction_date} · waiting to sync
                          {item.lastError ? ` · ${item.lastError}` : ''}
                        </Txt>
                      </View>
                      <Txt variant="body" style={{fontFamily: fonts.medium}}>
                        {formatMoney(item.payload.amount_minor, item.payload.currency ?? currency)}
                      </Txt>
                    </View>
                  </Card>
                ))}
              </View>
            ) : null}

            {grouped.map(([date, items]) => (
              <View key={date}>
                <View style={styles.dayHeader}>
                  <Text style={[styles.dayLabel, {color: colors.muted}]}>{groupLabel(date)}</Text>
                  <Text style={[styles.dayTotal, {color: colors.muted}]}>
                    {formatMoney(items.reduce((sum, item) => sum + item.base_amount_minor, 0), currency)}
                  </Text>
                </View>
                <Card style={{paddingVertical: 2, marginBottom: 8}}>
                  {items.map((expense, index) => (
                    <View
                      key={expense.id}
                      style={index > 0 ? {borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border} : null}>
                      <ExpenseRow
                        expense={expense}
                        myMemberId={member?.id}
                        currency={currency}
                        onPress={() => navigation.navigate('ExpenseDetail', {expenseId: expense.id})}
                      />
                    </View>
                  ))}
                </Card>
              </View>
            ))}
            {expenses.hasNextPage ? (
              <Button
                title={expenses.isFetchingNextPage ? 'Loading…' : 'Load more'}
                variant="ghost"
                onPress={() => expenses.fetchNextPage()}
                loading={expenses.isFetchingNextPage}
              />
            ) : (
              <Txt variant="caption" color={colors.muted} style={{textAlign: 'center', marginVertical: 16}}>
                You’re all caught up
              </Txt>
            )}
          </View>
        )}
      </ScrollView>

      <Pressable
        onPress={() => navigation.navigate('ExpenseForm')}
        style={({pressed}) => [styles.fab, {backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1}]}>
        <Plus size={24} color="#FFFFFF" />
      </Pressable>

      <ModalSheet visible={filterOpen} onClose={() => setFilterOpen(false)} title="Filter expenses">
        <Txt variant="caption" color={colors.muted} style={{marginBottom: 6}}>Status</Txt>
        <View style={styles.chipRow}>
          {['recorded', 'draft', 'all'].map(value => (
            <Chip
              key={value}
              label={value === 'recorded' ? 'Recorded' : value === 'draft' ? 'Drafts' : 'All'}
              selected={status === value}
              onPress={() => setStatus(value as typeof status)}
            />
          ))}
        </View>
        <Txt variant="caption" color={colors.muted} style={{marginTop: 16, marginBottom: 6}}>Category</Txt>
        <View style={styles.chipRow}>
          <Chip label="All categories" selected={!categoryId} onPress={() => setCategoryId(undefined)} />
          {categories.data?.map(category => (
            <Chip
              key={category.id}
              label={category.name}
              selected={categoryId === category.id}
              onPress={() => setCategoryId(category.id)}
            />
          ))}
        </View>
        <Txt variant="caption" color={colors.muted} style={{marginTop: 16, marginBottom: 6}}>Member</Txt>
        <View style={styles.chipRow}>
          <Chip label="Everyone" selected={!memberId} onPress={() => setMemberId(undefined)} />
          {members.data?.map(m => (
            <Chip key={m.id} label={m.display_name} selected={memberId === m.id} onPress={() => setMemberId(m.id)} />
          ))}
        </View>
        <View style={{flexDirection: 'row', gap: 10, marginTop: 22}}>
          <Button
            title="Clear"
            variant="soft"
            onPress={() => {
              setStatus('recorded');
              setCategoryId(undefined);
              setMemberId(undefined);
              setSearch('');
            }}
            style={{flex: 1}}
          />
          <Button title="Show results" onPress={() => setFilterOpen(false)} style={{flex: 1.4}} />
        </View>
      </ModalSheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 10},
  searchRow: {flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, gap: 10},
  filterBtn: {width: 48, height: 48, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center'},
  filterCount: {position: 'absolute', top: -4, right: -4, minWidth: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4},
  filterCountText: {color: '#FFFFFF', fontSize: 10, fontWeight: '700'},
  summaryRow: {flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 14, paddingBottom: 6},
  dayHeader: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, marginBottom: 6},
  dayLabel: {fontSize: 12, fontFamily: fonts.medium, fontWeight: '600'},
  dayTotal: {fontSize: 11},
  pendingHeader: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8},
  syncText: {fontSize: 12, fontFamily: fonts.medium, marginLeft: 4},
  chipRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  fab: {position: 'absolute', right: 20, bottom: 24, width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center', shadowColor: '#0F766E', shadowOpacity: 0.35, shadowRadius: 12, shadowOffset: {width: 0, height: 8}, elevation: 6},
});
