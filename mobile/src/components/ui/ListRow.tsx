import { ChevronRight } from 'lucide-react-native';
import React from 'react';
import { Pressable, View } from 'react-native';

import { useTheme } from '../../theme/ThemeProvider';
import { AppText } from './AppText';

interface ListRowProps {
  title: string;
  subtitle?: string;
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
  onPress?: () => void;
  showChevron?: boolean;
  destructive?: boolean;
  disabled?: boolean;
}

export function ListRow({
  title,
  subtitle,
  leading,
  trailing,
  onPress,
  showChevron = true,
  destructive = false,
  disabled = false,
}: ListRowProps) {
  const theme = useTheme();
  const content = (
    <>
      {leading ? <View>{leading}</View> : null}
      <View style={{ flex: 1, gap: 2 }}>
        <AppText
          variant="bodyStrong"
          color={destructive ? theme.colors.danger : theme.colors.text}
          numberOfLines={2}
        >
          {title}
        </AppText>
        {subtitle ? (
          <AppText
            variant="small"
            color={theme.colors.textMuted}
            numberOfLines={2}
          >
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {trailing}
      {!trailing && onPress && showChevron ? (
        <ChevronRight color={theme.colors.textSubtle} size={18} />
      ) : null}
    </>
  );

  if (!onPress) {
    return (
      <View
        style={{
          alignItems: 'center',
          flexDirection: 'row',
          gap: theme.spacing.md,
          paddingVertical: theme.spacing.sm,
        }}
      >
        {content}
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        {
          alignItems: 'center',
          flexDirection: 'row',
          gap: theme.spacing.md,
          opacity: disabled ? 0.45 : pressed ? 0.7 : 1,
          paddingVertical: theme.spacing.sm,
        },
      ]}
    >
      {content}
    </Pressable>
  );
}
