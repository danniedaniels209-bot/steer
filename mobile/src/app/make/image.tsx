// matches screens-final/S73-Create-image.jpg
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import type { ImageModel, ImageSize } from '@/api/types';
import {
  AgCard,
  AgRow,
  AgScreen,
  FormSheetBody,
  PillTray,
  SearchPill,
  describeDataError,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';

const STYLES = ['Diagram', 'Photo', 'Vector', 'Watercolor'] as const;
const RATIOS: { label: string; value: ImageSize }[] = [
  { label: 'Square 1:1', value: 'square' },
  { label: 'Wide 16:9', value: 'wide' },
  { label: 'Tall 9:16', value: 'portrait' },
  { label: 'Banner 3:1', value: 'landscape' },
];

export default function CreateImageScreen() {
  const { make } = useSteerApis();
  const o = useOverlay();

  const [prompt, setPrompt] = useState('');
  const [model, setModel] = useState('');
  const [models, setModels] = useState<string[]>([]);
  const [style, setStyle] = useState<string>('');
  const [size, setSize] = useState<ImageSize>('square');
  const [galleryText, setGalleryText] = useState('Generated assets appear here.');

  useEffect(() => {
    let cancelled = false;
    void Promise.all([make.imageOptions().catch(() => null), make.listImages().catch(() => [])]).then(([opts, imgs]) => {
      if (cancelled) return;
      if (opts) {
        const list = Object.keys(opts.models ?? {});
        setModels(list);
        setModel(opts.default_model || list[0] || '');
      }
      if (imgs.length > 0) setGalleryText(`${imgs.length} generated asset(s) saved`);
    });
    return () => {
      cancelled = true;
    };
  }, [make]);

  const chooseModel = () => {
    o.sheet('Choose image model', (close) => (
      <FormSheetBody
        close={close}
        submitLabel="Use model"
        fields={[
          {
            name: 'model',
            label: 'Model',
            required: true,
            placeholder: models.length > 0 ? models.join(', ') : 'Image model name',
            defaultValue: model,
          },
        ]}
        onSubmit={(vals) => {
          const m = (vals.model ?? '').trim();
          setModel(m);
          o.toast(`Model: ${m}`);
        }}
      />
    ));
  };

  const runGenerate = async () => {
    const raw = prompt.trim();
    if (!raw) {
      o.toast('Describe the image first');
      return;
    }
    const fullPrompt = (style ? `${raw}, ${style.toLowerCase()} style` : raw).slice(0, 2000);
    setGalleryText('Generating...');
    try {
      const chosenModel: ImageModel | undefined =
        model === 'flux.1-dev' || model === 'flux.1-schnell' || model === 'recraft-v4.1-flash'
          ? (model as ImageModel)
          : undefined;
      const res = await make.generateImage({
        prompt: fullPrompt,
        size,
        model: chosenModel,
      });
      setGalleryText(res.id ? `Generated asset ${res.id}` : 'Image generated');
      o.toast('Visual asset generated');
    } catch (e) {
      const msg = describeDataError(e).message;
      setGalleryText(msg);
      o.toast(msg);
    }
  };

  return (
    <AgScreen
      bg="horizon-motion-field"
      backTo="/make"
      headline={['Create', 'an image.']}
      ctaLabel="Generate visual asset"
      onCtaPress={runGenerate}
    >
      <SearchPill
        icon="image"
        value={prompt}
        onChangeText={setPrompt}
        placeholder="Describe the image"
        onSubmitEditing={() => void runGenerate()}
      />

      <PillTray items={[{ label: 'Inspire me', onPress: () => router.navigate('/steer' as never) }]} />

      <PillTray
        title="Model and style"
        items={[
          { label: model ? `Model: ${model}` : 'Model', onPress: chooseModel },
          ...STYLES.map((st) => ({
            label: st,
            selected: style === st,
            onPress: () => setStyle((cur) => (cur === st ? '' : st)),
          })),
        ]}
      />

      <PillTray
        title="Aspect ratio"
        items={RATIOS.map((r) => ({
          label: r.label,
          selected: size === r.value,
          onPress: () => setSize(r.value),
        }))}
      />

      <AgCard>
        <AgRow first icon="image" title="Preview and recent gallery" sub={galleryText} />
      </AgCard>

      <PillTray
        title="Image actions"
        items={[
          { label: 'Regenerate variation', onPress: () => void runGenerate() },
          { label: 'Save to documents', onPress: () => router.navigate('/docs' as never) },
          { label: 'Use in social post', onPress: () => router.navigate('/make' as never) },
          { label: 'Use in worksheet', onPress: () => router.navigate('/learn/materials' as never) },
        ]}
      />
    </AgScreen>
  );
}
