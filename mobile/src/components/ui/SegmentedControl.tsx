import type { LucideIcon } from 'lucide-react-native';
import React from 'react';
import { Pressable, View } from 'react-native';

import { useTheme } from '../../theme/ThemeProvider';
import { AppText } from './AppText';

export interface SegmentedOption<T extends string | number> {
  value: T;
  label: string;
  icon?: LucideIcon;
}

interface SegmentedControlProps<T extends string | number> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
}

export function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
}: SegmentedControlProps<T>) {
  const theme = useTheme();

  return (
    <View
      style={{
        backgroundColor: theme.colors.surfaceMuted,
        borderRadius: theme.radii.md,
        flexDirection: 'row',
        gap: 4,
        padding: 4,
      }}
    >
      {options.map(option => {
        const selected = option.value === value;
        const Icon = option.icon;
        const color = selected ? theme.colors.primary : theme.colors.textMuted;

        return (
          <Pressable
            key={String(option.value)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            style={({ pressed }) => [
              {
                alignItems: 'center',
                backgroundColor: selected
                  ? theme.colors.surface
                  : 'transparent',
                borderRadius: theme.radii.sm,
                flex: 1,
                flexDirection: 'row',
                gap: 5,
                justifyContent: 'center',
                opacity: pressed ? 0.75 : 1,
                paddingHorizontal: theme.spacing.sm,
                paddingVertical: 8,
              },
              selected ? theme.shadows.card : null,
            ]}
          >
            {Icon ? <Icon color={color} size={15} strokeWidth={2.2} /> : null}
            <AppText
              variant="smallStrong"
              color={color}
              numberOfLines={1}
              style={{ fontSize: 12 }}
            >
              {option.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}
