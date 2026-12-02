import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CalendarDays, MapPin, TicketCheck } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';

import { api } from '../../api/endpoints';
import { queryKeys } from '../../api/queryKeys';
import {
  AppText,
  Badge,
  Button,
  Card,
  ErrorState,
  IconButton,
  Input,
  LoadingView,
  Screen,
} from '../../components/ui';
import { formatDateRange } from '../../lib/date';
import { errorMessage } from '../../lib/format';
import { useToast } from '../../providers/ToastProvider';
import { useTrips } from '../../providers/TripProvider';
import { useTheme } from '../../theme/ThemeProvider';
import type { AppScreenProps } from '../../navigation/types';

function extractTokenOrCode(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/[?&]token=([^&\s]+)/i);
  if (match?.[1]) {
    return decodeURIComponent(match[1]);
  }
  return trimmed;
}

export function JoinTripScreen({
  navigation,
  route,
}: AppScreenProps<'JoinTrip'>) {
  const theme = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { selectTrip, refresh } = useTrips();

  const initial = route.params?.token ?? '';
  const [input, setInput] = useState(initial);
  const [lookupKey, setLookupKey] = useState(extractTokenOrCode(initial));

  const cleaned = useMemo(() => extractTokenOrCode(input), [input]);

  const previewQuery = useQuery({
    queryKey: ['invitation-preview', lookupKey],
    queryFn: () => api.invitations.preview(lookupKey),
    enabled: lookupKey.length >= 4,
    retry: false,
  });

  const acceptMutation = useMutation({
    mutationFn: () => {
      const value = extractTokenOrCode(input || lookupKey);
      if (!value) {
        throw new Error('Enter an invite code or paste an invitation link.');
      }
      const isCode = /^[A-Za-z0-9]{6,12}$/.test(value);
      return api.invitations.accept(
        isCode ? { code: value.toUpperCase() } : { token: value },
      );
    },
    onSuccess: async result => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.trips.all });
      await refresh();
      await selectTrip(result.trip_id);
      toast.show('Joined the trip!', 'success');
      navigation.navigate('MainTabs', { screen: 'Home' });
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
          accessibilityLabel="Go back"
          icon={ArrowLeft}
          onPress={() => navigation.goBack()}
          variant="surface"
        />
        <View style={{ flex: 1 }}>
          <AppText variant="title">Join a trip</AppText>
          <AppText variant="small" color={theme.colors.textMuted}>
            Enter an 8-character code or paste an invite link
          </AppText>
        </View>
      </View>

      <Card style={{ gap: theme.spacing.md, marginBottom: theme.spacing.lg }}>
        <Input
          label="Invite code or link"
          placeholder="ABCD1234 or goasplit://join?token=..."
          value={input}
          onChangeText={setInput}
          autoCapitalize="none"
          autoCorrect={false}
        />
        <Button
          label="Check invitation"
          variant="outline"
          disabled={cleaned.length < 4}
          onPress={() => setLookupKey(cleaned)}
          fullWidth
        />
      </Card>

      {lookupKey.length >= 4 ? (
        previewQuery.isPending ? (
          <LoadingView message="Checking invitation..." />
        ) : previewQuery.isError || !previewQuery.data ? (
          <ErrorState
            error={previewQuery.error}
            onRetry={() => previewQuery.refetch()}
          />
        ) : (
          <Card style={{ gap: theme.spacing.md }}>
            <View
              style={{
                alignItems: 'center',
                flexDirection: 'row',
                justifyContent: 'space-between',
              }}
            >
              <Badge
                label={previewQuery.data.valid ? 'Valid invite' : 'Expired'}
                tone={previewQuery.data.valid ? 'success' : 'danger'}
              />
              <Badge label={`Role: ${previewQuery.data.role}`} tone="info" />
            </View>

            <View style={{ gap: 4 }}>
              <AppText variant="heading">
                {previewQuery.data.trip.name}
              </AppText>
              <View
                style={{
                  alignItems: 'center',
                  flexDirection: 'row',
                  gap: 6,
                }}
              >
                <MapPin color={theme.colors.textMuted} size={15} />
                <AppText variant="small" color={theme.colors.textMuted}>
                  {previewQuery.data.trip.destination}
                </AppText>
              </View>
              <View
                style={{
                  alignItems: 'center',
                  flexDirection: 'row',
                  gap: 6,
                }}
              >
                <CalendarDays color={theme.colors.textMuted} size={15} />
                <AppText variant="small" color={theme.colors.textMuted}>
                  {formatDateRange(
                    previewQuery.data.trip.start_date,
                    previewQuery.data.trip.end_date,
                  )}{' '}
                  · {previewQuery.data.trip.currency}
                </AppText>
              </View>
            </View>

            {previewQuery.data.inviter.name ? (
              <AppText variant="small" color={theme.colors.textMuted}>
                Invited by {previewQuery.data.inviter.name} ·{' '}
                {previewQuery.data.uses_left} uses remaining
              </AppText>
            ) : null}

            {previewQuery.data.requires_email ? (
              <AppText variant="small" color={theme.colors.warning}>
                Restricted to {previewQuery.data.requires_email}
              </AppText>
            ) : null}

            <Button
              icon={TicketCheck}
              label="Join trip"
              disabled={!previewQuery.data.valid}
              loading={acceptMutation.isPending}
              onPress={() => acceptMutation.mutate()}
              size="lg"
              fullWidth
            />
          </Card>
        )
      ) : null}
    </Screen>
  );
}
