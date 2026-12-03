import {
  Camera as MapCamera,
  Map as OfflineMapView,
  Marker as MapMarker,
} from '@maplibre/maplibre-react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CalendarDays,
  Copy,
  History,
  MapPin,
  MessageSquarePlus,
  Pencil,
  ReceiptText,
  RotateCcw,
  Share2,
  Store,
  Trash2,
  Undo2,
} from 'lucide-react-native';
import React, { useState } from 'react';
import { Alert, Image, Pressable, Share, View } from 'react-native';
import ImageViewing from 'react-native-image-viewing';

import { authHeaders } from '../../api/client';
import { api } from '../../api/endpoints';
import { queryKeys } from '../../api/queryKeys';
import {
  AmountInput,
  AppText,
  Avatar,
  Badge,
  BottomSheet,
  Button,
  Card,
  DateField,
  Divider,
  ErrorState,
  IconButton,
  Input,
  LoadingView,
  Screen,
  SectionHeader,
} from '../../components/ui';
import { formatDisplayDate, todayIso } from '../../lib/date';
import { errorMessage } from '../../lib/format';
import { categoryIcon } from '../../lib/icons';
import { formatMinor, parseAmountToMinor } from '../../lib/money';
import { OFFLINE_MAP_STYLE, toCoord } from '../../lib/offlineMaps';
import { useAuth } from '../../providers/AuthProvider';
import { useToast } from '../../providers/ToastProvider';
import { useTheme } from '../../theme/ThemeProvider';
import type { AppScreenProps } from '../../navigation/types';

export function ExpenseDetailsScreen({
  navigation,
  route,
}: AppScreenProps<'ExpenseDetails'>) {
  const theme = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { tripId, expenseId } = route.params;

  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [commentText, setCommentText] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [refundOpen, setRefundOpen] = useState(false);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundDate, setRefundDate] = useState(todayIso());
  const [refundReason, setRefundReason] = useState('');

  const expenseQuery = useQuery({
    queryKey: queryKeys.expense(tripId, expenseId),
    queryFn: () => api.expenses.get(tripId, expenseId),
  });

  const activityQuery = useQuery({
    queryKey: ['expense-activity', tripId, expenseId],
    queryFn: () => api.expenses.activity(tripId, expenseId),
    enabled: historyOpen,
  });

  const expense = expenseQuery.data;

  const invalidateExpense = () => {
    queryClient.invalidateQueries({
      queryKey: queryKeys.expense(tripId, expenseId),
    });
    queryClient.invalidateQueries({ queryKey: ['expenses', tripId] });
    queryClient.invalidateQueries({ queryKey: queryKeys.dashboard(tripId) });
    queryClient.invalidateQueries({ queryKey: queryKeys.balances(tripId) });
    queryClient.invalidateQueries({ queryKey: ['activity', tripId] });
  };

  const addCommentMutation = useMutation({
    mutationFn: () => {
      if (!commentText.trim()) {
        throw new Error('Write a comment first.');
      }
      return api.comments.create(tripId, expenseId, commentText.trim());
    },
    onSuccess: () => {
      setCommentText('');
      invalidateExpense();
      toast.show('Comment posted', 'success');
    },
    onError: err => toast.show(errorMessage(err), 'error'),
  });

  const refundMutation = useMutation({
    mutationFn: () => {
      const minor = parseAmountToMinor(
        refundAmount,
        expense?.base_currency ?? 'INR',
      );
      if (!minor || minor <= 0) {
        throw new Error('Enter a valid refund amount.');
      }
      return api.refunds.create(tripId, expenseId, {
        amount_minor: minor,
        type: 'merchant',
        refund_date: refundDate,
        reason: refundReason.trim() || null,
      });
    },
    onSuccess: () => {
      setRefundOpen(false);
      setRefundAmount('');
      setRefundReason('');
      invalidateExpense();
      toast.show('Refund recorded', 'success');
    },
    onError: err => toast.show(errorMessage(err), 'error'),
  });

  const confirmDelete = () => {
    Alert.alert(
      'Delete expense?',
      'This removes the expense from balances and reports. You can restore it later.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            api.expenses
              .remove(tripId, expenseId)
              .then(() => {
                invalidateExpense();
                toast.show('Expense deleted', 'success');
                navigation.goBack();
              })
              .catch(error => toast.show(errorMessage(error), 'error'));
          },
        },
      ],
    );
  };

  const confirmDuplicate = () => {
    Alert.alert(
      'Duplicate expense?',
      "Creates a new copy using today's date without copying settlement history.",
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Duplicate',
          onPress: () =>
            navigation.navigate('ExpenseForm', {
              tripId,
              duplicateFromId: expenseId,
            }),
        },
      ],
    );
  };

  const shareSummary = async () => {
    if (!expense) return;
    const splitLines = (expense.splits ?? [])
      .map(
        s =>
          `- ${s.display_name ?? 'Member'}: ${formatMinor(
            s.amount_minor,
            expense.base_currency,
          )}`,
      )
      .join('\n');
    const text = `${expense.title}: ${formatMinor(
      expense.base_amount_minor,
      expense.base_currency,
    )} (${formatDisplayDate(expense.transaction_date)})\n${splitLines}`;
    await Share.share({ message: text }).catch(() => undefined);
  };

  if (expenseQuery.isPending) {
    return <LoadingView message="Loading expense..." />;
  }

  if (expenseQuery.isError || !expense) {
    return (
      <Screen topInset>
        <ErrorState
          error={expenseQuery.error}
          onRetry={() => expenseQuery.refetch()}
        />
      </Screen>
    );
  }

  const Icon = categoryIcon(expense.category?.icon);
  const accent = expense.category?.color ?? theme.colors.primary;
  const imageReceipts = (expense.receipts ?? []).filter(r =>
    r.mime_type.startsWith('image/'),
  );
  const viewerImages = imageReceipts.map(r => ({
    uri: api.receipts.fileUrl(r),
    headers: authHeaders(),
  }));

  return (
    <Screen
      scroll
      topInset
      refreshing={expenseQuery.isRefetching}
      onRefresh={() => expenseQuery.refetch()}
    >
      <View
        style={{
          alignItems: 'center',
          flexDirection: 'row',
          justifyContent: 'space-between',
          marginBottom: theme.spacing.lg,
        }}
      >
        <IconButton
          accessibilityLabel="Go back"
          icon={ArrowLeft}
          onPress={() => navigation.goBack()}
          variant="soft"
        />
        <View style={{ flexDirection: 'row', gap: theme.spacing.xs }}>
          <IconButton
            accessibilityLabel="History"
            icon={History}
            onPress={() => setHistoryOpen(true)}
            variant="soft"
          />
          <IconButton
            accessibilityLabel="Share"
            icon={Share2}
            onPress={shareSummary}
            variant="soft"
          />
          <IconButton
            accessibilityLabel="Duplicate"
            icon={Copy}
            onPress={confirmDuplicate}
            variant="soft"
          />
          {expense.status === 'voided' ? (
            <IconButton
              accessibilityLabel="Restore expense"
              color={theme.colors.success}
              icon={RotateCcw}
              onPress={() => {
                api.expenses
                  .restore(tripId, expenseId)
                  .then(() => {
                    invalidateExpense();
                    toast.show('Expense restored', 'success');
                  })
                  .catch(err => toast.show(errorMessage(err), 'error'));
              }}
              variant="soft"
            />
          ) : (
            <>
              <IconButton
                accessibilityLabel="Edit expense"
                icon={Pencil}
                onPress={() =>
                  navigation.navigate('ExpenseForm', { tripId, expenseId })
                }
                variant="soft"
              />
              <IconButton
                accessibilityLabel="Delete expense"
                color={theme.colors.danger}
                icon={Trash2}
                onPress={confirmDelete}
                variant="soft"
              />
            </>
          )}
        </View>
      </View>

      <Card style={{ marginBottom: theme.spacing.md }}>
        <View
          style={{
            alignItems: 'center',
            flexDirection: 'row',
            gap: theme.spacing.md,
            marginBottom: theme.spacing.md,
          }}
        >
          <View
            style={{
              alignItems: 'center',
              backgroundColor: `${accent}1A`,
              borderRadius: theme.radii.md,
              height: 48,
              justifyContent: 'center',
              width: 48,
            }}
          >
            <Icon color={accent} size={24} />
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <AppText variant="subheading" numberOfLines={2}>
              {expense.title}
            </AppText>
            <AppText variant="small" color={theme.colors.textMuted}>
              {expense.category?.name ?? 'Uncategorised'}
            </AppText>
          </View>
          {expense.status !== 'recorded' ? (
            <Badge
              label={expense.status}
              tone={expense.status === 'draft' ? 'warning' : 'danger'}
            />
          ) : null}
        </View>

        <AppText variant="display">
          {formatMinor(expense.base_amount_minor, expense.base_currency)}
        </AppText>
        {expense.currency !== expense.base_currency ? (
          <AppText variant="small" color={theme.colors.textMuted}>
            Originally {formatMinor(expense.amount_minor, expense.currency)} @{' '}
            {expense.exchange_rate}
          </AppText>
        ) : null}

        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: theme.spacing.xs,
            marginTop: theme.spacing.md,
          }}
        >
          <Badge
            icon={CalendarDays}
            label={`${formatDisplayDate(expense.transaction_date)}${
              expense.transaction_time ? ` · ${expense.transaction_time}` : ''
            }`}
            tone="neutral"
          />
          <Badge
            label={expense.payment_method.replace('_', ' ')}
            tone="info"
          />
          {expense.merchant_name ? (
            <Badge icon={Store} label={expense.merchant_name} tone="neutral" />
          ) : null}
          {expense.location_name ? (
            <Badge
              icon={MapPin}
              label={expense.location_name}
              tone="neutral"
            />
          ) : null}
        </View>

        {expense.tags && expense.tags.length > 0 ? (
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: 6,
              marginTop: theme.spacing.sm,
            }}
          >
            {expense.tags.map(tag => (
              <Badge key={tag} label={`#${tag}`} tone="primary" />
            ))}
          </View>
        ) : null}
      </Card>

      {(() => {
        const lat = toCoord(expense.latitude);
        const lng = toCoord(expense.longitude);
        if (lat === null || lng === null) {
          return null;
        }
        return (
          <Card style={{ gap: theme.spacing.sm, marginBottom: theme.spacing.md }}>
            <View
              style={{
                alignItems: 'center',
                flexDirection: 'row',
                justifyContent: 'space-between',
              }}
            >
              <View style={{ alignItems: 'center', flexDirection: 'row', gap: 6, flex: 1 }}>
                <MapPin color={theme.colors.primary} size={16} />
                <AppText variant="smallStrong" numberOfLines={1}>
                  {expense.location_name || 'Expense location'}
                </AppText>
              </View>
              <Button
                label="Open map"
                size="sm"
                variant="soft"
                onPress={() =>
                  navigation.navigate('OfflineMap', {
                    tripId,
                    focusExpenseId: expense.id,
                  })
                }
              />
            </View>
            <View
              style={{
                borderRadius: theme.radii.md,
                height: 150,
                overflow: 'hidden',
              }}
            >
              <OfflineMapView
                androidView="texture"
                attribution={false}
                compass={false}
                dragPan={false}
                logo={false}
                mapStyle={OFFLINE_MAP_STYLE}
                onPress={() =>
                  navigation.navigate('OfflineMap', {
                    tripId,
                    focusExpenseId: expense.id,
                  })
                }
                scaleBar={false}
                style={{ flex: 1 }}
                touchZoom={false}
              >
                <MapCamera
                  initialViewState={{ center: [lng, lat], zoom: 14 }}
                />
                <MapMarker id={`detail-${expense.id}`} lngLat={[lng, lat]}>
                  <View
                    style={{
                      alignItems: 'center',
                      backgroundColor: theme.colors.primary,
                      borderColor: '#FFFFFF',
                      borderRadius: 999,
                      borderWidth: 2,
                      height: 28,
                      justifyContent: 'center',
                      width: 28,
                    }}
                  >
                    <MapPin color="#FFFFFF" size={14} />
                  </View>
                </MapMarker>
              </OfflineMapView>
            </View>
          </Card>
        );
      })()}

      {expense.notes ? (
        <Card style={{ marginBottom: theme.spacing.md }}>
          <AppText variant="smallStrong" style={{ marginBottom: 4 }}>
            Notes
          </AppText>
          <AppText variant="body" color={theme.colors.textMuted}>
            {expense.notes}
          </AppText>
        </Card>
      ) : null}

      {expense.items && expense.items.length > 0 ? (
        <>
          <SectionHeader title="Receipt items" />
          <Card style={{ marginBottom: theme.spacing.md }}>
            {expense.items.map((item, idx) => (
              <View key={item.id}>
                {idx > 0 ? <Divider /> : null}
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    paddingVertical: theme.spacing.xs,
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <AppText variant="bodyStrong">{item.name}</AppText>
                    <AppText variant="caption" color={theme.colors.textMuted}>
                      {item.quantity} ×{' '}
                      {formatMinor(item.unit_price_minor, expense.currency)} ·{' '}
                      {item.members.length} people
                    </AppText>
                  </View>
                  <AppText variant="bodyStrong">
                    {formatMinor(item.line_total_minor, expense.currency)}
                  </AppText>
                </View>
              </View>
            ))}
          </Card>
        </>
      ) : null}

      {expense.payers && expense.payers.length > 0 ? (
        <>
          <SectionHeader title="Paid by" />
          <Card style={{ marginBottom: theme.spacing.md }}>
            {expense.payers.map((payer, index) => (
              <View key={`${payer.payer_type}-${payer.id}`}>
                {index > 0 ? <Divider /> : null}
                <View
                  style={{
                    alignItems: 'center',
                    flexDirection: 'row',
                    gap: theme.spacing.md,
                    paddingVertical: theme.spacing.sm,
                  }}
                >
                  <Avatar
                    name={payer.display_name}
                    size={34}
                    uri={payer.avatar_url}
                  />
                  <AppText variant="bodyStrong" style={{ flex: 1 }}>
                    {payer.display_name}
                  </AppText>
                  <AppText variant="bodyStrong">
                    {formatMinor(payer.amount_minor, expense.base_currency)}
                  </AppText>
                </View>
              </View>
            ))}
          </Card>
        </>
      ) : null}

      {expense.splits && expense.splits.length > 0 ? (
        <>
          <SectionHeader
            title="Split between"
            subtitle={`${expense.splits.length} people · ${expense.split_method.replace('_', ' ')}`}
          />
          <Card style={{ marginBottom: theme.spacing.md }}>
            {expense.splits.map((split, index) => (
              <View key={split.id}>
                {index > 0 ? <Divider /> : null}
                <View
                  style={{
                    alignItems: 'center',
                    flexDirection: 'row',
                    gap: theme.spacing.md,
                    paddingVertical: theme.spacing.sm,
                  }}
                >
                  <Avatar
                    name={split.display_name}
                    size={34}
                    uri={split.avatar_url}
                  />
                  <AppText variant="bodyStrong" style={{ flex: 1 }}>
                    {split.display_name ?? 'Member'}
                  </AppText>
                  <AppText variant="bodyStrong">
                    {formatMinor(split.amount_minor, expense.base_currency)}
                  </AppText>
                </View>
              </View>
            ))}
          </Card>
        </>
      ) : null}

      {expense.receipts && expense.receipts.length > 0 ? (
        <>
          <SectionHeader
            title="Receipts"
            subtitle="Tap image to zoom"
          />
          <Card style={{ marginBottom: theme.spacing.md, gap: theme.spacing.sm }}>
            {expense.receipts.map(receipt => {
              const imgIdx = imageReceipts.findIndex(r => r.id === receipt.id);
              const isImg = imgIdx !== -1;
              return (
                <Pressable
                  key={receipt.id}
                  onPress={() => {
                    if (isImg) {
                      setViewerIndex(imgIdx);
                    }
                  }}
                  style={{
                    alignItems: 'center',
                    flexDirection: 'row',
                    gap: theme.spacing.sm,
                  }}
                >
                  {isImg ? (
                    <Image
                      source={{
                        uri: api.receipts.fileUrl(receipt),
                        headers: authHeaders(),
                      }}
                      style={{ borderRadius: 8, height: 48, width: 48 }}
                    />
                  ) : (
                    <ReceiptText color={theme.colors.textMuted} size={20} />
                  )}
                  <AppText
                    variant="small"
                    color={theme.colors.textMuted}
                    numberOfLines={1}
                    style={{ flex: 1 }}
                  >
                    {receipt.original_name}
                  </AppText>
                </Pressable>
              );
            })}
          </Card>
        </>
      ) : null}

      {/* Refunds */}
      <SectionHeader
        title="Refunds"
        actionLabel={expense.status === 'recorded' ? 'Record refund' : undefined}
        onAction={
          expense.status === 'recorded' ? () => setRefundOpen(true) : undefined
        }
      />
      <Card style={{ marginBottom: theme.spacing.md, gap: theme.spacing.sm }}>
        {expense.refunded_minor > 0 ? (
          <AppText variant="smallStrong" color={theme.colors.success}>
            Total refunded:{' '}
            {formatMinor(expense.refunded_minor, expense.base_currency)}
          </AppText>
        ) : (
          <AppText variant="small" color={theme.colors.textMuted}>
            No refunds recorded for this expense.
          </AppText>
        )}
        {(expense.refunds ?? []).map(r => (
          <View
            key={r.id}
            style={{
              alignItems: 'center',
              flexDirection: 'row',
              justifyContent: 'space-between',
            }}
          >
            <View>
              <AppText variant="smallStrong">
                {formatMinor(r.amount_minor, r.currency)} ·{' '}
                {formatDisplayDate(r.refund_date)}
              </AppText>
              {r.reason ? (
                <AppText variant="caption" color={theme.colors.textMuted}>
                  {r.reason}
                </AppText>
              ) : null}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Badge
                label={r.status}
                tone={r.status === 'recorded' ? 'success' : 'neutral'}
              />
              {r.status === 'recorded' ? (
                <IconButton
                  accessibilityLabel="Void refund"
                  icon={Undo2}
                  size={16}
                  variant="plain"
                  onPress={() => {
                    api.refunds
                      .void(tripId, r.id, 'Voided by user')
                      .then(() => {
                        invalidateExpense();
                        toast.show('Refund voided', 'success');
                      })
                      .catch(err => toast.show(errorMessage(err), 'error'));
                  }}
                />
              ) : null}
            </View>
          </View>
        ))}
      </Card>

      {/* Comments */}
      <SectionHeader
        title="Comments"
        subtitle={`${expense.comments?.length ?? 0}`}
      />
      <Card style={{ gap: theme.spacing.md, marginBottom: theme.spacing.xl }}>
        {(expense.comments ?? []).map(comment => (
          <View
            key={comment.id}
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              gap: theme.spacing.sm,
            }}
          >
            <View style={{ flex: 1 }}>
              <AppText variant="smallStrong">
                {comment.user?.name ?? 'Member'}
              </AppText>
              <AppText variant="small" color={theme.colors.textMuted}>
                {comment.body}
              </AppText>
            </View>
            {comment.user?.id === user?.id ? (
              <IconButton
                accessibilityLabel="Delete comment"
                icon={Trash2}
                size={16}
                variant="plain"
                onPress={() => {
                  api.comments
                    .remove(tripId, expenseId, comment.id)
                    .then(() => invalidateExpense())
                    .catch(err => toast.show(errorMessage(err), 'error'));
                }}
              />
            ) : null}
          </View>
        ))}
        <View style={{ flexDirection: 'row', gap: theme.spacing.xs, alignItems: 'flex-end' }}>
          <View style={{ flex: 1 }}>
            <Input
              placeholder="Add a comment..."
              value={commentText}
              onChangeText={setCommentText}
            />
          </View>
          <IconButton
            accessibilityLabel="Post comment"
            icon={MessageSquarePlus}
            variant="primary"
            onPress={() => addCommentMutation.mutate()}
          />
        </View>
      </Card>

      <ImageViewing
        images={viewerImages}
        imageIndex={viewerIndex ?? 0}
        visible={viewerIndex !== null}
        onRequestClose={() => setViewerIndex(null)}
      />

      {/* History Sheet */}
      <BottomSheet
        visible={historyOpen}
        onClose={() => setHistoryOpen(false)}
        title="Expense history"
      >
        {activityQuery.isPending ? (
          <LoadingView message="Loading history..." />
        ) : (
          <View style={{ gap: theme.spacing.sm }}>
            {(activityQuery.data ?? []).map(entry => (
              <View key={entry.id} style={{ paddingVertical: 4 }}>
                <AppText variant="smallStrong">{entry.action}</AppText>
                <AppText variant="caption" color={theme.colors.textMuted}>
                  {entry.actor?.name ?? 'System'} ·{' '}
                  {formatDisplayDate(entry.created_at)}
                </AppText>
              </View>
            ))}
          </View>
        )}
      </BottomSheet>

      {/* Refund Sheet */}
      <BottomSheet
        visible={refundOpen}
        onClose={() => setRefundOpen(false)}
        title="Record refund"
      >
        <View style={{ gap: theme.spacing.md }}>
          <AmountInput
            label="Refund amount"
            currency={expense.base_currency}
            value={refundAmount}
            onChangeText={setRefundAmount}
            required
          />
          <DateField
            label="Refund date"
            value={refundDate}
            onChange={setRefundDate}
            required
          />
          <Input
            label="Reason (optional)"
            placeholder="Merchant cashback or partial cancellation"
            value={refundReason}
            onChangeText={setRefundReason}
          />
          <Button
            label="Save refund"
            loading={refundMutation.isPending}
            onPress={() => refundMutation.mutate()}
            fullWidth
          />
        </View>
      </BottomSheet>
    </Screen>
  );
}
