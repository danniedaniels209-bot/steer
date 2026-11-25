import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import type { LibraryDocument } from '@/api/make';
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
import { SmallButton, TipTarget, ago } from '@/ui';
import { pickAndUploadFiles, uploadSummary } from '@/features/files/upload';

const TYPES = ['PDF', 'Notes', 'Invoices', 'Worksheets', 'Web'] as const;

export function DocsLibraryView() {
  const { make } = useSteerApis();
  const o = useOverlay();

  const [query, setQuery] = useState('');
  const [docType, setDocType] = useState<(typeof TYPES)[number]>('PDF');
  const [docs, setDocs] = useState<LibraryDocument[]>([]);

  const load = async (q = '') => {
    try {
      const list = q.trim() ? await make.searchDocuments(q) : await make.listDocuments();
      setDocs(list);
    } catch {
      /* empty state */
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      void load(query);
    }, 220);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, make]);

  const selected = docs[0] ?? null;

  const uploadFiles = async () => {
    try {
      const r = await pickAndUploadFiles();
      if (r) { o.toast(uploadSummary(r)); await load(query); }
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };
  const openUpload = () => o.sheet('Add document', (close) => (
    <AgCard>
      <AgRow first icon="upload" title="Upload files" sub="PDF, Word, PowerPoint, spreadsheets, text or photos" chev
        onPress={() => { close(); void uploadFiles(); }} />
      <AgRow icon="pen" title="Write a note" sub="Type or paste text" chev onPress={() => { close(); openWrite(); }} />
    </AgCard>
  ));
  const openWrite = () => {
    o.sheet('Write a note', (close) => (
      <FormSheetBody
        close={close}
        submitLabel="Save document"
        fields={[
          { name: 'filename', label: 'Document name', required: true, placeholder: 'File or note title' },
          { name: 'content', label: 'Content', required: true, placeholder: 'Write or paste text' },
        ]}
        onSubmit={async (vals) => {
          await make.createDocumentRecord({
            filename: (vals.filename ?? '').trim(),
            content: (vals.content ?? '').trim(),
          });
          o.toast('Document saved');
          await load(query);
        }}
      />
    ));
  };

  const handleShare = () => {
    if (!selected) {
      o.toast('No document selected');
      return;
    }
    o.confirm({
      title: 'Share document?',
      note: 'This leaves STEER.',
      lines: [['Document', selected.filename || selected.id]],
      confirm: 'Share',
      onConfirm: () => 'Ready to share',
    });
  };

  const handleDelete = () => {
    if (!selected) {
      o.toast('No document selected');
      return;
    }
    const targetId = selected.id || selected.document_id || '';
    o.confirm({
      title: 'Delete document?',
      note: 'Removes this document from your library.',
      lines: [['Document', selected.filename || targetId]],
      confirm: 'Delete',
      onConfirm: async () => {
        await make.deleteDocumentRecord(targetId);
        await load(query);
        return 'Deleted';
      },
    });
  };

  return (
    <AgScreen
      bg="corp-archive-louvers"
      backTo="/make"
      headline={['Documents', 'and files.']}
      ctaLabel="Upload file"
      onCtaPress={openUpload}
    >
      <TipTarget
        tip={{
          key: 'n10-search',
          title: 'Search your library',
          text: 'Find notes, PDFs and invoices by keyword.',
        }}
      >
        <SearchPill value={query} onChangeText={setQuery} placeholder="Search documents" />
      </TipTarget>

      <PillTray
        items={TYPES.map((t) => ({
          label: t,
          selected: docType === t,
          onPress: () => setDocType(t),
        }))}
      />

      <AgCard title="Library">
        {docs.length > 0 ? (
          docs.slice(0, 6).map((d, idx) => {
            const docId = d.id || d.document_id || 'new';
            return (
              <AgRow
                key={docId}
                first={idx === 0}
                icon="doc"
                title={d.filename || d.title || docId}
                sub={`${d.mime_type || 'Document'}${d.created_at ? ` · ${ago(d.created_at)}` : ''}`}
                chev
                onPress={() => router.navigate(`/docs/${encodeURIComponent(docId)}` as never)}
              />
            );
          })
        ) : (
          <>
            <AgRow
              first
              icon="doc"
              title="No documents yet"
              sub="Add your first document, like 'Shop tenancy agreement.pdf' or 'Price list notes'."
              right={<SmallButton label="Add document" tone="dark" onPress={openUpload} />}
              onPress={openUpload}
            />
          </>
        )}
      </AgCard>

      <PillTray
        title="Quick actions"
        items={[
          {
            label: 'Preview',
            onPress: () =>
              selected
                ? router.navigate(`/docs/${encodeURIComponent(selected.id || selected.document_id || 'new')}` as never)
                : o.toast('No document to preview'),
          },
          { label: 'Share', onPress: handleShare },
          { label: 'Send nearby', onPress: () => router.navigate('/nearby/share' as never) },
          { label: 'Delete', onPress: handleDelete },
        ]}
      />

      <TipTarget
        tip={{
          key: 'n10-upload',
          title: 'Save new documents',
          text: 'Add text or files so STEER can search and quiz from them.',
        }}
      >
        <AgCard>
          <AgRow first icon="upload" title="Import document" chev onPress={openUpload} />
        </AgCard>
      </TipTarget>
    </AgScreen>
  );
}
