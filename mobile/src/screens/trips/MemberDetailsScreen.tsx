import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowUpRight,
  HandCoins,
  Phone,
  ReceiptText,
} from 'lucide-react-native';
import React from 'react';
import { Pressable, View } from 'react-native';

import { api } from '../../api/endpoints';
import { queryKeys } from '../../api/queryKeys';
import {
  AppText,
  Avatar,
  Badge,
  Button,
  Card,
  Divider,
  EmptyState,
  ErrorState,
  IconButton,
  LoadingView,
  Screen,
  SectionHeader,
} from '../../components/ui';
import { formatDisplayDate } from '../../lib/date';
import { formatMinor } from '../../lib/money';
import { openMemberDialer } from '../../lib/phone';
import { useAuth } from '../../providers/AuthProvider';
import { useToast } from '../../providers/ToastProvider';
import { useTheme } from '../../theme/ThemeProvider';
import type { AppScreenProps } from '../../navigation/types';

export function MemberDetailsScreen({
  navigation,
  route,
}: AppScreenProps<'MemberDetails'>) {
  const theme = useTheme();
  const toast = useToast();
  const { user } = useAuth();
  const { tripId, memberId } = route.params;

  const detailQuery = useQuery({
    queryKey: queryKeys.memberBalance(tripId, memberId),
    queryFn: () => api.balances.member(tripId, memberId),
  });

  if (detailQuery.isPending) {
    return <LoadingView message="Loading member summary..." />;
  }

  if (detailQuery.isError || !detailQuery.data) {
    return (
      <Screen>
        <ErrorState
          error={detailQuery.error}
          onRetry={() => detailQuery.refetch()}
        />
      </Screen>
    );
  }

  const { currency, member, stats, participation, settlements } =
    detailQuery.data;
  const settled = Math.abs(stats.net_minor) < 1;
  const positive = stats.net_minor > 0;
  const isMe = user?.id != null && member.user_id === user.id;

  return (
    <Screen
      scroll
      refreshing={detailQuery.isRefetching}
      onRefresh={() => detailQuery.refetch()}
    >
      <View
        style={{
          alignItems: 'center',
          flexDirection: 'row',
          gap: theme.spacing.md,
          marginBottom: theme.spacing.lg,
        }}
      >
        <IconButton
          accessibilityLabel="Go back"
          icon={ArrowLeft}
          onPress={() => navigation.goBack()}
          variant="surface"
        />
        <Avatar name={member.display_name} size={46} uri={member.avatar_url} />
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="title" numberOfLines={1}>
            {member.display_name}
          </AppText>
          {member.mobile ? (
            <AppText variant="caption" color={theme.colors.textMuted}>
              {member.mobile}
            </AppText>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <Badge
              label={member.role}
              tone={member.role === 'owner' ? 'primary' : 'neutral'}
            />
            {member.is_placeholder ? (
              <Badge label="Guest" tone="warning" />
            ) : null}
            {member.status === 'inactive' ? (
              <Badge label="Inactive" tone="danger" />
            ) : null}
          </View>
        </View>
        {!isMe && member.mobile ? (
          <IconButton
            accessibilityLabel={`Call ${member.display_name}`}
            icon={Phone}
            size={18}
            variant="soft"
            onPress={() =>
              openMemberDialer(member.display_name, member.mobile, msg =>
                toast.show(msg, 'error'),
              )
            }
          />
        ) : null}
      </View>

      <Card
        tone={settled ? 'default' : positive ? 'success' : 'danger'}
        style={{ marginBottom: theme.spacing.lg }}
      >
        <AppText variant="caption" color={theme.colors.textMuted}>
          OUTSTANDING BALANCE
        </AppText>
        <AppText
          variant="display"
          color={
            settled
              ? theme.colors.text
              : positive
                ? theme.colors.success
                : theme.colors.danger
          }
          style={{ marginTop: 4 }}
        >
          {formatMinor(Math.abs(stats.net_minor), currency)}
        </AppText>
        <AppText variant="small" color={theme.colors.textMuted}>
          {settled
            ? 'All settled up'
            : positive
              ? 'Should receive back from the group'
              : 'Owes to the group'}
        </AppText>

        {!settled ? (
          <Button
            icon={HandCoins}
            label={positive ? 'Record payment to them' : 'Settle up now'}
            size="sm"
            variant="soft"
            onPress={() =>
              navigation.navigate('SettleUp', {
                tripId,
                fromMemberId: positive ? undefined : member.id,
                toMemberId: positive ? member.id : undefined,
                amountMinor: Math.abs(stats.net_minor),
              })
            }
            style={{ marginTop: theme.spacing.md, alignSelf: 'flex-start' }}
          />
        ) : null}
      </Card>

      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: theme.spacing.sm,
          marginBottom: theme.spacing.xl,
        }}
      >
        {[
          { label: 'Total paid', value: stats.paid_minor },
          { label: 'Expense share', value: stats.total_consumption_minor },
          { label: 'Paid out', value: stats.settlements_sent_minor },
          { label: 'Received', value: stats.settlements_received_minor },
        ].map(item => (
          <Card key={item.label} style={{ width: '48.5%', gap: 2 }}>
            <AppText variant="caption" color={theme.colors.textMuted}>
              {item.label}
            </AppText>
            <AppText variant="subheading">
              {formatMinor(item.value, currency)}
            </AppText>
          </Card>
        ))}
      </View>

      <SectionHeader
        title="Participation history"
        subtitle={`${participation.length} recent expenses`}
      />
      <Card style={{ marginBottom: theme.spacing.xl }}>
        {participation.length === 0 ? (
          <EmptyState
            compact
            icon={ReceiptText}
            title="No expenses yet"
            description="Expenses this member pays for or splits appear here."
          />
        ) : (
          participation.map((entry, index) => (
            <View key={entry.expense_id}>
              {index > 0 ? <Divider /> : null}
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  navigation.navigate('ExpenseDetails', {
                    tripId,
                    expenseId: entry.expense_id,
                  })
                }
                style={({ pressed }) => [
                  {
                    alignItems: 'center',
                    flexDirection: 'row',
                    gap: theme.spacing.md,
                    opacity: pressed ? 0.75 : 1,
                    paddingVertical: theme.spacing.sm,
                  },
                ]}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="bodyStrong" numberOfLines={1}>
                    {entry.title}
                  </AppText>
                  <AppText variant="caption" color={theme.colors.textMuted}>
                    {formatDisplayDate(entry.transaction_date)} ·{' '}
                    {entry.role === 'both'
                      ? 'Paid & shared'
                      : entry.role === 'payer'
                        ? 'Paid'
                        : 'Shared'}
                  </AppText>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 2 }}>
                  {entry.paid_minor > 0 ? (
                    <AppText variant="smallStrong" color={theme.colors.success}>
                      Paid {formatMinor(entry.paid_minor, currency)}
                    </AppText>
                  ) : null}
                  {entry.my_share_minor !== null ? (
                    <AppText variant="caption" color={theme.colors.textMuted}>
                      Share {formatMinor(entry.my_share_minor, currency)}
                    </AppText>
                  ) : null}
                </View>
                <ArrowUpRight color={theme.colors.textSubtle} size={16} />
              </Pressable>
            </View>
          ))
        )}
      </Card>

      {settlements.length > 0 ? (
        <>
          <SectionHeader title="Settlements" />
          <Card style={{ marginBottom: theme.spacing.xl }}>
            {settlements.map((s, index) => (
              <View key={s.id}>
                {index > 0 ? <Divider /> : null}
                <View
                  style={{
                    alignItems: 'center',
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    paddingVertical: theme.spacing.sm,
                  }}
                >
                  <View style={{ gap: 2 }}>
                    <AppText variant="bodyStrong">
                      {s.from_member_id === member.id ? 'Sent' : 'Received'}{' '}
                      {formatMinor(s.amount_minor, s.currency)}
                    </AppText>
                    <AppText variant="caption" color={theme.colors.textMuted}>
                      {formatDisplayDate(s.payment_date)}
                    </AppText>
                  </View>
                  <Badge
                    label={s.status}
                    tone={
                      s.status === 'confirmed'
                        ? 'success'
                        : s.status === 'pending'
                          ? 'warning'
                          : 'neutral'
                    }
                  />
                </View>
              </View>
            ))}
          </Card>
        </>
      ) : null}
    </Screen>
  );
}
