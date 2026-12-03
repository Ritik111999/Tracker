import { ChevronDown } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';

import { useTheme } from '../../theme/ThemeProvider';
import { AppText } from './AppText';
import { OptionSheet, type SelectOption } from './OptionSheet';

interface SelectFieldProps<T extends string | number> {
  label?: string;
  value?: T | null;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  placeholder?: string;
  error?: string | null;
  helper?: string | null;
  disabled?: boolean;
  required?: boolean;
  sheetTitle?: string;
}

export function SelectField<T extends string | number>({
  label,
  value,
  options,
  onChange,
  placeholder = 'Select an option',
  error,
  helper,
  disabled = false,
  required = false,
  sheetTitle,
}: SelectFieldProps<T>) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const selected = options.find(option => option.value === value);
  const Icon = selected?.icon;

  return (
    <View>
      {label ? (
        <AppText variant="smallStrong" style={{ marginBottom: 6 }}>
          {label}
          {required ? (
            <AppText variant="smallStrong" color={theme.colors.danger}>
              {' *'}
            </AppText>
          ) : null}
        </AppText>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled, expanded: open }}
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          {
            alignItems: 'center',
            backgroundColor: theme.colors.inputBackground,
            borderColor: error ? theme.colors.danger : theme.colors.border,
            borderRadius: theme.radii.md,
            borderWidth: error ? 1.5 : 1,
            flexDirection: 'row',
            gap: 10,
            minHeight: 48,
            opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
            paddingHorizontal: theme.spacing.md,
          },
        ]}
      >
        {Icon ? (
          <Icon
            color={selected?.color ?? theme.colors.textMuted}
            size={18}
            strokeWidth={2}
          />
        ) : selected?.color ? (
          <View
            style={{
              backgroundColor: selected.color,
              borderRadius: 8,
              height: 16,
              width: 16,
            }}
          />
        ) : null}
        <AppText
          variant="body"
          color={selected ? theme.colors.text : theme.colors.textSubtle}
          numberOfLines={1}
          style={{ flex: 1 }}
        >
          {selected?.label ?? placeholder}
        </AppText>
        <ChevronDown color={theme.colors.textSubtle} size={18} />
      </Pressable>
      {error ? (
        <AppText
          variant="small"
          color={theme.colors.danger}
          style={{ marginTop: 5 }}
        >
          {error}
        </AppText>
      ) : helper ? (
        <AppText
          variant="small"
          color={theme.colors.textMuted}
          style={{ marginTop: 5 }}
        >
          {helper}
        </AppText>
      ) : null}
      <OptionSheet
        visible={open}
        onClose={() => setOpen(false)}
        title={sheetTitle ?? label ?? 'Choose'}
        options={options}
        selected={value}
        onSelect={onChange}
      />
    </View>
  );
}
