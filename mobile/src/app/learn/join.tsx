// matches screens-final/S38-Join-code.jpg
import { useRef, useState } from 'react';
import { View, type TextInputInstance } from 'react-native';
import {
  AgCard,
  AgRow,
  AgScreen,
  FieldsCard,
  PillTray,
  describeDataError,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';
import { color as C, font, TypingInput } from '@/ui';

export default function JoinClassroomScreen() {
  const { learn } = useSteerApis();
  const o = useOverlay();
  const [chars, setChars] = useState(['', '', '', '', '', '']);
  const [displayName, setDisplayName] = useState('');
  const refs = useRef<(TextInputInstance | null)[]>([]);

  const handleJoin = async () => {
    const code = chars.join('').trim();
    if (!code) {
      o.toast('Enter the classroom code');
      return;
    }
    try {
      const res = await learn.joinShare(code, displayName.trim() || undefined);
      const status = (res as { status?: string }).status;
      o.toast(status === 'pending' ? 'Join request sent — waiting for teacher approval' : 'Joined classroom');
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  return (
    <AgScreen
      bg="plan-skylight-horizon"
      tab="today"
      backTo="/learn"
      headline={['Join a', 'classroom.']}
      ctaLabel="Join classroom"
      onCtaPress={handleJoin}
    >
      <AgCard>
        <AgRow
          first
          icon="key"
          title="Classroom code"
          sub="Enter the code shared by your teacher."
        />
      </AgCard>

      <View style={{ flexDirection: 'row', gap: 7 }}>
        {chars.map((ch, idx) => (
          <TypingInput
            key={idx}
            ref={(el) => {
              refs.current[idx] = el;
            }}
            value={ch}
            maxLength={1}
            placeholder="—"
            placeholderTextColor={C.ink3}
            accessibilityLabel={`Code character ${idx + 1}`}
            onChangeText={(txt) => {
              const v = txt.slice(-1).toUpperCase();
              setChars((prev) => prev.map((c, i) => (i === idx ? v : c)));
              if (v && idx < 5) refs.current[idx + 1]?.focus();
            }}
            style={{
              flex: 1,
              minHeight: 50,
              borderRadius: 12,
              textAlign: 'center',
              fontFamily: font.headBold,
              fontSize: 18,
              color: C.ink,
              backgroundColor: 'rgba(255,255,255,0.74)',
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.95)',
            }}
          />
        ))}
      </View>

      <PillTray
        items={[{ label: "Scan teacher's QR code", disabled: true, onPress: () => {} }]}
      />

      <FieldsCard
        title="Student"
        cols={1}
        fields={[
          {
            name: 'display_name',
            label: 'Display name',
            placeholder: 'Student',
            value: displayName,
            onChangeText: setDisplayName,
          },
        ]}
      />
    </AgScreen>
  );
}
