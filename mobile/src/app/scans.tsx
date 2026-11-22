/* S82 Captures (scans and voice notes) - matches screens-final/S82-Scans-and-voice-notes.jpg.
   Real: GET /v1/ocr/scans, POST /v1/ocr/scan (camera), GET /v1/voice/transcripts, POST /v1/voice/transcribe (audio file). */
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Orb } from '@/ui/Orb';
import { Card, DataView, Glass, Icon, Page, Row, Screen, TipTarget, TitleTop, ago, call, color as C, font, knobGradient, naira, type, useEngine, useOverlay } from '@/ui';

type Scan = { id: string; merchant?: string | null; filename?: string | null; total_cents?: number | null; currency?: string | null; raw_text?: string | null; expense_id?: string | null; created_at: string };
type Note = { id: string; filename?: string | null; text?: string | null; created_at: string };
const ask = (q: string) => router.push({ pathname: '/steer', params: { prefill: q.slice(0, 1200) } } as never);
const formatScanTotal = (s: Scan) => {
  if (s.total_cents == null) return '';
  const cur = (s.currency || 'NGN').toUpperCase();
  if (cur === 'NGN') return naira(s.total_cents);
  return `${cur} ${(s.total_cents / 100).toFixed(2)}`;
};

export default function Captures() {
  const o = useOverlay();
  const [seg, setSeg] = useState<'s' | 'v'>('s');
  const [uploading, setUploading] = useState(false);
  const d = useEngine((api) => seg === 's'
    ? api.request<{ scans: Scan[] }>('/v1/ocr/scans?limit=50').then((r) => r.scans as (Scan | Note)[])
    : api.request<{ transcripts: Note[] }>('/v1/voice/transcripts?limit=50').then((r) => r.transcripts as (Scan | Note)[]), [seg]);
  const upload = async () => {
    if (uploading) return;
    setUploading(true);
    try {
      if (seg === 's') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        const pick = perm.granted ? await ImagePicker.launchCameraAsync({ quality: 0.8 }) : await ImagePicker.launchImageLibraryAsync({ quality: 0.8 });
        const a = pick.canceled ? null : pick.assets[0]; if (!a) return;
        const form = new FormData();
        form.append('file', { uri: a.uri, name: a.fileName ?? 'scan.jpg', type: a.mimeType ?? 'image/jpeg' } as unknown as Blob); form.append('scan_kind', 'receipt');
        o.toast('Reading it…'); await call((api) => api.request('/v1/ocr/scan', { method: 'POST', multipart: form })); o.toast('Scanned');
      } else {
        const pick = await DocumentPicker.getDocumentAsync({ type: 'audio/*' }); const a = pick.canceled ? null : pick.assets[0]; if (!a) return;
        const form = new FormData(); form.append('file', { uri: a.uri, name: a.name, type: a.mimeType ?? 'audio/m4a' } as unknown as Blob);
        o.toast('Writing it down…'); await call((api) => api.request('/v1/voice/transcribe', { method: 'POST', multipart: form })); o.toast('Voice note added');
      }
      d.reload();
    } catch (e) { o.toast((e as Error).message); }
    finally { setUploading(false); }
  };
  const openScan = (s: Scan) => o.sheet(s.merchant || s.filename || 'Scan', (close) => (
    <View style={{ marginTop: 10 }}>
      {s.raw_text ? <Text style={[type.body, { maxHeight: 220 }]} numberOfLines={12}>{s.raw_text}</Text> : null}
      <Card>
        <Row first icon="wallet" title={s.expense_id ? 'Logged in Money' : 'Log as an expense'} sub={s.expense_id ? 'Open it in Money' : 'Add it to your spending'} onPress={() => { close(); router.push((s.expense_id ? '/money' : '/money/expense') as never); }} />
        <Row icon="spark" title="Ask STEER about it" sub="Summarise, check or act on it" onPress={() => { close(); ask(`About my scan "${s.merchant || s.filename}": `); }} />
      </Card>
    </View>));
  const openNote = (n: Note) => o.sheet(n.filename || 'Voice note', (close) => (
    <View style={{ marginTop: 10 }}>
      <Text style={type.body} numberOfLines={12}>{n.text || 'No words found in this recording.'}</Text>
      <Card>
        <Row first icon="book" title="Make flashcards" sub="Study from it" onPress={() => { close(); ask(`Make flashcards from this voice note: ${n.text ?? ''}`); }} />
        <Row icon="spark" title="Ask STEER about it" sub="Summarise or act on it" onPress={() => { close(); ask(`About this voice note: ${n.text ?? ''}`); }} />
      </Card>
    </View>));
  return (
    <Screen bg="scans" nav={false} mistTop>
      <TitleTop title="Scans and voice notes" />
      <Page>
        <View style={{ marginTop: 22 }}>
          <Text accessibilityRole="header" style={{ fontFamily: font.head, fontSize: 36, lineHeight: 37, letterSpacing: -1.1, color: C.ink }}>Turn it into</Text>
          <Text style={{ fontFamily: font.head, fontSize: 36, lineHeight: 37, letterSpacing: -1.1, color: C.grey }}>something useful.</Text>
        </View>
        <Glass strong radius={999} style={{ flexDirection: 'row', gap: 4, padding: 4, marginTop: 20 }}>
          {([['s', 'Scans'], ['v', 'Voice notes']] as const).map(([k, l]) => (
            <Pressable key={k} onPress={() => setSeg(k)} accessibilityRole="tab" accessibilityState={{ selected: seg === k }} style={{ flex: 1, minHeight: 44, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: seg === k ? C.ink : 'transparent' }}>
              <Text style={{ fontFamily: font.bodySemi, fontSize: 15, color: seg === k ? '#fff' : C.ink }}>{l}</Text>
            </Pressable>
          ))}
        </Glass>
        <TipTarget tip={{ key: 'S82:scan', title: 'Point at any page', text: 'Receipts become expenses. Notes become text you can use.' }}>
          <Pressable onPress={upload} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 76, borderRadius: 999, paddingLeft: 26, paddingRight: 10, marginTop: 16, backgroundColor: C.ink }}>
            <Icon name="plus" color="#fff" /><Text style={{ flex: 1, fontFamily: font.head, fontSize: 22, color: '#fff' }}>{seg === 's' ? 'Scan document' : 'Add a voice note'}</Text>
            <LinearGradient colors={knobGradient} style={{ width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' }}><Icon name={seg === 's' ? 'camera' : 'mic'} size={26} color="#fff" /></LinearGradient>
          </Pressable>
        </TipTarget>
        <DataView load={d} reload={d.reload} what="scans and voice notes" empty={seg === 's' ? { icon: 'doc', title: 'No scans yet', text: "Scan your first page, like 'Shop electricity bill - ₦18,500', to turn it into text or an expense.", action: 'Scan document', onAction: () => void upload() } : { icon: 'mic', title: 'No voice notes yet', text: "Add a voice note, like 'Remind me to restock flour on Monday', and STEER writes it down.", action: 'Add a voice note', onAction: () => void upload() }}>
          {(rows) => (
            <Card>
              {rows.map((x, i) => {
                const s = x as Scan, n = x as Note, isScan = seg === 's';
                return (
                  <Pressable key={x.id} onPress={() => (isScan ? openScan(s) : openNote(n))} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: 'rgba(0,0,0,0.07)' }}>
                    <View style={{ width: 96, height: 80, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: isScan ? '#222' : 'rgba(255,255,255,0.85)' }}><Icon name={isScan ? 'file' : 'wave'} size={28} color={isScan ? '#fff' : C.ink} /></View>
                    <View style={{ flex: 1 }}>
                      <Text numberOfLines={1} style={{ fontFamily: font.head, fontSize: 18, color: C.ink }}>{isScan ? s.merchant || s.filename || 'Untitled scan' : n.filename || 'Voice note'}</Text>
                      <Text style={type.rowSub}>{isScan ? `${s.total_cents != null ? formatScanTotal(s) + ' · ' : ''}${ago(x.created_at)}` : `${n.text ? 'Transcript ready' : 'No words found'} · ${ago(x.created_at)}`}</Text>
                    </View>
                    <Icon name="chev" />
                  </Pressable>
                );
              })}
            </Card>
          )}
        </DataView>
        <Pressable onPress={() => ask(seg === 's' ? 'About my latest scan: ' : 'About my latest voice note: ')} accessibilityRole="button">
          <Glass strong radius={999} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 68, paddingLeft: 10, paddingRight: 18, marginTop: 14 }}>
            <Orb size={44} /><Text style={{ flex: 1, fontFamily: font.head, fontSize: 19, color: C.ink }}>Ask STEER</Text><Icon name="chev" />
          </Glass>
        </Pressable>
        <View style={{ height: 16 }} />
      </Page>
    </Screen>
  );
}
