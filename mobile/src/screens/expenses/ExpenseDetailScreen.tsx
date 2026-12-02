import React, {useState} from 'react';
import {
  Alert,
  Image,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import {
  ArrowLeft,
  Calendar,
  Copy,
  CreditCard,
  MapPin,
  MessageSquare,
  MoreHorizontal,
  Pencil,
  ReceiptText,
  Send,
  Share2,
  Trash2,
  Undo2,
} from 'lucide-react-native';
import {ExpenseApi, ReceiptApi} from '../../api';
import {errorMessage} from '../../api/client';
import {AppStackParamList} from '../../navigation/types';
import {useAuth} from '../../store/AuthContext';
import {useTrip} from '../../store/TripContext';
import {useToast} from '../../store/ToastContext';
import {useCategories, useCurrentMember, useExpense, useMembers} from '../../hooks/queries';
import {useTheme, fonts, radius} from '../../theme';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Divider,
  EmptyState,
  IconButton,
  Input,
  ModalSheet,
  Skeleton,
  Txt,
} from '../../components/ui';
import {AmountField, DateField} from '../../components/forms';
import {formatMoney, percentOf} from '../../utils/money';
import {formatDate, formatDateTime, relativeTime} from '../../utils/dates';
import {paymentMethodLabel, splitMethodLabel, whatsappShareUri} from '../../utils/format';
import {CategoryIcon} from '../../components/ExpenseRow';

export function ExpenseDetailScreen({navigation, route}: NativeStackScreenProps<AppStackParamList, 'ExpenseDetail'>) {
  const {trip} = useTrip();
  const {user} = useAuth();
  const {colors} = useTheme();
  const {showToast} = useToast();
  const queryClient = useQueryClient();
  const expenseQuery = useExpense(route.params.expenseId);
  const members = useMembers();
  const me = useCurrentMember();
  const categories = useCategories();
  const currency = trip?.currency ?? 'INR';
  const expense = expenseQuery.data;
  const [comment, setComment] = useState('');
  const [refundOpen, setRefundOpen] = useState(false);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundDate, setRefundDate] = useState(new Date().toISOString().slice(0, 10));
  const [refundReason, setRefundReason] = useState('');
  const [refundTo, setRefundTo] = useState<number | undefined>();
  const [savingRefund, setSavingRefund] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const commentsQuery = useQuery({
    queryKey: ['expenseComments', trip?.id, route.params.expenseId],
    queryFn: () => ExpenseApi.comments(trip?.id as number, route.params.expenseId),
    enabled: !!trip?.id,
  });
  const refundsQuery = useQuery({
    queryKey: ['expenseRefunds', trip?.id, route.params.expenseId],
    queryFn: () => ExpenseApi.refunds(trip?.id as number, route.params.expenseId),
    enabled: !!trip?.id,
  });

  if (expenseQuery.isLoading || !expense) {
    return (
      <SafeAreaView style={{flex: 1, backgroundColor: colors.bg}} edges={['top', 'bottom']}>
        <View style={{padding: 16}}>
          <Skeleton height={140} />
          <Skeleton height={220} style={{marginTop: 14}} />
        </View>
      </SafeAreaView>
    );
  }

  const canModify = expense.created_by?.id === user?.id || me?.role === 'owner' || me?.role === 'admin';
  const category = expense.category ?? categories.data?.find(item => item.id === expense.category_id);
  const isDraft = expense.status === 'draft';
  const receiptMeta = expense.receipts ?? [];

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([expenseQuery.refetch(), commentsQuery.refetch(), refundsQuery.refetch()]);
    setRefreshing(false);
  };

  const share = async () => {
    const payerNames = (expense.payers ?? []).map(payer => (payer.payer_type === 'fund' ? 'Trip fund' : payer.display_name)).join(', ');
    const lines = [
      `${expense.title} · ${formatMoney(expense.base_amount_minor, currency)}`,
      `${formatDate(expense.transaction_date)} · ${payerNames} paid`,
      '',
      ...(expense.splits ?? []).map(split => `${split.display_name ?? 'Member'}: ${formatMoney(split.amount_minor, currency)}`),
      '',
      `Split via GoaSplit for ${trip?.name}`,
    ];
    try {
      await Share.share({message: lines.join('\n')});
    } catch {
      // User dismissed.
    }
  };

  const more = () => {
    const actions: Array<{text: string; style?: 'destructive' | 'cancel'; onPress?: () => void}> = [
      {text: 'Share summary', onPress: share},
      {
        text: 'Duplicate',
        onPress: async () => {
          try {
            const copy = await ExpenseApi.duplicate(trip?.id as number, expense.id);
            queryClient.invalidateQueries();
            showToast('Expense duplicated');
            navigation.replace('ExpenseDetail', {expenseId: copy.id});
          } catch (error) {
            showToast(errorMessage(error), 'error');
          }
        },
      },
    ];
    if (canModify) {
      actions.unshift({
        text: 'Edit expense',
        onPress: () => navigation.navigate('ExpenseForm', {expenseId: expense.id}),
      });
      actions.push({
        text: 'Delete expense',
        style: 'destructive',
        onPress: () => {
          Alert.alert('Delete expense?', 'This will be removed from all balances and kept in the activity log.', [
            {text: 'Cancel', style: 'cancel'},
            {
              text: 'Delete',
              style: 'destructive',
              onPress: async () => {
                try {
                  await ExpenseApi.destroy(trip?.id as number, expense.id);
                  queryClient.invalidateQueries();
                  showToast('Expense deleted');
                  navigation.goBack();
                } catch (error) {
                  showToast(errorMessage(error), 'error');
                }
              },
            },
          ]);
        },
      });
    }
    actions.push({text: 'Cancel', style: 'cancel'});
    Alert.alert('Expense options', undefined, actions);
  };

  const addComment = async () => {
    if (!comment.trim()) {
      return;
    }
    try {
      await ExpenseApi.addComment(trip?.id as number, expense.id, comment.trim());
      setComment('');
      commentsQuery.refetch();
    } catch (error) {
      showToast(errorMessage(error), 'error');
    }
  };

  const addRefund = async () => {
    if (!refundAmount) {
      return;
    }
    setSavingRefund(true);
    try {
      await ExpenseApi.addRefund(trip?.id as number, expense.id, {
        amount_minor: Math.round(Number(refundAmount) * 100),
        refund_date: refundDate,
        reason: refundReason.trim() || null,
        received_by_member_id: refundTo ?? me?.id ?? null,
      });
      setRefundOpen(false);
      setRefundAmount('');
      setRefundReason('');
      queryClient.invalidateQueries();
      showToast('Refund recorded');
    } catch (error) {
      showToast(errorMessage(error), 'error');
    } finally {
      setSavingRefund(false);
    }
  };

  const mainAmount = isDraft ? expense.amount_minor : expense.base_amount_minor;

  return (
    <SafeAreaView style={{flex: 1, backgroundColor: colors.bg}} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <IconButton onPress={() => navigation.goBack()}>
          <ArrowLeft size={20} color={colors.text} />
        </IconButton>
        <View style={{flex: 1, marginLeft: 8}}>
          <Txt variant="small" color={colors.muted}>{formatDate(expense.transaction_date, 'EEEE, d MMMM')}</Txt>
        </View>
        {canModify ? (
          <IconButton onPress={() => navigation.navigate('ExpenseForm', {expenseId: expense.id})} style={{marginRight: 8}}>
            <Pencil size={17} color={colors.text} />
          </IconButton>
        ) : null}
        <IconButton onPress={more}>
          <MoreHorizontal size={19} color={colors.text} />
        </IconButton>
      </View>

      <ScrollView
        contentContainerStyle={{paddingBottom: 60}}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} />}>
        <View style={{paddingHorizontal: 16}}>
          <Card>
            <View style={{flexDirection: 'row', alignItems: 'center'}}>
              <View style={[styles.categoryIcon, {backgroundColor: `${category?.color ?? colors.primary}18`}]}>
                <CategoryIcon icon={category?.icon} color={category?.color ?? colors.primary} size={24} />
              </View>
              <View style={{flex: 1, marginLeft: 12}}>
                <Txt variant="h2" numberOfLines={2}>{expense.title}</Txt>
                <View style={{flexDirection: 'row', alignItems: 'center', marginTop: 4, gap: 6}}>
                  <Txt variant="caption" color={colors.muted}>{category?.name ?? 'Uncategorised'}</Txt>
                  {isDraft ? <Badge label="Draft" tone="warning" /> : null}
                  {expense.refunded_minor > 0 ? <Badge label="Partially refunded" tone="success" /> : null}
                </View>
              </View>
            </View>
            <Txt variant="h1" style={{marginTop: 16, letterSpacing: -1}}>
              {formatMoney(mainAmount, expense.currency)}
            </Txt>
            {expense.currency !== currency ? (
              <Txt variant="caption" color={colors.muted} style={{marginTop: 2}}>
                ≈ {formatMoney(expense.base_amount_minor, currency)} at rate {Number(expense.exchange_rate)}
              </Txt>
            ) : null}
            <View style={styles.metaRow}>
              <View style={styles.metaItem}>
                <CreditCard size={14} color={colors.muted} />
                <Txt variant="caption" color={colors.muted} style={{marginLeft: 5}}>{paymentMethodLabel(expense.payment_method)}</Txt>
              </View>
              {expense.merchant_name ? (
                <View style={styles.metaItem}>
                  <MapPin size={14} color={colors.muted} />
                  <Txt variant="caption" color={colors.muted} style={{marginLeft: 5}}>{expense.merchant_name}</Txt>
                </View>
              ) : null}
              <View style={styles.metaItem}>
                <Calendar size={14} color={colors.muted} />
                <Txt variant="caption" color={colors.muted} style={{marginLeft: 5}}>{expense.transaction_time?.slice(0, 5) || '—'}</Txt>
              </View>
            </View>
            {expense.notes ? (
              <Txt variant="small" color={colors.textSoft} style={{marginTop: 12, lineHeight: 19}}>{expense.notes}</Txt>
            ) : null}
          </Card>

          <Card style={{marginTop: 12}}>
            <Txt variant="h3">Paid by</Txt>
            {(expense.payers ?? []).map(payer => (
              <View key={`${payer.id}`} style={styles.payerRow}>
                <Avatar name={payer.display_name} url={payer.avatar_url} size={34} />
                <View style={{flex: 1, marginLeft: 10}}>
                  <Txt variant="body" style={{fontFamily: fonts.medium}}>
                    {payer.payer_type === 'fund' ? 'Trip fund' : payer.display_name}
                  </Txt>
                  <Txt variant="caption" color={colors.muted}>{payer.payer_type === 'fund' ? 'Pooled contribution' : 'Paid the bill'}</Txt>
                </View>
                <Txt variant="body" style={{fontFamily: fonts.medium}}>{formatMoney(payer.amount_minor, currency)}</Txt>
              </View>
            ))}
            <Divider style={{marginVertical: 8}} />
            <View style={{flexDirection: 'row', justifyContent: 'space-between'}}>
              <Txt variant="small" color={colors.muted}>{splitMethodLabel(expense.split_method)}</Txt>
              <Txt variant="small" color={colors.muted}>{(expense.splits ?? []).length} participants</Txt>
            </View>
            {(expense.splits ?? []).map(split => (
              <View key={split.id} style={styles.payerRow}>
                <Avatar name={split.display_name} url={split.avatar_url} size={30} />
                <View style={{flex: 1, marginLeft: 10}}>
                  <Txt variant="small">{split.display_name ?? 'Member'}</Txt>
                  {split.percentage != null ? (
                    <Txt variant="caption" color={colors.muted}>{Number(split.percentage)}%</Txt>
                  ) : split.shares != null ? (
                    <Txt variant="caption" color={colors.muted}>{split.shares} shares</Txt>
                  ) : null}
                </View>
                <Txt variant="small" style={{fontFamily: fonts.medium}}>{formatMoney(split.amount_minor, currency)}</Txt>
              </View>
            ))}
          </Card>

          {expense.split_method === 'itemized' && (expense.items ?? []).length > 0 ? (
            <Card style={{marginTop: 12}}>
              <Txt variant="h3">Receipt breakdown</Txt>
              {(expense.items ?? []).map(item => (
                <View key={item.id} style={styles.itemRow}>
                  <View style={{flex: 1}}>
                    <Txt variant="small">{item.name}</Txt>
                    <Txt variant="caption" color={colors.muted}>
                      {Number(item.quantity)} × {formatMoney(item.unit_price_minor, currency)}
                      {item.discount_minor ? ` · −${formatMoney(item.discount_minor, currency)}` : ''}
                    </Txt>
                  </View>
                  <Txt variant="small" style={{fontFamily: fonts.medium}}>{formatMoney(item.line_total_minor, currency)}</Txt>
                </View>
              ))}
              <Divider style={{marginVertical: 8}} />
              {expense.cgst_minor ? <Row label="CGST" value={expense.cgst_minor} currency={currency} /> : null}
              {expense.sgst_minor ? <Row label="SGST" value={expense.sgst_minor} currency={currency} /> : null}
              {expense.igst_minor ? <Row label="IGST" value={expense.igst_minor} currency={currency} /> : null}
              {expense.service_charge_minor ? <Row label="Service charge" value={expense.service_charge_minor} currency={currency} /> : null}
              {expense.tip_minor ? <Row label="Tip" value={expense.tip_minor} currency={currency} /> : null}
              {expense.discount_minor ? <Row label="Discount" value={-expense.discount_minor} currency={currency} /> : null}
              {expense.round_off_minor ? <Row label="Round off" value={expense.round_off_minor} currency={currency} /> : null}
              <View style={{flexDirection: 'row', justifyContent: 'space-between', marginTop: 8}}>
                <Txt variant="body" style={{fontFamily: fonts.medium}}>Total</Txt>
                <Txt variant="body" style={{fontFamily: fonts.medium}}>{formatMoney(expense.base_amount_minor, currency)}</Txt>
              </View>
            </Card>
          ) : null}

          {receiptMeta.length > 0 ? (
            <Card style={{marginTop: 12}}>
              <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                <Txt variant="h3">Receipts</Txt>
                <Pressable onPress={() => navigation.navigate('ReceiptGallery', {expenseId: expense.id})}>
                  <Text style={{color: colors.primary, fontSize: 12}}>View all</Text>
                </Pressable>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap: 10, marginTop: 10}}>
                {receiptMeta.map(receipt => {
                  const source = ReceiptApi.imageSource(receipt.id);
                  return (
                    <Pressable key={receipt.id} onPress={() => navigation.navigate('ReceiptGallery', {expenseId: expense.id})}>
                      <Image source={source} style={styles.receiptThumb} />
                    </Pressable>
                  );
                })}
              </ScrollView>
            </Card>
          ) : null}

          {expense.refunded_minor > 0 || (refundsQuery.data ?? []).length > 0 ? (
            <Card style={{marginTop: 12}}>
              <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                <Txt variant="h3">Refunds</Txt>
                <Pressable onPress={() => setRefundOpen(true)}>
                  <Text style={{color: colors.primary, fontSize: 12}}>+ Add refund</Text>
                </Pressable>
              </View>
              {(refundsQuery.data ?? []).map(refund => (
                <View key={refund.id} style={styles.itemRow}>
                  <View style={{flex: 1}}>
                    <Txt variant="small" style={{fontFamily: fonts.medium}}>{refund.reason || 'Refund'}</Txt>
                    <Txt variant="caption" color={colors.muted}>
                      {formatDate(refund.refund_date)} · {refund.status}
                    </Txt>
                  </View>
                  <Txt variant="small" color={colors.success}>{formatMoney(refund.amount_minor, currency)}</Txt>
                  {refund.status === 'recorded' && canModify ? (
                    <Pressable
                      onPress={() =>
                        Alert.alert('Void refund?', 'The refund will be marked void and balances recalculated.', [
                          {text: 'Cancel', style: 'cancel'},
                          {
                            text: 'Void',
                            style: 'destructive',
                            onPress: async () => {
                              try {
                                await ExpenseApi.voidRefund(trip?.id as number, refund.id, 'Voided from mobile');
                                queryClient.invalidateQueries();
                              } catch (error) {
                                showToast(errorMessage(error), 'error');
                              }
                            },
                          },
                        ])
                      }
                      style={{marginLeft: 10}}>
                      <Undo2 size={15} color={colors.muted} />
                    </Pressable>
                  ) : null}
                </View>
              ))}
            </Card>
          ) : (
            <Pressable onPress={() => setRefundOpen(true)} style={{alignSelf: 'flex-end', marginTop: 12}}>
              <Text style={{color: colors.primary, fontSize: 12}}>+ Record a refund</Text>
            </Pressable>
          )}

          <Card style={{marginTop: 12}}>
            <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
              <Txt variant="h3">Comments</Txt>
              <MessageSquare size={17} color={colors.muted} />
            </View>
            {(commentsQuery.data ?? []).length === 0 ? (
              <Txt variant="caption" color={colors.muted} style={{marginTop: 8}}>
                Ask the crew a question or leave a note about this bill.
              </Txt>
            ) : (
              (commentsQuery.data ?? []).map(item => (
                <View key={item.id} style={styles.commentRow}>
                  <Avatar name={item.user?.name ?? 'Member'} size={28} />
                  <View style={{flex: 1, marginLeft: 9}}>
                    <Txt variant="small">
                      <Text style={{fontFamily: fonts.medium}}>{item.user?.name ?? 'Member'}</Text>{' '}
                      <Text style={{color: colors.muted, fontSize: 11}}>{relativeTime(item.created_at)}</Text>
                    </Txt>
                    <Txt variant="small" style={{marginTop: 2}}>{item.body}</Txt>
                  </View>
                </View>
              ))
            )}
            <View style={{flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10}}>
              <View style={{flex: 1}}>
                <Input placeholder="Add a comment…" value={comment} onChangeText={setComment} />
              </View>
              <IconButton onPress={addComment} style={{backgroundColor: colors.primary}}>
                <Send size={16} color="#FFFFFF" />
              </IconButton>
            </View>
          </Card>

          <Txt variant="caption" color={colors.muted} style={{textAlign: 'center', marginTop: 18}}>
            Added by {expense.created_by?.name ?? 'a member'} · {formatDateTime(expense.created_at)}
          </Txt>
        </View>
      </ScrollView>

      <ModalSheet visible={refundOpen} onClose={() => setRefundOpen(false)} title="Record a refund">
        <AmountField label="Refund amount" value={refundAmount} onChange={setRefundAmount} currency={currency} />
        <DateField label="Refund date" value={refundDate} onChange={setRefundDate} />
        <Txt variant="caption" color={colors.muted} style={{marginTop: 10}}>Received by</Txt>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap: 8, marginTop: 8}}>
          {members.data?.map(member => (
            <Pressable
              key={member.id}
              onPress={() => setRefundTo(member.id)}
              style={[
                styles.refundPerson,
                {borderColor: refundTo === member.id ? colors.primary : colors.border, backgroundColor: refundTo === member.id ? colors.primarySoft : colors.surface},
              ]}>
              <Avatar name={member.display_name} url={member.avatar_url} size={22} />
              <Text style={{fontSize: 11, color: colors.textSoft, marginLeft: 5}}>{member.display_name.split(' ')[0]}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <View style={{marginTop: 12}}>
          <Input label="Reason (optional)" value={refundReason} onChangeText={setRefundReason} placeholder="Returned a dish" />
        </View>
        <Button title="Save refund" onPress={addRefund} loading={savingRefund} style={{marginTop: 16}} />
      </ModalSheet>
    </SafeAreaView>
  );
}

function Row({label, value, currency}: {label: string; value: number; currency: string}) {
  const {colors} = useTheme();
  return (
    <View style={{flexDirection: 'row', justifyContent: 'space-between', marginTop: 4}}>
      <Txt variant="caption" color={colors.muted}>{label}</Txt>
      <Txt variant="caption" color={colors.muted}>{formatMoney(value, currency)}</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8},
  categoryIcon: {width: 52, height: 52, borderRadius: 17, alignItems: 'center', justifyContent: 'center'},
  metaRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 14},
  metaItem: {flexDirection: 'row', alignItems: 'center'},
  payerRow: {flexDirection: 'row', alignItems: 'center', paddingVertical: 9},
  itemRow: {flexDirection: 'row', alignItems: 'center', paddingVertical: 8},
  receiptThumb: {width: 84, height: 104, borderRadius: 12, backgroundColor: '#EEE'},
  commentRow: {flexDirection: 'row', alignItems: 'flex-start', marginTop: 12},
  refundPerson: {flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 20, paddingHorizontal: 8, paddingVertical: 6},
});
