'use client';

import { useEffect, useState } from 'react';
import { humanize } from '@controlmatrix/shared';
import { AppShell } from '@/components/AppShell';
import { RadialGauge, SegmentedTabs, SkeletonTable } from '@/components/ui';
import { ApiError, apiFetch, type FrameworkDetail, type FrameworkSummary } from '@/lib/api';

export default function FrameworksPage() {
  const [frameworks, setFrameworks] = useState<FrameworkSummary[]>([]);
  const [selected, setSelected] = useState<FrameworkDetail | null>(null);
  const [filterMode, setFilterMode] = useState<'all' | 'gaps' | 'covered'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<FrameworkSummary[]>('/frameworks')
      .then((list) => {
        setFrameworks(list);
        if (list[0]) void selectFramework(list[0].id);
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Failed to load frameworks'))
      .finally(() => setLoading(false));
  }, []);

  async function selectFramework(id: string) {
    try {
      const detail = await apiFetch<FrameworkDetail>(`/frameworks/${id}`);
      setSelected(detail);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load requirements');
    }
  }

  const visibleReqs =
    selected?.requirements.filter((r) => {
      if (filterMode === 'gaps') return r.controls.length === 0;
      if (filterMode === 'covered') return r.controls.length > 0;
      return true;
    }) ?? [];

  return (
    <AppShell
      title="Compliance Frameworks & Gap Matrix"
      subtitle="Cross-walked Common Control Framework across financial, security, privacy, and resilience standards"
    >
      {error ? <div className="alert alert-error">{error}</div> : null}
      {loading ? (
        <div className="card">
          <SkeletonTable rows={6} />
        </div>
      ) : null}

      {!loading && frameworks.length === 0 ? (
        <div className="card">No frameworks loaded. Seed the database with `pnpm db:seed`.</div>
      ) : null}

      {frameworks.length > 0 ? (
        <div className="stack">
          <div className="fw-grid">
            {frameworks.map((fw) => {
              const isSelected = selected?.id === fw.id;
              return (
                <button
                  key={fw.id}
                  type="button"
                  onClick={() => void selectFramework(fw.id)}
                  className={`fw-card fw-card-btn${isSelected ? ' fw-card-selected' : ''}`}
                >
                  <div>
                    <div className="mono">
                      <strong>{fw.code}</strong>
                    </div>
                    <div className="muted">{fw.name}</div>
                    <div className="toolbar-top">
                      <span className={`badge ${isSelected ? 'badge-blue' : 'badge-neutral'}`}>
                        {fw.coveredCount} / {fw.requirementCount} covered
                      </span>
                    </div>
                  </div>
                  <RadialGauge
                    value={fw.coveragePct}
                    size={58}
                    strokeWidth={5}
                    tone={fw.coveragePct >= 75 ? 'emerald' : fw.coveragePct >= 35 ? 'indigo' : 'amber'}
                  />
                </button>
              );
            })}
          </div>

          {selected ? (
            <div className="card">
              <div className="row-between toolbar">
                <div>
                  <h2 className="card-title">
                    {selected.code} — {selected.name} ({selected.version})
                  </h2>
                  <div className="muted">
                    Map controls in Control Library or use GRC AI Copilot to auto-suggest requirement mappings
                  </div>
                </div>
                <SegmentedTabs<'all' | 'gaps' | 'covered'>
                  active={filterMode}
                  onChange={setFilterMode}
                  tabs={[
                    { id: 'all', label: 'All', count: selected.requirements.length },
                    {
                      id: 'gaps',
                      label: 'Uncovered Gaps',
                      count: selected.requirements.filter((r) => r.controls.length === 0).length,
                    },
                    {
                      id: 'covered',
                      label: 'Covered',
                      count: selected.requirements.filter((r) => r.controls.length > 0).length,
                    },
                  ]}
                />
              </div>

              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Requirement</th>
                      <th>Mapped Controls</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleReqs.map((r) => (
                      <tr key={r.id}>
                        <td className="mono">
                          <strong>{r.code}</strong>
                        </td>
                        <td>{r.title}</td>
                        <td>
                          {r.controls.length === 0 ? (
                            <span className="badge badge-critical">Coverage Gap</span>
                          ) : (
                            <div className="pill-list">
                              {r.controls.map((c) => (
                                <span key={c.id} className="pill">
                                  <span className="mono">{c.refId}</span> {c.title} ({humanize(c.status)})
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </AppShell>
  );
}
