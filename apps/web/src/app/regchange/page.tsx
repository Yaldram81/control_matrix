'use client';

import { useCallback, useEffect, useState } from 'react';
import { humanize, REG_CHANGE_STATUSES, type RegChangeStatus } from '@controlmatrix/shared';
import { AppShell } from '@/components/AppShell';
import { StatStrip } from '@/components/ui';
import { ApiError, apiFetch, type RegUpdateItem } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

export default function RegChangePage() {
  const { can } = useAuth();
  const canWrite = can('regchange:write');

  const [items, setItems] = useState<RegUpdateItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setItems(await apiFetch<RegUpdateItem[]>('/regchange'));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load regulatory feed');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function syncFeed() {
    setSyncing(true);
    setError(null);
    setBanner(null);
    try {
      const res = await apiFetch<{ added: number; totalFeed: number }>('/regchange/sync', { method: 'POST' });
      setBanner(`Regulatory horizon synced: ${res.added} new update(s) ingested (${res.totalFeed} tracked in feed).`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Sync failed');
    } finally {
      setSyncing(false);
    }
  }

  async function updateStatus(id: string, status: RegChangeStatus) {
    setError(null);
    try {
      await apiFetch(`/regchange/${id}`, { method: 'PATCH', body: { status } });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to update status');
    }
  }

  return (
    <AppShell
      title="Regulatory Change Management Horizon"
      subtitle="Curated global regulatory & standard change feed mapped to your Common Control Framework"
      actions={
        canWrite ? (
          <button type="button" className="btn btn-primary" disabled={syncing} onClick={() => void syncFeed()}>
            {syncing ? 'Syncing…' : 'Sync Regulatory Feed'}
          </button>
        ) : null
      }
    >
      {error ? <div className="alert alert-error">{error}</div> : null}
      {banner ? <div className="alert alert-success">{banner}</div> : null}

      <StatStrip
        items={[
          { label: 'Tracked Mandates', value: items.length, sub: 'Global horizon' },
          { label: 'Critical / High Impact', value: items.filter((i) => i.impactLevel === 'CRITICAL' || i.impactLevel === 'HIGH').length, sub: 'Priority review' },
          { label: 'Applicable / Assessing', value: items.filter((i) => i.status === 'APPLICABLE' || i.status === 'ASSESSING').length, sub: 'In scope' },
          { label: 'Implemented', value: items.filter((i) => i.status === 'IMPLEMENTED').length, sub: 'Controls updated' },
        ]}
      />

      <div className="card">
        <div className="table-wrap">
          {loading ? (
            <div className="empty-state">Loading regulatory updates…</div>
          ) : items.length === 0 ? (
            <div className="empty-state">
              No regulatory updates tracked yet. Click &ldquo;Sync Regulatory Feed&rdquo; to ingest DORA, PCI DSS 4.0.1,
              PCAOB, EU AI Act, and NIST CSF 2.0 updates.
            </div>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Ref</th>
                  <th>Regulatory Update</th>
                  <th>Jurisdiction / Framework</th>
                  <th>Effective Date</th>
                  <th>Impact</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {items.map((r) => (
                  <tr key={r.id}>
                    <td className="mono">{r.refId}</td>
                    <td>
                      <strong>{r.title}</strong>
                      <div className="muted">{r.summary}</div>
                    </td>
                    <td>
                      <div>{r.regulator}</div>
                      <div className="muted">{r.jurisdiction}</div>
                      {r.framework ? <span className="badge badge-blue mono">{r.framework.code}</span> : null}
                    </td>
                    <td className="mono">{r.effectiveDate ? r.effectiveDate.slice(0, 10) : '—'}</td>
                    <td>
                      <span
                        className={`badge ${
                          r.impactLevel === 'CRITICAL'
                            ? 'badge-critical'
                            : r.impactLevel === 'HIGH'
                              ? 'badge-high'
                              : 'badge-medium'
                        }`}
                      >
                        {r.impactLevel}
                      </span>
                    </td>
                    <td>
                      {canWrite ? (
                        <select
                          className="select"
                          aria-label={`Status for ${r.refId}`}
                          value={r.status}
                          onChange={(e) => void updateStatus(r.id, e.target.value as RegChangeStatus)}
                        >
                          {REG_CHANGE_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {humanize(s)}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="badge badge-neutral">{humanize(r.status)}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </AppShell>
  );
}
