import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  RotateCcw,
  Wallet,
} from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Alert, View } from 'react-native';

import { api } from '../../api/endpoints';
import { queryKeys } from '../../api/queryKeys';
import {
  AmountInput,
  AppText,
  Badge,
  BottomSheet,
  Button,
  Card,
  Divider,
  ErrorState,
  IconButton,
  Input,
  LoadingView,
  Screen,
  SectionHeader,
  SelectField,
  type SelectOption,
} from '../../components/ui';
import { formatDisplayDate } from '../../lib/date';
import { errorMessage } from '../../lib/format';
import { formatMinor, parseAmountToMinor } from '../../lib/money';
import { useToast } from '../../providers/ToastProvider';
import { useTheme } from '../../theme/ThemeProvider';
import type { AppScreenProps } from '../../navigation/types';

export function FundScreen({ navigation, route }: AppScreenProps<'Fund'>) {
  const theme = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { tripId } = route.params;

  const [mode, setMode] = useState<'contribute' | 'withdraw' | null>(null);
  const [memberId, setMemberId] = useState<number | null>(null);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');

  const fundQuery = useQuery({
    queryKey: queryKeys.fund(tripId),
    queryFn: () => api.fund.show(tripId),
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
    queryClient.invalidateQueries({ queryKey: queryKeys.fund(tripId) });
    queryClient.invalidateQueries({ queryKey: queryKeys.dashboard(tripId) });
  };

  const actionMutation = useMutation({
    mutationFn: () => {
      const currency = fundQuery.data?.currency ?? 'INR';
      const minor = parseAmountToMinor(amount, currency);
      if (!minor || minor <= 0) {
        throw new Error('Enter an amount greater than zero.');
      }
      if (mode === 'contribute') {
        return api.fund.contribute(tripId, {
          member_id: memberId ?? undefined,
          amount_minor: minor,
          note: note.trim() || null,
        });
      }
      return api.fund.withdraw(tripId, {
        member_id: memberId,
        amount_minor: minor,
        note: note.trim() || null,
      });
    },
    onSuccess: () => {
      invalidate();
      setMode(null);
      setAmount('');
      setNote('');
      toast.show('Trip fund updated', 'success');
    },
    onError: err => toast.show(errorMessage(err), 'error'),
  });

  const refundUnusedFund = () => {
    const data = fundQuery.data;
    if (!data || data.available_minor <= 0) return;
    const positivePositions = data.positions.filter(p => p.amount_minor > 0);
    if (positivePositions.length === 0) return;

    // Distribute available_minor proportionally to positive positions
    const totalPos = positivePositions.reduce((s, p) => s + p.amount_minor, 0);
    let left = data.available_minor;
    const allocations = positivePositions.map((p, idx) => {
      const share =
        idx === positivePositions.length - 1
          ? left
          : Math.round((data.available_minor * p.amount_minor) / totalPos);
      left -= share;
      return { member_id: p.member_id, amount_minor: Math.max(0, share) };
    });

    Alert.alert(
      'Refund remaining fund?',
      `Distributes ${formatMinor(
        data.available_minor,
        data.currency,
      )} back to contributors.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Refund all',
          onPress: () =>
            api.fund
              .refund(tripId, { allocations, note: 'Unused fund reconciliation' })
              .then(() => {
                invalidate();
                toast.show('Unused fund refunded', 'success');
              })
              .catch(err => toast.show(errorMessage(err), 'error')),
        },
      ],
    );
  };

  if (fundQuery.isPending) {
    return <LoadingView message="Loading shared trip fund..." />;
  }

  if (fundQuery.isError || !fundQuery.data) {
    return (
      <Screen>
        <ErrorState
          error={fundQuery.error}
          onRetry={() => fundQuery.refetch()}
        />
      </Screen>
    );
  }

  const data = fundQuery.data;

  return (
    <Screen
      scroll
      refreshing={fundQuery.isRefetching}
      onRefresh={() => fundQuery.refetch()}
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
          <AppText variant="title">{data.fund.name || 'Shared fund'}</AppText>
          <AppText variant="small" color={theme.colors.textMuted}>
            Pooled advance ledger · {data.currency}
          </AppText>
        </View>
      </View>

      <Card tone="primary" style={{ gap: theme.spacing.sm, marginBottom: theme.spacing.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Wallet color={theme.colors.primary} size={18} />
          <AppText variant="caption" color={theme.colors.textMuted}>
            AVAILABLE POOL BALANCE
          </AppText>
        </View>
        <AppText variant="display">
          {formatMinor(data.available_minor, data.currency)}
        </AppText>
        <AppText variant="small" color={theme.colors.textMuted}>
          Contributed {formatMinor(data.contributed_minor, data.currency)} · Spent{' '}
          {formatMinor(data.spent_minor, data.currency)}
        </AppText>

        <View style={{ flexDirection: 'row', gap: theme.spacing.xs, marginTop: 4 }}>
          <Button
            icon={ArrowDownLeft}
            label="Contribute"
            size="sm"
            onPress={() => setMode('contribute')}
            style={{ flex: 1 }}
          />
          <Button
            icon={ArrowUpRight}
            label="Withdraw"
            size="sm"
            variant="outline"
            onPress={() => setMode('withdraw')}
            style={{ flex: 1 }}
          />
          {data.available_minor > 0 ? (
            <Button
              icon={RotateCcw}
              label="Refund"
              size="sm"
              variant="soft"
              onPress={refundUnusedFund}
            />
          ) : null}
        </View>
      </Card>

      {data.positions.length > 0 ? (
        <>
          <SectionHeader title="Remaining ownership" />
          <Card style={{ marginBottom: theme.spacing.xl }}>
            {data.positions.map((pos, idx) => (
              <View key={pos.member_id}>
                {idx > 0 ? <Divider /> : null}
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    paddingVertical: theme.spacing.sm,
                  }}
                >
                  <AppText variant="bodyStrong">{pos.display_name}</AppText>
                  <AppText variant="bodyStrong" color={theme.colors.primary}>
                    {formatMinor(pos.amount_minor, data.currency)}
                  </AppText>
                </View>
              </View>
            ))}
          </Card>
        </>
      ) : null}

      <SectionHeader title="Fund ledger" />
      <Card>
        {data.transactions.length === 0 ? (
          <AppText variant="small" color={theme.colors.textMuted}>
            No fund transactions yet.
          </AppText>
        ) : (
          data.transactions.map((tx, idx) => (
            <View key={tx.id}>
              {idx > 0 ? <Divider /> : null}
              <View
                style={{
                  alignItems: 'center',
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  paddingVertical: theme.spacing.sm,
                }}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Badge
                      label={tx.type}
                      tone={
                        tx.type === 'contribution'
                          ? 'success'
                          : tx.type === 'expense'
                            ? 'info'
                            : 'warning'
                      }
                    />
                    {tx.member ? (
                      <AppText variant="smallStrong">
                        {tx.member.display_name}
                      </AppText>
                    ) : null}
                  </View>
                  <AppText variant="caption" color={theme.colors.textMuted}>
                    {tx.note || formatDisplayDate(tx.created_at)}
                  </AppText>
                </View>
                <AppText variant="bodyStrong">
                  {formatMinor(tx.amount_minor, data.currency)}
                </AppText>
              </View>
            </View>
          ))
        )}
      </Card>

      <BottomSheet
        visible={mode !== null}
        onClose={() => setMode(null)}
        title={mode === 'contribute' ? 'Add contribution' : 'Withdraw from fund'}
      >
        <View style={{ gap: theme.spacing.md }}>
          <SelectField
            label="Member"
            options={memberOptions}
            value={memberId}
            onChange={setMemberId}
            placeholder="Select member"
            sheetTitle="Select member"
          />
          <AmountInput
            label="Amount"
            currency={data.currency}
            value={amount}
            onChangeText={setAmount}
            required
          />
          <Input
            label="Note (optional)"
            placeholder="Advance pool contribution"
            value={note}
            onChangeText={setNote}
          />
          <Button
            label={mode === 'contribute' ? 'Record contribution' : 'Withdraw'}
            loading={actionMutation.isPending}
            onPress={() => actionMutation.mutate()}
            fullWidth
          />
        </View>
      </BottomSheet>
    </Screen>
  );
}
