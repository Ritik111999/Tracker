import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react-native';
import React, { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { api } from '../../api/endpoints';
import { queryKeys } from '../../api/queryKeys';
import {
  AppText,
  Badge,
  BottomSheet,
  Button,
  Card,
  Divider,
  ErrorState,
  IconButton,
  Input,
  LoadingView,
  Screen,
} from '../../components/ui';
import { errorMessage } from '../../lib/format';
import { categoryIcon } from '../../lib/icons';
import { useToast } from '../../providers/ToastProvider';
import { useTrips } from '../../providers/TripProvider';
import { useTheme } from '../../theme/ThemeProvider';
import type { AppScreenProps } from '../../navigation/types';

const COLOR_PRESETS = [
  '#0F766E',
  '#F97316',
  '#2563EB',
  '#7C3AED',
  '#DB2777',
  '#15803D',
  '#B45309',
  '#DC2626',
];

const ICON_PRESETS = [
  'utensils',
  'hotel',
  'car',
  'plane',
  'beer',
  'shopping-bag',
  'waves',
  'receipt',
];

export function CategoriesScreen({
  navigation,
  route,
}: AppScreenProps<'Categories'>) {
  const theme = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { tripId } = route.params;
  const { trips } = useTrips();
  const trip = trips.find(t => t.id === tripId);
  const canManage =
    (trip?.my_role === 'owner' || trip?.my_role === 'admin') &&
    !trip?.is_read_only;

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [color, setColor] = useState(COLOR_PRESETS[0]);
  const [icon, setIcon] = useState(ICON_PRESETS[0]);

  const categoriesQuery = useQuery({
    queryKey: queryKeys.categories(tripId),
    queryFn: () => api.categories.list(tripId, true),
  });

  const createMutation = useMutation({
    mutationFn: () => {
      if (name.trim().length < 2) {
        throw new Error('Category name must be at least 2 characters.');
      }
      return api.categories.create(tripId, {
        name: name.trim(),
        color,
        icon,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.categories(tripId) });
      setCreateOpen(false);
      setName('');
      toast.show('Custom category created', 'success');
    },
    onError: error => toast.show(errorMessage(error), 'error'),
  });

  const archiveMutation = useMutation({
    mutationFn: ({ id, archived }: { id: number; archived: boolean }) =>
      api.categories.update(tripId, id, { is_archived: archived }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.categories(tripId) });
      toast.show('Category updated', 'success');
    },
    onError: error => toast.show(errorMessage(error), 'error'),
  });

  const deleteCategory = (id: number, label: string) => {
    Alert.alert(`Remove "${label}"?`, 'Existing expenses keep their history.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          api.categories
            .remove(tripId, id)
            .then(() => {
              queryClient.invalidateQueries({
                queryKey: queryKeys.categories(tripId),
              });
              toast.show('Category removed', 'success');
            })
            .catch(err => toast.show(errorMessage(err), 'error')),
      },
    ]);
  };

  return (
    <Screen scroll>
      <View
        style={{
          alignItems: 'center',
          flexDirection: 'row',
          gap: theme.spacing.md,
          marginBottom: theme.spacing.lg,
        }}
      >
        <IconButton
          accessibilityLabel="Go back"
          icon={ArrowLeft}
          onPress={() => navigation.goBack()}
          variant="surface"
        />
        <View style={{ flex: 1 }}>
          <AppText variant="title">Categories</AppText>
          <AppText variant="small" color={theme.colors.textMuted}>
            {trip?.name ?? 'Trip categories'}
          </AppText>
        </View>
        {canManage ? (
          <IconButton
            accessibilityLabel="Add custom category"
            icon={Plus}
            onPress={() => setCreateOpen(true)}
            variant="primary"
          />
        ) : null}
      </View>

      {categoriesQuery.isPending ? (
        <LoadingView message="Loading categories..." />
      ) : categoriesQuery.isError ? (
        <ErrorState
          error={categoriesQuery.error}
          onRetry={() => categoriesQuery.refetch()}
        />
      ) : (
        <Card>
          {(categoriesQuery.data ?? []).map((cat, index) => {
            const Icon = categoryIcon(cat.icon);
            return (
              <View key={cat.id}>
                {index > 0 ? <Divider /> : null}
                <View
                  style={{
                    alignItems: 'center',
                    flexDirection: 'row',
                    gap: theme.spacing.md,
                    paddingVertical: theme.spacing.sm,
                  }}
                >
                  <View
                    style={{
                      alignItems: 'center',
                      backgroundColor: `${cat.color}20`,
                      borderRadius: theme.radii.sm,
                      height: 36,
                      justifyContent: 'center',
                      width: 36,
                    }}
                  >
                    <Icon color={cat.color} size={18} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText variant="bodyStrong">{cat.name}</AppText>
                    <AppText variant="caption" color={theme.colors.textMuted}>
                      {cat.is_default ? 'Default' : 'Custom'}
                    </AppText>
                  </View>
                  {cat.is_archived ? (
                    <Badge label="Archived" tone="warning" />
                  ) : null}
                  {!cat.is_default && canManage ? (
                    <View style={{ flexDirection: 'row', gap: 4 }}>
                      <Button
                        size="sm"
                        variant="soft"
                        label={cat.is_archived ? 'Restore' : 'Archive'}
                        onPress={() =>
                          archiveMutation.mutate({
                            id: cat.id,
                            archived: !cat.is_archived,
                          })
                        }
                      />
                      <IconButton
                        accessibilityLabel="Delete category"
                        icon={Trash2}
                        color={theme.colors.danger}
                        size={16}
                        variant="plain"
                        onPress={() => deleteCategory(cat.id, cat.name)}
                      />
                    </View>
                  ) : null}
                </View>
              </View>
            );
          })}
        </Card>
      )}

      <BottomSheet
        visible={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New custom category"
      >
        <View style={{ gap: theme.spacing.md }}>
          <Input
            label="Category name"
            placeholder="Scuba diving"
            value={name}
            onChangeText={setName}
            required
          />
          <View style={{ gap: 6 }}>
            <AppText variant="smallStrong">Color</AppText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {COLOR_PRESETS.map(c => (
                <Pressable
                  key={c}
                  onPress={() => setColor(c)}
                  style={{
                    backgroundColor: c,
                    borderColor:
                      color === c ? theme.colors.text : 'transparent',
                    borderRadius: 999,
                    borderWidth: 2.5,
                    height: 32,
                    width: 32,
                  }}
                />
              ))}
            </View>
          </View>
          <View style={{ gap: 6 }}>
            <AppText variant="smallStrong">Icon</AppText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {ICON_PRESETS.map(key => {
                const Icon = categoryIcon(key);
                const selected = icon === key;
                return (
                  <Pressable
                    key={key}
                    onPress={() => setIcon(key)}
                    style={{
                      alignItems: 'center',
                      backgroundColor: selected
                        ? `${color}22`
                        : theme.colors.surfaceMuted,
                      borderColor: selected ? color : theme.colors.border,
                      borderRadius: theme.radii.sm,
                      borderWidth: 1.5,
                      height: 42,
                      justifyContent: 'center',
                      width: 42,
                    }}
                  >
                    <Icon color={selected ? color : theme.colors.textMuted} size={20} />
                  </Pressable>
                );
              })}
            </View>
          </View>
          <Button
            label="Create category"
            loading={createMutation.isPending}
            onPress={() => createMutation.mutate()}
            fullWidth
          />
        </View>
      </BottomSheet>
    </Screen>
  );
}
