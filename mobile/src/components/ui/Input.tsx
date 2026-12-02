import React, { forwardRef, useState } from 'react';
import {
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';

import { useTheme } from '../../theme/ThemeProvider';
import { AppText } from './AppText';

interface InputProps extends TextInputProps {
  label?: string;
  error?: string | null;
  helper?: string | null;
  leftAccessory?: React.ReactNode;
  rightAccessory?: React.ReactNode;
  containerStyle?: StyleProp<ViewStyle>;
  inputStyle?: TextInputProps['style'];
  required?: boolean;
}

export const Input = forwardRef<
  React.ComponentRef<typeof TextInput>,
  InputProps
>(function InputField(
  {
    label,
    error,
    helper,
    leftAccessory,
    rightAccessory,
    containerStyle,
    inputStyle,
    required = false,
    onFocus,
    onBlur,
    multiline,
    ...rest
  },
  ref,
) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const borderColor = error
    ? theme.colors.danger
    : focused
      ? theme.colors.primary
      : theme.colors.border;

  return (
    <View style={containerStyle}>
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
      <View
        style={[
          {
            alignItems: multiline ? 'flex-start' : 'center',
            backgroundColor: theme.colors.inputBackground,
            borderColor,
            borderRadius: theme.radii.md,
            borderWidth: focused || error ? 1.5 : 1,
            flexDirection: 'row',
            minHeight: multiline ? 104 : 48,
            paddingHorizontal: theme.spacing.md,
          },
        ]}
      >
        {leftAccessory ? (
          <View style={{ marginRight: theme.spacing.sm }}>{leftAccessory}</View>
        ) : null}
        <TextInput
          {...rest}
          ref={ref}
          multiline={multiline}
          onBlur={event => {
            setFocused(false);
            onBlur?.(event);
          }}
          onFocus={event => {
            setFocused(true);
            onFocus?.(event);
          }}
          placeholderTextColor={theme.colors.textSubtle}
          style={[
            theme.typography.body,
            {
              color: theme.colors.text,
              flex: 1,
              paddingVertical: multiline ? theme.spacing.md : 0,
              textAlignVertical: multiline ? 'top' : 'center',
            },
            inputStyle,
          ]}
        />
        {rightAccessory ? (
          <View style={{ marginLeft: theme.spacing.sm }}>{rightAccessory}</View>
        ) : null}
      </View>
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
    </View>
  );
});
