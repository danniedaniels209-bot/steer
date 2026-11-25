// matches screens-final/S74-Files-spreadsheets.jpg
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  AgCard,
  AgRow,
  AgScreen,
  FormSheetBody,
  MetricsCard,
  PillTray,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';
import { reportLoadError } from '@/features/loadproblem/LoadProblem';

export default function FilesSpreadsheetsScreen() {
  const { make } = useSteerApis();
  const o = useOverlay();
  const [usedCount, setUsedCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void make
      .listFiles()
      .then((list) => {
        if (!cancelled) setUsedCount(list.length);
      })
      .catch(reportLoadError);
    return () => {
      cancelled = true;
    };
  }, [make]);

  const openConvert = () => {
    o.sheet('Web table to spreadsheet', (close) => (
      <FormSheetBody
        close={close}
        submitLabel="Convert table"
        fields={[{ name: 'url', label: 'Page URL', required: true, placeholder: 'https://...' }]}
        onSubmit={async (vals) => {
          await make.extractTablesToSpreadsheet({ url: (vals.url ?? '').trim() });
          o.toast('Spreadsheet created');
        }}
      />
    ));
  };

  const openExport = (format: 'docx' | 'pdf') => {
    o.sheet(`Export ${format.toUpperCase()}`, (close) => (
      <FormSheetBody
        close={close}
        submitLabel={`Export ${format.toUpperCase()}`}
        fields={[
          { name: 'title', label: 'Document title', required: true, placeholder: 'Enter title' },
          { name: 'markdown', label: 'Content', required: true, placeholder: 'Write document text' },
        ]}
        onSubmit={async (vals) => {
          await make.createGeneratedDocument({
            title: (vals.title ?? '').trim(),
            markdown: (vals.markdown ?? '').trim(),
            format,
          });
          o.toast(`${format.toUpperCase()} saved`);
        }}
      />
    ));
  };

  return (
    <AgScreen
      bg="corp-archive-louvers"
      backTo="/make"
      headline={['Files and', 'spreadsheets.']}
      ctaLabel="Convert web table"
      onCtaPress={openConvert}
    >
      <AgCard title="Convert">
        <AgRow
          first
          icon="table"
          title="Web table to spreadsheet"
          sub="Paste a table link"
          chev
          onPress={openConvert}
        />
      </AgCard>

      <AgCard title="Export document">
        <AgRow
          first
          icon="doc"
          title="Choose template"
          chev
          onPress={() => router.navigate('/make/templates' as never)}
        />
      </AgCard>

      <PillTray
        items={[
          { label: 'Export Word', onPress: () => openExport('docx') },
          { label: 'Export PDF', onPress: () => openExport('pdf') },
        ]}
      />

      <MetricsCard
        items={[
          { label: 'Storage used', value: String(usedCount) },
          { label: 'Quota', value: '—' },
        ]}
      />
    </AgScreen>
  );
}
