import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, FolderKanban, Plus, Trash2 } from 'lucide-react-native';
import React, { useState } from 'react';
import { Alert, View } from 'react-native';

import { api } from '../../api/endpoints';
import { queryKeys } from '../../api/queryKeys';
import type { BudgetScope } from '../../api/types';
import {
  AmountInput,
  AppText,
  Badge,
  BottomSheet,
  Button,
  Card,
  ErrorState,
  IconButton,
  LoadingView,
  ProgressBar,
  Screen,
  SectionHeader,
  SelectField,
  type SelectOption,
} from '../../components/ui';
import { errorMessage } from '../../lib/format';
import { formatMinor, parseAmountToMinor } from '../../lib/money';
import { useToast } from '../../providers/ToastProvider';
import { useTrips } from '../../providers/TripProvider';
import { useTheme } from '../../theme/ThemeProvider';
import type { AppScreenProps } from '../../navigation/types';

const SCOPE_OPTIONS: SelectOption<BudgetScope>[] = [
  { value: 'trip', label: 'Overall trip budget' },
  { value: 'daily', label: 'Daily budget' },
  { value: 'personal', label: 'My personal budget' },
  { value: 'category', label: 'Category budget' },
];

export function BudgetsScreen({
  navigation,
  route,
}: AppScreenProps<'Budgets'>) {
  const theme = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { tripId } = route.params;
  const { trips } = useTrips();
  const trip = trips.find(t => t.id === tripId);
  const currency = trip?.currency ?? 'INR';

  const [editOpen, setEditOpen] = useState(false);
  const [scope, setScope] = useState<BudgetScope>('trip');
  const [categoryId, setCategoryId] = useState(0);
  const [amount, setAmount] = useState('');

  const budgetsQuery = useQuery({
    queryKey: queryKeys.budgets(tripId),
    queryFn: () => api.budgets.list(tripId),
  });

  const categoriesQuery = useQuery({
    queryKey: queryKeys.categories(tripId),
    queryFn: () => api.categories.list(tripId),
  });

  const upsertMutation = useMutation({
    mutationFn: () => {
      const minor = parseAmountToMinor(amount, currency);
      if (!minor || minor <= 0) {
        throw new Error('Enter a valid budget amount.');
      }
      if (scope === 'category' && categoryId <= 0) {
        throw new Error('Select a category.');
      }
      return api.budgets.upsert(tripId, {
        scope,
        category_id: scope === 'category' ? categoryId : null,
        amount_minor: minor,
        alert_thresholds: [50, 75, 90, 100],
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.budgets(tripId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard(tripId) });
      setEditOpen(false);
      setAmount('');
      toast.show('Budget saved', 'success');
    },
    onError: err => toast.show(errorMessage(err), 'error'),
  });

  const deleteBudget = (id: number) => {
    Alert.alert('Remove budget?', 'Spending records are not affected.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () =>
          api.budgets
            .remove(tripId, id)
            .then(() => {
              queryClient.invalidateQueries({
                queryKey: queryKeys.budgets(tripId),
              });
              queryClient.invalidateQueries({
                queryKey: queryKeys.dashboard(tripId),
              });
              toast.show('Budget removed', 'success');
            })
            .catch(err => toast.show(errorMessage(err), 'error')),
      },
    ]);
  };

  const summary = budgetsQuery.data?.summary;
  const budgets = budgetsQuery.data?.budgets ?? [];
  const categoryOptions: SelectOption<number>[] = [
    { value: 0, label: 'Select category' },
    ...(categoriesQuery.data ?? []).map(c => ({
      value: c.id,
      label: c.name,
      color: c.color,
    })),
  ];

  const barTone = (pct: number) =>
    pct >= 100
      ? theme.colors.danger
      : pct >= 75
        ? theme.colors.warning
        : theme.colors.primary;

  return (
    <Screen
      scroll
      refreshing={budgetsQuery.isRefetching}
      onRefresh={() => budgetsQuery.refetch()}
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
          <AppText variant="title">Budgets</AppText>
          <AppText variant="small" color={theme.colors.textMuted}>
            {trip?.name ?? 'Trip'} · {currency}
          </AppText>
        </View>
        <IconButton
          accessibilityLabel="Add budget"
          icon={Plus}
          variant="primary"
          onPress={() => setEditOpen(true)}
        />
      </View>

      {budgetsQuery.isPending ? (
        <LoadingView message="Loading budgets..." />
      ) : budgetsQuery.isError || !summary ? (
        <ErrorState
          error={budgetsQuery.error}
          onRetry={() => budgetsQuery.refetch()}
        />
      ) : (
        <>
          <Card style={{ gap: theme.spacing.md, marginBottom: theme.spacing.lg }}>
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <FolderKanban color={theme.colors.primary} size={18} />
                <AppText variant="subheading">Group budget</AppText>
              </View>
              {summary.group_budget_minor ? (
                <Badge
                  label={`${Math.round(summary.group_percent)}% used`}
                  tone={
                    summary.group_percent >= 100
                      ? 'danger'
                      : summary.group_percent >= 75
                        ? 'warning'
                        : 'success'
                  }
                />
              ) : null}
            </View>
            {summary.group_budget_minor ? (
              <>
                <ProgressBar
                  percent={summary.group_percent}
                  color={barTone(summary.group_percent)}
                />
                <AppText variant="small" color={theme.colors.textMuted}>
                  Spent {formatMinor(summary.group_spent_minor, currency)} of{' '}
                  {formatMinor(summary.group_budget_minor, currency)} ·{' '}
                  {formatMinor(summary.group_remaining_minor ?? 0, currency)}{' '}
                  remaining
                </AppText>
              </>
            ) : (
              <AppText variant="small" color={theme.colors.textMuted}>
                No group budget set yet. Tap + to set one.
              </AppText>
            )}
          </Card>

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
                label: 'Daily average',
                value: formatMinor(summary.average_daily_spend_minor, currency),
              },
              {
                label: 'Daily allowance left',
                value:
                  summary.remaining_daily_allowance_minor !== null
                    ? formatMinor(
                        summary.remaining_daily_allowance_minor,
                        currency,
                      )
                    : '—',
              },
              {
                label: 'My total trip cost',
                value: formatMinor(summary.my_total_cost_minor, currency),
              },
              {
                label: 'Est. remaining',
                value: formatMinor(
                  summary.estimated_remaining_cost_minor,
                  currency,
                ),
              },
            ].map(stat => (
              <Card key={stat.label} style={{ width: '48.5%', gap: 2 }}>
                <AppText variant="caption" color={theme.colors.textMuted}>
                  {stat.label}
                </AppText>
                <AppText variant="subheading">{stat.value}</AppText>
              </Card>
            ))}
          </View>

          {summary.personal_budget_minor ? (
            <Card style={{ gap: theme.spacing.sm, marginBottom: theme.spacing.xl }}>
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                }}
              >
                <AppText variant="subheading">My personal budget</AppText>
                <Badge
                  label={`${Math.round(summary.personal_percent)}%`}
                  tone={summary.personal_percent >= 90 ? 'danger' : 'info'}
                />
              </View>
              <ProgressBar
                percent={summary.personal_percent}
                color={barTone(summary.personal_percent)}
              />
              <AppText variant="small" color={theme.colors.textMuted}>
                My cost {formatMinor(summary.my_total_cost_minor, currency)} /{' '}
                {formatMinor(summary.personal_budget_minor, currency)}
              </AppText>
            </Card>
          ) : null}

          {summary.categories.length > 0 ? (
            <>
              <SectionHeader title="Category budgets" />
              <View style={{ gap: theme.spacing.sm, marginBottom: theme.spacing.xl }}>
                {summary.categories.map(cat => (
                  <Card key={cat.budget_id} style={{ gap: theme.spacing.xs }}>
                    <View
                      style={{
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                      }}
                    >
                      <AppText variant="bodyStrong">
                        {cat.name ?? 'Category'}
                      </AppText>
                      <AppText variant="smallStrong">
                        {Math.round(cat.percent)}%
                      </AppText>
                    </View>
                    <ProgressBar
                      percent={cat.percent}
                      color={barTone(cat.percent)}
                    />
                    <AppText variant="caption" color={theme.colors.textMuted}>
                      {formatMinor(cat.spent_minor, currency)} /{' '}
                      {formatMinor(cat.budget_minor, currency)}
                    </AppText>
                  </Card>
                ))}
              </View>
            </>
          ) : null}

          {budgets.length > 0 ? (
            <>
              <SectionHeader title="Configured rules" />
              <View style={{ gap: theme.spacing.sm }}>
                {budgets.map(b => (
                  <Card
                    key={b.id}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <View>
                      <AppText variant="bodyStrong">
                        {b.scope === 'category'
                          ? `Category: ${b.category?.name ?? 'Category'}`
                          : `${b.scope.charAt(0).toUpperCase() + b.scope.slice(1)} budget`}
                      </AppText>
                      <AppText variant="small" color={theme.colors.textMuted}>
                        {formatMinor(b.amount_minor, b.currency)}
                      </AppText>
                    </View>
                    <IconButton
                      accessibilityLabel="Delete budget"
                      icon={Trash2}
                      color={theme.colors.danger}
                      size={16}
                      variant="plain"
                      onPress={() => deleteBudget(b.id)}
                    />
                  </Card>
                ))}
              </View>
            </>
          ) : null}
        </>
      )}

      <BottomSheet
        visible={editOpen}
        onClose={() => setEditOpen(false)}
        title="Set budget"
      >
        <View style={{ gap: theme.spacing.md }}>
          <SelectField
            label="Scope"
            options={SCOPE_OPTIONS}
            value={scope}
            onChange={setScope}
            sheetTitle="Budget scope"
          />
          {scope === 'category' ? (
            <SelectField
              label="Category"
              options={categoryOptions}
              value={categoryId}
              onChange={setCategoryId}
              sheetTitle="Select category"
            />
          ) : null}
          <AmountInput
            label="Amount"
            currency={currency}
            value={amount}
            onChangeText={setAmount}
            required
          />
          <Button
            label="Save budget"
            loading={upsertMutation.isPending}
            onPress={() => upsertMutation.mutate()}
            fullWidth
          />
        </View>
      </BottomSheet>
    </Screen>
  );
}
