import { useNavigation } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import {
  Filter,
  Image as ImageIcon,
  MapPin,
  ReceiptText,
  UserCheck,
} from 'lucide-react-native';
import React, { useDeferredValue, useMemo, useState } from 'react';
import { RefreshControl, SectionList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api } from '../../api/endpoints';
import { queryKeys } from '../../api/queryKeys';
import type { Expense, ExpenseStatus } from '../../api/types';
import { ExpenseRow } from '../../components/expenses/ExpenseRow';
import {
  AppText,
  BottomSheet,
  Button,
  Chip,
  DateField,
  EmptyState,
  ErrorState,
  IconButton,
  LoadingView,
  SearchInput,
  SelectField,
  type SelectOption,
} from '../../components/ui';
import { formatMinor } from '../../lib/money';
import { useTrips } from '../../providers/TripProvider';
import { useTheme } from '../../theme/ThemeProvider';
import type { TabScreenNavigationProp } from '../../navigation/types';

interface Section {
  title: string;
  date: string;
  total: number;
  data: Expense[];
}

export function ExpensesScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<TabScreenNavigationProp<'Expenses'>>();
  const { activeTrip, isLoading: tripsLoading } = useTrips();

  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search.trim());
  const [filterOpen, setFilterOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<ExpenseStatus | 'all'>('all');
  const [categoryFilter, setCategoryFilter] = useState<number>(0);
  const [memberFilter, setMemberFilter] = useState<number>(0);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const tripId = activeTrip?.id ?? null;

  const categoriesQuery = useQuery({
    queryKey: queryKeys.categories(tripId ?? 0),
    queryFn: () => api.categories.list(tripId as number),
    enabled: tripId !== null,
  });

  const membersQuery = useQuery({
    queryKey: queryKeys.members(tripId ?? 0),
    queryFn: () => api.members.list(tripId as number),
    enabled: tripId !== null,
  });

  const params = useMemo(
    () => ({
      status: statusFilter,
      per_page: 100,
      ...(categoryFilter > 0 ? { category_id: categoryFilter } : {}),
      ...(memberFilter > 0 ? { member_id: memberFilter } : {}),
      ...(fromDate ? { from: fromDate } : {}),
      ...(toDate ? { to: toDate } : {}),
      ...(deferredSearch ? { q: deferredSearch } : {}),
    }),
    [categoryFilter, deferredSearch, fromDate, memberFilter, statusFilter, toDate],
  );

  const expensesQuery = useQuery({
    queryKey: queryKeys.expenses(tripId ?? 0, params),
    queryFn: () => api.expenses.list(tripId as number, params),
    enabled: tripId !== null,
  });

  const activeFiltersCount =
    (statusFilter !== 'all' ? 1 : 0) +
    (categoryFilter > 0 ? 1 : 0) +
    (memberFilter > 0 ? 1 : 0) +
    (fromDate ? 1 : 0) +
    (toDate ? 1 : 0);

  const sections = useMemo<Section[]>(() => {
    const groups = new Map<string, Expense[]>();

    for (const expense of expensesQuery.data?.data ?? []) {
      const existing = groups.get(expense.transaction_date) ?? [];
      existing.push(expense);
      groups.set(expense.transaction_date, existing);
    }

    return [...groups.entries()]
      .sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0))
      .map(([date, data]) => ({
        date,
        title: format(parseISO(date), 'EEEE, d MMM'),
        total: data.reduce(
          (sum, expense) => sum + expense.base_amount_minor,
          0,
        ),
        data,
      }));
  }, [expensesQuery.data?.data]);

  const totalMinor = useMemo(
    () =>
      (expensesQuery.data?.data ?? []).reduce(
        (sum, expense) => sum + expense.base_amount_minor,
        0,
      ),
    [expensesQuery.data?.data],
  );

  const categoryOptions: SelectOption<number>[] = [
    { value: 0, label: 'All categories' },
    ...(categoriesQuery.data ?? []).map(c => ({
      value: c.id,
      label: c.name,
      color: c.color,
    })),
  ];

  const memberOptions: SelectOption<number>[] = [
    { value: 0, label: 'All members' },
    ...(membersQuery.data ?? []).map(m => ({
      value: m.id,
      label: m.display_name,
    })),
  ];

  if (tripsLoading) {
    return <LoadingView message="Loading expenses..." />;
  }

  if (!activeTrip) {
    return (
      <View
        style={{
          backgroundColor: theme.colors.background,
          flex: 1,
          paddingTop: insets.top + theme.spacing.lg,
        }}
      >
        <EmptyState
          icon={ReceiptText}
          title="No trip selected"
          description="Create a trip first, then start adding shared expenses."
          actionLabel="Create trip"
          onAction={() => navigation.navigate('CreateTrip')}
        />
      </View>
    );
  }

  const pending = expensesQuery.isPending;
  const error = expensesQuery.isError && !expensesQuery.data;

  return (
    <View
      style={{
        backgroundColor: theme.colors.background,
        flex: 1,
        paddingTop: insets.top + theme.spacing.lg,
      }}
    >
      <View
        style={{
          paddingHorizontal: theme.spacing.lg,
          paddingBottom: theme.spacing.md,
        }}
      >
        <View
          style={{
            alignItems: 'center',
            flexDirection: 'row',
            justifyContent: 'space-between',
          }}
        >
          <View>
            <AppText variant="title">Expenses</AppText>
            <AppText variant="small" color={theme.colors.textMuted}>
              {activeTrip.name} · {activeTrip.currency}
            </AppText>
          </View>
          <View style={{ flexDirection: 'row', gap: theme.spacing.xs }}>
            <IconButton
              accessibilityLabel="Trip map"
              icon={MapPin}
              variant="soft"
              onPress={() =>
                navigation.navigate('OfflineMap', {
                  tripId: activeTrip.id,
                })
              }
            />
            <IconButton
              accessibilityLabel="Personal expenses"
              icon={UserCheck}
              variant="soft"
              onPress={() =>
                navigation.navigate('PersonalExpenses', {
                  tripId: activeTrip.id,
                })
              }
            />
            <IconButton
              accessibilityLabel="Receipt gallery"
              icon={ImageIcon}
              variant="soft"
              onPress={() =>
                navigation.navigate('ReceiptGallery', { tripId: activeTrip.id })
              }
            />
            <IconButton
              accessibilityLabel="Filter expenses"
              icon={Filter}
              variant={activeFiltersCount > 0 ? 'primary' : 'soft'}
              onPress={() => setFilterOpen(true)}
            />
          </View>
        </View>
        <View style={{ marginTop: theme.spacing.md }}>
          <SearchInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search title, merchant or notes"
          />
        </View>
      </View>

      {pending ? (
        <LoadingView message="Loading expenses..." />
      ) : error ? (
        <ErrorState
          error={expensesQuery.error}
          onRetry={() => expensesQuery.refetch()}
        />
      ) : (
        <SectionList
          contentContainerStyle={{
            flexGrow: 1,
            paddingBottom: theme.spacing.giant,
            paddingHorizontal: theme.spacing.lg,
          }}
          keyExtractor={item => String(item.id)}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              colors={[theme.colors.primary]}
              onRefresh={() => {
                expensesQuery.refetch().catch(() => undefined);
              }}
              refreshing={expensesQuery.isRefetching}
              tintColor={theme.colors.primary}
            />
          }
          renderItem={({ item, index, section }) => (
            <View
              style={{
                backgroundColor: theme.colors.surface,
                borderBottomLeftRadius:
                  index === section.data.length - 1
                    ? theme.radii.md
                    : 0,
                borderBottomRightRadius:
                  index === section.data.length - 1
                    ? theme.radii.md
                    : 0,
                borderTopLeftRadius: index === 0 ? theme.radii.md : 0,
                borderTopRightRadius: index === 0 ? theme.radii.md : 0,
                paddingHorizontal: theme.spacing.md,
              }}
            >
              {index > 0 ? (
                <View
                  style={{
                    backgroundColor: theme.colors.border,
                    height: 1,
                    marginLeft: 56,
                  }}
                />
              ) : null}
              <ExpenseRow
                currency={activeTrip.currency}
                expense={item}
                onPress={() =>
                  navigation.navigate('ExpenseDetails', {
                    tripId: activeTrip.id,
                    expenseId: item.id,
                  })
                }
              />
            </View>
          )}
          renderSectionFooter={({ section }) => (
            <View
              style={{
                alignItems: 'center',
                flexDirection: 'row',
                gap: theme.spacing.sm,
                justifyContent: 'space-between',
                paddingBottom: theme.spacing.lg,
                paddingTop: theme.spacing.sm,
              }}
            >
              <AppText variant="caption" color={theme.colors.textSubtle}>
                {section.data.length}{' '}
                {section.data.length === 1 ? 'expense' : 'expenses'}
              </AppText>
              <AppText variant="smallStrong" color={theme.colors.textMuted}>
                {formatMinor(section.total, activeTrip.currency)}
              </AppText>
            </View>
          )}
          renderSectionHeader={({ section }) => (
            <View
              style={{
                alignItems: 'center',
                backgroundColor: theme.colors.background,
                flexDirection: 'row',
                justifyContent: 'space-between',
                paddingBottom: theme.spacing.sm,
                paddingTop: theme.spacing.md,
              }}
            >
              <AppText variant="smallStrong">{section.title}</AppText>
              <AppText variant="caption" color={theme.colors.textSubtle}>
                {formatMinor(section.total, activeTrip.currency)}
              </AppText>
            </View>
          )}
          sections={sections}
          stickySectionHeadersEnabled={false}
          ListEmptyComponent={
            <EmptyState
              icon={ReceiptText}
              title={
                deferredSearch || activeFiltersCount > 0
                  ? 'No matching expenses'
                  : 'No expenses yet'
              }
              description={
                deferredSearch || activeFiltersCount > 0
                  ? 'Try clearing filters or searching a different keyword.'
                  : 'Split your first bill so everyone knows where they stand.'
              }
              actionLabel={
                deferredSearch || activeFiltersCount > 0
                  ? 'Clear filters'
                  : 'Add expense'
              }
              onAction={() => {
                if (deferredSearch || activeFiltersCount > 0) {
                  setSearch('');
                  setStatusFilter('all');
                  setCategoryFilter(0);
                  setMemberFilter(0);
                  setFromDate('');
                  setToDate('');
                } else {
                  navigation.navigate('ExpenseForm', {
                    tripId: activeTrip.id,
                  });
                }
              }}
            />
          }
          ListFooterComponent={
            sections.length > 0 ? (
              <View
                style={{
                  alignItems: 'center',
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  paddingTop: theme.spacing.sm,
                }}
              >
                <AppText variant="small" color={theme.colors.textMuted}>
                  {(expensesQuery.data?.data ?? []).length} expenses
                  {expensesQuery.data?.meta
                    ? ` of ${expensesQuery.data.meta.total}`
                    : ''}
                </AppText>
                <AppText variant="bodyStrong">
                  {formatMinor(totalMinor, activeTrip.currency)}
                </AppText>
              </View>
            ) : undefined
          }
        />
      )}

      <BottomSheet
        visible={filterOpen}
        onClose={() => setFilterOpen(false)}
        title="Filter expenses"
      >
        <View style={{ gap: theme.spacing.md }}>
          <View style={{ gap: 6 }}>
            <AppText variant="smallStrong">Status</AppText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {(['all', 'recorded', 'draft', 'voided'] as const).map(s => (
                <Chip
                  key={s}
                  label={s.charAt(0).toUpperCase() + s.slice(1)}
                  selected={statusFilter === s}
                  onPress={() => setStatusFilter(s)}
                />
              ))}
            </View>
          </View>
          <SelectField
            label="Category"
            options={categoryOptions}
            value={categoryFilter}
            onChange={setCategoryFilter}
            sheetTitle="Filter by category"
          />
          <SelectField
            label="Member"
            options={memberOptions}
            value={memberFilter}
            onChange={setMemberFilter}
            sheetTitle="Filter by member"
          />
          <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
            <View style={{ flex: 1 }}>
              <DateField
                label="From"
                value={fromDate}
                onChange={setFromDate}
              />
            </View>
            <View style={{ flex: 1 }}>
              <DateField label="To" value={toDate} onChange={setToDate} />
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
            <Button
              label="Reset"
              variant="outline"
              onPress={() => {
                setStatusFilter('all');
                setCategoryFilter(0);
                setMemberFilter(0);
                setFromDate('');
                setToDate('');
              }}
              style={{ flex: 1 }}
            />
            <Button
              label="Apply"
              onPress={() => setFilterOpen(false)}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </BottomSheet>
    </View>
  );
}
