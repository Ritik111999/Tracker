import Clipboard from '@react-native-clipboard/clipboard';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  Camera,
  ChevronLeft,
  Copy,
  ExternalLink,
  HandCoins,
  Image as ImageIcon,
  QrCode,
  Scale,
  Share2,
  Trash2,
} from 'lucide-react-native';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Linking, Pressable, Share, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { api } from '../../api/endpoints';
import { queryKeys } from '../../api/queryKeys';
import type { LocalFile, PaymentMethod } from '../../api/types';
import {
  AmountInput,
  AppText,
  Badge,
  BottomSheet,
  Button,
  Card,
  DateField,
  Divider,
  IconButton,
  Input,
  Screen,
  SectionHeader,
  SelectField,
  Skeleton,
  type SelectOption,
} from '../../components/ui';
import { todayIso } from '../../lib/date';
import { errorMessage } from '../../lib/format';
import { capturePhoto, pickImageFromGallery } from '../../lib/media';
import { formatMinor, minorToDecimal, parseAmountToMinor } from '../../lib/money';
import { buildUpiPaymentUri, isValidUpiId } from '../../lib/upi';
import { useAuth } from '../../providers/AuthProvider';
import { useOfflineQueue } from '../../providers/OfflineQueueProvider';
import { useToast } from '../../providers/ToastProvider';
import { useTrips } from '../../providers/TripProvider';
import { useTheme } from '../../theme/ThemeProvider';
import type { AppScreenProps } from '../../navigation/types';

const PAYMENT_METHODS: SelectOption<PaymentMethod>[] = [
  { value: 'upi', label: 'UPI' },
  { value: 'cash', label: 'Cash' },
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'debit_card', label: 'Debit card' },
  { value: 'credit_card', label: 'Credit card' },
  { value: 'other', label: 'Other' },
];

export function SettleUpScreen({
  navigation,
  route,
}: AppScreenProps<'SettleUp'>) {
  const theme = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { trips } = useTrips();
  const { enqueueSettlement, isOnline } = useOfflineQueue();

  const { tripId, fromMemberId, toMemberId, amountMinor } = route.params;
  const trip = trips.find(item => item.id === tripId);
  const currency = trip?.currency ?? 'INR';

  const [fromId, setFromId] = useState<number | null>(fromMemberId ?? null);
  const [toId, setToId] = useState<number | null>(toMemberId ?? null);
  const [amount, setAmount] = useState(
    amountMinor ? minorToDecimal(amountMinor, currency) : '',
  );
  const [method, setMethod] = useState<PaymentMethod>('upi');
  const [paymentDate, setPaymentDate] = useState(todayIso());
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [customUpi, setCustomUpi] = useState('');
  const [screenshot, setScreenshot] = useState<LocalFile | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [initialized, setInitialized] = useState(false);
  const [prefilledFromSuggestions, setPrefilledFromSuggestions] = useState(false);
  const autoSplitAttemptedRef = useRef(false);

  const membersQuery = useQuery({
    queryKey: queryKeys.members(tripId),
    queryFn: () => api.members.list(tripId),
  });

  const balancesQuery = useQuery({
    queryKey: queryKeys.balances(tripId),
    queryFn: () => api.balances.get(tripId),
  });

  const members = useMemo(
    () => (membersQuery.data ?? []).filter(member => member.status === 'active'),
    [membersQuery.data],
  );

  const myMember = useMemo(
    () => members.find(member => member.user_id === user?.id) ?? null,
    [members, user?.id],
  );

  const canSplitTrip =
    (myMember?.role === 'owner' ||
      myMember?.role === 'admin' ||
      trip?.my_role === 'owner' ||
      trip?.my_role === 'admin') &&
    !trip?.is_read_only &&
    isOnline;

  const balances = balancesQuery.data?.balances;
  const suggestions = useMemo(
    () => balances?.suggestions ?? [],
    [balances?.suggestions],
  );
  const totalSpentMinor = balances?.totals.total_spent_minor ?? 0;
  const unsplitEqualCount = balances?.totals.unsplit_equal_expenses_count ?? 0;
  const activeMemberIds = useMemo(
    () => new Set(members.map(member => member.id)),
    [members],
  );
  const activeBalanceMembers = useMemo(
    () =>
      (balances?.members ?? []).filter(
        member => member.status === 'active' || activeMemberIds.has(member.member_id),
      ),
    [activeMemberIds, balances?.members],
  );

  const splitEquallyMutation = useMutation({
    mutationFn: (includeAll: boolean) => api.balances.splitEqually(tripId, includeAll),
    onSuccess: data => {
      queryClient.setQueryData(queryKeys.balances(tripId), data);
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard(tripId) });
      queryClient.invalidateQueries({ queryKey: ['expenses', tripId] });
      queryClient.invalidateQueries({ queryKey: ['expense', tripId] });
      queryClient.invalidateQueries({ queryKey: queryKeys.reports.all(tripId) });
      setPrefilledFromSuggestions(false);
      if (data.updated_count > 0) {
        toast.show(
          `Split ${data.updated_count} expense${data.updated_count === 1 ? '' : 's'} equally across ${members.length} members`,
          'success',
        );
      }
    },
    onError: err => {
      toast.show(errorMessage(err), 'error');
    },
  });

  useEffect(() => {
    if (
      amountMinor ||
      autoSplitAttemptedRef.current ||
      !balancesQuery.isSuccess ||
      !canSplitTrip ||
      members.length < 2 ||
      totalSpentMinor <= 0 ||
      unsplitEqualCount <= 0 ||
      suggestions.length > 0
    ) {
      return;
    }

    autoSplitAttemptedRef.current = true;
    splitEquallyMutation.mutate(false);
  }, [
    amountMinor,
    balancesQuery.isSuccess,
    canSplitTrip,
    members.length,
    splitEquallyMutation,
    suggestions.length,
    totalSpentMinor,
    unsplitEqualCount,
  ]);

  useEffect(() => {
    if (
      amountMinor ||
      prefilledFromSuggestions ||
      suggestions.length === 0 ||
      members.length === 0
    ) {
      return;
    }

    const preferred =
      suggestions.find(
        item =>
          item.from_member_id === myMember?.id ||
          item.to_member_id === myMember?.id,
      ) ?? suggestions[0];

    setFromId(preferred.from_member_id);
    setToId(preferred.to_member_id);
    setAmount(minorToDecimal(preferred.amount_minor, currency));
    setInitialized(true);
    setPrefilledFromSuggestions(true);
  }, [
    amountMinor,
    currency,
    members.length,
    myMember?.id,
    prefilledFromSuggestions,
    suggestions,
  ]);

  useEffect(() => {
    if (initialized || members.length === 0) {
      return;
    }
    const defaultFrom = fromId ?? myMember?.id ?? members[0].id;
    setFromId(defaultFrom);
    setToId(
      current =>
        current ?? members.find(member => member.id !== defaultFrom)?.id ?? null,
    );
    setInitialized(true);
  }, [fromId, initialized, members, myMember?.id]);

  const toMember = members.find(m => m.id === toId) ?? null;
  const fromMember = members.find(m => m.id === fromId) ?? null;
  const recipientUpi =
    toMember?.user?.upi_id || (isValidUpiId(customUpi) ? customUpi.trim() : '');
  const parsedAmountMinor = parseAmountToMinor(amount, currency) ?? 0;

  const upiUri =
    recipientUpi && parsedAmountMinor > 0
      ? buildUpiPaymentUri({
          upiId: recipientUpi,
          recipientName: toMember?.display_name ?? 'Recipient',
          amountMinor: parsedAmountMinor,
          currency,
          note: `${trip?.name ?? 'GoaSplit'} settlement`,
        })
      : null;

  const openUpiApp = async () => {
    if (!upiUri) {
      toast.show('Enter recipient UPI ID and amount first.', 'info');
      return;
    }
    try {
      const supported = await Linking.canOpenURL(upiUri);
      if (!supported) {
        setQrOpen(true);
        toast.show('No UPI app found — showing QR code fallback.', 'info');
        return;
      }
      await Linking.openURL(upiUri);
      toast.show(
        'After completing payment in your UPI app, tap "Record payment" below.',
        'info',
      );
    } catch {
      setQrOpen(true);
    }
  };

  const shareRequest = async () => {
    const amountLabel =
      parsedAmountMinor > 0
        ? formatMinor(parsedAmountMinor, currency)
        : 'settlement';
    const text = `GoaSplit payment for ${trip?.name ?? 'trip'}: ${
      fromMember?.display_name ?? 'Member'
    } → ${toMember?.display_name ?? 'Recipient'} (${amountLabel})${
      recipientUpi ? `\nUPI ID: ${recipientUpi}` : ''
    }`;
    await Share.share({ message: text }).catch(() => undefined);
  };

  const attachScreenshot = async (source: 'camera' | 'gallery') => {
    try {
      const file =
        source === 'camera'
          ? await capturePhoto()
          : await pickImageFromGallery();
      if (file) {
        setScreenshot(file);
      }
    } catch (err) {
      toast.show(errorMessage(err), 'error');
    }
  };

  const memberOptions: SelectOption<number>[] = members.map(member => ({
    value: member.id,
    label: member.display_name,
    description: member.user?.upi_id
      ? `UPI: ${member.user.upi_id}`
      : member.is_placeholder
        ? 'Guest member'
        : member.role,
  }));

  const mutation = useMutation({
    mutationFn: async () => {
      const nextErrors: Record<string, string> = {};
      const amountValue = parseAmountToMinor(amount, currency);
      if (!fromId) {
        nextErrors.from = 'Select who is paying';
      }
      if (!toId) {
        nextErrors.to = 'Select who receives the payment';
      }
      if (fromId && toId && fromId === toId) {
        nextErrors.to = 'Choose two different people';
      }
      if (amountValue === null || amountValue <= 0) {
        nextErrors.amount = 'Enter an amount greater than zero';
      }

      setErrors(nextErrors);
      if (
        Object.keys(nextErrors).length > 0 ||
        !fromId ||
        !toId ||
        amountValue === null
      ) {
        throw new Error('Please fix the highlighted fields.');
      }

      const input = {
        from_member_id: fromId,
        to_member_id: toId,
        amount_minor: amountValue,
        currency,
        payment_method: method,
        payment_date: paymentDate,
        transaction_reference: reference.trim() || null,
        notes: notes.trim() || null,
      };

      if (!isOnline) {
        await enqueueSettlement(tripId, input, screenshot);
        return { queued: true as const };
      }

      const result = await api.settlements.create(
        tripId,
        input,
        screenshot ?? undefined,
      );
      return { queued: false as const, result };
    },
    onSuccess: outcome => {
      queryClient.invalidateQueries({ queryKey: queryKeys.balances(tripId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard(tripId) });
      queryClient.invalidateQueries({
        queryKey: ['settlements', tripId],
      });
      toast.show(
        outcome.queued
          ? 'Payment saved offline and will sync automatically.'
          : 'Payment recorded. The receiver can now confirm it.',
        'success',
      );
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
          <AppText variant="title">Record payment</AppText>
          <AppText variant="small" color={theme.colors.textMuted}>
            {trip?.name ?? 'Trip'} · {currency}
          </AppText>
        </View>
        {!isOnline ? <Badge label="Offline" tone="warning" /> : null}
      </View>

      {membersQuery.isPending || splitEquallyMutation.isPending ? (
        <Skeleton height={220} radius={theme.radii.lg} />
      ) : (
        <>
          {totalSpentMinor > 0 && members.length >= 2 && balances ? (
            <Card style={{ gap: theme.spacing.sm, marginBottom: theme.spacing.lg }}>
              <View
                style={{
                  alignItems: 'center',
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                }}
              >
                <View style={{ alignItems: 'center', flexDirection: 'row', gap: 6 }}>
                  <Scale color={theme.colors.primary} size={18} />
                  <AppText variant="subheading">Trip expense split</AppText>
                </View>
                <Badge label={`${members.length} members`} tone="info" />
              </View>

              <AppText variant="small" color={theme.colors.textMuted}>
                Total spent {formatMinor(totalSpentMinor, currency)} · ~
                {formatMinor(Math.round(totalSpentMinor / members.length), currency)}{' '}
                per member
              </AppText>

              <Divider />

              <View style={{ gap: 6 }}>
                {activeBalanceMembers.map(member => {
                  const net = member.net_minor;
                  const netText =
                    Math.abs(net) < 1
                      ? 'Settled'
                      : net > 0
                        ? `Gets ${formatMinor(net, currency)}`
                        : `Owes ${formatMinor(-net, currency)}`;
                  const netColor =
                    Math.abs(net) < 1
                      ? theme.colors.textMuted
                      : net > 0
                        ? theme.colors.success
                        : theme.colors.danger;

                  return (
                    <View
                      key={member.member_id}
                      style={{
                        alignItems: 'center',
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        gap: theme.spacing.sm,
                      }}
                    >
                      <View style={{ flex: 1 }}>
                        <AppText variant="bodyStrong" numberOfLines={1}>
                          {member.display_name}
                          {member.is_placeholder ? ' (Guest)' : ''}
                        </AppText>
                        <AppText variant="caption" color={theme.colors.textMuted}>
                          Paid {formatMinor(member.paid_minor, currency)} · Share{' '}
                          {formatMinor(member.share_minor, currency)}
                        </AppText>
                      </View>
                      <AppText variant="smallStrong" color={netColor}>
                        {netText}
                      </AppText>
                    </View>
                  );
                })}
              </View>

              {suggestions.length > 0 ? (
                <>
                  <Divider />
                  <AppText variant="smallStrong">Suggested transfers</AppText>
                  <View style={{ gap: theme.spacing.xs }}>
                    {suggestions.map((item, idx) => {
                      const selected =
                        fromId === item.from_member_id &&
                        toId === item.to_member_id &&
                        parsedAmountMinor === item.amount_minor;

                      return (
                        <Pressable
                          key={`${item.from_member_id}-${item.to_member_id}-${idx}`}
                          accessibilityRole="button"
                          onPress={() => {
                            setFromId(item.from_member_id);
                            setToId(item.to_member_id);
                            setAmount(
                              minorToDecimal(item.amount_minor, currency),
                            );
                          }}
                          style={({ pressed }) => [
                            {
                              alignItems: 'center',
                              backgroundColor: selected
                                ? theme.colors.primarySoft
                                : theme.colors.surfaceMuted,
                              borderColor: selected
                                ? theme.colors.primary
                                : 'transparent',
                              borderRadius: theme.radii.sm,
                              borderWidth: 1,
                              flexDirection: 'row',
                              justifyContent: 'space-between',
                              opacity: pressed ? 0.75 : 1,
                              paddingHorizontal: theme.spacing.sm,
                              paddingVertical: theme.spacing.xs,
                            },
                          ]}
                        >
                          <AppText
                            variant="smallStrong"
                            numberOfLines={1}
                            style={{ flex: 1 }}
                          >
                            {item.from?.display_name ?? 'Member'} →{' '}
                            {item.to?.display_name ?? 'Member'}
                          </AppText>
                          <AppText
                            variant="smallStrong"
                            color={theme.colors.primary}
                          >
                            {formatMinor(item.amount_minor, currency)}
                          </AppText>
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              ) : null}

              {canSplitTrip && unsplitEqualCount > 0 ? (
                <Button
                  label={`Include all ${members.length} members in ${unsplitEqualCount} equal expense${unsplitEqualCount === 1 ? '' : 's'}`}
                  size="sm"
                  variant="soft"
                  loading={splitEquallyMutation.isPending}
                  onPress={() => splitEquallyMutation.mutate(false)}
                />
              ) : canSplitTrip && suggestions.length === 0 ? (
                <Button
                  label={`Split ${formatMinor(totalSpentMinor, currency)} equally across ${members.length} members`}
                  size="sm"
                  variant="soft"
                  loading={splitEquallyMutation.isPending}
                  onPress={() => splitEquallyMutation.mutate(true)}
                />
              ) : null}
            </Card>
          ) : null}

          <Card style={{ gap: theme.spacing.md, marginBottom: theme.spacing.lg }}>
            <SelectField
              label="From"
              options={memberOptions}
              value={fromId}
              onChange={value => {
                setFromId(value);
                if (value === toId) {
                  setToId(null);
                }
              }}
              required
              error={errors.from}
              sheetTitle="Who is paying?"
            />
            <View
              style={{
                alignItems: 'center',
                flexDirection: 'row',
                gap: theme.spacing.sm,
                justifyContent: 'center',
              }}
            >
              <ArrowRight color={theme.colors.textSubtle} size={18} />
              <AppText variant="caption" color={theme.colors.textSubtle}>
                to
              </AppText>
            </View>
            <SelectField
              label="To"
              options={memberOptions.filter(option => option.value !== fromId)}
              value={toId}
              onChange={setToId}
              required
              error={errors.to}
              sheetTitle="Who receives it?"
            />
            <AmountInput
              label="Amount"
              currency={currency}
              value={amount}
              onChangeText={setAmount}
              required
              error={errors.amount}
            />
          </Card>

          {method === 'upi' ? (
            <Card
              tone="primary"
              style={{ gap: theme.spacing.md, marginBottom: theme.spacing.lg }}
            >
              <View
                style={{
                  alignItems: 'center',
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                }}
              >
                <AppText variant="subheading">Pay via UPI</AppText>
                {toMember?.user?.upi_id ? (
                  <Badge label={toMember.user.upi_id} tone="success" />
                ) : null}
              </View>

              {!toMember?.user?.upi_id ? (
                <Input
                  label="Recipient UPI ID"
                  placeholder="friend@okaxis"
                  value={customUpi}
                  onChangeText={setCustomUpi}
                  autoCapitalize="none"
                  helper="Recipient hasn't saved their UPI ID yet — enter it here to generate deep link & QR"
                />
              ) : null}

              <View style={{ flexDirection: 'row', gap: theme.spacing.xs }}>
                <Button
                  icon={ExternalLink}
                  label="Open UPI app"
                  disabled={!upiUri}
                  onPress={openUpiApp}
                  style={{ flex: 1 }}
                />
                <Button
                  icon={QrCode}
                  label="QR code"
                  variant="outline"
                  disabled={!upiUri}
                  onPress={() => setQrOpen(true)}
                />
              </View>

              <View style={{ flexDirection: 'row', gap: theme.spacing.xs }}>
                <Button
                  icon={Copy}
                  label="UPI ID"
                  size="sm"
                  variant="soft"
                  disabled={!recipientUpi}
                  onPress={() => {
                    Clipboard.setString(recipientUpi);
                    toast.show('UPI ID copied', 'success');
                  }}
                  style={{ flex: 1 }}
                />
                <Button
                  icon={Copy}
                  label="Amount"
                  size="sm"
                  variant="soft"
                  disabled={parsedAmountMinor <= 0}
                  onPress={() => {
                    Clipboard.setString(
                      minorToDecimal(parsedAmountMinor, currency),
                    );
                    toast.show('Amount copied', 'success');
                  }}
                  style={{ flex: 1 }}
                />
                <Button
                  icon={Share2}
                  label="Share"
                  size="sm"
                  variant="soft"
                  onPress={shareRequest}
                  style={{ flex: 1 }}
                />
              </View>
            </Card>
          ) : null}

          <SectionHeader title="Payment details" />
          <Card style={{ gap: theme.spacing.md, marginBottom: theme.spacing.lg }}>
            <SelectField
              label="Method"
              options={PAYMENT_METHODS}
              value={method}
              onChange={setMethod}
              required
              sheetTitle="Payment method"
            />
            <DateField
              label="Payment date"
              value={paymentDate}
              onChange={setPaymentDate}
              required
            />
            <Input
              label="Reference"
              placeholder="UPI reference or transaction ID"
              value={reference}
              onChangeText={setReference}
              autoCapitalize="characters"
            />
            <Input
              label="Notes"
              placeholder="Optional note"
              value={notes}
              onChangeText={setNotes}
              multiline
            />

            <View style={{ gap: theme.spacing.xs }}>
              <AppText variant="smallStrong">Payment screenshot (optional)</AppText>
              {screenshot ? (
                <View
                  style={{
                    alignItems: 'center',
                    flexDirection: 'row',
                    gap: theme.spacing.sm,
                    backgroundColor: theme.colors.surfaceMuted,
                    borderRadius: theme.radii.sm,
                    padding: theme.spacing.sm,
                  }}
                >
                  <Image
                    source={{ uri: screenshot.uri }}
                    style={{ borderRadius: 6, height: 48, width: 48 }}
                  />
                  <AppText
                    variant="small"
                    numberOfLines={1}
                    style={{ flex: 1 }}
                  >
                    {screenshot.name}
                  </AppText>
                  <IconButton
                    accessibilityLabel="Remove screenshot"
                    icon={Trash2}
                    color={theme.colors.danger}
                    size={16}
                    variant="plain"
                    onPress={() => setScreenshot(null)}
                  />
                </View>
              ) : (
                <View style={{ flexDirection: 'row', gap: theme.spacing.xs }}>
                  <Button
                    icon={Camera}
                    label="Camera"
                    size="sm"
                    variant="outline"
                    onPress={() => attachScreenshot('camera')}
                    style={{ flex: 1 }}
                  />
                  <Button
                    icon={ImageIcon}
                    label="Gallery"
                    size="sm"
                    variant="outline"
                    onPress={() => attachScreenshot('gallery')}
                    style={{ flex: 1 }}
                  />
                </View>
              )}
            </View>
          </Card>

          <Card tone="muted" style={{ marginBottom: theme.spacing.lg }}>
            <View
              style={{
                alignItems: 'center',
                flexDirection: 'row',
                gap: theme.spacing.sm,
              }}
            >
              <HandCoins color={theme.colors.textMuted} size={18} />
              <AppText
                variant="small"
                color={theme.colors.textMuted}
                style={{ flex: 1 }}
              >
                The receiver confirms the payment before balances update.
              </AppText>
            </View>
          </Card>

          <Button
            label="Record payment"
            loading={mutation.isPending}
            onPress={() => mutation.mutate()}
            size="lg"
            fullWidth
          />
        </>
      )}

      <BottomSheet
        visible={qrOpen}
        onClose={() => setQrOpen(false)}
        title="Scan to pay via UPI"
      >
        <View style={{ alignItems: 'center', gap: theme.spacing.md }}>
          {upiUri ? (
            <View
              style={{
                backgroundColor: '#FFFFFF',
                borderRadius: theme.radii.md,
                padding: theme.spacing.md,
              }}
            >
              <QRCode value={upiUri} size={200} />
            </View>
          ) : null}
          <AppText variant="bodyStrong">
            {toMember?.display_name ?? 'Recipient'} ·{' '}
            {formatMinor(parsedAmountMinor, currency)}
          </AppText>
          <AppText variant="small" color={theme.colors.textMuted}>
            {recipientUpi}
          </AppText>
          <Button
            label="Done, record payment"
            onPress={() => setQrOpen(false)}
            fullWidth
          />
        </View>
      </BottomSheet>
    </Screen>
  );
}
