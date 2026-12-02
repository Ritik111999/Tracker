import React, {useMemo, useState} from 'react';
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
import {useQuery, useQueryClient} from '@tanstack/react-query';
import {launchImageLibrary} from 'react-native-image-picker';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Camera,
  Check,
  Clock,
  History,
  Scale,
  X,
} from 'lucide-react-native';
import {SettlementApi} from '../../api';
import {errorMessage} from '../../api/client';
import {AppStackParamList} from '../../navigation/types';
import {useTrip} from '../../store/TripContext';
import {useToast} from '../../store/ToastContext';
import {useBalances, useCurrentMember, useMembers, useSettlements} from '../../hooks/queries';
import {useTheme, fonts, radius} from '../../theme';
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  IconButton,
  Input,
  ModalSheet,
  ProgressBar,
  Skeleton,
  Txt,
} from '../../components/ui';
import {AmountField, DateField, FormField, SelectField} from '../../components/forms';
import {formatMoney} from '../../utils/money';
import {formatDate, todayISO} from '../../utils/dates';
import {PAYMENT_METHODS, paymentMethodLabel, statusLabel} from '../../utils/format';

export function BalancesScreen({navigation}: NativeStackScreenProps<AppStackParamList, 'MainTabs'> | any) {
  const {trip} = useTrip();
  const {colors} = useTheme();
  const balances = useBalances();
  const members = useMembers();
  const me = useCurrentMember();
  const currency = trip?.currency ?? 'INR';
  const [refreshing, setRefreshing] = useState(false);
  const settlements = useSettlements({status: 'pending', per_page: 10});

  const data = balances.data;
  const myRow = data?.balances.members.find(row => row.member_id === me?.id);
  const myNet = myRow?.net_minor ?? 0;
  const memberMap = useMemo(() => new Map((members.data ?? []).map(member => [member.id, member])), [members.data]);

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([balances.refetch(), settlements.refetch(), members.refetch()]);
    setRefreshing(false);
  };

  if (!data) {
    return (
      <SafeAreaView style={{flex: 1, backgroundColor: colors.bg}} edges={['top']}>
        <View style={{padding: 16}}>
          <Skeleton height={150} />
          <Skeleton height={200} style={{marginTop: 14}} />
        </View>
      </SafeAreaView>
    );
  }

  const maxAbs = Math.max(1, ...data.balances.members.map(row => Math.abs(row.net_minor)));

  return (
    <SafeAreaView style={{flex: 1, backgroundColor: colors.bg}} edges={['top']}>
      <View style={styles.header}>
        <View style={{flex: 1}}>
          <Txt variant="caption" color={colors.muted}>{trip?.name}</Txt>
          <Txt variant="h1">Balances</Txt>
        </View>
        <IconButton onPress={() => navigation.navigate('SettlementHistory')}>
          <History size={19} color={colors.text} />
        </IconButton>
      </View>

      <ScrollView
        contentContainerStyle={{padding: 16, paddingBottom: 40}}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} />}>
        <Card style={{backgroundColor: myNet >= 0 ? colors.successSoft : colors.dangerSoft}}>
          <View style={{flexDirection: 'row', alignItems: 'center'}}>
            <View style={[styles.bigIcon, {backgroundColor: '#FFFFFF88'}]}>
              {myNet >= 0 ? <ArrowDownLeft size={24} color={colors.success} /> : <ArrowUpRight size={24} color={colors.danger} />}
            </View>
            <View style={{marginLeft: 14, flex: 1}}>
              <Txt variant="caption" color={colors.muted}>{myNet > 0 ? 'You are owed' : myNet < 0 ? 'You owe' : 'You are all settled'}</Txt>
              <Txt variant="h1" color={myNet > 0 ? colors.success : myNet < 0 ? colors.danger : colors.text} style={{marginTop: 2}}>
                {formatMoney(Math.abs(myNet), currency)}
              </Txt>
            </View>
          </View>
          <View style={{flexDirection: 'row', gap: 10, marginTop: 16}}>
            <Button
              title="Settle up"
              icon={Scale}
              onPress={() => navigation.navigate('SettleUp')}
              style={{flex: 1}}
            />
            <Button
              title="History"
              variant="soft"
              onPress={() => navigation.navigate('SettlementHistory')}
              style={{flex: 1}}
            />
          </View>
        </Card>

        <View style={styles.totalsRow}>
          <Card style={{flex: 1}}>
            <Txt variant="caption" color={colors.muted}>Trip spend</Txt>
            <Txt variant="h3" style={{marginTop: 3}}>{formatMoney(data.balances.totals.total_spent_minor, currency)}</Txt>
          </Card>
          <Card style={{flex: 1}}>
            <Txt variant="caption" color={colors.muted}>Settled</Txt>
            <Txt variant="h3" style={{marginTop: 3}}>{formatMoney(data.balances.totals.settlements_confirmed_minor, currency)}</Txt>
          </Card>
        </View>

        <Txt variant="h3" style={{marginTop: 22, marginBottom: 4}}>Who pays whom</Txt>
        <Txt variant="caption" color={colors.muted} style={{marginBottom: 10}}>
          The fewest transfers to get everyone square.
        </Txt>
        {data.balances.suggestions.length === 0 ? (
          <Card style={{alignItems: 'center', paddingVertical: 22}}>
            <Check size={26} color={colors.success} />
            <Txt variant="body" style={{marginTop: 8}}>Everyone is square</Txt>
            <Txt variant="caption" color={colors.muted} style={{marginTop: 2}}>No settlements needed right now.</Txt>
          </Card>
        ) : (
          data.balances.suggestions.map((debt, index) => {
            const from = memberMap.get(debt.from_member_id);
            const to = memberMap.get(debt.to_member_id);
            return (
              <Card key={`${debt.from_member_id}-${debt.to_member_id}-${index}`} style={{marginBottom: 8}}>
                <View style={{flexDirection: 'row', alignItems: 'center'}}>
                  <View style={{flex: 1, flexDirection: 'row', alignItems: 'center'}}>
                    <Avatar name={from?.display_name} url={from?.avatar_url} size={34} />
                    <View style={{marginHorizontal: 8, alignItems: 'center'}}>
                      <ArrowRight size={16} color={colors.muted} />
                    </View>
                    <Avatar name={to?.display_name} url={to?.avatar_url} size={34} />
                    <View style={{marginLeft: 10, flex: 1}}>
                      <Txt variant="small" numberOfLines={1}>
                        <Text style={{fontFamily: fonts.medium}}>{from?.display_name ?? 'Member'}</Text> pays{' '}
                        <Text style={{fontFamily: fonts.medium}}>{to?.display_name ?? 'Member'}</Text>
                      </Txt>
                      <Txt variant="caption" color={colors.muted}>{formatMoney(debt.amount_minor, currency)}</Txt>
                    </View>
                  </View>
                  <Button
                    title="Settle"
                    size="sm"
                    variant="soft"
                    onPress={() =>
                      navigation.navigate('SettleUp', {fromMemberId: debt.from_member_id, toMemberId: debt.to_member_id})
                    }
                  />
                </View>
              </Card>
            );
          })
        )}

        <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 22, marginBottom: 10}}>
          <Txt variant="h3">Member balances</Txt>
          <Txt variant="caption" color={colors.muted}>Net position</Txt>
        </View>
        <Card style={{paddingVertical: 4}}>
          {data.balances.members.map((row, index) => {
            const member = memberMap.get(row.member_id);
            const width = Math.min(100, Math.abs(row.net_minor) / maxAbs * 100);
            return (
              <Pressable
                key={row.member_id}
                onPress={() => navigation.navigate('MemberDetail', {memberId: row.member_id})}
                style={[styles.balanceRow, index > 0 && {borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border}]}>
                <Avatar name={row.display_name} url={row.avatar_url} size={36} />
                <View style={{flex: 1, marginLeft: 10}}>
                  <View style={{flexDirection: 'row', justifyContent: 'space-between'}}>
                    <Txt variant="small" style={{fontFamily: fonts.medium}}>
                      {row.display_name}{member?.id === me?.id ? ' (you)' : ''}
                    </Txt>
                    <Txt variant="caption" color={row.net_minor > 0 ? colors.success : row.net_minor < 0 ? colors.danger : colors.muted}>
                      {row.net_minor > 0 ? '+' : ''}{formatMoney(row.net_minor, currency)}
                    </Txt>
                  </View>
                  <ProgressBar
                    value={width}
                    height={4}
                    color={row.net_minor >= 0 ? colors.success : colors.danger}
                    track={colors.surfaceAlt}
                    style={undefined}
                  />
                  <Txt variant="caption" color={colors.muted} style={{marginTop: 4}}>
                    paid {formatMoney(row.paid_minor, currency)} · share {formatMoney(row.share_minor, currency)}
                  </Txt>
                </View>
              </Pressable>
            );
          })}
        </Card>

        {(settlements.data ?? []).length > 0 ? (
          <View style={{marginTop: 22}}>
            <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10}}>
              <Txt variant="h3">Pending settlements</Txt>
              <Pressable onPress={() => navigation.navigate('SettlementHistory')}>
                <Text style={{color: colors.primary, fontSize: 12}}>History</Text>
              </Pressable>
            </View>
            {(settlements.data ?? []).map(row => (
              <Card key={row.id} style={{marginBottom: 8}}>
                <View style={{flexDirection: 'row', alignItems: 'center'}}>
                  <Clock size={18} color={colors.warning} />
                  <View style={{flex: 1, marginLeft: 10}}>
                    <Txt variant="small" style={{fontFamily: fonts.medium}}>
                      {row.from_member?.display_name} → {row.to_member?.display_name}
                    </Txt>
                    <Txt variant="caption" color={colors.muted}>{formatMoney(row.amount_minor, row.currency)} · {formatDate(row.payment_date)}</Txt>
                  </View>
                  {row.to_member_id === me?.id || me?.role === 'owner' ? (
                    <Button
                      title="Confirm"
                      size="sm"
                      onPress={async () => {
                        try {
                          await SettlementApi.confirm(trip?.id as number, row.id);
                          refresh();
                        } catch (error) {
                          Alert.alert('Could not confirm', errorMessage(error));
                        }
                      }}
                    />
                  ) : (
                    <Badge label={statusLabel(row.status)} tone="warning" />
                  )}
                </View>
              </Card>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

export function SettleUpScreen({navigation, route}: NativeStackScreenProps<AppStackParamList, 'SettleUp'>) {
  const {trip} = useTrip();
  const {colors} = useTheme();
  const {showToast} = useToast();
  const queryClient = useQueryClient();
  const members = useMembers();
  const me = useCurrentMember();
  const currency = trip?.currency ?? 'INR';
  const params = route.params ?? {};
  const [fromId, setFromId] = useState<number | undefined>(params.fromMemberId ?? me?.id);
  const [toId, setToId] = useState<number | undefined>(params.toMemberId);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayISO());
  const [method, setMethod] = useState('upi');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [sending, setSending] = useState(false);
  const [screenshot, setScreenshot] = useState<{uri: string; name: string; type: string} | null>(null);

  const activeMembers = members.data?.filter(member => member.status === 'active') ?? [];

  const pickScreenshot = async () => {
    const result = await launchImageLibrary({mediaType: 'photo', quality: 0.7, selectionLimit: 1});
    const asset = result.assets?.[0];
    if (!asset?.uri) {
      return;
    }
    setScreenshot({uri: asset.uri, name: asset.fileName ?? 'payment.jpg', type: asset.type ?? 'image/jpeg'});
  };

  const submit = async () => {
    if (!fromId || !toId || fromId === toId) {
      showToast('Choose two different members', 'error');
      return;
    }
    if (!amount || Number(amount) <= 0) {
      showToast('Enter an amount', 'error');
      return;
    }
    setSending(true);
    try {
      await SettlementApi.create(
        trip?.id as number,
        {
          from_member_id: fromId,
          to_member_id: toId,
          amount_minor: Math.round(Number(amount) * 100),
          currency,
          payment_method: method,
          payment_date: date,
          transaction_reference: reference.trim() || undefined,
          notes: notes.trim() || undefined,
        },
        screenshot ?? undefined,
      );
      queryClient.invalidateQueries({queryKey: ['settlements']});
      queryClient.invalidateQueries({queryKey: ['balances']});
      queryClient.invalidateQueries({queryKey: ['dashboard']});
      showToast('Settlement recorded — waiting for confirmation');
      navigation.goBack();
    } catch (error) {
      showToast(errorMessage(error), 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <SafeAreaView style={{flex: 1, backgroundColor: colors.bg}} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <IconButton onPress={() => navigation.goBack()}>
          <ArrowLeft size={20} color={colors.text} />
        </IconButton>
        <View style={{flex: 1, marginLeft: 8}}>
          <Txt variant="h2">Settle up</Txt>
          <Txt variant="caption" color={colors.muted}>Record a payment between members</Txt>
        </View>
      </View>
      <ScrollView contentContainerStyle={{padding: 16, paddingBottom: 50}} keyboardShouldPersistTaps="handled">
        <Card>
          <Txt variant="label" color={colors.textSoft}>Who is paying</Txt>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap: 8, marginVertical: 8}}>
            {activeMembers.map(member => (
              <Pressable
                key={member.id}
                onPress={() => setFromId(member.id)}
                style={[
                  styles.personChip,
                  {borderColor: fromId === member.id ? colors.primary : colors.border, backgroundColor: fromId === member.id ? colors.primarySoft : colors.surface},
                ]}>
                <Avatar name={member.display_name} url={member.avatar_url} size={26} />
                <Text style={{fontSize: 12, color: colors.textSoft, marginLeft: 6}}>{member.display_name.split(' ')[0]}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <Txt variant="label" color={colors.textSoft}>Paying to</Txt>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap: 8, marginTop: 8}}>
            {activeMembers.filter(member => member.id !== fromId).map(member => (
              <Pressable
                key={member.id}
                onPress={() => setToId(member.id)}
                style={[
                  styles.personChip,
                  {borderColor: toId === member.id ? colors.secondary : colors.border, backgroundColor: toId === member.id ? colors.secondarySoft : colors.surface},
                ]}>
                <Avatar name={member.display_name} url={member.avatar_url} size={26} />
                <Text style={{fontSize: 12, color: colors.textSoft, marginLeft: 6}}>{member.display_name.split(' ')[0]}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </Card>

        <Card style={{marginTop: 12}}>
          <AmountField label="Amount" value={amount} onChange={setAmount} currency={currency} />
          <DateField label="Payment date" value={date} onChange={setDate} />
          <FormField label="Payment method">
            <SelectField options={PAYMENT_METHODS.map(row => ({value: row.value, label: row.label}))} value={method} onChange={setMethod} />
          </FormField>
          <FormField label="Reference / UTR (optional)">
            <Input value={reference} onChangeText={setReference} placeholder="UPI reference" />
          </FormField>
          <FormField label="Notes (optional)">
            <Input value={notes} onChangeText={setNotes} multiline />
          </FormField>
          <Button
            title={screenshot ? 'Screenshot attached' : 'Attach payment screenshot'}
            variant="soft"
            icon={Camera}
            onPress={pickScreenshot}
            style={{marginTop: 6}}
          />
        </Card>

        <Txt variant="caption" color={colors.muted} style={{marginTop: 14, lineHeight: 18}}>
          The recipient (or an admin) confirms the payment. Balances update only after confirmation.
        </Txt>
        <Button title="Record settlement" onPress={submit} loading={sending} style={{marginTop: 16}} />
      </ScrollView>
    </SafeAreaView>
  );
}

export function SettlementHistoryScreen({navigation}: NativeStackScreenProps<AppStackParamList, 'SettlementHistory'>) {
  const {trip} = useTrip();
  const {colors} = useTheme();
  const {showToast} = useToast();
  const queryClient = useQueryClient();
  const me = useCurrentMember();
  const [status, setStatus] = useState<'all' | 'pending' | 'confirmed' | 'rejected' | 'cancelled' | 'reversed'>('all');
  const [rejecting, setRejecting] = useState<{id: number; mode: 'reject' | 'reverse'} | null>(null);
  const [reason, setReason] = useState('');
  const query = useQuery({
    queryKey: ['settlementsAll', trip?.id, status],
    queryFn: () => SettlementApi.list(trip?.id as number, {status, per_page: 100}),
    enabled: !!trip?.id,
  });
  const [refreshing, setRefreshing] = useState(false);

  const act = async (id: number, action: 'confirm' | 'cancel' | 'reject' | 'reverse') => {
    try {
      if (action === 'confirm') {
        await SettlementApi.confirm(trip?.id as number, id);
      } else if (action === 'cancel') {
        await SettlementApi.cancel(trip?.id as number, id);
      } else if (action === 'reject') {
        await SettlementApi.reject(trip?.id as number, id, reason || 'Rejected');
        setRejecting(null);
      } else {
        await SettlementApi.reverse(trip?.id as number, id, reason || 'Reversed');
        setRejecting(null);
      }
      setReason('');
      query.refetch();
      queryClient.invalidateQueries({queryKey: ['balances']});
      showToast('Settlement updated');
    } catch (error) {
      showToast(errorMessage(error), 'error');
    }
  };

  return (
    <SafeAreaView style={{flex: 1, backgroundColor: colors.bg}} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <IconButton onPress={() => navigation.goBack()}>
          <ArrowLeft size={20} color={colors.text} />
        </IconButton>
        <View style={{flex: 1, marginLeft: 8}}>
          <Txt variant="h2">Settlement history</Txt>
          <Txt variant="caption" color={colors.muted}>Confirm, cancel or reverse payments</Txt>
        </View>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{flexGrow: 0}} contentContainerStyle={{paddingHorizontal: 16, gap: 8, paddingBottom: 10}}>
        {['all', 'pending', 'confirmed', 'rejected', 'cancelled', 'reversed'].map(value => (
          <Pressable
            key={value}
            onPress={() => setStatus(value as typeof status)}
            style={[
              styles.filterChip,
              {backgroundColor: status === value ? colors.primary : colors.surface, borderColor: status === value ? colors.primary : colors.border},
            ]}>
            <Text style={{fontSize: 12, color: status === value ? '#FFFFFF' : colors.textSoft, textTransform: 'capitalize'}}>{value}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <ScrollView
        contentContainerStyle={{padding: 16, paddingBottom: 40}}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await query.refetch();
              setRefreshing(false);
            }}
            tintColor={colors.primary}
          />
        }>
        {query.isLoading ? (
          <Skeleton height={80} />
        ) : (query.data ?? []).length === 0 ? (
          <EmptyState icon={Scale} title="No settlements" description="Payments recorded between members will appear here." compact />
        ) : (
          (query.data ?? []).map(row => {
            const canConfirm = row.status === 'pending' && (row.to_member_id === me?.id || me?.role === 'owner' || me?.role === 'admin');
            const canCancel = row.status === 'pending' && (row.from_member_id === me?.id || me?.role === 'owner');
            return (
              <Card key={row.id} style={{marginBottom: 9}}>
                <View style={{flexDirection: 'row', alignItems: 'center'}}>
                  <Avatar name={row.from_member?.display_name} url={row.from_member?.avatar_url} size={32} />
                  <ArrowRight size={14} color={colors.muted} style={{marginHorizontal: 6}} />
                  <Avatar name={row.to_member?.display_name} url={row.to_member?.avatar_url} size={32} />
                  <View style={{flex: 1, marginLeft: 10}}>
                    <Txt variant="small" style={{fontFamily: fonts.medium}}>
                      {row.from_member?.display_name} paid {row.to_member?.display_name}
                    </Txt>
                    <Txt variant="caption" color={colors.muted}>
                      {formatDate(row.payment_date)} · {paymentMethodLabel(row.payment_method)} · {formatMoney(row.amount_minor, row.currency)}
                    </Txt>
                  </View>
                  <Badge
                    label={statusLabel(row.status)}
                    tone={row.status === 'confirmed' ? 'success' : row.status === 'pending' ? 'warning' : row.status === 'rejected' ? 'danger' : 'neutral'}
                  />
                </View>
                {row.status === 'pending' ? (
                  <View style={{flexDirection: 'row', gap: 8, marginTop: 10}}>
                    {canConfirm ? <Button title="Confirm" size="sm" onPress={() => act(row.id, 'confirm')} style={{flex: 1}} /> : null}
                    {canConfirm ? (
                      <Button title="Reject" size="sm" variant="soft" onPress={() => setRejecting({id: row.id, mode: 'reject'})} style={{flex: 1}} />
                    ) : null}
                    {canCancel ? (
                      <Button title="Cancel" size="sm" variant="ghost" onPress={() => act(row.id, 'cancel')} style={{flex: 1}} />
                    ) : null}
                  </View>
                ) : row.status === 'confirmed' && (me?.role === 'owner' || me?.role === 'admin') ? (
                  <Pressable onPress={() => setRejecting({id: row.id, mode: 'reverse'})} style={{marginTop: 8, alignSelf: 'flex-start'}}>
                    <Text style={{color: colors.danger, fontSize: 11}}>Reverse settlement</Text>
                  </Pressable>
                ) : null}
                {row.notes ? <Txt variant="caption" color={colors.muted} style={{marginTop: 6}}>{row.notes}</Txt> : null}
              </Card>
            );
          })
        )}
      </ScrollView>

      <ModalSheet
        visible={!!rejecting}
        onClose={() => setRejecting(null)}
        title={rejecting?.mode === 'replace' ? '' : rejecting?.mode === 'reverse' ? 'Reverse settlement' : 'Reject settlement'}>
        <FormField label="Reason">
          <Input value={reason} onChangeText={setReason} placeholder="Why is this payment not valid?" multiline />
        </FormField>
        <Button
          title={rejecting?.mode === 'reverse' ? 'Reverse' : 'Reject'}
          variant="soft"
          onPress={() => rejecting && act(rejecting.id, rejecting.mode)}
          style={{marginTop: 14}}
        />
      </ModalSheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8},
  bigIcon: {width: 52, height: 52, borderRadius: 17, alignItems: 'center', justifyContent: 'center'},
  totalsRow: {flexDirection: 'row', gap: 10, marginTop: 12},
  balanceRow: {flexDirection: 'row', alignItems: 'center', paddingVertical: 10},
  personChip: {flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 22, paddingHorizontal: 8, paddingVertical: 6},
  filterChip: {paddingHorizontal: 13, paddingVertical: 7, borderRadius: 18, borderWidth: 1},
});
