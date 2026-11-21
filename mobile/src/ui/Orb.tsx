/* The STEER orb from the user's voice design: a glossy marbled orange sphere, cream light upper-left, dark right.
   Drawn with SVG radial gradients; `level` (0..1) makes it swell and glow with a voice. */
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { View } from 'react-native';
import { OrbSheen } from './Animations';

/** `thinking`: a soft light moves across the orb, only while a real request is running. */
export function Orb({ size = 74, level = 0, thinking = false }: { size?: number; level?: number; thinking?: boolean }) {
  const s = size * (1 + level * 0.13);
  return (
    <View accessible={false} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center',
      shadowColor: '#FF5A14', shadowOpacity: 0.45 + level * 0.3, shadowRadius: size * (0.3 + level * 0.3), shadowOffset: { width: 0, height: 0 }, elevation: 12 }}>
      <Svg width={s} height={s} viewBox="0 0 100 100">
        <Defs>
          <RadialGradient id="base" cx="30%" cy="45%" r="70%">
            <Stop offset="0" stopColor="#FFA040" /><Stop offset="0.3" stopColor="#FF7A1A" /><Stop offset="0.52" stopColor="#E0480A" />
            <Stop offset="0.74" stopColor="#5A0E03" /><Stop offset="1" stopColor="#0E0201" />
          </RadialGradient>
          <RadialGradient id="cream" cx="34%" cy="36%" r="26%">
            <Stop offset="0" stopColor="#FFFBF0" stopOpacity="1" /><Stop offset="0.45" stopColor="#FFE7B5" stopOpacity="0.85" /><Stop offset="1" stopColor="#FFC878" stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id="dark" cx="78%" cy="56%" r="42%">
            <Stop offset="0" stopColor="#050000" stopOpacity="0.95" /><Stop offset="0.5" stopColor="#080100" stopOpacity="0.7" /><Stop offset="1" stopColor="#080100" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Circle cx="50" cy="50" r="49" fill="url(#base)" />
        <Circle cx="50" cy="50" r="49" fill="url(#dark)" />
        <Circle cx="50" cy="50" r="49" fill="url(#cream)" />
        <Circle cx="50" cy="50" r="48.5" fill="none" stroke="rgba(255,170,100,0.35)" strokeWidth="1" />
      </Svg>
      <OrbSheen size={s} active={thinking} />
    </View>
  );
}
