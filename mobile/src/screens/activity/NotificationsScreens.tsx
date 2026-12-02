import React, {useMemo, useState} from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import {useQueryClient} from '@tanstack/react-query';
import {
  ArrowLeft,
  Bell,
  BellOff,
  CheckCheck,
  CircleDollarSign,
  Hash,
  Megaphone,
  Receipt,
  Sparkles,
  Trash2,
  UserPlus,
} from 'lucide-react-native';
import {NotificationApi} from '../../api';
import {errorMessage} from '../../api/client';
import {ActivityItem, AppNotification} from '../../api/types';
import {AppStackParamList} from '../../navigation/types';
import {useTrip} from '../../store/TripContext';
import {useToast} from '../../store/ToastContext';
import {useActivity, useNotifications} from '../../hooks/queries';
import {useTheme, fonts, radius} from '../../theme';
import {
  Badge,
  Card,
  Chip,
  EmptyState,
  IconButton,
  SectionHeader,
  Skeleton,
  Txt,
} from '../../components/ui';
import {relativeTime} from '../../utils/dates';

function notificationIcon(type: string | null) {
  if (!type) {
    return Bell;
  }
  if (type.includes('expense')) {
    return Receipt;
  }
  if (type.includes('settle')) {
    return CircleDollarSign;
  }
  if (type.includes('member') || type.includes('invite')) {
    return UserPlus;
  }
  if (type.includes('trip')) {
    return Megaphone;
  }
  return Sparkles;
}

export function NotificationsScreen({navigation}: NativeStackScreenProps<AppStackParamList, 'Notifications'>) {
  const {colors} = useTheme();
  const {trip} = useTrip();
  const {showToast} = useToast();
  const queryClient = useQueryClient();
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const notifications = useNotifications({unread: unreadOnly});
  const items = notifications.data?.notifications ?? [];
  const unreadCount = notifications.data?.meta?.unread_count ?? 0;

  const invalidate = () => {
    queryClient.invalidateQueries({queryKey: ['notifications']});
    queryClient.invalidateQueries({queryKey: ['unreadCount']});
  };

  const refresh = async () => {
    setRefreshing(true);
    await notifications.refetch();
    setRefreshing(false);
  };

  const openNotification = async (notification: AppNotification) => {
    if (!notification.read_at) {
      try {
        await NotificationApi.markRead(notification.id);
        invalidate();
      } catch {
        // Non-blocking.
      }
    }
    const expenseId = Number(notification.data?.expense_id);
    const tripId = Number(notification.data?.trip_id);
    if (expenseId && (!tripId || tripId === trip?.id)) {
      navigation.navigate('ExpenseDetail', {expenseId});
    }
  };

  const markAll = async () => {
    try {
      await NotificationApi.markAllRead();
      invalidate();
      showToast('All caught up');
    } catch (error) {
      showToast(errorMessage(error), 'error');
    }
  };

  const remove = async (notification: AppNotification) => {
    try {
      await NotificationApi.destroy(notification.id);
      invalidate();
    } catch (error) {
      showToast(errorMessage(error), 'error');
    }
  };

  return (
    <SafeAreaView style={{flex: 1, backgroundColor: colors.bg}} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <IconButton onPress={() => navigation.goBack()}>
          <ArrowLeft size={20} color={colors.text} />
        </IconButton>
        <Txt variant="h2" style={{flex: 1, marginLeft: 8}}>Notifications</Txt>
        {unreadCount > 0 ? (
          <Pressable onPress={markAll} hitSlop={8} style={{flexDirection: 'row', alignItems: 'center'}}>
            <CheckCheck size={16} color={colors.primary} />
            <Txt variant="caption" color={colors.primary} style={{marginLeft: 4}}>Read all</Txt>
          </Pressable>
        ) : null}
      </View>

      <View style={{flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 10}}>
        <Chip label="All" selected={!unreadOnly} onPress={() => setUnreadOnly(false)} />
        <Chip label={`Unread${unreadCount ? ` · ${unreadCount}` : ''}`} selected={unreadOnly} onPress={() => setUnreadOnly(true)} />
      </View>

      <ScrollView
        contentContainerStyle={{padding: 16, paddingTop: 0, paddingBottom: 40}}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} />}>
        {notifications.isLoading && !notifications.data ? (
          <Skeleton height={220} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={BellOff}
            title={unreadOnly ? 'No unread notifications' : 'Nothing here yet'}
            description="Trip invites, expenses and settlements will show up here."
          />
        ) : (
          items.map(notification => {
            const Icon = notificationIcon(notification.type);
            return (
              <Pressable key={notification.id} onPress={() => openNotification(notification)} onLongPress={() => remove(notification)}>
                <Card style={{marginBottom: 8, backgroundColor: notification.read_at ? colors.surface : colors.primarySoft}}>
                  <View style={{flexDirection: 'row'}}>
                    <View style={[styles.iconWrap, {backgroundColor: notification.read_at ? colors.surfaceAlt : 'rgba(255,255,255,0.7)'}]}>
                      <Icon size={18} color={colors.primary} />
                    </View>
                    <View style={{flex: 1, marginLeft: 10}}>
                      <View style={{flexDirection: 'row', alignItems: 'center'}}>
                        <Txt variant="small" style={{fontFamily: fonts.medium, flex: 1}} numberOfLines={1}>
                          {notification.title ?? 'GoaSplit'}
                        </Txt>
                        <Txt variant="caption" color={colors.muted}>{relativeTime(notification.created_at)}</Txt>
                      </View>
                      <Txt variant="caption" color={colors.textSoft} style={{marginTop: 3, lineHeight: 17}} numberOfLines={3}>
                        {notification.body ?? ''}
                      </Txt>
                    </View>
                  </View>
                </Card>
              </Pressable>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const activityFilters = [
  {value: 'all', label: 'All'},
  {value: 'expense', label: 'Expenses'},
  {value: 'member', label: 'Members'},
  {value: 'settlement', label: 'Settlements'},
  {value: 'trip', label: 'Trip'},
];

export function ActivityScreen({navigation}: NativeStackScreenProps<AppStackParamList, 'Activity'>) {
  const {colors} = useTheme();
  const {showToast} = useToast();
  const activity = useActivity({per_page: 100});
  const [filter, setFilter] = useState('all');
  const [refreshing, setRefreshing] = useState(false);
  const items = activity.data?.activity ?? [];
  const filtered = useMemo(() => {
    if (filter === 'all') {
      return items;
    }
    return items.filter(item => `${item.action} ${item.subject_type ?? ''}`.toLowerCase().includes(filter));
  }, [filter, items]);

  const openItem = (item: ActivityItem) => {
    if (item.expense_id) {
      navigation.navigate('ExpenseDetail', {expenseId: item.expense_id});
    }
  };

  return (
    <SafeAreaView style={{flex: 1, backgroundColor: colors.bg}} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <IconButton onPress={() => navigation.goBack()}>
          <ArrowLeft size={20} color={colors.text} />
        </IconButton>
        <Txt variant="h2" style={{flex: 1, marginLeft: 8}}>Activity</Txt>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{paddingHorizontal: 16, paddingBottom: 10, gap: 8, height: 44}}>
        {activityFilters.map(option => (
          <Chip key={option.value} label={option.label} selected={filter === option.value} onPress={() => setFilter(option.value)} />
        ))}
      </ScrollView>
      <ScrollView
        contentContainerStyle={{paddingHorizontal: 16, paddingBottom: 40}}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await activity.refetch();
              setRefreshing(false);
            }}
            tintColor={colors.primary}
          />
        }>
        {activity.isLoading && !activity.data ? (
          <Skeleton height={260} />
        ) : filtered.length === 0 ? (
          <EmptyState icon={Sparkles} title="No activity" description="The trip timeline will fill up as the group adds expenses and settles up." />
        ) : (
          filtered.map((item, index) => (
            <View key={`${item.id}-${index}`} style={{flexDirection: 'row'}}>
              <View style={{width: 28, alignItems: 'center'}}>
                <View style={[styles.timelineDot, {backgroundColor: colors.primarySoft}]}>
                  <Hash size={12} color={colors.primary} />
                </View>
                {index < filtered.length - 1 ? <View style={[styles.timelineLine, {backgroundColor: colors.border}]} /> : null}
              </View>
              <Pressable style={{flex: 1, paddingBottom: 18}} onPress={() => openItem(item)}>
                <Txt variant="small" style={{lineHeight: 19}}>
                  <Text style={{fontFamily: fonts.medium}}>{item.actor?.name ?? 'Someone'}</Text>{' '}
                  {item.action.replace(/_/g, ' ')}
                </Txt>
                {item.meta && typeof item.meta.title === 'string' ? (
                  <Txt variant="caption" color={colors.textSoft} style={{marginTop: 2}} numberOfLines={1}>
                    {String(item.meta.title)}
                  </Txt>
                ) : null}
                <Txt variant="caption" color={colors.muted} style={{marginTop: 2}}>{relativeTime(item.created_at)}</Txt>
              </Pressable>
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8},
  iconWrap: {width: 36, height: 36, borderRadius: 13, alignItems: 'center', justifyContent: 'center'},
  timelineDot: {width: 24, height: 24, borderRadius: 8, alignItems: 'center', justifyContent: 'center', marginTop: 2},
  timelineLine: {width: 1.5, flex: 1, marginVertical: 4},
});
