/**
 * "Silver on Ink" tokens — one source for every colour, size and radius.
 * Screens must not declare raw hex values. See docs/design/opencode-ux/01.
 */

import { Platform } from 'react-native';

export const palette = {
  /** OLED black. The only background. */
  ink: '#000000',
  surface1: 'rgba(255,255,255,0.03)',
  surface2: 'rgba(255,255,255,0.05)',
  surface3: 'rgba(255,255,255,0.08)',
  line1: 'rgba(255,255,255,0.10)',
  line2: 'rgba(255,255,255,0.16)',
  textHi: '#F5F6F7',
  textMid: 'rgba(245,246,247,0.68)',
  textLow: 'rgba(245,246,247,0.55)',
  textOff: 'rgba(245,246,247,0.38)',
  /** Flat polished silver. Used where a gradient is not available. */
  silver: '#E8EAED',
  silverMid: '#B4B9C0',
  scrim: 'rgba(0,0,0,0.62)',
  /** Only for the system settings deep-link row; never for status. */
  link: '#F5F6F7',
} as const;

export const silverGradient = {
  colors: ['#FFFFFF', '#E8EAED', '#B4B9C0', '#7E838B', '#DDE0E4'] as const,
  locations: [0, 0.28, 0.55, 0.74, 1] as const,
  start: { x: 0, y: 0 },
  end: { x: 1, y: 1 },
};

export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  base: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  xxxl: 40,
  huge: 56,
  giant: 72,
} as const;

export const radius = {
  card: 20,
  sheet: 28,
  field: 14,
  pill: 999,
  media: 20,
} as const;

const uiFamily = Platform.select({ ios: 'System', android: 'sans-serif', default: 'System' }) ?? 'System';
const displayFamily =
  Platform.select({ ios: 'System', android: 'sans-serif-condensed', default: 'System' }) ?? 'System';
const monoFamily =
  Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }) ?? 'monospace';

export const fonts = {
  /** Bundling Bebas Neue is a follow-up; the condensed system face is the honest fallback. */
  display: displayFamily,
  ui: uiFamily,
  mono: monoFamily,
} as const;

export const type = {
  displayXL: {
    fontSize: 56,
    lineHeight: 52,
    fontFamily: fonts.display,
    fontWeight: '800' as const,
    letterSpacing: -1,
    color: palette.textHi,
  },
  displayL: {
    fontSize: 40,
    lineHeight: 44,
    fontFamily: fonts.display,
    fontWeight: '800' as const,
    letterSpacing: -0.6,
    color: palette.textHi,
  },
  displayM: {
    fontSize: 28,
    lineHeight: 32,
    fontFamily: fonts.display,
    fontWeight: '700' as const,
    letterSpacing: -0.3,
    color: palette.textHi,
  },
  title: {
    fontSize: 22,
    lineHeight: 28,
    fontFamily: fonts.ui,
    fontWeight: '600' as const,
    color: palette.textHi,
  },
  subtitle: {
    fontSize: 17,
    lineHeight: 24,
    fontFamily: fonts.ui,
    fontWeight: '600' as const,
    color: palette.textHi,
  },
  body: {
    fontSize: 16,
    lineHeight: 24,
    fontFamily: fonts.ui,
    fontWeight: '400' as const,
    color: palette.textHi,
  },
  bodyS: {
    fontSize: 14,
    lineHeight: 20,
    fontFamily: fonts.ui,
    fontWeight: '400' as const,
    color: palette.textMid,
  },
  label: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: fonts.ui,
    fontWeight: '500' as const,
    letterSpacing: 0.4,
    color: palette.textMid,
  },
  micro: {
    fontSize: 11,
    lineHeight: 14,
    fontFamily: fonts.ui,
    fontWeight: '500' as const,
    letterSpacing: 0.4,
    color: palette.textLow,
  },
  mono: {
    fontSize: 15,
    lineHeight: 20,
    fontFamily: fonts.mono,
    fontWeight: '400' as const,
    color: palette.textHi,
    fontVariant: ['tabular-nums'] as const,
  },
} as const;

export const motion = {
  fast: 140,
  base: 220,
  slow: 320,
} as const;

export const touch = {
  min: 44,
} as const;
