import React, {useMemo, useState} from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import Clipboard from '@react-native-clipboard/clipboard';
import QRCode from 'react-native-qrcode-svg';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Copy,
  Mail,
  Plus,
  Shield,
  UserPlus,
  Users,
  X,
} from 'lucide-react-native';
import {BalanceApi, TripApi} from '../../api';
import {errorMessage} from '../../api/client';
import {Invitation, TripMember} from '../../api/types';
import {AppStackParamList} from '../../navigation/types';
import {useTrip} from '../../store/TripContext';
import {useToast} from '../../store/ToastContext';
import {useBalances, useCurrentMember, useMembers} from '../../hooks/queries';
import {useTheme, fonts, radius} from '../../theme';
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  IconButton,
  Input,
  ModalSheet,
  Skeleton,
  Txt,
} from '../../components/ui';
import {FormField, SelectField} from '../../components/forms';
import {formatMoney} from '../../utils/money';
import {roleLabel, statusLabel} from '../../utils/format';
import {formatDate} from '../../utils/dates';

const ROLE_OPTIONS = [
  {value: 'member', label: 'Member'},
  {value: 'admin', label: 'Admin'},
];

export function MembersScreen({navigation}: NativeStackScreenProps<AppStackParamList, 'Members'>) {
  const {trip} = useTrip();
  const {colors} = useTheme();
  const {showToast} = useToast();
  const queryClient = useQueryClient();
  const membersQuery = useMembers();
  const balances = useBalances();
  const me = useCurrentMember();
  const currency = trip?.currency ?? 'INR';
  const isAdmin = me?.role === 'owner' || me?.role === 'admin';
  const canInvite = isAdmin && !trip?.is_read_only;
  const [addOpen, setAddOpen] = useState(false);
  const [addName, setAddName] = useState('');
  const [addEmail, setAddEmail] = useState('');
  const [addRole, setAddRole] = useState<'member' | 'admin'>('member');
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [editMember, setEditMember] = useState<TripMember | null>(null);
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState<'member' | 'admin'>('member');
  const [editStatus, setEditStatus] = useState<'active' | 'inactive'>('active');

  const members = membersQuery.data ?? [];
  const balanceMap = useMemo(() => {
    const map = new Map<number, number>();
    balances.data?.balances.members.forEach(row => map.set(row.member_id, row.net_minor));
    return map;
  }, [balances.data]);

  const invalidate = () => {
    queryClient.invalidateQueries({queryKey: ['members', trip?.id]});
    queryClient.invalidateQueries({queryKey: ['balances', trip?.id]});
    queryClient.invalidateQueries({queryKey: ['dashboard', trip?.id]});
  };

  const addMember = async () => {
    if (!addName.trim()) {
      showToast('Enter a display name', 'error');
      return;
    }
    setSaving(true);
    try {
      await TripApi.addPlaceholder(trip?.id as number, {
        display_name: addName.trim(),
        email: addEmail.trim() || undefined,
        role: addRole,
      });
      setAddOpen(false);
      setAddName('');
      setAddEmail('');
      invalidate();
      showToast('Member added');
    } catch (error) {
      showToast(errorMessage(error), 'error');
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (member: TripMember) => {
    setEditMember(member);
    setEditName(member.display_name);
    setEditRole(member.role === 'admin' ? 'admin' : 'member');
    setEditStatus(member.status === 'inactive' ? 'inactive' : 'active');
  };

  const saveEdit = async () => {
    if (!editMember) {
      return;
    }
    setSaving(true);
    try {
      await TripApi.updateMember(trip?.id as number, editMember.id, {
        display_name: editName.trim(),
        role: editRole,
        status: editStatus,
      });
      setEditMember(null);
      invalidate();
      showToast('Member updated');
    } catch (error) {
      showToast(errorMessage(error), 'error');
    } finally {
      setSaving(false);
    }
  };

  const removeMember = (member: TripMember) => {
    Alert.alert(
      'Remove member?',
      `${member.display_name} will lose access. Their past expenses and shares are preserved.`,
      [
        {text: 'Cancel', style: 'cancel'},
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            try {
              await TripApi.removeMember(trip?.id as number, member.id);
              invalidate();
              showToast('Member removed');
            } catch (error) {
              showToast(errorMessage(error), 'error');
            }
          },
        },
      ],
    );
  };

  return (
    <SafeAreaView style={{flex: 1, backgroundColor: colors.bg}} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <IconButton onPress={() => navigation.goBack()}>
          <ArrowLeft size={20} color={colors.text} />
        </IconButton>
        <View style={{flex: 1, marginLeft: 8}}>
          <Txt variant="h2">The crew</Txt>
          <Txt variant="caption" color={colors.muted}>{members.length} members on this trip</Txt>
        </View>
        {canInvite ? (
          <IconButton onPress={() => navigation.navigate('InviteMembers')} style={{backgroundColor: colors.primary}}>
            <UserPlus size={18} color="#FFFFFF" />
          </IconButton>
        ) : null}
      </View>

      <ScrollView
        contentContainerStyle={{padding: 16, paddingBottom: 40}}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await Promise.all([membersQuery.refetch(), balances.refetch()]);
              setRefreshing(false);
            }}
            tintColor={colors.primary}
          />
        }>
        {membersQuery.isLoading ? (
          <Skeleton height={70} />
        ) : (
          members.map(member => {
            const net = balanceMap.get(member.id) ?? 0;
            return (
              <Pressable
                key={member.id}
                onPress={() => navigation.navigate('MemberDetail', {memberId: member.id})}
                style={({pressed}) => [styles.memberRow, {backgroundColor: '#FFFFFF', opacity: pressed ? 0.8 : 1}]}>
                <Avatar name={member.display_name} url={member.avatar_url} size={44} />
                <View style={{flex: 1, marginLeft: 12}}>
                  <View style={{flexDirection: 'row', alignItems: 'center', gap: 6}}>
                    <Txt variant="body" style={{fontFamily: fonts.medium}}>{member.display_name}</Txt>
                    {member.role !== 'member' ? <Badge label={roleLabel(member.role)} tone={member.role === 'owner' ? 'primary' : 'neutral'} /> : null}
                    {member.status === 'inactive' ? <Badge label="Inactive" tone="neutral" /> : null}
                    {member.is_placeholder ? <Badge label="Placeholder" tone="warning" /> : null}
                    {member.user_id === me?.user_id ? <Badge label="You" tone="success" /> : null}
                  </View>
                  <Txt variant="caption" color={colors.muted} style={{marginTop: 3}}>
                    {member.email ?? (member.is_placeholder ? 'Added by an admin' : 'Trip member')}
                  </Txt>
                </View>
                <View style={{alignItems: 'flex-end'}}>
                  <Txt variant="caption" color={colors.muted}>
                    {net > 0 ? 'gets back' : net < 0 ? 'owes' : 'settled'}
                  </Txt>
                  {net !== 0 ? (
                    <Txt variant="small" color={net > 0 ? colors.success : colors.danger} style={{fontFamily: fonts.medium, marginTop: 2}}>
                      {formatMoney(Math.abs(net), currency)}
                    </Txt>
                  ) : null}
                </View>
                <ChevronRight size={16} color={colors.muted} style={{marginLeft: 6}} />
              </Pressable>
            );
          })
        )}

        {isAdmin ? (
          <View style={{flexDirection: 'row', gap: 10, marginTop: 16}}>
            <Button title="Add member" variant="soft" icon={Plus} onPress={() => setAddOpen(true)} style={{flex: 1}} />
            <Button title="Invite link" icon={UserPlus} onPress={() => navigation.navigate('InviteMembers')} style={{flex: 1}} />
          </View>
        ) : null}

        <Card style={{marginTop: 16, backgroundColor: colors.surfaceAlt}}>
          <Txt variant="small" color={colors.textSoft} style={{lineHeight: 19}}>
            Placeholder members are people without the app yet. You can record their expenses and settle up later — their share stays on the ledger.
          </Txt>
        </Card>
      </ScrollView>

      <ModalSheet visible={addOpen} onClose={() => setAddOpen(false)} title="Add a member">
        <FormField label="Display name">
          <Input value={addName} onChangeText={setAddName} placeholder="Kabir" />
        </FormField>
        <FormField label="Email (optional)">
          <Input value={addEmail} onChangeText={setAddEmail} keyboardType="email-address" autoCapitalize="none" placeholder="kabir@example.com" />
        </FormField>
        <FormField label="Role">
          <SelectField options={ROLE_OPTIONS} value={addRole} onChange={value => setAddRole(value as 'member' | 'admin')} />
        </FormField>
        <Button title="Add member" onPress={addMember} loading={saving} style={{marginTop: 15}} />
      </ModalSheet>

      <ModalSheet visible={!!editMember} onClose={() => setEditMember(null)} title="Edit member">
        <FormField label="Display name">
          <Input value={editName} onChangeText={setEditName} />
        </FormField>
        <FormField label="Role">
          <SelectField options={ROLE_OPTIONS} value={editRole} onChange={value => setEditRole(value as 'member' | 'admin')} />
        </FormField>
        <FormField label="Status">
          <SelectField
            options={[
              {value: 'active', label: 'Active'},
              {value: 'inactive', label: 'Inactive'},
            ]}
            value={editStatus}
            onChange={value => setEditStatus(value as 'active' | 'inactive')}
          />
        </FormField>
        <Button title="Save changes" onPress={saveEdit} loading={saving} style={{marginTop: 15}} />
        {editMember && me?.role === 'owner' && editMember.role !== 'owner' ? (
          <Button
            title="Remove from trip"
            variant="ghost"
            onPress={() => {
              if (editMember) {
                setEditMember(null);
                removeMember(editMember);
              }
            }}
            style={{marginTop: 8}}
          />
        ) : null}
      </ModalSheet>
    </SafeAreaView>
  );
}

export function MemberDetailScreen({navigation, route}: NativeStackScreenProps<AppStackParamList, 'MemberDetail'>) {
  const {trip} = useTrip();
  const {colors} = useTheme();
  const currency = trip?.currency ?? 'INR';
  const detailQuery = useQuery({
    queryKey: ['memberDetail', trip?.id, route.params.memberId],
    queryFn: () => BalanceApi.member(trip?.id as number, route.params.memberId),
    enabled: !!trip?.id,
  });

  const data = detailQuery.data;

  if (!data) {
    return (
      <SafeAreaView style={{flex: 1, backgroundColor: colors.bg}} edges={['top', 'bottom']}>
        <View style={{padding: 16}}><Skeleton height={160} /></View>
      </SafeAreaView>
    );
  }

  const stats = data.stats;
  const net = stats?.net_minor ?? 0;

  return (
    <SafeAreaView style={{flex: 1, backgroundColor: colors.bg}} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <IconButton onPress={() => navigation.goBack()}>
          <ArrowLeft size={20} color={colors.text} />
        </IconButton>
      </View>
      <ScrollView contentContainerStyle={{padding: 16, paddingBottom: 40}}>
        <View style={{alignItems: 'center'}}>
          <Avatar name={data.member.display_name} url={data.member.avatar_url} size={76} />
          <Txt variant="h1" style={{marginTop: 12}}>{data.member.display_name}</Txt>
          <View style={{flexDirection: 'row', gap: 6, marginTop: 6}}>
            <Badge label={roleLabel(data.member.role)} tone={data.member.role === 'owner' ? 'primary' : 'neutral'} />
            {data.member.is_placeholder ? <Badge label="Placeholder" tone="warning" /> : null}
            <Badge label={statusLabel(data.member.status)} tone={data.member.status === 'active' ? 'success' : 'neutral'} />
          </View>
        </View>

        <Card style={{marginTop: 18, alignItems: 'center', backgroundColor: colors.primarySoft}}>
          <Txt variant="caption" color={colors.muted}>{net >= 0 ? 'Gets back' : 'Owes the group'}</Txt>
          <Txt variant="h1" color={net >= 0 ? colors.success : colors.danger} style={{marginTop: 4}}>
            {formatMoney(Math.abs(net), currency)}
          </Txt>
        </Card>

        <View style={{flexDirection: 'row', gap: 10, marginTop: 12}}>
          <Card style={{flex: 1}}>
            <Txt variant="caption" color={colors.muted}>Paid</Txt>
            <Txt variant="h3" style={{marginTop: 4}}>{formatMoney(stats?.paid_minor ?? 0, currency)}</Txt>
          </Card>
          <Card style={{flex: 1}}>
            <Txt variant="caption" color={colors.muted}>Share of spend</Txt>
            <Txt variant="h3" style={{marginTop: 4}}>{formatMoney(stats?.total_consumption_minor ?? 0, currency)}</Txt>
          </Card>
        </View>

        <Txt variant="h3" style={{marginTop: 22, marginBottom: 8}}>Participation</Txt>
        {data.participation.length === 0 ? (
          <Card><Txt variant="caption" color={colors.muted}>No shared expenses yet.</Txt></Card>
        ) : (
          data.participation.slice(0, 20).map(row => (
            <Pressable
              key={`${row.expense_id}-${row.role}`}
              onPress={() => navigation.navigate('ExpenseDetail', {expenseId: row.expense_id})}
              style={styles.activityRow}>
              <View style={{flex: 1}}>
                <Txt variant="small" style={{fontFamily: fonts.medium}}>{row.title}</Txt>
                <Txt variant="caption" color={colors.muted}>
                  {formatDate(row.transaction_date)} · {row.role}
                </Txt>
              </View>
              <View style={{alignItems: 'flex-end'}}>
                <Txt variant="small">{formatMoney(row.base_amount_minor, currency)}</Txt>
                <Txt variant="caption" color={colors.muted}>share {formatMoney(row.my_share_minor ?? 0, currency)}</Txt>
              </View>
            </Pressable>
          ))
        )}

        <Txt variant="h3" style={{marginTop: 22, marginBottom: 8}}>Settlements</Txt>
        {data.settlements.length === 0 ? (
          <Card><Txt variant="caption" color={colors.muted}>No settlements recorded yet.</Txt></Card>
        ) : (
          data.settlements.map(row => (
            <Card key={row.id} style={{marginBottom: 8}}>
              <View style={{flexDirection: 'row', justifyContent: 'space-between'}}>
                <Txt variant="small">
                  {row.from_member_id === data.member.id ? 'Sent' : 'Received'} · {formatDate(row.payment_date)}
                </Txt>
                <Txt variant="small" style={{fontFamily: fonts.medium}}>{formatMoney(row.amount_minor, currency)}</Txt>
              </View>
            </Card>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

export function InviteMembersScreen({navigation}: NativeStackScreenProps<AppStackParamList, 'InviteMembers'>) {
  const {trip} = useTrip();
  const {colors} = useTheme();
  const {showToast} = useToast();
  const queryClient = useQueryClient();
  const [role, setRole] = useState<'member' | 'admin'>('member');
  const [email, setEmail] = useState('');
  const [maxUses, setMaxUses] = useState('5');
  const [expires, setExpires] = useState('7');
  const [creating, setCreating] = useState(false);
  const [invitation, setInvitation] = useState<Invitation | null>(null);

  const invitesQuery = useQuery({
    queryKey: ['invitations', trip?.id],
    queryFn: () => TripApi.invitations(trip?.id as number),
    enabled: !!trip?.id,
  });

  const create = async () => {
    setCreating(true);
    try {
      const created = await TripApi.createInvitation(trip?.id as number, {
        role,
        invited_email: email.trim() || undefined,
        max_uses: Number(maxUses) || 1,
        expires_in_days: Number(expires) || 7,
      });
      setInvitation(created);
      invitesQuery.refetch();
      showToast('Invite ready to share');
    } catch (error) {
      showToast(errorMessage(error), 'error');
    } finally {
      setCreating(false);
    }
  };

  const shareInvite = async (invite: Invitation) => {
    if (!invite.token) {
      return;
    }
    const url = `goasplit://join?token=${invite.token}`;
    await Share.share({
      message: `Join "${trip?.name}" on GoaSplit — ${trip?.destination}.\n${url}\nOr use code: ${invite.code}`,
    });
  };

  const copy = (text: string) => {
    Clipboard.setString(text);
    showToast('Copied');
  };

  const revoke = (invite: Invitation) => {
    Alert.alert('Revoke invite?', 'Anyone with this code will no longer be able to join.', [
      {text: 'Cancel', style: 'cancel'},
      {
        text: 'Revoke',
        style: 'destructive',
        onPress: async () => {
          try {
            await TripApi.revokeInvitation(trip?.id as number, invite.id);
            invitesQuery.refetch();
            showToast('Invite revoked');
          } catch (error) {
            showToast(errorMessage(error), 'error');
          }
        },
      },
    ]);
  };

  const inviteUrl = invitation?.token ? `goasplit://join?token=${invitation.token}` : '';

  return (
    <SafeAreaView style={{flex: 1, backgroundColor: colors.bg}} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <IconButton onPress={() => navigation.goBack()}>
          <ArrowLeft size={20} color={colors.text} />
        </IconButton>
        <View style={{flex: 1, marginLeft: 8}}>
          <Txt variant="h2">Invite the crew</Txt>
          <Txt variant="caption" color={colors.muted}>Links expire and can be limited</Txt>
        </View>
      </View>

      <ScrollView contentContainerStyle={{padding: 16, paddingBottom: 50}} keyboardShouldPersistTaps="handled">
        {invitation ? (
          <Card style={{alignItems: 'center'}}>
            <Badge label={`${roleLabel(invitation.role)} invite`} tone="success" />
            <Txt variant="h2" style={{marginTop: 12, letterSpacing: 3}}>{invitation.code}</Txt>
            <Txt variant="caption" color={colors.muted} style={{marginTop: 2}}>Share this code or scan the QR</Txt>
            <View style={{backgroundColor: '#FFFFFF', padding: 12, borderRadius: 16, marginTop: 16}}>
              <QRCode value={inviteUrl} size={168} color="#12262A" backgroundColor="#FFFFFF" />
            </View>
            <View style={{flexDirection: 'row', gap: 10, marginTop: 18, alignSelf: 'stretch'}}>
              <Button title="Copy code" variant="soft" icon={Copy} onPress={() => copy(invitation.code)} style={{flex: 1}} />
              <Button title="Share link" icon={Mail} onPress={() => shareInvite(invitation)} style={{flex: 1}} />
            </View>
            <Button title="Create another" variant="ghost" onPress={() => setInvitation(null)} style={{marginTop: 6}} />
          </Card>
        ) : (
          <Card>
            <Txt variant="h3">New invite</Txt>
            <Txt variant="caption" color={colors.muted} style={{marginTop: 4, marginBottom: 10}}>
              The token is shown once — share it immediately.
            </Txt>
            <FormField label="Role">
              <SelectField options={ROLE_OPTIONS} value={role} onChange={value => setRole(value as 'member' | 'admin')} />
            </FormField>
            <FormField label="Restrict to email (optional)">
              <Input value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" placeholder="friend@example.com" />
            </FormField>
            <View style={{flexDirection: 'row', gap: 10}}>
              <View style={{flex: 1}}>
                <FormField label="Max uses">
                  <Input value={maxUses} onChangeText={setMaxUses} keyboardType="number-pad" />
                </FormField>
              </View>
              <View style={{flex: 1}}>
                <FormField label="Expires in (days)">
                  <Input value={expires} onChangeText={setExpires} keyboardType="number-pad" />
                </FormField>
              </View>
            </View>
            <Button title="Generate invite" icon={UserPlus} onPress={create} loading={creating} style={{marginTop: 16}} />
          </Card>
        )}

        <Txt variant="h3" style={{marginTop: 24, marginBottom: 8}}>Active invites</Txt>
        {invitesQuery.isLoading ? (
          <Skeleton height={70} />
        ) : (invitesQuery.data ?? []).length === 0 ? (
          <EmptyState icon={Users} title="No invites yet" description="Generate a link when someone wants to join." compact />
        ) : (
          (invitesQuery.data ?? []).map(invite => (
            <Card key={invite.id} style={{marginBottom: 8}}>
              <View style={{flexDirection: 'row', alignItems: 'center'}}>
                <View style={[styles.inviteIcon, {backgroundColor: colors.primarySoft}]}>
                  <Shield size={16} color={colors.primary} />
                </View>
                <View style={{flex: 1, marginLeft: 10}}>
                  <Txt variant="small" style={{fontFamily: fonts.medium}}>{invite.code} · {roleLabel(invite.role)}</Txt>
                  <Txt variant="caption" color={colors.muted}>
                    {invite.uses_left} of {invite.max_uses} uses · expires {formatDate(invite.expires_at)}
                  </Txt>
                </View>
                <Badge label={invite.is_usable ? 'Active' : 'Expired'} tone={invite.is_usable ? 'success' : 'neutral'} />
                {invite.is_usable ? (
                  <Pressable onPress={() => revoke(invite)} style={{marginLeft: 10}}>
                    <X size={16} color={colors.muted} />
                  </Pressable>
                ) : null}
              </View>
            </Card>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8},
  memberRow: {flexDirection: 'row', alignItems: 'center', borderRadius: radius.lg, padding: 13, marginBottom: 9},
  activityRow: {flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E8DFD1'},
  inviteIcon: {width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center'},
});
