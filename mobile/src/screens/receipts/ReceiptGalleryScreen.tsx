import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Camera,
  FileText,
  Image as ImageIcon,
  Plus,
  ScanText,
  Trash2,
} from 'lucide-react-native';
import React, { useState } from 'react';
import { Alert, Image, Pressable, View } from 'react-native';
import ImageViewing from 'react-native-image-viewing';

import { authHeaders } from '../../api/client';
import { api } from '../../api/endpoints';
import { queryKeys } from '../../api/queryKeys';
import type { Receipt } from '../../api/types';
import {
  AppText,
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorState,
  IconButton,
  LoadingView,
  Screen,
} from '../../components/ui';
import { formatDisplayDate } from '../../lib/date';
import { errorMessage } from '../../lib/format';
import { capturePhoto, pickImageFromGallery } from '../../lib/media';
import { useToast } from '../../providers/ToastProvider';
import { useTheme } from '../../theme/ThemeProvider';
import type { AppScreenProps } from '../../navigation/types';

export function ReceiptGalleryScreen({
  navigation,
  route,
}: AppScreenProps<'ReceiptGallery'>) {
  const theme = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { tripId } = route.params;

  const [filter, setFilter] = useState<'all' | 'unattached'>('all');
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);

  const receiptsQuery = useQuery({
    queryKey: queryKeys.receipts(tripId, { filter }),
    queryFn: () =>
      api.receipts.list(
        tripId,
        filter === 'unattached' ? { unattached: true } : undefined,
      ),
  });

  const scanMutation = useMutation({
    mutationFn: async (source: 'camera' | 'gallery') => {
      const file =
        source === 'camera'
          ? await capturePhoto({ crop: true })
          : await pickImageFromGallery({ crop: true });
      if (!file) {
        return null;
      }
      const scan = await api.ocr.scan(tripId, { file });
      return scan;
    },
    onSuccess: scan => {
      if (!scan) return;
      queryClient.invalidateQueries({ queryKey: ['receipts', tripId] });
      navigation.navigate('ExpenseForm', {
        tripId,
        ocrScanId: scan.id,
        receiptId: scan.receipt_id ?? undefined,
      });
    },
    onError: err => toast.show(errorMessage(err), 'error'),
  });

  const deleteReceipt = (receipt: Receipt) => {
    Alert.alert('Delete receipt?', receipt.original_name, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          api.receipts
            .remove(tripId, receipt.id)
            .then(() => {
              queryClient.invalidateQueries({ queryKey: ['receipts', tripId] });
              toast.show('Receipt deleted', 'success');
            })
            .catch(err => toast.show(errorMessage(err), 'error'));
        },
      },
    ]);
  };

  const receipts = receiptsQuery.data?.data ?? [];
  const imageReceipts = receipts.filter(r => r.mime_type.startsWith('image/'));
  const viewerImages = imageReceipts.map(r => ({
    uri: api.receipts.fileUrl(r),
    headers: authHeaders(),
  }));

  return (
    <Screen
      scroll
      refreshing={receiptsQuery.isRefetching}
      onRefresh={() => receiptsQuery.refetch()}
    >
      <View
        style={{
          alignItems: 'center',
          flexDirection: 'row',
          gap: theme.spacing.md,
          marginBottom: theme.spacing.md,
        }}
      >
        <IconButton
          accessibilityLabel="Go back"
          icon={ArrowLeft}
          onPress={() => navigation.goBack()}
          variant="surface"
        />
        <View style={{ flex: 1 }}>
          <AppText variant="title">Receipts</AppText>
          <AppText variant="small" color={theme.colors.textMuted}>
            {receipts.length} stored privately
          </AppText>
        </View>
      </View>

      <View
        style={{
          flexDirection: 'row',
          gap: theme.spacing.xs,
          marginBottom: theme.spacing.md,
        }}
      >
        <Button
          icon={Camera}
          label="Scan new"
          size="sm"
          loading={scanMutation.isPending}
          onPress={() => scanMutation.mutate('camera')}
          style={{ flex: 1 }}
        />
        <Button
          icon={ImageIcon}
          label="From gallery"
          size="sm"
          variant="outline"
          loading={scanMutation.isPending}
          onPress={() => scanMutation.mutate('gallery')}
          style={{ flex: 1 }}
        />
      </View>

      <View
        style={{
          flexDirection: 'row',
          gap: theme.spacing.xs,
          marginBottom: theme.spacing.lg,
        }}
      >
        <Chip
          label="All receipts"
          selected={filter === 'all'}
          onPress={() => setFilter('all')}
        />
        <Chip
          label="Unattached"
          selected={filter === 'unattached'}
          onPress={() => setFilter('unattached')}
        />
      </View>

      {receiptsQuery.isPending ? (
        <LoadingView message="Loading receipts..." />
      ) : receiptsQuery.isError ? (
        <ErrorState
          error={receiptsQuery.error}
          onRetry={() => receiptsQuery.refetch()}
        />
      ) : receipts.length === 0 ? (
        <EmptyState
          icon={ScanText}
          title="No receipts yet"
          description="Scan or upload a bill to keep a visual copy and extract totals automatically."
          actionLabel="Scan receipt"
          onAction={() => scanMutation.mutate('camera')}
        />
      ) : (
        <View style={{ gap: theme.spacing.md }}>
          {receipts.map(receipt => {
            const imgIdx = imageReceipts.findIndex(r => r.id === receipt.id);
            const isImg = imgIdx !== -1;
            return (
              <Card key={receipt.id} style={{ gap: theme.spacing.sm }}>
                <Pressable
                  onPress={() => {
                    if (isImg) {
                      setViewerIndex(imgIdx);
                    }
                  }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: theme.spacing.md,
                  }}
                >
                  {isImg ? (
                    <Image
                      source={{
                        uri: api.receipts.fileUrl(receipt),
                        headers: authHeaders(),
                      }}
                      style={{
                        borderRadius: theme.radii.sm,
                        height: 64,
                        width: 64,
                      }}
                    />
                  ) : (
                    <View
                      style={{
                        alignItems: 'center',
                        backgroundColor: theme.colors.primarySoft,
                        borderRadius: theme.radii.sm,
                        height: 64,
                        justifyContent: 'center',
                        width: 64,
                      }}
                    >
                      <FileText color={theme.colors.primary} size={26} />
                    </View>
                  )}
                  <View style={{ flex: 1, gap: 4 }}>
                    <AppText variant="bodyStrong" numberOfLines={1}>
                      {receipt.original_name}
                    </AppText>
                    <AppText variant="caption" color={theme.colors.textMuted}>
                      {formatDisplayDate(receipt.created_at)} ·{' '}
                      {Math.max(1, Math.round(receipt.size_bytes / 1024))} KB
                    </AppText>
                    <Badge
                      label={receipt.expense_id ? 'Linked to expense' : 'Unattached'}
                      tone={receipt.expense_id ? 'success' : 'warning'}
                    />
                  </View>
                  <IconButton
                    accessibilityLabel="Delete receipt"
                    icon={Trash2}
                    color={theme.colors.danger}
                    size={16}
                    variant="plain"
                    onPress={() => deleteReceipt(receipt)}
                  />
                </Pressable>
                <View style={{ flexDirection: 'row', gap: theme.spacing.xs }}>
                  {receipt.expense_id ? (
                    <Button
                      label="Open expense"
                      size="sm"
                      variant="soft"
                      onPress={() =>
                        navigation.navigate('ExpenseDetails', {
                          tripId,
                          expenseId: receipt.expense_id!,
                        })
                      }
                    />
                  ) : (
                    <Button
                      icon={Plus}
                      label="Create expense from receipt"
                      size="sm"
                      variant="soft"
                      onPress={() =>
                        navigation.navigate('ExpenseForm', {
                          tripId,
                          receiptId: receipt.id,
                        })
                      }
                    />
                  )}
                </View>
              </Card>
            );
          })}
        </View>
      )}

      <ImageViewing
        images={viewerImages}
        imageIndex={viewerIndex ?? 0}
        visible={viewerIndex !== null}
        onRequestClose={() => setViewerIndex(null)}
      />
    </Screen>
  );
}
