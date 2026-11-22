/* Search STEER: one place to find any tool, screen or setting by typing what you mean.
   Before typing: places you opened recently, then sections as big tiles. While typing: instant results across
   the whole app. Nothing found: hand the words to STEER. Switched-off features and admin-only places are hidden. */
import { router } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { featureForMobilePath, useFeatureFlags } from '@/features/flags';
import { PLACES, SECTIONS, searchPlaces, type Place } from '@/features/search/registry';
import { useAdminMode } from '@/me/adminMode';
import { Field, Glass, GoButton, Icon, Page, RowCard, Screen, SectionLabel, TitleTop, color as C, font, type } from '@/ui';
import { RowIn, haptic } from '@/ui/Animations';

const RECENT_KEY = 'steer.search.recent';

export default function SearchScreen() {
  const [q, setQ] = useState('');
  const [recent, setRecent] = useState<string[]>([]);
  const { flags } = useFeatureFlags();
  const admin = useAdminMode();

  useEffect(() => {
    // a damaged saved list must never break Search: keep only valid place paths, otherwise start fresh
    SecureStore.getItemAsync(RECENT_KEY).then((v) => {
      if (!v) return;
      try {
        const parsed: unknown = JSON.parse(v);
        const known = new Set(PLACES.map((p) => p.path));
        if (Array.isArray(parsed)) setRecent(parsed.filter((x): x is string => typeof x === 'string' && known.has(x)).slice(0, 6));
      } catch { void SecureStore.deleteItemAsync(RECENT_KEY).catch(() => {}); }
    }).catch(() => {});
  }, []);

  /* only places this person can actually open */
  const available = useMemo(() => PLACES.filter((p) => {
    if (p.adminOnly && !admin.eligible) return false;
    const key = featureForMobilePath(p.path);
    return !key || flags[key] !== false;
  }), [flags, admin.eligible]);

  const results = useMemo(() => searchPlaces(q, available), [q, available]);
  const recentPlaces = recent.map((path) => available.find((p) => p.path === path)).filter(Boolean) as Place[];

  const open = (p: Place) => {
    haptic.tap();
    const next = [p.path, ...recent.filter((r) => r !== p.path)].slice(0, 6);
    setRecent(next);
    SecureStore.setItemAsync(RECENT_KEY, JSON.stringify(next)).catch(() => {});
    router.replace(p.path as never);  // the search itself drops out of the trail
  };
  const askSteer = () => router.replace(`/steer/chat?q=${encodeURIComponent(q.trim())}` as never);
  const typing = q.trim().length > 0;

  return (
    <Screen bg="me-settings" mistTop>
      <TitleTop title="Search STEER" />
      <Page>
        <Field plain icon="search" value={q} onChange={setQ} placeholder="What do you want to do?" auto="none" />
        {typing ? (
          results.length ? (
            <View accessibilityLiveRegion="polite" accessibilityLabel={`${results.length} results`}>
              {results.slice(0, 12).map((p, i) => (
                <RowIn key={p.path} index={i}>
                  <RowCard icon={p.icon} title={p.title} sub={`${p.sub} · ${p.section}`} onPress={() => open(p)} />
                </RowIn>
              ))}
              <Pressable onPress={askSteer} accessibilityRole="button" style={{ minHeight: 48, justifyContent: 'center', marginTop: 8 }}>
                <Text style={{ fontFamily: font.bodySemi, fontSize: 15, color: C.ink, textDecorationLine: 'underline' }}>Not it? Ask STEER about this</Text>
              </Pressable>
            </View>
          ) : (
            <Glass strong radius={22} style={{ marginTop: 14, padding: 18, gap: 12 }}>
              <Text style={{ fontFamily: font.head, fontSize: 18, color: C.ink }}>Nothing called that yet</Text>
              <Text style={type.body}>Ask STEER instead. It opens a chat with your words; STEER explains or shows you where it lives, and asks before doing anything.</Text>
              <GoButton label="Ask STEER" sub={`“${q.trim().slice(0, 40)}”`} onPress={askSteer} />
            </Glass>
          )
        ) : (
          <>
            {recentPlaces.length ? <SectionLabel>Recent</SectionLabel> : null}
            {recentPlaces.map((p, i) => (
              <RowIn key={p.path} index={i}><RowCard icon={p.icon} title={p.title} sub={p.sub} onPress={() => open(p)} /></RowIn>
            ))}
            <SectionLabel>Browse</SectionLabel>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 10 }}>
              {SECTIONS.filter((s) => available.some((p) => p.section === s.section)).map((s) => (
                <Pressable key={s.section} accessibilityRole="button" accessibilityLabel={`Browse ${s.section}`}
                  onPress={() => { haptic.select(); setQ(s.section); }}
                  style={({ pressed }) => ({ width: '47%', flexGrow: 1, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
                  <Glass strong radius={22} style={{ minHeight: 76, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.9)', alignItems: 'center', justifyContent: 'center' }}>
                      <Icon name={s.icon} size={20} />
                    </View>
                    <Text style={{ fontFamily: font.bodySemi, fontSize: 16, color: C.ink }}>{s.section}</Text>
                  </Glass>
                </Pressable>
              ))}
            </View>
          </>
        )}
        <View style={{ height: 20 }} />
      </Page>
    </Screen>
  );
}
