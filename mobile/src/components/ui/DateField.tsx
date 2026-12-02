import DateTimePicker, {
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { CalendarDays, Clock } from 'lucide-react-native';
import React, { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';

import { format, parse } from 'date-fns';

import { formatDisplayDate, formatTime, parseIsoDate } from '../../lib/date';
import { useTheme } from '../../theme/ThemeProvider';
import { AppText } from './AppText';
import { BottomSheet } from './BottomSheet';
import { Button } from './Button';

type DateFieldMode = 'date' | 'time';

interface DateFieldProps {
  label?: string;
  value?: string | null;
  onChange: (value: string) => void;
  mode?: DateFieldMode;
  placeholder?: string;
  error?: string | null;
  helper?: string | null;
  disabled?: boolean;
  required?: boolean;
}

function parseTime(value?: string | null): Date {
  if (value) {
    const parsed = parse(value, 'HH:mm', new Date());

    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }

  return new Date();
}

export function DateField({
  label,
  value,
  onChange,
  mode = 'date',
  placeholder,
  error,
  helper,
  disabled = false,
  required = false,
}: DateFieldProps) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Date>(
    mode === 'date' ? parseIsoDate(value) ?? new Date() : parseTime(value),
  );

  const display =
    mode === 'date'
      ? formatDisplayDate(value)
      : value
        ? formatTime(value)
        : '';

  const handleOpen = () => {
    setDraft(
      mode === 'date' ? parseIsoDate(value) ?? new Date() : parseTime(value),
    );
    setOpen(true);
  };

  const apply = (date: Date) => {
    onChange(
      mode === 'date'
        ? format(date, 'yyyy-MM-dd')
        : format(date, 'HH:mm'),
    );
    setOpen(false);
  };

  const handleChange = (event: DateTimePickerEvent, date?: Date) => {
    if (event.type === 'dismissed') {
      setOpen(false);
      return;
    }

    if (!date) {
      return;
    }

    if (Platform.OS === 'android') {
      apply(date);
    } else {
      setDraft(date);
    }
  };

  const Icon = mode === 'date' ? CalendarDays : Clock;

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
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={handleOpen}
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
        <Icon color={theme.colors.textMuted} size={18} />
        <AppText
          variant="body"
          color={display ? theme.colors.text : theme.colors.textSubtle}
          style={{ flex: 1 }}
        >
          {display ||
            placeholder ||
            (mode === 'date' ? 'Choose a date' : 'Choose a time')}
        </AppText>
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
      <BottomSheet
        visible={open}
        onClose={() => setOpen(false)}
        title={mode === 'date' ? 'Choose date' : 'Choose time'}
        footer={
          Platform.OS === 'ios' ? (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button
                label="Cancel"
                variant="outline"
                onPress={() => setOpen(false)}
                style={{ flex: 1 }}
              />
              <Button
                label="Done"
                onPress={() => apply(draft)}
                style={{ flex: 1 }}
              />
            </View>
          ) : undefined
        }
      >
        <DateTimePicker
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          mode={mode}
          onChange={handleChange}
          themeVariant={theme.scheme}
          value={draft}
        />
      </BottomSheet>
    </View>
  );
}
