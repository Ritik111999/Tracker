import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import {
  House,
  Plus,
  ReceiptText,
  Scale,
  UserRound,
  type LucideIcon,
} from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '../components/ui/AppText';
import { useTheme } from '../theme/ThemeProvider';
import type { MainTabParamList } from './types';

interface TabItem {
  name: keyof MainTabParamList;
  label: string;
  icon: LucideIcon;
}

const LEFT_TABS: TabItem[] = [
  { name: 'Home', label: 'Home', icon: House },
  { name: 'Expenses', label: 'Expenses', icon: ReceiptText },
];

const RIGHT_TABS: TabItem[] = [
  { name: 'Balances', label: 'Balances', icon: Scale },
  { name: 'Profile', label: 'Profile', icon: UserRound },
];

export function AppTabBar({
  state,
  navigation,
  onAddPress,
}: BottomTabBarProps & { onAddPress: () => void }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  const renderTab = (item: TabItem) => {
    const routeIndex = state.routes.findIndex(
      route => route.name === item.name,
    );
    const route = state.routes[routeIndex];
    if (!route) {
      return null;
    }
    const focused = state.index === routeIndex;
    const Icon = item.icon;
    const color = focused ? theme.colors.primary : theme.colors.textSubtle;

    return (
      <Pressable
        key={item.name}
        accessibilityLabel={item.label}
        accessibilityRole="button"
        accessibilityState={{ selected: focused }}
        onPress={() => {
          const event = navigation.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });

          if (!focused && !event.defaultPrevented) {
            navigation.navigate(route.name, route.params);
          }
        }}
        style={styles.tab}
      >
        <Icon color={color} size={22} strokeWidth={focused ? 2.4 : 2} />
        <AppText variant="caption" color={color} style={styles.label}>
          {item.label}
        </AppText>
      </Pressable>
    );
  };

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: theme.colors.tabBar,
          borderTopColor: theme.colors.border,
          paddingBottom: Math.max(insets.bottom, 8),
        },
      ]}
    >
      {LEFT_TABS.map(renderTab)}

      <View style={styles.addWrap}>
        <Pressable
          accessibilityLabel="Add expense"
          accessibilityRole="button"
          onPress={onAddPress}
          style={({ pressed }) => [{ opacity: pressed ? 0.86 : 1 }]}
        >
          <LinearGradient
            colors={[theme.colors.secondary, '#EA580C']}
            end={{ x: 1, y: 1 }}
            start={{ x: 0, y: 0 }}
            style={[
              styles.addButton,
              {
                borderColor: theme.colors.tabBar,
                borderRadius: theme.radii.pill,
              },
            ]}
          >
            <Plus color={theme.colors.onSecondary} size={28} strokeWidth={2.6} />
          </LinearGradient>
        </Pressable>
        <AppText
          variant="caption"
          color={theme.colors.textSubtle}
          style={styles.label}
        >
          Add
        </AppText>
      </View>

      {RIGHT_TABS.map(renderTab)}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    paddingHorizontal: 6,
    paddingTop: 8,
  },
  tab: {
    alignItems: 'center',
    flex: 1,
    gap: 3,
    justifyContent: 'center',
    paddingVertical: 2,
  },
  label: {
    fontSize: 10,
    lineHeight: 13,
  },
  addWrap: {
    alignItems: 'center',
    flex: 1,
    gap: 3,
    justifyContent: 'center',
    marginTop: -26,
  },
  addButton: {
    alignItems: 'center',
    borderWidth: 4,
    elevation: 6,
    height: 58,
    justifyContent: 'center',
    shadowColor: '#0B1F1B',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 8,
    width: 58,
  },
});
