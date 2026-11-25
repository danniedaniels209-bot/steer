// matches screens-final/S47-Opportunities.jpg
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking } from 'react-native';
import type { OpportunityItem } from '@/api/plan';
import {
  AgCard,
  AgRow,
  AgScreen,
  FormSheetBody,
  PillTray,
  describeDataError,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';
import { useReloadKey } from '@/ui/dataSignal';
import { reportLoadError } from '@/features/loadproblem/LoadProblem';
import { friendlyValue } from '@/ui/DatePick';

const FILTERS = ['New', 'Saved', 'Applied', 'Dismissed', 'All'] as const;

export default function OpportunitiesScreen() {
  const { plan } = useSteerApis();
  const o = useOverlay();

  const [opps, setOpps] = useState<OpportunityItem[]>([]);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('New');
  const [reloadKey, setReloadKey] = useReloadKey();

  useEffect(() => {
    let cancelled = false;
    void plan
      .listOpportunities()
      .then((list) => {
        if (!cancelled) setOpps(list);
      })
      .catch(reportLoadError);
    return () => {
      cancelled = true;
    };
  }, [plan, reloadKey]);

  const rows = opps.filter((item) => {
    if (filter === 'All') return true;
    return (item.status || 'new').toLowerCase() === filter.toLowerCase();
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const active = rows.find((r) => r.id === selectedId) ?? rows[0] ?? null;
  const matchPct = (item: (typeof opps)[number]) => item.fit_score ?? (item.score != null ? Math.round(Number(item.score) * 100) : null);

  const updateStatus = async (status: string) => {
    if (!active) {
      o.toast('No opportunity selected');
      return;
    }
    try {
      await plan.updateOpportunityStatus(active.id, status);
      o.toast(`Marked ${status}`);
      setReloadKey((k) => k + 1);
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  const openOriginal = () => {
    if (!active?.url) {
      o.toast('No link available');
      return;
    }
    const url = active.url;
    o.confirm({
      title: 'Open original page?',
      note: 'This leaves STEER and opens an external website.',
      lines: [
        ['Opportunity', active.title],
        ['URL', url],
      ],
      confirm: 'Open link',
      onConfirm: async () => {
        await Linking.openURL(url);
      },
    });
  };

  const addWatch = () => {
    o.sheet('Add opportunity watch', (close) => (
      <FormSheetBody
        close={close}
        submitLabel="Save watch"
        fields={[
          { name: 'query', label: 'Watch name or feed URL', required: true, placeholder: 'Grants, tenders or roles to watch' },
          { name: 'kind', label: 'Kind: job, gig, grant or tender', placeholder: 'job' },
        ]}
        onSubmit={async (vals) => {
          await plan.createOpportunityWatch({
            query: (vals.query ?? '').trim(),
            kind: (['job', 'gig', 'grant', 'tender'] as const).find((k) => k === vals.kind?.trim().toLowerCase()) ?? 'job',
          });
          o.toast('Watch added');
        }}
      />
    ));
  };

  const checkWatches = async () => {
    try {
      await plan.checkOpportunityWatches();
      o.toast('Watches checked');
      setReloadKey((k) => k + 1);
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  return (
    <AgScreen
      bg="corp-executive-glass"
      backTo="/dayplan"
      headline={['Opportunities', 'and watches.']}
      ctaLabel="Check watches now"
      onCtaPress={() => void checkWatches()}
    >
      <PillTray
        items={FILTERS.map((f) => ({
          label: f,
          selected: filter === f,
          onPress: () => setFilter(f),
        }))}
      />

      <AgCard title="Opportunity watches">
        <AgRow first icon="target" title="Add a watch for jobs, gigs, grants or tenders" chev onPress={addWatch} />
      </AgCard>

      <AgCard title="Opportunities">
        {rows.length > 0 ? (
          rows.slice(0, 4).map((item, idx) => (
            <AgRow
              key={item.id}
              first={idx === 0}
              icon="briefcase"
              title={item.title}
              sub={[item.source ?? item.organization, item.deadline ? `Deadline ${friendlyValue(item.deadline, false)}` : null, matchPct(item) != null ? `Match ${matchPct(item)}%` : null]
                .filter(Boolean)
                .join(' · ') || 'Match'}
              chev
              onPress={() => setSelectedId(item.id)}
            />
          ))
        ) : (
          <AgRow first icon="briefcase" title="No opportunities yet" sub="Ask STEER to watch for jobs, grants or scholarships that fit you." />
        )}
      </AgCard>

      <PillTray
        title="Opportunity actions"
        items={[
          { label: 'Save', onPress: () => void updateStatus('saved') },
          { label: 'Mark as applied', onPress: () => void updateStatus('applied') },
          { label: 'Dismiss', onPress: () => void updateStatus('dismissed') },
          { label: 'Open original', onPress: openOriginal },
        ]}
      />

      <PillTray
        items={[
          { label: 'Draft proposal or cover letter', onPress: () => router.navigate('/make/templates' as never) },
        ]}
      />
    </AgScreen>
  );
}
