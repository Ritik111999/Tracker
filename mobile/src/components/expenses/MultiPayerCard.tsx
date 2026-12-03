import { Users, Wallet } from 'lucide-react-native';
import React from 'react';
import { View } from 'react-native';

import type { TripMember } from '../../api/types';
import { formatMinor, minorToDecimal, parseAmountToMinor } from '../../lib/money';
import { useTheme } from '../../theme/ThemeProvider';
import {
  AmountInput,
  AppText,
  Avatar,
  Badge,
  Card,
  Chip,
  SelectField,
  SwitchRow,
  type SelectOption,
} from '../ui';

export interface MultiPayerCardProps {
  members: TripMember[];
  currency: string;
  totalMinor: number | null;
  multiPayerMode: boolean;
  onToggleMultiPayer: (enabled: boolean) => void;
  singlePayerId: number | null;
  onSelectSinglePayer: (memberId: number) => void;
  payerAmounts: Record<number, string>;
  onChangePayerAmount: (memberId: number, value: string) => void;
  payFromFund: boolean;
  fundAvailableMinor: number | null;
  fundAmount: string;
  onToggleFund: (enabled: boolean) => void;
  onChangeFundAmount: (value: string) => void;
  error?: string;
}

export function MultiPayerCard({
  members,
  currency,
  totalMinor,
  multiPayerMode,
  onToggleMultiPayer,
  singlePayerId,
  onSelectSinglePayer,
  payerAmounts,
  onChangePayerAmount,
  payFromFund,
  fundAvailableMinor,
  fundAmount,
  onToggleFund,
  onChangeFundAmount,
  error,
}: MultiPayerCardProps) {
  const theme = useTheme();

  const memberOptions: SelectOption<number>[] = members.map(member => ({
    value: member.id,
    label: member.display_name,
    description: member.is_placeholder ? 'Guest member' : member.role,
  }));

  const fundMinor = payFromFund
    ? parseAmountToMinor(fundAmount, currency) ?? 0
    : 0;
  const memberAllocated = members.reduce((sum, m) => {
    const val = parseAmountToMinor(payerAmounts[m.id] ?? '', currency);
    return sum + (val && val > 0 ? val : 0);
  }, 0);
  const totalAllocated = memberAllocated + fundMinor;
  const remaining = totalMinor !== null ? totalMinor - totalAllocated : 0;

  return (
    <Card style={{ gap: theme.spacing.md, marginBottom: theme.spacing.lg }}>
      <View
        style={{
          alignItems: 'center',
          flexDirection: 'row',
          justifyContent: 'space-between',
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Users color={theme.colors.primary} size={17} />
          <AppText variant="subheading">Paid by</AppText>
        </View>
        <Chip
          label={multiPayerMode ? 'Multiple payers' : 'Single payer'}
          selected={multiPayerMode}
          onPress={() => onToggleMultiPayer(!multiPayerMode)}
        />
      </View>

      {!multiPayerMode && !payFromFund ? (
        <SelectField
          options={memberOptions}
          value={singlePayerId}
          onChange={onSelectSinglePayer}
          placeholder="Select payer"
          sheetTitle="Who paid?"
          error={error}
        />
      ) : (
        <View style={{ gap: theme.spacing.sm }}>
          {totalMinor !== null && totalMinor > 0 ? (
            <View
              style={{
                alignItems: 'center',
                flexDirection: 'row',
                justifyContent: 'space-between',
              }}
            >
              <AppText variant="small" color={theme.colors.textMuted}>
                Allocated {formatMinor(totalAllocated, currency)} /{' '}
                {formatMinor(totalMinor, currency)}
              </AppText>
              <Badge
                label={
                  remaining === 0
                    ? 'Matched'
                    : remaining > 0
                      ? `${formatMinor(remaining, currency)} left`
                      : `${formatMinor(Math.abs(remaining), currency)} over`
                }
                tone={remaining === 0 ? 'success' : 'warning'}
              />
            </View>
          ) : null}

          {multiPayerMode
            ? members.map(member => (
                <View
                  key={member.id}
                  style={{
                    alignItems: 'center',
                    flexDirection: 'row',
                    gap: theme.spacing.sm,
                  }}
                >
                  <Avatar
                    name={member.display_name}
                    size={32}
                    uri={member.avatar_url}
                  />
                  <AppText
                    variant="bodyStrong"
                    numberOfLines={1}
                    style={{ flex: 1 }}
                  >
                    {member.display_name}
                  </AppText>
                  <View style={{ width: 130 }}>
                    <AmountInput
                      currency={currency}
                      value={payerAmounts[member.id] ?? ''}
                      onChangeText={val => onChangePayerAmount(member.id, val)}
                      placeholder="0"
                    />
                  </View>
                </View>
              ))
            : singlePayerId !== null && (
                <SelectField
                  label="Member payer (remainder)"
                  options={memberOptions}
                  value={singlePayerId}
                  onChange={onSelectSinglePayer}
                  sheetTitle="Select member payer"
                />
              )}
        </View>
      )}

      {fundAvailableMinor !== null ? (
        <View
          style={{
            borderTopColor: theme.colors.border,
            borderTopWidth: 1,
            paddingTop: theme.spacing.sm,
            gap: theme.spacing.sm,
          }}
        >
          <SwitchRow
            title="Pay from Shared Trip Fund"
            subtitle={`Available: ${formatMinor(fundAvailableMinor, currency)}`}
            value={payFromFund}
            onValueChange={enabled => {
              onToggleFund(enabled);
              if (
                enabled &&
                !fundAmount &&
                totalMinor !== null &&
                totalMinor > 0
              ) {
                const cap = Math.min(totalMinor, fundAvailableMinor);
                onChangeFundAmount(minorToDecimal(cap, currency));
              }
            }}
          />
          {payFromFund ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Wallet color={theme.colors.info} size={18} />
              <View style={{ flex: 1 }}>
                <AmountInput
                  label="Amount from trip fund"
                  currency={currency}
                  value={fundAmount}
                  onChangeText={onChangeFundAmount}
                />
              </View>
            </View>
          ) : null}
        </View>
      ) : null}

      {error && (multiPayerMode || payFromFund) ? (
        <AppText variant="small" color={theme.colors.danger}>
          {error}
        </AppText>
      ) : null}
    </Card>
  );
}
