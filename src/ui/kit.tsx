import Ionicons from '@expo/vector-icons/Ionicons';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import type { ComponentProps, ReactNode } from 'react';
import { useEffect, useState } from 'react';
import {
  Keyboard, Pressable, ScrollView, type StyleProp, Switch, Text, TextInput, type TextInputProps, type TextProps, View, type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatAmount, parseAmount } from '../core/money';
import { dayOf, longDay } from '../core/time';
import { fonts, purposeColour, useTheme } from './theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];
export const Icon = Ionicons;

const VARIANTS = {
  title: { fontFamily: fonts.display, fontSize: 28, lineHeight: 34 },
  heading: { fontFamily: fonts.heading, fontSize: 19, lineHeight: 25 },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 23 },
  strong: { fontFamily: fonts.strong, fontSize: 16, lineHeight: 23 },
  small: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
} as const;

export function T({ variant = 'body', muted, colour, style, ...props }: TextProps & {
  variant?: keyof typeof VARIANTS; muted?: boolean; colour?: string;
}) {
  const theme = useTheme();
  return <Text {...props} style={[VARIANTS[variant], { color: colour ?? (muted ? theme.muted : theme.ink) }, style]} />;
}

/** Figures of equal width, so amounts line up down a list. */
export function Money({ children, style, ...props }: ComponentProps<typeof T>) {
  return <T variant="strong" {...props} style={[{ fontVariant: ['tabular-nums'] }, style]}>{children}</T>;
}

/** The app draws edge to edge, so Android no longer makes room for the keyboard itself. */
function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    // The height leaves out the navigation bar, which the footer's own padding already covers.
    const shown = Keyboard.addListener('keyboardDidShow', (event) => setHeight(event.endCoordinates.height));
    const hidden = Keyboard.addListener('keyboardDidHide', () => setHeight(0));
    return () => { shown.remove(); hidden.remove(); };
  }, []);
  return height;
}

export function Screen({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  return (
    <View style={{ flex: 1, backgroundColor: theme.ground, paddingBottom: keyboard }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 20, paddingBottom: footer ? 24 : insets.bottom + 32, gap: 24 }}>
        {children}
      </ScrollView>
      {footer && (
        <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: insets.bottom + 12, gap: 8, borderTopWidth: 1, borderColor: theme.line }}>
          {footer}
        </View>
      )}
    </View>
  );
}

export function Section({ title, action, children }: { title?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      {title && (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 32 }}>
          <T variant="heading" accessibilityRole="header">{title}</T>
          {action}
        </View>
      )}
      {children}
    </View>
  );
}

export function Button({ label, onPress, kind = 'primary', disabled, icon }: {
  label: string; onPress: () => void; kind?: 'primary' | 'plain' | 'danger'; disabled?: boolean; icon?: IconName;
}) {
  const theme = useTheme();
  const filled = kind === 'primary';
  const colour = filled ? theme.onAccent : kind === 'danger' ? theme.warning : theme.accent;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      android_ripple={{ color: theme.line }}
      style={{
        minHeight: 50, borderRadius: 8, paddingHorizontal: 20, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center',
        backgroundColor: filled ? theme.accent : 'transparent', opacity: disabled ? 0.45 : 1, overflow: 'hidden',
      }}>
      {icon && <Icon name={icon} size={20} color={colour} />}
      <T variant="strong" colour={colour}>{label}</T>
    </Pressable>
  );
}

/** A small text button beside other content. */
export function LinkButton({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={12} style={{ paddingVertical: 4 }}>
      <T variant="strong" colour={theme.accent}>{label}</T>
    </Pressable>
  );
}

export function Row({ title, detail, value, valueDetail, left, right, onPress, struck, accessibilityLabel }: {
  title: string; detail?: string | null; value?: string; valueDetail?: string; left?: ReactNode; right?: ReactNode;
  onPress?: () => void; struck?: boolean; accessibilityLabel?: string;
}) {
  const theme = useTheme();
  const strike = struck ? ({ textDecorationLine: 'line-through' } as const) : undefined;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={accessibilityLabel}
      android_ripple={{ color: theme.line }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 9, borderBottomWidth: 1, borderColor: theme.line }}>
      {left}
      <View style={{ flex: 1 }}>
        <T variant="strong" numberOfLines={2} style={strike}>{title}</T>
        {!!detail && <T variant="small" muted numberOfLines={2}>{detail}</T>}
      </View>
      {(value || valueDetail) && (
        <View style={{ alignItems: 'flex-end' }}>
          {value && <Money style={strike}>{value}</Money>}
          {valueDetail && <T variant="small" muted>{valueDetail}</T>}
        </View>
      )}
      {right}
    </Pressable>
  );
}

export const Chevron = () => <Icon name="chevron-forward" size={18} color={useTheme().muted} />;

export function Swatch({ colour }: { colour: number | null | undefined }) {
  const theme = useTheme();
  return <View style={{ width: 6, height: 28, borderRadius: 1, backgroundColor: purposeColour(theme, colour) }} />;
}

export function Field({ label, hint, error, style, ...props }: TextInputProps & { label: string; hint?: string; error?: string | null }) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <T variant="small" muted>{label}</T>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={theme.muted}
        cursorColor={theme.accent}
        selectionColor={theme.accent}
        {...props}
        onFocus={(event) => { setFocused(true); props.onFocus?.(event); }}
        onBlur={(event) => { setFocused(false); props.onBlur?.(event); }}
        style={[{
          fontFamily: fonts.body, fontSize: 17, color: theme.ink, backgroundColor: theme.surface, minHeight: 50,
          borderRadius: 8, borderWidth: 2, borderColor: error ? theme.warning : focused ? theme.accent : theme.line, paddingHorizontal: 14,
        }, style]}
      />
      {(error || hint) && <T variant="small" colour={error ? theme.warning : theme.muted}>{error ?? hint}</T>}
    </View>
  );
}

/** Holds what is typed. Read it with `readAmount`. */
export function AmountField({ label = 'Amount (KSh)', big, ...props }: Omit<ComponentProps<typeof Field>, 'label'> & { label?: string; big?: boolean }) {
  return (
    <Field
      label={label}
      keyboardType="decimal-pad"
      placeholder="0"
      {...props}
      style={big ? { fontFamily: fonts.display, fontSize: 32, minHeight: 68 } : undefined}
    />
  );
}

/** Cents, or null when the text is not an amount above zero. */
export const readAmount = (text: string): number | null => parseAmount(text) || null;
export const amountText = (cents: number | null | undefined) => (cents ? formatAmount(cents) : '');

export function DateField({ label, value, onChange, min }: { label: string; value: string; onChange: (day: string) => void; min?: string }) {
  const theme = useTheme();
  // The picker works in the phone's time zone; noon keeps the day the same whichever zone that is.
  const toDate = (day: string) => {
    const [y, m, d] = day.split('-').map(Number);
    return new Date(y, m - 1, d, 12);
  };
  const open = () =>
    DateTimePickerAndroid.open({
      value: toDate(value),
      minimumDate: min ? toDate(min) : undefined,
      onValueChange: (_event, date) => {
        const pad = (n: number) => String(n).padStart(2, '0');
        onChange(`${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`);
      },
    });
  return (
    <View style={{ gap: 6 }}>
      <T variant="small" muted>{label}</T>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${longDay(value)}`}
        onPress={open}
        style={{
          flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 50, borderRadius: 8,
          borderWidth: 2, borderColor: theme.line, backgroundColor: theme.surface, paddingHorizontal: 14,
        }}>
        <T>{longDay(value)}</T>
        <Icon name="calendar-outline" size={20} color={theme.muted} />
      </Pressable>
    </View>
  );
}

export const today = () => dayOf(Date.now());

export interface Option<V> {
  value: V;
  label: string;
  colour?: number | null;
}

export function Choices<V extends string | number>({ options, value, onChange, children }: {
  options: Option<V>[]; value: V | null; onChange: (value: V) => void; children?: ReactNode;
}) {
  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map((option) => (
        <Chip key={option.value} label={option.label} colour={option.colour} selected={option.value === value} onPress={() => onChange(option.value)} />
      ))}
      {children}
    </View>
  );
}

export function Chip({ label, selected, onPress, colour, icon }: {
  label: string; selected: boolean; onPress: () => void; colour?: number | null; icon?: IconName;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={{
        flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 46, paddingHorizontal: 14, borderRadius: 8,
        borderWidth: 2, borderColor: selected ? theme.accent : theme.line, backgroundColor: selected ? theme.tint : theme.surface,
      }}>
      {colour !== undefined && <View style={{ width: 6, height: 18, borderRadius: 1, backgroundColor: purposeColour(theme, colour) }} />}
      {icon && <Icon name={icon} size={18} color={theme.muted} />}
      <T variant="strong">{label}</T>
    </Pressable>
  );
}

/** A larger choice that needs a line of explanation. */
export function OptionCard({ title, detail, selected, onPress }: { title: string; detail: string; selected: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={{
        flexDirection: 'row', gap: 12, padding: 16, borderRadius: 8, borderWidth: 2,
        borderColor: selected ? theme.accent : theme.line, backgroundColor: selected ? theme.tint : theme.surface,
      }}>
      <Icon name={selected ? 'radio-button-on' : 'radio-button-off'} size={22} color={selected ? theme.accent : theme.muted} />
      <View style={{ flex: 1, gap: 2 }}>
        <T variant="strong">{title}</T>
        <T variant="small" muted>{detail}</T>
      </View>
    </Pressable>
  );
}

export function Toggle({ label, detail, value, onChange }: { label: string; detail?: string; value: boolean; onChange: (value: boolean) => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={label}
      onPress={() => onChange(!value)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8 }}>
      <View style={{ flex: 1 }}>
        <T variant="strong">{label}</T>
        {detail && <T variant="small" muted>{detail}</T>}
      </View>
      <View pointerEvents="none" importantForAccessibility="no-hide-descendants">
        <Switch value={value} trackColor={{ true: theme.accent, false: theme.line }} thumbColor="#FFFFFF" />
      </View>
    </Pressable>
  );
}

export function Empty({ title, detail, children, style }: { title: string; detail: string; children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ paddingVertical: 20, gap: 6 }, style]}>
      <T variant="heading">{title}</T>
      <T muted>{detail}</T>
      {children}
    </View>
  );
}
