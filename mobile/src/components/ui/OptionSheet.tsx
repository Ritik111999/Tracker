import type { LucideIcon } from 'lucide-react-native';
import { Check } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '../../theme/ThemeProvider';
import { AppText } from './AppText';
import { BottomSheet } from './BottomSheet';

export interface SelectOption<T extends string | number> {
  value: T;
  label: string;
  description?: string;
  icon?: LucideIcon;
  color?: string;
}

interface OptionSheetProps<T extends string | number> {
  visible: boolean;
  onClose: () => void;
  title: string;
  options: SelectOption<T>[];
  selected?: T | null;
  onSelect: (value: T) => void;
}

export function OptionSheet<T extends string | number>({
  visible,
  onClose,
  title,
  options,
  selected,
  onSelect,
}: OptionSheetProps<T>) {
  const theme = useTheme();

  return (
    <BottomSheet visible={visible} onClose={onClose} title={title} scrollable>
      <View style={{ gap: theme.spacing.xs }}>
        {options.map(option => {
          const isSelected = option.value === selected;
          const Icon = option.icon;
          const color = option.color ?? theme.colors.textMuted;

          return (
            <Pressable
              key={String(option.value)}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              onPress={() => {
                onSelect(option.value);
                onClose();
              }}
              style={({ pressed }) => [
                styles.option,
                {
                  backgroundColor: isSelected
                    ? theme.colors.primarySoft
                    : 'transparent',
                  borderRadius: theme.radii.md,
                  opacity: pressed ? 0.7 : 1,
                  paddingHorizontal: theme.spacing.md,
                  paddingVertical: theme.spacing.md,
                },
              ]}
            >
              {Icon ? (
                <View
                  style={[
                    styles.iconWrap,
                    {
                      backgroundColor: theme.colors.surfaceMuted,
                      borderRadius: theme.radii.sm,
                    },
                  ]}
                >
                  <Icon color={color} size={18} strokeWidth={2} />
                </View>
              ) : option.color ? (
                <View
                  style={[styles.dot, { backgroundColor: option.color }]}
                />
              ) : null}
              <View style={styles.labels}>
                <AppText variant="bodyStrong">{option.label}</AppText>
                {option.description ? (
                  <AppText variant="small" color={theme.colors.textMuted}>
                    {option.description}
                  </AppText>
                ) : null}
              </View>
              {isSelected ? (
                <Check color={theme.colors.primary} size={20} strokeWidth={2.4} />
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  dot: {
    borderRadius: 10,
    height: 20,
    width: 20,
  },
  iconWrap: {
    alignItems: 'center',
    height: 34,
    justifyContent: 'center',
    width: 34,
  },
  labels: {
    flex: 1,
    gap: 2,
  },
  option: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
  },
});
