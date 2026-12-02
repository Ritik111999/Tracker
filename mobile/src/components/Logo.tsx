import React from 'react';
import {StyleSheet, Text, View} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {Waves} from 'lucide-react-native';
import {useTheme} from '../theme';
import {Txt} from './ui';

export function Logo({size = 56, showWordmark = true}: {size?: number; showWordmark?: boolean}) {
  const {colors} = useTheme();
  return (
    <View style={styles.row}>
      <LinearGradient
        colors={['#0F766E', '#0EA5A4']}
        start={{x: 0, y: 0}}
        end={{x: 1, y: 1}}
        style={{
          width: size,
          height: size,
          borderRadius: size * 0.32,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <Waves size={size * 0.56} color="#FFFFFF" strokeWidth={2.2} />
      </LinearGradient>
      {showWordmark ? (
        <View style={{marginLeft: 12}}>
          <Txt variant="h1" style={{letterSpacing: -0.8}}>
            Goa<Text style={{color: colors.secondary}}>Split</Text>
          </Txt>
          <Txt variant="caption" color={colors.muted} style={{letterSpacing: 2.4, marginTop: 1}}>
            SPLIT THE SUNSET
          </Txt>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {flexDirection: 'row', alignItems: 'center'},
});
