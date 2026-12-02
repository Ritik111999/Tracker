import React, {useState} from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import {useQueryClient} from '@tanstack/react-query';
import {
  ArrowLeft,
  CornerDownLeft,
  Plus,
  ShieldCheck,
  X,
} from 'lucide-react-native';
import {DepositApi} from '../../api';
import {errorMessage} from '../../api/client';
import {Deposit} from '../../api/types';
import {AppStackParamList} from '../../navigation/types';
import {useTrip} from '../../store/TripContext';
import {useToast} from '../../store/ToastContext';
import {useCategories, useCurrentMember, useDeposits, useMembers} from '../../hooks/queries';
import {useTheme, fonts, radius} from '../../theme';
import {
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  IconButton,
  Input,
  SectionHeader,
  Skeleton,
  Txt,
} from '../../components/ui';
import {AmountField, DateField, FormField, SelectField} from '../../components/forms';
import {formatMoney} from '../../utils/money';
import {todayISO} from '../../utils/dates';

const statusTone: Record<string, 'success' | 'warning' | 'danger' | 'neutral' | 'primary'> = {
  held: 'primary',
  partially_returned: 'warning',
  returned: 'success',
  partially_forfeited: 'warning',
  forfeited: 'danger',
};

export function DepositsScreen({navigation}: NativeStackScreenProps<AppStackParamList, 'Deposits'>) {
  const {trip} = useTrip();
  const {colors} = useTheme();
  const deposits = useDeposits();
  const members = useMembers();
  const categories = useCategories();
  const me = useCurrentMember();
  const {showToast} = useToast();
  const queryClient = useQueryClient();
  const currency = trip?.currency ?? 'INR';
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [paidBy, setPaidBy] = useState<number | undefined>(me?.id);
  const [date, setDate] = useState(todayISO());
  const [notes, setNotes] = useState('');
  const [returning, setReturning] = useState<Deposit | null>(null);
  const [returnAmount, setReturnAmount] = useState('');
  const [returnDate, setReturnDate] = useState(todayISO());
  const [returningSaving, setReturningSaving] = useState(false);

  const refresh = async () => {
    setRefreshing(true);
    await deposits.refetch();
    setRefreshing(false);
  };

  const create = async () => {
    if (!title.trim()) {
      showToast('Give the deposit a name', 'error');
      return;
    }
    if (!amount || Number(amount) <= 0) {
      showToast('Enter a deposit amount', 'error');
      return;
    }
    if (!paidBy) {
      showToast('Choose who paid the deposit', 'error');
      return;
    }
    setSaving(true);
    try {
      await DepositApi.create(trip?.id as number, {
        title: title.trim(),
        amount_minor: Math.round(Number(amount) * 100),
        paid_by_member_id: paidBy,
        deposit_date: date,
        notes: notes || undefined,
      });
      queryClient.invalidateQueries({queryKey: ['deposits', trip?.id]});
      queryClient.invalidateQueries({queryKey: ['balances', trip?.id]});
      setCreating(false);
      setTitle('');
      setAmount('');
      setNotes('');
      showToast('Deposit tracked');
    } catch (error) {
      showToast(errorMessage(error), 'error');
    } finally {
      setSaving(false);
    }
  };

  const openReturn = (deposit: Deposit) => {
    setReturning(deposit);
    setReturnAmount(String(deposit.held_amount_minor / 100));
    setReturnDate(todayISO());
  };

  const submitReturn = async () => {
    if (!returning) {
      return;
    }
    const minor = Math.round(Number(returnAmount) * 100);
    if (!minor || minor <= 0) {
      showToast('Enter the returned amount', 'error');
      return;
    }
    setReturningSaving(true);
    try {
      await DepositApi.recordReturn(trip?.id as number, returning.id, {
        amount_minor: minor,
        refund_date: returnDate,
      });
      queryClient.invalidateQueries({queryKey: ['deposits', trip?.id]});
      queryClient.invalidateQueries({queryKey: ['balances', trip?.id]});
      setReturning(null);
      showToast('Return recorded');
    } catch (error) {
      showToast(errorMessage(error), 'error');
    } finally {
      setReturningSaving(false);
    }
  };

  const forfeit = (deposit: Deposit) => {
    Alert.alert('Record forfeit?', 'This records the held amount as an expense for the group.', [
      {text: 'Cancel', style: 'cancel'},
      {
        text: 'Forfeit full amount',
        style: 'destructive',
        onPress: async () => {
          try {
            await DepositApi.forfeit(trip?.id as number, deposit.id, {
              amount_minor: deposit.held_amount_minor,
              category_id: categories.data?.[0]?.id,
              transaction_date: todayISO(),
              notes: `${deposit.title} forfeited`,
            });
            queryClient.invalidateQueries({queryKey: ['deposits', trip?.id]});
            queryClient.invalidateQueries({queryKey: ['expenses', trip?.id]});
            queryClient.invalidateQueries({queryKey: ['balances', trip?.id]});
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
        <Txt variant="h2" style={{flex: 1, marginLeft: 8}}>Deposits</Txt>
        <IconButton onPress={() => setCreating(true)} style={{backgroundColor: colors.primary}}>
          <Plus size={18} color="#FFFFFF" />
        </IconButton>
      </View>

      <ScrollView
        contentContainerStyle={{padding: 16, paddingBottom: 50}}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} />}>
        <Card style={{backgroundColor: colors.primarySoft}}>
          <View style={{flexDirection: 'row', alignItems: 'center'}}>
            <ShieldCheck size={22} color={colors.primary} />
            <Txt variant="small" color={colors.textSoft} style={{flex: 1, marginLeft: 10, lineHeight: 18}}>
              Track hotel and activity holds so refundable money never gets lost in the ledger.
            </Txt>
          </View>
        </Card>

        <SectionHeader title="All deposits" subtitle={`${deposits.data?.length ?? 0} tracked`} />
        {deposits.isLoading && !deposits.data ? (
          <Skeleton height={100} />
        ) : !deposits.data || deposits.data.length === 0 ? (
          <EmptyState
            icon={ShieldCheck}
            title="No deposits yet"
            description="Add a hotel security deposit or activity hold to track its return."
            action={<Button title="Add deposit" onPress={() => setCreating(true)} />}
          />
        ) : (
          deposits.data.map(deposit => (
            <Card key={deposit.id} style={{marginBottom: 10}}>
              <View style={{flexDirection: 'row', justifyContent: 'space-between'}}>
                <View style={{flex: 1, marginRight: 10}}>
                  <Txt variant="small" style={{fontFamily: fonts.medium}}>{deposit.title}</Txt>
                  <Txt variant="caption" color={colors.muted} style={{marginTop: 2}}>
                    {deposit.paid_by?.display_name ?? 'Member'} · {new Date(deposit.deposit_date).toLocaleDateString()}
                  </Txt>
                </View>
                <Badge label={deposit.status.replace(/_/g, ' ')} tone={statusTone[deposit.status] ?? 'neutral'} />
              </View>
              <View style={{flexDirection: 'row', marginTop: 12}}>
                <View style={{flex: 1}}>
                  <Txt variant="caption" color={colors.muted}>Amount</Txt>
                  <Txt variant="small" style={{fontFamily: fonts.medium, marginTop: 1}}>{formatMoney(deposit.amount_minor, deposit.currency)}</Txt>
                </View>
                <View style={{flex: 1}}>
                  <Txt variant="caption" color={colors.muted}>Returned</Txt>
                  <Txt variant="small" color={colors.success} style={{fontFamily: fonts.medium, marginTop: 1}}>{formatMoney(deposit.returned_amount_minor, deposit.currency)}</Txt>
                </View>
                <View style={{flex: 1}}>
                  <Txt variant="caption" color={colors.muted}>Held</Txt>
                  <Txt variant="small" color={colors.warning} style={{fontFamily: fonts.medium, marginTop: 1}}>{formatMoney(deposit.held_amount_minor, deposit.currency)}</Txt>
                </View>
              </View>
              {deposit.held_amount_minor > 0 ? (
                <View style={{flexDirection: 'row', gap: 8, marginTop: 12}}>
                  <Button title="Record return" size="sm" variant="soft" icon={CornerDownLeft} onPress={() => openReturn(deposit)} style={{flex: 1}} />
                  <Button
                    title="Forfeit"
                    size="sm"
                    variant="outline"
                    onPress={() => forfeit(deposit)}
                    style={{flex: 1}}
                  />
                </View>
              ) : null}
            </Card>
          ))
        )}
      </ScrollView>

      <Modal visible={creating} transparent animationType="slide" onRequestClose={() => setCreating(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{flex: 1, justifyContent: 'flex-end'}}>
          <Pressable style={{flex: 1, backgroundColor: 'rgba(0,0,0,0.35)'}} onPress={() => setCreating(false)} />
          <View style={[styles.sheet, {backgroundColor: colors.surface}]}>
            <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
              <Txt variant="h3">New deposit</Txt>
              <IconButton onPress={() => setCreating(false)}>
                <X size={18} color={colors.text} />
              </IconButton>
            </View>
            <View style={{marginTop: 14}}>
              <Input label="Title" placeholder="Hotel security deposit" value={title} onChangeText={setTitle} />
              <AmountField label="Amount" value={amount} onChange={setAmount} currency={currency} />
              <FormField label="Paid by">
                <SelectField options={(members.data ?? []).map(member => ({value: member.id, label: member.display_name}))} value={paidBy} onChange={setPaidBy} />
              </FormField>
              <DateField label="Deposit date" value={date} onChange={setDate} />
              <Input label="Notes (optional)" placeholder="Anything worth remembering" value={notes} onChangeText={setNotes} multiline />
            </View>
            <Button title="Track deposit" onPress={create} loading={saving} style={{marginTop: 14}} />
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={returning !== null} transparent animationType="slide" onRequestClose={() => setReturning(null)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{flex: 1, justifyContent: 'flex-end'}}>
          <Pressable style={{flex: 1, backgroundColor: 'rgba(0,0,0,0.35)'}} onPress={() => setReturning(null)} />
          <View style={[styles.sheet, {backgroundColor: colors.surface}]}>
            <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
              <Txt variant="h3">Record return</Txt>
              <IconButton onPress={() => setReturning(null)}>
                <X size={18} color={colors.text} />
              </IconButton>
            </View>
            <Txt variant="caption" color={colors.muted} style={{marginTop: 4}}>
              {returning?.title} · {formatMoney(returning?.held_amount_minor ?? 0, currency)} still held
            </Txt>
            <View style={{marginTop: 14}}>
              <AmountField label="Returned amount" value={returnAmount} onChange={setReturnAmount} currency={currency} />
              <DateField label="Return date" value={returnDate} onChange={setReturnDate} />
            </View>
            <Button title="Record return" onPress={submitReturn} loading={returningSaving} style={{marginTop: 14}} />
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8},
  sheet: {borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 34},
});
