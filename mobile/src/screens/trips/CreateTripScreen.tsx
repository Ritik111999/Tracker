import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, MapPin, Plane, X } from 'lucide-react-native';
import React, { useState } from 'react';
import { View } from 'react-native';

import { api } from '../../api/endpoints';
import { queryKeys } from '../../api/queryKeys';
import {
  AmountInput,
  AppText,
  Button,
  Card,
  DateField,
  IconButton,
  Input,
  Screen,
  SectionHeader,
  SelectField,
  type SelectOption,
} from '../../components/ui';
import { DEFAULT_CURRENCY, DEFAULT_TIMEZONE } from '../../config';
import { todayIso, addDaysIso } from '../../lib/date';
import { formatMinor, parseAmountToMinor, SUPPORTED_CURRENCIES } from '../../lib/money';
import { errorMessage } from '../../lib/format';
import { useToast } from '../../providers/ToastProvider';
import { useTrips } from '../../providers/TripProvider';
import { useTheme } from '../../theme/ThemeProvider';
import type { AppScreenProps } from '../../navigation/types';

const CURRENCY_OPTIONS: SelectOption<string>[] = SUPPORTED_CURRENCIES.map(
  code => ({ value: code, label: code }),
);

export function CreateTripScreen({
  navigation,
  route,
}: AppScreenProps<'CreateTrip'>) {
  const theme = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { selectTrip } = useTrips();
  const template = route.params?.template;
  const initialCurrency = template?.currency ?? DEFAULT_CURRENCY;

  const [name, setName] = useState(template?.name ?? '');
  const [destination, setDestination] = useState(template?.destination ?? '');
  const [description, setDescription] = useState(template?.description ?? '');
  const [startDate, setStartDate] = useState(todayIso());
  const [endDate, setEndDate] = useState(addDaysIso(todayIso(), 3));
  const [currency, setCurrency] = useState(initialCurrency);
  const [budget, setBudget] = useState(
    template?.planned_budget_minor
      ? String(template.planned_budget_minor / 100)
      : '',
  );
  const [perPersonBudget, setPerPersonBudget] = useState(
    template?.per_person_budget_minor
      ? String(template.per_person_budget_minor / 100)
      : '',
  );
  const [errors, setErrors] = useState<Record<string, string>>({});

  const mutation = useMutation({
    mutationFn: async () => {
      const nextErrors: Record<string, string> = {};
      if (name.trim().length < 2) {
        nextErrors.name = 'Give your trip a name';
      }
      if (destination.trim().length < 2) {
        nextErrors.destination = 'Where are you going?';
      }
      if (endDate < startDate) {
        nextErrors.endDate = 'End date must be after the start date';
      }

      const budgetMinor = budget ? parseAmountToMinor(budget, currency) : null;
      if (budget && budgetMinor === null) {
        nextErrors.budget = 'Enter a valid budget';
      }
      const perPersonMinor = perPersonBudget
        ? parseAmountToMinor(perPersonBudget, currency)
        : null;
      if (perPersonBudget && perPersonMinor === null) {
        nextErrors.perPersonBudget = 'Enter a valid per-person budget';
      }

      if (Object.keys(nextErrors).length > 0) {
        setErrors(nextErrors);
        throw new Error('Please fix the highlighted fields.');
      }

      setErrors({});

      return api.trips.create({
        name: name.trim(),
        destination: destination.trim(),
        description: description.trim() || undefined,
        start_date: startDate,
        end_date: endDate,
        currency,
        timezone: template?.timezone ?? DEFAULT_TIMEZONE,
        planned_budget_minor: budgetMinor,
        per_person_budget_minor: perPersonMinor,
      });
    },
    onSuccess: trip => {
      queryClient.invalidateQueries({ queryKey: queryKeys.trips.all });
      selectTrip(trip.id).catch(() => undefined);
      toast.show('Trip created', 'success');
      navigation.goBack();
    },
    onError: error => {
      toast.show(errorMessage(error), 'error');
    },
  });

  return (
    <Screen scroll>
      <View
        style={{
          alignItems: 'center',
          flexDirection: 'row',
          justifyContent: 'space-between',
          marginBottom: theme.spacing.lg,
        }}
      >
        <View>
          <AppText variant="title">New trip</AppText>
          <AppText variant="small" color={theme.colors.textMuted}>
            Set the stage for shared spending
          </AppText>
        </View>
        <IconButton
          accessibilityLabel="Close"
          icon={X}
          onPress={() => navigation.goBack()}
          variant="surface"
        />
      </View>

      <Card style={{ gap: theme.spacing.md, marginBottom: theme.spacing.lg }}>
        <Input
          label="Trip name"
          placeholder="Goa with the gang"
          required
          value={name}
          onChangeText={setName}
          error={errors.name}
          leftAccessory={
            <Plane color={theme.colors.textSubtle} size={18} strokeWidth={2} />
          }
        />
        <Input
          label="Destination"
          placeholder="North Goa"
          required
          value={destination}
          onChangeText={setDestination}
          error={errors.destination}
          leftAccessory={
            <MapPin color={theme.colors.textSubtle} size={18} strokeWidth={2} />
          }
        />
        <Input
          label="Description"
          placeholder="Optional notes about the trip"
          value={description}
          onChangeText={setDescription}
          multiline
        />
      </Card>

      <SectionHeader title="Dates & money" />
      <Card style={{ gap: theme.spacing.md, marginBottom: theme.spacing.lg }}>
        <View style={{ flexDirection: 'row', gap: theme.spacing.md }}>
          <View style={{ flex: 1 }}>
            <DateField
              label="Start date"
              required
              value={startDate}
              onChange={date => {
                setStartDate(date);
                if (date > endDate) {
                  setEndDate(date);
                }
              }}
            />
          </View>
          <View style={{ flex: 1 }}>
            <DateField
              label="End date"
              required
              value={endDate}
              onChange={setEndDate}
              error={errors.endDate}
            />
          </View>
        </View>
        <SelectField
          label="Trip currency"
          options={CURRENCY_OPTIONS}
          value={currency}
          onChange={setCurrency}
          required
          sheetTitle="Trip currency"
        />
        <AmountInput
          label="Planned group budget (optional)"
          currency={currency}
          value={budget}
          onChangeText={setBudget}
          error={errors.budget}
          helper={
            budget && parseAmountToMinor(budget, currency) !== null
              ? `Group budget ${formatMinor(
                  parseAmountToMinor(budget, currency) as number,
                  currency,
                )}`
              : 'Leave blank to budget later'
          }
        />
        <AmountInput
          label="Per-person budget (optional)"
          currency={currency}
          value={perPersonBudget}
          onChangeText={setPerPersonBudget}
          error={errors.perPersonBudget}
          helper="Optional individual spending target per traveller"
        />
      </Card>

      <Card tone="muted" style={{ marginBottom: theme.spacing.lg }}>
        <View
          style={{
            alignItems: 'center',
            flexDirection: 'row',
            gap: theme.spacing.sm,
          }}
        >
          <CalendarDays color={theme.colors.textMuted} size={18} />
          <AppText variant="small" color={theme.colors.textMuted} style={{ flex: 1 }}>
            You can invite members, add a fund and set category budgets after
            creating the trip.
          </AppText>
        </View>
      </Card>

      <Button
        label="Create trip"
        loading={mutation.isPending}
        onPress={() => mutation.mutate()}
        size="lg"
        fullWidth
      />
    </Screen>
  );
}
