import React, {useMemo, useState} from 'react';
import {Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useNavigation} from '@react-navigation/native';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import {ArrowLeft, Plus, Share2, Trash2, Wallet} from 'lucide-react-native';
import {PersonalExpenseApi} from '../../api';
import {errorMessage} from '../../api/client';
import {PersonalExpense} from '../../api/types';
import {useTrip} from '../../store/TripContext';
import {useToast} from '../../store/ToastContext';
import {useCategories, useMembers, useCurrentMember} from '../../hooks/queries';
import {useTheme, fonts, radius} from '../../theme';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  IconButton,
  Input,
  ModalSheet,
  Skeleton,
  Txt,
} from '../../components/ui';
import {AmountField, DateField, FormField, SelectField} from '../../components/forms';
import {PAYMENT_METHODS} from '../../utils/format';
import {formatMoney, toMinor} from '../../utils/money';
import {formatDate, todayISO} from '../../utils/dates';

interface Draft {
  id?: number;
  title: string;
  amount: string;
  categoryId?: number;
  merchant: string;
  date: string;
  payment: string;
  notes: string;
}

const emptyDraft = (): Draft => ({
  title: '',
  amount: '',
  merchant: '',
  date: todayISO(),
  payment: 'cash',
  notes: '',
});

export function PersonalExpensesScreen() {
  const navigation = useNavigation<any>();
  const {trip} = useTrip();
  const {colors} = useTheme();
  const {showToast} = useToast();
  const queryClient = useQueryClient();
  const currency = trip?.currency ?? 'INR';
  const members = useMembers();
  const me = useCurrentMember();
  const categories = useCategories();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(emptyDraft());
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const personalQuery = useQuery({
    queryKey: ['personalFull', trip?.id],
    queryFn: () => PersonalExpenseApi.list(trip?.id as number, {per_page: 100}),
    enabled: !!trip?.id,
  });

  const rows = personalQuery.data ?? [];
  const total = useMemo(() => rows.reduce((sum, row) => sum + row.base_amount_minor, 0), [rows]);
  const activeMembers = members.data?.filter(member => member.status === 'active') ?? [];

  const openNew = () => {
    setDraft(emptyDraft());
    setSheetOpen(true);
  };

  const openEdit = (row: PersonalExpense) => {
    setDraft({
      id: row.id,
      title: row.title,
      amount: String(row.amount_minor / 100),
      categoryId: row.category_id ?? undefined,
      merchant: row.merchant_name ?? '',
      date: row.transaction_date,
      payment: row.payment_method,
      notes: row.notes ?? '',
    });
    setSheetOpen(true);
  };

  const invalidate = () => {
    queryClient.invalidateQueries({queryKey: ['personalFull', trip?.id]});
    queryClient.invalidateQueries({queryKey: ['personal', trip?.id]});
    queryClient.invalidateQueries({queryKey: ['dashboard', trip?.id]});
    queryClient.invalidateQueries({queryKey: ['budgets', trip?.id]});
  };

  const save = async () => {
    if (!draft.title.trim() || !Number(draft.amount)) {
      showToast('Add a title and amount', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: draft.title.trim(),
        amount_minor: toMinor(draft.amount, currency),
        category_id: draft.categoryId ?? null,
        merchant_name: draft.merchant.trim() || null,
        transaction_date: draft.date,
        payment_method: draft.payment,
        notes: draft.notes.trim() || null,
        currency,
      };
      if (draft.id) {
        await PersonalExpenseApi.update(trip?.id as number, draft.id, payload);
      } else {
        await PersonalExpenseApi.create(trip?.id as number, payload);
      }
      setSheetOpen(false);
      invalidate();
      showToast(draft.id ? 'Personal expense updated' : 'Personal expense added');
    } catch (error) {
      showToast(errorMessage(error), 'error');
    } finally {
      setSaving(false);
    }
  };

  const remove = (row: PersonalExpense) => {
    Alert.alert('Delete expense?', 'This personal expense will be removed from your ledger.', [
      {text: 'Cancel', style: 'cancel'},
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await PersonalExpenseApi.destroy(trip?.id as number, row.id);
            invalidate();
            showToast('Personal expense deleted');
          } catch (error) {
            showToast(errorMessage(error), 'error');
          }
        },
      },
    ]);
  };

  const share = (row: PersonalExpense) => {
    if (row.converted_expense_id) {
      showToast('Already shared with the group', 'info');
      return;
    }
    Alert.alert(
      'Share with the group?',
      'This will split the expense equally across all active members and add it to the trip ledger.',
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Share',
          onPress: async () => {
            try {
              await PersonalExpenseApi.convert(trip?.id as number, row.id, {
                split_method: 'equal',
                participants: activeMembers.map(member => ({member_id: member.id})),
              });
              invalidate();
              queryClient.invalidateQueries({queryKey: ['expenses']});
              queryClient.invalidateQueries({queryKey: ['balances']});
              showToast('Shared with the group');
            } catch (error) {
              showToast(errorMessage(error), 'error');
            }
          },
        },
      ],
    );
  };

  return (
    <SafeAreaView style={{flex: 1, backgroundColor: colors.bg}} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <IconButton onPress={() => navigation.goBack()}>
          <ArrowLeft size={20} color={colors.text} />
        </IconButton>
        <View style={{flex: 1, marginLeft: 8}}>
          <Txt variant="h2">Personal expenses</Txt>
          <Txt variant="caption" color={colors.muted}>Only visible to you</Txt>
        </View>
        <IconButton onPress={openNew} style={{backgroundColor: colors.primary}}>
          <Plus size={20} color="#FFFFFF" />
        </IconButton>
      </View>

      <ScrollView
        contentContainerStyle={{padding: 16, paddingBottom: 40}}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await personalQuery.refetch();
              setRefreshing(false);
            }}
            tintColor={colors.primary}
          />
        }>
        <Card style={{backgroundColor: colors.primarySoft, marginBottom: 14}}>
          <Txt variant="caption" color={colors.muted}>Your personal spend</Txt>
          <Txt variant="h1" style={{marginTop: 3}}>{formatMoney(total, currency)}</Txt>
          <Txt variant="caption" color={colors.muted} style={{marginTop: 4}}>
            {rows.length} entr{rows.length === 1 ? 'y' : 'ies'} · not included in group balances
          </Txt>
        </Card>

        {personalQuery.isLoading ? (
          <Skeleton height={80} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={Wallet}
            title="No personal expenses"
            description="Track airport coffees and souvenirs privately, then share them with the group when you want."
            action={<Button title="Add one" icon={Plus} onPress={openNew} />}
          />
        ) : (
          rows.map(row => (
            <Pressable
              key={row.id}
              onPress={() => openEdit(row)}
              style={({pressed}) => [styles.row, {backgroundColor: '#FFFFFF', opacity: pressed ? 0.8 : 1}]}>
              <View style={[styles.rowIcon, {backgroundColor: `${row.category?.color ?? colors.primary}18`}]}>
                <Wallet size={18} color={row.category?.color ?? colors.primary} />
              </View>
              <View style={{flex: 1, marginLeft: 12}}>
                <View style={{flexDirection: 'row', alignItems: 'center', gap: 6}}>
                  <Txt variant="body" style={{fontFamily: fonts.medium}} numberOfLines={1}>{row.title}</Txt>
                  {row.converted_expense_id ? <Badge label="Shared" tone="success" /> : null}
                </View>
                <Txt variant="caption" color={colors.muted} style={{marginTop: 2}}>
                  {formatDate(row.transaction_date)} · {row.category?.name ?? 'Uncategorised'}
                  {row.merchant_name ? ` · ${row.merchant_name}` : ''}
                </Txt>
              </View>
              <View style={{alignItems: 'flex-end'}}>
                <Txt variant="body" style={{fontFamily: fonts.medium}}>{formatMoney(row.base_amount_minor, currency)}</Txt>
                <View style={{flexDirection: 'row', gap: 8, marginTop: 6}}>
                  {!row.converted_expense_id ? (
                    <Pressable onPress={() => share(row)} hitSlop={6}>
                      <Share2 size={15} color={colors.primary} />
                    </Pressable>
                  ) : null}
                  <Pressable onPress={() => remove(row)} hitSlop={6}>
                    <Trash2 size={15} color={colors.danger} />
                  </Pressable>
                </View>
              </View>
            </Pressable>
          ))
        )}
      </ScrollView>

      <ModalSheet visible={sheetOpen} onClose={() => setSheetOpen(false)} title={draft.id ? 'Edit personal expense' : 'New personal expense'}>
        <FormField label="Title">
          <Input value={draft.title} onChangeText={title => setDraft(value => ({...value, title}))} placeholder="Airport coffee" />
        </FormField>
        <AmountField label="Amount" value={draft.amount} onChange={amount => setDraft(value => ({...value, amount}))} currency={currency} />
        <FormField label="Category">
          <SelectField
            options={(categories.data ?? []).map(category => ({value: String(category.id), label: category.name}))}
            value={draft.categoryId ? String(draft.categoryId) : ''}
            onChange={value => setDraft(current => ({...current, categoryId: value ? Number(value) : undefined}))}
            placeholder="Uncategorised"
          />
        </FormField>
        <FormField label="Merchant (optional)">
          <Input value={draft.merchant} onChangeText={merchant => setDraft(value => ({...value, merchant}))} placeholder="Blue Tokai" />
        </FormField>
        <DateField label="Date" value={draft.date} onChange={date => setDraft(value => ({...value, date}))} />
        <FormField label="Payment method">
          <SelectField
            options={PAYMENT_METHODS.map(method => ({value: method.value, label: method.label}))}
            value={draft.payment}
            onChange={payment => setDraft(value => ({...value, payment}))}
          />
        </FormField>
        <FormField label="Notes (optional)">
          <Input value={draft.notes} onChangeText={notes => setDraft(value => ({...value, notes}))} multiline />
        </FormField>
        <Button title={draft.id ? 'Save changes' : 'Add expense'} onPress={save} loading={saving} style={{marginTop: 16}} />
      </ModalSheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 10},
  row: {flexDirection: 'row', alignItems: 'center', borderRadius: radius.lg, padding: 14, marginBottom: 10},
  rowIcon: {width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center'},
});
