import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Plus, RotateCcw, ShieldAlert } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';

import { api } from '../../api/endpoints';
import { queryKeys } from '../../api/queryKeys';
import type { Deposit } from '../../api/types';
import {
  AmountInput,
  AppText,
  Badge,
  BottomSheet,
  Button,
  Card,
  DateField,
  EmptyState,
  ErrorState,
  IconButton,
  Input,
  LoadingView,
  Screen,
  SelectField,
  type SelectOption,
} from '../../components/ui';
import { formatDisplayDate, todayIso } from '../../lib/date';
import { errorMessage } from '../../lib/format';
import { formatMinor, parseAmountToMinor } from '../../lib/money';
import { useToast } from '../../providers/ToastProvider';
import { useTrips } from '../../providers/TripProvider';
import { useTheme } from '../../theme/ThemeProvider';
import type { AppScreenProps } from '../../navigation/types';

export function DepositsScreen({
  navigation,
  route,
}: AppScreenProps<'Deposits'>) {
  const theme = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { tripId } = route.params;
  const { trips } = useTrips();
  const trip = trips.find(t => t.id === tripId);
  const currency = trip?.currency ?? 'INR';

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [paidBy, setPaidBy] = useState<number | null>(null);
  const [depositDate, setDepositDate] = useState(todayIso());
  const [notes, setNotes] = useState('');

  const [actionTarget, setActionTarget] = useState<{
    deposit: Deposit;
    kind: 'return' | 'forfeit';
  } | null>(null);
  const [actionAmount, setActionAmount] = useState('');
  const [actionReason, setActionReason] = useState('');

  const depositsQuery = useQuery({
    queryKey: ['deposits', tripId],
    queryFn: () => api.deposits.list(tripId, { per_page: 50 }),
  });

  const membersQuery = useQuery({
    queryKey: queryKeys.members(tripId),
    queryFn: () => api.members.list(tripId),
  });

  const members = useMemo(
    () => (membersQuery.data ?? []).filter(m => m.status === 'active'),
    [membersQuery.data],
  );
  const memberOptions: SelectOption<number>[] = members.map(m => ({
    value: m.id,
    label: m.display_name,
  }));

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['deposits', tripId] });
    queryClient.invalidateQueries({ queryKey: queryKeys.balances(tripId) });
    queryClient.invalidateQueries({ queryKey: ['expenses', tripId] });
    queryClient.invalidateQueries({ queryKey: queryKeys.dashboard(tripId) });
  };

  const createMutation = useMutation({
    mutationFn: () => {
      const minor = parseAmountToMinor(amount, currency);
      if (title.trim().length < 2 || !minor || minor <= 0 || !paidBy) {
        throw new Error('Enter title, payer and deposit amount.');
      }
      return api.deposits.create(tripId, {
        title: title.trim(),
        amount_minor: minor,
        currency,
        paid_by_member_id: paidBy,
        deposit_date: depositDate,
        notes: notes.trim() || null,
      });
    },
    onSuccess: () => {
      invalidate();
      setCreateOpen(false);
      setTitle('');
      setAmount('');
      setNotes('');
      toast.show('Security deposit recorded', 'success');
    },
    onError: err => toast.show(errorMessage(err), 'error'),
  });

  const resolveMutation = useMutation({
    mutationFn: () => {
      if (!actionTarget) {
        throw new Error('No deposit selected');
      }
      const minor = parseAmountToMinor(actionAmount, currency);
      if (!minor || minor <= 0) {
        throw new Error('Enter a valid amount.');
      }
      if (actionTarget.kind === 'return') {
        return api.deposits.recordReturn(tripId, actionTarget.deposit.id, {
          amount_minor: minor,
          refund_date: todayIso(),
          reason: actionReason.trim() || null,
        });
      }
      return api.deposits.forfeit(tripId, actionTarget.deposit.id, {
        amount_minor: minor,
        transaction_date: todayIso(),
        notes: actionReason.trim() || null,
      });
    },
    onSuccess: () => {
      invalidate();
      setActionTarget(null);
      setActionAmount('');
      setActionReason('');
      toast.show('Deposit updated', 'success');
    },
    onError: err => toast.show(errorMessage(err), 'error'),
  });

  const deposits = depositsQuery.data?.data ?? [];

  return (
    <Screen
      scroll
      refreshing={depositsQuery.isRefetching}
      onRefresh={() => depositsQuery.refetch()}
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
          <AppText variant="title">Deposits</AppText>
          <AppText variant="small" color={theme.colors.textMuted}>
            Refundable advances tracked separately from spend
          </AppText>
        </View>
        <IconButton
          accessibilityLabel="Add deposit"
          icon={Plus}
          variant="primary"
          onPress={() => {
            if (!paidBy && members[0]) {
              setPaidBy(members[0].id);
            }
            setCreateOpen(true);
          }}
        />
      </View>

      {depositsQuery.isPending ? (
        <LoadingView message="Loading deposits..." />
      ) : depositsQuery.isError ? (
        <ErrorState
          error={depositsQuery.error}
          onRetry={() => depositsQuery.refetch()}
        />
      ) : deposits.length === 0 ? (
        <EmptyState
          icon={ShieldAlert}
          title="No deposits recorded"
          description="Track hotel or scooter security deposits separately until returned or forfeited."
          actionLabel="Record deposit"
          onAction={() => {
            if (!paidBy && members[0]) {
              setPaidBy(members[0].id);
            }
            setCreateOpen(true);
          }}
        />
      ) : (
        <View style={{ gap: theme.spacing.md }}>
          {deposits.map(dep => (
            <Card key={dep.id} style={{ gap: theme.spacing.xs }}>
              <View
                style={{
                  alignItems: 'center',
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                }}
              >
                <AppText variant="bodyStrong" style={{ flex: 1 }}>
                  {dep.title}
                </AppText>
                <AppText variant="subheading">
                  {formatMinor(dep.amount_minor, dep.currency)}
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
                  Paid by {dep.paid_by?.display_name ?? 'Member'} ·{' '}
                  {formatDisplayDate(dep.deposit_date)}
                </AppText>
                <Badge
                  label={dep.status}
                  tone={
                    dep.status === 'returned'
                      ? 'success'
                      : dep.status === 'forfeited'
                        ? 'danger'
                        : 'warning'
                  }
                />
              </View>
              <AppText variant="caption" color={theme.colors.textMuted}>
                Held: {formatMinor(dep.held_amount_minor, dep.currency)} ·
                Returned: {formatMinor(dep.returned_amount_minor, dep.currency)}{' '}
                · Forfeited:{' '}
                {formatMinor(dep.forfeited_amount_minor, dep.currency)}
              </AppText>
              {dep.held_amount_minor > 0 ? (
                <View
                  style={{
                    flexDirection: 'row',
                    gap: theme.spacing.xs,
                    marginTop: theme.spacing.xs,
                  }}
                >
                  <Button
                    icon={RotateCcw}
                    label="Record return"
                    size="sm"
                    variant="soft"
                    onPress={() => {
                      setActionTarget({ deposit: dep, kind: 'return' });
                      setActionAmount(String(dep.held_amount_minor / 100));
                    }}
                    style={{ flex: 1 }}
                  />
                  <Button
                    label="Forfeit to expense"
                    size="sm"
                    variant="outline"
                    onPress={() => {
                      setActionTarget({ deposit: dep, kind: 'forfeit' });
                      setActionAmount(String(dep.held_amount_minor / 100));
                    }}
                    style={{ flex: 1 }}
                  />
                </View>
              ) : null}
            </Card>
          ))}
        </View>
      )}

      <BottomSheet
        visible={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Record security deposit"
      >
        <View style={{ gap: theme.spacing.md }}>
          <Input
            label="Title"
            placeholder="Scooter security deposit"
            value={title}
            onChangeText={setTitle}
            required
          />
          <AmountInput
            label="Amount"
            currency={currency}
            value={amount}
            onChangeText={setAmount}
            required
          />
          <SelectField
            label="Paid by"
            options={memberOptions}
            value={paidBy}
            onChange={setPaidBy}
            sheetTitle="Who paid the deposit?"
          />
          <DateField
            label="Date"
            value={depositDate}
            onChange={setDepositDate}
            required
          />
          <Input
            label="Notes (optional)"
            value={notes}
            onChangeText={setNotes}
          />
          <Button
            label="Save deposit"
            loading={createMutation.isPending}
            onPress={() => createMutation.mutate()}
            fullWidth
          />
        </View>
      </BottomSheet>

      <BottomSheet
        visible={actionTarget !== null}
        onClose={() => setActionTarget(null)}
        title={
          actionTarget?.kind === 'return'
            ? 'Record deposit return'
            : 'Forfeit deposit as expense'
        }
      >
        <View style={{ gap: theme.spacing.md }}>
          <AmountInput
            label="Amount"
            currency={currency}
            value={actionAmount}
            onChangeText={setActionAmount}
            required
          />
          <Input
            label="Reason / notes"
            placeholder={
              actionTarget?.kind === 'return'
                ? 'Returned in full at checkout'
                : 'Damage / cleaning deduction'
            }
            value={actionReason}
            onChangeText={setActionReason}
          />
          <Button
            label={
              actionTarget?.kind === 'return'
                ? 'Confirm return'
                : 'Convert to expense'
            }
            loading={resolveMutation.isPending}
            onPress={() => resolveMutation.mutate()}
            fullWidth
          />
        </View>
      </BottomSheet>
    </Screen>
  );
}
