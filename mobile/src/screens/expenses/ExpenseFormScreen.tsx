import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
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
  ArrowLeft,
  Camera,
  Check,
  ChevronDown,
  ImagePlus,
  Plus,
  ReceiptText,
  ScanLine,
  Trash2,
  X,
} from 'lucide-react-native';
import {ExpenseApi, OcrApi, ReceiptApi, UploadFile} from '../../api';
import {
  errorMessage,
  isDuplicateError,
  isNetworkError,
} from '../../api/client';
import {Expense, OcrScan} from '../../api/types';
import {AppStackParamList} from '../../navigation/types';
import {useTrip} from '../../store/TripContext';
import {useToast} from '../../store/ToastContext';
import {useOffline} from '../../store/OfflineContext';
import {
  useCategories,
  useCurrentMember,
  useFund,
  useMembers,
} from '../../hooks/queries';
import {useTheme, fonts, radius} from '../../theme';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Chip,
  IconButton,
  Input,
  ModalSheet,
  SegmentedControl,
  Txt,
} from '../../components/ui';
import {AmountField, DateField, FormField, SelectField} from '../../components/forms';
import {
  computeItemizedSplits,
  computeSplits,
  DraftCharge,
  DraftItem,
  splitMethodLabel,
  SplitMethod,
  SplitResult,
} from '../../utils/splits';
import {formatMoney, fromMinor, toMinor, convertToBase} from '../../utils/money';
import {formatDate, nowTime, todayISO} from '../../utils/dates';
import {
  generateUuid,
  PAYMENT_METHODS,
  paymentMethodLabel,
  SPLIT_METHODS,
} from '../../utils/format';
import {enqueueExpense} from '../../offline/queue';

const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'THB', 'LKR', 'JPY'];

type PayerMode = 'single' | 'multiple' | 'fund';
interface PayerDraft {
  memberId?: number;
  amount: string;
}

type ParticipantValues = Record<number, string>;

function uid(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function numberOrZero(value: string): number {
  const parsed = Number.parseFloat(value.replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : 0;
}

export function ExpenseFormScreen({navigation, route}: NativeStackScreenProps<AppStackParamList, 'ExpenseForm'>) {
  const {trip} = useTrip();
  const {colors} = useTheme();
  const {showToast} = useToast();
  const {online} = useOffline();
  const queryClient = useQueryClient();
  const membersQuery = useMembers();
  const categoriesQuery = useCategories();
  const me = useCurrentMember();
  const fundQuery = useFund();
  const currency = trip?.currency ?? 'INR';
  const expenseId = route.params?.expenseId;
  const duplicateId = route.params?.duplicateId;
  const scanId = route.params?.scanId;
  const isPersonal = route.params?.personal;

  const members = useMemo(
    () => (membersQuery.data ?? []).filter(member => member.status === 'active'),
    [membersQuery.data],
  );

  const sourceQuery = useQuery({
    queryKey: ['expenseSource', trip?.id, expenseId ?? duplicateId],
    queryFn: () => ExpenseApi.show(trip?.id as number, (expenseId ?? duplicateId) as number),
    enabled: !!trip?.id && !!(expenseId ?? duplicateId),
  });
  const scanQuery = useQuery({
    queryKey: ['ocrScan', trip?.id, scanId],
    queryFn: () => OcrApi.show(trip?.id as number, scanId as number),
    enabled: !!trip?.id && !!scanId,
  });

  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [expenseCurrency, setExpenseCurrency] = useState(currency);
  const [exchangeRate, setExchangeRate] = useState('');
  const [categoryId, setCategoryId] = useState<number | undefined>();
  const [date, setDate] = useState(route.params?.date ?? todayISO());
  const [time, setTime] = useState(nowTime());
  const [merchant, setMerchant] = useState('');
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [splitMethod, setSplitMethod] = useState<SplitMethod>('equal');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [exactValues, setExactValues] = useState<ParticipantValues>({});
  const [percentValues, setPercentValues] = useState<ParticipantValues>({});
  const [shareValues, setShareValues] = useState<ParticipantValues>({});
  const [adjustValues, setAdjustValues] = useState<ParticipantValues>({});
  const [payerMode, setPayerMode] = useState<PayerMode>('single');
  const [payerId, setPayerId] = useState<number | undefined>();
  const [multiPayers, setMultiPayers] = useState<PayerDraft[]>([{memberId: undefined, amount: ''}]);
  const [receiptIds, setReceiptIds] = useState<number[]>([]);
  const [receiptMeta, setReceiptMeta] = useState<Array<{id: number; name: string}>>([]);
  const [items, setItems] = useState<DraftItem[]>([]);
  const [charges, setCharges] = useState<DraftCharge[]>([]);
  const [discount, setDiscount] = useState('');
  const [roundOff, setRoundOff] = useState('');
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [chargeModalOpen, setChargeModalOpen] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemDraft, setItemDraft] = useState({
    name: '',
    quantity: '1',
    price: '',
    discount: '',
    memberIds: [] as number[],
  });
  const [chargeDraft, setChargeDraft] = useState<{type: DraftCharge['type']; label: string; amount: string; distribution: 'equal' | 'proportional'}>(
    {type: 'service_charge', label: 'Service charge', amount: '', distribution: 'proportional'},
  );
  const [payerSheetOpen, setPayerSheetOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const hydrated = useRef(false);
  const clientUuid = useRef(generateUuid());
  const version = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!me?.id || hydrated.current) {
      return;
    }
    setPayerId(me.id);
    setSelectedIds(members.map(member => member.id));
  }, [me?.id, members]);

  useEffect(() => {
    if (hydrated.current || !sourceQuery.data) {
      return;
    }
    const expense = sourceQuery.data;
    hydrated.current = true;
    setTitle(duplicateId ? `${expense.title} (copy)` : expense.title);
    setAmount(fromMinor(expense.amount_minor, expense.currency));
    setExpenseCurrency(expense.currency);
    if (expense.currency !== currency) {
      setExchangeRate(String(expense.exchange_rate ?? ''));
    }
    setCategoryId(expense.category_id ?? undefined);
    setDate(duplicateId ? todayISO() : expense.transaction_date);
    setTime(expense.transaction_time?.slice(0, 5) ?? nowTime());
    setMerchant(expense.merchant_name ?? '');
    setDescription(expense.description ?? '');
    setNotes(expense.notes ?? '');
    setInvoiceNumber(expense.invoice_number ?? '');
    setPaymentMethod(expense.payment_method);
    setSplitMethod((expense.split_method as SplitMethod) ?? 'equal');
    setSelectedIds((expense.splits ?? []).map(split => split.member_id));
    setExactValues(
      Object.fromEntries((expense.splits ?? []).map(split => [split.member_id, fromMinor(split.amount_minor, currency)])),
    );
    setPercentValues(
      Object.fromEntries(
        (expense.splits ?? []).map(split => [
          split.member_id,
          split.percentage != null ? String(Number(split.percentage)) : '',
        ]),
      ),
    );
    setShareValues(
      Object.fromEntries((expense.splits ?? []).map(split => [split.member_id, split.shares != null ? String(split.shares) : ''])),
    );
    setAdjustValues(
      Object.fromEntries(
        (expense.splits ?? []).map(split => [split.member_id, fromMinor(split.adjustment_minor, currency)]),
      ),
    );
    const payers = expense.payers ?? [];
    if (payers.some(payer => payer.payer_type === 'fund')) {
      setPayerMode('fund');
    } else if (payers.length > 1) {
      setPayerMode('multiple');
      setMultiPayers(
        payers.map(payer => ({
          memberId: payer.member_id ?? undefined,
          amount: fromMinor(payer.amount_minor, currency),
        })),
      );
    } else {
      setPayerMode('single');
      setPayerId(payers[0]?.member_id ?? undefined);
    }
    setReceiptIds((expense.receipts ?? []).map(receipt => receipt.id));
    setReceiptMeta((expense.receipts ?? []).map(receipt => ({id: receipt.id, name: receipt.original_name})));
    if (expense.split_method === 'itemized') {
      setItems(
        (expense.items ?? []).map(item => ({
          id: uid(),
          name: item.name,
          quantity: String(item.quantity),
          unit_price_minor: item.unit_price_minor,
          discount_minor: item.discount_minor,
          member_ids: item.members.map(member => member.member_id),
          split_method: item.split_method === 'individual' ? 'individual' : 'equal',
          amounts: Object.fromEntries(item.members.map(member => [member.member_id, member.amount_minor])),
        })),
      );
      const chargeRows = Array.isArray(expense.additional_charges) ? expense.additional_charges : [];
      setCharges(
        chargeRows.map((charge: any) => ({
          id: uid(),
          type: charge.type ?? 'other',
          label: charge.label ?? 'Charge',
          amount_minor: Number(charge.amount_minor ?? 0),
          distribution: charge.distribution ?? 'equal',
        })),
      );
      setDiscount(expense.discount_minor ? fromMinor(expense.discount_minor, currency) : '');
      setRoundOff(expense.round_off_minor ? fromMinor(expense.round_off_minor, currency) : '');
    }
    version.current = expense.version;
    clientUuid.current = duplicateId ? generateUuid() : expense.uuid;
  }, [sourceQuery.data, duplicateId, currency]);

  useEffect(() => {
    if (!scanQuery.data || hydrated.current) {
      return;
    }
    const scan = scanQuery.data;
    if (scan.status !== 'completed' || !scan.parsed) {
      return;
    }
    hydrated.current = true;
    const parsed = scan.parsed;
    setTitle(parsed.merchant_name ? `Bill · ${parsed.merchant_name}` : 'Scanned receipt');
    const total = parsed.grand_total_minor ?? parsed.amount_paid_minor ?? parsed.subtotal_minor ?? 0;
    if (total > 0) {
      setAmount(fromMinor(total, parsed.currency ?? currency));
    }
    setExpenseCurrency(parsed.currency ?? currency);
    setMerchant(parsed.merchant_name ?? '');
    setInvoiceNumber(parsed.invoice_number ?? '');
    if (parsed.receipt_date) {
      setDate(parsed.receipt_date);
    }
    if (parsed.receipt_time) {
      setTime(parsed.receipt_time.slice(0, 5));
    }
    if (parsed.category_id) {
      setCategoryId(parsed.category_id);
    }
    if (parsed.payment_method && PAYMENT_METHODS.some(method => method.value === parsed.payment_method)) {
      setPaymentMethod(parsed.payment_method);
    }
    setReceiptIds(prev => (scan.receipt_id && !prev.includes(scan.receipt_id) ? [...prev, scan.receipt_id] : prev));
    if (scan.receipt_id) {
      setReceiptMeta(prev => [...prev, {id: scan.receipt_id, name: 'Scanned bill'}]);
    }
    showToast('Receipt details filled in');
  }, [scanQuery.data, currency, showToast]);

  useEffect(() => {
    if (hydrated.current) {
      return;
    }
    if (selectedIds.length === 0 && members.length > 0) {
      setSelectedIds(members.map(member => member.id));
    }
  }, [members, selectedIds.length]);

  const totalMinor = useMemo(() => {
    try {
      return toMinor(amount || '0', expenseCurrency);
    } catch {
      return 0;
    }
  }, [amount, expenseCurrency]);

  const rate = numberOrZero(exchangeRate) || 0;
  const foreign = expenseCurrency !== currency;
  const baseTotal = foreign ? convertToBase(totalMinor, expenseCurrency, currency, rate) : totalMinor;

  const itemExpected = useMemo(() => {
    const itemsTotal = items.reduce(
      (sum, item) => sum + Math.round(Number(item.quantity || '1') * item.unit_price_minor) - item.discount_minor,
      0,
    );
    const chargesTotal = charges.reduce((sum, charge) => sum + charge.amount_minor, 0);
    return {
      itemsTotal,
      chargesTotal,
      total: itemsTotal + chargesTotal - (toMinor(discount || '0', currency) || 0) + (toMinor(roundOff || '0', currency) || 0),
    };
  }, [items, charges, discount, roundOff, currency]);

  const effectiveTotal = splitMethod === 'itemized' ? Math.max(0, itemExpected.total) : baseTotal;

  useEffect(() => {
    if (splitMethod === 'itemized') {
      setAmount(fromMinor(Math.max(0, itemExpected.total), currency));
      if (expenseCurrency !== currency) {
        setExpenseCurrency(currency);
        setExchangeRate('');
      }
    }
  }, [splitMethod, itemExpected.total, currency, expenseCurrency]);

  const participantRows = useMemo(() => {
    const rows = selectedIds.map(memberId => {
      const base: {member_id: number; amount_minor?: number; percentage?: number; shares?: number; adjustment_minor?: number} = {member_id: memberId};
      if (splitMethod === 'exact') {
        base.amount_minor = toMinor(exactValues[memberId] || '0', currency) || 0;
      } else if (splitMethod === 'percentage') {
        base.percentage = numberOrZero(percentValues[memberId] || '0');
      } else if (splitMethod === 'shares') {
        base.shares = Math.trunc(numberOrZero(shareValues[memberId] || '0'));
      } else if (splitMethod === 'adjustment') {
        base.adjustment_minor = toMinor(adjustValues[memberId] || '0', currency) || 0;
      }
      return base;
    });
    return rows;
  }, [selectedIds, splitMethod, exactValues, percentValues, shareValues, adjustValues, currency]);

  const preview = useMemo(() => {
    try {
      if (effectiveTotal <= 0) {
        return {splits: [] as SplitResult[], error: null as string | null, expected: effectiveTotal};
      }
      if (splitMethod === 'itemized') {
        const result = computeItemizedSplits(
          {
            items,
            charges,
            discount_minor: toMinor(discount || '0', currency) || 0,
            round_off_minor: toMinor(roundOff || '0', currency) || 0,
          },
          participantRows,
        );
        return {splits: result.splits, error: null, expected: result.expectedTotal};
      }
      return {
        splits: computeSplits(splitMethod, effectiveTotal, participantRows),
        error: null,
        expected: effectiveTotal,
      };
    } catch (err) {
      return {
        splits: [] as SplitResult[],
        error: err instanceof Error ? err.message : 'Cannot compute split',
        expected: effectiveTotal,
      };
    }
  }, [splitMethod, effectiveTotal, participantRows, items, charges, discount, roundOff, currency]);

  const selectedMembers = members.filter(member => selectedIds.includes(member.id));
  const payerLabel =
    payerMode === 'fund'
      ? 'Trip fund'
      : members.find(member => member.id === payerId)?.display_name ?? 'Select payer';

  const toggleParticipant = (memberId: number) => {
    setSelectedIds(prev => (prev.includes(memberId) ? prev.filter(id => id !== memberId) : [...prev, memberId]));
  };

  const evenlyPercentages = () => {
    if (selectedIds.length === 0) {
      return;
    }
    const base = Math.floor(1000000 / selectedIds.length);
    let remainder = 1000000 - base * selectedIds.length;
    setPercentValues(
      Object.fromEntries(
        selectedIds.map(id => {
          const extra = remainder > 0 ? 1 : 0;
          remainder -= extra;
          return [id, ((base + extra) / 10000).toFixed(2)];
        }),
      ),
    );
  };

  const evenlyShares = () => {
    setShareValues(Object.fromEntries(selectedIds.map(id => [id, '1'])));
  };

  const pickReceipt = async () => {
    const result = await launchImageLibrary({mediaType: 'photo', quality: 0.8, selectionLimit: 1});
    const asset = result.assets?.[0];
    if (!asset?.uri) {
      return;
    }
    setUploading(true);
    try {
      const file: UploadFile = {
        uri: asset.uri,
        name: asset.fileName ?? `receipt-${Date.now()}.jpg`,
        type: asset.type ?? 'image/jpeg',
      };
      const receipt = await ReceiptApi.upload(trip?.id as number, file);
      setReceiptIds(prev => [...prev, receipt.id]);
      setReceiptMeta(prev => [...prev, {id: receipt.id, name: receipt.original_name}]);
      showToast('Receipt attached');
    } catch (err) {
      showToast(errorMessage(err), 'error');
    } finally {
      setUploading(false);
    }
  };

  const removeReceipt = async (id: number) => {
    setReceiptIds(prev => prev.filter(value => value !== id));
    setReceiptMeta(prev => prev.filter(meta => meta.id !== id));
    try {
      await ReceiptApi.destroy(trip?.id as number, id);
    } catch {
      // Receipt may already be attached; leave the local UI unchanged.
    }
  };

  const openNewItem = () => {
    setEditingItemId(null);
    setItemDraft({
      name: '',
      quantity: '1',
      price: '',
      discount: '',
      memberIds: selectedIds,
    });
    setItemModalOpen(true);
  };

  const editItem = (item: DraftItem) => {
    setEditingItemId(item.id);
    setItemDraft({
      name: item.name,
      quantity: item.quantity,
      price: fromMinor(item.unit_price_minor, currency),
      discount: item.discount_minor ? fromMinor(item.discount_minor, currency) : '',
      memberIds: item.member_ids,
    });
    setItemModalOpen(true);
  };

  const saveItem = () => {
    if (!itemDraft.name.trim() || itemDraft.memberIds.length === 0) {
      showToast('Add an item name and assign members', 'error');
      return;
    }
    const row: DraftItem = {
      id: editingItemId ?? uid(),
      name: itemDraft.name.trim(),
      quantity: itemDraft.quantity || '1',
      unit_price_minor: toMinor(itemDraft.price || '0', currency) || 0,
      discount_minor: toMinor(itemDraft.discount || '0', currency) || 0,
      member_ids: itemDraft.memberIds,
      split_method: itemDraft.memberIds.length === 1 ? 'individual' : 'equal',
      amounts: {},
      percentages: {},
      shares: {},
    };
    setItems(prev => (editingItemId ? prev.map(item => (item.id === editingItemId ? row : item)) : [...prev, row]));
    setItemModalOpen(false);
  };

  const saveCharge = () => {
    const amountMinor = toMinor(chargeDraft.amount || '0', currency) || 0;
    if (amountMinor <= 0) {
      showToast('Enter a charge amount', 'error');
      return;
    }
    setCharges(prev => [
      ...prev,
      {
        id: uid(),
        type: chargeDraft.type,
        label: chargeDraft.label || chargeDraft.type.replaceAll('_', ' '),
        amount_minor: amountMinor,
        distribution: chargeDraft.distribution,
      },
    ]);
    setChargeModalOpen(false);
    setChargeDraft({type: 'service_charge', label: 'Service charge', amount: '', distribution: 'proportional'});
  };

  const validate = (allowDuplicate = false): {ok: boolean; payload?: Record<string, unknown>} => {
    if (!title.trim()) {
      setError('Give this expense a title.');
      return {ok: false};
    }
    if (!amount || totalMinor <= 0) {
      setError('Enter an amount greater than zero.');
      return {ok: false};
    }
    if (foreign && rate <= 0) {
      setError(`Enter the exchange rate for 1 ${expenseCurrency} in ${currency}.`);
      return {ok: false};
    }
    if (selectedIds.length === 0) {
      setError('Select at least one participant.');
      return {ok: false};
    }
    if (splitMethod === 'individual' && selectedIds.length !== 1) {
      setError('Individual split needs exactly one participant.');
      return {ok: false};
    }
    if (preview.error) {
      setError(preview.error);
      return {ok: false};
    }
    if (effectiveTotal <= 0) {
      setError('The expense total must be greater than zero.');
      return {ok: false};
    }
    if (foreign && payerMode === 'multiple') {
      setError('Split payers are only supported in the trip currency.');
      return {ok: false};
    }
    if (payerMode === 'single' && !payerId) {
      setError('Choose who paid.');
      return {ok: false};
    }
    if (payerMode === 'fund' && !fundQuery.data?.fund) {
      setError('Create a trip fund before paying from it.');
      return {ok: false};
    }
    if (payerMode === 'multiple') {
      const sum = multiPayers.reduce((total, payer) => total + (toMinor(payer.amount || '0', currency) || 0), 0);
      if (sum !== effectiveTotal || multiPayers.some(payer => !payer.memberId)) {
        setError('Multiple payer amounts must add up exactly to the expense total.');
        return {ok: false};
      }
    }

    let payers: Array<Record<string, unknown>>;
    if (payerMode === 'fund') {
      payers = [{payer_type: 'fund', amount_minor: effectiveTotal}];
    } else if (payerMode === 'multiple') {
      payers = multiPayers.map(payer => ({
        member_id: payer.memberId,
        amount_minor: toMinor(payer.amount || '0', currency),
      }));
    } else {
      payers = [{member_id: payerId, amount_minor: effectiveTotal}];
    }

    let itemPayload: Array<Record<string, unknown>> | undefined;
    let chargePayload: Array<Record<string, unknown>> | undefined;
    if (splitMethod === 'itemized') {
      try {
        const result = computeItemizedSplits(
          {
            items,
            charges,
            discount_minor: toMinor(discount || '0', currency) || 0,
            round_off_minor: toMinor(roundOff || '0', currency) || 0,
          },
          participantRows,
        );
        itemPayload = result.itemPayload;
        chargePayload = result.chargePayload;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Check the itemised receipt.');
        return {ok: false};
      }
    }

    const payload: Record<string, unknown> = {
      title: title.trim(),
      description: description.trim() || null,
      category_id: categoryId ?? null,
      merchant_name: merchant.trim() || null,
      amount_minor: splitMethod === 'itemized' ? effectiveTotal : totalMinor,
      currency: splitMethod === 'itemized' ? currency : expenseCurrency,
      transaction_date: date,
      transaction_time: time || null,
      payment_method: paymentMethod,
      split_method: splitMethod,
      participants: splitMethod === 'itemized' ? participantRows.map(row => ({member_id: row.member_id})) : participantRows,
      payers,
      notes: notes.trim() || null,
      invoice_number: invoiceNumber.trim() || null,
      receipt_ids: receiptIds,
      status: savingDraft ? 'draft' : 'recorded',
      client_uuid: clientUuid.current,
      allow_duplicate: allowDuplicate,
      version: version.current,
    };
    if (splitMethod === 'itemized') {
      payload.amount_minor = effectiveTotal;
      payload.currency = currency;
      payload.items = itemPayload;
      payload.additional_charges = chargePayload;
      payload.discount_minor = toMinor(discount || '0', currency) || 0;
      payload.round_off_minor = toMinor(roundOff || '0', currency) || 0;
    }
    if (foreign && splitMethod !== 'itemized') {
      payload.exchange_rate = rate;
    }
    if (isPersonal && !expenseId) {
      payload.is_personal = true;
    }
    return {ok: true, payload};
  };

  const [savingDraft, setSavingDraft] = useState(false);

  const submit = async (allowDuplicate = false, draft = false) => {
    setSavingDraft(draft);
    setError(null);
    const result = validate(allowDuplicate);
    if (!result.ok || !result.payload) {
      return;
    }
    if (!online && !expenseId) {
      try {
        await enqueueExpense(trip?.id as number, result.payload as any);
        showToast('Saved offline. It will sync when you reconnect.');
        navigation.goBack();
      } catch (err) {
        setError(errorMessage(err));
      }
      return;
    }
    setSaving(true);
    try {
      if (expenseId) {
        await ExpenseApi.update(trip?.id as number, expenseId, result.payload as any);
        showToast('Expense updated');
      } else {
        await ExpenseApi.create(trip?.id as number, result.payload as any);
        showToast(draft ? 'Draft saved' : 'Expense added');
      }
      queryClient.invalidateQueries();
      navigation.goBack();
    } catch (err) {
      if (isDuplicateError(err) && !allowDuplicate) {
        Alert.alert(
          'Possible duplicate',
          'A similar expense exists on this date. Add it anyway?',
          [
            {text: 'Cancel', style: 'cancel'},
            {text: 'Add anyway', onPress: () => submit(true, draft)},
          ],
        );
        return;
      }
      if (!expenseId && isNetworkError(err)) {
        try {
          await enqueueExpense(trip?.id as number, result.payload as any);
          showToast('Network lost. Saved offline and queued.');
          navigation.goBack();
          return;
        } catch {
          // Fall through to show the original error.
        }
      }
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const loadingSource = (sourceQuery.isLoading && (expenseId || duplicateId)) || scanQuery.isLoading;

  return (
    <SafeAreaView style={{flex: 1, backgroundColor: colors.bg}} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={{flex: 1}} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          <IconButton onPress={() => navigation.goBack()}>
            <ArrowLeft size={20} color={colors.text} />
          </IconButton>
          <View style={{flex: 1, marginLeft: 8}}>
            <Txt variant="h2">{expenseId ? 'Edit expense' : 'New expense'}</Txt>
            <Txt variant="caption" color={colors.muted}>
              {trip?.name} · {formatDate(date)}
            </Txt>
          </View>
          <Pressable onPress={() => submit(false, true)} hitSlop={8}>
            <Txt variant="small" color={colors.primary} style={{fontFamily: fonts.medium}}>Save draft</Txt>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={{padding: 16, paddingBottom: 130}} keyboardShouldPersistTaps="handled">
          {loadingSource ? (
            <Txt variant="small" color={colors.muted} style={{marginBottom: 12}}>Loading…</Txt>
          ) : null}
          {error ? (
            <View style={[styles.error, {backgroundColor: colors.dangerSoft}]}>
              <Txt variant="small" color={colors.danger}>{error}</Txt>
            </View>
          ) : null}

          <View style={styles.receiptRow}>
            <Button title="Scan bill" variant="soft" icon={ScanLine} onPress={() => navigation.navigate('ReceiptScanner', {expenseId})} style={{flex: 1, marginRight: 8}} />
            <Button title="Attach photo" variant="soft" icon={ImagePlus} onPress={pickReceipt} loading={uploading} style={{flex: 1}} />
          </View>

          {receiptMeta.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap: 8, marginTop: 10}}>
              {receiptMeta.map(receipt => (
                <View key={receipt.id} style={[styles.receiptChip, {backgroundColor: colors.surfaceAlt, borderColor: colors.border}]}>
                  <ReceiptText size={14} color={colors.primary} />
                  <Text style={{color: colors.textSoft, fontSize: 11, marginHorizontal: 5, maxWidth: 120}} numberOfLines={1}>
                    {receipt.name}
                  </Text>
                  <Pressable onPress={() => removeReceipt(receipt.id)} hitSlop={6}>
                    <X size={13} color={colors.muted} />
                  </Pressable>
                </View>
              ))}
            </ScrollView>
          ) : null}

          <Card style={{marginTop: 14}}>
            <Input label="Title" placeholder="Dinner at Thalassa" value={title} onChangeText={setTitle} />
            <View style={{flexDirection: 'row', gap: 10, marginTop: 14}}>
              <View style={{flex: 1.4}}>
                <AmountField label="Amount" value={amount} onChange={value => setAmount(value)} currency={expenseCurrency} />
              </View>
              <View style={{flex: 1}}>
                <FormField label="Currency">
                  <SelectField
                    options={CURRENCIES.map(code => ({value: code, label: code}))}
                    value={expenseCurrency}
                    onChange={code => {
                      setExpenseCurrency(code);
                      if (code === currency) {
                        setExchangeRate('');
                      }
                    }}
                  />
                </FormField>
              </View>
            </View>
            {foreign ? (
              <View style={{marginTop: 10}}>
                <Input
                  label={`Exchange rate · 1 ${expenseCurrency} in ${currency}`}
                  placeholder="83.50"
                  keyboardType="decimal-pad"
                  value={exchangeRate}
                  onChangeText={setExchangeRate}
                />
                <Txt variant="caption" color={colors.muted} style={{marginTop: 4}}>
                  {baseTotal > 0 ? `≈ ${formatMoney(baseTotal, currency)} charged to the ledger` : 'Enter a rate to convert'}
                </Txt>
              </View>
            ) : null}
            <Txt variant="caption" color={colors.muted} style={{marginTop: 8}}>
              Category
            </Txt>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap: 8, paddingVertical: 8}}>
              {(categoriesQuery.data ?? []).map(category => {
                const selected = categoryId === category.id;
                return (
                  <Pressable
                    key={category.id}
                    onPress={() => setCategoryId(selected ? undefined : category.id)}
                    style={[
                      styles.categoryChip,
                      {
                        backgroundColor: selected ? `${category.color}20` : colors.surfaceAlt,
                        borderColor: selected ? category.color : colors.border,
                      },
                    ]}>
                    <View style={[styles.categoryDot, {backgroundColor: category.color}]} />
                    <Text style={{fontSize: 12, color: selected ? category.color : colors.textSoft, fontFamily: selected ? fonts.medium : fonts.regular}}>
                      {category.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </Card>

          <Card style={{marginTop: 12}}>
            <View style={{flexDirection: 'row', gap: 10}}>
              <View style={{flex: 1}}>
                <DateField label="Date" value={date} onChange={setDate} />
              </View>
              <View style={{flex: 1}}>
                <FormField label="Time (optional)">
                  <Input placeholder="21:30" value={time} onChangeText={setTime} />
                </FormField>
              </View>
            </View>
            <FormField label="Payment method">
              <SelectField
                options={PAYMENT_METHODS.map(method => ({value: method.value, label: method.label}))}
                value={paymentMethod}
                onChange={setPaymentMethod}
              />
            </FormField>
            <FormField label="Merchant / place (optional)">
              <Input placeholder="Thalassa" value={merchant} onChangeText={setMerchant} />
            </FormField>
          </Card>

          <Card style={{marginTop: 12}}>
            <View style={styles.sectionHeader}>
              <Txt variant="h3">Paid by</Txt>
              <View style={{flexDirection: 'row', alignItems: 'center', gap: 8}}>
                <SegmentedControl
                  options={[
                    {value: 'single', label: 'One'},
                    {value: 'multiple', label: 'Split'},
                    {value: 'fund', label: 'Fund'},
                  ]}
                  value={payerMode}
                  onChange={value => setPayerMode(value as PayerMode)}
                />
              </View>
            </View>
            {payerMode === 'single' ? (
              <Pressable onPress={() => setPayerSheetOpen(true)} style={[styles.selectRow, {borderColor: colors.border}]}>
                <Avatar name={payerLabel} size={32} />
                <View style={{flex: 1, marginLeft: 10}}>
                  <Txt variant="body" style={{fontFamily: fonts.medium}}>{payerLabel}</Txt>
                  <Txt variant="caption" color={colors.muted}>Tap to change who paid</Txt>
                </View>
                <ChevronDown size={16} color={colors.muted} />
              </Pressable>
            ) : payerMode === 'fund' ? (
              <View style={[styles.selectRow, {borderColor: colors.border}]}>
                <View style={[styles.fundIcon, {backgroundColor: colors.primarySoft}]}>
                  <ReceiptText size={16} color={colors.primary} />
                </View>
                <View style={{flex: 1, marginLeft: 10}}>
                  <Txt variant="body" style={{fontFamily: fonts.medium}}>Trip fund</Txt>
                  <Txt variant="caption" color={colors.muted}>
                    {fundQuery.data?.fund
                      ? `${formatMoney(fundQuery.data.available_minor, currency)} available`
                      : 'No fund yet — create one from the dashboard'}
                  </Txt>
                </View>
              </View>
            ) : (
              <View style={{marginTop: 8}}>
                {multiPayers.map((payer, index) => (
                  <View key={index} style={{flexDirection: 'row', gap: 8, alignItems: 'center', marginBottom: 10}}>
                    <View style={{flex: 1.2}}>
                      <SelectField
                        options={members.map(member => ({value: String(member.id), label: member.display_name}))}
                        value={payer.memberId ? String(payer.memberId) : ''}
                        onChange={value =>
                          setMultiPayers(prev =>
                            prev.map((row, rowIndex) => (rowIndex === index ? {...row, memberId: Number(value)} : row)),
                          )
                        }
                        placeholder="Member"
                      />
                    </View>
                    <View style={{flex: 1}}>
                      <Input
                        placeholder="0.00"
                        keyboardType="decimal-pad"
                        value={payer.amount}
                        onChangeText={value =>
                          setMultiPayers(prev =>
                            prev.map((row, rowIndex) => (rowIndex === index ? {...row, amount: value} : row)),
                          )
                        }
                      />
                    </View>
                    {multiPayers.length > 1 ? (
                      <Pressable onPress={() => setMultiPayers(prev => prev.filter((_, rowIndex) => rowIndex !== index))}>
                        <X size={16} color={colors.muted} />
                      </Pressable>
                    ) : null}
                  </View>
                ))}
                <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'}}>
                  <Pressable onPress={() => setMultiPayers(prev => [...prev, {memberId: undefined, amount: ''}])}>
                    <Text style={{color: colors.primary, fontSize: 12, fontFamily: fonts.medium}}>+ Add payer</Text>
                  </Pressable>
                  <Txt variant="caption" color={colors.muted}>
                    {formatMoney(multiPayers.reduce((sum, payer) => sum + (toMinor(payer.amount || '0', currency) || 0), 0), currency)} of {formatMoney(effectiveTotal, currency)}
                  </Txt>
                </View>
              </View>
            )}
          </Card>

          <Card style={{marginTop: 12}}>
            <Txt variant="h3">Split</Txt>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap: 8, paddingVertical: 10}}>
              {SPLIT_METHODS.map(method => (
                <Chip
                  key={method.value}
                  label={method.label}
                  selected={splitMethod === method.value}
                  onPress={() => setSplitMethod(method.value as SplitMethod)}
                />
              ))}
            </ScrollView>

            {splitMethod === 'itemized' ? (
              <View>
                <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4}}>
                  <Txt variant="small" color={colors.muted}>Receipt items</Txt>
                  <Pressable onPress={openNewItem}>
                    <Text style={{color: colors.primary, fontSize: 12, fontFamily: fonts.medium}}>+ Add item</Text>
                  </Pressable>
                </View>
                {items.map(item => (
                  <Pressable key={item.id} onPress={() => editItem(item)} style={[styles.itemRow, {borderColor: colors.border}]}>
                    <View style={{flex: 1}}>
                      <Txt variant="small" style={{fontFamily: fonts.medium}}>{item.name}</Txt>
                      <Txt variant="caption" color={colors.muted}>
                        {item.quantity} × {formatMoney(item.unit_price_minor, currency)} · {item.member_ids.length} member{item.member_ids.length === 1 ? '' : 's'}
                      </Txt>
                    </View>
                    <Txt variant="small" style={{fontFamily: fonts.medium}}>
                      {formatMoney(Math.round(Number(item.quantity) * item.unit_price_minor) - item.discount_minor, currency)}
                    </Txt>
                    <Pressable onPress={() => setItems(prev => prev.filter(row => row.id !== item.id))} style={{marginLeft: 10}}>
                      <Trash2 size={15} color={colors.muted} />
                    </Pressable>
                  </Pressable>
                ))}
                <View style={{flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12}}>
                  <Txt variant="small" color={colors.muted}>Charges & taxes</Txt>
                  <Pressable onPress={() => setChargeModalOpen(true)}>
                    <Text style={{color: colors.primary, fontSize: 12, fontFamily: fonts.medium}}>+ Add charge</Text>
                  </Pressable>
                </View>
                {charges.map(charge => (
                  <View key={charge.id} style={[styles.itemRow, {borderColor: colors.border}]}>
                    <Text style={{flex: 1, fontSize: 12, color: colors.textSoft, textTransform: 'capitalize'}}>{charge.label}</Text>
                    <Txt variant="small">{formatMoney(charge.amount_minor, currency)}</Txt>
                    <Pressable onPress={() => setCharges(prev => prev.filter(row => row.id !== charge.id))} style={{marginLeft: 10}}>
                      <X size={14} color={colors.muted} />
                    </Pressable>
                  </View>
                ))}
                <View style={{flexDirection: 'row', gap: 10, marginTop: 10}}>
                  <View style={{flex: 1}}>
                    <AmountField label="Discount" value={discount} onChange={setDiscount} currency={currency} />
                  </View>
                  <View style={{flex: 1}}>
                    <FormField label="Round off (+/−)">
                      <Input keyboardType="numbers-and-punctuation" placeholder="0.00" value={roundOff} onChangeText={setRoundOff} />
                    </FormField>
                  </View>
                </View>
                <View style={{flexDirection: 'row', justifyContent: 'space-between', marginTop: 12}}>
                  <Txt variant="small" color={colors.muted}>Receipt total</Txt>
                  <Txt variant="body" style={{fontFamily: fonts.medium}}>{formatMoney(Math.max(0, itemExpected.total), currency)}</Txt>
                </View>
              </View>
            ) : null}

            <View style={[styles.sectionHeader, {marginTop: 10}]}>
              <Txt variant="small" color={colors.muted}>Participants</Txt>
              <Pressable onPress={() => setSelectedIds(selectedIds.length === members.length ? [] : members.map(member => member.id))}>
                <Text style={{color: colors.primary, fontSize: 12, fontFamily: fonts.medium}}>
                  {selectedIds.length === members.length ? 'Clear all' : 'Select all'}
                </Text>
              </Pressable>
            </View>

            {splitMethod === 'percentage' ? (
              <Pressable onPress={evenlyPercentages} style={{alignSelf: 'flex-start', marginBottom: 6}}>
                <Text style={{color: colors.primary, fontSize: 11}}>Split 100% evenly</Text>
              </Pressable>
            ) : null}
            {splitMethod === 'shares' ? (
              <Pressable onPress={evenlyShares} style={{alignSelf: 'flex-start', marginBottom: 6}}>
                <Text style={{color: colors.primary, fontSize: 11}}>Set 1 share each</Text>
              </Pressable>
            ) : null}

            {members.map(member => {
              const checked = selectedIds.includes(member.id);
              return (
                <View key={member.id} style={[styles.participantRow, {borderColor: colors.border}]}>
                  <Pressable
                    onPress={() => toggleParticipant(member.id)}
                    style={{flexDirection: 'row', alignItems: 'center', flex: 1}}>
                    <View
                      style={[
                        styles.checkbox,
                        {borderColor: checked ? colors.primary : colors.border, backgroundColor: checked ? colors.primary : 'transparent'},
                      ]}>
                      {checked ? <Check size={12} color="#FFFFFF" /> : null}
                    </View>
                    <Avatar name={member.display_name} url={member.avatar_url} size={30} />
                    <Txt variant="body" style={{marginLeft: 9, flex: 1}} numberOfLines={1}>{member.display_name}</Txt>
                  </Pressable>
                  {checked && splitMethod === 'exact' ? (
                    <Input
                      placeholder="0.00"
                      keyboardType="decimal-pad"
                      value={exactValues[member.id] ?? ''}
                      onChangeText={value => setExactValues(prev => ({...prev, [member.id]: value}))}
                      style={{width: 92}}
                    />
                  ) : null}
                  {checked && splitMethod === 'percentage' ? (
                    <View style={{flexDirection: 'row', alignItems: 'center'}}>
                      <Input
                        placeholder="0"
                        keyboardType="decimal-pad"
                        value={percentValues[member.id] ?? ''}
                        onChangeText={value => setPercentValues(prev => ({...prev, [member.id]: value}))}
                        style={{width: 72}}
                      />
                      <Txt variant="caption" color={colors.muted} style={{marginLeft: 4}}>%</Txt>
                    </View>
                  ) : null}
                  {checked && splitMethod === 'shares' ? (
                    <Input
                      placeholder="0"
                      keyboardType="number-pad"
                      value={shareValues[member.id] ?? ''}
                      onChangeText={value => setShareValues(prev => ({...prev, [member.id]: value}))}
                      style={{width: 72}}
                    />
                  ) : null}
                  {checked && splitMethod === 'adjustment' ? (
                    <Input
                      placeholder="+/-0"
                      keyboardType="numbers-and-punctuation"
                      value={adjustValues[member.id] ?? ''}
                      onChangeText={value => setAdjustValues(prev => ({...prev, [member.id]: value}))}
                      style={{width: 82}}
                    />
                  ) : null}
                  {checked && splitMethod === 'individual' ? (
                    <Txt variant="caption" color={colors.primary}>Only me</Txt>
                  ) : null}
                  {checked ? (
                    <Txt variant="caption" color={colors.muted} style={{marginLeft: 10, minWidth: 52, textAlign: 'right'}}>
                      {preview.splits.find(split => split.member_id === member.id)
                        ? formatMoney(preview.splits.find(split => split.member_id === member.id)?.amount_minor ?? 0, currency)
                        : '—'}
                    </Txt>
                  ) : null}
                </View>
              );
            })}
          </Card>

          <Card style={{marginTop: 12}}>
            <FormField label="Notes (optional)">
              <Input placeholder="Anything the crew should know" value={notes} onChangeText={setNotes} multiline style={{minHeight: 70, textAlignVertical: 'top'}} />
            </FormField>
            <FormField label="Description (optional)">
              <Input value={description} onChangeText={setDescription} />
            </FormField>
            <FormField label="Invoice number (optional)">
              <Input value={invoiceNumber} onChangeText={setInvoiceNumber} />
            </FormField>
          </Card>

          <Card style={{marginTop: 12, backgroundColor: colors.surfaceAlt}}>
            <View style={{flexDirection: 'row', justifyContent: 'space-between'}}>
              <Txt variant="small" color={colors.muted}>Allocated</Txt>
              <Txt variant="small" color={preview.error ? colors.danger : colors.textSoft}>
                {preview.error ?? `${formatMoney(preview.splits.reduce((sum, split) => sum + split.amount_minor, 0), currency)} of ${formatMoney(effectiveTotal, currency)}`}
              </Txt>
            </View>
          </Card>
        </ScrollView>

        <View style={[styles.saveBar, {backgroundColor: colors.bg, borderTopColor: colors.border}]}>
          <Button
            title="Add expense"
            onPress={() => submit(false)}
            loading={saving}
            style={{flex: 1}}
          />
        </View>
      </KeyboardAvoidingView>

      <ModalSheet visible={payerSheetOpen} onClose={() => setPayerSheetOpen(false)} title="Who paid?">
        {members.map(member => (
          <Pressable
            key={member.id}
            onPress={() => {
              setPayerId(member.id);
              setPayerMode('single');
              setPayerSheetOpen(false);
            }}
            style={[styles.payerRow, {borderColor: colors.border}]}>
            <Avatar name={member.display_name} url={member.avatar_url} size={34} />
            <Txt variant="body" style={{flex: 1, marginLeft: 10}}>{member.display_name}</Txt>
            {payerId === member.id ? <Check size={18} color={colors.primary} /> : null}
          </Pressable>
        ))}
      </ModalSheet>

      <ModalSheet visible={itemModalOpen} onClose={() => setItemModalOpen(false)} title={editingItemId ? 'Edit item' : 'Add receipt item'}>
        <FormField label="Item name">
          <Input placeholder="Butter garlic prawns" value={itemDraft.name} onChangeText={value => setItemDraft(prev => ({...prev, name: value}))} />
        </FormField>
        <View style={{flexDirection: 'row', gap: 10}}>
          <View style={{flex: 0.8}}>
            <FormField label="Qty">
              <Input keyboardType="decimal-pad" value={itemDraft.quantity} onChangeText={value => setItemDraft(prev => ({...prev, quantity: value}))} />
            </FormField>
          </View>
          <View style={{flex: 1.2}}>
            <AmountField label="Unit price" value={itemDraft.price} onChange={value => setItemDraft(prev => ({...prev, price: value}))} currency={currency} />
          </View>
        </View>
        <AmountField label="Item discount (optional)" value={itemDraft.discount} onChange={value => setItemDraft(prev => ({...prev, discount: value}))} currency={currency} />
        <Txt variant="caption" color={colors.muted} style={{marginTop: 10}}>Shared by</Txt>
        <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8}}>
          {selectedMembers.map(member => {
            const selected = itemDraft.memberIds.includes(member.id);
            return (
              <Chip
                key={member.id}
                label={member.display_name}
                selected={selected}
                onPress={() =>
                  setItemDraft(prev => ({
                    ...prev,
                    memberIds: selected ? prev.memberIds.filter(id => id !== member.id) : [...prev.memberIds, member.id],
                  }))
                }
              />
            );
          })}
        </View>
        <Button title={editingItemId ? 'Save item' : 'Add item'} onPress={saveItem} style={{marginTop: 16}} />
      </ModalSheet>

      <ModalSheet visible={chargeModalOpen} onClose={() => setChargeModalOpen(false)} title="Add charge or tax">
        <FormField label="Type">
          <SelectField
            options={[
              {value: 'cgst', label: 'CGST'},
              {value: 'sgst', label: 'SGST'},
              {value: 'igst', label: 'IGST'},
              {value: 'service_charge', label: 'Service charge'},
              {value: 'delivery_charge', label: 'Delivery'},
              {value: 'tip', label: 'Tip'},
              {value: 'other', label: 'Other'},
            ]}
            value={chargeDraft.type}
            onChange={value => setChargeDraft(prev => ({...prev, type: value as DraftCharge['type']}))}
          />
        </FormField>
        <AmountField label="Amount" value={chargeDraft.amount} onChange={value => setChargeDraft(prev => ({...prev, amount: value}))} currency={currency} />
        <FormField label="Distribution">
          <SegmentedControl
            options={[
              {value: 'proportional', label: 'Proportional'},
              {value: 'equal', label: 'Equally'},
            ]}
            value={chargeDraft.distribution}
            onChange={value => setChargeDraft(prev => ({...prev, distribution: value as 'equal' | 'proportional'}))}
          />
        </FormField>
        <Button title="Add charge" onPress={saveCharge} style={{marginTop: 14}} />
      </ModalSheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8},
  receiptRow: {flexDirection: 'row'},
  receiptChip: {flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 6},
  categoryChip: {flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 20, paddingHorizontal: 11, paddingVertical: 8},
  categoryDot: {width: 8, height: 8, borderRadius: 4, marginRight: 6},
  sectionHeader: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'},
  selectRow: {flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: radius.md, padding: 10, marginTop: 10},
  fundIcon: {width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center'},
  participantRow: {flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth},
  checkbox: {width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', marginRight: 8},
  itemRow: {flexDirection: 'row', alignItems: 'center', paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth},
  payerRow: {flexDirection: 'row', alignItems: 'center', paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth},
  saveBar: {paddingHorizontal: 16, paddingTop: 10, paddingBottom: 10, borderTopWidth: StyleSheet.hairlineWidth},
  error: {padding: 11, borderRadius: 12, marginBottom: 12},
});
