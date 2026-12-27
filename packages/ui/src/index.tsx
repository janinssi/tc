import { LinearGradient } from 'expo-linear-gradient';
import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export const colors = {
  wordmark: '#2c1159',
  title: '#26094b',
  body: '#56486b',
  primary: '#4f2384',
  primaryPressed: '#3d1969',
  pill: '#e6d8f7',
  accent: '#8b5fbf',
  line: 'rgba(139,95,191,0.28)',
  gold: '#f4b942',
  card: 'rgba(255,255,255,0.86)',
  danger: '#9f1d35',
  white: '#ffffff',
};

export const fonts = {
  regular: 'PlusJakartaSans_500Medium',
  semi: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
};

type Variant = 'title' | 'heading' | 'body' | 'label' | 'small';

export function T({
  v = 'body',
  style,
  center,
  children,
  ...rest
}: { v?: Variant; style?: StyleProp<TextStyle>; center?: boolean; children: ReactNode; numberOfLines?: number }) {
  return (
    <Text
      accessibilityRole={v === 'title' || v === 'heading' ? 'header' : undefined}
      style={[text[v], center && { textAlign: 'center' }, style]}
      {...rest}
    >
      {children}
    </Text>
  );
}

export function Screen({ children, footer, topInset = false }: { children: ReactNode; footer?: ReactNode; topInset?: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <LinearGradient colors={['#fdf2f6', '#f5eaf7', '#ffffff']} locations={[0, 0.65, 1]} style={styles.fill}>
      <ScrollView
        style={styles.fill}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={[styles.content, { paddingTop: (topInset ? insets.top : 0) + 16 }]}
      >
        {children}
      </ScrollView>
      {footer ? <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>{footer}</View> : null}
    </LinearGradient>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Button({
  label,
  onPress,
  kind = 'primary',
  disabled,
  busy,
  icon,
}: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'link' | 'danger';
  disabled?: boolean;
  busy?: boolean;
  icon?: ReactNode;
}) {
  const off = disabled || busy;
  const fg = kind === 'primary' || kind === 'danger' ? colors.white : colors.primary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        kind === 'primary' && { backgroundColor: pressed ? colors.primaryPressed : colors.primary },
        kind === 'danger' && { backgroundColor: colors.danger },
        kind === 'secondary' && styles.secondary,
        kind === 'link' && styles.link,
        off && { opacity: 0.5 },
        pressed && { transform: [{ scale: 0.985 }] },
      ]}
    >
      {busy ? <ActivityIndicator color={fg} /> : icon}
      <Text style={[styles.buttonText, { color: kind === 'link' ? colors.primary : fg }, kind === 'link' && styles.linkText]}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Field({ label, style, ...props }: TextInputProps & { label: string }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <T v="label">{label}</T>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor="#8d819f"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[styles.input, props.multiline && styles.multiline, focused && { borderColor: colors.primary }, style]}
        {...props}
      />
    </View>
  );
}

export function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked }}
      aria-checked={checked}
      onPress={() => onChange(!checked)}
      style={styles.check}
    >
      <View style={[styles.box, checked && { backgroundColor: colors.primary, borderColor: colors.primary }]}>
        {checked ? <Text style={styles.tick}>✓</Text> : null}
      </View>
      <T style={styles.checkLabel}>{label}</T>
    </Pressable>
  );
}

export function Chips<V extends string | number>({
  options,
  value,
  onChange,
}: {
  options: { value: V; label: string }[];
  value: V;
  onChange: (v: V) => void;
}) {
  return (
    <View style={styles.chips}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on, checked: on }}
            aria-checked={on}
            onPress={() => onChange(o.value)}
            style={[styles.chip, on && styles.chipOn]}
          >
            <Text style={[styles.chipText, on && { color: colors.white }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Notice({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'error' | 'gold' }) {
  return (
    <View
      accessibilityRole={tone === 'error' ? 'alert' : undefined}
      style={[styles.notice, tone === 'error' && styles.noticeError, tone === 'gold' && styles.noticeGold]}
    >
      <T v="small" style={{ color: tone === 'error' ? colors.danger : colors.title }}>
        {children}
      </T>
    </View>
  );
}

export function ConfirmDialog({
  visible,
  title,
  body,
  confirmLabel,
  cancelLabel,
  busy,
  onConfirm,
  onCancel,
}: {
  visible: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.scrim}>
        <View accessibilityViewIsModal style={styles.dialog}>
          <T v="heading">{title}</T>
          <T>{body}</T>
          <Button kind="danger" label={confirmLabel} onPress={onConfirm} busy={busy} />
          <Button kind="secondary" label={cancelLabel} onPress={onCancel} />
        </View>
      </View>
    </Modal>
  );
}

const text = StyleSheet.create({
  title: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 36, color: colors.title },
  heading: { fontFamily: fonts.bold, fontSize: 20, lineHeight: 27, color: colors.title },
  body: { fontFamily: fonts.regular, fontSize: 17, lineHeight: 26, color: colors.body },
  label: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 22, color: colors.title },
  small: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.body },
});

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { paddingHorizontal: 18, paddingBottom: 32, gap: 16, width: '100%', maxWidth: 640, alignSelf: 'center' },
  footer: { paddingHorizontal: 18, paddingTop: 12, gap: 8, backgroundColor: 'rgba(255,255,255,0.94)', borderTopWidth: 1, borderTopColor: colors.line },
  card: { backgroundColor: colors.card, borderRadius: 24, borderWidth: 1, borderColor: colors.line, padding: 18, gap: 12 },
  button: { minHeight: 56, borderRadius: 28, paddingHorizontal: 22, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  secondary: { borderWidth: 1.5, borderColor: colors.accent, backgroundColor: colors.white },
  link: { minHeight: 48 },
  buttonText: { fontFamily: fonts.bold, fontSize: 17, textAlign: 'center', flexShrink: 1 },
  linkText: { textDecorationLine: 'underline', fontSize: 16 },
  input: { minHeight: 54, borderWidth: 1.5, borderColor: colors.line, borderRadius: 16, backgroundColor: colors.white, paddingHorizontal: 16, fontSize: 17, fontFamily: fonts.regular, color: colors.title },
  multiline: { minHeight: 110, paddingTop: 14, paddingBottom: 14, textAlignVertical: 'top' },
  check: { flexDirection: 'row', gap: 12, minHeight: 48, alignItems: 'center' },
  box: { width: 28, height: 28, borderRadius: 8, borderWidth: 2, borderColor: colors.accent, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white },
  tick: { color: colors.white, fontSize: 17, fontWeight: '700' },
  checkLabel: { flex: 1, fontSize: 15, lineHeight: 22 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  chip: { minHeight: 48, minWidth: 64, paddingHorizontal: 18, borderRadius: 24, borderWidth: 1.5, borderColor: colors.line, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontFamily: fonts.bold, fontSize: 15, color: colors.title },
  notice: { backgroundColor: colors.pill, borderRadius: 16, padding: 14 },
  noticeError: { backgroundColor: '#fbe4e8' },
  noticeGold: { backgroundColor: '#fdf0d0' },
  scrim: { flex: 1, backgroundColor: 'rgba(38,9,75,0.55)', justifyContent: 'center', padding: 24 },
  dialog: { backgroundColor: colors.white, borderRadius: 24, padding: 22, gap: 14, width: '100%', maxWidth: 440, alignSelf: 'center' },
});
