import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { resolveAssetUrl } from '../../api/client';
import { initials } from '../../lib/format';
import { useTheme } from '../../theme/ThemeProvider';
import { AppText } from './AppText';

interface AvatarProps {
  name?: string | null;
  uri?: string | null;
  size?: number;
}

export function Avatar({ name, uri, size = 40 }: AvatarProps) {
  const theme = useTheme();
  const [failed, setFailed] = useState(false);
  const resolvedUri = resolveAssetUrl(uri);

  useEffect(() => {
    setFailed(false);
  }, [resolvedUri]);

  const tones = [
    [theme.colors.primarySoft, theme.colors.primary],
    [theme.colors.secondarySoft, theme.colors.secondary],
    [theme.colors.infoSoft, theme.colors.info],
    [theme.colors.successSoft, theme.colors.success],
    [theme.colors.warningSoft, theme.colors.warning],
    [theme.colors.dangerSoft, theme.colors.danger],
  ];
  const seed = [...(name ?? 'GoaSplit')].reduce(
    (sum, character) => sum + character.charCodeAt(0),
    0,
  );
  const [background, foreground] = tones[seed % tones.length];
  const shape = {
    borderRadius: size / 2,
    height: size,
    width: size,
  };

  if (resolvedUri && !failed) {
    return (
      <Image
        accessibilityIgnoresInvertColors
        onError={() => setFailed(true)}
        source={{ uri: resolvedUri }}
        style={[styles.image, shape, { backgroundColor: background }]}
      />
    );
  }

  return (
    <View style={[styles.fallback, shape, { backgroundColor: background }]}>
      <AppText
        style={{ fontSize: Math.max(11, size * 0.34), fontWeight: '700' }}
        color={foreground}
      >
        {initials(name)}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: {
    resizeMode: 'cover',
  },
});
