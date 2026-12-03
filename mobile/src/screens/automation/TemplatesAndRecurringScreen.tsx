import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Play,
  Plus,
  Repeat,
  Trash2,
} from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';

import { api, type RecurringFrequency } from '../../api/endpoints';
import { queryKeys } from '../../api/queryKeys';
import {
  AmountInput,
  AppText,
  Badge,
  BottomSheet,
  Button,
  Card,
  EmptyState,
  IconButton,
  Input,
  LoadingView,
  Screen,
  SegmentedControl,
  SelectField,
  type SelectOption,
} from '../../components/ui';
import { todayIso } from '../../lib/date';
import { errorMessage } from '../../lib/format';
import { formatMinor, parseAmountToMinor } from '../../lib/money';
import { useToast } from '../../providers/ToastProvider';
import { useTrips } from '../../providers/TripProvider';
import { useTheme } from '../../theme/ThemeProvider';
import type { AppScreenProps } from '../../navigation/types';

type TabKind = 'templates' | 'recurring' | 'groups';

const TAB_OPTIONS = [
  { value: 'templates' as const, label: 'Templates' },
  { value: 'recurring' as const, label: 'Recurring' },
  { value: 'groups' as const, label: 'Split Groups' },
];

const FREQ_OPTIONS: SelectOption<RecurringFrequency>[] = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'yearly', label: 'Yearly' },
];

export function TemplatesAndRecurringScreen({
  navigation,
  route,
}: AppScreenProps<'Templates' | 'RecurringExpenses' | 'SavedSplitGroups'>) {
  const theme = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { tripId } = route.params;
  const { trips } = useTrips();
  const trip = trips.find(t => t.id === tripId);
  const currency = trip?.currency ?? 'INR';

  const initialTab: TabKind =
    route.name === 'RecurringExpenses'
      ? 'recurring'
      : route.name === 'SavedSplitGroups'
        ? 'groups'
        : 'templates';
  const [tab, setTab] = useState<TabKind>(initialTab);
  const [createRecOpen, setCreateRecOpen] = useState(false);
  const [recTitle, setRecTitle] = useState('');
  const [recAmount, setRecAmount] = useState('');
  const [recFreq, setRecFreq] = useState<RecurringFrequency>('daily');

  const templatesQuery = useQuery({
    queryKey: queryKeys.templates(tripId),
    queryFn: () => api.templates.list(tripId),
  });

  const recurringQuery = useQuery({
    queryKey: queryKeys.recurringExpenses(tripId),
    queryFn: () => api.recurringExpenses.list(tripId),
  });

  const groupsQuery = useQuery({
    queryKey: queryKeys.savedSplitGroups(tripId),
    queryFn: () => api.savedSplitGroups.list(tripId),
  });

  const membersQuery = useQuery({
    queryKey: queryKeys.members(tripId),
    queryFn: () => api.members.list(tripId),
  });

  const activeMembers = useMemo(
    () => (membersQuery.data ?? []).filter(m => m.status === 'active'),
    [membersQuery.data],
  );

  const createRecMutation = useMutation({
    mutationFn: () => {
      const minor = parseAmountToMinor(recAmount, currency);
      if (recTitle.trim().length < 2 || !minor || minor <= 0 || !activeMembers[0]) {
        throw new Error('Enter title, valid amount and ensure trip has members.');
      }
      return api.recurringExpenses.create(tripId, {
        title: recTitle.trim(),
        frequency: recFreq,
        interval: 1,
        next_run_at: todayIso(),
        payload: {
          title: recTitle.trim(),
          amount_minor: minor,
          currency,
          transaction_date: todayIso(),
          split_method: 'equal',
          participants: activeMembers.map(m => ({ member_id: m.id })),
          payers: [
            {
              payer_type: 'member',
              member_id: activeMembers[0].id,
              amount_minor: minor,
            },
          ],
        },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.recurringExpenses(tripId),
      });
      setCreateRecOpen(false);
      setRecTitle('');
      setRecAmount('');
      toast.show('Recurring expense created', 'success');
    },
    onError: err => toast.show(errorMessage(err), 'error'),
  });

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
          <AppText variant="title">Shortcuts & automation</AppText>
          <AppText variant="small" color={theme.colors.textMuted}>
            {trip?.name ?? 'Trip presets'}
          </AppText>
        </View>
        {tab === 'recurring' ? (
          <IconButton
            accessibilityLabel="Add recurring expense"
            icon={Plus}
            variant="primary"
            onPress={() => setCreateRecOpen(true)}
          />
        ) : null}
      </View>

      <View style={{ marginBottom: theme.spacing.lg }}>
        <SegmentedControl
          options={TAB_OPTIONS}
          value={tab}
          onChange={setTab}
        />
      </View>

      {tab === 'templates' ? (
        templatesQuery.isPending ? (
          <LoadingView message="Loading templates..." />
        ) : (templatesQuery.data?.length ?? 0) === 0 ? (
          <EmptyState
            icon={Repeat}
            title="No expense templates"
            description="Save an expense as a template inside the Add Expense form to reuse it in one tap."
          />
        ) : (
          <View style={{ gap: theme.spacing.sm }}>
            {templatesQuery.data!.map(tpl => (
              <Card
                key={tpl.id}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <View style={{ flex: 1 }}>
                  <AppText variant="bodyStrong">{tpl.name}</AppText>
                  <AppText variant="small" color={theme.colors.textMuted}>
                    {tpl.payload.title} ·{' '}
                    {formatMinor(
                      tpl.payload.amount_minor,
                      tpl.payload.currency || currency,
                    )}
                  </AppText>
                </View>
                <IconButton
                  accessibilityLabel="Delete template"
                  icon={Trash2}
                  color={theme.colors.danger}
                  size={16}
                  variant="plain"
                  onPress={() =>
                    api.templates
                      .remove(tripId, tpl.id)
                      .then(() =>
                        queryClient.invalidateQueries({
                          queryKey: queryKeys.templates(tripId),
                        }),
                      )
                      .catch(err => toast.show(errorMessage(err), 'error'))
                  }
                />
              </Card>
            ))}
          </View>
        )
      ) : null}

      {tab === 'recurring' ? (
        recurringQuery.isPending ? (
          <LoadingView message="Loading recurring expenses..." />
        ) : (recurringQuery.data?.length ?? 0) === 0 ? (
          <EmptyState
            icon={Repeat}
            title="No recurring expenses"
            description="Schedule daily bike rentals or repeated accommodation charges."
            actionLabel="Add recurring"
            onAction={() => setCreateRecOpen(true)}
          />
        ) : (
          <View style={{ gap: theme.spacing.sm }}>
            {recurringQuery.data!.map(rec => (
              <Card key={rec.id} style={{ gap: theme.spacing.xs }}>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <AppText variant="bodyStrong">{rec.title}</AppText>
                  <Badge
                    label={rec.frequency}
                    tone={rec.is_active ? 'success' : 'neutral'}
                  />
                </View>
                <AppText variant="small" color={theme.colors.textMuted}>
                  {formatMinor(rec.payload.amount_minor, currency)} · Next:{' '}
                  {rec.next_run_at}
                </AppText>
                <View style={{ flexDirection: 'row', gap: theme.spacing.xs }}>
                  <Button
                    icon={Play}
                    label="Run now"
                    size="sm"
                    variant="soft"
                    onPress={() =>
                      api.recurringExpenses
                        .run(tripId, rec.id, todayIso())
                        .then(() => {
                          queryClient.invalidateQueries({
                            queryKey: ['expenses', tripId],
                          });
                          queryClient.invalidateQueries({
                            queryKey: queryKeys.balances(tripId),
                          });
                          toast.show('Expense recorded from schedule', 'success');
                        })
                        .catch(err => toast.show(errorMessage(err), 'error'))
                    }
                  />
                  <IconButton
                    accessibilityLabel="Delete recurring"
                    icon={Trash2}
                    color={theme.colors.danger}
                    size={16}
                    variant="plain"
                    onPress={() =>
                      api.recurringExpenses
                        .remove(tripId, rec.id)
                        .then(() =>
                          queryClient.invalidateQueries({
                            queryKey: queryKeys.recurringExpenses(tripId),
                          }),
                        )
                        .catch(err => toast.show(errorMessage(err), 'error'))
                    }
                  />
                </View>
              </Card>
            ))}
          </View>
        )
      ) : null}

      {tab === 'groups' ? (
        groupsQuery.isPending ? (
          <LoadingView message="Loading split groups..." />
        ) : (groupsQuery.data?.length ?? 0) === 0 ? (
          <EmptyState
            icon={Repeat}
            title="No saved split groups"
            description="Save custom member combinations from the Expense Form split editor."
          />
        ) : (
          <View style={{ gap: theme.spacing.sm }}>
            {groupsQuery.data!.map(g => (
              <Card
                key={g.id}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <View>
                  <AppText variant="bodyStrong">{g.name}</AppText>
                  <AppText variant="caption" color={theme.colors.textMuted}>
                    {g.split_method} · {g.participant_ids.length} members
                  </AppText>
                </View>
                <IconButton
                  accessibilityLabel="Delete group"
                  icon={Trash2}
                  color={theme.colors.danger}
                  size={16}
                  variant="plain"
                  onPress={() =>
                    api.savedSplitGroups
                      .remove(tripId, g.id)
                      .then(() =>
                        queryClient.invalidateQueries({
                          queryKey: queryKeys.savedSplitGroups(tripId),
                        }),
                      )
                      .catch(err => toast.show(errorMessage(err), 'error'))
                  }
                />
              </Card>
            ))}
          </View>
        )
      ) : null}

      <BottomSheet
        visible={createRecOpen}
        onClose={() => setCreateRecOpen(false)}
        title="New recurring expense"
      >
        <View style={{ gap: theme.spacing.md }}>
          <Input
            label="Title"
            placeholder="Daily scooter rental"
            value={recTitle}
            onChangeText={setRecTitle}
            required
          />
          <AmountInput
            label="Amount"
            currency={currency}
            value={recAmount}
            onChangeText={setRecAmount}
            required
          />
          <SelectField
            label="Frequency"
            options={FREQ_OPTIONS}
            value={recFreq}
            onChange={setRecFreq}
            sheetTitle="Frequency"
          />
          <Button
            label="Create schedule"
            loading={createRecMutation.isPending}
            onPress={() => createRecMutation.mutate()}
            fullWidth
          />
        </View>
      </BottomSheet>
    </Screen>
  );
}
