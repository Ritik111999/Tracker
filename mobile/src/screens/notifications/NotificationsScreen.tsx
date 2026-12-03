import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Bell, CheckCheck, Trash2 } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';

import { api } from '../../api/endpoints';
import { queryKeys } from '../../api/queryKeys';
import {
  AppText,
  Badge,
  Button,
  Chip,
  EmptyState,
  ErrorState,
  IconButton,
  LoadingView,
  Screen,
} from '../../components/ui';
import { formatDisplayDate } from '../../lib/date';
import { errorMessage } from '../../lib/format';
import { useToast } from '../../providers/ToastProvider';
import { useTheme } from '../../theme/ThemeProvider';
import type { AppScreenProps } from '../../navigation/types';

export function NotificationsScreen({
  navigation,
}: AppScreenProps<'Notifications'>) {
  const theme = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [unreadOnly, setUnreadOnly] = useState(false);

  const query = useQuery({
    queryKey: queryKeys.notifications({ unread: unreadOnly || undefined }),
    queryFn: () =>
      api.notifications.list({ unread: unreadOnly || undefined, per_page: 50 }),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
    queryClient.invalidateQueries({ queryKey: queryKeys.unreadNotifications });
  };

  const markAllMutation = useMutation({
    mutationFn: () => api.notifications.markAllRead(),
    onSuccess: () => {
      invalidate();
      toast.show('All marked read', 'success');
    },
    onError: err => toast.show(errorMessage(err), 'error'),
  });

  const notifications = query.data?.notifications ?? [];

  return (
    <Screen
      scroll
      refreshing={query.isRefetching}
      onRefresh={() => query.refetch()}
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
          <AppText variant="title">Notifications</AppText>
          <AppText variant="small" color={theme.colors.textMuted}>
            {query.data?.meta.unread_count ?? 0} unread
          </AppText>
        </View>
        {(query.data?.meta.unread_count ?? 0) > 0 ? (
          <Button
            icon={CheckCheck}
            label="Mark all"
            size="sm"
            variant="soft"
            loading={markAllMutation.isPending}
            onPress={() => markAllMutation.mutate()}
          />
        ) : null}
      </View>

      <View
        style={{
          flexDirection: 'row',
          gap: theme.spacing.xs,
          marginBottom: theme.spacing.lg,
        }}
      >
        <Chip
          label="All"
          selected={!unreadOnly}
          onPress={() => setUnreadOnly(false)}
        />
        <Chip
          label="Unread only"
          selected={unreadOnly}
          onPress={() => setUnreadOnly(true)}
        />
      </View>

      {query.isPending ? (
        <LoadingView message="Loading notifications..." />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      ) : notifications.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="All caught up"
          description="You will see expense updates, settlement confirmations and budget alerts here."
        />
      ) : (
        <View style={{ gap: theme.spacing.sm }}>
          {notifications.map(n => {
            const isUnread = !n.read_at;
            return (
              <Pressable
                key={n.id}
                onPress={() => {
                  if (isUnread) {
                    api.notifications
                      .markRead(n.id)
                      .then(() => invalidate())
                      .catch(() => undefined);
                  }
                }}
                style={{
                  backgroundColor: isUnread
                    ? theme.colors.primarySoft
                    : theme.colors.surface,
                  borderColor: theme.colors.border,
                  borderRadius: theme.radii.md,
                  borderWidth: 1,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: theme.spacing.sm,
                  padding: theme.spacing.md,
                }}
              >
                <View style={{ flex: 1, gap: 4 }}>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    <AppText variant="bodyStrong" style={{ flex: 1 }}>
                      {n.title ?? n.type}
                    </AppText>
                    {isUnread ? <Badge label="New" tone="primary" /> : null}
                  </View>
                  {n.body ? (
                    <AppText variant="small" color={theme.colors.textMuted}>
                      {n.body}
                    </AppText>
                  ) : null}
                  <AppText variant="caption" color={theme.colors.textSubtle}>
                    {formatDisplayDate(n.created_at)}
                  </AppText>
                </View>
                <IconButton
                  accessibilityLabel="Delete notification"
                  icon={Trash2}
                  size={16}
                  variant="plain"
                  onPress={() => {
                    api.notifications
                      .remove(n.id)
                      .then(() => invalidate())
                      .catch(err => toast.show(errorMessage(err), 'error'));
                  }}
                />
              </Pressable>
            );
          })}
        </View>
      )}
    </Screen>
  );
}
