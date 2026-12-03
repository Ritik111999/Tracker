import Clipboard from '@react-native-clipboard/clipboard';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ChevronRight,
  Copy,
  Link2,
  Mail,
  MessageCircle,
  Pencil,
  Phone,
  QrCode,
  Share2,
  Trash2,
  UserPlus,
  UserRoundPlus,
  UsersRound,
  X,
} from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Alert, Linking, Pressable, Share, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { api } from '../../api/endpoints';
import { queryKeys } from '../../api/queryKeys';
import type { CreatedInvitation, Role, TripMember } from '../../api/types';
import {
  AppText,
  Avatar,
  Badge,
  BottomSheet,
  Button,
  Card,
  Divider,
  EmptyState,
  ErrorState,
  IconButton,
  Input,
  LoadingView,
  Screen,
  SectionHeader,
  SegmentedControl,
  SelectField,
  type SelectOption,
} from '../../components/ui';
import { formatDisplayDate } from '../../lib/date';
import { errorMessage } from '../../lib/format';
import { openMemberDialer } from '../../lib/phone';
import { useAuth } from '../../providers/AuthProvider';
import { useToast } from '../../providers/ToastProvider';
import { useTrips } from '../../providers/TripProvider';
import { useTheme } from '../../theme/ThemeProvider';
import type { AppScreenProps } from '../../navigation/types';

const ROLE_OPTIONS = [
  { value: 'member' as const, label: 'Member' },
  { value: 'admin' as const, label: 'Admin' },
];

export function TripMembersScreen({
  navigation,
  route,
}: AppScreenProps<'TripMembers'>) {
  const theme = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { tripId } = route.params;
  const { trips } = useTrips();
  const trip = trips.find(item => item.id === tripId);

  const membersQuery = useQuery({
    queryKey: queryKeys.members(tripId),
    queryFn: () => api.members.list(tripId),
  });

  const members = useMemo(() => membersQuery.data ?? [], [membersQuery.data]);
  const myMember = members.find(m => m.user_id === user?.id);
  const canManage =
    (myMember?.role === 'owner' || myMember?.role === 'admin') &&
    !trip?.is_read_only;
  const isOwner = myMember?.role === 'owner';

  const invitationsQuery = useQuery({
    queryKey: queryKeys.invitations(tripId),
    queryFn: () => api.invitations.list(tripId),
    enabled: canManage,
  });

  // Invite modal state
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteRole, setInviteRole] = useState<'member' | 'admin'>('member');
  const [inviteEmail, setInviteEmail] = useState('');
  const [claimMemberId, setClaimMemberId] = useState<number>(0);
  const [createdInvite, setCreatedInvite] =
    useState<CreatedInvitation | null>(null);

  // Add guest member modal state
  const [guestOpen, setGuestOpen] = useState(false);
  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [guestMobile, setGuestMobile] = useState('');
  const [guestRole, setGuestRole] = useState<'member' | 'admin'>('member');

  // Edit member modal state
  const [editingMember, setEditingMember] = useState<TripMember | null>(null);
  const [editName, setEditName] = useState('');
  const [editMobile, setEditMobile] = useState('');
  const [editRole, setEditRole] = useState<'member' | 'admin'>('member');

  const placeholders = useMemo(
    () => members.filter(m => m.is_placeholder && !m.user_id),
    [members],
  );

  const claimOptions: SelectOption<number>[] = [
    { value: 0, label: 'New member (anyone with invite)' },
    ...placeholders.map(p => ({
      value: p.id,
      label: `Claim guest: ${p.display_name}`,
      description: p.email ?? 'Links existing expenses & balances',
    })),
  ];

  const createInviteMutation = useMutation({
    mutationFn: () =>
      api.invitations.create(tripId, {
        role: inviteRole,
        invited_email: inviteEmail.trim() || null,
        member_id: claimMemberId > 0 ? claimMemberId : null,
        expires_in_days: 7,
        max_uses: claimMemberId > 0 || inviteEmail.trim() ? 1 : 10,
      }),
    onSuccess: invitation => {
      setCreatedInvite(invitation);
      queryClient.invalidateQueries({ queryKey: queryKeys.invitations(tripId) });
      toast.show('Invitation created', 'success');
    },
    onError: error => toast.show(errorMessage(error), 'error'),
  });

  const revokeInviteMutation = useMutation({
    mutationFn: (invitationId: number) =>
      api.invitations.revoke(tripId, invitationId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.invitations(tripId) });
      toast.show('Invitation revoked', 'success');
    },
    onError: error => toast.show(errorMessage(error), 'error'),
  });

  const addGuestMutation = useMutation({
    mutationFn: () => {
      if (guestName.trim().length < 2) {
        throw new Error('Enter a display name');
      }
      return api.members.create(tripId, {
        display_name: guestName.trim(),
        email: guestEmail.trim() || null,
        mobile: guestMobile.trim() || null,
        role: guestRole,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.members(tripId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard(tripId) });
      setGuestOpen(false);
      setGuestName('');
      setGuestEmail('');
      setGuestMobile('');
      setGuestRole('member');
      toast.show('Guest member added', 'success');
    },
    onError: error => toast.show(errorMessage(error), 'error'),
  });

  const updateMemberMutation = useMutation({
    mutationFn: async () => {
      if (!editingMember) {
        return;
      }
      await api.members.update(tripId, editingMember.id, {
        display_name: editName.trim(),
        mobile: editMobile.trim() || null,
        role: editingMember.role === 'owner' ? undefined : editRole,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.members(tripId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.balances(tripId) });
      setEditingMember(null);
      toast.show('Member updated', 'success');
    },
    onError: error => toast.show(errorMessage(error), 'error'),
  });

  const removeMember = (member: TripMember) => {
    Alert.alert(
      `Remove ${member.display_name}?`,
      'If this member already participates in expenses or settlements, they will be marked inactive to preserve financial records.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            api.members
              .remove(tripId, member.id)
              .then(() => {
                queryClient.invalidateQueries({
                  queryKey: queryKeys.members(tripId),
                });
                queryClient.invalidateQueries({
                  queryKey: queryKeys.balances(tripId),
                });
                setEditingMember(null);
                toast.show('Member updated', 'success');
              })
              .catch(err => toast.show(errorMessage(err), 'error'));
          },
        },
      ],
    );
  };

  const inviteShareText = (invite: CreatedInvitation) => {
    const tripTitle = trip?.name ?? 'our trip';
    return `Join "${tripTitle}" on Tracker!\n\nCode: ${invite.code}\nLink: ${invite.invite_url}`;
  };

  const shareNative = async (invite: CreatedInvitation) => {
    try {
      await Share.share({
        message: inviteShareText(invite),
        title: `Join ${trip?.name ?? 'Tracker'}`,
      });
    } catch {
      // cancelled
    }
  };

  const shareWhatsApp = async (invite: CreatedInvitation) => {
    const url = `whatsapp://send?text=${encodeURIComponent(inviteShareText(invite))}`;
    try {
      await Linking.openURL(url);
    } catch {
      toast.show('WhatsApp is not installed on this device.', 'info');
    }
  };

  const shareEmail = async (invite: CreatedInvitation) => {
    const subject = encodeURIComponent(
      `Join ${trip?.name ?? 'our trip'} on Tracker`,
    );
    const body = encodeURIComponent(inviteShareText(invite));
    const to = invite.invited_email ? encodeURIComponent(invite.invited_email) : '';
    const url = `mailto:${to}?subject=${subject}&body=${body}`;
    try {
      await Linking.openURL(url);
    } catch {
      toast.show('No email app available.', 'info');
    }
  };

  const activeInvitations = useMemo(
    () => (invitationsQuery.data ?? []).filter(inv => inv.is_usable),
    [invitationsQuery.data],
  );

  return (
    <Screen
      scroll
      refreshing={membersQuery.isRefetching}
      onRefresh={() => {
        membersQuery.refetch().catch(() => undefined);
        if (canManage) {
          invitationsQuery.refetch().catch(() => undefined);
        }
      }}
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
        <View style={{ flex: 1 }}>
          <AppText variant="title">Members</AppText>
          <AppText variant="small" color={theme.colors.textMuted}>
            {trip?.name ?? 'Trip members'}
          </AppText>
        </View>
        <Badge label={`${members.length} people`} tone="info" />
      </View>

      {canManage ? (
        <View
          style={{
            flexDirection: 'row',
            gap: theme.spacing.sm,
            marginBottom: theme.spacing.lg,
          }}
        >
          <Button
            icon={UserRoundPlus}
            label="Invite friend"
            onPress={() => {
              setCreatedInvite(null);
              setInviteOpen(true);
            }}
            style={{ flex: 1 }}
          />
          <Button
            icon={UserPlus}
            label="Add guest"
            variant="outline"
            onPress={() => setGuestOpen(true)}
            style={{ flex: 1 }}
          />
        </View>
      ) : null}

      {membersQuery.isPending ? (
        <LoadingView message="Loading members..." />
      ) : membersQuery.isError ? (
        <ErrorState
          error={membersQuery.error}
          onRetry={() => membersQuery.refetch()}
        />
      ) : members.length === 0 ? (
        <EmptyState
          icon={UsersRound}
          title="No members yet"
          description="Invite the people you are travelling with to start splitting."
        />
      ) : (
        <Card style={{ marginBottom: theme.spacing.xl }}>
          {members.map((member, index) => {
            const memberMobile = member.mobile ?? member.user?.mobile ?? null;
            const isMe = user?.id != null && member.user_id === user.id;
            const canEditThis =
              canManage &&
              member.role !== 'owner' &&
              (isOwner || member.role === 'member');
            const subtitle =
              [member.email, memberMobile].filter(Boolean).join(' · ') ||
              'Guest · tap for balance';
            return (
              <View key={member.id}>
                {index > 0 ? <Divider /> : null}
                <Pressable
                  accessibilityRole="button"
                  onPress={() =>
                    navigation.navigate('MemberDetails', {
                      tripId,
                      memberId: member.id,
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
                  <Avatar
                    name={member.display_name}
                    size={40}
                    uri={member.avatar_url}
                  />
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText variant="bodyStrong" numberOfLines={1}>
                      {member.display_name}
                    </AppText>
                    <AppText
                      variant="caption"
                      color={theme.colors.textMuted}
                      numberOfLines={1}
                    >
                      {subtitle}
                    </AppText>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    <View style={{ flexDirection: 'row', gap: 4 }}>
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
                  {!isMe && memberMobile ? (
                    <IconButton
                      accessibilityLabel={`Call ${member.display_name}`}
                      icon={Phone}
                      size={16}
                      variant="soft"
                      onPress={() =>
                        openMemberDialer(
                          member.display_name,
                          memberMobile,
                          msg => toast.show(msg, 'error'),
                        )
                      }
                    />
                  ) : null}
                  {canEditThis ? (
                    <IconButton
                      accessibilityLabel={`Manage ${member.display_name}`}
                      icon={Pencil}
                      size={16}
                      variant="plain"
                      onPress={() => {
                        setEditingMember(member);
                        setEditName(member.display_name);
                        setEditMobile(memberMobile ?? '');
                        setEditRole(
                          member.role === 'admin' ? 'admin' : 'member',
                        );
                      }}
                    />
                  ) : (
                    <ChevronRight color={theme.colors.textSubtle} size={18} />
                  )}
                </Pressable>
              </View>
            );
          })}
        </Card>
      )}

      {canManage && activeInvitations.length > 0 ? (
        <>
          <SectionHeader
            title="Active invitations"
            subtitle={`${activeInvitations.length} shareable codes`}
          />
          <Card style={{ gap: theme.spacing.sm, marginBottom: theme.spacing.xl }}>
            {activeInvitations.map((inv, index) => (
              <View key={inv.id}>
                {index > 0 ? <Divider /> : null}
                <View
                  style={{
                    alignItems: 'center',
                    flexDirection: 'row',
                    gap: theme.spacing.sm,
                    paddingVertical: theme.spacing.xs,
                  }}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <View
                      style={{
                        alignItems: 'center',
                        flexDirection: 'row',
                        gap: theme.spacing.xs,
                      }}
                    >
                      <AppText variant="bodyStrong">{inv.code}</AppText>
                      <Badge label={inv.role} tone="info" />
                      {inv.member ? (
                        <Badge
                          label={`Claims ${inv.member.display_name}`}
                          tone="warning"
                        />
                      ) : null}
                    </View>
                    <AppText variant="caption" color={theme.colors.textMuted}>
                      {inv.uses_left} uses left · expires{' '}
                      {formatDisplayDate(inv.expires_at)}
                    </AppText>
                  </View>
                  <IconButton
                    accessibilityLabel="Copy code"
                    icon={Copy}
                    size={16}
                    variant="soft"
                    onPress={() => {
                      Clipboard.setString(inv.code);
                      toast.show(`Copied code ${inv.code}`, 'success');
                    }}
                  />
                  <IconButton
                    accessibilityLabel="Revoke invitation"
                    color={theme.colors.danger}
                    icon={Trash2}
                    size={16}
                    variant="plain"
                    onPress={() => revokeInviteMutation.mutate(inv.id)}
                  />
                </View>
              </View>
            ))}
          </Card>
        </>
      ) : null}

      {/* Invite Friend BottomSheet */}
      <BottomSheet
        visible={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title={createdInvite ? 'Share invitation' : 'Invite to trip'}
      >
        {!createdInvite ? (
          <View style={{ gap: theme.spacing.md }}>
            <View style={{ gap: 6 }}>
              <AppText variant="smallStrong">Role</AppText>
              <SegmentedControl
                options={ROLE_OPTIONS}
                value={inviteRole}
                onChange={value => setInviteRole(value)}
              />
            </View>
            <Input
              label="Restrict to email (optional)"
              placeholder="friend@example.com"
              value={inviteEmail}
              onChangeText={setInviteEmail}
              keyboardType="email-address"
              autoCapitalize="none"
            />
            {placeholders.length > 0 ? (
              <SelectField
                label="Link to guest member (optional)"
                options={claimOptions}
                value={claimMemberId}
                onChange={setClaimMemberId}
                sheetTitle="Claim existing guest"
              />
            ) : null}
            <Button
              icon={QrCode}
              label="Generate invite link & QR"
              loading={createInviteMutation.isPending}
              onPress={() => createInviteMutation.mutate()}
              fullWidth
            />
          </View>
        ) : (
          <View style={{ alignItems: 'center', gap: theme.spacing.md }}>
            <View
              style={{
                backgroundColor: '#FFFFFF',
                borderRadius: theme.radii.md,
                padding: theme.spacing.md,
              }}
            >
              <QRCode value={createdInvite.invite_url} size={170} />
            </View>
            <Card tone="muted" style={{ width: '100%', alignItems: 'center' }}>
              <AppText variant="caption" color={theme.colors.textMuted}>
                JOIN CODE
              </AppText>
              <AppText
                variant="title"
                color={theme.colors.primary}
                style={{ letterSpacing: 3, marginTop: 2 }}
              >
                {createdInvite.code}
              </AppText>
            </Card>
            <View
              style={{
                flexDirection: 'row',
                gap: theme.spacing.sm,
                width: '100%',
              }}
            >
              <Button
                icon={Copy}
                label="Copy code"
                variant="outline"
                onPress={() => {
                  Clipboard.setString(createdInvite.code);
                  toast.show('Join code copied', 'success');
                }}
                style={{ flex: 1 }}
              />
              <Button
                icon={Link2}
                label="Copy link"
                variant="outline"
                onPress={() => {
                  Clipboard.setString(createdInvite.invite_url);
                  toast.show('Invite link copied', 'success');
                }}
                style={{ flex: 1 }}
              />
            </View>
            <View
              style={{
                flexDirection: 'row',
                gap: theme.spacing.sm,
                width: '100%',
              }}
            >
              <Button
                icon={MessageCircle}
                label="WhatsApp"
                variant="soft"
                onPress={() => shareWhatsApp(createdInvite)}
                style={{ flex: 1 }}
              />
              <Button
                icon={Mail}
                label="Email"
                variant="soft"
                onPress={() => shareEmail(createdInvite)}
                style={{ flex: 1 }}
              />
              <Button
                icon={Share2}
                label="Share"
                onPress={() => shareNative(createdInvite)}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        )}
      </BottomSheet>

      {/* Add Guest Member BottomSheet */}
      <BottomSheet
        visible={guestOpen}
        onClose={() => setGuestOpen(false)}
        title="Add guest member"
      >
        <View style={{ gap: theme.spacing.md }}>
          <AppText variant="small" color={theme.colors.textMuted}>
            Add a friend who has not signed up yet. They can claim their balance
            later using an invite link.
          </AppText>
          <Input
            label="Name"
            placeholder="Rohan"
            required
            value={guestName}
            onChangeText={setGuestName}
          />
          <Input
            label="Email (optional)"
            placeholder="rohan@example.com"
            value={guestEmail}
            onChangeText={setGuestEmail}
            keyboardType="email-address"
            autoCapitalize="none"
          />
          <Input
            label="Phone number (optional)"
            placeholder="+91 98765 43210"
            value={guestMobile}
            onChangeText={setGuestMobile}
            keyboardType="phone-pad"
          />
          <SegmentedControl
            options={ROLE_OPTIONS}
            value={guestRole}
            onChange={setGuestRole}
          />
          <Button
            label="Add guest"
            loading={addGuestMutation.isPending}
            onPress={() => addGuestMutation.mutate()}
            fullWidth
          />
        </View>
      </BottomSheet>

      {/* Edit Member BottomSheet */}
      <BottomSheet
        visible={editingMember !== null}
        onClose={() => setEditingMember(null)}
        title={`Manage ${editingMember?.display_name ?? 'member'}`}
      >
        <View style={{ gap: theme.spacing.md }}>
          <Input
            label="Display name"
            value={editName}
            onChangeText={setEditName}
            required
          />
          <Input
            label="Phone number (optional)"
            placeholder="+91 98765 43210"
            value={editMobile}
            onChangeText={setEditMobile}
            keyboardType="phone-pad"
          />
          <View style={{ gap: 6 }}>
            <AppText variant="smallStrong">Role</AppText>
            <SegmentedControl
              options={ROLE_OPTIONS}
              value={editRole}
              onChange={(val: Exclude<Role, 'owner'>) => setEditRole(val)}
            />
          </View>
          <Button
            label="Save changes"
            loading={updateMemberMutation.isPending}
            onPress={() => updateMemberMutation.mutate()}
            fullWidth
          />
          {editingMember ? (
            <Button
              icon={X}
              label={
                editingMember.status === 'inactive'
                  ? 'Reactivate member'
                  : 'Remove / deactivate member'
              }
              variant="danger"
              onPress={() => {
                if (editingMember.status === 'inactive') {
                  api.members
                    .update(tripId, editingMember.id, { status: 'active' })
                    .then(() => {
                      queryClient.invalidateQueries({
                        queryKey: queryKeys.members(tripId),
                      });
                      setEditingMember(null);
                      toast.show('Member reactivated', 'success');
                    })
                    .catch(err => toast.show(errorMessage(err), 'error'));
                } else {
                  removeMember(editingMember);
                }
              }}
              fullWidth
            />
          ) : null}
        </View>
      </BottomSheet>
    </Screen>
  );
}
