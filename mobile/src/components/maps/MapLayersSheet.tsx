import {
  Check,
  Compass,
  Globe,
  Layers,
  Map as MapIcon,
  Moon,
} from 'lucide-react-native';
import React from 'react';
import { Pressable, View } from 'react-native';

import {
  AppText,
  BottomSheet,
  Button,
  Divider,
  SwitchRow,
} from '../ui';
import { MAP_STYLES, type MapStyleId } from '../../lib/offlineMaps';
import { useTheme } from '../../theme/ThemeProvider';

interface MapLayersSheetProps {
  visible: boolean;
  onClose: () => void;
  mapStyleId: MapStyleId;
  onSelectMapStyle: (styleId: MapStyleId) => void;
  showCngStations: boolean;
  onToggleShowCng: (val: boolean) => void;
  showPetrolStations: boolean;
  onToggleShowPetrol: (val: boolean) => void;
  showExpenses: boolean;
  onToggleShowExpenses: (val: boolean) => void;
  showMembers: boolean;
  onToggleShowMembers: (val: boolean) => void;
  showGeofences: boolean;
  onToggleShowGeofences: (val: boolean) => void;
  showLandmarks: boolean;
  onToggleShowLandmarks: (val: boolean) => void;
  onOpenOfflinePacks: () => void;
}

function getStyleIcon(id: MapStyleId) {
  switch (id) {
    case 'satellite':
      return Globe;
    case 'dark':
      return Moon;
    case 'clean':
      return Compass;
    case 'standard':
    default:
      return MapIcon;
  }
}

export function MapLayersSheet({
  visible,
  onClose,
  mapStyleId,
  onSelectMapStyle,
  showCngStations,
  onToggleShowCng,
  showPetrolStations,
  onToggleShowPetrol,
  showExpenses,
  onToggleShowExpenses,
  showMembers,
  onToggleShowMembers,
  showGeofences,
  onToggleShowGeofences,
  showLandmarks,
  onToggleShowLandmarks,
  onOpenOfflinePacks,
}: MapLayersSheetProps) {
  const theme = useTheme();

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Map Type & Layers"
      subtitle="Switch map style or customize what Tracker shows on the map"
      scrollable
    >
      <View style={{ gap: theme.spacing.md, paddingBottom: theme.spacing.lg }}>
        <View style={{ gap: theme.spacing.xs }}>
          <AppText variant="caption" color={theme.colors.textMuted}>
            MAP TYPE
          </AppText>
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: theme.spacing.xs,
            }}
          >
            {MAP_STYLES.map(option => {
              const selected = option.id === mapStyleId;
              const IconComp = getStyleIcon(option.id);
              return (
                <Pressable
                  key={option.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Map type ${option.label}`}
                  onPress={() => onSelectMapStyle(option.id)}
                  style={{
                    width: '48.5%',
                    backgroundColor: selected
                      ? theme.colors.primarySoft
                      : theme.colors.surfaceMuted,
                    borderColor: selected
                      ? theme.colors.primary
                      : theme.colors.border,
                    borderRadius: 14,
                    borderWidth: selected ? 1.5 : 1,
                    padding: 10,
                    gap: 6,
                  }}
                >
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <View
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 10,
                        backgroundColor: option.accentColor,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <IconComp color="#FFFFFF" size={16} />
                    </View>
                    {selected ? (
                      <View
                        style={{
                          width: 22,
                          height: 22,
                          borderRadius: 11,
                          backgroundColor: theme.colors.primary,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Check color="#FFFFFF" size={13} />
                      </View>
                    ) : null}
                  </View>
                  <AppText variant="smallStrong">{option.label}</AppText>
                  <AppText
                    variant="caption"
                    color={theme.colors.textMuted}
                    numberOfLines={1}
                  >
                    {option.description}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </View>

        <Divider />

        <View style={{ gap: 2 }}>
          <AppText
            variant="caption"
            color={theme.colors.textMuted}
            style={{ marginBottom: 4 }}
          >
            MAP DETAILS
          </AppText>
          <SwitchRow
            title="CNG Stations (on route)"
            description="Show green CNG pumps along your active trip"
            value={showCngStations}
            onValueChange={onToggleShowCng}
          />
          <SwitchRow
            title="Petrol Pumps (on route)"
            description="Show amber Petrol stations along your active trip"
            value={showPetrolStations}
            onValueChange={onToggleShowPetrol}
          />
          <SwitchRow
            title="Trip Expense Pins"
            description="See where group & personal expenses were spent"
            value={showExpenses}
            onValueChange={onToggleShowExpenses}
          />
          <SwitchRow
            title="Live Trip Members"
            description="Show live member markers on the trip map"
            value={showMembers}
            onValueChange={onToggleShowMembers}
          />
          <SwitchRow
            title="Safety Geofence Zones"
            description="Display custom arrival and camp zones"
            value={showGeofences}
            onValueChange={onToggleShowGeofences}
          />
          <SwitchRow
            title="Highlighted Landmarks"
            description="Show curated Goa & highway city landmarks"
            value={showLandmarks}
            onValueChange={onToggleShowLandmarks}
          />
        </View>

        <Button
          icon={Layers}
          label="Offline India Map Packs"
          variant="outline"
          onPress={() => {
            onClose();
            onOpenOfflinePacks();
          }}
          fullWidth
        />
      </View>
    </BottomSheet>
  );
}
