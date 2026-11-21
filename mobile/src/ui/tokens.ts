/* STEER design tokens - the same values as the approved prototype kit (docs/design/app/kit.css).
   Look: misty grey sky, black-and-white motion photos, ONE orange light flow, two-tone headlines, frosted glass.
   Only black, white, greys and the one orange. Status is an icon plus a word, never a colour. */

export const color = {
  ink: '#0A0A0A',
  ink2: '#3F3F3F',
  ink3: '#5C5C5C',
  grey: '#7C7C7C',
  mist: '#F2F2F2',
  paper: '#FFFFFF',
  glass: 'rgba(255,255,255,0.38)',
  glassStrong: 'rgba(255,255,255,0.62)',
  glassLine: 'rgba(255,255,255,0.85)',
  hairline: 'rgba(0,0,0,0.07)',
  darkGlass: 'rgba(16,12,10,0.55)',
  darkLine: 'rgba(255,255,255,0.14)',
  orange: '#FF5B12',
  orange2: '#FF7A2A',
  orangeInk: '#B33A00',
  ember: '#C2410C',
  onDark: '#FFFFFF',
  onDark2: 'rgba(255,255,255,0.80)',
  onDark3: 'rgba(255,255,255,0.62)',
  bar: '#0B0B0B',
} as const;

/* The user's orange-to-black (STEER AI, chat with STEER, voice) */
export const agentGradient = ['#FF8A2A', '#F36A12', '#D9480A', '#7A1A05', '#1C0602', '#0A0302'] as const;
export const agentStops = [0, 0.26, 0.44, 0.66, 0.86, 1] as const;
/* The orange knob on primary buttons */
export const knobGradient = ['#FFB070', '#FF5B12', '#C2410C'] as const;

export const space = { gutter: 20, gutterSmall: 16, card: 14, gap: 12 } as const;
export const radius = { card: 22, pill: 999, tile: 24, input: 14, sheet: 30 } as const;

/* Fonts are loaded in src/app/_layout.tsx (Inter for text, Inter Tight for headlines). */
export const font = {
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemi: 'Inter_600SemiBold',
  bodyBold: 'Inter_700Bold',
  head: 'InterTight_600SemiBold',
  headBold: 'InterTight_700Bold',
} as const;

export const type = {
  headlineXL: { fontFamily: font.head, fontSize: 46, lineHeight: 46, letterSpacing: -1.4 },
  headlineL: { fontFamily: font.head, fontSize: 36, lineHeight: 36, letterSpacing: -1.1 },
  headlineM: { fontFamily: font.head, fontSize: 26, lineHeight: 28, letterSpacing: -0.6 },
  title: { fontFamily: font.head, fontSize: 21, letterSpacing: -0.4 },
  rowTitle: { fontFamily: font.bodySemi, fontSize: 16, lineHeight: 20 },
  rowSub: { fontFamily: font.body, fontSize: 13.5, lineHeight: 18, color: color.ink3 },
  body: { fontFamily: font.body, fontSize: 15, lineHeight: 22, color: color.ink3 },
  label: { fontFamily: font.bodyBold, fontSize: 12, letterSpacing: 1, textTransform: 'uppercase' as const, color: color.ink3 },
  button: { fontFamily: font.bodySemi, fontSize: 16.5 },
  chip: { fontFamily: font.bodySemi, fontSize: 14 },
} as const;

/* Minimum touch target (Apple 44pt, Android 48dp): use 48 where space allows. */
export const TAP = 48;

/* Naira only. Amounts from the engine are in kobo (cents). */
export const naira = (kobo: number | null | undefined): string =>
  kobo == null ? '₦0' : '₦' + Math.round(kobo / 100).toLocaleString('en-NG');
