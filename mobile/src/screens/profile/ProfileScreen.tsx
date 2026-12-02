import React, {useState} from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import {launchImageLibrary} from 'react-native-image-picker';
import {
  Activity,
  Bell,
  ChevronRight,
  Coins,
  FolderOpen,
  LayoutGrid,
  LogOut,
  PiggyBank,
  Receipt,
  Settings,
  ShieldCheck,
  Target,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react-native';
import {AuthApi} from '../../api';
import {errorMessage} from '../../api/client';
import {AppStackParamList} from '../../navigation/types';
import {useAuth} from '../../store/AuthContext';
import {useTrip} from '../../store/TripContext';
import {useToast} from '../../store/ToastContext';
import {useDashboard, useUnreadCount} from '../../hooks/queries';
import {useTheme, fonts, radius} from '../../theme';
import {Avatar, Badge, Card, Txt} from '../../components/ui';
import {formatMoney} from '../../utils/money';

type MenuItem = {
  label: string;
  sublabel?: string;
  icon: React.ComponentType<{size?: number; color?: string}>;
  onPress: () => void;
  badge?: string;
};

export function ProfileScreen({navigation}: NativeStackScreenProps<AppStackParamList, 'MainTabs'>) {
  const {colors, mode, setMode} = useTheme();
  const {user, updateUser, logout} = useAuth();
  const {trip, clearTrip, isAdmin} = useTrip();
  const {showToast} = useToast();
  const dashboard = useDashboard();
  const unread = useUnreadCount();
  const [uploading, setUploading] = useState(false);
  const currency = trip?.currency ?? user?.preferred_currency ?? 'INR';
  const initials = user?.name ?? '';
  const unreadCount = unread.data ?? 0;
  const totals = dashboard.data?.totals;

  const pickAvatar = async () => {
    const result = await launchImageLibrary({mediaType: 'photo', selectionLimit: 1, quality: 0.8});
    const asset = result.assets?.[0];
    if (!asset?.uri) {
      return;
    }
    setUploading(true);
    try {
      const updated = await AuthApi.uploadAvatar({
        uri: asset.uri,
        name: asset.fileName ?? 'avatar.jpg',
        type: asset.type ?? 'image/jpeg',
      });
      updateUser(updated);
      showToast('Photo updated');
    } catch (error) {
      showToast(errorMessage(error), 'error');
    } finally {
      setUploading(false);
    }
  };

  const switchTrip = async () => {
    await clearTrip();
  };

  const confirmLogout = () => {
    Alert.alert('Sign out?', 'You can sign back in any time.', [
      {text: 'Cancel', style: 'cancel'},
      {text: 'Sign out', style: 'destructive', onPress: logout},
    ]);
  };

  const groups: MenuItem[][] = [
    [
      {label: 'Trip settings', sublabel: trip?.name ?? 'Manage this trip', icon: Settings, onPress: () => navigation.navigate('TripSettings')},
      {label: 'Members', sublabel: 'Invite and manage the group', icon: Users, onPress: () => navigation.navigate('Members')},
      {label: 'Categories', sublabel: 'Tune the expense buckets', icon: LayoutGrid, onPress: () => navigation.navigate('Categories')},
    ],
    [
      {label: 'Budgets', sublabel: 'Set envelopes and alerts', icon: Target, onPress: () => navigation.navigate('Budget')},
      {label: 'Trip fund', sublabel: 'Shared pot and contributions', icon: PiggyBank, onPress: () => navigation.navigate('Fund')},
      {label: 'Deposits', sublabel: 'Holds and security deposits', icon: ShieldCheck, onPress: () => navigation.navigate('Deposits')},
    ],
    [
      {label: 'Personal expenses', sublabel: 'Spending just for you', icon: Receipt, onPress: () => navigation.navigate('PersonalExpenses')},
      {label: 'Reports', sublabel: 'Export and share the trip', icon: TrendingUp, onPress: () => navigation.navigate('Reports')},
      {label: 'Activity', sublabel: 'Everything that happened', icon: Activity, onPress: () => navigation.navigate('Activity')},
    ],
    [
      {
        label: 'Notifications',
        sublabel: unreadCount ? `${unreadCount} unread` : 'You are all caught up',
        icon: Bell,
        onPress: () => navigation.navigate('Notifications'),
        badge: unreadCount ? String(unreadCount) : undefined,
      },
      {label: 'Account settings', sublabel: 'Profile, security, appearance', icon: Settings, onPress: () => navigation.navigate('Settings')},
    ],
  ];

  return (
    <SafeAreaView style={{flex: 1, backgroundColor: colors.bg}} edges={['top']}>
      <ScrollView contentContainerStyle={{paddingBottom: 40}} showsVerticalScrollIndicator={false}>
        <View style={{paddingHorizontal: 20, paddingTop: 10}}>
          <Txt variant="h1">Profile</Txt>
        </View>

        <Pressable style={{paddingHorizontal: 16, marginTop: 16}} onPress={pickAvatar}>
          <Card>
            <View style={{flexDirection: 'row', alignItems: 'center'}}>
              <Avatar name={initials} url={user?.avatar_url} size={60} />
              <View style={{flex: 1, marginLeft: 14}}>
                <Txt variant="h3">{user?.name ?? 'Traveller'}</Txt>
                <Txt variant="caption" color={colors.muted} style={{marginTop: 2}}>{user?.email}</Txt>
                <View style={{flexDirection: 'row', gap: 6, marginTop: 7}}>
                  <Badge label={trip?.my_role ?? 'member'} tone={isAdmin ? 'primary' : 'neutral'} />
                  {trip ? <Badge label={trip.name} /> : null}
                </View>
              </View>
              <Txt variant="caption" color={colors.primary}>{uploading ? 'Uploading…' : 'Edit'}</Txt>
            </View>
          </Card>
        </Pressable>

        <View style={{flexDirection: 'row', paddingHorizontal: 16, marginTop: 12, gap: 10}}>
          <Card style={{flex: 1}}>
            <Coins size={16} color={colors.primary} />
            <Txt variant="h3" style={{marginTop: 6}}>
              {formatMoney(totals?.my_net_minor ?? 0, currency)}
            </Txt>
            <Txt variant="caption" color={colors.muted}>My balance</Txt>
          </Card>
          <Card style={{flex: 1}}>
            <Wallet size={16} color={colors.secondary} />
            <Txt variant="h3" style={{marginTop: 6}}>
              {formatMoney(dashboard.data?.budget?.group_spent_minor ?? 0, currency)}
            </Txt>
            <Txt variant="caption" color={colors.muted}>Trip spend</Txt>
          </Card>
          <Card style={{flex: 1}}>
            <FolderOpen size={16} color={colors.success} />
            <Txt variant="h3" style={{marginTop: 6}}>{dashboard.data?.trip?.expenses_count ?? 0}</Txt>
            <Txt variant="caption" color={colors.muted}>Expenses</Txt>
          </Card>
        </View>

        <View style={{marginTop: 18}}>
          {groups.map((group, groupIndex) => (
            <Card key={`group-${groupIndex}`} style={{marginHorizontal: 16, marginBottom: 12, paddingVertical: 4}}>
              {group.map((item, index) => {
                const Icon = item.icon;
                return (
                  <Pressable
                    key={item.label}
                    onPress={item.onPress}
                    style={({pressed}) => [
                      styles.row,
                      index < group.length - 1 && {borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border},
                      pressed && {opacity: 0.6},
                    ]}>
                    <View style={[styles.rowIcon, {backgroundColor: colors.surfaceAlt}]}>
                      <Icon size={17} color={colors.textSoft} />
                    </View>
                    <View style={{flex: 1, marginLeft: 12}}>
                      <Txt variant="small" style={{fontFamily: fonts.medium}}>{item.label}</Txt>
                      {item.sublabel ? <Txt variant="caption" color={colors.muted} style={{marginTop: 1}}>{item.sublabel}</Txt> : null}
                    </View>
                    {item.badge ? <Badge label={item.badge} tone="danger" /> : null}
                    <ChevronRight size={16} color={colors.muted} style={{marginLeft: 8}} />
                  </Pressable>
                );
              })}
            </Card>
          ))}
        </View>

        <View style={{flexDirection: 'row', gap: 8, marginHorizontal: 16, marginTop: 4}}>
          <Pressable onPress={switchTrip} style={{flex: 1}}>
            <Card style={{alignItems: 'center', paddingVertical: 14}}>
              <Receipt size={18} color={colors.textSoft} />
              <Txt variant="caption" style={{marginTop: 5}}>Switch trip</Txt>
            </Card>
          </Pressable>
          <Pressable onPress={confirmLogout} style={{flex: 1}}>
            <Card style={{alignItems: 'center', paddingVertical: 14}}>
              <LogOut size={18} color={colors.danger} />
              <Txt variant="caption" color={colors.danger} style={{marginTop: 5}}>Sign out</Txt>
            </Card>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  row: {flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 8},
  rowIcon: {width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center'},
});
