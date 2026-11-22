import { Pressable, Text, View } from 'react-native';
import { Glass, Icon, color as C, font, type IconName } from '@/ui';

export type HubTile = { label: string; icon: IconName; onPress: () => void; hint?: string };

/** Four large, labelled entry points shared by the section hubs. */
export function HubTiles({ items }: { items: readonly [HubTile, HubTile, HubTile, HubTile] }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4 }}>
    {items.map((item) => <Pressable key={item.label} onPress={item.onPress}
      accessibilityRole="button" accessibilityLabel={item.label}
      style={{ width: '48%', minHeight: 108 }}>
      <Glass strong radius={22} style={{ flex: 1, padding: 14, justifyContent: 'space-between', gap: 8 }}>
        <Icon name={item.icon} size={24} color={C.ink} />
        <View>
          <Text style={{ fontFamily: font.bodySemi, fontSize: 17, lineHeight: 21, color: C.ink }}>{item.label}</Text>
          {item.hint ? <Text style={{ fontFamily: font.body, fontSize: 13, color: C.ink2, marginTop: 2 }}>{item.hint}</Text> : null}
        </View>
      </Glass>
    </Pressable>)}
  </View>;
}
