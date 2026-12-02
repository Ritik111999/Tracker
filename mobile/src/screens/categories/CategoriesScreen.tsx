import React, {useState} from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {NativeStackScreenProps} from '@react-navigation/native-stack';
import {useQueryClient} from '@tanstack/react-query';
import {ArrowLeft, Layers, Pencil, Plus, Trash2, X} from 'lucide-react-native';
import {CategoryApi} from '../../api';
import {errorMessage} from '../../api/client';
import {Category} from '../../api/types';
import {AppStackParamList} from '../../navigation/types';
import {useTrip} from '../../store/TripContext';
import {useToast} from '../../store/ToastContext';
import {useCategories, useCurrentMember} from '../../hooks/queries';
import {useTheme, fonts, radius} from '../../theme';
import {Button, Card, EmptyState, IconButton, Input, Skeleton, Txt} from '../../components/ui';
import {CategoryIcon} from '../../components/ExpenseRow';

const COLORS = [
  '#0F766E', '#2563EB', '#7C3AED', '#DB2777', '#DC2626', '#EA580C',
  '#CA8A04', '#16A34A', '#0891B2', '#4F46E5', '#9333EA', '#475569',
];
const ICONS = ['receipt', 'utensils', 'car', 'bed', 'plane', 'shopping-bag', 'gamepad-2', 'fuel', 'coffee', 'ticket', 'heart-pulse', 'more-horizontal'];

export function CategoriesScreen({navigation}: NativeStackScreenProps<AppStackParamList, 'Categories'>) {
  const {trip} = useTrip();
  const {colors} = useTheme();
  const {showToast} = useToast();
  const queryClient = useQueryClient();
  const categories = useCategories();
  const me = useCurrentMember();
  const isAdmin = me?.role === 'owner' || me?.role === 'admin';
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [name, setName] = useState('');
  const [color, setColor] = useState(COLORS[0]);
  const [icon, setIcon] = useState(ICONS[0]);
  const [saving, setSaving] = useState(false);

  const invalidate = () => {
    queryClient.invalidateQueries({queryKey: ['categories', trip?.id]});
    queryClient.invalidateQueries({queryKey: ['expenses', trip?.id]});
    queryClient.invalidateQueries({queryKey: ['dashboard', trip?.id]});
  };

  const open = (category?: Category) => {
    setEditing(category ?? null);
    setName(category?.name ?? '');
    setColor(category?.color ?? COLORS[0]);
    setIcon(category?.icon ?? ICONS[0]);
    setModalOpen(true);
  };

  const close = () => {
    setModalOpen(false);
    setEditing(null);
    setSaving(false);
  };

  const save = async () => {
    if (!name.trim()) {
      showToast('Enter a category name', 'error');
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await CategoryApi.update(trip?.id as number, editing.id, {name: name.trim(), color, icon});
      } else {
        await CategoryApi.create(trip?.id as number, {name: name.trim(), color, icon});
      }
      invalidate();
      close();
      showToast(editing ? 'Category updated' : 'Category added');
    } catch (error) {
      showToast(errorMessage(error), 'error');
    } finally {
      setSaving(false);
    }
  };

  const remove = (category: Category) => {
    Alert.alert('Remove category?', 'If it is already in use it will be archived instead of deleted.', [
      {text: 'Cancel', style: 'cancel'},
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          try {
            await CategoryApi.destroy(trip?.id as number, category.id);
            invalidate();
            showToast('Category removed');
          } catch (error) {
            showToast(errorMessage(error), 'error');
          }
        },
      },
    ]);
  };

  const tripCategories = (categories.data ?? []).filter(category => category.trip_id !== null);
  const defaultCategories = (categories.data ?? []).filter(category => category.trip_id === null);

  return (
    <SafeAreaView style={{flex: 1, backgroundColor: colors.bg}} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <IconButton onPress={() => navigation.goBack()}>
          <ArrowLeft size={20} color={colors.text} />
        </IconButton>
        <Txt variant="h2" style={{flex: 1, marginLeft: 8}}>Categories</Txt>
        {isAdmin ? (
          <IconButton onPress={() => open()} style={{backgroundColor: colors.primary}}>
            <Plus size={18} color="#FFFFFF" />
          </IconButton>
        ) : null}
      </View>
      <ScrollView contentContainerStyle={{padding: 16, paddingBottom: 50}}>
        {categories.isLoading && !categories.data ? (
          <Skeleton height={280} />
        ) : (
          <>
            <Txt variant="label" color={colors.textSoft}>Trip categories</Txt>
            <Txt variant="caption" color={colors.muted} style={{marginTop: 2, marginBottom: 10}}>
              Custom buckets for this trip. Long press a category to remove it.
            </Txt>
            {tripCategories.length === 0 ? (
              <EmptyState
                icon={Layers}
                title="No custom categories"
                description="Add a bucket for the specific things this group spends on."
                action={isAdmin ? <Button title="Add category" onPress={() => open()} /> : undefined}
                compact
              />
            ) : (
              tripCategories.map(category => (
                <Pressable key={category.id} onLongPress={() => isAdmin && remove(category)} onPress={() => isAdmin && open(category)}>
                  <Card style={{marginBottom: 8}}>
                    <View style={{flexDirection: 'row', alignItems: 'center'}}>
                      <View style={[styles.icon, {backgroundColor: `${category.color}18`}]}>
                        <CategoryIcon icon={category.icon} color={category.color} />
                      </View>
                      <Txt variant="small" style={{flex: 1, marginLeft: 12, fontFamily: fonts.medium}}>{category.name}</Txt>
                      {category.is_archived ? <Txt variant="caption" color={colors.muted}>Archived</Txt> : null}
                      {isAdmin ? <Pencil size={15} color={colors.muted} /> : null}
                    </View>
                  </Card>
                </Pressable>
              ))
            )}

            <Txt variant="label" color={colors.textSoft} style={{marginTop: 22}}>Default categories</Txt>
            <Txt variant="caption" color={colors.muted} style={{marginTop: 2, marginBottom: 10}}>
              Built-in categories shared by every trip.
            </Txt>
            {defaultCategories.map(category => (
              <Card key={category.id} style={{marginBottom: 8}}>
                <View style={{flexDirection: 'row', alignItems: 'center'}}>
                  <View style={[styles.icon, {backgroundColor: `${category.color}18`}]}>
                    <CategoryIcon icon={category.icon} color={category.color} />
                  </View>
                  <Txt variant="small" style={{flex: 1, marginLeft: 12}}>{category.name}</Txt>
                  <Txt variant="caption" color={colors.muted}>Default</Txt>
                </View>
              </Card>
            ))}
          </>
        )}
      </ScrollView>

      <Modal visible={modalOpen} transparent animationType="slide" onRequestClose={close}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{flex: 1, justifyContent: 'flex-end'}}>
          <Pressable style={{flex: 1, backgroundColor: 'rgba(0,0,0,0.35)'}} onPress={close} />
          <View style={[styles.sheet, {backgroundColor: colors.surface}]}>
            <View style={{flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'}}>
              <Txt variant="h3">{editing ? 'Edit category' : 'New category'}</Txt>
              <IconButton onPress={close}>
                <X size={18} color={colors.text} />
              </IconButton>
            </View>
            <Input label="Name" placeholder="e.g. Water sports" value={name} onChangeText={setName} />
            <Txt variant="label" color={colors.textSoft} style={{marginTop: 12, marginBottom: 8}}>Color</Txt>
            <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 10}}>
              {COLORS.map(option => (
                <Pressable
                  key={option}
                  onPress={() => setColor(option)}
                  style={[
                    styles.colorDot,
                    {backgroundColor: option},
                    color === option && {borderWidth: 3, borderColor: colors.text},
                  ]}
                />
              ))}
            </View>
            <Txt variant="label" color={colors.textSoft} style={{marginTop: 14, marginBottom: 8}}>Icon</Txt>
            <View style={{flexDirection: 'row', flexWrap: 'wrap', gap: 8}}>
              {ICONS.map(option => (
                <Pressable
                  key={option}
                  onPress={() => setIcon(option)}
                  style={[
                    styles.iconChoice,
                    {
                      backgroundColor: icon === option ? `${color}20` : colors.surfaceAlt,
                      borderColor: icon === option ? color : 'transparent',
                    },
                  ]}>
                  <CategoryIcon icon={option} color={icon === option ? color : colors.textSoft} size={19} />
                </Pressable>
              ))}
            </View>
            <Button title={editing ? 'Save changes' : 'Add category'} onPress={save} loading={saving} style={{marginTop: 18}} />
            {editing ? (
              <Button title="Remove category" variant="ghost" icon={Trash2} onPress={() => { close(); remove(editing); }} style={{marginTop: 4}} />
            ) : null}
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8},
  icon: {width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center'},
  sheet: {borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 34},
  colorDot: {width: 32, height: 32, borderRadius: 16},
  iconChoice: {width: 42, height: 42, borderRadius: 13, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center'},
});
