import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Coins,
  Plus,
  Share2,
  Trash2,
} from 'lucide-react-native';
import React from 'react';
import { Alert, View } from 'react-native';

import { api } from '../../api/endpoints';
import { queryKeys } from '../../api/queryKeys';
import type { PersonalExpense } from '../../api/types';
import {
  AppText,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  IconButton,
  LoadingView,
  Screen,
} from '../../components/ui';
import { formatDisplayDate } from '../../lib/date';
import { errorMessage } from '../../lib/format';
import { formatMinor } from '../../lib/money';
import { useToast } from '../../providers/ToastProvider';
import { useTrips } from '../../providers/TripProvider';
import { useTheme } from '../../theme/ThemeProvider';
import type { AppScreenProps } from '../../navigation/types';

export function PersonalExpensesScreen({
  navigation,
  route,
}: AppScreenProps<'PersonalExpenses'>) {
  const theme = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { tripId } = route.params;
  const { trips } = useTrips();
  const trip = trips.find(t => t.id === tripId);
  const currency = trip?.currency ?? 'INR';

  const query = useQuery({
    queryKey: ['personal-expenses', tripId],
    queryFn: () => api.personalExpenses.list(tripId, { per_page: 100 }),
  });

  const shareMutation = useMutation({
    mutationFn: (expenseId: number) =>
      api.personalExpenses.share(tripId, expenseId, { split_method: 'equal' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['personal-expenses', tripId] });
      queryClient.invalidateQueries({ queryKey: ['expenses', tripId] });
      queryClient.invalidateQueries({ queryKey: queryKeys.balances(tripId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard(tripId) });
      toast.show('Converted to shared group expense', 'success');
    },
    onError: err => toast.show(errorMessage(err), 'error'),
  });

  const removeItem = (item: PersonalExpense) => {
    Alert.alert('Delete personal expense?', item.title, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          api.personalExpenses
            .remove(tripId, item.id)
            .then(() => {
              queryClient.invalidateQueries({
                queryKey: ['personal-expenses', tripId],
              });
              queryClient.invalidateQueries({
                queryKey: queryKeys.budgets(tripId),
              });
              toast.show('Personal expense deleted', 'success');
            })
            .catch(err => toast.show(errorMessage(err), 'error')),
      },
    ]);
  };

  const list = query.data?.data ?? [];
  const totalMinor = list.reduce((s, e) => s + e.base_amount_minor, 0);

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
          <AppText variant="title">Personal expenses</AppText>
          <AppText variant="small" color={theme.colors.textMuted}>
            Private to you · never shared with the group
          </AppText>
        </View>
        <IconButton
          accessibilityLabel="Add personal expense"
          icon={Plus}
          variant="primary"
          onPress={() =>
            navigation.navigate('PersonalExpenseForm', { tripId })
          }
        />
      </View>

      <Card tone="primary" style={{ marginBottom: theme.spacing.lg }}>
        <AppText variant="caption" color={theme.colors.textMuted}>
          MY PRIVATE SPEND
        </AppText>
        <AppText variant="display">
          {formatMinor(totalMinor, currency)}
        </AppText>
      </Card>

      {query.isPending ? (
        <LoadingView message="Loading personal expenses..." />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState
          icon={Coins}
          title="No personal expenses yet"
          description="Track private shopping, solo meals or gifts without adding group debt."
          actionLabel="Add personal expense"
          onAction={() =>
            navigation.navigate('PersonalExpenseForm', { tripId })
          }
        />
      ) : (
        <View style={{ gap: theme.spacing.sm }}>
          {list.map(item => (
            <Card
              key={item.id}
              onPress={() =>
                navigation.navigate('PersonalExpenseForm', {
                  tripId,
                  personalExpenseId: item.id,
                })
              }
              style={{ gap: theme.spacing.xs }}
            >
              <View
                style={{
                  alignItems: 'center',
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                }}
              >
                <AppText variant="bodyStrong" style={{ flex: 1 }}>
                  {item.title}
                </AppText>
                <AppText variant="subheading">
                  {formatMinor(item.base_amount_minor, currency)}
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
                  {formatDisplayDate(item.transaction_date)} ·{' '}
                  {item.category?.name ?? 'Uncategorised'}
                </AppText>
                {item.converted_expense_id ? (
                  <Badge label="Converted to shared" tone="success" />
                ) : null}
              </View>
              <View style={{ flexDirection: 'row', gap: theme.spacing.xs, marginTop: 4 }}>
                {!item.converted_expense_id ? (
                  <Button
                    icon={Share2}
                    label="Convert to shared"
                    size="sm"
                    variant="soft"
                    onPress={() =>
                      Alert.alert(
                        'Convert to shared expense?',
                        'This splits the expense equally among all active members.',
                        [
                          { text: 'Cancel', style: 'cancel' },
                          {
                            text: 'Convert',
                            onPress: () => shareMutation.mutate(item.id),
                          },
                        ],
                      )
                    }
                  />
                ) : null}
                <IconButton
                  accessibilityLabel="Delete"
                  icon={Trash2}
                  color={theme.colors.danger}
                  size={16}
                  variant="plain"
                  onPress={() => removeItem(item)}
                />
              </View>
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}
