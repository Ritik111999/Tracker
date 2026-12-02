import React from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '../../theme/ThemeProvider';

export function Divider({ verticalSpace = 0 }: { verticalSpace?: number }) {
  const theme = useTheme();

  return (
    <View
      style={[
        styles.line,
        {
          backgroundColor: theme.colors.border,
          marginVertical: verticalSpace,
        },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  line: {
    height: StyleSheet.hairlineWidth,
    width: '100%',
  },
});
