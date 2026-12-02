import React from 'react';
import { Pressable, View } from 'react-native';

import type { Expense } from '../../api/types';
import { formatShortDate } from '../../lib/date';
import { formatMinor } from '../../lib/money';
import { categoryIcon } from '../../lib/icons';
import { useTheme } from '../../theme/ThemeProvider';
import { AppText } from '../ui/AppText';

interface ExpenseRowProps {
  expense: Expense;
  currency: string;
  onPress?: () => void;
}

export function ExpenseRow({ expense, currency, onPress }: ExpenseRowProps) {
  const theme = useTheme();
  const Icon = categoryIcon(expense.category?.icon);
  const accent = expense.category?.color ?? theme.colors.primary;
  const payer = expense.payers?.[0]?.display_name;
  const refunded =
    expense.refunded_minor > 0
      ? ` · ${formatMinor(expense.refunded_minor, expense.base_currency)} refunded`
      : '';

  const content = (
    <>
      <View
        style={{
          alignItems: 'center',
          backgroundColor: `${accent}1A`,
          borderRadius: theme.radii.md,
          height: 44,
          justifyContent: 'center',
          width: 44,
        }}
      >
        <Icon color={accent} size={20} strokeWidth={2} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="bodyStrong" numberOfLines={1}>
          {expense.title}
        </AppText>
        <AppText variant="small" color={theme.colors.textMuted} numberOfLines={1}>
          {[expense.category?.name, payer].filter(Boolean).join(' · ') || 'No category'}
          {'  ·  '}
          {formatShortDate(expense.transaction_date)}
        </AppText>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 2 }}>
        <AppText variant="bodyStrong">
          {formatMinor(
            expense.base_amount_minor,
            expense.base_currency || currency,
          )}
        </AppText>
        {expense.status === 'draft' ? (
          <AppText variant="caption" color={theme.colors.warning}>
            Draft
          </AppText>
        ) : expense.refunded_minor > 0 ? (
          <AppText variant="caption" color={theme.colors.textSubtle}>
            {refunded.replace(' · ', '')}
          </AppText>
        ) : null}
      </View>
    </>
  );

  if (!onPress) {
    return (
      <View
        style={{
          alignItems: 'center',
          flexDirection: 'row',
          gap: theme.spacing.md,
          paddingVertical: theme.spacing.sm,
        }}
      >
        {content}
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        {
          alignItems: 'center',
          flexDirection: 'row',
          gap: theme.spacing.md,
          opacity: pressed ? 0.7 : 1,
          paddingVertical: theme.spacing.sm,
        },
      ]}
    >
      {content}
    </Pressable>
  );
}
