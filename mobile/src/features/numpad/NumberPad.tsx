import { Pressable, Text, View } from 'react-native';
import { color as C, font } from '@/ui';

export type NumberPadKind = 'naira' | 'quantity';
const MONEY_AMOUNTS = [500, 1000, 2000, 5000, 10000] as const;
const QUANTITIES = [1, 2, 5, 10] as const;

export function nextNumberPadValue(value: string, key: string, kind: NumberPadKind): string {
  if (key === 'clear') return '';
  if (key === 'delete') return value.slice(0, -1);
  if (key === '.') return !value.includes('.') ? (value || '0') + '.' : value;
  if (!/^\d$/.test(key) || value.replace(/\D/g, '').length >= 10) return value;
  if (value.includes('.') && value.split('.')[1]!.length >= (kind === 'naira' ? 2 : 3)) return value;
  return value === '0' ? key : value + key;
}

/** On-screen entry for prices, payments and stock quantities. Values are major Naira or whole units. */
export function NumberPad({ value, onChange, kind, label }: {
  value: string; onChange: (value: string) => void; kind: NumberPadKind; label: string;
}) {
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'delete'];
  const amounts = kind === 'naira' ? MONEY_AMOUNTS : QUANTITIES;
  return <View style={{ gap: 10 }}>
    <View style={{ padding: 14, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.82)' }}>
      <Text style={{ fontFamily: font.bodySemi, fontSize: 14, color: C.ink2 }}>{label}</Text>
      <Text accessibilityRole="text" accessibilityLiveRegion="polite"
        style={{ fontFamily: font.headBold, fontSize: 34, color: C.ink, marginTop: 4 }}>
        {kind === 'naira' ? '₦' : ''}{value || '0'}{kind === 'quantity' ? ' units' : ''}
      </Text>
    </View>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {amounts.map((amount) => <Pressable key={amount} onPress={() => onChange(String(amount))}
        accessibilityRole="button" accessibilityLabel={kind === 'naira' ? `Set ${amount} Naira` : `Set ${amount} units`}
        style={{ minHeight: 48, paddingHorizontal: 10, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.82)' }}>
        <Text style={{ fontFamily: font.bodySemi, fontSize: 14, color: C.ink }}>
          {kind === 'naira' ? `₦${amount.toLocaleString('en-NG')}` : String(amount)}
        </Text>
      </Pressable>)}
    </View>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {keys.map((key) => <Pressable key={key} onPress={() => onChange(nextNumberPadValue(value, key, kind))}
        accessibilityRole="button" accessibilityLabel={key === 'delete' ? 'Delete last digit' : key === 'clear' ? 'Clear number' : `Enter ${key}`}
        style={{ width: '32%', minHeight: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.9)' }}>
        <Text style={{ fontFamily: font.bodySemi, fontSize: 23, color: C.ink }}>
          {key === 'delete' ? '⌫' : key === 'clear' ? 'C' : key}
        </Text>
      </Pressable>)}
    </View>
    <Pressable onPress={() => onChange('')} accessibilityRole="button" accessibilityLabel="Clear number"
      style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: font.bodySemi, fontSize: 14, color: C.ink }}>Clear</Text>
    </Pressable>
  </View>;
}
