import React, {useState} from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import {useQueryClient} from '@tanstack/react-query';
import {
  ArrowLeft,
  CalendarDays,
  ChevronRight,
  Target,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react-native';
import {BudgetApi} from '../../api';
import {errorMessage} from '../../api/client';
import {Budget} from '../../api/types';
import {AppStackParamList} from '../../navigation/types';
import {useTrip} from '../../store/TripContext';
import {useToast} from '../../store/ToastContext';
import {useBudgets, useCategories, useCurrentMember} from '../../hooks/queries';
import {useTheme, fonts, radius} from '../../theme';
import {
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  IconButton,
  Input,
  ProgressBar,
  SectionHeader,
  Skeleton,
  Txt,
} from '../../components/ui';
import {AmountField, FormField, SelectField} from '../../components/forms';
import {formatMoney, clampPercent} from '../../utils/money';
import {percentOf} from '../../utils/money';

export function BudgetScreen({navigation}: NativeStackScreenProps<AppStackParamList, 'Budget'>) {
  const {trip} = useTrip();
  const {colors} = useTheme();
  const budgetsQuery = useBudgets();
  const [refreshing, setRefreshing] = useState(false);
  const currency = trip?.currency ?? 'INR';
  const data = budgetsQuery.data;
  const summary = data?.summary;

  if (!data || !summary) {
    return (
      <SafeAreaView style={{flex: 1, backgroundColor: colors.bg}} edges={['top', 'bottom']}>
        <View style={{padding: 16}}><Skeleton height={160} /></View>
      </SafeAreaView>
    );
  }

  const groupBudget = data.budgets.find(budget => budget.scope === 'trip');
  const personalBudget = data.budgets.find(budget => budget.scope === 'personal');
  const dailyBudget = data.budgets.find(budget => budget.scope === 'daily');
  const categoryBudgets = data.budgets.filter(budget => budget.scope === 'category');

  return (
    <SafeAreaView style={{flex: 1, backgroundColor: colors.bg}} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <IconButton onPress={() => navigation.goBack()}>
          <ArrowLeft size={20} color={colors.text} />
        </IconButton>
        <View style={{flex: 1, marginLeft: 8}}>
          <Txt variant="h2">Budgets</Txt>
          <Txt variant="caption" color={colors.muted}>Keep the trip on track</Txt>
        </View>
        <IconButton onPress={() => navigation.navigate('BudgetSettings')} style={{backgroundColor: colors.primary}}>
          <Target size={18} color="#FFFFFF" />
        </IconButton>
      </View>

      <ScrollView
        contentContainerStyle={{padding: 16, paddingBottom: 50}}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await budgetsQuery.refetch();
              setRefreshing(false);
            }}
            tintColor={colors.primary}
          />
        }>
        <Card style={{backgroundColor: colors.primarySoft}}>
          <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start'}}>
            <View>
              <Txt variant="caption" color={colors.muted}>Trip budget</Txt>
              <Txt variant="h1" style={{marginTop: 3}}>
                {summary.group_budget_minor ? formatMoney(summary.group_budget_minor, currency) : 'Not set'}
              </Txt>
            </View>
            <Badge label={`${summary.elapsed_days}/${summary.days} days`} tone="primary" />
          </View>
          {summary.group_budget_minor ? (
            <>
              <View style={{flexDirection: 'row', justifyContent: 'space-between', marginTop: 16, marginBottom: 8}}>
                <Txt variant="caption" color={colors.muted}>{formatMoney(summary.group_spent_minor, currency)} spent</Txt>
                <Txt variant="caption" color={summary.group_remaining_minor != null && summary.group_remaining_minor < 0 ? colors.danger : colors.muted}>
                  {summary.group_remaining_minor != null && summary.group_remaining_minor >= 0
                    ? `${formatMoney(summary.group_remaining_minor, currency)} left`
                    : `${formatMoney(Math.abs(summary.group_remaining_minor ?? 0), currency)} over`}
                </Txt>
              </View>
              <ProgressBar
                value={clampPercent(summary.group_percent)}
                color={summary.group_percent > 100 ? colors.danger : summary.group_percent > 80 ? colors.warning : colors.primary}
                height={10}
              />
              <View style={{flexDirection: 'row', justifyContent: 'space-between', marginTop: 10}}>
                <Txt variant="caption" color={colors.muted}>Daily allowance</Txt>
                <Txt variant="caption" color={colors.textSoft}>
                  {summary.remaining_daily_allowance_minor != null ? formatMoney(summary.remaining_daily_allowance_minor, currency) : '—'}
                </Txt>
              </View>
              <View style={{flexDirection: 'row', justifyContent: 'space-between', marginTop: 4}}>
                <Txt variant="caption" color={colors.muted}>Average daily spend</Txt>
                <Txt variant="caption" color={colors.textSoft}>{formatMoney(summary.average_daily_spend_minor, currency)}</Txt>
              </View>
            </>
          ) : (
            <Button title="Set a trip budget" variant="soft" onPress={() => navigation.navigate('BudgetSettings')} style={{marginTop: 14}} />
          )}
        </Card>

        <View style={{flexDirection: 'row', gap: 10, marginTop: 12}}>
          <Pressable style={{flex: 1}} onPress={() => navigation.navigate('BudgetSettings', {budgetId: personalBudget?.id})}>
            <Card style={{height: 112, justifyContent: 'space-between'}}>
              <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
                <View style={[styles.miniIcon, {backgroundColor: colors.secondarySoft}]}>
                  <Wallet size={16} color={colors.secondary} />
                </View>
                <ChevronRight size={15} color={colors.muted} />
              </View>
              <View>
                <Txt variant="caption" color={colors.muted}>My budget</Txt>
                <Txt variant="body" style={{fontFamily: fonts.medium, marginTop: 2}}>
                  {summary.personal_budget_minor ? formatMoney(summary.personal_budget_minor, currency) : 'Not set'}
                </Txt>
              </View>
            </Card>
          </Pressable>
          <Pressable style={{flex: 1}} onPress={() => navigation.navigate('BudgetSettings', {budgetId: dailyBudget?.id})}>
            <Card style={{height: 112, justifyContent: 'space-between'}}>
              <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
                <View style={[styles.miniIcon, {backgroundColor: colors.primarySoft}]}>
                  <CalendarDays size={16} color={colors.primary} />
                </View>
                <ChevronRight size={15} color={colors.muted} />
              </View>
              <View>
                <Txt variant="caption" color={colors.muted}>Daily limit</Txt>
                <Txt variant="body" style={{fontFamily: fonts.medium, marginTop: 2}}>
                  {summary.daily_budget_minor ? formatMoney(summary.daily_budget_minor, currency) : 'Not set'}
                </Txt>
              </View>
            </Card>
          </Pressable>
        </View>

        <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 24, marginBottom: 10}}>
          <Txt variant="h3">Category budgets</Txt>
          <Pressable onPress={() => navigation.navigate('BudgetSettings')}>
            <Text style={{color: colors.primary, fontSize: 12}}>+ Add</Text>
          </Pressable>
        </View>

        {categoryBudgets.length === 0 ? (
          <EmptyState
            icon={Target}
            title="No category budgets"
            description="Give food, stays and activities their own envelopes."
            compact
          />
        ) : (
          categoryBudgets.map(budget => {
            const row = summary.categories.find(category => category.category_id === budget.category_id);
            return (
              <Pressable key={budget.id} onPress={() => navigation.navigate('BudgetSettings', {budgetId: budget.id})}>
                <Card style={{marginBottom: 9}}>
                  <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
                    <View style={{flexDirection: 'row', alignItems: 'center'}}>
                      <View style={[styles.dot, {backgroundColor: budget.category?.color ?? colors.primary}]} />
                      <Txt variant="small" style={{fontFamily: fonts.medium}}>{budget.category?.name ?? 'Category'}</Txt>
                    </View>
                    <Txt variant="caption" color={colors.muted}>
                      {formatMoney(row?.spent_minor ?? 0, currency)} / {formatMoney(budget.amount_minor, currency)}
                    </Txt>
                  </View>
                  <View style={{marginTop: 8}}>
                    <ProgressBar
                      value={clampPercent(row?.percent ?? 0)}
                      color={(row?.percent ?? 0) > 100 ? colors.danger : budget.category?.color ?? colors.primary}
                      height={6}
                    />
                  </View>
                </Card>
              </Pressable>
            );
          })
        )}

        <Card style={{marginTop: 14, backgroundColor: colors.surfaceAlt}}>
          <View style={{flexDirection: 'row', alignItems: 'center'}}>
            <Target size={18} color={colors.primary} />
            <Txt variant="small" color={colors.textSoft} style={{flex: 1, marginLeft: 10, lineHeight: 18}}>
              {summary.estimated_remaining_cost_minor > 0
                ? `At this pace, the rest of the trip will cost about ${formatMoney(summary.estimated_remaining_cost_minor, currency)}.`
                : 'Add a few expenses to see a spending forecast.'}
            </Txt>
          </View>
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

export function BudgetSettingsScreen({navigation, route}: NativeStackScreenProps<AppStackParamList, 'BudgetSettings'>) {
  const {trip} = useTrip();
  const {colors} = useTheme();
  const {showToast} = useToast();
  const queryClient = useQueryClient();
  const budgets = useBudgets();
  const categories = useCategories();
  const me = useCurrentMember();
  const isAdmin = me?.role === 'owner' || me?.role === 'admin';
  const currency = trip?.currency ?? 'INR';
  const budgetId = route.params?.budgetId;
  const existing = budgets.data?.budgets.find(budget => budget.id === budgetId);
  const [scope, setScope] = useState<'trip' | 'category' | 'personal' | 'daily'>(existing?.scope ?? (route.params?.categoryId ? 'category' : 'trip'));
  const [categoryId, setCategoryId] = useState<number | undefined>(existing?.category_id ?? route.params?.categoryId);
  const [amount, setAmount] = useState(existing ? String(existing.amount_minor / 100) : '');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!amount || Number(amount) <= 0) {
      showToast('Enter a budget amount', 'error');
      return;
    }
    if (scope === 'category' && !categoryId) {
      showToast('Pick a category', 'error');
      return;
    }
    setSaving(true);
    try {
      await BudgetApi.upsert(trip?.id as number, {
        scope,
        category_id: scope === 'category' ? categoryId : null,
        member_id: scope === 'personal' ? me?.id : null,
        amount_minor: Math.round(Number(amount) * 100),
        alert_thresholds: [50, 75, 90, 100],
      });
      queryClient.invalidateQueries({queryKey: ['budgets', trip?.id]});
      queryClient.invalidateQueries({queryKey: ['dashboard', trip?.id]});
      showToast('Budget saved');
      navigation.goBack();
    } catch (error) {
      showToast(errorMessage(error), 'error');
    } finally {
      setSaving(false);
    }
  };

  const remove = () => {
    if (!existing) {
      return;
    }
    Alert.alert('Remove budget?', 'Progress tracking for this budget will stop.', [
      {text: 'Cancel', style: 'cancel'},
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          try {
            await BudgetApi.destroy(trip?.id as number, existing.id);
            queryClient.invalidateQueries({queryKey: ['budgets', trip?.id]});
            navigation.goBack();
          } catch (error) {
            showToast(errorMessage(error), 'error');
          }
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={{flex: 1, backgroundColor: colors.bg}} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <IconButton onPress={() => navigation.goBack()}>
          <ArrowLeft size={20} color={colors.text} />
        </IconButton>
        <Txt variant="h2" style={{flex: 1, marginLeft: 8}}>{budgetId ? 'Edit budget' : 'Set a budget'}</Txt>
      </View>
      <ScrollView contentContainerStyle={{padding: 16}} keyboardShouldPersistTaps="handled">
        <Card>
          <Txt variant="label" color={colors.textSoft}>Scope</Txt>
          <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8}}>
            {[
              {value: 'trip', label: 'Whole trip', admin: true},
              {value: 'category', label: 'Category', admin: true},
              {value: 'personal', label: 'My spending', admin: false},
              {value: 'daily', label: 'Daily limit', admin: true},
            ].map(option => {
              const disabled = option.admin && !isAdmin;
              return (
                <Chip
                  key={option.value}
                  label={option.label}
                  selected={scope === option.value}
                  onPress={() => !disabled && setScope(option.value as typeof scope)}
                />
              );
            })}
          </View>
          {scope === 'category' ? (
            <View style={{marginTop: 12}}>
              <FormField label="Category">
                <SelectField
                  options={(categories.data ?? []).map(category => ({value: category.id, label: category.name}))}
                  value={categoryId}
                  onChange={setCategoryId}
                />
              </FormField>
            </View>
          ) : null}
          <View style={{marginTop: 12}}>
            <AmountField label="Budget amount" value={amount} onChange={setAmount} currency={currency} />
          </View>
          <Txt variant="caption" color={colors.muted} style={{marginTop: 10, lineHeight: 18}}>
            {scope === 'trip'
              ? 'Covers the whole group ledger, including shared expenses paid from the fund.'
              : scope === 'category'
              ? 'Tracks every expense in this category against the envelope.'
              : scope === 'personal'
              ? 'Your own consumption, including shared expenses and personal spend.'
              : 'A soft daily cap for the whole group.'}
          </Txt>
          <Button title="Save budget" onPress={save} loading={saving} style={{marginTop: 16}} />
          {existing ? (
            <Button title="Remove budget" variant="ghost" icon={Trash2} onPress={remove} style={{marginTop: 8}} />
          ) : null}
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8},
  miniIcon: {width: 32, height: 32, borderRadius: 11, alignItems: 'center', justifyContent: 'center'},
  dot: {width: 9, height: 9, borderRadius: 5, marginRight: 8},
});
