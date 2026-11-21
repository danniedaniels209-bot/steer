/* Motion helpers: everything that moves respects the phone's "reduce motion" setting. */
import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => alive && setReduced(v)).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => { alive = false; sub.remove(); };
  }, []);
  return reduced;
}

/* Timing used across the app (same feel as the prototype). */
export const motion = {
  letterStagger: 24, // ms between falling headline letters
  cardStagger: 60,   // ms between cards lifting in
  route: 340,
} as const;
