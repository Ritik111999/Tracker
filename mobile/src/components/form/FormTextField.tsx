import React from 'react';
import {
  Controller,
  type Control,
  type FieldValues,
  type Path,
} from 'react-hook-form';

import { Input } from '../ui/Input';

interface FormTextFieldProps<T extends FieldValues> {
  control: Control<T>;
  name: Path<T>;
  label: string;
  placeholder?: string;
  required?: boolean;
  secureTextEntry?: boolean;
  multiline?: boolean;
  keyboardType?: 'default' | 'email-address' | 'numeric' | 'phone-pad';
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  autoComplete?: React.ComponentProps<typeof Input>['autoComplete'];
  textContentType?: React.ComponentProps<typeof Input>['textContentType'];
  leftAccessory?: React.ReactNode;
  rightAccessory?: React.ReactNode;
  helper?: string;
  returnKeyType?: React.ComponentProps<typeof Input>['returnKeyType'];
  onSubmitEditing?: () => void;
}

export function FormTextField<T extends FieldValues>({
  control,
  name,
  label,
  placeholder,
  required = false,
  secureTextEntry,
  multiline,
  keyboardType,
  autoCapitalize,
  autoComplete,
  textContentType,
  leftAccessory,
  rightAccessory,
  helper,
  returnKeyType,
  onSubmitEditing,
}: FormTextFieldProps<T>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <Input
          label={label}
          placeholder={placeholder}
          required={required}
          value={typeof field.value === 'string' ? field.value : ''}
          onChangeText={field.onChange}
          onBlur={field.onBlur}
          error={fieldState.error?.message}
          secureTextEntry={secureTextEntry}
          multiline={multiline}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          autoComplete={autoComplete}
          textContentType={textContentType}
          leftAccessory={leftAccessory}
          rightAccessory={rightAccessory}
          helper={helper}
          returnKeyType={returnKeyType}
          onSubmitEditing={onSubmitEditing}
        />
      )}
    />
  );
}
