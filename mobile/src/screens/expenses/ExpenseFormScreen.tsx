import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookmarkPlus,
  Calculator,
  ChevronLeft,
  Clock,
  FileCheck2,
  MapPin,
  Store,
  Tag,
} from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';

import { isApiError } from '../../api/client';
import { api } from '../../api/endpoints';
import { queryKeys } from '../../api/queryKeys';
import type {
  ExpensePayload,
  LocalFile,
  OcrScan,
  ParsedReceipt,
  ParticipantPayload,
  PayerPayload,
  PaymentMethod,
  SplitMethod,
} from '../../api/types';
import { CalculatorSheet } from '../../components/expenses/CalculatorSheet';
import { MultiPayerCard } from '../../components/expenses/MultiPayerCard';
import { ReceiptOcrCard } from '../../components/expenses/ReceiptOcrCard';
import {
  buildAdditionalCharges,
  buildItemPayloads,
  prefillSplitFields,
  SplitEditorCard,
  type ItemDraft,
} from '../../components/expenses/SplitEditorCard';
import {
  AmountInput,
  AppText,
  Badge,
  BottomSheet,
  Button,
  Card,
  Chip,
  DateField,
  IconButton,
  Input,
  Screen,
  SelectField,
  Skeleton,
  SwitchRow,
  type SelectOption,
} from '../../components/ui';
import { todayIso } from '../../lib/date';
import { errorMessage } from '../../lib/format';
import {
  formatMinor,
  minorToDecimal,
  parseAmountToMinor,
  SUPPORTED_CURRENCIES,
} from '../../lib/money';
import {
  registerLocationPickListener,
  toCoord,
} from '../../lib/offlineMaps';
import { computeClientSplit } from '../../lib/splitCalculator';
import { useAuth } from '../../providers/AuthProvider';
import { useOfflineQueue } from '../../providers/OfflineQueueProvider';
import { useToast } from '../../providers/ToastProvider';
import { useTrips } from '../../providers/TripProvider';
import { useTheme } from '../../theme/ThemeProvider';
import type { AppScreenProps } from '../../navigation/types';

const PAYMENT_METHODS: SelectOption<PaymentMethod>[] = [
  { value: 'upi', label: 'UPI' },
  { value: 'cash', label: 'Cash' },
  { value: 'debit_card', label: 'Debit card' },
  { value: 'credit_card', label: 'Credit card' },
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'other', label: 'Other' },
];

const CURRENCY_OPTIONS: SelectOption<string>[] = SUPPORTED_CURRENCIES.map(
  code => ({ value: code, label: code }),
);

export function ExpenseFormScreen({
  navigation,
  route,
}: AppScreenProps<'ExpenseForm'>) {
  const theme = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { trips, activeTrip } = useTrips();
  const { enqueueExpense, isOnline } = useOfflineQueue();

  const tripId = route.params?.tripId ?? activeTrip?.id ?? null;
  const expenseId = route.params?.expenseId;
  const duplicateFromId = route.params?.duplicateFromId;
  const initialScanId = route.params?.ocrScanId;
  const initialReceiptId = route.params?.receiptId;

  const trip = trips.find(item => item.id === tripId) ?? activeTrip;
  const baseCurrency = trip?.currency ?? 'INR';

  const [title, setTitle] = useState(route.params?.initialTitle ?? '');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState(baseCurrency);
  const [exchangeRate, setExchangeRate] = useState('1');
  const [categoryId, setCategoryId] = useState(0);
  const [date, setDate] = useState(todayIso());
  const [time, setTime] = useState('');
  const [merchantName, setMerchantName] = useState('');
  const [locationName, setLocationName] = useState(
    route.params?.initialLocationName ?? '',
  );
  const [latitude, setLatitude] = useState<number | null>(
    route.params?.initialLatitude ?? null,
  );
  const [longitude, setLongitude] = useState<number | null>(
    route.params?.initialLongitude ?? null,
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi');
  const [notes, setNotes] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [saveAsDraft, setSaveAsDraft] = useState(false);
  const [invoiceNumber, setInvoiceNumber] = useState<string | null>(null);
  const [showMoreDetails, setShowMoreDetails] = useState(false);

  // Payers
  const [multiPayerMode, setMultiPayerMode] = useState(false);
  const [paidBy, setPaidBy] = useState<number | null>(null);
  const [payerAmounts, setPayerAmounts] = useState<Record<number, string>>({});
  const [payFromFund, setPayFromFund] = useState(false);
  const [fundAmount, setFundAmount] = useState('');

  // Splits
  const [splitMethod, setSplitMethod] = useState<SplitMethod>('equal');
  const [participantIds, setParticipantIds] = useState<number[]>([]);
  const [exactValues, setExactValues] = useState<Record<number, string>>({});
  const [percentValues, setPercentValues] = useState<Record<number, string>>({});
  const [shareValues, setShareValues] = useState<Record<number, number>>({});
  const [adjustmentValues, setAdjustmentValues] = useState<
    Record<number, string>
  >({});

  // Itemized
  const [items, setItems] = useState<ItemDraft[]>([]);
  const [cgst, setCgst] = useState('');
  const [sgst, setSgst] = useState('');
  const [serviceCharge, setServiceCharge] = useState('');
  const [tip, setTip] = useState('');
  const [discount, setDiscount] = useState('');
  const [chargeDistribution, setChargeDistribution] = useState<
    'proportional' | 'equal'
  >('proportional');

  // Receipts & OCR
  const [localFiles, setLocalFiles] = useState<LocalFile[]>([]);
  const [uploadedReceiptIds, setUploadedReceiptIds] = useState<number[]>(
    initialReceiptId ? [initialReceiptId] : [],
  );
  const [ocrScan, setOcrScan] = useState<OcrScan | null>(null);
  const [ocrLoading, setOcrLoading] = useState(false);

  // Helpers / Modals
  const [calcOpen, setCalcOpen] = useState(false);
  const [saveTemplateOpen, setSaveTemplateOpen] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [initialized, setInitialized] = useState(false);

  const membersQuery = useQuery({
    queryKey: queryKeys.members(tripId ?? 0),
    queryFn: () => api.members.list(tripId as number),
    enabled: tripId !== null,
  });

  const categoriesQuery = useQuery({
    queryKey: queryKeys.categories(tripId ?? 0),
    queryFn: () => api.categories.list(tripId as number),
    enabled: tripId !== null,
  });

  const fundQuery = useQuery({
    queryKey: queryKeys.fund(tripId ?? 0),
    queryFn: () => api.fund.show(tripId as number),
    enabled: tripId !== null,
  });

  const templatesQuery = useQuery({
    queryKey: queryKeys.templates(tripId ?? 0),
    queryFn: () => api.templates.list(tripId as number),
    enabled: tripId !== null && !expenseId,
  });

  const savedGroupsQuery = useQuery({
    queryKey: queryKeys.savedSplitGroups(tripId ?? 0),
    queryFn: () => api.savedSplitGroups.list(tripId as number),
    enabled: tripId !== null,
  });

  const sourceExpenseId = expenseId ?? duplicateFromId;
  const expenseQuery = useQuery({
    queryKey: queryKeys.expense(tripId ?? 0, sourceExpenseId ?? 0),
    queryFn: () =>
      api.expenses.get(tripId as number, sourceExpenseId as number),
    enabled: tripId !== null && sourceExpenseId !== undefined,
  });

  const initialScanQuery = useQuery({
    queryKey: ['ocr-scan', tripId ?? 0, initialScanId ?? 0],
    queryFn: () => api.ocr.get(tripId as number, initialScanId as number),
    enabled: tripId !== null && initialScanId !== undefined,
  });

  const members = useMemo(
    () => (membersQuery.data ?? []).filter(member => member.status === 'active'),
    [membersQuery.data],
  );

  // Default initialization
  useEffect(() => {
    if (initialized || sourceExpenseId !== undefined || members.length === 0) {
      return;
    }
    const mine = members.find(member => member.user_id === user?.id);
    setPaidBy(current => current ?? mine?.id ?? members[0].id);
    setParticipantIds(current =>
      current.length > 0 ? current : members.map(member => member.id),
    );
    setInitialized(true);
  }, [initialized, members, sourceExpenseId, user?.id]);

  // Populate from existing expense (edit or duplicate)
  useEffect(() => {
    const expense = expenseQuery.data;
    if (!expense || initialized || members.length === 0) {
      return;
    }
    setTitle(expense.title);
    setAmount(minorToDecimal(expense.amount_minor, expense.currency));
    setCurrency(expense.currency);
    setExchangeRate(expense.exchange_rate || '1');
    setCategoryId(expense.category_id ?? 0);
    setDate(duplicateFromId ? todayIso() : expense.transaction_date);
    setTime(expense.transaction_time ?? '');
    setMerchantName(expense.merchant_name ?? '');
    setLocationName(expense.location_name ?? '');
    setLatitude(toCoord(expense.latitude));
    setLongitude(toCoord(expense.longitude));
    setPaymentMethod(expense.payment_method);
    setNotes(expense.notes ?? '');
    setTagsText((expense.tags ?? []).join(', '));
    setSaveAsDraft(expense.status === 'draft');
    setSplitMethod(expense.split_method);
    setInvoiceNumber(expense.invoice_number ?? null);

    const memberPayers = (expense.payers ?? []).filter(
      p => p.payer_type === 'member' && p.member_id !== null,
    );
    const fundPayer = (expense.payers ?? []).find(p => p.payer_type === 'fund');
    if (fundPayer) {
      setPayFromFund(true);
      setFundAmount(minorToDecimal(fundPayer.amount_minor, expense.currency));
    }
    if (memberPayers.length > 1) {
      setMultiPayerMode(true);
      const map: Record<number, string> = {};
      for (const p of memberPayers) {
        if (p.member_id) {
          map[p.member_id] = minorToDecimal(p.amount_minor, expense.currency);
        }
      }
      setPayerAmounts(map);
    } else if (memberPayers[0]?.member_id) {
      setPaidBy(memberPayers[0].member_id);
    }

    const splits = expense.splits ?? [];
    setParticipantIds(
      splits.length > 0
        ? splits.map(s => s.member_id)
        : members.map(m => m.id),
    );
    const exMap: Record<number, string> = {};
    const pctMap: Record<number, string> = {};
    const shMap: Record<number, number> = {};
    const adjMap: Record<number, string> = {};
    for (const s of splits) {
      exMap[s.member_id] = minorToDecimal(s.amount_minor, expense.currency);
      if (s.percentage !== null) {
        pctMap[s.member_id] = String(Number(s.percentage));
      }
      if (s.shares !== null) {
        shMap[s.member_id] = s.shares;
      }
      if (s.adjustment_minor !== 0) {
        adjMap[s.member_id] = minorToDecimal(
          s.adjustment_minor,
          expense.currency,
        );
      }
    }
    setExactValues(exMap);
    setPercentValues(pctMap);
    setShareValues(shMap);
    setAdjustmentValues(adjMap);

    if (expense.items && expense.items.length > 0) {
      setItems(
        expense.items.map(it => ({
          id: String(it.id),
          name: it.name,
          quantity: String(it.quantity),
          unitPrice: minorToDecimal(it.unit_price_minor, expense.currency),
          discount:
            it.discount_minor > 0
              ? minorToDecimal(it.discount_minor, expense.currency)
              : '',
          memberIds: it.members.map(m => m.member_id),
        })),
      );
    }

    if (expense.cgst_minor > 0) {
      setCgst(minorToDecimal(expense.cgst_minor, expense.currency));
    }
    if (expense.sgst_minor > 0) {
      setSgst(minorToDecimal(expense.sgst_minor, expense.currency));
    }
    if (expense.service_charge_minor > 0) {
      setServiceCharge(
        minorToDecimal(expense.service_charge_minor, expense.currency),
      );
    }
    if (expense.tip_minor > 0) {
      setTip(minorToDecimal(expense.tip_minor, expense.currency));
    }
    if (expense.discount_minor > 0) {
      setDiscount(minorToDecimal(expense.discount_minor, expense.currency));
    }

    if (
      expense.merchant_name ||
      expense.location_name ||
      expense.tags?.length ||
      expense.currency !== baseCurrency
    ) {
      setShowMoreDetails(true);
    }

    setInitialized(true);
  }, [baseCurrency, duplicateFromId, expenseQuery.data, initialized, members]);

  // Apply OCR scan if navigated from ReceiptGallery
  useEffect(() => {
    if (initialScanQuery.data && !ocrScan) {
      setOcrScan(initialScanQuery.data);
      if (initialScanQuery.data.parsed) {
        applyParsedReceipt(initialScanQuery.data.parsed);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialScanQuery.data]);

  const applyParsedReceipt = (
    parsed: ParsedReceipt,
    chosenTotalMinor?: number,
  ) => {
    const targetMinor = chosenTotalMinor ?? parsed.grand_total_minor;
    const targetCurr = parsed.currency || currency;
    if (targetMinor && targetMinor > 0) {
      setAmount(minorToDecimal(targetMinor, targetCurr));
    }
    if (parsed.merchant_name && !merchantName) {
      setMerchantName(parsed.merchant_name);
      if (!title) {
        setTitle(parsed.merchant_name);
      }
    }
    if (parsed.receipt_date) {
      setDate(parsed.receipt_date);
    }
    if (parsed.receipt_time) {
      setTime(parsed.receipt_time);
    }
    if (parsed.invoice_number) {
      setInvoiceNumber(parsed.invoice_number);
    }
    if (parsed.payment_method) {
      setPaymentMethod(parsed.payment_method);
    }
    if (parsed.line_items.length > 0 && items.length === 0) {
      setItems(
        parsed.line_items.map((li, idx) => ({
          id: `ocr-${idx}`,
          name: li.name,
          quantity: li.quantity || '1',
          unitPrice: minorToDecimal(li.unit_price_minor, targetCurr),
          discount: '',
          memberIds:
            participantIds.length > 0
              ? participantIds
              : members.map(m => m.id),
        })),
      );
    }
  };

  const runOcrScan = async (file: LocalFile) => {
    if (!tripId) {
      return;
    }
    setOcrLoading(true);
    try {
      let scan = await api.ocr.scan(tripId, { file });
      if (scan.receipt_id) {
        setUploadedReceiptIds(prev =>
          prev.includes(scan.receipt_id!) ? prev : [...prev, scan.receipt_id!],
        );
      }
      // Poll briefly if background queued
      for (let i = 0; i < 6; i++) {
        if (scan.status === 'completed' || scan.status === 'failed') {
          break;
        }
        await new Promise<void>(resolve => setTimeout(() => resolve(), 1500));
        scan = await api.ocr.get(tripId, scan.id);
      }
      setOcrScan(scan);
      if (scan.status === 'completed' && scan.parsed) {
        applyParsedReceipt(scan.parsed);
        toast.show('Receipt scanned — review extracted fields', 'success');
      } else if (scan.status === 'failed') {
        toast.show(
          scan.error_message ?? 'OCR could not read receipt',
          'info',
        );
      }
    } catch (error) {
      toast.show(errorMessage(error), 'error');
    } finally {
      setOcrLoading(false);
    }
  };

  const retryOcrScan = async () => {
    if (!tripId || !ocrScan) {
      return;
    }
    setOcrLoading(true);
    try {
      let scan = await api.ocr.retry(tripId, ocrScan.id);
      for (let i = 0; i < 6; i++) {
        if (scan.status === 'completed' || scan.status === 'failed') {
          break;
        }
        await new Promise<void>(resolve => setTimeout(() => resolve(), 1500));
        scan = await api.ocr.get(tripId, scan.id);
      }
      setOcrScan(scan);
      if (scan.parsed) {
        applyParsedReceipt(scan.parsed);
      }
    } catch (error) {
      toast.show(errorMessage(error), 'error');
    } finally {
      setOcrLoading(false);
    }
  };

  const amountMinor = parseAmountToMinor(amount, currency);

  const participantPayloads: ParticipantPayload[] = useMemo(() => {
    return participantIds.map(memberId => ({
      member_id: memberId,
      amount_minor:
        splitMethod === 'exact'
          ? parseAmountToMinor(exactValues[memberId] ?? '0', currency) ?? 0
          : undefined,
      percentage:
        splitMethod === 'percentage'
          ? Number(percentValues[memberId] ?? 0) || 0
          : undefined,
      shares:
        splitMethod === 'shares' ? shareValues[memberId] ?? 1 : undefined,
      adjustment_minor:
        splitMethod === 'adjustment'
          ? parseAmountToMinor(adjustmentValues[memberId] ?? '0', currency) ?? 0
          : undefined,
    }));
  }, [
    adjustmentValues,
    currency,
    exactValues,
    participantIds,
    percentValues,
    shareValues,
    splitMethod,
  ]);

  const itemPayloads = useMemo(
    () => buildItemPayloads(items, currency),
    [currency, items],
  );
  const additionalCharges = useMemo(
    () =>
      buildAdditionalCharges(
        { cgst, sgst, serviceCharge, tip, chargeDistribution },
        currency,
      ),
    [cgst, chargeDistribution, currency, serviceCharge, sgst, tip],
  );
  const discountMinor = parseAmountToMinor(discount || '0', currency) ?? 0;

  const splitComputation = useMemo(
    () =>
      computeClientSplit(splitMethod, amountMinor ?? 0, participantPayloads, {
        items: itemPayloads,
        additionalCharges,
        discountMinor,
      }),
    [
      additionalCharges,
      amountMinor,
      discountMinor,
      itemPayloads,
      participantPayloads,
      splitMethod,
    ],
  );

  const categoryOptions: SelectOption<number>[] = [
    { value: 0, label: 'Uncategorised' },
    ...(categoriesQuery.data ?? [])
      .filter(c => !c.is_archived)
      .map(category => ({
        value: category.id,
        label: category.name,
        color: category.color,
      })),
  ];

  const buildPayload = (allowDuplicate = false): ExpensePayload | null => {
    const nextErrors: Record<string, string> = {};
    if (title.trim().length < 2) {
      nextErrors.title = 'Give the expense a title';
    }
    if (amountMinor === null || amountMinor <= 0) {
      nextErrors.amount = 'Enter an amount greater than zero';
    }

    const payers: PayerPayload[] = [];
    const fundMinor = payFromFund
      ? parseAmountToMinor(fundAmount, currency) ?? 0
      : 0;
    if (payFromFund && fundMinor > 0) {
      payers.push({ payer_type: 'fund', amount_minor: fundMinor });
    }

    if (multiPayerMode) {
      for (const m of members) {
        const val = parseAmountToMinor(payerAmounts[m.id] ?? '', currency);
        if (val && val > 0) {
          payers.push({
            payer_type: 'member',
            member_id: m.id,
            amount_minor: val,
          });
        }
      }
    } else if (paidBy) {
      const remainder = Math.max(0, (amountMinor ?? 0) - fundMinor);
      if (remainder > 0) {
        payers.push({
          payer_type: 'member',
          member_id: paidBy,
          amount_minor: remainder,
        });
      }
    }

    const payerSum = payers.reduce((s, p) => s + p.amount_minor, 0);
    if (payers.length === 0 || (amountMinor !== null && payerSum !== amountMinor)) {
      nextErrors.payers = 'Payer contributions must equal the expense total';
    }

    if (!splitComputation.valid) {
      nextErrors.participants =
        splitComputation.error ?? 'Check participant split allocation';
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || amountMinor === null) {
      return null;
    }

    const tags = tagsText
      .split(',')
      .map(t => t.trim())
      .filter(Boolean);

    return {
      title: title.trim(),
      amount_minor: amountMinor,
      currency,
      exchange_rate: currency !== baseCurrency ? exchangeRate : undefined,
      transaction_date: date,
      transaction_time: time.trim() || null,
      merchant_name: merchantName.trim() || null,
      location_name: locationName.trim() || null,
      latitude,
      longitude,
      payment_method: paymentMethod,
      split_method: splitMethod,
      category_id: categoryId > 0 ? categoryId : null,
      notes: notes.trim() || null,
      tags: tags.length > 0 ? tags : undefined,
      status: saveAsDraft ? 'draft' : 'recorded',
      invoice_number: invoiceNumber,
      participants: participantPayloads,
      payers,
      items: splitMethod === 'itemized' ? itemPayloads : undefined,
      additional_charges:
        splitMethod === 'itemized' ? additionalCharges : undefined,
      discount_minor:
        splitMethod === 'itemized' && discountMinor > 0
          ? discountMinor
          : undefined,
      receipt_ids: uploadedReceiptIds.length > 0 ? uploadedReceiptIds : undefined,
      allow_duplicate: allowDuplicate,
      client_uuid: expenseId ? expenseQuery.data?.uuid : undefined,
      version: expenseId ? expenseQuery.data?.version : undefined,
    };
  };

  const mutation = useMutation({
    mutationFn: async (allowDuplicate: boolean) => {
      if (!tripId) {
        throw new Error('No trip selected');
      }
      const payload = buildPayload(allowDuplicate);
      if (!payload) {
        throw new Error('Please fix the highlighted fields.');
      }

      if (!isOnline && !expenseId) {
        await enqueueExpense(tripId, payload, localFiles);
        return { queued: true as const };
      }

      if (!isOnline && expenseId) {
        throw new Error('Editing expenses needs a connection.');
      }

      // Upload any local files that were not already uploaded via OCR
      const extraReceiptIds: number[] = [...uploadedReceiptIds];
      if (!ocrScan && localFiles.length > 0) {
        for (const file of localFiles) {
          const uploaded = await api.receipts.upload(tripId, file);
          extraReceiptIds.push(uploaded.id);
        }
      }
      payload.receipt_ids =
        extraReceiptIds.length > 0 ? extraReceiptIds : undefined;

      const result = expenseId
        ? await api.expenses.update(tripId, expenseId, payload)
        : await api.expenses.create(tripId, payload);
      return { queued: false as const, result };
    },
    onSuccess: outcome => {
      if (tripId) {
        queryClient.invalidateQueries({ queryKey: ['expenses', tripId] });
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard(tripId) });
        queryClient.invalidateQueries({ queryKey: queryKeys.balances(tripId) });
        queryClient.invalidateQueries({ queryKey: queryKeys.budgets(tripId) });
        queryClient.invalidateQueries({ queryKey: queryKeys.fund(tripId) });
        queryClient.invalidateQueries({ queryKey: ['activity', tripId] });
        if (expenseId) {
          queryClient.invalidateQueries({
            queryKey: queryKeys.expense(tripId, expenseId),
          });
        }
      }
      toast.show(
        outcome.queued
          ? 'Saved offline. It will sync automatically.'
          : expenseId
            ? 'Expense updated'
            : saveAsDraft
              ? 'Draft saved'
              : 'Expense recorded',
        'success',
      );
      navigation.goBack();
    },
    onError: error => {
      if (isApiError(error) && error.duplicates && error.duplicates.length > 0) {
        const first = error.duplicates[0];
        Alert.alert(
          'Possible duplicate expense',
          `Matches "${first.title ?? 'existing expense'}" (${formatMinor(
            first.amount_minor ?? 0,
            currency,
          )} on ${first.transaction_date ?? date}). Record anyway?`,
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Record anyway',
              onPress: () => mutation.mutate(true),
            },
          ],
        );
        return;
      }
      toast.show(errorMessage(error), 'error');
    },
  });

  const handleChangeSplitMethod = (next: SplitMethod) => {
    setSplitMethod(next);
    if (next === 'exact' && amountMinor && participantIds.length > 0) {
      setExactValues(prev =>
        Object.keys(prev).length > 0
          ? prev
          : prefillSplitFields(amountMinor, participantIds, currency),
      );
    }
    if (next === 'percentage' && participantIds.length > 0) {
      setPercentValues(prev => {
        if (Object.keys(prev).length > 0) {
          return prev;
        }
        const each = (100 / participantIds.length).toFixed(2);
        const out: Record<number, string> = {};
        participantIds.forEach(id => {
          out[id] = each;
        });
        return out;
      });
    }
  };

  if (!tripId) {
    return (
      <Screen>
        <View style={{ alignItems: 'center', flex: 1, justifyContent: 'center' }}>
          <AppText variant="subheading">No trip selected</AppText>
          <Button
            label="Close"
            onPress={() => navigation.goBack()}
            variant="outline"
            style={{ marginTop: theme.spacing.md }}
          />
        </View>
      </Screen>
    );
  }

  const loading = membersQuery.isPending || categoriesQuery.isPending;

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
          accessibilityLabel="Close"
          icon={ChevronLeft}
          onPress={() => navigation.goBack()}
          variant="surface"
        />
        <View style={{ flex: 1 }}>
          <AppText variant="title">
            {expenseId
              ? 'Edit expense'
              : duplicateFromId
                ? 'Duplicate expense'
                : 'New expense'}
          </AppText>
          <AppText variant="small" color={theme.colors.textMuted}>
            {trip?.name ?? 'Trip'} · {baseCurrency}
          </AppText>
        </View>
        {!isOnline ? <Badge label="Offline" tone="warning" /> : null}
        <IconButton
          accessibilityLabel="Calculator"
          icon={Calculator}
          onPress={() => setCalcOpen(true)}
          variant="soft"
        />
      </View>

      {loading ? (
        <View style={{ gap: theme.spacing.md }}>
          <Skeleton height={140} radius={theme.radii.lg} />
          <Skeleton height={100} radius={theme.radii.lg} />
        </View>
      ) : (
        <>
          {(templatesQuery.data?.length ?? 0) > 0 && !expenseId ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{
                gap: theme.spacing.xs,
                marginBottom: theme.spacing.md,
              }}
            >
              {templatesQuery.data!.map(tpl => (
                <Chip
                  key={tpl.id}
                  label={`Template: ${tpl.name}`}
                  onPress={() => {
                    const p = tpl.payload;
                    setTitle(p.title);
                    setAmount(minorToDecimal(p.amount_minor, p.currency || baseCurrency));
                    setCategoryId(p.category_id ?? 0);
                    setSplitMethod(p.split_method);
                    if (p.payment_method) {
                      setPaymentMethod(p.payment_method);
                    }
                    if (p.participants) {
                      setParticipantIds(p.participants.map(pt => pt.member_id));
                    }
                    toast.show(`Applied "${tpl.name}"`, 'info');
                  }}
                />
              ))}
            </ScrollView>
          ) : null}

          <ReceiptOcrCard
            currency={currency}
            isOnline={isOnline}
            files={localFiles}
            onAddFile={file => setLocalFiles(prev => [...prev, file])}
            onReplaceFile={(idx, file) =>
              setLocalFiles(prev => prev.map((f, i) => (i === idx ? file : f)))
            }
            onRemoveFile={idx =>
              setLocalFiles(prev => prev.filter((_, i) => i !== idx))
            }
            ocrScan={ocrScan}
            ocrLoading={ocrLoading}
            onRunOcr={runOcrScan}
            onRetryOcr={retryOcrScan}
            onApplyParsed={applyParsedReceipt}
            onError={msg => toast.show(msg, 'error')}
          />

          <Card style={{ gap: theme.spacing.md, marginBottom: theme.spacing.lg }}>
            <Input
              label="What was it for?"
              placeholder="Dinner at Thalassa"
              required
              value={title}
              onChangeText={setTitle}
              error={errors.title}
            />
            <View style={{ flexDirection: 'row', gap: theme.spacing.sm, alignItems: 'flex-end' }}>
              <View style={{ flex: 1 }}>
                <AmountInput
                  label="Amount"
                  currency={currency}
                  value={amount}
                  onChangeText={setAmount}
                  error={errors.amount}
                  required
                />
              </View>
              <View style={{ width: 96 }}>
                <SelectField
                  label="Curr"
                  options={CURRENCY_OPTIONS}
                  value={currency}
                  onChange={setCurrency}
                  sheetTitle="Expense currency"
                />
              </View>
            </View>
            {currency !== baseCurrency ? (
              <Input
                label={`Exchange rate (1 ${currency} = ? ${baseCurrency})`}
                value={exchangeRate}
                onChangeText={setExchangeRate}
                keyboardType="decimal-pad"
              />
            ) : null}
            <SelectField
              label="Category"
              options={categoryOptions}
              value={categoryId}
              onChange={setCategoryId}
              sheetTitle="Choose category"
            />
            <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
              <View style={{ flex: 1 }}>
                <DateField
                  label="Date"
                  value={date}
                  onChange={setDate}
                  required
                />
              </View>
              <View style={{ flex: 1 }}>
                <SelectField
                  label="Payment method"
                  options={PAYMENT_METHODS}
                  value={paymentMethod}
                  onChange={setPaymentMethod}
                  sheetTitle="Payment method"
                />
              </View>
            </View>

            <Button
              label={showMoreDetails ? 'Hide extra details' : 'Add merchant, location, tags & draft'}
              size="sm"
              variant="ghost"
              onPress={() => setShowMoreDetails(v => !v)}
            />

            {showMoreDetails ? (
              <View style={{ gap: theme.spacing.md }}>
                <Input
                  label="Merchant"
                  placeholder="Curlies Beach Shack"
                  value={merchantName}
                  onChangeText={setMerchantName}
                  leftAccessory={<Store color={theme.colors.textSubtle} size={17} />}
                />
                <Input
                  label="Location"
                  placeholder="Anjuna, Goa"
                  value={locationName}
                  onChangeText={setLocationName}
                  leftAccessory={<MapPin color={theme.colors.textSubtle} size={17} />}
                />
                <View
                  style={{
                    alignItems: 'center',
                    flexDirection: 'row',
                    gap: theme.spacing.xs,
                  }}
                >
                  <Button
                    icon={MapPin}
                    label={
                      latitude !== null && longitude !== null
                        ? `Pinned (${latitude.toFixed(3)}, ${longitude.toFixed(3)})`
                        : 'Pick on offline map'
                    }
                    size="sm"
                    variant="soft"
                    onPress={() => {
                      if (!tripId) return;
                      const key = `expense-loc-${Date.now()}`;
                      const unsubscribe = registerLocationPickListener(
                        key,
                        picked => {
                          setLocationName(picked.locationName);
                          setLatitude(picked.latitude);
                          setLongitude(picked.longitude);
                          setShowMoreDetails(true);
                          unsubscribe();
                        },
                      );
                      navigation.navigate('OfflineMap', {
                        tripId,
                        pickKey: key,
                        initialLocationName: locationName,
                        initialLatitude: latitude,
                        initialLongitude: longitude,
                      });
                    }}
                    style={{ flex: 1 }}
                  />
                  {latitude !== null && longitude !== null ? (
                    <Button
                      label="Clear pin"
                      size="sm"
                      variant="ghost"
                      onPress={() => {
                        setLatitude(null);
                        setLongitude(null);
                      }}
                    />
                  ) : null}
                </View>
                <Input
                  label="Time (HH:MM)"
                  placeholder="20:30"
                  value={time}
                  onChangeText={setTime}
                  leftAccessory={<Clock color={theme.colors.textSubtle} size={17} />}
                />
                <Input
                  label="Tags (comma-separated)"
                  placeholder="dinner, beach"
                  value={tagsText}
                  onChangeText={setTagsText}
                  leftAccessory={<Tag color={theme.colors.textSubtle} size={17} />}
                />
                <Input
                  label="Notes"
                  placeholder="Optional details"
                  value={notes}
                  onChangeText={setNotes}
                  multiline
                />
                <SwitchRow
                  title="Save as draft"
                  subtitle="Drafts do not affect balances or budgets until recorded"
                  value={saveAsDraft}
                  onValueChange={setSaveAsDraft}
                />
              </View>
            ) : null}
          </Card>

          <MultiPayerCard
            members={members}
            currency={currency}
            totalMinor={amountMinor}
            multiPayerMode={multiPayerMode}
            onToggleMultiPayer={setMultiPayerMode}
            singlePayerId={paidBy}
            onSelectSinglePayer={setPaidBy}
            payerAmounts={payerAmounts}
            onChangePayerAmount={(id, val) =>
              setPayerAmounts(prev => ({ ...prev, [id]: val }))
            }
            payFromFund={payFromFund}
            fundAvailableMinor={fundQuery.data?.available_minor ?? null}
            fundAmount={fundAmount}
            onToggleFund={setPayFromFund}
            onChangeFundAmount={setFundAmount}
            error={errors.payers}
          />

          <SplitEditorCard
            members={members}
            currency={currency}
            totalMinor={amountMinor}
            splitMethod={splitMethod}
            onChangeSplitMethod={handleChangeSplitMethod}
            participantIds={participantIds}
            onChangeParticipantIds={setParticipantIds}
            exactValues={exactValues}
            onChangeExactValue={(id, val) =>
              setExactValues(prev => ({ ...prev, [id]: val }))
            }
            percentValues={percentValues}
            onChangePercentValue={(id, val) =>
              setPercentValues(prev => ({ ...prev, [id]: val }))
            }
            shareValues={shareValues}
            onChangeShareValue={(id, val) =>
              setShareValues(prev => ({ ...prev, [id]: val }))
            }
            adjustmentValues={adjustmentValues}
            onChangeAdjustmentValue={(id, val) =>
              setAdjustmentValues(prev => ({ ...prev, [id]: val }))
            }
            items={items}
            onChangeItems={setItems}
            cgst={cgst}
            sgst={sgst}
            serviceCharge={serviceCharge}
            tip={tip}
            discount={discount}
            chargeDistribution={chargeDistribution}
            onChangeCharges={patch => {
              if (patch.cgst !== undefined) setCgst(patch.cgst);
              if (patch.sgst !== undefined) setSgst(patch.sgst);
              if (patch.serviceCharge !== undefined)
                setServiceCharge(patch.serviceCharge);
              if (patch.tip !== undefined) setTip(patch.tip);
              if (patch.discount !== undefined) setDiscount(patch.discount);
              if (patch.chargeDistribution !== undefined)
                setChargeDistribution(patch.chargeDistribution);
            }}
            computation={splitComputation}
            savedGroups={savedGroupsQuery.data ?? []}
            onApplySavedGroup={group => {
              setSplitMethod(group.split_method);
              setParticipantIds(group.participant_ids);
              toast.show(`Applied "${group.name}"`, 'info');
            }}
            onSaveSplitGroup={name => {
              if (!tripId) return;
              api.savedSplitGroups
                .create(tripId, {
                  name,
                  split_method:
                    splitMethod === 'itemized' || splitMethod === 'individual'
                      ? 'equal'
                      : splitMethod,
                  participant_ids: participantIds,
                })
                .then(() => {
                  queryClient.invalidateQueries({
                    queryKey: queryKeys.savedSplitGroups(tripId),
                  });
                  toast.show('Split group saved', 'success');
                })
                .catch(err => toast.show(errorMessage(err), 'error'));
            }}
            error={errors.participants}
          />

          <View style={{ gap: theme.spacing.sm }}>
            <Button
              icon={FileCheck2}
              label={
                expenseId
                  ? 'Save changes'
                  : saveAsDraft
                    ? 'Save draft'
                    : 'Record expense'
              }
              loading={mutation.isPending}
              onPress={() => mutation.mutate(false)}
              size="lg"
              fullWidth
            />
            {isOnline && !expenseId ? (
              <Button
                icon={BookmarkPlus}
                label="Save as reusable template"
                variant="outline"
                onPress={() => setSaveTemplateOpen(true)}
                fullWidth
              />
            ) : null}
          </View>
        </>
      )}

      <CalculatorSheet
        visible={calcOpen}
        initialValue={amount}
        onApply={setAmount}
        onClose={() => setCalcOpen(false)}
      />

      <BottomSheet
        visible={saveTemplateOpen}
        onClose={() => setSaveTemplateOpen(false)}
        title="Save expense template"
      >
        <View style={{ gap: theme.spacing.md }}>
          <Input
            label="Template name"
            placeholder="Daily scooter fuel"
            value={templateName}
            onChangeText={setTemplateName}
          />
          <Button
            label="Save template"
            onPress={() => {
              const payload = buildPayload(true);
              if (!payload || !tripId || templateName.trim().length < 2) {
                toast.show(
                  'Fill valid expense details and a template name.',
                  'error',
                );
                return;
              }
              api.templates
                .create(tripId, { name: templateName.trim(), payload })
                .then(() => {
                  queryClient.invalidateQueries({
                    queryKey: queryKeys.templates(tripId),
                  });
                  setSaveTemplateOpen(false);
                  setTemplateName('');
                  toast.show('Template saved', 'success');
                })
                .catch(err => toast.show(errorMessage(err), 'error'));
            }}
            fullWidth
          />
        </View>
      </BottomSheet>
    </Screen>
  );
}
