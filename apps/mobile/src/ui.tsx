import { useEffect, useRef, type ReactNode } from 'react';
import {
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { haptics } from './haptics';
import type { IconName } from './render/icons';
import { sounds } from './sound';
import { useSettings } from './settings';
import { Icon } from './Sprite';

/** Loaded in App.tsx. Android needs one family per weight, so never combine these with fontWeight. */
export const FONTS = {
  'Grandstander-Black': require('../assets/fonts/Grandstander_900Black.ttf'),
  'Grandstander-Bold': require('../assets/fonts/Grandstander_700Bold.ttf'),
};

/** Text in the game's typeface. Sizes below 16 are reserved for the grown-ups' section. */
export function T({ size = 18, bold, color, center, style, ...rest }: TextProps & { size?: number; bold?: boolean; color?: string; center?: boolean }) {
  const { theme } = useSettings();
  const base: TextStyle = {
    fontFamily: bold ? 'Grandstander-Black' : 'Grandstander-Bold',
    fontSize: size,
    lineHeight: Math.round(size * 1.25),
    color: color ?? theme.ui.text,
    textAlign: center ? 'center' : undefined,
  };
  return <Text maxFontSizeMultiplier={1.3} {...rest} style={[base, style]} />;
}

interface ChunkyProps {
  onPress: () => void;
  label: string;
  children: ReactNode;
  color?: string;
  radius?: number;
  /** How far the button sinks when pressed. */
  depth?: number;
  disabled?: boolean;
  /** Stays pushed in, for the chosen option in a group. */
  selected?: boolean;
  quiet?: boolean;
  style?: StyleProp<ViewStyle>;
  faceStyle?: StyleProp<ViewStyle>;
}

/** A thick sticker that sinks under the finger. Every tap answers with movement, sound and a buzz. */
export function Chunky({ onPress, label, children, color, radius = 24, depth = 7, disabled, selected, quiet, style, faceStyle }: ChunkyProps) {
  const { theme } = useSettings();
  const rest = selected ? depth * 0.7 : 0;
  const sink = useRef(new Animated.Value(rest)).current;
  const to = (value: number) =>
    Animated.spring(sink, { toValue: value, useNativeDriver: true, speed: 60, bounciness: 12 }).start();
  useEffect(() => to(rest), [rest]);

  return (
    <Pressable
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, selected }}
      onPressIn={() => {
        to(depth);
        haptics.light();
      }}
      onPressOut={() => to(rest)}
      onPress={() => {
        if (!quiet) sounds.play('click', 0.7);
        onPress();
      }}
      style={[{ paddingBottom: depth }, style]}
    >
      <View style={[StyleSheet.absoluteFill, { top: depth, backgroundColor: theme.ui.ink, borderRadius: radius }]} />
      <Animated.View
        style={[
          styles.face,
          { backgroundColor: disabled ? theme.ui.bgDeep : (color ?? theme.ui.panel), borderColor: theme.ui.ink, borderRadius: radius, transform: [{ translateY: sink }] },
          faceStyle,
        ]}
      >
        {disabled ? <View style={{ opacity: 0.4 }}>{children}</View> : children}
      </Animated.View>
    </Pressable>
  );
}

/** The standard button: icon plus word, so it also works before a child can read. */
export function Button({
  label,
  icon,
  onPress,
  variant = 'secondary',
  big,
  compact,
  disabled,
  style,
}: {
  label: string;
  icon: IconName;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'plain';
  big?: boolean;
  /** Tighter, for two side by side on a narrow phone. */
  compact?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { theme } = useSettings();
  const { ui } = theme;
  const [bg, fg] = disabled
    ? [ui.bgDeep, ui.text]
    : variant === 'primary' ? [ui.primary, ui.primaryText] : variant === 'secondary' ? [ui.secondary, ui.secondaryText] : [ui.panel, ui.panelText];
  return (
    <Chunky onPress={onPress} label={label} color={bg} disabled={disabled} radius={big ? 30 : 22} depth={big ? 9 : 7} style={style}>
      <View style={[styles.buttonRow, { minHeight: big ? 82 : 60, paddingHorizontal: big ? 24 : compact ? 6 : 16, gap: compact ? 7 : 12 }]}>
        <Icon name={icon} size={big ? 44 : compact ? 27 : 30} color={fg} detail={bg} />
        <T bold size={big ? 34 : compact ? 18 : 20} color={fg} numberOfLines={1} adjustsFontSizeToFit style={{ flexShrink: 1 }}>
          {label}
        </T>
      </View>
    </Chunky>
  );
}

export function IconButton({ icon, label, onPress, color, size = 60 }: { icon: IconName; label: string; onPress: () => void; color?: string; size?: number }) {
  const { theme } = useSettings();
  const bg = color ?? theme.ui.panel;
  return (
    <Chunky onPress={onPress} label={label} color={bg} radius={size * 0.36} depth={5} faceStyle={{ width: size, height: size }}>
      <Icon name={icon} size={size * 0.56} detail={bg} />
    </Chunky>
  );
}

export function Screen({ children, title, onBack, right }: { children: ReactNode; title?: string; onBack?: () => void; right?: ReactNode }) {
  const { theme } = useSettings();
  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: theme.ui.bg }]}>
      {onBack && (
        <View style={styles.header}>
          <IconButton icon="back" label="Geri" onPress={onBack} />
          <T bold size={26} center numberOfLines={1} adjustsFontSizeToFit style={{ flex: 1 }}>
            {title}
          </T>
          <View style={styles.headerSide}>{right}</View>
        </View>
      )}
      {children}
    </SafeAreaView>
  );
}

/** Dimmed backdrop with a card that pops in. */
export function Popup({ children }: { children: ReactNode }) {
  const { theme, calm } = useSettings();
  const scale = useRef(new Animated.Value(calm ? 1 : 0.6)).current;
  useEffect(() => {
    Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 14, bounciness: 14 }).start();
  }, [scale]);
  return (
    <View style={[StyleSheet.absoluteFill, styles.backdrop]}>
      <Animated.View style={[styles.card, { backgroundColor: theme.ui.panel, borderColor: theme.ui.ink, transform: [{ scale }] }]}>
        <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={styles.cardContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      </Animated.View>
    </View>
  );
}

/** One of a few choices, as a row of buttons where the chosen one stays pressed. */
export function Choice<V extends string | number>({ options, value, onChange, small }: { options: Array<{ value: V; label: string }>; value: V; onChange: (v: V) => void; small?: boolean }) {
  const { theme } = useSettings();
  return (
    <View style={styles.choices}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Chunky key={String(o.value)} label={o.label} selected={on} color={on ? theme.ui.primary : theme.ui.panel} radius={18} depth={5} onPress={() => onChange(o.value)} style={{ flex: 1 }}>
            <View style={{ minHeight: small ? 44 : 56, justifyContent: 'center', paddingHorizontal: 6 }}>
              <T bold size={small ? 16 : 19} center color={on ? theme.ui.primaryText : theme.ui.panelText} numberOfLines={1} adjustsFontSizeToFit>
                {o.label}
              </T>
            </View>
          </Chunky>
        );
      })}
    </View>
  );
}

/** A big on/off tile: icon, word and a clearly different look when off. */
export function Switcher({ icon, label, value, onChange }: { icon: IconName; label: string; value: boolean; onChange: (v: boolean) => void }) {
  const { theme } = useSettings();
  const bg = value ? theme.ui.secondary : theme.ui.panel;
  const fg = value ? theme.ui.secondaryText : theme.ui.muted;
  return (
    <Chunky label={`${label}: ${value ? 'açık' : 'kapalı'}`} selected={value} color={bg} depth={5} onPress={() => onChange(!value)} style={{ flex: 1 }}>
      <View style={styles.switcher}>
        <Icon name={icon} size={38} color={fg} detail={bg} />
        <T bold size={17} color={fg} center numberOfLines={1} adjustsFontSizeToFit>
          {label}
        </T>
        <T size={16} color={fg}>
          {value ? 'Açık' : 'Kapalı'}
        </T>
      </View>
    </Chunky>
  );
}

export function Field({ label, style, ...rest }: TextInputProps & { label: string }) {
  const { theme } = useSettings();
  return (
    <View style={{ gap: 6 }}>
      <T size={16}>{label}</T>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={theme.ui.muted}
        {...rest}
        style={[styles.input, { backgroundColor: theme.ui.panel, borderColor: theme.ui.ink, color: theme.ui.panelText }, style]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  face: { borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  buttonRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingTop: 8, paddingBottom: 6, gap: 8 },
  headerSide: { minWidth: 60, alignItems: 'flex-end' },
  backdrop: { backgroundColor: '#1a1533b3', alignItems: 'center', justifyContent: 'center', padding: 20, zIndex: 20 },
  card: { width: '100%', maxWidth: 380, maxHeight: '100%', borderWidth: 4, borderRadius: 34, overflow: 'hidden' },
  cardContent: { padding: 22, gap: 14 },
  choices: { flexDirection: 'row', gap: 8 },
  switcher: { alignItems: 'center', gap: 4, paddingVertical: 12, paddingHorizontal: 4 },
  input: { fontFamily: 'Grandstander-Bold', borderWidth: 3, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 12, fontSize: 18 },
});
