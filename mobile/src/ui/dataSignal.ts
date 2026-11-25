import { useEffect, useState } from 'react';

/* "Something changed": STEER (or anything else) calls dataChanged(); every screen's data reloads quietly. */
const listeners = new Set<() => void>();
export function dataChanged(): void { listeners.forEach((l) => l()); }
export function onDataChanged(l: () => void): () => void { listeners.add(l); return () => { listeners.delete(l); }; }

/** A reload counter that also steps up when STEER changes something, for screens that load with useEffect. */
export function useReloadKey(): [number, (f: (k: number) => number) => void] {
  const [key, setKey] = useState(0);
  useEffect(() => onDataChanged(() => setKey((k) => k + 1)), []);
  return [key, setKey];
}
