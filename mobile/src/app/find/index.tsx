// matches screens-final/S75-Web-saves-search.jpg
import { router } from 'expo-router';
import { useState } from 'react';
import type { WebDownloadEntry, WebSearchResultItem } from '@/api/find';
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
import { Skeleton, TipTarget, color as C, font } from '@/ui';
import { Text, View } from 'react-native';

export default function FindWebSearchScreen() {
  const { find } = useSteerApis();
  const o = useOverlay();

  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<'search' | 'saved'>('search');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<WebSearchResultItem[]>([]);
  const [downloads, setDownloads] = useState<WebDownloadEntry[]>([]);
  const [searchError, setSearchError] = useState('');
  const [lastArticle, setLastArticle] = useState<WebSearchResultItem | null>(null);
  const [readerText, setReaderText] = useState('Article text appears here.');
  const [fullArticleText, setFullArticleText] = useState('');

  const runSearch = async () => {
    const q = query.trim();
    if (!q) {
      o.toast('Enter a search query');
      return;
    }
    setTab('search');
    setLoading(true);
    setSearchError('');
    try {
      const items = await find.searchWeb(q);
      setResults(items);
      if (items[0]) setLastArticle(items[0]);
      if (items.length === 0) setSearchError('Try another search term.');
    } catch (e) {
      setResults([]);
      setSearchError(describeDataError(e).message);
    } finally {
      setLoading(false);
    }
  };

  const openSaved = async () => {
    setTab('saved');
    try {
      const list = await find.listWebDownloads();
      setDownloads(list);
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  const readArticle = async (art: WebSearchResultItem) => {
    setLastArticle(art);
    setReaderText('Loading article...');
    setFullArticleText('');
    try {
      const res = await find.readWebArticle(art.url);
      const body = String(res.text || res.content || art.snippet || '');
      setFullArticleText(body);
      setReaderText(body ? body.slice(0, 260) : 'Article loaded.');
    } catch {
      setFullArticleText(art.snippet || '');
      setReaderText(art.snippet || 'Could not load full article.');
    }
  };

  const scanFiles = () => {
    o.sheet('Find downloadable files', (close) => (
      <FormSheetBody
        close={close}
        submitLabel="Scan page"
        fields={[{ name: 'url', label: 'Webpage URL', required: true, placeholder: 'https://...' }]}
        onSubmit={async (vals) => {
          const res = await find.findDownloadableFiles((vals.url ?? '').trim());
          o.sheet('Downloadable files', () => (
            <View style={{ marginTop: 12 }}>
              <Text style={{ fontFamily: font.body, fontSize: 13.5, color: C.ink }}>
                {JSON.stringify(res, null, 2)}
              </Text>
            </View>
          ));
        }}
      />
    ));
  };

  const saveToDocs = async () => {
    if (!lastArticle) {
      o.toast('Search and pick an article first');
      return;
    }
    const textToSave = fullArticleText || lastArticle.snippet || lastArticle.url;
    try {
      await find.saveArticleToDocuments({
        title: lastArticle.title,
        text: textToSave,
        url: lastArticle.url,
      });
      o.toast('Saved to Documents');
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  return (
    <AgScreen
      bg="horizon-motion-field"
      backTo="/"
      headline={['Web saves', 'and search.']}
      ctaLabel="Save to documents"
      onCtaPress={saveToDocs}
    >
      <TipTarget
        tip={{
          key: 's75-search',
          title: 'Search with sources',
          text: 'Query the web and read clean article text here.',
        }}
      >
        <SearchPill
          value={query}
          onChangeText={setQuery}
          placeholder="Search the web"
          onSubmitEditing={() => void runSearch()}
        />
      </TipTarget>

      <PillTray
        items={[
          { label: 'Search', selected: tab === 'search', onPress: () => setTab('search') },
          { label: 'Saved', selected: tab === 'saved', onPress: () => void openSaved() },
        ]}
      />

      <PillTray
        items={[
          { label: 'Deep research', onPress: () => router.navigate('/steer' as never) },
          { label: 'Lookups', onPress: () => router.navigate('/find/lookups' as never) },
          { label: 'Time tools', onPress: () => router.navigate('/find/time' as never) },
          { label: 'Search key —', onPress: () => router.navigate('/me/ai/search' as never) },
        ]}
      />

      <AgCard title="Results">
        {loading ? (
          <Skeleton lines={2} />
        ) : tab === 'saved' ? (
          downloads.length > 0 ? (
            downloads.map((d, idx) => (
              <AgRow key={d.id ?? `${d.url}-${idx}`} first={idx === 0} icon="doc" title={d.filename || d.url} />
            ))
          ) : (
            <AgRow first icon="doc" title="No saved downloads" sub="Downloaded files appear here." />
          )
        ) : results.length > 0 ? (
          results.map((item, idx) => (
            <AgRow
              key={`${item.url}-${idx}`}
              first={idx === 0}
              icon="clip"
              title={item.title || item.url || 'Article'}
              sub={item.snippet || item.url}
              value="Read article"
              onPress={() => void readArticle(item)}
            />
          ))
        ) : searchError ? (
          <AgRow first icon="clip" title="No results" sub={searchError} />
        ) : (
          <AgRow first icon="search" title="Search for articles" sub="Type a topic above to find articles and sources." />
        )}
      </AgCard>

      <TipTarget
        tip={{
          key: 's75-reader',
          title: 'Keep what matters',
          text: 'Save any fetched article directly to your Documents library.',
        }}
      >
        <AgCard>
          <AgRow first icon="book" title="Clean reader" sub={readerText} />
        </AgCard>
      </TipTarget>

      <AgCard>
        <AgRow first icon="search" title="Find downloadable files" chev onPress={scanFiles} />
      </AgCard>
    </AgScreen>
  );
}
