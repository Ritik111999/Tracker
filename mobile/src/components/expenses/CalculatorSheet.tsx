import React, { useState } from 'react';
import { Pressable, View } from 'react-native';

import { AppText, BottomSheet, Button } from '../ui';
import { useTheme } from '../../theme/ThemeProvider';

interface CalculatorSheetProps {
  visible: boolean;
  initialValue?: string;
  onApply: (value: string) => void;
  onClose: () => void;
}

const KEYS = [
  ['C', '(', ')', '÷'],
  ['7', '8', '9', '×'],
  ['4', '5', '6', '-'],
  ['1', '2', '3', '+'],
  ['0', '.', '⌫', '='],
];

function evaluateExpression(raw: string): number | null {
  const normalized = raw.replace(/×/g, '*').replace(/÷/g, '/').trim();
  if (!normalized || !/^[0-9+\-*/().\s]+$/.test(normalized)) {
    return null;
  }

  try {
    // Tokenize and evaluate safely without eval()
    const tokens = normalized.match(/(\d+\.?\d*|\.\d+|[+\-*/()])/g);
    if (!tokens) {
      return null;
    }
    let idx = 0;

    const parseExpr = (): number => {
      let left = parseTerm();
      while (tokens[idx] === '+' || tokens[idx] === '-') {
        const op = tokens[idx++];
        const right = parseTerm();
        left = op === '+' ? left + right : left - right;
      }
      return left;
    };

    const parseTerm = (): number => {
      let left = parseFactor();
      while (tokens[idx] === '*' || tokens[idx] === '/') {
        const op = tokens[idx++];
        const right = parseFactor();
        if (op === '/' && right === 0) {
          throw new Error('Divide by zero');
        }
        left = op === '*' ? left * right : left / right;
      }
      return left;
    };

    const parseFactor = (): number => {
      if (tokens[idx] === '+') {
        idx++;
        return parseFactor();
      }
      if (tokens[idx] === '-') {
        idx++;
        return -parseFactor();
      }
      if (tokens[idx] === '(') {
        idx++;
        const val = parseExpr();
        if (tokens[idx] === ')') {
          idx++;
        }
        return val;
      }
      const num = Number(tokens[idx++]);
      if (!Number.isFinite(num)) {
        throw new Error('Invalid number');
      }
      return num;
    };

    const result = parseExpr();
    if (idx !== tokens.length || !Number.isFinite(result)) {
      return null;
    }
    return Math.round(result * 100) / 100;
  } catch {
    return null;
  }
}

export function CalculatorSheet({
  visible,
  initialValue = '',
  onApply,
  onClose,
}: CalculatorSheetProps) {
  const theme = useTheme();
  const [expression, setExpression] = useState(initialValue);

  const preview = evaluateExpression(expression);

  const handleKey = (key: string) => {
    if (key === 'C') {
      setExpression('');
      return;
    }
    if (key === '⌫') {
      setExpression(prev => prev.slice(0, -1));
      return;
    }
    if (key === '=') {
      if (preview !== null && preview >= 0) {
        setExpression(String(preview));
      }
      return;
    }
    setExpression(prev => `${prev}${key}`);
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} title="Amount calculator">
      <View style={{ gap: theme.spacing.md }}>
        <View
          style={{
            backgroundColor: theme.colors.surfaceMuted,
            borderRadius: theme.radii.md,
            padding: theme.spacing.md,
          }}
        >
          <AppText
            variant="subheading"
            align="right"
            numberOfLines={1}
            color={theme.colors.textMuted}
          >
            {expression || '0'}
          </AppText>
          <AppText variant="display" align="right">
            {preview !== null ? preview.toFixed(2).replace(/\.00$/, '') : '—'}
          </AppText>
        </View>

        <View style={{ gap: theme.spacing.xs }}>
          {KEYS.map((row, rIdx) => (
            <View
              key={rIdx}
              style={{ flexDirection: 'row', gap: theme.spacing.xs }}
            >
              {row.map(key => {
                const isOp = ['÷', '×', '-', '+', '='].includes(key);
                return (
                  <Pressable
                    key={key}
                    onPress={() => handleKey(key)}
                    style={({ pressed }) => [
                      {
                        alignItems: 'center',
                        backgroundColor:
                          key === '='
                            ? theme.colors.primary
                            : isOp
                              ? theme.colors.primarySoft
                              : theme.colors.surfaceMuted,
                        borderRadius: theme.radii.sm,
                        flex: 1,
                        height: 48,
                        justifyContent: 'center',
                        opacity: pressed ? 0.7 : 1,
                      },
                    ]}
                  >
                    <AppText
                      variant="subheading"
                      color={
                        key === '='
                          ? theme.colors.onPrimary
                          : isOp
                            ? theme.colors.primary
                            : theme.colors.text
                      }
                    >
                      {key}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>

        <Button
          label="Use this amount"
          disabled={preview === null || preview <= 0}
          onPress={() => {
            if (preview !== null && preview > 0) {
              onApply(String(preview));
              onClose();
            }
          }}
          fullWidth
        />
      </View>
    </BottomSheet>
  );
}
