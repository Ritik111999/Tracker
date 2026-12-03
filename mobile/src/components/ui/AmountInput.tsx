import React from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

import { currencySymbol, formatMinor, parseAmountToMinor } from '../../lib/money';
import { useTheme } from '../../theme/ThemeProvider';
import { AppText } from './AppText';
import { Input } from './Input';

interface AmountInputProps {
  label?: string;
  value: string;
  onChangeText: (value: string) => void;
  currency: string;
  placeholder?: string;
  error?: string | null;
  helper?: string | null;
  autoFocus?: boolean;
  required?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
}

function sanitizeAmount(value: string): string {
  const cleaned = value.replace(/,/g, '').replace(/[^0-9.]/g, '');
  const [whole, ...rest] = cleaned.split('.');
  const fraction = rest.join('').slice(0, 4);

  return rest.length > 0 ? `${whole}.${fraction}` : whole;
}

export function AmountInput({
  label = 'Amount',
  value,
  onChangeText,
  currency,
  placeholder = '0',
  error,
  helper,
  autoFocus = false,
  required = false,
  containerStyle,
}: AmountInputProps) {
  const theme = useTheme();
  const minor = parseAmountToMinor(value, currency);
  const preview =
    minor !== null && minor > 0 ? formatMinor(minor, currency) : null;

  return (
    <Input
      label={label}
      value={value}
      onChangeText={text => onChangeText(sanitizeAmount(text))}
      placeholder={placeholder}
      keyboardType="decimal-pad"
      autoFocus={autoFocus}
      required={required}
      error={error}
      helper={helper ?? (preview ? `Will record ${preview}` : null)}
      containerStyle={containerStyle}
      leftAccessory={
        <AppText variant="subheading" color={theme.colors.textMuted}>
          {currencySymbol(currency)}
        </AppText>
      }
      inputStyle={[theme.typography.title, { paddingVertical: 12 }]}
    />
  );
}
