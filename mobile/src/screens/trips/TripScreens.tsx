import React, {useEffect, useMemo, useState} from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useNavigation, useRoute} from '@react-navigation/native';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ArrowRight,
  Calendar,
  ChevronRight,
  Compass,
  LogOut,
  MapPin,
  Plus,
  Search,
  Ticket,
  Users,
  Waves,
} from 'lucide-react-native';
import {TripApi} from '../../api';
import {absoluteUrl, errorMessage} from '../../api/client';
import {Trip, TripMember} from '../../api/types';
import {TripStackParamList} from '../../navigation/types';
import {useAuth} from '../../store/AuthContext';
import {useTrip} from '../../store/TripContext';
import {useToast} from '../../store/ToastContext';
import {fonts, radius, useTheme} from '../../theme';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  IconButton,
  Input,
  SectionHeader,
  Skeleton,
  Txt,
} from '../../components/ui';
import {AmountField, DateField, FormField, SelectField} from '../../components/forms';
import {formatDateRange, countdownLabel, todayISO, daysBetween} from '../../utils/dates';
import {roleLabel, statusLabel, generateUuid} from '../../utils/format';
import {formatMoney} from '../../utils/money';

const PENDING_INVITE_KEY = 'goasplit.pendingInvite';

function TripCard({trip, onPress}: {trip: Trip; onPress: () => void}) {
  const {colors} = useTheme();
  const cover = trip.cover_image_url ? absoluteUrl(trip.cover_image_url) : null;
  const isArchived = !!trip.archived_at;
  const memberInitials = (trip.members ?? []).slice(0, 4);

  return (
    <Pressable onPress={onPress} style={({pressed}) => [styles.tripCard, pressed && {opacity: 0.92}]}>
      <View style={styles.tripCover}>
        {cover ? (
          <Image source={{uri: cover}} style={StyleSheet.absoluteFill} />
        ) : (
          <LinearGradient
            colors={['#0B3B38', '#0F766E', '#0EA5A4']}
            start={{x: 0, y: 0}}
            end={{x: 1, y: 1}}
            style={StyleSheet.absoluteFill}>
            <View style={styles.coverOrbOne} />
            <View style={styles.coverOrbTwo} />
            <View style={styles.coverTopRow}>
              <View style={styles.statusPill}>
                <Text style={styles.statusPillText}>{statusLabel(trip.effective_status ?? trip.status)}</Text>
              </View>
              {isArchived ? (
                <View style={[styles.statusPill, {backgroundColor: '#00000055'}]}>
                  <Text style={styles.statusPillText}>Archived</Text>
                </View>
              ) : null}
            </View>
            <View style={styles.coverBottom}>
              <Text style={styles.coverDestination}>{trip.destination.split(',')[0]}</Text>
              <View style={styles.coverDateRow}>
                <Calendar size={12} color="#D6F5EF" />
                <Text style={styles.coverDate}>{formatDateRange(trip.start_date, trip.end_date)}</Text>
              </View>
            </View>
          </LinearGradient>
        )}
        {cover ? (
          <View style={styles.coverTopRow}>
            <View style={styles.statusPill}>
              <Text style={styles.statusPillText}>{statusLabel(trip.effective_status ?? trip.status)}</Text>
            </View>
          </View>
        ) : null}
      </View>
      <View style={styles.tripBody}>
        <View style={{flex: 1}}>
          <Txt variant="h3" numberOfLines={1}>{trip.name}</Txt>
          <View style={{flexDirection: 'row', alignItems: 'center', marginTop: 4}}>
            <MapPin size={12} color={colors.muted} />
            <Txt variant="caption" color={colors.muted} style={{marginLeft: 3}} numberOfLines={1}>
              {trip.destination}
            </Txt>
          </View>
          <View style={styles.tripMeta}>
            <Badge label={roleLabel(trip.my_role)} tone={trip.my_role === 'owner' ? 'primary' : 'neutral'} />
            <Txt variant="caption" color={colors.muted}>
              {trip.members_count ?? trip.members?.length ?? 0} members · {trip.expenses_count ?? 0} expenses
            </Txt>
          </View>
        </View>
        <View style={{alignItems: 'flex-end'}}>
          {memberInitials.length ? (
            <View style={styles.avatarStack}>
              {memberInitials.map((member, index) => (
                <View key={member.id} style={{marginLeft: index === 0 ? 0 : -8}}>
                  <Avatar name={member.display_name} url={member.avatar_url} size={24} />
                </View>
              ))}
            </View>
          ) : null}
          {!isArchived && trip.effective_status !== 'completed' ? (
            <Txt variant="caption" color={colors.primary} style={{marginTop: 6, fontFamily: fonts.medium}}>
              {countdownLabel(trip.start_date, trip.end_date)}
            </Txt>
          ) : null}
          <ChevronRight size={18} color={colors.muted} style={{marginTop: 6}} />
        </View>
      </View>
    </Pressable>
  );
}

export function TripListScreen({navigation}: NativeStackScreenProps<TripStackParamList, 'TripList'>) {
  const {colors} = useTheme();
  const {user, logout} = useAuth();
  const {selectTrip, clearTrip} = useTrip();
  const {showToast} = useToast();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState('active_all');
  const [search, setSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const apiStatus = status === 'active_all' ? undefined : status;
  const tripsQuery = useQuery({
    queryKey: ['trips', {status: apiStatus, q: search}],
    queryFn: () => TripApi.list({status: apiStatus, q: search || undefined, per_page: 50}),
  });

  const trips = tripsQuery.data?.data ?? [];
  const filtered = useMemo(() => {
    if (status === 'upcoming') {
      return trips.filter(trip => trip.effective_status === 'upcoming');
    }
    if (status === 'active') {
      return trips.filter(trip => trip.effective_status === 'active');
    }
    if (status === 'completed') {
      return trips.filter(trip => trip.effective_status === 'completed');
    }
    return trips;
  }, [trips, status]);

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(PENDING_INVITE_KEY).then(token => {
      if (mounted && token) {
        AsyncStorage.removeItem(PENDING_INVITE_KEY);
        navigation.navigate('JoinTrip', {token});
      }
    });
    return () => {
      mounted = false;
    };
  }, [navigation]);

  const openTrip = async (trip: Trip) => {
    try {
      const fresh = await TripApi.show(trip.id);
      await selectTrip(fresh);
    } catch (error) {
      showToast(errorMessage(error), 'error');
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await tripsQuery.refetch();
    setRefreshing(false);
  };

  const signOut = async () => {
    clearTrip();
    await logout();
  };

  const filters = [
    {key: 'active_all', label: 'All trips'},
    {key: 'upcoming', label: 'Upcoming'},
    {key: 'active', label: 'On trip'},
    {key: 'completed', label: 'Past'},
    {key: 'archived', label: 'Archived'},
  ];

  return (
    <SafeAreaView style={{flex: 1, backgroundColor: colors.bg}} edges={['top']}>
      <ScrollView
        contentContainerStyle={{paddingBottom: 120}}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}>
        <View style={styles.listHeader}>
          <View style={{flex: 1}}>
            <Txt variant="caption" color={colors.muted}>Namaste, {user?.name?.split(' ')[0] ?? 'traveller'}</Txt>
            <Txt variant="h1" style={{marginTop: 2}}>Your escapes</Txt>
          </View>
          <IconButton onPress={() => setSearchOpen(value => !value)} style={{marginRight: 8}}>
            <Search size={19} color={colors.text} />
          </IconButton>
          <Pressable onPress={signOut}>
            <Avatar name={user?.name ?? 'You'} url={user?.avatar_url} size={40} />
          </Pressable>
        </View>

        {searchOpen ? (
          <View style={{paddingHorizontal: 16, marginBottom: 10}}>
            <Input
              placeholder="Search trips or destinations"
              value={search}
              onChangeText={setSearch}
              icon={Search}
              autoFocus
            />
          </View>
        ) : null}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {filters.map(filter => (
            <Chip
              key={filter.key}
              label={filter.label}
              selected={status === filter.key}
              onPress={() => setStatus(filter.key)}
            />
          ))}
        </ScrollView>

        <View style={{paddingHorizontal: 16, paddingTop: 8}}>
          {tripsQuery.isLoading ? (
            <>
              <Skeleton height={210} style={{marginBottom: 14}} />
              <Skeleton height={210} />
            </>
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={Waves}
              title={status === 'archived' ? 'No archived trips' : 'No trips yet'}
              description={
                status === 'archived'
                  ? 'Trips you archive will be kept here for the memories.'
                  : 'Create a trip, invite your crew and let GoaSplit handle the awkward money math.'
              }
              action={
                status === 'active_all' ? (
                  <Button title="Create your first trip" onPress={() => navigation.navigate('CreateTrip')} icon={Plus} />
                ) : undefined
              }
            />
          ) : (
            filtered.map(trip => (
              <TripCard key={trip.id} trip={trip} onPress={() => openTrip(trip)} />
            ))
          )}
        </View>
      </ScrollView>

      <View style={styles.tripActions}>
        <Button
          title="Join with code"
          variant="soft"
          icon={Ticket}
          onPress={() => navigation.navigate('JoinTrip')}
          style={{flex: 1, marginRight: 10}}
        />
        <Button
          title="New trip"
          icon={Plus}
          onPress={() => navigation.navigate('CreateTrip')}
          style={{flex: 1}}
        />
      </View>
    </SafeAreaView>
  );
}

const CURRENCIES = [
  {value: 'INR', label: 'INR · Indian Rupee'},
  {value: 'USD', label: 'USD · US Dollar'},
  {value: 'EUR', label: 'EUR · Euro'},
  {value: 'GBP', label: 'GBP · British Pound'},
  {value: 'AED', label: 'AED · UAE Dirham'},
  {value: 'SGD', label: 'SGD · Singapore Dollar'},
  {value: 'THB', label: 'THB · Thai Baht'},
  {value: 'LKR', label: 'LKR · Sri Lankan Rupee'},
];

export function CreateTripScreen({navigation, route}: NativeStackScreenProps<TripStackParamList, 'CreateTrip'>) {
  const {colors} = useTheme();
  const {user} = useAuth();
  const {selectTrip} = useTrip();
  const {showToast} = useToast();
  const queryClient = useQueryClient();
  const editingId = route.params?.tripId;
  const [name, setName] = useState('');
  const [destination, setDestination] = useState('');
  const [description, setDescription] = useState('');
  const [startDate, setStartDate] = useState(todayISO());
  const [endDate, setEndDate] = useState(todayISO());
  const [currency, setCurrency] = useState(user?.preferred_currency ?? 'INR');
  const [plannedBudget, setPlannedBudget] = useState('');
  const [perPerson, setPerPerson] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!editingId) {
      return;
    }
    TripApi.show(editingId).then(trip => {
      setName(trip.name);
      setDestination(trip.destination);
      setDescription(trip.description ?? '');
      setStartDate(trip.start_date);
      setEndDate(trip.end_date);
      setCurrency(trip.currency);
      setPlannedBudget(String((trip.planned_budget_minor ?? 0) / 100));
      setPerPerson(String((trip.per_person_budget_minor ?? 0) / 100));
    });
  }, [editingId]);

  const valid = name.trim().length >= 2 && destination.trim().length >= 2 && startDate <= endDate;

  const save = async () => {
    if (!valid) {
      setError('Add a trip name, destination and a valid date range.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const payload = {
        name: name.trim(),
        destination: destination.trim(),
        description: description.trim() || null,
        start_date: startDate,
        end_date: endDate,
        currency,
        planned_budget_minor: plannedBudget ? Math.round(Number(plannedBudget) * 100) : null,
        per_person_budget_minor: perPerson ? Math.round(Number(perPerson) * 100) : null,
      };
      const trip = editingId
        ? await TripApi.update(editingId, payload)
        : await TripApi.create({...payload, settings: {currency_bind: true}});
      queryClient.invalidateQueries({queryKey: ['trips']});
      if (!editingId) {
        await selectTrip(trip);
        showToast('Trip created. Invite your crew next.');
      } else {
        showToast('Trip updated');
        navigation.goBack();
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const duration = startDate <= endDate ? daysBetween(startDate, endDate) : 0;

  return (
    <SafeAreaView style={{flex: 1, backgroundColor: colors.bg}} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={{padding: 20}} keyboardShouldPersistTaps="handled">
        <Pressable onPress={() => navigation.goBack()} style={{marginBottom: 12}}>
          <Text style={{color: colors.muted, fontSize: 13}}>← Back</Text>
        </Pressable>
        <Txt variant="h1">{editingId ? 'Edit trip' : 'Plan an escape'}</Txt>
        <Txt variant="small" color={colors.muted} style={{marginTop: 4, marginBottom: 22}}>
          Set the basics. You can tune budgets and categories once you are in.
        </Txt>

        {error ? (
          <View style={[styles.error, {backgroundColor: colors.dangerSoft}]}>
            <Txt variant="small" color={colors.danger}>{error}</Txt>
          </View>
        ) : null}

        <FormField label="Trip name">
          <Input placeholder="Goa with the gang" value={name} onChangeText={setName} />
        </FormField>
        <FormField label="Destination">
          <Input placeholder="Anjuna, Goa" value={destination} onChangeText={setDestination} />
        </FormField>
        <FormField label="Description (optional)">
          <Input
            placeholder="Sunrise at Vagator, sundowners at Chapora…"
            value={description}
            onChangeText={setDescription}
            multiline
            style={{minHeight: 80, textAlignVertical: 'top'}}
          />
        </FormField>
        <View style={{flexDirection: 'row', gap: 10}}>
          <View style={{flex: 1}}>
            <DateField label="Starts" value={startDate} onChange={value => {
              setStartDate(value);
              if (endDate < value) {
                setEndDate(value);
              }
            }} />
          </View>
          <View style={{flex: 1}}>
            <DateField label="Ends" value={endDate} minimumDate={startDate} onChange={setEndDate} />
          </View>
        </View>
        {duration > 0 ? (
          <Txt variant="caption" color={colors.muted} style={{marginTop: 8}}>
            {duration + 1} days · {duration} nights
          </Txt>
        ) : null}
        <FormField label="Currency">
          <SelectField options={CURRENCIES} value={currency} onChange={setCurrency} />
        </FormField>
        <View style={{flexDirection: 'row', gap: 10}}>
          <View style={{flex: 1}}>
            <AmountField label="Total budget (optional)" value={plannedBudget} onChange={setPlannedBudget} currency={currency} />
          </View>
          <View style={{flex: 1}}>
            <AmountField label="Per person (optional)" value={perPerson} onChange={setPerPerson} currency={currency} />
          </View>
        </View>

        <Card style={{marginTop: 18, backgroundColor: colors.surfaceAlt}}>
          <View style={{flexDirection: 'row', alignItems: 'center'}}>
            <View style={[styles.tipIcon, {backgroundColor: colors.primarySoft}]}>
              <Compass size={18} color={colors.primary} />
            </View>
            <View style={{flex: 1, marginLeft: 10}}>
              <Txt variant="small" style={{fontFamily: fonts.medium}}>Local-first splitting</Txt>
              <Txt variant="caption" color={colors.muted} style={{marginTop: 2}}>
                Add expenses offline, GoaSplit syncs them when you are back on the grid.
              </Txt>
            </View>
          </View>
        </Card>

        <Button
          title={editingId ? 'Save changes' : 'Create trip'}
          onPress={save}
          loading={saving}
          style={{marginTop: 22}}
          icon={ArrowRight}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

interface InvitePreview {
  valid: boolean;
  trip: {id: number; name: string; destination: string; start_date: string; end_date: string; currency: string};
  inviter: {name?: string};
  role: string;
  expires_at: string;
  uses_left: number;
  requires_email: string | null;
}

export function JoinTripScreen() {
  const {colors} = useTheme();
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const {user} = useAuth();
  const {selectTrip} = useTrip();
  const {showToast} = useToast();
  const queryClient = useQueryClient();
  const [value, setValue] = useState<string>(String(route.params?.token ?? ''));
  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [loading, setLoading] = useState(false);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (route.params?.token) {
      setValue(String(route.params.token));
    }
  }, [route.params?.token]);

  const lookup = async () => {
    const trimmed = value.trim();
    if (!trimmed) {
      setError('Enter an invite link or code.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const payload = trimmed.length <= 16 ? {code: trimmed.toUpperCase()} : {token: trimmed.split('token=').pop() ?? trimmed};
      const result = (await TripApi.previewInvitation(
        'code' in payload && payload.code ? payload.code : String(payload.token),
      )) as unknown as InvitePreview;
      setPreview(result);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const join = async () => {
    if (!user) {
      await AsyncStorage.setItem(PENDING_INVITE_KEY, value.trim());
      showToast('Sign in to join this trip', 'info');
      navigation.navigate('Login');
      return;
    }
    setJoining(true);
    setError(null);
    try {
      const trimmed = value.trim();
      const result = await TripApi.acceptInvitation(trimmed.length <= 16 ? {code: trimmed.toUpperCase()} : {token: trimmed});
      queryClient.invalidateQueries({queryKey: ['trips']});
      const trip = await TripApi.show(result.trip_id);
      await selectTrip(trip);
      showToast(`You joined ${trip.name}`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setJoining(false);
    }
  };

  return (
    <SafeAreaView style={{flex: 1, backgroundColor: colors.bg}} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={{padding: 20}} keyboardShouldPersistTaps="handled">
        <Pressable onPress={() => navigation.goBack()} style={{marginBottom: 14}}>
          <Text style={{color: colors.muted, fontSize: 13}}>← Back</Text>
        </Pressable>
        <View style={[styles.inviteIcon, {backgroundColor: colors.primarySoft}]}>
          <Ticket size={30} color={colors.primary} />
        </View>
        <Txt variant="h1" style={{marginTop: 16}}>Join a trip</Txt>
        <Txt variant="small" color={colors.muted} style={{marginTop: 4, marginBottom: 20}}>
          Paste the invite link or the 8-character code from your group.
        </Txt>

        {error ? (
          <View style={[styles.error, {backgroundColor: colors.dangerSoft}]}>
            <Txt variant="small" color={colors.danger}>{error}</Txt>
          </View>
        ) : null}

        <Input
          label="Invite code or link"
          placeholder="GOA7K2M9 or goasplit://join?token=…"
          value={value}
          onChangeText={text => {
            setValue(text);
            setPreview(null);
          }}
          autoCapitalize="none"
        />
        {!preview ? (
          <Button title="Find trip" onPress={lookup} loading={loading} style={{marginTop: 16}} />
        ) : (
          <Card style={{marginTop: 18}}>
            <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
              <Badge label={preview.valid ? 'Invite valid' : 'Invite expired'} tone={preview.valid ? 'success' : 'danger'} />
              <Txt variant="caption" color={colors.muted}>{preview.uses_left} uses left</Txt>
            </View>
            <Txt variant="h2" style={{marginTop: 12}}>{preview.trip.name}</Txt>
            <View style={{flexDirection: 'row', alignItems: 'center', marginTop: 4}}>
              <MapPin size={13} color={colors.muted} />
              <Txt variant="small" color={colors.muted} style={{marginLeft: 4}}>{preview.trip.destination}</Txt>
            </View>
            <View style={{flexDirection: 'row', alignItems: 'center', marginTop: 6}}>
              <Calendar size={13} color={colors.muted} />
              <Txt variant="small" color={colors.muted} style={{marginLeft: 4}}>
                {formatDateRange(preview.trip.start_date, preview.trip.end_date)}
              </Txt>
            </View>
            <View style={styles.inviteMeta}>
              <Badge label={`Role: ${roleLabel(preview.role)}`} tone="primary" />
              {preview.inviter?.name ? <Txt variant="caption" color={colors.muted}>Invited by {preview.inviter.name}</Txt> : null}
            </View>
            {preview.requires_email ? (
              <Txt variant="caption" color={colors.warning} style={{marginTop: 10}}>
                This invite is reserved for {preview.requires_email}.
              </Txt>
            ) : null}
            <Button
              title={user ? 'Join this trip' : 'Sign in and join'}
              onPress={join}
              loading={joining}
              disabled={!preview.valid}
              style={{marginTop: 18}}
            />
          </Card>
        )}

        {!user ? (
          <Txt variant="caption" color={colors.muted} style={{marginTop: 18, textAlign: 'center'}}>
            You need an account to join. We’ll bring your invite along after sign in.
          </Txt>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  listHeader: {flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 10, paddingBottom: 14},
  filterRow: {paddingHorizontal: 16, gap: 8, paddingBottom: 12},
  tripCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: radius.xl,
    marginBottom: 16,
    overflow: 'hidden',
    shadowColor: '#0B3B38',
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: {width: 0, height: 8},
    elevation: 3,
  },
  tripCover: {height: 126, overflow: 'hidden'},
  coverTopRow: {position: 'absolute', top: 12, left: 12, right: 12, flexDirection: 'row', justifyContent: 'space-between'},
  statusPill: {backgroundColor: 'rgba(0,0,0,0.28)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20},
  statusPillText: {color: '#FFFFFF', fontSize: 11, fontFamily: fonts.medium, fontWeight: '600'},
  coverBottom: {position: 'absolute', left: 16, bottom: 14},
  coverDestination: {color: '#FFFFFF', fontSize: 22, fontFamily: fonts.bold, fontWeight: '800', letterSpacing: -0.4},
  coverDateRow: {flexDirection: 'row', alignItems: 'center', marginTop: 4, gap: 5},
  coverDate: {color: '#D6F5EF', fontSize: 11},
  coverOrbOne: {position: 'absolute', width: 150, height: 150, borderRadius: 75, backgroundColor: 'rgba(255,255,255,0.07)', top: -50, right: -30},
  coverOrbTwo: {position: 'absolute', width: 100, height: 100, borderRadius: 50, backgroundColor: 'rgba(255,255,255,0.06)', bottom: -30, right: 70},
  tripBody: {flexDirection: 'row', padding: 14, alignItems: 'flex-start'},
  tripMeta: {flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8},
  avatarStack: {flexDirection: 'row'},
  tripActions: {position: 'absolute', left: 16, right: 16, bottom: 18, flexDirection: 'row'},
  error: {padding: 11, borderRadius: 12, marginBottom: 14},
  tipIcon: {width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center'},
  inviteIcon: {width: 60, height: 60, borderRadius: 20, alignItems: 'center', justifyContent: 'center'},
  inviteMeta: {flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, flexWrap: 'wrap'},
});
