// matches screens-final/S70-Content-helpers.jpg
import { router } from 'expo-router';
import { useState } from 'react';
import {
  AgCard,
  AgRow,
  AgScreen,
  FieldsCard,
  FormSheetBody,
  PillTray,
  describeDataError,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';

const TOOLKIT = ['Headlines', 'Captions', 'Hashtags', 'Repurpose thread'] as const;

export default function ContentHelpersScreen() {
  const { make } = useSteerApis();
  const o = useOverlay();

  const [kit, setKit] = useState<(typeof TOOLKIT)[number]>('Headlines');
  const [prompt, setPrompt] = useState('');
  const [product, setProduct] = useState('');
  const [tone, setTone] = useState('');
  const [output, setOutput] = useState('');

  const pickTone = () => {
    o.sheet('Choose brand tone', (close) => (
      <FormSheetBody
        close={close}
        submitLabel="Use tone"
        fields={[{ name: 'tone', label: 'Tone', required: true, placeholder: 'Professional, Friendly or Bold', defaultValue: tone }]}
        onSubmit={(vals) => setTone((vals.tone ?? '').trim())}
      />
    ));
  };

  const generateVariations = async () => {
    const p = prompt.trim();
    if (!p) {
      o.toast('Enter a prompt or link first');
      return;
    }
    try {
      if (kit === 'Repurpose thread') {
        const res = await make.splitThread({ text: p });
        const parts = (res.result as { parts?: string[] } | undefined)?.parts;
        const text = Array.isArray(parts) ? parts.join('\n\n') : typeof res.result === 'string' ? res.result : JSON.stringify(res.result ?? res);
        setOutput(text.slice(0, 400));
      } else {
        const brief = `${kit}: ${product.trim() ? `${p} (Product: ${product.trim()})` : p}${tone ? ` · Tone: ${tone}` : ''}`;
        const res = await make.draftContent({
          kind: kit === 'Captions' ? 'caption' : 'social_post',
          brief,
          variants: 2,
        });
        const drafts = (res.result as { drafts?: { body?: string; title?: string }[] } | undefined)?.drafts;
        const text = Array.isArray(drafts) && drafts.length > 0
          ? drafts.map((d) => d.body || d.title || '').filter(Boolean).join('\n---\n')
          : typeof res.result === 'string'
            ? res.result
            : JSON.stringify(res.result ?? res);
        setOutput(text.slice(0, 400));
      }
      o.toast('Variations generated');
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  return (
    <AgScreen
      bg="make-glass-prism"
      backTo="/make"
      headline={['Content', 'helpers.']}
      ctaLabel="Generate variations"
      onCtaPress={generateVariations}
    >
      <PillTray
        title="Toolkit"
        items={TOOLKIT.map((t) => ({
          label: t,
          selected: kit === t,
          onPress: () => setKit(t),
        }))}
      />

      <FieldsCard
        title="Input material"
        cols={2}
        fields={[
          { name: 'prompt', label: 'Prompt or article link', placeholder: 'Paste or describe', value: prompt, onChangeText: setPrompt },
          { name: 'product', label: 'Product', placeholder: 'Select product', value: product, onChangeText: setProduct },
        ]}
      />

      <AgCard title="Brand voice">
        <AgRow first icon="sliders" title="Voice preset" sub={tone || 'Choose tone'} chev onPress={pickTone} />
      </AgCard>

      <AgCard>
        <AgRow
          first
          icon="doc"
          title="Variations"
          sub={output || 'Drafts and character counts appear here.'}
        />
      </AgCard>

      <PillTray
        items={[
          { label: 'Send to content calendar', onPress: () => router.navigate('/make' as never) },
        ]}
      />
    </AgScreen>
  );
}
