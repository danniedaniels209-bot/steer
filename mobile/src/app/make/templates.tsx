// matches screens-final/S40-Templates-invoices.jpg
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import type { TemplateDocument, TemplateSpec } from '@/api/make';
import {
  AgCard,
  AgRow,
  AgScreen,
  FieldsCard,
  FormSheetBody,
  NAIRA,
  PillTray,
  describeDataError,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';
import { ago } from '@/ui';
import { useReloadKey } from '@/ui/dataSignal';

export default function TemplatesInvoicesScreen() {
  const { make } = useSteerApis();
  const o = useOverlay();

  const [businessName, setBusinessName] = useState('');
  const [taxId, setTaxId] = useState('');
  const [bankName, setBankName] = useState('');
  const [templates, setTemplates] = useState<TemplateSpec[]>([]);
  const [docs, setDocs] = useState<TemplateDocument[]>([]);
  const [reloadKey, setReloadKey] = useReloadKey();

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      make.getTemplateProfile().catch(() => null),
      make.listTemplates().catch(() => []),
      make.listTemplateDocuments().catch(() => []),
    ]).then(([pr, tps, dcs]) => {
      if (cancelled) return;
      if (pr) {
        if (pr.business_name) setBusinessName(pr.business_name);
        if (pr.tax_id) setTaxId(pr.tax_id);
        if (pr.bank_name) setBankName(pr.bank_name);
      }
      setTemplates(tps);
      setDocs(dcs);
    });
    return () => {
      cancelled = true;
    };
  }, [make, reloadKey]);

  const saveProfile = async () => {
    try {
      await make.updateTemplateProfile({
        business_name: businessName.trim() || undefined,
        tax_id: taxId.trim() || undefined,
        bank_name: bankName.trim() || undefined,
      });
      o.toast('Profile saved');
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  const sendToClient = () => {
    o.confirm({
      title: 'Send invoice to client?',
      note: 'This leaves STEER. Verify invoice details before sending.',
      lines: [['Invoices ready', String(docs.length)]],
      confirm: 'Continue',
      onConfirm: () => {
        router.navigate('/compose' as never);
      },
    });
  };

  const downloadPdf = async () => {
    try {
      await make.createGeneratedDocument({
        title: 'Invoice',
        format: 'pdf',
        markdown: businessName.trim() || 'Invoice',
      });
      o.toast('PDF saved to Files');
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  const createInvoice = () => {
    const inv = templates.find((t) => t.name === 'Invoice') ?? templates[0];
    const fields =
      inv?.fields && inv.fields.length > 0
        ? inv.fields.slice(0, 6).map((f) => ({
            name: f.name,
            label: f.name.replace(/_/g, ' '),
            placeholder: `Enter ${f.name.replace(/_/g, ' ')}`,
            required: f.required,
          }))
        : [
            { name: 'client_name', label: 'Client name', required: true, placeholder: 'Client business or label' },
            { name: 'total', label: `Total (${NAIRA})`, required: true, keyboardType: 'decimal-pad' as const, placeholder: 'Invoice total' },
          ];
    o.sheet(`Fill ${inv?.name ?? 'Invoice'}`, (close) => (
      <FormSheetBody
        close={close}
        submitLabel="Create document"
        fields={fields}
        onSubmit={async (vals) => {
          await make.fillTemplate(inv?.name ?? 'Invoice', vals);
          o.toast('Invoice created');
          setReloadKey((k) => k + 1);
        }}
      />
    ));
  };

  return (
    <AgScreen
      bg="corp-invoice-folio"
      backTo="/make"
      headline={['Templates', 'and invoices.']}
      ctaLabel="Create invoice"
      onCtaPress={createInvoice}
    >
      <FieldsCard
        title="Business profile"
        cols={2}
        fields={[
          { name: 'business_name', label: 'Company name', placeholder: 'Your shop', value: businessName, onChangeText: setBusinessName },
          { name: 'logo', label: 'Logo', placeholder: 'Add logo', value: '', readOnly: true, rightIcon: 'image' },
          { name: 'tax_id', label: 'Tax ID', placeholder: 'Enter tax ID', value: taxId, onChangeText: setTaxId },
          { name: 'bank_name', label: 'Bank payment', placeholder: 'Enter bank details', value: bankName, onChangeText: setBankName },
        ]}
      />

      <PillTray items={[{ label: 'Save profile', onPress: () => void saveProfile() }]} />

      <AgCard title="Invoices">
        {docs.length > 0 ? (
          docs.slice(0, 4).map((d, idx) => (
            <AgRow
              key={d.id}
              first={idx === 0}
              icon="doc"
              title={d.title || d.template_name || 'Document'}
              sub={d.created_at ? ago(d.created_at) : 'Saved'}
              chev
            />
          ))
        ) : (
          <>
            <AgRow first icon="doc" title="Invoice" sub="Client — · Issued — · Due —" value={`${NAIRA}0`} />
            <AgRow icon="target" title="Status" sub="No invoices yet" chev />
          </>
        )}
      </AgCard>

      <PillTray
        items={[
          { label: 'Send to client', onPress: sendToClient },
          { label: 'Download printable PDF', onPress: () => void downloadPdf() },
        ]}
      />
    </AgScreen>
  );
}
