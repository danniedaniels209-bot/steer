import { useEffect } from 'react';
import { getMobileRuntime, type MobileRuntime } from './src/runtime';

/** Only storage/session lifecycle is active. Screens and styling are on hold by user request. */
export default function App() {
  useEffect(() => {
    let disposed = false;
    let runtime: MobileRuntime | undefined;
    void getMobileRuntime().then(async (instance) => {
      if (disposed) return;
      runtime = instance;
      await instance.start();
    }).catch(() => { console.error('STEER local data initialization failed'); });
    return () => { disposed = true; runtime?.stop(); };
  }, []);
  return null;
}
