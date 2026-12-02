import React, {ReactNode, useMemo, useState} from 'react';
import {Pressable, StyleSheet, Switch, Text, TextInput, View} from 'react-native';
import DateTimePicker, {DateTimePickerEvent} from '@react-native-community/datetimepicker';
import {Calendar, Check, ChevronDown, Search} from 'lucide-react-native';
import {fonts, radius, useTheme} from '../theme';
import {Avatar, Input, ModalSheet, Txt} from './ui';
import {formatDate, fromISODate, toISODate} from '../utils/dates';
import {toMinor} from '../utils/money';
import {Category, TripMember} from '../api/types';

export function FormField({
  label,
  error,
  hint,
  children,
  style,
}: {
  label?: string;
  error?: string | null;
  hint?: string;
  children: ReactNode;
  style?: object;
}) {
  const {colors} = useTheme();
  return (
    <View style={[{gap: 2}, style]}>
      {label ? (
        <Txt variant="label" color={colors.textSoft} style={{marginBottom: 6}}>
          {label}
        </Txt>
      ) : null}
      {children}
      {error ? <Text style={[styles.hint, {color: colors.danger}]}>{error}</Text> : null}
      {!error && hint ? <Text style={[styles.hint, {color: colors.muted}]}>{hint}</Text> : null}
    </View>
  );
}

export function AmountField({
  value,
  onChange,
  currency = 'INR',
  label = 'Amount',
  error,
  autoFocus,
}: {
  value: string;
  onChange: (value: string) => void;
  currency?: string;
  label?: string;
  error?: string | null;
  autoFocus?: boolean;
}) {
  const {colors} = useTheme();
  return (
    <View style={{gap: 2}}>
      {label ? (
        <Txt variant="label" color={colors.textSoft} style={{marginBottom: 6}}>
          {label}
        </Txt>
      ) : null}
      <View
        style={[
          styles.amountShell,
          {backgroundColor: colors.surface, borderColor: error ? colors.danger : colors.border},
        ]}>
        <Text style={[styles.currency, {color: colors.muted}]}>
          {currency === 'INR' ? '₹' : currency}
        </Text>
        <TextInput
          value={value}
          onChangeText={next => onChange(next.replace(/[^0-9.,]/g, ''))}
          keyboardType="decimal-pad"
          placeholder="0.00"
          placeholderTextColor={colors.muted}
          autoFocus={autoFocus}
          style={[styles.amountInput, {color: colors.text}]}
        />
      </View>
      {error ? <Text style={[styles.hint, {color: colors.danger}]}>{error}</Text> : null}
    </View>
  );
}

export function amountToMinor(value: string, currency = 'INR'): number {
  return toMinor(value, currency);
}

export function DateField({
  value,
  onChange,
  label = 'Date',
  mode = 'date',
  error,
  minimumDate,
}: {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  mode?: 'date' | 'time';
  error?: string | null;
  minimumDate?: string;
}) {
  const {colors} = useTheme();
  const [open, setOpen] = useState(false);
  const dateValue = mode === 'date' ? fromISODate(value) : new Date(`2000-01-01T${value || '12:00'}:00`);
  const display = mode === 'date' ? formatDate(value, 'EEE, d MMM yyyy') : value || 'Select time';

  const handleChange = (event: DateTimePickerEvent, selected?: Date) => {
    setOpen(false);
    if (event.type === 'dismissed' || !selected) {
      return;
    }
    if (mode === 'date') {
      onChange(toISODate(selected));
    } else {
      const hours = String(selected.getHours()).padStart(2, '0');
      const minutes = String(selected.getMinutes()).padStart(2, '0');
      onChange(`${hours}:${minutes}`);
    }
  };

  return (
    <View style={{gap: 2}}>
      {label ? (
        <Txt variant="label" color={colors.textSoft} style={{marginBottom: 6}}>
          {label}
        </Txt>
      ) : null}
      <Pressable
        onPress={() => setOpen(true)}
        style={[
          styles.select,
          {backgroundColor: colors.surface, borderColor: error ? colors.danger : colors.border},
        ]}>
        <Calendar size={17} color={colors.muted} />
        <Text style={[styles.selectText, {color: colors.text}]}>{display}</Text>
        <ChevronDown size={16} color={colors.muted} />
      </Pressable>
      {open ? (
        <DateTimePicker
          value={dateValue}
          mode={mode}
          is24Hour
          display="default"
          minimumDate={minimumDate ? fromISODate(minimumDate) : undefined}
          onChange={handleChange}
        />
      ) : null}
      {error ? <Text style={[styles.hint, {color: colors.danger}]}>{error}</Text> : null}
    </View>
  );
}

export function SelectField<T extends string | number>({
  label,
  value,
  options,
  onChange,
  placeholder = 'Select',
  error,
}: {
  label?: string;
  value: T | null | undefined;
  options: Array<{value: T; label: string; hint?: string; color?: string}>;
  onChange: (value: T) => void;
  placeholder?: string;
  error?: string | null;
}) {
  const {colors} = useTheme();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const selected = options.find(option => option.value === value);
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) {
      return options;
    }
    return options.filter(option => option.label.toLowerCase().includes(term));
  }, [options, search]);

  return (
    <View style={{gap: 2}}>
      {label ? (
        <Txt variant="label" color={colors.textSoft} style={{marginBottom: 6}}>
          {label}
        </Txt>
      ) : null}
      <Pressable
        onPress={() => setOpen(true)}
        style={[
          styles.select,
          {backgroundColor: colors.surface, borderColor: error ? colors.danger : colors.border},
        ]}>
        {selected?.color ? (
          <View style={[styles.colorDot, {backgroundColor: selected.color}]} />
        ) : null}
        <Text style={[styles.selectText, {color: selected ? colors.text : colors.muted}]}>
          {selected?.label ?? placeholder}
        </Text>
        <ChevronDown size={16} color={colors.muted} />
      </Pressable>
      {error ? <Text style={[styles.hint, {color: colors.danger}]}>{error}</Text> : null}
      <ModalSheet visible={open} onClose={() => setOpen(false)} title={label ?? 'Select'}>
        {options.length > 8 ? (
          <Input
            value={search}
            onChangeText={setSearch}
            placeholder="Search"
            icon={Search}
            style={{marginBottom: 8}}
          />
        ) : null}
        {filtered.map(option => {
          const active = option.value === value;
          return (
            <Pressable
              key={String(option.value)}
              onPress={() => {
                onChange(option.value);
                setOpen(false);
                setSearch('');
              }}
              style={({pressed}) => [
                styles.optionRow,
                {borderColor: colors.border},
                pressed && {opacity: 0.7},
              ]}>
              {option.color ? <View style={[styles.colorDot, {backgroundColor: option.color}]} /> : null}
              <View style={{flex: 1}}>
                <Text style={[styles.optionText, {color: colors.text}]}>{option.label}</Text>
                {option.hint ? <Text style={[styles.hint, {color: colors.muted}]}>{option.hint}</Text> : null}
              </View>
              {active ? <Check size={18} color={colors.primary} /> : null}
            </Pressable>
          );
        })}
      </ModalSheet>
    </View>
  );
}

export function MemberPicker({
  members,
  selectedIds,
  onToggle,
  label = 'Members',
  allowSelectAll = true,
  error,
}: {
  members: TripMember[];
  selectedIds: number[];
  onToggle: (id: number) => void;
  label?: string;
  allowSelectAll?: boolean;
  error?: string | null;
}) {
  const {colors} = useTheme();
  const activeMembers = members.filter(member => member.status === 'active');
  const allSelected = activeMembers.length > 0 && activeMembers.every(member => selectedIds.includes(member.id));

  return (
    <View style={{gap: 8}}>
      <View style={styles.memberHeader}>
        <Txt variant="label" color={colors.textSoft}>{label}</Txt>
        {allowSelectAll ? (
          <Pressable
            onPress={() => {
              if (allSelected) {
                activeMembers.forEach(member => {
                  if (selectedIds.includes(member.id)) {
                    onToggle(member.id);
                  }
                });
              } else {
                activeMembers
                  .filter(member => !selectedIds.includes(member.id))
                  .forEach(member => onToggle(member.id));
              }
            }}>
            <Text style={[styles.link, {color: colors.primary}]}>
              {allSelected ? 'Deselect all' : 'Select all'}
            </Text>
          </Pressable>
        ) : null}
      </View>
      <View style={styles.memberWrap}>
        {activeMembers.map(member => {
          const active = selectedIds.includes(member.id);
          return (
            <Pressable
              key={member.id}
              onPress={() => onToggle(member.id)}
              style={[
                styles.memberChip,
                {
                  backgroundColor: active ? colors.primarySoft : colors.surface,
                  borderColor: active ? colors.primary : colors.border,
                },
              ]}>
              <Avatar name={member.display_name} url={member.avatar_url} size={26} />
              <Text
                style={[
                  styles.memberName,
                  {color: active ? colors.primary : colors.textSoft},
                ]}>
                {member.display_name}
              </Text>
              {active ? <Check size={14} color={colors.primary} /> : null}
            </Pressable>
          );
        })}
      </View>
      {error ? <Text style={[styles.hint, {color: colors.danger}]}>{error}</Text> : null}
    </View>
  );
}

export function CategoryRow({
  category,
  selected,
  onPress,
}: {
  category: Category;
  selected: boolean;
  onPress: () => void;
}) {
  const {colors} = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.categoryRow,
        {
          borderColor: selected ? category.color : colors.border,
          backgroundColor: selected ? `${category.color}14` : colors.surface,
        },
      ]}>
      <View style={[styles.colorDot, {backgroundColor: category.color}]} />
      <Text style={[styles.categoryName, {color: colors.text}]} numberOfLines={1}>
        {category.name}
      </Text>
      {selected ? <Check size={16} color={category.color} /> : null}
    </Pressable>
  );
}

export function SwitchRow({
  label,
  description,
  value,
  onValueChange,
}: {
  label: string;
  description?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
}) {
  const {colors} = useTheme();
  return (
    <View style={styles.switchRow}>
      <View style={{flex: 1, marginRight: 12}}>
        <Txt variant="body" style={{fontFamily: fonts.medium}}>{label}</Txt>
        {description ? <Txt variant="caption" color={colors.muted} style={{marginTop: 2}}>{description}</Txt> : null}
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{false: colors.surfaceAlt, true: colors.primary}}
        thumbColor="#FFFFFF"
      />
    </View>
  );
}

export function Stepper({
  value,
  onChange,
  min = 0,
  max = 999999,
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
}) {
  const {colors} = useTheme();
  return (
    <View style={styles.stepper}>
      <Pressable
        onPress={() => onChange(Math.max(min, value - 1))}
        style={[styles.stepBtn, {backgroundColor: colors.surfaceAlt, borderColor: colors.border}]}>
        <Text style={[styles.stepText, {color: colors.text}]}>−</Text>
      </Pressable>
      <Text style={[styles.stepValue, {color: colors.text}]}>{value}</Text>
      <Pressable
        onPress={() => onChange(Math.min(max, value + 1))}
        style={[styles.stepBtn, {backgroundColor: colors.surfaceAlt, borderColor: colors.border}]}>
        <Text style={[styles.stepText, {color: colors.text}]}>+</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  hint: {fontSize: 12, lineHeight: 16, marginTop: 5},
  amountShell: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    minHeight: 62,
  },
  currency: {fontSize: 24, fontFamily: fonts.medium, fontWeight: '700', marginRight: 8},
  amountInput: {fontSize: 28, fontFamily: fonts.medium, fontWeight: '700', paddingVertical: 14},
  select: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    paddingHorizontal: 13,
    minHeight: 50,
  },
  selectText: {flex: 1, fontSize: 15, fontFamily: fonts.regular},
  colorDot: {width: 12, height: 12, borderRadius: 6},
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  optionText: {fontSize: 15, fontFamily: fonts.medium},
  memberHeader: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'},
  link: {fontSize: 12.5, fontFamily: fonts.medium, fontWeight: '600'},
  memberWrap: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  memberChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 6,
    paddingLeft: 6,
    paddingRight: 10,
    maxWidth: '100%',
  },
  memberName: {fontSize: 12.5, fontFamily: fonts.medium, maxWidth: 110},
  categoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  categoryName: {flex: 1, fontSize: 12.5, fontFamily: fonts.medium},
  switchRow: {flexDirection: 'row', alignItems: 'center', paddingVertical: 12},
  stepper: {flexDirection: 'row', alignItems: 'center', gap: 8},
  stepBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: {fontSize: 18, fontFamily: fonts.medium},
  stepValue: {fontSize: 16, fontFamily: fonts.medium, minWidth: 32, textAlign: 'center'},
});
