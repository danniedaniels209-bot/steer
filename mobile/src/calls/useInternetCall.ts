/* React glue for the call screen: one InternetCall per open call, closed on unmount or when the call ends. */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { PeopleCall } from '@/api/types';
import { engine } from '@/ui/data';
import { InternetCall, type InternetCallDeps, type InternetCallState } from './internet';
import { nativePeerFactory, resetCallAudio, routeCallAudio } from './native';

async function appDeps(): Promise<InternetCallDeps> {
  const api = await engine();
  const rtc = await nativePeerFactory();
  return {
    baseUrl: api.baseUrl,
    rtc,
    token: async (fresh) => {
      if (fresh) await api.me().catch(() => undefined); // a 401 here refreshes the session
      const token = api.currentSession?.access_token;
      if (!token) throw new Error('Sign in to STEER to use call audio');
      return token;
    },
    request: (path, method = 'GET') => api.request(path, { method }),
    socket: (url) => new WebSocket(url) as unknown as ReturnType<InternetCallDeps['socket']>,
  };
}

export function useInternetCall(call: PeopleCall | null, uid: string) {
  const ref = useRef<InternetCall | null>(null);
  const latest = useRef(call);
  const [state, setState] = useState<InternetCallState | null>(null);
  const [setupError, setSetupError] = useState('');
  const [speaker, setSpeaker] = useState(false);
  const [canRoute, setCanRoute] = useState(false);
  const routed = useRef(false);
  const callId = call?.id;
  const live = call?.status === 'ringing' || call?.status === 'active';

  // Runs before the setup effect below, so setup always sees the newest snapshot.
  useEffect(() => { latest.current = call; if (call) ref.current?.update(call); }, [call]);

  useEffect(() => {
    if (!callId || !uid || !live) return;
    let cancelled = false, instance: InternetCall | null = null, unsubscribe = () => {};
    appDeps().then((deps) => {
      const snapshot = latest.current;
      if (cancelled || !snapshot) return;
      instance = new InternetCall(deps, snapshot, uid);
      ref.current = instance;
      unsubscribe = instance.subscribe(setState);
      setState(instance.state);
      instance.prepare().catch(() => {}); // socket only, no capture
      instance.update(snapshot);
    }).catch((e: Error) => { if (!cancelled) setSetupError(e.message || 'Call audio is not available on this phone'); });
    return () => {
      cancelled = true; instance?.close(); unsubscribe(); ref.current = null;
      if (routed.current) { routed.current = false; void resetCallAudio().catch(() => {}); }
    };
  }, [callId, uid, live]);

  // Earpiece by default once media starts, like a phone call.
  const capturing = state?.status === 'connecting' || state?.status === 'connected';
  useEffect(() => {
    if (!capturing || routed.current) return;
    routed.current = true;
    routeCallAudio(false).then(setCanRoute).catch(() => setCanRoute(false));
  }, [capturing]);

  const accept = useCallback(async (): Promise<PeopleCall> => {
    const instance = ref.current;
    if (!instance) throw new Error(setupError || 'Call audio is still starting. Try again in a moment.');
    return instance.accept<PeopleCall>();
  }, [setupError]);
  const toggleMute = useCallback(() => { const i = ref.current; if (i) i.setMuted(!i.state.muted); }, []);
  const toggleCamera = useCallback(() => { const i = ref.current; if (i) i.setCamera(!i.state.camera); }, []);
  const toggleSpeaker = useCallback(() => {
    const next = !speaker;
    routeCallAudio(next).then((ok) => { if (ok) setSpeaker(next); }).catch(() => {});
  }, [speaker]);

  return { state, error: state?.error || setupError, capturing, speaker, canRoute, accept, toggleMute, toggleCamera, toggleSpeaker };
}
