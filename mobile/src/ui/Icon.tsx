/* Line icons (24x24, 1.75 stroke), the same set as the prototype (kit.js + claude.js). */
import { Platform } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { color as C } from './tokens';

/* Decorative icons are hidden from screen readers; browsers take aria-hidden, phones take accessible={false}. */
const ICON_A11Y = Platform.OS === 'web' ? ({ 'aria-hidden': true } as object) : { accessible: false };

const PATHS = {
 "wheel": "<circle cx=\"12\" cy=\"12\" r=\"9.6\"/><circle cx=\"12\" cy=\"12\" r=\"2.3\" fill=\"currentColor\"/><path d=\"M12 9.7V2.6M9.9 13.2 3.9 16.6M14.1 13.2l6 3.4\"/>",
 "today": "<rect x=\"3.5\" y=\"5\" width=\"17\" height=\"15.5\" rx=\"3\"/><path d=\"M3.5 10h17M8 3v4M16 3v4\"/>",
 "chat": "<path d=\"M4 5.5h16v10.5H9.5L5 20v-4H4z\"/>",
 "bag": "<path d=\"M5 8h14l-1.2 12H6.2L5 8Z\"/><path d=\"M9 8V6.5a3 3 0 0 1 6 0V8\"/>",
 "me": "<circle cx=\"12\" cy=\"8.5\" r=\"4\"/><path d=\"M4.5 20.5a7.5 7.5 0 0 1 15 0\"/>",
 "menu": "<path d=\"M4 7h16M4 12h16M4 17h16\"/>",
 "bell": "<path d=\"M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15L6 16Z\"/><path d=\"M10 20.5a2 2 0 0 0 4 0\"/>",
 "back": "<path d=\"M15 5 8 12l7 7\"/>",
 "close": "<path d=\"M6 6l12 12M18 6 6 18\"/>",
 "chev": "<path d=\"m9 6 6 6-6 6\"/>",
 "down": "<path d=\"m6 9 6 6 6-6\"/>",
 "arrow": "<path d=\"M3 12h17M14 6l6 6-6 6\"/>",
 "up": "<path d=\"M12 19V5M6 11l6-6 6 6\"/>",
 "mic": "<rect x=\"9\" y=\"3\" width=\"6\" height=\"11\" rx=\"3\"/><path d=\"M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21\"/>",
 "clip": "<path d=\"m20 11-8.5 8.5a5 5 0 0 1-7-7L13 4a3.5 3.5 0 0 1 5 5l-8.4 8.4a2 2 0 0 1-2.8-2.8L14.5 7\"/>",
 "spark": "<path d=\"M12 3.5 13.8 10.2 20.5 12l-6.7 1.8L12 20.5l-1.8-6.7L3.5 12l6.7-1.8L12 3.5Z\"/>",
 "check": "<path d=\"m5 12.5 4.5 4.5L19 7\"/>",
 "tasks": "<rect x=\"5\" y=\"4\" width=\"14\" height=\"17\" rx=\"2.5\"/><path d=\"M9 4V2.8h6V4M8.5 12.5l2.5 2.5 4.5-5\"/>",
 "book": "<path d=\"M3 5.5c3-1.3 6-1.3 9 0v14c-3-1.3-6-1.3-9 0v-14Z\"/><path d=\"M12 5.5c3-1.3 6-1.3 9 0v14c-3-1.3-6-1.3-9 0\"/>",
 "coins": "<ellipse cx=\"9\" cy=\"7\" rx=\"5\" ry=\"2.5\"/><path d=\"M4 7v4c0 1.4 2.2 2.5 5 2.5s5-1.1 5-2.5V7\"/><ellipse cx=\"15\" cy=\"14\" rx=\"5\" ry=\"2.5\"/><path d=\"M10 14v3c0 1.4 2.2 2.5 5 2.5s5-1.1 5-2.5v-3\"/>",
 "grid": "<rect x=\"4\" y=\"4\" width=\"6.5\" height=\"6.5\" rx=\"2\"/><rect x=\"13.5\" y=\"4\" width=\"6.5\" height=\"6.5\" rx=\"2\"/><rect x=\"4\" y=\"13.5\" width=\"6.5\" height=\"6.5\" rx=\"2\"/><rect x=\"13.5\" y=\"13.5\" width=\"6.5\" height=\"6.5\" rx=\"2\"/>",
 "mail": "<rect x=\"3\" y=\"5.5\" width=\"18\" height=\"13\" rx=\"2.5\"/><path d=\"m4 7 8 6 8-6\"/>",
 "cal": "<rect x=\"3.5\" y=\"5\" width=\"17\" height=\"15.5\" rx=\"3\"/><path d=\"M3.5 10h17M8 3v4M16 3v4M8 14h3\"/>",
 "phone": "<path d=\"M7 3h3l1.2 4.1-2.1 1.5a14 14 0 0 0 6.3 6.3l1.5-2.1L21 14v3a4 4 0 0 1-4 4A14 14 0 0 1 3 7a4 4 0 0 1 4-4Z\"/>",
 "search": "<circle cx=\"11\" cy=\"11\" r=\"6.5\"/><path d=\"m16 16 4 4\"/>",
 "shield": "<path d=\"M12 3 5 6v6c0 4.4 3 7.7 7 9 4-1.3 7-4.6 7-9V6l-7-3Z\"/><path d=\"m9 12 2.2 2.2L15.5 10\"/>",
 "keyboard": "<rect x=\"2.5\" y=\"6\" width=\"19\" height=\"12\" rx=\"2.5\"/><path d=\"M6 10h.01M9.5 10h.01M13 10h.01M16.5 10h.01M7 14h10\"/>",
 "send": "<path d=\"M21 3 10 14\"/><path d=\"M21 3 14.5 21l-4.5-7-7-4.5L21 3Z\"/>",
 "doc": "<path d=\"M6 3h8l5 5v13H6V3Z\"/><path d=\"M14 3v5h5M9 13h6M9 17h6\"/>",
 "pen": "<path d=\"M4 20h4L19 9l-4-4L4 16v4Z\"/><path d=\"m13.5 6.5 4 4\"/>",
 "undo": "<path d=\"M9 14 4 9l5-5\"/><path d=\"M4 9h10a6 6 0 0 1 0 12h-3\"/>",
 "eye": "<path d=\"M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z\"/><circle cx=\"12\" cy=\"12\" r=\"2.5\"/>",
 "pin": "<path d=\"M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11Z\"/><circle cx=\"12\" cy=\"10\" r=\"2.3\"/>",
 "scan": "<path d=\"M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16\"/>",
 "plus": "<path d=\"M12 5v14M5 12h14\"/>",
 "sound": "<path d=\"M4 10v4h4l5 4V6L8 10H4Z\"/><path d=\"M16.5 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11\"/>",
 "dots": "<circle cx=\"6\" cy=\"12\" r=\"1.4\" fill=\"currentColor\"/><circle cx=\"12\" cy=\"12\" r=\"1.4\" fill=\"currentColor\"/><circle cx=\"18\" cy=\"12\" r=\"1.4\" fill=\"currentColor\"/>",
 "gear": "<circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8\"/>",
 "hour": "<path d=\"M7 3.5h10M7 20.5h10\"/><path d=\"M8 3.5c0 4.5 8 4.5 8 8.5s-8 4-8 8.5M16 3.5c0 4.5-8 4.5-8 8.5s8 4 8 8.5\"/>",
 "cloud": "<path d=\"M7 18.5h10a4 4 0 0 0 .5-7.97A6 6 0 0 0 6 10a4.3 4.3 0 0 0 1 8.5Z\"/>",
 "wallet": "<rect x=\"3.5\" y=\"6\" width=\"17\" height=\"13\" rx=\"3\"/><path d=\"M3.5 10h17M15.5 14.5h2\"/>",
 "bellx": "<path d=\"M6 16v-5a6 6 0 0 1 9.4-4.9M18 11v5l1.5 2h-15\"/><path d=\"M10 20.5a2 2 0 0 0 4 0M4 4l16 16\"/>",
 "refresh": "<path d=\"M20 12a8 8 0 0 1-14 5.3M4 12a8 8 0 0 1 14-5.3\"/><path d=\"M18 3v4h-4M6 21v-4h4\"/>",
 "list": "<path d=\"M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01\"/>",
 "todo": "<path d=\"M10.5 6H20M10.5 12H20M10.5 18H20\"/><path d=\"m3.5 6 1.5 1.5L7.5 5M3.5 12l1.5 1.5L7.5 11M4 18h2.5\"/>",
 "file": "<path d=\"M6 3h8l5 5v13H6V3Z\"/><path d=\"M14 3v5h5\"/>",
 "code": "<path d=\"m8 8-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14\"/>",
 "camera": "<path d=\"M4 8h3l2-2.5h6L17 8h3v11H4V8Z\"/><circle cx=\"12\" cy=\"13.5\" r=\"3.5\"/>",
 "wave": "<path d=\"M4 10v4M7 7v10M10 9v6M13 4v16M16 8v8M19 10v4\"/>",
 "trash": "<path d=\"M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13\"/>",
 "play": "<path d=\"M7 4.5v15l12-7.5L7 4.5Z\"/>",
 "save": "<path d=\"M5 4h11l3 3v13H5V4Z\"/><path d=\"M8 4v5h7V4M8 20v-6h8v6\"/>",
 "share": "<circle cx=\"6\" cy=\"12\" r=\"2.5\"/><circle cx=\"18\" cy=\"6\" r=\"2.5\"/><circle cx=\"18\" cy=\"18\" r=\"2.5\"/><path d=\"m8.2 10.8 7.6-3.6M8.2 13.2l7.6 3.6\"/>",
 "folder": "<path d=\"M3.5 7a2 2 0 0 1 2-2H10l2 2.5h6.5a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V7Z\"/>",
 "moon": "<path d=\"M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5Z\"/>",
 "history": "<path d=\"M4 12a8 8 0 1 0 2.4-5.7L4 8.5\"/><path d=\"M4 4v4.5h4.5M12 8v4.5l3 2\"/>",
 "alert": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 7.5v5.5M12 16.5h.01\"/>",
 "ring": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"m8 12.5 2.8 2.8L16.5 9.5\"/>",
 "help": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01\"/>",
 "user": "<circle cx=\"12\" cy=\"8.5\" r=\"4\"/><path d=\"M4.5 20.5a7.5 7.5 0 0 1 15 0\"/>",
 "bag2": "<path d=\"M5 8h14l-1.2 12H6.2L5 8Z\"/><path d=\"M9 8V6.5a3 3 0 0 1 6 0V8\"/>",
 "stop": "<rect x=\"6\" y=\"6\" width=\"12\" height=\"12\" rx=\"2.5\"/>",
 "cursor": "<path d=\"M9 4h6M9 20h6M12 4v16M4 9v6h4M20 9v6h-4\"/>"
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 22, color = C.ink, strokeWidth = 1.75 }: { name: IconName; size?: number; color?: string; strokeWidth?: number }) {
  const body = PATHS[name].replace(/currentColor/g, color);
  const xml = `<svg viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
  return <SvgXml xml={xml} width={size} height={size} {...ICON_A11Y} />;
}
