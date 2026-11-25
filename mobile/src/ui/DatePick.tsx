/* Pick a date (and optionally a time) without typing. Quick choices first (Today, Tomorrow, Saturday, Next week),
   then a month calendar, then time chips. The value always carries the phone's time zone, so "9:00" means 9:00
   where the user is, never 9:00 in London.
   Values: date mode "2026-11-26"; time mode "2026-11-26T09:00:00+01:00". */
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Icon } from './Icon';
import { color as C, font } from './tokens';

const pad = (n: number) => String(n).padStart(2, '0');
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** Local time with its offset, e.g. 2026-11-26T09:00:00+01:00 */
export function toLocalIso(d: Date): string {
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? '+' : '-';
  return `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:00${sign}${pad(Math.floor(Math.abs(off) / 60))}:${pad(Math.abs(off) % 60)}`;
}
/** Read a stored value back as a local Date ("2026-11-26" is that day at midnight, local). */
export function parseValue(v?: string | null): Date | null {
  if (!v) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v.trim());
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}
const sameDay = (a: Date, b: Date) => ymd(a) === ymd(b);
export function friendlyValue(v: string | null | undefined, withTime: boolean, now = new Date()): string {
  const d = parseValue(v);
  if (!d) return '';
  const tomorrow = new Date(now); tomorrow.setDate(now.getDate() + 1);
  const dayWord = sameDay(d, now) ? 'Today' : sameDay(d, tomorrow) ? 'Tomorrow' : d.toLocaleDateString(undefined, { weekday: 'short' });
  const date = d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) });
  const time = withTime ? ` · ${d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}` : '';
  return `${dayWord}, ${date}${time}`;
}

const HOURS = [7, 8, 9, 10, 12, 14, 15, 17, 18, 20, 21];
const MINUTES = [0, 15, 30, 45];
const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function Chip({ label, on, onPress }: { label: string; on?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: !!on }}
      style={{ minHeight: 40, paddingHorizontal: 12, borderRadius: 12, justifyContent: 'center', backgroundColor: on ? C.ink : 'rgba(255,255,255,0.9)', borderWidth: 1, borderColor: on ? C.ink : 'rgba(0,0,0,0.1)' }}>
      <Text style={{ fontFamily: font.bodySemi, fontSize: 13.5, color: on ? '#fff' : C.ink }}>{label}</Text>
    </Pressable>
  );
}

export function DatePick({ value, onChange, withTime = false, placeholder, label }: {
  value: string; onChange: (v: string) => void; withTime?: boolean; placeholder?: string; label?: string;
}) {
  const [open, setOpen] = useState(false);
  const picked = parseValue(value);
  const [month, setMonth] = useState(() => { const d = picked ?? new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const now = new Date();
  const base = picked ?? (() => { const d = new Date(); d.setHours(9, 0, 0, 0); return d; })();
  const set = (d: Date) => onChange(withTime ? toLocalIso(d) : ymd(d));
  const pickDay = (day: Date) => { const d = new Date(day); d.setHours(base.getHours(), base.getMinutes(), 0, 0); set(d); if (!withTime) setOpen(false); };
  const quick: [string, Date][] = (() => {
    const t = new Date(now); const tm = new Date(now); tm.setDate(now.getDate() + 1);
    const sat = new Date(now); sat.setDate(now.getDate() + ((6 - now.getDay() + 7) % 7 || 7));
    const wk = new Date(now); wk.setDate(now.getDate() + 7);
    return [['Today', t], ['Tomorrow', tm], ['Saturday', sat], ['Next week', wk]];
  })();
  // month grid, weeks start Monday
  const first = new Date(month);
  const lead = (first.getDay() + 6) % 7;
  const daysIn = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells: (Date | null)[] = [...Array(lead).fill(null), ...Array.from({ length: daysIn }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1))];
  while (cells.length % 7) cells.push(null);
  const shown = friendlyValue(value, withTime);

  return (
    <View>
      <Pressable onPress={() => setOpen((o) => !o)} accessibilityRole="button" accessibilityLabel={`${label ?? 'Date'}: ${shown || 'not chosen'}`}
        style={{ minHeight: 48, borderRadius: 14, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderWidth: 1, borderColor: open ? C.orange : 'rgba(0,0,0,0.12)' }}>
        <Icon name="cal" size={18} color={C.ink} />
        <Text style={{ flex: 1, fontFamily: font.bodyMedium, fontSize: 15, color: shown ? C.ink : C.ink3 }}>{shown || placeholder || (withTime ? 'Choose a day and time' : 'Choose a date')}</Text>
        {value ? <Pressable onPress={() => onChange('')} hitSlop={8} accessibilityRole="button" accessibilityLabel="Clear"><Icon name="close" size={16} color={C.ink3} /></Pressable> : null}
      </Pressable>
      {open ? (
        <View style={{ marginTop: 8, gap: 10, padding: 12, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.75)', borderWidth: 1, borderColor: 'rgba(0,0,0,0.08)' }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {quick.map(([l, d]) => <Chip key={l} label={l} on={!!picked && sameDay(picked, d)} onPress={() => { pickDay(d); setMonth(new Date(d.getFullYear(), d.getMonth(), 1)); }} />)}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Pressable onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} accessibilityRole="button" accessibilityLabel="Previous month" style={{ width: 44, height: 40, alignItems: 'center', justifyContent: 'center' }}><Icon name="back" size={18} color={C.ink} /></Pressable>
            <Text style={{ flex: 1, textAlign: 'center', fontFamily: font.bodySemi, fontSize: 15, color: C.ink }}>{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</Text>
            <Pressable onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} accessibilityRole="button" accessibilityLabel="Next month" style={{ width: 44, height: 40, alignItems: 'center', justifyContent: 'center' }}><Icon name="chev" size={18} color={C.ink} /></Pressable>
          </View>
          <View style={{ flexDirection: 'row' }}>
            {WEEK.map((w) => <Text key={w} style={{ flex: 1, textAlign: 'center', fontFamily: font.body, fontSize: 12, color: C.ink3 }}>{w}</Text>)}
          </View>
          {Array.from({ length: cells.length / 7 }, (_, r) => (
            <View key={r} style={{ flexDirection: 'row' }}>
              {cells.slice(r * 7, r * 7 + 7).map((d, i) => {
                const on = !!d && !!picked && sameDay(d, picked);
                const today = !!d && sameDay(d, now);
                return (
                  <Pressable key={i} disabled={!d} onPress={() => d && pickDay(d)} accessibilityRole="button"
                    accessibilityLabel={d ? d.toDateString() : undefined}
                    style={{ flex: 1, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: on ? C.orange : 'transparent', borderWidth: today && !on ? 1 : 0, borderColor: C.orange }}>
                    <Text style={{ fontFamily: on ? font.bodyBold : font.body, fontSize: 14.5, color: on ? '#fff' : d ? C.ink : 'transparent' }}>{d ? d.getDate() : ''}</Text>
                  </Pressable>
                );
              })}
            </View>
          ))}
          {withTime ? (
            <>
              <Text style={{ fontFamily: font.bodySemi, fontSize: 13, color: C.ink3 }}>Time</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {HOURS.map((h) => {
                  const d = new Date(base); d.setHours(h, base.getMinutes(), 0, 0);
                  return <Chip key={h} label={d.toLocaleTimeString(undefined, { hour: 'numeric' })} on={!!picked && picked.getHours() === h} onPress={() => set(d)} />;
                })}
              </View>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {MINUTES.map((m) => {
                  const d = new Date(base); d.setMinutes(m, 0, 0);
                  return <Chip key={m} label={`:${pad(m)}`} on={!!picked && picked.getMinutes() === m} onPress={() => set(d)} />;
                })}
              </View>
              <Chip label="Done" onPress={() => { if (!picked) set(base); setOpen(false); }} />
            </>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
