import { useNavigation } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import {
  Bell,
  CloudUpload,
  KeyRound,
  LogOut,
  MapPinned,
  Moon,
  Pencil,
  Settings,
  Smartphone,
  Sun,
  TicketCheck,
  UsersRound,
} from 'lucide-react-native';
import React from 'react';
import { Alert, View } from 'react-native';

import { api } from '../../api/endpoints';
import { queryKeys } from '../../api/queryKeys';
import { APP_NAME } from '../../config';
import {
  AppText,
  Avatar,
  Badge,
  Button,
  Card,
  Divider,
  ListRow,
  Screen,
  SectionHeader,
  SegmentedControl,
} from '../../components/ui';
import { useAuth } from '../../providers/AuthProvider';
import { useOfflineQueue } from '../../providers/OfflineQueueProvider';
import { useTrips } from '../../providers/TripProvider';
import { useTheme } from '../../theme/ThemeProvider';
import type { TabScreenNavigationProp } from '../../navigation/types';

const THEME_OPTIONS = [
  { value: 'system' as const, label: 'System', icon: Smartphone },
  { value: 'light' as const, label: 'Light', icon: Sun },
  { value: 'dark' as const, label: 'Dark', icon: Moon },
];

export function ProfileScreen() {
  const theme = useTheme();
  const navigation = useNavigation<TabScreenNavigationProp<'Profile'>>();
  const { user, logout, logoutAll, updateProfile } = useAuth();
  const { activeTrip } = useTrips();
  const { pendingCount } = useOfflineQueue();

  const unreadQuery = useQuery({
    queryKey: queryKeys.unreadNotifications,
    queryFn: () => api.notifications.unreadCount(),
  });
  const unreadCount = unreadQuery.data?.unread_count ?? 0;

  const confirmLogout = () => {
    Alert.alert(
      'Sign out?',
      'Your cached trip data will be removed from this device.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign out',
          style: 'destructive',
          onPress: () => {
            logout().catch(() => undefined);
          },
        },
      ],
    );
  };

  const confirmLogoutAll = () => {
    Alert.alert(
      'Sign out everywhere?',
      'Every device signed into your account will be logged out.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign out everywhere',
          style: 'destructive',
          onPress: () => {
            logoutAll().catch(() => undefined);
          },
        },
      ],
    );
  };

  return (
    <Screen scroll topInset bottomInset={false}>
      <View
        style={{
          alignItems: 'center',
          flexDirection: 'row',
          justifyContent: 'space-between',
          marginBottom: theme.spacing.lg,
        }}
      >
        <AppText variant="title">Profile</AppText>
        <Button
          icon={Pencil}
          label="Edit"
          size="sm"
          variant="soft"
          onPress={() => navigation.navigate('ProfileEdit')}
        />
      </View>

      <Card
        onPress={() => navigation.navigate('ProfileEdit')}
        style={{ marginBottom: theme.spacing.xl }}
      >
        <View
          style={{
            alignItems: 'center',
            flexDirection: 'row',
            gap: theme.spacing.md,
          }}
        >
          <Avatar name={user?.name} size={56} uri={user?.avatar_url} />
          <View style={{ flex: 1, gap: 3 }}>
            <AppText variant="subheading" numberOfLines={1}>
              {user?.name}
            </AppText>
            <AppText
              variant="small"
              color={theme.colors.textMuted}
              numberOfLines={1}
            >
              {user?.email}
            </AppText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {user?.preferred_currency ? (
                <Badge
                  label={`${user.preferred_currency} · ${user.timezone ?? ''}`}
                  tone="info"
                />
              ) : null}
              {user?.upi_id ? (
                <Badge label={`UPI: ${user.upi_id}`} tone="success" />
              ) : null}
            </View>
          </View>
        </View>
      </Card>

      <SectionHeader title="Your trip" />
      <Card style={{ marginBottom: theme.spacing.xl }}>
        {activeTrip ? (
          <ListRow
            leading={
              <View
                style={{
                  alignItems: 'center',
                  backgroundColor: theme.colors.primarySoft,
                  borderRadius: theme.radii.sm,
                  height: 38,
                  justifyContent: 'center',
                  width: 38,
                }}
              >
                <MapPinned color={theme.colors.primary} size={19} />
              </View>
            }
            onPress={() => navigation.navigate('TripPicker')}
            subtitle={`${activeTrip.destination} · ${activeTrip.currency}`}
            title={activeTrip.name}
          />
        ) : (
          <ListRow
            leading={
              <View
                style={{
                  alignItems: 'center',
                  backgroundColor: theme.colors.primarySoft,
                  borderRadius: theme.radii.sm,
                  height: 38,
                  justifyContent: 'center',
                  width: 38,
                }}
              >
                <MapPinned color={theme.colors.primary} size={19} />
              </View>
            }
            onPress={() => navigation.navigate('CreateTrip')}
            subtitle="Start planning your next adventure"
            title="Create a trip"
          />
        )}
        <Divider verticalSpace={theme.spacing.sm} />
        <ListRow
          leading={
            <View
              style={{
                alignItems: 'center',
                backgroundColor: theme.colors.secondarySoft,
                borderRadius: theme.radii.sm,
                height: 38,
                justifyContent: 'center',
                width: 38,
              }}
            >
              <TicketCheck color={theme.colors.secondary} size={19} />
            </View>
          }
          onPress={() => navigation.navigate('JoinTrip')}
          subtitle="Use an invite code or link"
          title="Join a trip"
        />
        {activeTrip ? (
          <>
            <Divider verticalSpace={theme.spacing.sm} />
            <ListRow
              leading={
                <View
                  style={{
                    alignItems: 'center',
                    backgroundColor: theme.colors.infoSoft,
                    borderRadius: theme.radii.sm,
                    height: 38,
                    justifyContent: 'center',
                    width: 38,
                  }}
                >
                  <UsersRound color={theme.colors.info} size={19} />
                </View>
              }
              onPress={() =>
                navigation.navigate('TripMembers', {
                  tripId: activeTrip.id,
                })
              }
              subtitle="People splitting & invitations"
              title="Trip members"
            />
            <Divider verticalSpace={theme.spacing.sm} />
            <ListRow
              leading={
                <View
                  style={{
                    alignItems: 'center',
                    backgroundColor: theme.colors.surfaceMuted,
                    borderRadius: theme.radii.sm,
                    height: 38,
                    justifyContent: 'center',
                    width: 38,
                  }}
                >
                  <Settings color={theme.colors.text} size={19} />
                </View>
              }
              onPress={() =>
                navigation.navigate('TripSettings', {
                  tripId: activeTrip.id,
                })
              }
              subtitle="Budgets, fund, reports, categories & lifecycle"
              title="Trip hub & settings"
            />
          </>
        ) : null}
      </Card>

      <SectionHeader title="Notifications & Sync" />
      <Card style={{ marginBottom: theme.spacing.xl }}>
        <ListRow
          leading={
            <View
              style={{
                alignItems: 'center',
                backgroundColor: theme.colors.primarySoft,
                borderRadius: theme.radii.sm,
                height: 38,
                justifyContent: 'center',
                width: 38,
              }}
            >
              <Bell color={theme.colors.primary} size={19} />
            </View>
          }
          onPress={() => navigation.navigate('Notifications')}
          subtitle={
            unreadCount > 0 ? `${unreadCount} unread updates` : 'All caught up'
          }
          title="Notifications"
        />
        <Divider verticalSpace={theme.spacing.sm} />
        <ListRow
          leading={
            <View
              style={{
                alignItems: 'center',
                backgroundColor:
                  pendingCount > 0
                    ? theme.colors.warningSoft
                    : theme.colors.surfaceMuted,
                borderRadius: theme.radii.sm,
                height: 38,
                justifyContent: 'center',
                width: 38,
              }}
            >
              <CloudUpload
                color={
                  pendingCount > 0
                    ? theme.colors.warning
                    : theme.colors.textMuted
                }
                size={19}
              />
            </View>
          }
          onPress={() => navigation.navigate('PendingSync')}
          subtitle={
            pendingCount > 0
              ? `${pendingCount} waiting to sync`
              : 'Everything synced'
          }
          title="Offline sync queue"
        />
      </Card>

      <SectionHeader title="Appearance" />
      <Card style={{ marginBottom: theme.spacing.xl }}>
        <SegmentedControl
          onChange={mode => {
            theme.setMode(mode);
            updateProfile({ theme: mode }).catch(() => undefined);
          }}
          options={THEME_OPTIONS}
          value={theme.mode}
        />
      </Card>

      <SectionHeader title="Account" />
      <Card style={{ marginBottom: theme.spacing.xl }}>
        <ListRow
          leading={<KeyRound color={theme.colors.textMuted} size={19} />}
          onPress={() => navigation.navigate('ChangePassword')}
          title="Change password"
        />
        <Divider verticalSpace={theme.spacing.sm} />
        <ListRow
          leading={<LogOut color={theme.colors.danger} size={19} />}
          onPress={confirmLogout}
          showChevron={false}
          title="Sign out"
          destructive
        />
        <Divider verticalSpace={theme.spacing.sm} />
        <ListRow
          leading={<LogOut color={theme.colors.textMuted} size={19} />}
          onPress={confirmLogoutAll}
          showChevron={false}
          subtitle="Log out every device"
          title="Sign out everywhere"
        />
      </Card>

      <View
        style={{ alignItems: 'center', gap: 4, paddingBottom: theme.spacing.lg }}
      >
        <AppText variant="caption" color={theme.colors.textSubtle}>
          {APP_NAME} · v0.0.1
        </AppText>
        <AppText variant="caption" color={theme.colors.textSubtle}>
          Every rupee accounted for.
        </AppText>
      </View>
    </Screen>
  );
}
