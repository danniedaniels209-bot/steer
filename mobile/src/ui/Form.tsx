/* Form parts from the final images: labelled fields in frosted rows (optional icon, show-password eye),
   toggle rows, segmented tabs, a link-style text button, and password rule checks. */
import { TypingInput } from './TypingInput';
import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { Animated, Pressable, Switch, Text, View, type KeyboardTypeOptions, type TextInputProps } from 'react-native';
import { useReducedMotion } from './motion';
import { haptic } from './Animations';
import { Glass } from './Glass';
import { Icon, type IconName } from './Icon';
import { color as C, font, type } from './tokens';

export function Field({ label, value, onChange, placeholder, icon, secure, multiline, keyboard, auto, right, inline, editable = true, content, plain, maxLength }: {
  label?: string; value: string; onChange: (v: string) => void; placeholder?: string; icon?: IconName; secure?: boolean; multiline?: boolean;
  keyboard?: KeyboardTypeOptions; auto?: TextInputProps['autoCapitalize']; right?: ReactNode; inline?: boolean; editable?: boolean; content?: TextInputProps['textContentType'];
  /** No typing effect (account and sign-in forms). */
  plain?: boolean;
  maxLength?: number;
}) {
  const [hidden, setHidden] = useState(true);
  return (
    <View style={{ marginTop: inline ? 0 : 12, flex: inline ? 1 : undefined }}>
      {label ? <Text style={[type.rowTitle, { fontSize: 14, marginBottom: 6, marginLeft: 2 }]}>{label}</Text> : null}
      <View style={{ flexDirection: 'row', alignItems: multiline ? 'flex-start' : 'center', gap: 10, minHeight: multiline ? 110 : 50, borderRadius: 14, paddingHorizontal: 14,
        backgroundColor: editable ? 'rgba(255,255,255,0.86)' : 'rgba(255,255,255,0.5)', borderWidth: 1, borderColor: 'rgba(0,0,0,0.08)' }}>
        {icon ? <View style={{ paddingTop: multiline ? 14 : 0 }}><Icon name={icon} size={20} color={C.ink2} /></View> : null}
        <TypingInput plain={plain} value={value} onChangeText={onChange} placeholder={placeholder ?? label} placeholderTextColor={C.ink3} accessibilityLabel={label ?? placeholder}
          secureTextEntry={secure && hidden} multiline={multiline} keyboardType={keyboard} autoCapitalize={auto ?? (secure || keyboard === 'email-address' ? 'none' : 'sentences')}
          autoCorrect={!secure && keyboard !== 'email-address'} editable={editable} textContentType={content} selectionColor={C.orange} maxLength={maxLength}
          style={{ flex: 1, minHeight: 48, fontFamily: font.body, fontSize: 16, color: C.ink, paddingVertical: multiline ? 12 : 0, textAlignVertical: multiline ? 'top' : 'center' }} />
        {secure ? (
          <Pressable onPress={() => setHidden(!hidden)} accessibilityRole="button" accessibilityLabel={hidden ? 'Show password' : 'Hide password'} hitSlop={8} style={{ width: 36, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="eye" size={20} color={C.ink2} />
          </Pressable>
        ) : null}
        {right}
      </View>
    </View>
  );
}

export function ToggleRow({ icon, title, sub, value, onChange, first, disabled }: { icon: IconName; title: string; sub?: string; value: boolean; onChange: (v: boolean) => void; first?: boolean; disabled?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, paddingVertical: 8, borderTopWidth: first ? 0 : 1, borderTopColor: C.hairline, opacity: disabled ? 0.5 : 1 }}>
      <View style={{ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.78)' }}><Icon name={icon} /></View>
      <View style={{ flex: 1 }}><Text style={type.rowTitle}>{title}</Text>{sub ? <Text style={type.rowSub}>{sub}</Text> : null}</View>
      <Switch value={value} onValueChange={onChange} disabled={disabled} accessibilityLabel={title} trackColor={{ false: 'rgba(0,0,0,0.18)', true: C.orange }} thumbColor="#fff" />
    </View>
  );
}

/* Segmented tabs (filled black = selected), as on Chats/Requests, Scans/Voice notes, Account/People/AI. */
export function Segmented<T extends string>({ options, value, onChange, style }: { options: [T, string][]; value: T; onChange: (v: T) => void; style?: object }) {
  const reduced = useReducedMotion();
  const [w, setW] = useState(0);
  const idx = Math.max(0, options.findIndex(([k]) => k === value));
  const [pos] = useState(() => new Animated.Value(idx));
  useEffect(() => {
    if (reduced) { pos.setValue(idx); return; }
    Animated.spring(pos, { toValue: idx, useNativeDriver: true, bounciness: 0, speed: 22 }).start();
  }, [idx, reduced, pos]);
  const n = options.length, gap = 4, cell = w > 0 ? (w - 8 - gap * (n - 1)) / n : 0;
  return (
    <Glass strong radius={999} style={[{ flexDirection: 'row', gap, padding: 4, marginTop: 14 }, style]}>
      <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} onLayout={(e) => setW(e.nativeEvent.layout.width)} pointerEvents="none">
        {cell > 0 ? <Animated.View style={{ position: 'absolute', top: 4, bottom: 4, left: 4, width: cell, borderRadius: 999, backgroundColor: C.ink,
          transform: [{ translateX: pos.interpolate({ inputRange: [0, Math.max(1, n - 1)], outputRange: [0, Math.max(1, n - 1) * (cell + gap)] }) }] }} /> : null}
      </View>
      {options.map(([k, l]) => (
        <Pressable key={k} onPress={() => { if (k !== value) haptic.select(); onChange(k); }} accessibilityRole="tab" accessibilityState={{ selected: value === k }}
          style={{ flex: 1, minHeight: 44, borderRadius: 999, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, backgroundColor: value === k && cell === 0 ? C.ink : 'transparent' }}>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontFamily: font.bodySemi, fontSize: n > 3 ? 13 : 14.5, color: value === k ? '#fff' : C.ink }}>{l}</Text>
        </Pressable>
      ))}
    </Glass>
  );
}

export function TextLink({ label, onPress, center, light }: { label: string; onPress: () => void; center?: boolean; light?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="link" style={{ minHeight: 44, justifyContent: 'center', alignSelf: center ? 'center' : 'flex-start' }}>
      <Text style={{ fontFamily: font.bodySemi, fontSize: 15, color: light ? '#fff' : C.ink, textDecorationLine: 'underline', textShadowColor: light ? 'rgba(0,0,0,0.6)' : 'transparent', textShadowRadius: light ? 6 : 0 }}>{label}</Text>
    </Pressable>
  );
}

/* Password rules shown under a new password: 8+ characters, one number, one symbol. */
export function PasswordRules({ value }: { value: string }) {
  const rules: [string, boolean][] = [['12+ characters', value.length >= 12], ['One number', /\d/.test(value)], ['One symbol', /[^A-Za-z0-9]/.test(value)]];
  return (
    <View style={{ marginTop: 10, gap: 4 }} accessibilityLabel={`Password rules: ${rules.map(([l, ok]) => `${l} ${ok ? 'met' : 'not met'}`).join(', ')}`}>
      {rules.map(([l, ok]) => (
        <View key={l} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ width: 16, height: 16, borderRadius: 8, borderWidth: 1.5, borderColor: ok ? C.orange : C.ink3, backgroundColor: ok ? C.orange : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
            {ok ? <Icon name="check" size={11} color="#fff" strokeWidth={2.5} /> : null}
          </View>
          <Text style={[type.rowSub, { color: ok ? C.ink : C.ink3 }]}>{l}</Text>
        </View>
      ))}
    </View>
  );
}

/** A field inside a sheet that keeps its own text and reports each change (a fixed value="" threw every keystroke away). */
export function LocalField({ onText, initial = '', ...rest }: Omit<ComponentProps<typeof Field>, 'value' | 'onChange'> & { onText: (v: string) => void; initial?: string }) {
  const [v, setV] = useState(initial);
  return <Field {...rest} value={v} onChange={(x) => { setV(x); onText(x); }} />;
}
