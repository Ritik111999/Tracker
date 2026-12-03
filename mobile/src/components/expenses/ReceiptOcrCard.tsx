import {
  Camera,
  CheckCircle2,
  Crop,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  RefreshCw,
  ScanText,
  Trash2,
} from 'lucide-react-native';
import React from 'react';
import { Image, Pressable, View } from 'react-native';

import type { LocalFile, OcrScan, ParsedReceipt } from '../../api/types';
import { formatMinor } from '../../lib/money';
import {
  capturePhoto,
  cropExistingImage,
  pickImageFromGallery,
  pickReceiptDocument,
} from '../../lib/media';
import { useTheme } from '../../theme/ThemeProvider';
import {
  AppText,
  Badge,
  Button,
  Card,
  Chip,
  LoadingView,
} from '../ui';

interface ReceiptOcrCardProps {
  currency: string;
  isOnline: boolean;
  files: LocalFile[];
  onAddFile: (file: LocalFile) => void;
  onReplaceFile: (index: number, file: LocalFile) => void;
  onRemoveFile: (index: number) => void;
  ocrScan: OcrScan | null;
  ocrLoading: boolean;
  onRunOcr: (file: LocalFile) => void;
  onRetryOcr: () => void;
  onApplyParsed: (parsed: ParsedReceipt, chosenTotalMinor?: number) => void;
  onError: (message: string) => void;
}

export function ReceiptOcrCard({
  currency,
  isOnline,
  files,
  onAddFile,
  onReplaceFile,
  onRemoveFile,
  ocrScan,
  ocrLoading,
  onRunOcr,
  onRetryOcr,
  onApplyParsed,
  onError,
}: ReceiptOcrCardProps) {
  const theme = useTheme();

  const pickAndAttach = async (mode: 'camera' | 'gallery' | 'doc') => {
    try {
      const file =
        mode === 'camera'
          ? await capturePhoto({ crop: true })
          : mode === 'gallery'
            ? await pickImageFromGallery({ crop: true })
            : await pickReceiptDocument();
      if (!file) {
        return;
      }
      onAddFile(file);
      if (isOnline) {
        onRunOcr(file);
      }
    } catch (error) {
      onError(
        error instanceof Error ? error.message : 'Could not attach receipt.',
      );
    }
  };

  const cropAt = async (index: number) => {
    try {
      const updated = await cropExistingImage(files[index]);
      if (updated) {
        onReplaceFile(index, updated);
        if (isOnline) {
          onRunOcr(updated);
        }
      }
    } catch (error) {
      onError(error instanceof Error ? error.message : 'Could not crop image.');
    }
  };

  const parsed = ocrScan?.parsed ?? null;

  return (
    <Card style={{ gap: theme.spacing.md, marginBottom: theme.spacing.lg }}>
      <View
        style={{
          alignItems: 'center',
          flexDirection: 'row',
          justifyContent: 'space-between',
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <ScanText color={theme.colors.primary} size={18} />
          <AppText variant="subheading">Receipt & OCR scan</AppText>
        </View>
        {ocrScan ? (
          <Badge
            label={ocrScan.status}
            tone={
              ocrScan.status === 'completed'
                ? 'success'
                : ocrScan.status === 'failed'
                  ? 'danger'
                  : 'warning'
            }
          />
        ) : null}
      </View>

      <AppText variant="small" color={theme.colors.textMuted}>
        Receipt images are sent to OCR.space to read totals when online. Offline
        receipts attach and sync later.
      </AppText>

      <View style={{ flexDirection: 'row', gap: theme.spacing.xs }}>
        <Button
          icon={Camera}
          label="Scan"
          size="sm"
          variant="soft"
          onPress={() => pickAndAttach('camera')}
          style={{ flex: 1 }}
        />
        <Button
          icon={ImageIcon}
          label="Gallery"
          size="sm"
          variant="outline"
          onPress={() => pickAndAttach('gallery')}
          style={{ flex: 1 }}
        />
        <Button
          icon={FolderOpen}
          label="PDF/File"
          size="sm"
          variant="outline"
          onPress={() => pickAndAttach('doc')}
          style={{ flex: 1 }}
        />
      </View>

      {files.length > 0 ? (
        <View style={{ gap: theme.spacing.sm }}>
          {files.map((file, idx) => (
            <View
              key={`${file.uri}-${idx}`}
              style={{
                alignItems: 'center',
                backgroundColor: theme.colors.surfaceMuted,
                borderRadius: theme.radii.sm,
                flexDirection: 'row',
                gap: theme.spacing.sm,
                padding: theme.spacing.sm,
              }}
            >
              {file.type.startsWith('image/') ? (
                <Image
                  source={{ uri: file.uri }}
                  style={{
                    borderRadius: 6,
                    height: 44,
                    width: 44,
                  }}
                />
              ) : (
                <View
                  style={{
                    alignItems: 'center',
                    backgroundColor: theme.colors.primarySoft,
                    borderRadius: 6,
                    height: 44,
                    justifyContent: 'center',
                    width: 44,
                  }}
                >
                  <FileText color={theme.colors.primary} size={20} />
                </View>
              )}
              <View style={{ flex: 1 }}>
                <AppText variant="smallStrong" numberOfLines={1}>
                  {file.name}
                </AppText>
                <AppText variant="caption" color={theme.colors.textMuted}>
                  {file.type}
                </AppText>
              </View>
              {file.type.startsWith('image/') ? (
                <Pressable
                  accessibilityLabel="Crop receipt"
                  onPress={() => cropAt(idx)}
                  style={{ padding: 6 }}
                >
                  <Crop color={theme.colors.textMuted} size={18} />
                </Pressable>
              ) : null}
              {isOnline && !ocrLoading ? (
                <Pressable
                  accessibilityLabel="Scan receipt"
                  onPress={() => onRunOcr(file)}
                  style={{ padding: 6 }}
                >
                  <ScanText color={theme.colors.primary} size={18} />
                </Pressable>
              ) : null}
              <Pressable
                accessibilityLabel="Remove receipt"
                onPress={() => onRemoveFile(idx)}
                style={{ padding: 6 }}
              >
                <Trash2 color={theme.colors.danger} size={18} />
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}

      {ocrLoading ? (
        <Card tone="muted">
          <LoadingView message="Scanning receipt with OCR.space..." />
        </Card>
      ) : null}

      {ocrScan?.status === 'failed' ? (
        <Card tone="danger" style={{ gap: theme.spacing.sm }}>
          <AppText variant="smallStrong" color={theme.colors.danger}>
            {ocrScan.error_message ||
              'Could not read receipt automatically. Enter the amount manually below.'}
          </AppText>
          <Button
            icon={RefreshCw}
            label="Retry scan"
            size="sm"
            variant="outline"
            onPress={onRetryOcr}
            style={{ alignSelf: 'flex-start' }}
          />
        </Card>
      ) : null}

      {parsed ? (
        <Card tone="success" style={{ gap: theme.spacing.sm }}>
          <View
            style={{
              alignItems: 'center',
              flexDirection: 'row',
              justifyContent: 'space-between',
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <CheckCircle2 color={theme.colors.success} size={16} />
              <AppText variant="smallStrong" color={theme.colors.success}>
                Extracted details
              </AppText>
            </View>
            <Badge
              label={`Parser match ${Math.min(
                100,
                Math.max(
                  0,
                  Math.round(
                    (parsed.confidence?.grand_total ?? 0) <= 1
                      ? (parsed.confidence?.grand_total ?? 0) * 100
                      : (parsed.confidence?.grand_total ?? 0),
                  ),
                ),
              )}%`}
              tone="info"
            />
          </View>

          {parsed.merchant_name || parsed.receipt_date ? (
            <AppText variant="small" color={theme.colors.textMuted}>
              {[
                parsed.merchant_name,
                parsed.receipt_date,
                parsed.invoice_number ? `Inv #${parsed.invoice_number}` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </AppText>
          ) : null}

          {parsed.total_candidates.length > 0 ? (
            <View style={{ gap: 6 }}>
              <AppText variant="caption" color={theme.colors.textMuted}>
                Tap a detected total to apply:
              </AppText>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {parsed.total_candidates.slice(0, 4).map((cand, idx) => (
                  <Chip
                    key={`${cand.line}-${idx}`}
                    label={`${cand.label}: ${formatMinor(
                      cand.amount_minor,
                      parsed.currency || currency,
                    )}`}
                    selected={cand.amount_minor === parsed.grand_total_minor}
                    onPress={() => onApplyParsed(parsed, cand.amount_minor)}
                  />
                ))}
              </View>
            </View>
          ) : null}

          {parsed.warnings.length > 0 ? (
            <AppText variant="caption" color={theme.colors.warning}>
              {parsed.warnings[0]}
            </AppText>
          ) : null}
        </Card>
      ) : null}
    </Card>
  );
}
