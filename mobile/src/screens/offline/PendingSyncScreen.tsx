import {
  CloudOff,
  CloudUpload,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react-native';
import React from 'react';
import { Alert, View } from 'react-native';

import {
  AppText,
  Badge,
  Button,
  Card,
  Divider,
  EmptyState,
  IconButton,
  Screen,
} from '../../components/ui';
import { formatDateTime } from '../../lib/date';
import { formatMinor } from '../../lib/money';
import { useOfflineQueue } from '../../providers/OfflineQueueProvider';
import { useTheme } from '../../theme/ThemeProvider';
import type { AppScreenProps } from '../../navigation/types';

export function PendingSyncScreen({
  navigation,
}: AppScreenProps<'PendingSync'>) {
  const theme = useTheme();
  const {
    pendingItems,
    pendingCount,
    isOnline,
    flushing,
    flush,
    discard,
  } = useOfflineQueue();

  const labelFor = (kind: string) =>
    kind === 'expense'
      ? 'Expense'
      : kind === 'settlement'
        ? 'Settlement'
        : 'Receipt';

  return (
    <Screen scroll>
      <View
        style={{
          alignItems: 'center',
          flexDirection: 'row',
          justifyContent: 'space-between',
          marginBottom: theme.spacing.lg,
        }}
      >
        <View>
          <AppText variant="title">Pending sync</AppText>
          <AppText variant="small" color={theme.colors.textMuted}>
            {pendingCount} {pendingCount === 1 ? 'change' : 'changes'} stored
            safely on this device
          </AppText>
        </View>
        <IconButton
          accessibilityLabel="Close"
          icon={X}
          onPress={() => navigation.goBack()}
          variant="surface"
        />
      </View>

      <Card
        tone={isOnline ? 'primary' : 'muted'}
        style={{ marginBottom: theme.spacing.lg }}
      >
        <View
          style={{
            alignItems: 'center',
            flexDirection: 'row',
            gap: theme.spacing.sm,
          }}
        >
          {isOnline ? (
            <CloudUpload color={theme.colors.primary} size={20} />
          ) : (
            <CloudOff color={theme.colors.textMuted} size={20} />
          )}
          <View style={{ flex: 1 }}>
            <AppText variant="bodyStrong">
              {isOnline ? 'Connected' : 'Waiting for connection'}
            </AppText>
            <AppText variant="small" color={theme.colors.textMuted}>
              {isOnline
                ? 'Pending changes sync automatically.'
                : 'Your changes will upload as soon as you are back online.'}
            </AppText>
          </View>
          <Badge
            label={isOnline ? 'Online' : 'Offline'}
            tone={isOnline ? 'success' : 'warning'}
          />
        </View>
        {pendingCount > 0 ? (
          <Button
            icon={RefreshCw}
            label={flushing ? 'Syncing...' : 'Sync now'}
            onPress={() => {
              flush().catch(() => undefined);
            }}
            loading={flushing}
            disabled={!isOnline}
            style={{ marginTop: theme.spacing.md }}
            fullWidth
          />
        ) : null}
      </Card>

      {pendingItems.length === 0 ? (
        <EmptyState
          icon={CloudUpload}
          title="Everything is synced"
          description="New offline expenses and payments will appear here until they reach the server."
        />
      ) : (
        <Card>
          {pendingItems.map((item, index) => (
            <View key={item.id}>
              {index > 0 ? <Divider /> : null}
              <View
                style={{
                  gap: 4,
                  paddingVertical: theme.spacing.md,
                }}
              >
                <View
                  style={{
                    alignItems: 'center',
                    flexDirection: 'row',
                    gap: theme.spacing.sm,
                  }}
                >
                  <Badge
                    label={labelFor(item.kind)}
                    tone={item.kind === 'expense' ? 'primary' : 'info'}
                  />
                  <AppText
                    variant="bodyStrong"
                    numberOfLines={1}
                    style={{ flex: 1 }}
                  >
                    {item.kind === 'expense'
                      ? item.payload.title
                      : item.kind === 'settlement'
                        ? 'Trip payment'
                        : item.file.name}
                  </AppText>
                  <AppText variant="bodyStrong">
                    {item.kind === 'expense'
                      ? formatMinor(
                          item.payload.amount_minor,
                          item.payload.currency ?? 'INR',
                        )
                      : item.kind === 'settlement'
                        ? formatMinor(
                            item.payload.amount_minor,
                            item.payload.currency ?? 'INR',
                          )
                        : ''}
                  </AppText>
                </View>
                <View
                  style={{
                    alignItems: 'center',
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                  }}
                >
                  <AppText variant="caption" color={theme.colors.textSubtle}>
                    Queued {formatDateTime(item.createdAt)}
                    {item.attempts > 0
                      ? ` · ${item.attempts} attempt${item.attempts === 1 ? '' : 's'}`
                      : ''}
                  </AppText>
                  <IconButton
                    accessibilityLabel="Discard pending change"
                    color={theme.colors.danger}
                    icon={Trash2}
                    onPress={() => {
                      Alert.alert(
                        'Discard change?',
                        'This offline change will be deleted permanently.',
                        [
                          { text: 'Keep', style: 'cancel' },
                          {
                            text: 'Discard',
                            style: 'destructive',
                            onPress: () => {
                              discard(item.id).catch(() => undefined);
                            },
                          },
                        ],
                      );
                    }}
                  />
                </View>
                {item.lastError ? (
                  <AppText variant="caption" color={theme.colors.danger}>
                    {item.lastError}
                  </AppText>
                ) : null}
              </View>
            </View>
          ))}
        </Card>
      )}
    </Screen>
  );
}
