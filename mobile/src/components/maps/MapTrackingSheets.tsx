import {
  BellRing,
  Check,
  Eye,
  EyeOff,
  MapPin,
  Navigation,
  Pause,
  Phone,
  Play,
  Radar,
  RefreshCw,
  Route,
  Square,
  Trash2,
  X,
} from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';

import type {
  JourneyMode,
  TripGeofence,
  TripJourney,
  TripLocationAlert,
  TripMemberLocation,
} from '../../api/types';
import {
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
  SwitchRow,
} from '../ui';
import { formatDisplayDate } from '../../lib/date';
import { formatStopwatch } from '../../lib/nativeLocation';
import { formatRouteDistance, formatRouteDuration } from '../../lib/offlineMaps';
import { openMemberDialer } from '../../lib/phone';
import { useToast } from '../../providers/ToastProvider';
import type {
  ActiveJourneyState,
  QueuedJourneyItem,
} from '../../providers/TrackingProvider';
import { useTheme } from '../../theme/ThemeProvider';

export type MemberFilterMode = 'all' | 'custom' | 'none';

function formatRelativeTime(iso: string | null): string {
  if (!iso) {
    return 'No ping yet';
  }
  const diffSec = Math.max(
    0,
    Math.floor((Date.now() - new Date(iso).getTime()) / 1000),
  );
  if (diffSec < 60) {
    return diffSec <= 5 ? 'Just now' : `${diffSec}s ago`;
  }
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) {
    return `${mins}m ago`;
  }
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ago`;
}

interface MembersLocationSheetProps {
  visible: boolean;
  onClose: () => void;
  currentUserId: number | null;
  members: TripMemberLocation[];
  alerts: TripLocationAlert[];
  isSharing: boolean;
  filterMode: MemberFilterMode;
  selectedMemberIds: number[];
  onChangeFilterMode: (mode: MemberFilterMode) => void;
  onToggleSelectedMember: (memberId: number) => void;
  onToggleSharing: (enabled: boolean) => Promise<void>;
  onRefreshNow: () => Promise<void>;
  onFocusMember: (member: TripMemberLocation) => void;
  onRouteToMember: (member: TripMemberLocation) => void;
  onTriggerAlert: (member: TripMemberLocation, message?: string) => Promise<void>;
  onCancelAlert: (alertId: number) => Promise<void>;
}

export function MembersLocationSheet({
  visible,
  onClose,
  currentUserId,
  members,
  alerts,
  isSharing,
  filterMode,
  selectedMemberIds,
  onChangeFilterMode,
  onToggleSelectedMember,
  onToggleSharing,
  onRefreshNow,
  onFocusMember,
  onRouteToMember,
  onTriggerAlert,
  onCancelAlert,
}: MembersLocationSheetProps) {
  const theme = useTheme();
  const toast = useToast();
  const [ringingTarget, setRingingTarget] =
    useState<TripMemberLocation | null>(null);
  const [ringMessage, setRingMessage] = useState('');
  const [busyMemberId, setBusyMemberId] = useState<number | null>(null);
  const [togglingShare, setTogglingShare] = useState(false);

  const activeAlerts = alerts.filter(a => a.status === 'ringing');
  const sharingCount = members.filter(
    m => m.is_sharing && m.latitude !== null && m.longitude !== null,
  ).length;

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Trip members & safety alerts"
      subtitle="Share your live location, choose who appears on the map, or ring a missing friend"
      scrollable
    >
      <View style={{ gap: theme.spacing.md }}>
        <Card tone={isSharing ? 'primary' : 'default'} style={{ gap: 8 }}>
          <SwitchRow
            title="Share my location in group"
            subtitle={
              isSharing
                ? 'Active — trip members can see your position & safe zone status'
                : 'Paused — your coordinates are hidden from the group'
            }
            value={isSharing}
            disabled={togglingShare}
            onValueChange={async val => {
              setTogglingShare(true);
              try {
                await onToggleSharing(val);
              } finally {
                setTogglingShare(false);
              }
            }}
          />
          {isSharing ? (
            <Button
              icon={RefreshCw}
              label="Ping my GPS location now"
              size="sm"
              variant="soft"
              onPress={onRefreshNow}
            />
          ) : null}
        </Card>

        <View style={{ gap: 8 }}>
          <View style={styles.rowBetween}>
            <AppText variant="smallStrong">
              Show on map ({sharingCount} sharing)
            </AppText>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <Chip
                label="All"
                selected={filterMode === 'all'}
                onPress={() => onChangeFilterMode('all')}
              />
              <Chip
                label="Selected"
                selected={filterMode === 'custom'}
                onPress={() => onChangeFilterMode('custom')}
              />
              <Chip
                label="No one"
                selected={filterMode === 'none'}
                onPress={() => onChangeFilterMode('none')}
              />
            </View>
          </View>
        </View>

        {ringingTarget ? (
          <Card
            style={{
              borderColor: theme.colors.danger,
              borderWidth: 1,
              gap: theme.spacing.sm,
            }}
          >
            <View style={styles.rowBetween}>
              <AppText variant="bodyStrong" color={theme.colors.danger}>
                Ring {ringingTarget.display_name}
              </AppText>
              <IconButton
                accessibilityLabel="Cancel alert draft"
                icon={X}
                size={16}
                variant="plain"
                onPress={() => {
                  setRingingTarget(null);
                  setRingMessage('');
                }}
              />
            </View>
            <Input
              placeholder="Optional note (e.g. Meet at Anjuna parking!)"
              value={ringMessage}
              onChangeText={setRingMessage}
            />
            <Button
              icon={BellRing}
              label="Trigger sound & vibration alert"
              variant="danger"
              loading={busyMemberId === ringingTarget.member_id}
              onPress={async () => {
                setBusyMemberId(ringingTarget.member_id);
                try {
                  await onTriggerAlert(ringingTarget, ringMessage);
                  setRingingTarget(null);
                  setRingMessage('');
                } finally {
                  setBusyMemberId(null);
                }
              }}
              fullWidth
            />
          </Card>
        ) : null}

        {activeAlerts.length > 0 ? (
          <View style={{ gap: 8 }}>
            <AppText variant="smallStrong" color={theme.colors.danger}>
              Active ringing alerts
            </AppText>
            {activeAlerts.map(alert => (
              <Card
                key={alert.id}
                style={{
                  borderColor: theme.colors.danger,
                  borderWidth: 1,
                  gap: 6,
                }}
              >
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <AppText variant="bodyStrong">
                      Ringing {alert.target_member?.display_name ?? 'Member'}
                    </AppText>
                    <AppText variant="caption" color={theme.colors.textMuted}>
                      By {alert.triggered_by?.display_name ?? 'Member'} ·{' '}
                      {formatRelativeTime(alert.created_at)}
                    </AppText>
                  </View>
                  <Button
                    label="Stop"
                    size="sm"
                    variant="outline"
                    onPress={() => onCancelAlert(alert.id)}
                  />
                </View>
              </Card>
            ))}
          </View>
        ) : null}

        <Divider />

        <View style={{ gap: 10 }}>
          {members.map(member => {
            const hasCoords =
              member.is_sharing &&
              member.latitude !== null &&
              member.longitude !== null;
            const isVisibleOnMap =
              filterMode === 'all'
                ? true
                : filterMode === 'none'
                  ? false
                  : selectedMemberIds.includes(member.member_id);
            const isMe =
              currentUserId !== null && member.user_id === currentUserId;
            const canRing = !member.is_placeholder && member.user_id !== null;

            return (
              <Card key={member.member_id} style={{ gap: 10 }}>
                <View style={styles.memberRow}>
                  <Pressable
                    onPress={() => onToggleSelectedMember(member.member_id)}
                    style={[
                      styles.checkbox,
                      {
                        backgroundColor: isVisibleOnMap
                          ? theme.colors.primary
                          : theme.colors.surfaceMuted,
                        borderColor: isVisibleOnMap
                          ? theme.colors.primary
                          : theme.colors.borderStrong,
                      },
                    ]}
                  >
                    {isVisibleOnMap ? (
                      <Check color="#FFFFFF" size={14} strokeWidth={2.8} />
                    ) : (
                      <EyeOff color={theme.colors.textSubtle} size={13} />
                    )}
                  </Pressable>
                  <Avatar
                    name={member.display_name}
                    size={38}
                    uri={member.avatar_url}
                  />
                  <View style={{ flex: 1 }}>
                    <AppText variant="bodyStrong" numberOfLines={1}>
                      {member.display_name}
                      {isMe ? ' (You)' : ''}
                    </AppText>
                    <AppText variant="caption" color={theme.colors.textMuted}>
                      {hasCoords
                        ? `Live · ${formatRelativeTime(member.recorded_at)}`
                        : member.is_placeholder
                          ? 'Placeholder member'
                          : 'Not sharing location'}
                    </AppText>
                  </View>
                  <Badge
                    label={hasCoords ? 'Live' : 'Hidden'}
                    tone={hasCoords ? 'success' : 'neutral'}
                  />
                </View>

                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {hasCoords ? (
                    <>
                      <Button
                        icon={Eye}
                        label="Locate"
                        size="sm"
                        variant="soft"
                        onPress={() => {
                          onFocusMember(member);
                          onClose();
                        }}
                        style={{ flex: 1, minWidth: 86 }}
                      />
                      <Button
                        icon={Navigation}
                        label="Route"
                        size="sm"
                        variant="outline"
                        onPress={() => {
                          onRouteToMember(member);
                          onClose();
                        }}
                        style={{ flex: 1, minWidth: 86 }}
                      />
                    </>
                  ) : null}
                  {!isMe && member.mobile ? (
                    <Button
                      icon={Phone}
                      label="Call"
                      size="sm"
                      variant="outline"
                      onPress={() =>
                        openMemberDialer(
                          member.display_name,
                          member.mobile,
                          msg => toast.show(msg, 'error'),
                        )
                      }
                      style={{ flex: hasCoords ? 1 : undefined, minWidth: 80 }}
                    />
                  ) : null}
                  {canRing ? (
                    <Button
                      icon={BellRing}
                      label={isMe ? 'Test ring' : 'Ring'}
                      size="sm"
                      variant="danger"
                      onPress={() => setRingingTarget(member)}
                      style={{ flex: hasCoords ? 1 : undefined, minWidth: 84 }}
                    />
                  ) : null}
                </View>
              </Card>
            );
          })}
        </View>
      </View>
    </BottomSheet>
  );
}

interface JourneyTrackerSheetProps {
  visible: boolean;
  onClose: () => void;
  tripId: number;
  activeJourney: ActiveJourneyState | null;
  activeDistanceMeters: number;
  activeElapsedSeconds: number;
  savedJourneys: TripJourney[];
  queuedJourneys: QueuedJourneyItem[];
  selectedJourneyId: number | string | null;
  onStartJourney: (mode: JourneyMode) => Promise<void>;
  onPauseJourney: () => void;
  onResumeJourney: () => void;
  onSaveJourney: (title: string, notes?: string) => Promise<void>;
  onDiscardJourney: () => Promise<void>;
  onSelectJourney: (journey: TripJourney | QueuedJourneyItem) => void;
  onDeleteJourney: (journeyId: number) => Promise<void>;
}

export function JourneyTrackerSheet({
  visible,
  onClose,
  tripId,
  activeJourney,
  activeDistanceMeters,
  activeElapsedSeconds,
  savedJourneys,
  queuedJourneys,
  selectedJourneyId,
  onStartJourney,
  onPauseJourney,
  onResumeJourney,
  onSaveJourney,
  onDiscardJourney,
  onSelectJourney,
  onDeleteJourney,
}: JourneyTrackerSheetProps) {
  const theme = useTheme();
  const [mode, setMode] = useState<JourneyMode>('driving');
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const isRecordingThisTrip =
    activeJourney !== null && activeJourney.tripId === tripId;
  const tripQueued = queuedJourneys.filter(q => q.tripId === tripId);

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Trip journey tracker"
      subtitle="Record GPS paths on the map, even offline or in background"
      scrollable
    >
      <View style={{ gap: theme.spacing.md }}>
        {isRecordingThisTrip && activeJourney ? (
          <Card tone="primary" style={{ gap: theme.spacing.sm }}>
            <View style={styles.rowBetween}>
              <Badge
                label={activeJourney.isPaused ? 'PAUSED' : 'RECORDING LIVE'}
                tone={activeJourney.isPaused ? 'warning' : 'success'}
              />
              <AppText variant="caption" color={theme.colors.textMuted}>
                {activeJourney.points.length} GPS pts
              </AppText>
            </View>

            <View style={{ flexDirection: 'row', gap: 16 }}>
              <View>
                <AppText variant="caption" color={theme.colors.textMuted}>
                  Duration
                </AppText>
                <AppText variant="heading">
                  {formatStopwatch(activeElapsedSeconds)}
                </AppText>
              </View>
              <View>
                <AppText variant="caption" color={theme.colors.textMuted}>
                  Distance
                </AppText>
                <AppText variant="heading">
                  {formatRouteDistance(activeDistanceMeters)}
                </AppText>
              </View>
            </View>

            <View style={{ flexDirection: 'row', gap: 8 }}>
              {activeJourney.isPaused ? (
                <Button
                  icon={Play}
                  label="Resume"
                  size="sm"
                  onPress={onResumeJourney}
                  style={{ flex: 1 }}
                />
              ) : (
                <Button
                  icon={Pause}
                  label="Pause"
                  size="sm"
                  variant="soft"
                  onPress={onPauseJourney}
                  style={{ flex: 1 }}
                />
              )}
              <Button
                icon={Trash2}
                label="Discard"
                size="sm"
                variant="outline"
                onPress={onDiscardJourney}
                style={{ flex: 1 }}
              />
            </View>

            <Divider />

            <Input
              placeholder="Journey title (e.g. Anjuna to Chapora ride)"
              value={title}
              onChangeText={setTitle}
            />
            <Input
              placeholder="Notes (optional)"
              value={notes}
              onChangeText={setNotes}
            />
            <Button
              icon={Square}
              label="Stop & Save Journey"
              loading={saving}
              onPress={async () => {
                setSaving(true);
                try {
                  await onSaveJourney(
                    title.trim() || `Trip ${activeJourney.mode} route`,
                    notes,
                  );
                  setTitle('');
                  setNotes('');
                } finally {
                  setSaving(false);
                }
              }}
              fullWidth
            />
          </Card>
        ) : (
          <Card style={{ gap: theme.spacing.sm }}>
            <AppText variant="smallStrong">Record a new journey</AppText>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {(
                [
                  { key: 'driving', label: 'Drive' },
                  { key: 'bike', label: 'Bike' },
                  { key: 'walking', label: 'Walk' },
                ] as const
              ).map(opt => (
                <Chip
                  key={opt.key}
                  label={opt.label}
                  selected={mode === opt.key}
                  onPress={() => setMode(opt.key)}
                />
              ))}
            </View>
            <Button
              icon={Route}
              label="Start Recording Journey"
              onPress={() => onStartJourney(mode)}
              fullWidth
            />
          </Card>
        )}

        {tripQueued.length > 0 ? (
          <View style={{ gap: 8 }}>
            <AppText variant="smallStrong">
              Pending sync ({tripQueued.length})
            </AppText>
            {tripQueued.map(item => (
              <Card key={item.uuid} style={{ gap: 6 }}>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <AppText variant="bodyStrong">{item.title}</AppText>
                    <AppText variant="caption" color={theme.colors.textMuted}>
                      {formatRouteDistance(item.distanceMeters)} ·{' '}
                      {formatRouteDuration(item.durationSeconds)} · Queued
                      offline
                    </AppText>
                  </View>
                  <Button
                    label="Show"
                    size="sm"
                    variant="soft"
                    onPress={() => {
                      onSelectJourney(item);
                      onClose();
                    }}
                  />
                </View>
              </Card>
            ))}
          </View>
        ) : null}

        <Divider />
        <AppText variant="smallStrong">
          Saved trip journeys ({savedJourneys.length})
        </AppText>

        {savedJourneys.length === 0 ? (
          <AppText variant="small" color={theme.colors.textMuted}>
            No journeys saved yet. Start recording to save routes on this map.
          </AppText>
        ) : (
          savedJourneys.map(journey => {
            const isSelected = selectedJourneyId === journey.id;
            return (
              <Card
                key={journey.id}
                tone={isSelected ? 'primary' : 'default'}
                style={{ gap: 8 }}
              >
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <AppText variant="bodyStrong">{journey.title}</AppText>
                    <AppText variant="caption" color={theme.colors.textMuted}>
                      {formatRouteDistance(journey.distance_meters)} ·{' '}
                      {formatRouteDuration(journey.duration_seconds)} ·{' '}
                      {journey.points_count} pts
                    </AppText>
                    <AppText variant="caption" color={theme.colors.textSubtle}>
                      {journey.creator?.display_name ?? 'Member'}
                      {journey.started_at
                        ? ` · ${formatDisplayDate(journey.started_at)}`
                        : ''}
                    </AppText>
                  </View>
                  <Badge label={journey.mode} tone="info" />
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Button
                    icon={MapPin}
                    label={isSelected ? 'Showing' : 'View on map'}
                    size="sm"
                    variant={isSelected ? 'primary' : 'soft'}
                    onPress={() => {
                      onSelectJourney(journey);
                      onClose();
                    }}
                    style={{ flex: 1 }}
                  />
                  <Button
                    icon={Trash2}
                    label="Delete"
                    size="sm"
                    variant="outline"
                    onPress={() => onDeleteJourney(journey.id)}
                  />
                </View>
              </Card>
            );
          })
        )}
      </View>
    </BottomSheet>
  );
}

interface GeofencesSheetProps {
  visible: boolean;
  onClose: () => void;
  geofences: TripGeofence[];
  draftCenter: { latitude: number; longitude: number } | null;
  onStartPickOnMap: () => void;
  onCreateGeofence: (input: {
    name: string;
    latitude: number;
    longitude: number;
    radius_meters: number;
    notify_on_enter: boolean;
    notify_on_exit: boolean;
  }) => Promise<void>;
  onToggleGeofence: (geofence: TripGeofence, isActive: boolean) => Promise<void>;
  onDeleteGeofence: (geofenceId: number) => Promise<void>;
  onFocusGeofence: (geofence: TripGeofence) => void;
}

export function GeofencesSheet({
  visible,
  onClose,
  geofences,
  draftCenter,
  onStartPickOnMap,
  onCreateGeofence,
  onToggleGeofence,
  onDeleteGeofence,
  onFocusGeofence,
}: GeofencesSheetProps) {
  const theme = useTheme();
  const [name, setName] = useState('');
  const [radiusMeters, setRadiusMeters] = useState(500);
  const [notifyEnter, setNotifyEnter] = useState(true);
  const [notifyExit, setNotifyExit] = useState(true);
  const [saving, setSaving] = useState(false);

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Geofences & safe zones"
      subtitle="Get notified when trip members enter or leave a meetup zone"
      scrollable
    >
      <View style={{ gap: theme.spacing.md }}>
        <Card style={{ gap: theme.spacing.sm }}>
          <View style={styles.rowBetween}>
            <AppText variant="smallStrong">Create geofence zone</AppText>
            <Button
              icon={MapPin}
              label={draftCenter ? 'Change spot' : 'Pick on map'}
              size="sm"
              variant="soft"
              onPress={onStartPickOnMap}
            />
          </View>

          {draftCenter ? (
            <AppText variant="caption" color={theme.colors.primary}>
              Selected center: {draftCenter.latitude.toFixed(4)},{' '}
              {draftCenter.longitude.toFixed(4)}
            </AppText>
          ) : (
            <AppText variant="caption" color={theme.colors.textMuted}>
              Uses current map center unless you tap “Pick on map”.
            </AppText>
          )}

          <Input
            placeholder="Zone name (e.g. Casa Anjuna Resort)"
            value={name}
            onChangeText={setName}
          />

          <View style={{ gap: 6 }}>
            <AppText variant="caption" color={theme.colors.textMuted}>
              Radius
            </AppText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {[200, 500, 1000, 2000].map(r => (
                <Chip
                  key={r}
                  label={r >= 1000 ? `${r / 1000} km` : `${r} m`}
                  selected={radiusMeters === r}
                  onPress={() => setRadiusMeters(r)}
                />
              ))}
            </View>
          </View>

          <SwitchRow
            title="Notify when member enters"
            value={notifyEnter}
            onValueChange={setNotifyEnter}
          />
          <SwitchRow
            title="Notify when member leaves"
            value={notifyExit}
            onValueChange={setNotifyExit}
          />

          <Button
            icon={Radar}
            label="Save Safe Zone"
            loading={saving}
            disabled={!name.trim() || !draftCenter}
            onPress={async () => {
              if (!draftCenter || !name.trim()) {
                return;
              }
              setSaving(true);
              try {
                await onCreateGeofence({
                  name: name.trim(),
                  latitude: draftCenter.latitude,
                  longitude: draftCenter.longitude,
                  radius_meters: radiusMeters,
                  notify_on_enter: notifyEnter,
                  notify_on_exit: notifyExit,
                });
                setName('');
              } finally {
                setSaving(false);
              }
            }}
            fullWidth
          />
        </Card>

        <Divider />
        <AppText variant="smallStrong">
          Trip geofences ({geofences.length})
        </AppText>

        {geofences.length === 0 ? (
          <AppText variant="small" color={theme.colors.textMuted}>
            No geofences yet. Drop a zone around your hotel, beach or meetup
            point.
          </AppText>
        ) : (
          geofences.map(fence => (
            <Card key={fence.id} style={{ gap: 8 }}>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <AppText variant="bodyStrong">{fence.name}</AppText>
                  <AppText variant="caption" color={theme.colors.textMuted}>
                    {fence.radius_meters >= 1000
                      ? `${(fence.radius_meters / 1000).toFixed(1)} km`
                      : `${fence.radius_meters} m`}{' '}
                    radius · {fence.notify_on_enter ? 'Enter ' : ''}
                    {fence.notify_on_exit ? 'Exit' : ''}
                  </AppText>
                </View>
                <Switch
                  value={fence.is_active}
                  onValueChange={val => onToggleGeofence(fence, val)}
                  thumbColor={
                    fence.is_active ? theme.colors.primary : theme.colors.surface
                  }
                  trackColor={{
                    false: theme.colors.borderStrong,
                    true: theme.colors.primarySoft,
                  }}
                />
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button
                  icon={MapPin}
                  label="Show zone"
                  size="sm"
                  variant="soft"
                  onPress={() => {
                    onFocusGeofence(fence);
                    onClose();
                  }}
                  style={{ flex: 1 }}
                />
                <Button
                  icon={Trash2}
                  label="Delete"
                  size="sm"
                  variant="outline"
                  onPress={() => onDeleteGeofence(fence.id)}
                />
              </View>
            </Card>
          ))
        )}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  rowBetween: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'space-between',
  },
  memberRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
  },
  checkbox: {
    alignItems: 'center',
    borderRadius: 8,
    borderWidth: 1.5,
    height: 24,
    justifyContent: 'center',
    width: 24,
  },
});
