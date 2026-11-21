import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { useFeatureFlags } from '@/features/flags';
import {
  Card,
  Glass,
  Icon,
  Pill,
  SmallButton,
  TipTarget,
  ToggleRow,
  color as C,
  font,
  type,
  useOverlay,
} from '@/ui';
import {
  MAX_TODAY_PINS,
  TODAY_TOOLS,
  isTodayToolVisible,
  useTodayTools,
  type TodayToolItem,
} from './store';

/**
 * Adaptive Today "Pinned" section with "Edit" manual pin/unpin sheet.
 * Drop-in replacement for the static Pinned block in src/app/(tabs)/index.tsx.
 */
export function TodayPinnedSection() {
  const { flags } = useFeatureFlags();
  const overlay = useOverlay();
  const { topTools, entries, recordUse } = useTodayTools(flags, MAX_TODAY_PINS);

  const openTool = (item: TodayToolItem) => {
    recordUse(item.key);
    router.push(item.route as never);
  };

  const openEditSheet = () => {
    overlay.sheet('Pinned tools', () => <EditPinnedSheet />);
  };

  return (
    <>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          minHeight: 48,
          marginTop: 12,
        }}
      >
        <Text style={[type.title]}>Pinned</Text>
        <Pressable
          onPress={openEditSheet}
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel="Edit pinned tools"
          style={{
            minHeight: 48,
            minWidth: 48,
            paddingHorizontal: 10,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={{ fontFamily: font.bodySemi, fontSize: 14, color: C.ink2 }}>
            Edit
          </Text>
        </Pressable>
      </View>
      <TipTarget
        tip={{
          key: 'S11:pins',
          title: 'Your shortcuts',
          text: 'The places you use most, one tap away.',
        }}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {topTools.map((item) => (
            <Pressable
              key={item.key}
              onPress={() => openTool(item)}
              accessibilityRole="button"
              accessibilityLabel={item.label}
              style={{ alignItems: 'center', gap: 8, width: '24%', minHeight: 48 }}
            >
              <Glass
                strong
                radius={26}
                style={{
                  width: 52,
                  height: 52,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name={item.icon} />
              </Glass>
              <Text
                style={{ fontFamily: font.bodySemi, fontSize: 14, color: C.ink }}
                numberOfLines={1}
              >
                {item.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </TipTarget>
    </>
  );

  function EditPinnedSheet() {
    const live = useTodayTools(flags, MAX_TODAY_PINS);
    const available = TODAY_TOOLS.filter((item) => isTodayToolVisible(item, flags));

    return (
      <View style={{ gap: 12 }}>
        <Text style={type.rowSub}>
          Manual pins always appear first on Today (up to {MAX_TODAY_PINS}). Remaining slots adapt to the tools you use most.
        </Text>
        <Card>
          <ToggleRow
            first
            icon="spark"
            title="Adapt Today to how I use STEER"
            sub="Fill unpinned slots with your most-used tools."
            value={live.adaptiveEnabled}
            onChange={(next) => {
              void live.setAdaptiveEnabled(next);
            }}
          />
        </Card>
        {live.manualPins.length > 0 ? (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={type.rowSub}>
              {live.manualPins.length} of {MAX_TODAY_PINS} pinned manually
            </Text>
            <SmallButton
              label="Use automatic only"
              onPress={() => {
                void live.setManualPins([]);
              }}
            />
          </View>
        ) : null}
        <Card title="Choose shortcuts">
          {available.map((item, idx) => {
            const pinned = live.manualPins.includes(item.key);
            const count = live.entries[item.key]?.count ?? entries[item.key]?.count ?? 0;
            return (
              <Pressable
                key={item.key}
                onPress={() => {
                  void live.togglePin(item.key);
                }}
                accessibilityRole="button"
                accessibilityLabel={`${pinned ? 'Unpin' : 'Pin'} ${item.label}`}
                accessibilityState={{ selected: pinned }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                  minHeight: 52,
                  paddingVertical: 8,
                  borderTopWidth: idx === 0 ? 0 : 1,
                  borderTopColor: C.hairline,
                }}
              >
                <Icon name={item.icon} color={pinned ? C.orange : C.ink} />
                <View style={{ flex: 1 }}>
                  <Text style={type.rowTitle}>{item.label}</Text>
                  <Text style={[type.rowSub, { fontSize: 12 }]}>
                    {pinned
                      ? 'Pinned manually'
                      : count > 0
                        ? `Used ${count} ${count === 1 ? 'time' : 'times'}`
                        : 'Automatic'}
                  </Text>
                </View>
                <Pill label={pinned ? 'Pinned' : 'Pin'} tone={pinned ? 'on' : 'off'} />
              </Pressable>
            );
          })}
        </Card>
      </View>
    );
  }
}
