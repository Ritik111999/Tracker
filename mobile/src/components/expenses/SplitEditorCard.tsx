import { Check, Minus, Plus, Search, Trash2, UsersRound } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import type {
  AdditionalCharge,
  ItemPayload,
  SavedSplitGroup,
  SplitMethod,
  TripMember,
} from '../../api/types';
import { formatMinor, minorToDecimal, parseAmountToMinor } from '../../lib/money';
import type { SplitComputationResult } from '../../lib/splitCalculator';
import { useTheme } from '../../theme/ThemeProvider';
import {
  AmountInput,
  AppText,
  Avatar,
  Badge,
  BottomSheet,
  Button,
  Card,
  Chip,
  Divider,
  IconButton,
  Input,
  SearchInput,
} from '../ui';

const SPLIT_METHODS: Array<{ value: SplitMethod; label: string }> = [
  { value: 'equal', label: 'Equal' },
  { value: 'exact', label: 'Exact' },
  { value: 'percentage', label: 'Percent' },
  { value: 'shares', label: 'Shares' },
  { value: 'adjustment', label: 'Adjust' },
  { value: 'itemized', label: 'Itemized' },
  { value: 'individual', label: '1 Person' },
];

export interface ItemDraft {
  id: string;
  name: string;
  quantity: string;
  unitPrice: string;
  discount: string;
  memberIds: number[];
}

interface SplitEditorCardProps {
  members: TripMember[];
  currency: string;
  totalMinor: number | null;
  splitMethod: SplitMethod;
  onChangeSplitMethod: (method: SplitMethod) => void;
  participantIds: number[];
  onChangeParticipantIds: (ids: number[]) => void;
  exactValues: Record<number, string>;
  onChangeExactValue: (memberId: number, val: string) => void;
  percentValues: Record<number, string>;
  onChangePercentValue: (memberId: number, val: string) => void;
  shareValues: Record<number, number>;
  onChangeShareValue: (memberId: number, shares: number) => void;
  adjustmentValues: Record<number, string>;
  onChangeAdjustmentValue: (memberId: number, val: string) => void;
  items: ItemDraft[];
  onChangeItems: (items: ItemDraft[]) => void;
  cgst: string;
  sgst: string;
  serviceCharge: string;
  tip: string;
  discount: string;
  chargeDistribution: 'proportional' | 'equal';
  onChangeCharges: (patch: {
    cgst?: string;
    sgst?: string;
    serviceCharge?: string;
    tip?: string;
    discount?: string;
    chargeDistribution?: 'proportional' | 'equal';
  }) => void;
  computation: SplitComputationResult;
  savedGroups: SavedSplitGroup[];
  onApplySavedGroup: (group: SavedSplitGroup) => void;
  onSaveSplitGroup: (name: string) => void;
  error?: string;
}

export function buildItemPayloads(
  items: ItemDraft[],
  currency: string,
): ItemPayload[] {
  return items.map(item => {
    const qty = Number(item.quantity) || 1;
    const unitPriceMinor = parseAmountToMinor(item.unitPrice, currency) ?? 0;
    const discountMinor = parseAmountToMinor(item.discount || '0', currency) ?? 0;
    return {
      name: item.name.trim() || 'Item',
      quantity: qty,
      unit_price_minor: unitPriceMinor,
      discount_minor: discountMinor,
      split_method: 'equal',
      members: item.memberIds.map(member_id => ({ member_id })),
    };
  });
}

export function buildAdditionalCharges(
  charges: {
    cgst: string;
    sgst: string;
    serviceCharge: string;
    tip: string;
    chargeDistribution: 'proportional' | 'equal';
  },
  currency: string,
): AdditionalCharge[] {
  const list: AdditionalCharge[] = [];
  const entries: Array<[string, string]> = [
    ['cgst', charges.cgst],
    ['sgst', charges.sgst],
    ['service_charge', charges.serviceCharge],
    ['tip', charges.tip],
  ];
  for (const [type, raw] of entries) {
    const amt = parseAmountToMinor(raw, currency);
    if (amt && amt > 0) {
      list.push({
        type,
        amount_minor: amt,
        distribution: charges.chargeDistribution,
      });
    }
  }
  return list;
}

export function SplitEditorCard({
  members,
  currency,
  totalMinor,
  splitMethod,
  onChangeSplitMethod,
  participantIds,
  onChangeParticipantIds,
  exactValues,
  onChangeExactValue,
  percentValues,
  onChangePercentValue,
  shareValues,
  onChangeShareValue,
  adjustmentValues,
  onChangeAdjustmentValue,
  items,
  onChangeItems,
  cgst,
  sgst,
  serviceCharge,
  tip,
  discount,
  chargeDistribution,
  onChangeCharges,
  computation,
  savedGroups,
  onApplySavedGroup,
  onSaveSplitGroup,
  error,
}: SplitEditorCardProps) {
  const theme = useTheme();
  const [memberSearch, setMemberSearch] = useState('');
  const [saveGroupOpen, setSaveGroupOpen] = useState(false);
  const [groupName, setGroupName] = useState('');

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) {
      return members;
    }
    return members.filter(m => m.display_name.toLowerCase().includes(q));
  }, [memberSearch, members]);

  const toggleParticipant = (memberId: number) => {
    if (splitMethod === 'individual') {
      onChangeParticipantIds([memberId]);
      return;
    }
    onChangeParticipantIds(
      participantIds.includes(memberId)
        ? participantIds.filter(id => id !== memberId)
        : [...participantIds, memberId],
    );
  };

  const addItem = () => {
    onChangeItems([
      ...items,
      {
        id: `${Date.now()}-${items.length}`,
        name: '',
        quantity: '1',
        unitPrice: '',
        discount: '',
        memberIds:
          participantIds.length > 0
            ? participantIds
            : members.map(m => m.id),
      },
    ]);
  };

  const updateItem = (id: string, patch: Partial<ItemDraft>) => {
    onChangeItems(items.map(it => (it.id === id ? { ...it, ...patch } : it)));
  };

  const removeItem = (id: string) => {
    onChangeItems(items.filter(it => it.id !== id));
  };

  return (
    <Card style={{ gap: theme.spacing.md, marginBottom: theme.spacing.lg }}>
      <View
        style={{
          alignItems: 'center',
          flexDirection: 'row',
          justifyContent: 'space-between',
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <UsersRound color={theme.colors.primary} size={18} />
          <AppText variant="subheading">Split method</AppText>
        </View>
        <Badge
          label={computation.valid ? 'Balanced' : `${participantIds.length} selected`}
          tone={computation.valid ? 'success' : 'warning'}
        />
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: theme.spacing.xs }}
      >
        {SPLIT_METHODS.map(opt => (
          <Chip
            key={opt.value}
            label={opt.label}
            selected={splitMethod === opt.value}
            onPress={() => {
              onChangeSplitMethod(opt.value);
              if (opt.value === 'individual' && participantIds.length > 1) {
                onChangeParticipantIds([participantIds[0]]);
              }
            }}
          />
        ))}
      </ScrollView>

      {savedGroups.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: theme.spacing.xs }}
        >
          {savedGroups.map(group => (
            <Chip
              key={group.id}
              label={`Preset: ${group.name}`}
              onPress={() => onApplySavedGroup(group)}
            />
          ))}
        </ScrollView>
      ) : null}

      <View
        style={{
          alignItems: 'center',
          flexDirection: 'row',
          gap: theme.spacing.xs,
        }}
      >
        <View style={{ flex: 1 }}>
          <SearchInput
            value={memberSearch}
            onChangeText={setMemberSearch}
            placeholder="Filter members"
          />
        </View>
        {splitMethod !== 'individual' ? (
          <>
            <Button
              label="All"
              size="sm"
              variant="soft"
              onPress={() => onChangeParticipantIds(members.map(m => m.id))}
            />
            <Button
              label="None"
              size="sm"
              variant="ghost"
              onPress={() => onChangeParticipantIds([])}
            />
          </>
        ) : null}
      </View>

      {splitMethod !== 'itemized' ? (
        <View style={{ gap: theme.spacing.xs }}>
          {filteredMembers.map(member => {
            const selected = participantIds.includes(member.id);
            const shareMinor = computation.allocations[member.id];
            return (
              <View
                key={member.id}
                style={{
                  alignItems: 'center',
                  flexDirection: 'row',
                  gap: theme.spacing.sm,
                  paddingVertical: 4,
                }}
              >
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: selected }}
                  onPress={() => toggleParticipant(member.id)}
                  style={{
                    alignItems: 'center',
                    flex: 1,
                    flexDirection: 'row',
                    gap: theme.spacing.sm,
                  }}
                >
                  <View
                    style={{
                      alignItems: 'center',
                      backgroundColor: selected
                        ? theme.colors.primary
                        : 'transparent',
                      borderColor: selected
                        ? theme.colors.primary
                        : theme.colors.borderStrong,
                      borderRadius: splitMethod === 'individual' ? 12 : 7,
                      borderWidth: 1.5,
                      height: 22,
                      justifyContent: 'center',
                      width: 22,
                    }}
                  >
                    {selected ? (
                      <Check
                        color={theme.colors.onPrimary}
                        size={14}
                        strokeWidth={3}
                      />
                    ) : null}
                  </View>
                  <Avatar
                    name={member.display_name}
                    size={32}
                    uri={member.avatar_url}
                  />
                  <View style={{ flex: 1 }}>
                    <AppText variant="bodyStrong" numberOfLines={1}>
                      {member.display_name}
                    </AppText>
                    {selected && shareMinor !== undefined ? (
                      <AppText variant="caption" color={theme.colors.primary}>
                        {formatMinor(shareMinor, currency)}
                      </AppText>
                    ) : null}
                  </View>
                </Pressable>

                {selected && splitMethod === 'exact' ? (
                  <View style={{ width: 118 }}>
                    <AmountInput
                      currency={currency}
                      value={exactValues[member.id] ?? ''}
                      onChangeText={val => onChangeExactValue(member.id, val)}
                      placeholder="0.00"
                    />
                  </View>
                ) : null}

                {selected && splitMethod === 'percentage' ? (
                  <View style={{ width: 92 }}>
                    <Input
                      value={percentValues[member.id] ?? ''}
                      onChangeText={val => onChangePercentValue(member.id, val)}
                      placeholder="0%"
                      keyboardType="decimal-pad"
                    />
                  </View>
                ) : null}

                {selected && splitMethod === 'shares' ? (
                  <View
                    style={{
                      alignItems: 'center',
                      flexDirection: 'row',
                      gap: 6,
                    }}
                  >
                    <IconButton
                      accessibilityLabel="Decrease shares"
                      icon={Minus}
                      size={16}
                      variant="soft"
                      onPress={() =>
                        onChangeShareValue(
                          member.id,
                          Math.max(0, (shareValues[member.id] ?? 1) - 1),
                        )
                      }
                    />
                    <AppText variant="bodyStrong" style={{ minWidth: 20, textAlign: 'center' }}>
                      {shareValues[member.id] ?? 1}
                    </AppText>
                    <IconButton
                      accessibilityLabel="Increase shares"
                      icon={Plus}
                      size={16}
                      variant="soft"
                      onPress={() =>
                        onChangeShareValue(
                          member.id,
                          (shareValues[member.id] ?? 1) + 1,
                        )
                      }
                    />
                  </View>
                ) : null}

                {selected && splitMethod === 'adjustment' ? (
                  <View style={{ width: 118 }}>
                    <AmountInput
                      currency={currency}
                      value={adjustmentValues[member.id] ?? ''}
                      onChangeText={val =>
                        onChangeAdjustmentValue(member.id, val)
                      }
                      placeholder="+0.00"
                    />
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : (
        <View style={{ gap: theme.spacing.md }}>
          {items.map((item, idx) => (
            <Card key={item.id} tone="muted" style={{ gap: theme.spacing.sm }}>
              <View
                style={{
                  alignItems: 'center',
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                }}
              >
                <AppText variant="smallStrong">Item #{idx + 1}</AppText>
                <IconButton
                  accessibilityLabel="Remove item"
                  icon={Trash2}
                  color={theme.colors.danger}
                  size={16}
                  variant="plain"
                  onPress={() => removeItem(item.id)}
                />
              </View>
              <Input
                label="Item name"
                placeholder="Woodfired Pizza"
                value={item.name}
                onChangeText={val => updateItem(item.id, { name: val })}
              />
              <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
                <View style={{ flex: 1 }}>
                  <Input
                    label="Qty"
                    value={item.quantity}
                    onChangeText={val => updateItem(item.id, { quantity: val })}
                    keyboardType="decimal-pad"
                  />
                </View>
                <View style={{ flex: 2 }}>
                  <AmountInput
                    label="Unit price"
                    currency={currency}
                    value={item.unitPrice}
                    onChangeText={val =>
                      updateItem(item.id, { unitPrice: val })
                    }
                  />
                </View>
              </View>
              <AppText variant="caption" color={theme.colors.textMuted}>
                Shared by:
              </AppText>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {members.map(m => {
                  const chosen = item.memberIds.includes(m.id);
                  return (
                    <Chip
                      key={m.id}
                      label={m.display_name}
                      selected={chosen}
                      onPress={() =>
                        updateItem(item.id, {
                          memberIds: chosen
                            ? item.memberIds.filter(id => id !== m.id)
                            : [...item.memberIds, m.id],
                        })
                      }
                    />
                  );
                })}
              </View>
            </Card>
          ))}

          <Button
            icon={Plus}
            label="Add receipt item"
            variant="outline"
            onPress={addItem}
            fullWidth
          />

          <Divider />
          <AppText variant="smallStrong">Taxes & charges (optional)</AppText>
          <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
            <View style={{ flex: 1 }}>
              <AmountInput
                label="CGST"
                currency={currency}
                value={cgst}
                onChangeText={val => onChangeCharges({ cgst: val })}
              />
            </View>
            <View style={{ flex: 1 }}>
              <AmountInput
                label="SGST"
                currency={currency}
                value={sgst}
                onChangeText={val => onChangeCharges({ sgst: val })}
              />
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
            <View style={{ flex: 1 }}>
              <AmountInput
                label="Service / Delivery"
                currency={currency}
                value={serviceCharge}
                onChangeText={val => onChangeCharges({ serviceCharge: val })}
              />
            </View>
            <View style={{ flex: 1 }}>
              <AmountInput
                label="Tip"
                currency={currency}
                value={tip}
                onChangeText={val => onChangeCharges({ tip: val })}
              />
            </View>
          </View>
          <AmountInput
            label="Discount"
            currency={currency}
            value={discount}
            onChangeText={val => onChangeCharges({ discount: val })}
          />
          <View style={{ flexDirection: 'row', gap: theme.spacing.xs }}>
            <Chip
              label="Proportional charges"
              selected={chargeDistribution === 'proportional'}
              onPress={() =>
                onChangeCharges({ chargeDistribution: 'proportional' })
              }
            />
            <Chip
              label="Equal charges"
              selected={chargeDistribution === 'equal'}
              onPress={() => onChangeCharges({ chargeDistribution: 'equal' })}
            />
          </View>
        </View>
      )}

      {/* Live Validation & Remaining */}
      {totalMinor !== null && totalMinor > 0 ? (
        <Card tone={computation.valid ? 'success' : 'warning'}>
          <AppText
            variant="smallStrong"
            color={
              computation.valid ? theme.colors.success : theme.colors.warning
            }
          >
            {computation.valid
              ? `Split total matches ${formatMinor(totalMinor, currency)}`
              : computation.error ?? 'Check split values'}
          </AppText>
          {!computation.valid &&
          (splitMethod === 'exact' || splitMethod === 'itemized') &&
          computation.remainingMinor !== 0 ? (
            <AppText variant="caption" color={theme.colors.textMuted}>
              {computation.remainingMinor > 0
                ? `${formatMinor(computation.remainingMinor, currency)} remaining to allocate`
                : `${formatMinor(Math.abs(computation.remainingMinor), currency)} over expense total`}
            </AppText>
          ) : null}
        </Card>
      ) : null}

      {error ? (
        <AppText variant="small" color={theme.colors.danger}>
          {error}
        </AppText>
      ) : null}

      {splitMethod !== 'itemized' && participantIds.length > 0 ? (
        <Button
          icon={Search}
          label="Save member group preset"
          size="sm"
          variant="ghost"
          onPress={() => setSaveGroupOpen(true)}
        />
      ) : null}

      <BottomSheet
        visible={saveGroupOpen}
        onClose={() => setSaveGroupOpen(false)}
        title="Save split group"
      >
        <View style={{ gap: theme.spacing.md }}>
          <Input
            label="Group name"
            placeholder="Beach gang (no non-drinkers)"
            value={groupName}
            onChangeText={setGroupName}
          />
          <Button
            label="Save preset"
            onPress={() => {
              if (groupName.trim().length >= 2) {
                onSaveSplitGroup(groupName.trim());
                setGroupName('');
                setSaveGroupOpen(false);
              }
            }}
            fullWidth
          />
        </View>
      </BottomSheet>
    </Card>
  );
}

export function prefillSplitFields(
  amountMinor: number,
  memberIds: number[],
  currency: string,
): Record<number, string> {
  if (memberIds.length === 0 || amountMinor <= 0) {
    return {};
  }
  const per = Math.floor(amountMinor / memberIds.length);
  const rem = amountMinor - per * memberIds.length;
  const out: Record<number, string> = {};
  memberIds.forEach((id, idx) => {
    out[id] = minorToDecimal(per + (idx < rem ? 1 : 0), currency);
  });
  return out;
}
