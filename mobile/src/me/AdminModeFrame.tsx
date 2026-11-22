import { router, usePathname } from 'expo-router';
import { useEffect, useRef, type ReactNode } from 'react';
import { BackHandler, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, color as C, font } from '@/ui';
import { getAdminModeStore, useAdminMode } from './adminMode';

const SECTIONS = [
  { label: 'Home', icon: 'today', path: '/me/admin' },
  { label: 'Accounts', icon: 'user', path: '/me/admin/users' },
  { label: 'Phones', icon: 'phone', path: '/me/admin/devices' },
  { label: 'Controls', icon: 'gear', path: '/me/admin/system' },
  { label: 'Activity', icon: 'history', path: '/me/admin/audit' },
] as const;

/** Wraps the root navigator so admin navigation has its own banner and bottom bar. */
export function AdminModeFrame({ children }: { children: ReactNode }) {
  const { active, returnPath } = useAdminMode();
  const path = usePathname();
  const insets = useSafeAreaInsets();
  const wasActive = useRef(false);

  useEffect(() => {
    if (active && !path.startsWith('/me/admin') && !path.startsWith('/guide')) router.replace('/me/admin' as never);
    if (!active && wasActive.current && path.startsWith('/me/admin')) router.replace(returnPath as never);
    wasActive.current = active;
  }, [active, path, returnPath]);

  useEffect(() => {
    if (!active || !path.startsWith('/me/admin')) return;
    void import('@/runtime').then(({ getMobileRuntime }) => getMobileRuntime())
      .then((rt) => getAdminModeStore().verify(rt.api)).catch(() => {});
  }, [active, path]);

  useEffect(() => {
    if (!active) return;
    // Phone back button in admin mode is predictable: a sub-screen goes to Admin home, Admin home leaves admin mode.
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (path === '/me/admin') void getAdminModeStore().exit();
      else router.replace('/me/admin' as never);
      return true;
    });
    return () => sub.remove();
  }, [active, path]);

  const back = async () => {
    await getAdminModeStore().exit();
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.mist }}>
      {active ? (
        <View style={{ paddingTop: insets.top, backgroundColor: '#191919' }}>
          <View style={{ height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Icon name="shield" color={C.orange} size={20} />
              <Text style={{ color: '#FFFFFF', fontFamily: font.bodyBold, fontSize: 15 }}>Admin mode</Text>
            </View>
            <Pressable onPress={() => void back()} accessibilityRole="button" accessibilityLabel="Back to STEER"
              style={{ minHeight: 44, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: '#FFFFFF', fontFamily: font.bodySemi, fontSize: 13 }}>Back to STEER</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
      <View style={{ flex: 1 }}>{children}</View>
      {active ? (
        <View style={{ backgroundColor: '#191919', paddingBottom: insets.bottom, paddingHorizontal: 4, flexDirection: 'row' }}>
          {SECTIONS.map((section) => {
            const selected = section.path === '/me/admin' ? path === '/me/admin'
              : section.path === '/me/admin/system'
                ? ['/me/admin/system', '/me/admin/features', '/me/admin/policies', '/me/admin/updates', '/me/admin/releases']
                  .some((prefix) => path === prefix || path.startsWith(prefix + '/'))
                : path === section.path || path.startsWith(section.path + '/');
            return (
              <Pressable key={section.label} onPress={() => router.navigate(section.path as never)} accessibilityRole="tab"
                accessibilityState={{ selected }} accessibilityLabel={section.label}
                style={{ flex: 1, minHeight: 58, alignItems: 'center', justifyContent: 'center', gap: 3 }}>
                <Icon name={section.icon} color={selected ? C.orange : '#D5D5D5'} size={19} />
                <Text style={{ color: selected ? '#FFFFFF' : '#D5D5D5', fontFamily: font.bodySemi, fontSize: 10 }}>{section.label}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}
