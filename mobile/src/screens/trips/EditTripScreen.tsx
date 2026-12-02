import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CopyPlus, MapPin, Plane } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';

import { api } from '../../api/endpoints';
import { queryKeys } from '../../api/queryKeys';
import {
  AmountInput,
  AppText,
  Button,
  Card,
  DateField,
  ErrorState,
  IconButton,
  Input,
  LoadingView,
  Screen,
  SectionHeader,
  SelectField,
  type SelectOption,
} from '../../components/ui';
import { errorMessage } from '../../lib/format';
import {
  minorToDecimal,
  parseAmountToMinor,
  SUPPORTED_CURRENCIES,
} from '../../lib/money';
import { useToast } from '../../providers/ToastProvider';
import { useTheme } from '../../theme/ThemeProvider';
import type { AppScreenProps } from '../../navigation/types';

const CURRENCY_OPTIONS: SelectOption<string>[] = SUPPORTED_CURRENCIES.map(
  code => ({ value: code, label: code }),
);

export function EditTripScreen({
  navigation,
  route,
}: AppScreenProps<'EditTrip'>) {
  const theme = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { tripId } = route.params;

  const tripQuery = useQuery({
    queryKey: queryKeys.trips.detail(tripId),
    queryFn: () => api.trips.get(tripId),
  });

  const trip = tripQuery.data;
  const [name, setName] = useState('');
  const [destination, setDestination] = useState('');
  const [description, setDescription] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [currency, setCurrency] = useState('INR');
  const [budget, setBudget] = useState('');
  const [perPersonBudget, setPerPersonBudget] = useState('');
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    if (!trip || initialized) {
      return;
    }
    setName(trip.name);
    setDestination(trip.destination);
    setDescription(trip.description ?? '');
    setStartDate(trip.start_date);
    setEndDate(trip.end_date);
    setCurrency(trip.currency);
    setBudget(
      trip.planned_budget_minor !== null
        ? minorToDecimal(trip.planned_budget_minor, trip.currency)
        : '',
    );
    setPerPersonBudget(
      trip.per_person_budget_minor !== null
        ? minorToDecimal(trip.per_person_budget_minor, trip.currency)
        : '',
    );
    setInitialized(true);
  }, [initialized, trip]);

  const mutation = useMutation({
    mutationFn: async () => {
      if (name.trim().length < 2) {
        throw new Error('Trip name must be at least 2 characters.');
      }
      if (destination.trim().length < 2) {
        throw new Error('Destination must be at least 2 characters.');
      }
      if (endDate < startDate) {
        throw new Error('End date must be on or after start date.');
      }
      const budgetMinor = budget ? parseAmountToMinor(budget, currency) : null;
      const perPersonMinor = perPersonBudget
        ? parseAmountToMinor(perPersonBudget, currency)
        : null;

      return api.trips.update(tripId, {
        name: name.trim(),
        destination: destination.trim(),
        description: description.trim() || null,
        start_date: startDate,
        end_date: endDate,
        currency:
          trip && (trip.expenses_count ?? 0) === 0 ? currency : undefined,
        planned_budget_minor: budgetMinor,
        per_person_budget_minor: perPersonMinor,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.trips.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.trips.detail(tripId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard(tripId) });
      toast.show('Trip updated', 'success');
      navigation.goBack();
    },
    onError: error => toast.show(errorMessage(error), 'error'),
  });

  if (tripQuery.isPending) {
    return <LoadingView message="Loading trip..." />;
  }

  if (tripQuery.isError || !trip) {
    return (
      <Screen>
        <ErrorState
          error={tripQuery.error}
          onRetry={() => tripQuery.refetch()}
        />
      </Screen>
    );
  }

  const hasExpenses = (trip.expenses_count ?? 0) > 0;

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
          <AppText variant="title">Edit trip</AppText>
          <AppText variant="small" color={theme.colors.textMuted}>
            {trip.name}
          </AppText>
        </View>
      </View>

      <Card style={{ gap: theme.spacing.md, marginBottom: theme.spacing.lg }}>
        <Input
          label="Trip name"
          value={name}
          onChangeText={setName}
          required
          leftAccessory={<Plane color={theme.colors.textSubtle} size={18} />}
        />
        <Input
          label="Destination"
          value={destination}
          onChangeText={setDestination}
          required
          leftAccessory={<MapPin color={theme.colors.textSubtle} size={18} />}
        />
        <Input
          label="Description"
          value={description}
          onChangeText={setDescription}
          multiline
        />
      </Card>

      <SectionHeader title="Dates & budgets" />
      <Card style={{ gap: theme.spacing.md, marginBottom: theme.spacing.lg }}>
        <View style={{ flexDirection: 'row', gap: theme.spacing.md }}>
          <View style={{ flex: 1 }}>
            <DateField
              label="Start date"
              value={startDate}
              onChange={setStartDate}
              required
            />
          </View>
          <View style={{ flex: 1 }}>
            <DateField
              label="End date"
              value={endDate}
              onChange={setEndDate}
              required
            />
          </View>
        </View>
        <SelectField
          label="Currency"
          options={CURRENCY_OPTIONS}
          value={currency}
          onChange={setCurrency}
          disabled={hasExpenses}
          helper={
            hasExpenses
              ? 'Currency cannot change after expenses are recorded'
              : undefined
          }
          sheetTitle="Trip currency"
        />
        <AmountInput
          label="Planned group budget"
          currency={currency}
          value={budget}
          onChangeText={setBudget}
        />
        <AmountInput
          label="Per-person budget"
          currency={currency}
          value={perPersonBudget}
          onChangeText={setPerPersonBudget}
        />
      </Card>

      <View style={{ gap: theme.spacing.md }}>
        <Button
          label="Save trip"
          loading={mutation.isPending}
          onPress={() => mutation.mutate()}
          size="lg"
          fullWidth
        />
        <Button
          icon={CopyPlus}
          label="Duplicate trip settings"
          variant="outline"
          onPress={() =>
            navigation.navigate('CreateTrip', {
              template: {
                name: `${trip.name} (Copy)`,
                destination: trip.destination,
                description: trip.description,
                currency: trip.currency,
                timezone: trip.timezone,
                planned_budget_minor: trip.planned_budget_minor,
                per_person_budget_minor: trip.per_person_budget_minor,
              },
            })
          }
          fullWidth
        />
      </View>
    </Screen>
  );
}
