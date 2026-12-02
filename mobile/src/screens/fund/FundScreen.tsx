import React, {useMemo, useState} from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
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
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  HandCoins,
  PiggyBank,
  RotateCcw,
  X,
} from 'lucide-react-native';
import {FundApi} from '../../api';
import {errorMessage} from '../../api/client';
import {FundTransaction} from '../../api/types';
import {AppStackParamList} from '../../navigation/types';
import {useTrip} from '../../store/TripContext';
import {useToast} from '../../store/ToastContext';
import {useCurrentMember, useFund, useMembers} from '../../hooks/queries';
import {useTheme, fonts, radius} from '../../theme';
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  IconButton,
  Input,
  SectionHeader,
  Skeleton,
  Txt,
} from '../../components/ui';
import {AmountField, FormField, SelectField} from '../../components/forms';
import {formatMoney} from '../../utils/money';

type FundAction = 'contribute' | 'withdraw' | 'refund';

const transactionMeta: Record<string, {label: string; color: 'success' | 'danger' | 'primary' | 'warning'}> = {
  contribution: {label: 'Contribution', color: 'success'},
  withdrawal: {label: 'Withdrawal', color: 'warning'},
  expense: {label: 'Expense', color: 'primary'},
  refund: {label: 'Refund', color: 'danger'},
  adjustment: {label: 'Adjustment', color: 'primary'},
};

export function FundScreen({navigation}: NativeStackScreenProps<AppStackParamList, 'Fund'>) {
  const {trip} = useTrip();
  const {colors} = useTheme();
  const fund = useFund();
  const members = useMembers();
  const me = useCurrentMember();
  const {showToast} = useToast();
  const queryClient = useQueryClient();
  const [action, setAction] = useState<FundAction | null>(null);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [memberId, setMemberId] = useState<number | undefined>(me?.id);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const currency = fund.data?.currency ?? trip?.currency ?? 'INR';
  const transactions = useMemo(() => {
    const raw = fund.data?.transactions;
    if (!raw) {
      return [] as FundTransaction[];
    }
    return Array.isArray(raw) ? raw : raw.data ?? [];
  }, [fund.data?.transactions]);

  const openAction = (next: FundAction) => {
    setAction(next);
    setAmount('');
    setNote('');
    setMemberId(me?.id);
  };

  const closeAction = () => {
    setAction(null);
    setAmount('');
    setNote('');
  };

  const invalidate = () => {
    queryClient.invalidateQueries({queryKey: ['fund', trip?.id]});
    queryClient.invalidateQueries({queryKey: ['dashboard', trip?.id]});
    queryClient.invalidateQueries({queryKey: ['balances', trip?.id]});
    queryClient.invalidateQueries({queryKey: ['expenses', trip?.id]});
  };

  const submit = async () => {
    const value = Math.round(Number(amount) * 100);
    if (!value || value <= 0) {
      showToast('Enter an amount', 'error');
      return;
    }
    setSaving(true);
    try {
      if (action === 'contribute') {
        await FundApi.contribute(trip?.id as number, value, note || undefined, memberId);
      } else if (action === 'withdraw') {
        await FundApi.withdraw(trip?.id as number, value, note || undefined, memberId);
      } else if (action === 'refund') {
        const selected = memberId ?? me?.id;
        if (!selected) {
          showToast('Choose a member', 'error');
          return;
        }
        await FundApi.refund(trip?.id as number, [{member_id: selected, amount_minor: value}], note || undefined);
      }
      invalidate();
      closeAction();
      showToast('Fund updated');
    } catch (error) {
      showToast(errorMessage(error), 'error');
    } finally {
      setSaving(false);
    }
  };

  const isAdmin = me?.role === 'owner' || me?.role === 'admin';
  const memberOptions = (members.data ?? []).map(member => ({value: member.id, label: member.display_name}));

  if (fund.isLoading && !fund.data) {
    return (
      <SafeAreaView style={{flex: 1, backgroundColor: colors.bg}} edges={['top', 'bottom']}>
        <View style={{padding: 16}}><Skeleton height={200} /></View>
      </SafeAreaView>
    );
  }

  const data = fund.data;

  return (
    <SafeAreaView style={{flex: 1, backgroundColor: colors.bg}} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <IconButton onPress={() => navigation.goBack()}>
          <ArrowLeft size={20} color={colors.text} />
        </IconButton>
        <Txt variant="h2" style={{flex: 1, marginLeft: 8}}>Trip fund</Txt>
        <IconButton onPress={() => navigation.navigate('Activity')}>
          <HandCoins size={18} color={colors.text} />
        </IconButton>
      </View>

      <ScrollView
        contentContainerStyle={{padding: 16, paddingBottom: 50}}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await fund.refetch();
              setRefreshing(false);
            }}
            tintColor={colors.primary}
          />
        }>
        <Card style={{backgroundColor: colors.primary, borderColor: colors.primary}}>
          <View style={{flexDirection: 'row', justifyContent: 'space-between'}}>
            <View>
              <Txt variant="caption" color="rgba(255,255,255,0.72)">Available balance</Txt>
              <Txt variant="hero" color="#FFFFFF" style={{marginTop: 2}}>
                {formatMoney(data?.available_minor ?? 0, currency)}
              </Txt>
            </View>
            <View style={{width: 42, height: 42, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center'}}>
              <PiggyBank size={21} color="#FFFFFF" />
            </View>
          </View>
          <View style={{flexDirection: 'row', marginTop: 18, gap: 16}}>
            <View style={{flex: 1}}>
              <Txt variant="caption" color="rgba(255,255,255,0.7)">Contributed</Txt>
              <Txt variant="small" color="#FFFFFF" style={{fontFamily: fonts.medium, marginTop: 2}}>
                {formatMoney(data?.contributed_minor ?? 0, currency)}
              </Txt>
            </View>
            <View style={{flex: 1}}>
              <Txt variant="caption" color="rgba(255,255,255,0.7)">Spent from fund</Txt>
              <Txt variant="small" color="#FFFFFF" style={{fontFamily: fonts.medium, marginTop: 2}}>
                {formatMoney(data?.spent_minor ?? 0, currency)}
              </Txt>
            </View>
            <View style={{flex: 1}}>
              <Txt variant="caption" color="rgba(255,255,255,0.7)">Returned</Txt>
              <Txt variant="small" color="#FFFFFF" style={{fontFamily: fonts.medium, marginTop: 2}}>
                {formatMoney(data?.refunded_minor ?? 0, currency)}
              </Txt>
            </View>
          </View>
        </Card>

        <View style={{flexDirection: 'row', gap: 8, marginTop: 12}}>
          <Button title="Add money" icon={ArrowDownLeft} onPress={() => openAction('contribute')} style={{flex: 1}} size="sm" />
          {isAdmin ? (
            <>
              <Button title="Refund" icon={RotateCcw} variant="soft" onPress={() => openAction('refund')} style={{flex: 1}} size="sm" />
              <Button title="Take out" icon={ArrowUpRight} variant="soft" onPress={() => openAction('withdraw')} style={{flex: 1}} size="sm" />
            </>
          ) : null}
        </View>

        <SectionHeader title="Members" subtitle="Who has put in what" />
        {(data?.positions ?? []).map(position => (
          <Card key={position.member_id} style={{marginBottom: 8}}>
            <View style={{flexDirection: 'row', alignItems: 'center'}}>
              <Avatar name={position.display_name} url={position.avatar_url} size={36} />
              <View style={{flex: 1, marginLeft: 10}}>
                <Txt variant="small" style={{fontFamily: fonts.medium}}>{position.display_name}</Txt>
                <Txt variant="caption" color={colors.muted} style={{marginTop: 1}}>
                  In {formatMoney(position.contributed_minor, currency)} · Used {formatMoney(position.consumed_minor, currency)}
                </Txt>
              </View>
              <Badge
                label={position.position_minor >= 0 ? formatMoney(position.position_minor, currency) : `-${formatMoney(Math.abs(position.position_minor), currency)}`}
                tone={position.position_minor >= 0 ? 'success' : 'danger'}
              />
            </View>
          </Card>
        ))}

        <SectionHeader title="Fund activity" actionLabel="See all" onAction={() => navigation.navigate('Activity')} />
        {transactions.length === 0 ? (
          <EmptyState icon={PiggyBank} title="No fund activity yet" description="Contributions and fund-paid expenses will show up here." compact />
        ) : (
          transactions.slice(0, 20).map(transaction => {
            const meta = transactionMeta[transaction.type] ?? transactionMeta.adjustment;
            return (
              <Card key={transaction.id} style={{marginBottom: 8}}>
                <View style={{flexDirection: 'row', alignItems: 'center'}}>
                  <View style={styles.txIcon}>
                    {transaction.type === 'contribution' ? (
                      <ArrowDownLeft size={16} color={colors.success} />
                    ) : transaction.type === 'refund' ? (
                      <RotateCcw size={16} color={colors.danger} />
                    ) : (
                      <ArrowUpRight size={16} color={colors.warning} />
                    )}
                  </View>
                  <View style={{flex: 1, marginLeft: 10}}>
                    <Txt variant="small" style={{fontFamily: fonts.medium}}>
                      {transaction.member?.display_name ?? meta.label}
                    </Txt>
                    <Txt variant="caption" color={colors.muted} style={{marginTop: 1}}>
                      {transaction.type === 'expense' && transaction.note ? transaction.note : meta.label}
                      {transaction.created_at ? ` · ${new Date(transaction.created_at).toLocaleDateString()}` : ''}
                    </Txt>
                  </View>
                  <View style={{alignItems: 'flex-end'}}>
                    <Txt
                      variant="small"
                      color={transaction.type === 'contribution' ? colors.success : transaction.type === 'refund' ? colors.danger : colors.text}
                      style={{fontFamily: fonts.medium}}>
                      {transaction.type === 'contribution' ? '+' : '−'}{formatMoney(transaction.amount_minor, currency)}
                    </Txt>
                    <Badge label={meta.label} tone={meta.color} />
                  </View>
                </View>
              </Card>
            );
          })
        )}
      </ScrollView>

      <Modal visible={action !== null} transparent animationType="slide" onRequestClose={closeAction}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{flex: 1, justifyContent: 'flex-end'}}>
          <Pressable style={{flex: 1, backgroundColor: 'rgba(0,0,0,0.35)'}} onPress={closeAction} />
          <View style={[styles.sheet, {backgroundColor: colors.surface}]}>
            <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
              <Txt variant="h3">{action === 'contribute' ? 'Add to fund' : action === 'withdraw' ? 'Take out from fund' : 'Refund members'}</Txt>
              <IconButton onPress={closeAction}>
                <X size={18} color={colors.text} />
              </IconButton>
            </View>
            <View style={{marginTop: 14}}>
              <AmountField label="Amount" value={amount} onChange={setAmount} currency={currency} />
              <FormField label="Member">
                <SelectField options={memberOptions} value={memberId} onChange={setMemberId} />
              </FormField>
              <Input label="Note (optional)" placeholder="What is this for?" value={note} onChangeText={setNote} />
            </View>
            <Button title={action === 'contribute' ? 'Add money' : action === 'withdraw' ? 'Withdraw' : 'Refund'} onPress={submit} loading={saving} style={{marginTop: 14}} />
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8},
  txIcon: {width: 34, height: 34, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.04)', alignItems: 'center', justifyContent: 'center'},
  sheet: {borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 34},
});
