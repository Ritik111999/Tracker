import { Search, X } from 'lucide-react-native';
import React from 'react';
import { Pressable } from 'react-native';

import { useTheme } from '../../theme/ThemeProvider';
import { Input } from './Input';

interface SearchInputProps {
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
}

export function SearchInput({
  value,
  onChangeText,
  placeholder = 'Search',
  autoFocus = false,
}: SearchInputProps) {
  const theme = useTheme();

  return (
    <Input
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      autoFocus={autoFocus}
      autoCapitalize="none"
      autoCorrect={false}
      returnKeyType="search"
      leftAccessory={
        <Search color={theme.colors.textSubtle} size={18} strokeWidth={2} />
      }
      rightAccessory={
        value ? (
          <Pressable
            accessibilityLabel="Clear search"
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => onChangeText('')}
          >
            <X color={theme.colors.textSubtle} size={18} />
          </Pressable>
        ) : null
      }
    />
  );
}
