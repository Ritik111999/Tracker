import React from 'react';
import { Switch, View } from 'react-native';

import { useTheme } from '../../theme/ThemeProvider';
import { AppText } from './AppText';

interface SwitchRowProps {
  title: string;
  description?: string;
  subtitle?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
}

export function SwitchRow({
  title,
  description,
  subtitle,
  value,
  onValueChange,
  disabled = false,
}: SwitchRowProps) {
  const theme = useTheme();
  const body = description ?? subtitle;

  return (
    <View
      style={{
        alignItems: 'center',
        flexDirection: 'row',
        gap: theme.spacing.md,
        paddingVertical: theme.spacing.sm,
      }}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="bodyStrong">{title}</AppText>
        {body ? (
          <AppText variant="small" color={theme.colors.textMuted}>
            {body}
          </AppText>
        ) : null}
      </View>
      <Switch
        accessibilityLabel={title}
        disabled={disabled}
        onValueChange={onValueChange}
        thumbColor={value ? theme.colors.primary : theme.colors.surface}
        trackColor={{
          false: theme.colors.borderStrong,
          true: theme.colors.primarySoft,
        }}
        value={value}
      />
    </View>
  );
}
