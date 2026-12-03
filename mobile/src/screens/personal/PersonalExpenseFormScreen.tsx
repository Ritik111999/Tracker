import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';

import { api } from '../../api/endpoints';
import { queryKeys } from '../../api/queryKeys';
import type { PaymentMethod } from '../../api/types';
import {
  AmountInput,
  AppText,
  Button,
  Card,
  DateField,
  IconButton,
  Input,
  Screen,
  SelectField,
  type SelectOption,
} from '../../components/ui';
import { todayIso } from '../../lib/date';
import { errorMessage } from '../../lib/format';
import { minorToDecimal, parseAmountToMinor } from '../../lib/money';
import { useToast } from '../../providers/ToastProvider';
import { useTrips } from '../../providers/TripProvider';
import { useTheme } from '../../theme/ThemeProvider';
import type { AppScreenProps } from '../../navigation/types';

const METHODS: SelectOption<PaymentMethod>[] = [
  { value: 'upi', label: 'UPI' },
  { value: 'cash', label: 'Cash' },
  { value: 'debit_card', label: 'Debit card' },
  { value: 'credit_card', label: 'Credit card' },
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'other', label: 'Other' },
];

export function PersonalExpenseFormScreen({
  navigation,
  route,
}: AppScreenProps<'PersonalExpenseForm'>) {
  const theme = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { tripId, personalExpenseId } = route.params;
  const { trips } = useTrips();
  const trip = trips.find(t => t.id === tripId);
  const currency = trip?.currency ?? 'INR';

  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState(0);
  const [merchant, setMerchant] = useState('');
  const [date, setDate] = useState(todayIso());
  const [method, setMethod] = useState<PaymentMethod>('upi');
  const [notes, setNotes] = useState('');
  const [initialized, setInitialized] = useState(false);

  const categoriesQuery = useQuery({
    queryKey: queryKeys.categories(tripId),
    queryFn: () => api.categories.list(tripId),
  });

  const existingQuery = useQuery({
    queryKey: ['personal-expense', tripId, personalExpenseId ?? 0],
    queryFn: () =>
      api.personalExpenses.get(tripId, personalExpenseId as number),
    enabled: personalExpenseId !== undefined,
  });

  useEffect(() => {
    const item = existingQuery.data;
    if (!item || initialized) return;
    setTitle(item.title);
    setAmount(minorToDecimal(item.amount_minor, item.currency));
    setCategoryId(item.category_id ?? 0);
    setMerchant(item.merchant_name ?? '');
    setDate(item.transaction_date);
    setMethod(item.payment_method);
    setNotes(item.notes ?? '');
    setInitialized(true);
  }, [existingQuery.data, initialized]);

  const mutation = useMutation({
    mutationFn: () => {
      if (title.trim().length < 2) {
        throw new Error('Give your expense a title.');
      }
      const minor = parseAmountToMinor(amount, currency);
      if (!minor || minor <= 0) {
        throw new Error('Enter an amount greater than zero.');
      }
      const payload = {
        title: title.trim(),
        amount_minor: minor,
        currency,
        category_id: categoryId > 0 ? categoryId : null,
        merchant_name: merchant.trim() || null,
        transaction_date: date,
        payment_method: method,
        notes: notes.trim() || null,
      };
      return personalExpenseId
        ? api.personalExpenses.update(tripId, personalExpenseId, payload)
        : api.personalExpenses.create(tripId, payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['personal-expenses', tripId] });
      queryClient.invalidateQueries({ queryKey: queryKeys.budgets(tripId) });
      toast.show(
        personalExpenseId
          ? 'Personal expense updated'
          : 'Personal expense saved',
        'success',
      );
      navigation.goBack();
    },
    onError: err => toast.show(errorMessage(err), 'error'),
  });

  const categoryOptions: SelectOption<number>[] = [
    { value: 0, label: 'Uncategorised' },
    ...(categoriesQuery.data ?? []).map(c => ({
      value: c.id,
      label: c.name,
      color: c.color,
    })),
  ];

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
        <AppText variant="title">
          {personalExpenseId ? 'Edit personal expense' : 'New personal expense'}
        </AppText>
      </View>

      <Card style={{ gap: theme.spacing.md, marginBottom: theme.spacing.xl }}>
        <Input
          label="Title"
          placeholder="Souvenirs at Mapusa Market"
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
          label="Category"
          options={categoryOptions}
          value={categoryId}
          onChange={setCategoryId}
          sheetTitle="Category"
        />
        <DateField label="Date" value={date} onChange={setDate} required />
        <SelectField
          label="Payment method"
          options={METHODS}
          value={method}
          onChange={setMethod}
          sheetTitle="Payment method"
        />
        <Input
          label="Merchant (optional)"
          value={merchant}
          onChangeText={setMerchant}
        />
        <Input
          label="Notes (optional)"
          value={notes}
          onChangeText={setNotes}
          multiline
        />
      </Card>

      <Button
        label={personalExpenseId ? 'Save changes' : 'Save personal expense'}
        loading={mutation.isPending}
        onPress={() => mutation.mutate()}
        size="lg"
        fullWidth
      />
    </Screen>
  );
}
