/* Top bars from the final images:
   - StTop: round back (or close), small STEER mark, round search (Search STEER).
   - TitleTop: round back, a title (Briefing, Questions, Drafts, Captures...), optional right buttons. */
import { goUp } from './navState';
import { SearchButton, SectionEyebrow } from './HeaderBits';
import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { IconButton } from './Glass';
import { Icon } from './Icon';
import { color as C, font, space } from './tokens';

const back = (to?: string) => () => goUp(to);

export function SteerMark({ dark }: { dark?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }} accessible accessibilityLabel="STEER">
      <Icon name="wheel" size={20} color={dark ? '#fff' : C.ink} strokeWidth={2.2} />
      <Text style={{ fontFamily: font.headBold, fontSize: 16, letterSpacing: 0.3, color: dark ? '#fff' : C.ink }}>STEER</Text>
    </View>
  );
}

export function StTop({ close, backTo, dark }: { close?: boolean; backTo?: string; dark?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 60, paddingHorizontal: space.gutter - 6, paddingTop: 4 }}>
      <IconButton icon={close ? 'close' : 'back'} label={close ? 'Close' : 'Back'} onPress={back(backTo)} dark={dark} />
      <SteerMark dark={dark} />
      <View style={{ flex: 1 }} />
      <SearchButton dark={dark} />
    </View>
  );
}

export function TitleTop({ title, right, backTo }: { title: string; right?: ReactNode; backTo?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60, paddingHorizontal: space.gutter - 6, paddingTop: 4 }}>
      <IconButton icon="back" label="Back" onPress={back(backTo)} />
      <View style={{ flex: 1 }}>
        <SectionEyebrow title={title} />
        <Text accessibilityRole="header" style={{ fontFamily: font.head, fontSize: 21, letterSpacing: -0.2, color: C.ink }} numberOfLines={1}>{title}</Text>
      </View>
      {right ?? <SearchButton />}
    </View>
  );
}
