/* Pick real files from the phone (PDF, Word, PowerPoint, text, images...) and add them to the user's library,
   where STEER can read them, make quizzes and flashcards from them, and search them. */
import * as DocumentPicker from 'expo-document-picker';
import { call } from '@/ui';

export type UploadedDoc = { id: string; filename?: string; title?: string };
const MAX_BYTES = 25 * 1024 * 1024;  // the server's limit per file
const TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.oasis.opendocument.text',
  'application/vnd.oasis.opendocument.presentation',
  'application/rtf',
  'text/*',
  'image/*',
  '*/*',  // anything else the phone offers; the server says plainly if it cannot read it
];

/** Opens the phone's file picker; uploads each chosen file. Returns what was added and what was skipped. */
export async function pickAndUploadFiles(): Promise<{ added: UploadedDoc[]; skipped: string[] } | null> {
  const pick = await DocumentPicker.getDocumentAsync({ type: TYPES, copyToCacheDirectory: true, multiple: true });
  if (pick.canceled || !pick.assets?.length) return null;
  const added: UploadedDoc[] = [];
  const skipped: string[] = [];
  for (const a of pick.assets) {
    if (a.size && a.size > MAX_BYTES) { skipped.push(`${a.name} (over 25 MB)`); continue; }
    try {
      const form = new FormData();
      form.append('file', { uri: a.uri, name: a.name, type: a.mimeType ?? 'application/octet-stream' } as unknown as Blob);
      added.push(await call((api) => api.request<UploadedDoc>('/v1/documents/upload', { method: 'POST', body: form, timeoutMs: 120_000 })));
    } catch (e) {
      skipped.push(`${a.name} (${(e as Error).message})`);
    }
  }
  return { added, skipped };
}

/** One plain sentence for a toast. */
export function uploadSummary(r: { added: UploadedDoc[]; skipped: string[] }): string {
  const ok = r.added.length ? `Added ${r.added.length} file${r.added.length === 1 ? '' : 's'}` : 'Nothing added';
  return r.skipped.length ? `${ok}. Skipped: ${r.skipped.join(', ')}` : ok;
}
