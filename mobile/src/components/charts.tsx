import React from 'react';
import {StyleSheet, View} from 'react-native';
import Svg, {Circle, G, Line, Path, Rect} from 'react-native-svg';
import {useTheme} from '../theme';
import {Txt} from './ui';

export function DonutChart({
  data,
  size = 150,
  thickness = 18,
  centerTitle,
  centerSubtitle,
}: {
  data: Array<{label: string; value: number; color: string}>;
  size?: number;
  thickness?: number;
  centerTitle?: string;
  centerSubtitle?: string;
}) {
  const {colors} = useTheme();
  const total = data.reduce((sum, row) => sum + Math.max(0, row.value), 0);
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <View style={{width: size, height: size, alignItems: 'center', justifyContent: 'center'}}>
      <Svg width={size} height={size}>
        <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={colors.surfaceAlt}
            strokeWidth={thickness}
            fill="transparent"
          />
          {total > 0
            ? data.map((row, index) => {
                const fraction = Math.max(0, row.value) / total;
                const length = fraction * circumference;
                const dash = `${Math.max(0, length - 2)} ${circumference}`;
                const circle = (
                  <Circle
                    key={`${row.label}-${index}`}
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    stroke={row.color}
                    strokeWidth={thickness}
                    strokeDasharray={dash}
                    strokeDashoffset={-offset}
                    strokeLinecap="round"
                    fill="transparent"
                  />
                );
                offset += length;
                return circle;
              })
            : null}
        </G>
      </Svg>
      <View style={StyleSheet.absoluteFill as object} pointerEvents="none">
        <View style={styles.donutCenter}>
          {centerTitle ? <Txt variant="h3" center numberOfLines={1}>{centerTitle}</Txt> : null}
          {centerSubtitle ? (
            <Txt variant="caption" color={colors.muted} center numberOfLines={1}>
              {centerSubtitle}
            </Txt>
          ) : null}
        </View>
      </View>
    </View>
  );
}

export function BarChart({
  data,
  height = 120,
  barColor,
  highlightColor,
}: {
  data: Array<{label: string; value: number; highlight?: boolean}>;
  height?: number;
  barColor?: string;
  highlightColor?: string;
}) {
  const {colors} = useTheme();
  const max = Math.max(1, ...data.map(row => row.value));
  return (
    <View>
      <View style={[styles.barArea, {height}]}>
        {data.map((row, index) => {
          const barHeight = Math.max(3, (row.value / max) * (height - 16));
          return (
            <View key={`${row.label}-${index}`} style={styles.barColumn}>
              <View
                style={{
                  width: '68%',
                  maxWidth: 26,
                  height: barHeight,
                  borderRadius: 6,
                  backgroundColor:
                    row.value === 0
                      ? colors.surfaceAlt
                      : row.highlight
                      ? highlightColor ?? colors.secondary
                      : barColor ?? colors.primary,
                }}
              />
            </View>
          );
        })}
      </View>
      <View style={styles.barLabels}>
        {data.map((row, index) => (
          <View key={`label-${row.label}-${index}`} style={styles.barLabelCell}>
            <Txt variant="caption" color={colors.muted} numberOfLines={1} style={{fontSize: 9.5}}>
              {row.label}
            </Txt>
          </View>
        ))}
      </View>
    </View>
  );
}

export function LineChart({
  values,
  height = 120,
  color,
  fill = true,
}: {
  values: number[];
  height?: number;
  color?: string;
  fill?: boolean;
}) {
  const {colors} = useTheme();
  const width = 300;
  const max = Math.max(1, ...values);
  const min = Math.min(0, ...values);
  const spread = Math.max(1, max - min);
  const stepX = values.length > 1 ? width / (values.length - 1) : width;
  const points = values.map((value, index) => {
    const x = index * stepX;
    const y = height - 8 - ((value - min) / spread) * (height - 20);
    return {x, y};
  });
  const line = points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ');
  const area = `${line} L ${width} ${height} L 0 ${height} Z`;
  return (
    <View style={{height}}>
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        {[0.25, 0.5, 0.75].map(ratio => (
          <Line
            key={ratio}
            x1={0}
            x2={width}
            y1={height * ratio}
            y2={height * ratio}
            stroke={colors.border}
            strokeWidth={1}
            strokeDasharray="4 6"
          />
        ))}
        {fill && points.length > 1 ? (
          <Path d={area} fill={color ?? colors.primary} fillOpacity={0.12} />
        ) : null}
        <Path d={line} stroke={color ?? colors.primary} strokeWidth={2.5} fill="none" strokeLinejoin="round" />
        {points.length > 0 ? (
          <Circle
            cx={points[points.length - 1].x}
            cy={points[points.length - 1].y}
            r={4}
            fill={color ?? colors.primary}
          />
        ) : null}
      </Svg>
    </View>
  );
}

export function Sparkline({values, color, height = 34}: {values: number[]; color?: string; height?: number}) {
  const {colors} = useTheme();
  const width = 90;
  const max = Math.max(1, ...values);
  const stepX = values.length > 1 ? width / (values.length - 1) : width;
  const path = values
    .map((value, index) => {
      const x = index * stepX;
      const y = height - 4 - (value / max) * (height - 8);
      return `${index === 0 ? 'M' : 'L'} ${x} ${y}`;
    })
    .join(' ');
  return (
    <Svg width={width} height={height}>
      <Path d={path} stroke={color ?? colors.primary} strokeWidth={2} fill="none" />
    </Svg>
  );
}

export function Legend({
  data,
}: {
  data: Array<{label: string; value: string; color: string}>;
}) {
  const {colors} = useTheme();
  return (
    <View style={{gap: 8}}>
      {data.map(row => (
        <View key={row.label} style={styles.legendRow}>
          <View style={[styles.legendDot, {backgroundColor: row.color}]} />
          <Txt variant="small" color={colors.textSoft} style={{flex: 1}} numberOfLines={1}>
            {row.label}
          </Txt>
          <Txt variant="small" style={{fontFamily: 'sans-serif-medium'}}>{row.value}</Txt>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  donutCenter: {flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28},
  barArea: {flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 3},
  barColumn: {flex: 1, alignItems: 'center', justifyContent: 'flex-end'},
  barLabels: {flexDirection: 'row', marginTop: 6, gap: 3},
  barLabelCell: {flex: 1, alignItems: 'center'},
  legendRow: {flexDirection: 'row', alignItems: 'center', gap: 8},
  legendDot: {width: 9, height: 9, borderRadius: 5},
});
