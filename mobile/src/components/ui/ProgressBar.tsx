import React from 'react';
import { View } from 'react-native';

import { useTheme } from '../../theme/ThemeProvider';

interface ProgressBarProps {
  percent: number;
  color?: string;
  height?: number;
}

export function ProgressBar({
  percent,
  color,
  height = 8,
}: ProgressBarProps) {
  const theme = useTheme();
  const clamped = Math.max(0, Math.min(percent, 100));
  const fill =
    color ??
    (clamped >= 100
      ? theme.colors.danger
      : clamped >= 75
        ? theme.colors.warning
        : theme.colors.primary);

  return (
    <View
      style={{
        backgroundColor: theme.colors.surfaceMuted,
        borderRadius: height / 2,
        height,
        overflow: 'hidden',
        width: '100%',
      }}
    >
      <View
        style={{
          backgroundColor: fill,
          borderRadius: height / 2,
          height,
          width: `${clamped}%`,
        }}
      />
    </View>
  );
}
