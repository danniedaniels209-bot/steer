/* Small pieces every header shares, so all screens tell you where you are and how to search:
   - SectionEyebrow: the section a screen belongs to ("SHOP" above "Stock").
   - SearchButton: the round search button that opens Search STEER. */
import { router, usePathname } from 'expo-router';
import { Text } from 'react-native';
import { PLACES } from '@/features/search/registry';
import { IconButton } from './Glass';
import { color as C, font } from './tokens';

/** The section of the place whose path is the longest match for the current path ("/shop/sale/123" -> Shop). */
export function sectionForPath(path: string): string | null {
  let best: { len: number; section: string } | null = null;
  for (const p of PLACES) {
    if (p.path === '/') continue;
    if ((path === p.path || path.startsWith(p.path + '/')) && (!best || p.path.length > best.len)) best = { len: p.path.length, section: p.section };
  }
  return best ? best.section : null;
}

export function SectionEyebrow({ title, dark }: { title?: string; dark?: boolean }) {
  const section = sectionForPath(usePathname());
  if (!section || (title && title.toLowerCase() === section.toLowerCase())) return null;
  return (
    <Text accessibilityLabel={`In ${section}`} style={{ fontFamily: font.bodySemi, fontSize: 11.5, letterSpacing: 1, textTransform: 'uppercase', color: dark ? 'rgba(255,255,255,0.7)' : C.ink3 }}>
      {section}
    </Text>
  );
}

export function SearchButton({ dark }: { dark?: boolean }) {
  return <IconButton icon="search" label="Search STEER" onPress={() => router.push('/search' as never)} dark={dark} />;
}
