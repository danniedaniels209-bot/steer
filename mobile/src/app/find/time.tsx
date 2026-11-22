// matches screens-final/S67-Time-tools.jpg
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import {
  AgCard,
  AgRow,
  AgScreen,
  FieldsCard,
  FormSheetBody,
  MetricsCard,
  PillTray,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';
import { color as C, font } from '@/ui';

const TIMER_MODES = ['Countdown', 'Pomodoro', 'Stopwatch', 'Split lap'] as const;

export default function TimeToolsScreen() {
  const { find } = useSteerApis();
  const o = useOverlay();

  const [tzName, setTzName] = useState('Time zone');
  const [tzLocal, setTzLocal] = useState('Local time —');
  const [meetingHour, setMeetingHour] = useState(9);

  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [workDays, setWorkDays] = useState('');
  const [targetDate, setTargetDate] = useState('');

  const [mode, setMode] = useState<(typeof TIMER_MODES)[number]>('Countdown');
  const [running, setRunning] = useState(false);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      setSeconds((prev) => {
        if (mode === 'Stopwatch' || mode === 'Split lap') return prev + 1;
        if (prev <= 1) {
          setRunning(false);
          setTimeout(() => o.toast('Focus timer finished'), 0);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [running, mode, o]);

  const checkTimezone = () => {
    o.sheet('Check time zone', (close) => (
      <FormSheetBody
        close={close}
        submitLabel="Check time"
        fields={[{ name: 'timezone', label: 'IANA time zone', required: true, placeholder: 'Region/City timezone' }]}
        onSubmit={async (vals) => {
          const tz = (vals.timezone ?? '').trim();
          const res = await find.timeNow(tz);
          setTzName(tz);
          setTzLocal(`Local time ${res.local || res.iso || res.time || '—'}`);
        }}
      />
    ));
  };

  const recalcBusinessDays = async (nextFrom: string, nextTo: string, nextDays: string) => {
    if (nextFrom && nextTo) {
      try {
        const res = await find.workingDaysBetween(nextFrom, nextTo);
        setWorkDays(String(res.working_days ?? res.days ?? ''));
      } catch {
        /* wait for valid ISO date */
      }
    } else if (nextFrom && nextDays && Number(nextDays) > 0) {
      try {
        const res = await find.addWorkingDays(nextFrom, Number(nextDays));
        setTargetDate(String(res.result || res.date || ''));
      } catch {
        /* wait for valid ISO date */
      }
    }
  };

  const toggleTimer = () => {
    if (!running) {
      if (seconds === 0 && mode !== 'Stopwatch' && mode !== 'Split lap') {
        setSeconds(1500);
      }
      setRunning(true);
    } else {
      setRunning(false);
    }
  };

  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const sc = seconds % 60;

  return (
    <AgScreen
      bg="plan-skylight-horizon"
      backTo="/find"
      headline={['Time', 'tools.']}
      ctaLabel={running ? 'Pause focus timer' : 'Start focus timer'}
      onCtaPress={toggleTimer}
    >
      <AgCard title="World clock">
        <AgRow first icon="globe" title={tzName} sub={tzLocal} chev onPress={checkTimezone} />
      </AgCard>

      <AgCard>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <Text style={{ fontFamily: font.bodyBold, fontSize: 12.5, color: C.ink }}>Align meeting hours</Text>
          <Text style={{ fontFamily: font.bodySemi, fontSize: 13, color: C.ink }}>
            {String(meetingHour).padStart(2, '0')}:00
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Pressable
            onPress={() => setMeetingHour((v) => Math.max(0, v - 1))}
            accessibilityRole="button"
            accessibilityLabel="Earlier hour"
            style={{
              width: 44,
              height: 44,
              borderRadius: 12,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: 'rgba(255,255,255,0.78)',
              borderWidth: 1,
              borderColor: 'rgba(0,0,0,0.08)',
            }}
          >
            <Text style={{ fontFamily: font.bodyBold, fontSize: 18, color: C.ink }}>−</Text>
          </Pressable>
          <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: 'rgba(0,0,0,0.12)', overflow: 'hidden' }}>
            <View
              style={{
                width: `${(meetingHour / 23) * 100}%`,
                height: '100%',
                backgroundColor: C.orange,
                borderRadius: 3,
              }}
            />
          </View>
          <Pressable
            onPress={() => setMeetingHour((v) => Math.min(23, v + 1))}
            accessibilityRole="button"
            accessibilityLabel="Later hour"
            style={{
              width: 44,
              height: 44,
              borderRadius: 12,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: 'rgba(255,255,255,0.78)',
              borderWidth: 1,
              borderColor: 'rgba(0,0,0,0.08)',
            }}
          >
            <Text style={{ fontFamily: font.bodyBold, fontSize: 18, color: C.ink }}>+</Text>
          </Pressable>
        </View>
      </AgCard>

      <FieldsCard
        title="Business days"
        cols={2}
        fields={[
          {
            name: 'from',
            label: 'From',
            placeholder: 'Choose date',
            value: fromDate,
            onChangeText: (v) => {
              setFromDate(v);
              void recalcBusinessDays(v, toDate, workDays);
            },
          },
          {
            name: 'to',
            label: 'To',
            placeholder: 'Choose date',
            value: toDate,
            onChangeText: (v) => {
              setToDate(v);
              void recalcBusinessDays(fromDate, v, workDays);
            },
          },
          {
            name: 'days',
            label: 'Days',
            placeholder: '0',
            keyboardType: 'number-pad',
            value: workDays,
            onChangeText: (v) => {
              setWorkDays(v);
              void recalcBusinessDays(fromDate, toDate, v);
            },
          },
          { name: 'target', label: 'Target', placeholder: '—', value: targetDate, readOnly: true },
        ]}
      />

      <MetricsCard
        items={[
          { label: 'Days', value: String(d) },
          { label: 'Hours', value: String(h) },
          { label: 'Minutes', value: String(m) },
          { label: 'Seconds', value: String(sc) },
        ]}
      />

      <PillTray
        title="Timer tools"
        items={TIMER_MODES.map((tm) => ({
          label: tm,
          selected: mode === tm,
          onPress: () => {
            setMode(tm);
            setRunning(false);
            setSeconds(0);
          },
        }))}
      />
    </AgScreen>
  );
}
