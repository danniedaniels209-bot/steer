// matches screens-final/S69-Teacher-helpers.jpg
import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import {
  AgCard,
  AgRow,
  AgScreen,
  FieldsCard,
  Grid2Tiles,
  PillTray,
  describeDataError,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';
import { color as C, font } from '@/ui';

export default function TeacherHelpersScreen() {
  const { learn } = useSteerApis();
  const o = useOverlay();

  const [subject, setSubject] = useState('');
  const [grade, setGrade] = useState('');
  const [duration, setDuration] = useState('');
  const [objective, setObjective] = useState('');
  const [lastPlan, setLastPlan] = useState<string>('');

  const exportDoc = async (format: 'docx' | 'pdf') => {
    const sub = subject.trim();
    if (!lastPlan && !sub) {
      o.toast('Generate a lesson plan first');
      return;
    }
    try {
      await learn.exportLessonDocument(sub || 'Lesson plan', format, lastPlan || sub);
      o.toast(`Exported ${format.toUpperCase()} to Files`);
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  const generatePlan = async () => {
    const sub = subject.trim();
    const obj = objective.trim();
    if (!sub || !obj) {
      o.toast('Enter subject and curriculum objective');
      return;
    }
    try {
      const res = await learn.generateLessonPlan({
        subject: sub,
        topic: obj,
        grade: grade.trim() || undefined,
        duration: duration.trim() || undefined,
      });
      const text = typeof res.result === 'string' ? res.result : JSON.stringify(res, null, 2);
      setLastPlan(text);
      o.sheet('Lesson plan', () => (
        <View style={{ marginTop: 12 }}>
          <Text style={{ fontFamily: font.body, fontSize: 14, lineHeight: 20, color: C.ink }}>{text}</Text>
        </View>
      ));
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  return (
    <AgScreen
      bg="learn-auditorium-mist"
      backTo="/learn"
      headline={['Teacher', 'helpers.']}
      ctaLabel="Generate lesson plan"
      onCtaPress={() => void generatePlan()}
    >
      <Grid2Tiles
        items={[
          { icon: 'book', label: 'Lesson planner', onPress: () => router.navigate('/tools/education_lesson_plan' as never) },
          { icon: 'doc', label: 'Differentiated worksheets', onPress: () => router.navigate('/tools/education_worksheet' as never) },
          { icon: 'listcheck', label: 'Rubric builder', onPress: () => router.navigate('/tools/education_marking_draft' as never) },
          { icon: 'cal', label: 'Assignment back-planner', onPress: () => router.navigate('/tools/education_assignments' as never) },
        ]}
      />

      <FieldsCard
        title="Lesson objective"
        cols={2}
        fields={[
          { name: 'subject', label: 'Subject', placeholder: 'Subject', value: subject, onChangeText: setSubject },
          { name: 'grade', label: 'Grade', placeholder: 'Choose level', value: grade, onChangeText: setGrade },
          { name: 'duration', label: 'Duration', placeholder: 'Choose duration', value: duration, onChangeText: setDuration },
          { name: 'objective', label: 'Curriculum objective', placeholder: 'Enter objective', value: objective, onChangeText: setObjective },
        ]}
      />

      <AgCard title="Rubric">
        <AgRow
          first
          icon="listcheck"
          title="Criterion"
          sub="Scoring level —"
          chev
          onPress={() => router.navigate('/tools/education_marking_draft' as never)}
        />
      </AgCard>

      <PillTray
        items={[
          { label: 'Export Word', onPress: () => void exportDoc('docx') },
          { label: 'Export PDF', onPress: () => void exportDoc('pdf') },
        ]}
      />
    </AgScreen>
  );
}
