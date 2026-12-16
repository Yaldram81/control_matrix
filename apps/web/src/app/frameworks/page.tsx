'use client';

import { useEffect, useState } from 'react';
import { humanize } from '@controlmatrix/shared';
import { AppShell } from '@/components/AppShell';
import { ApiError, apiFetch, type FrameworkDetail, type FrameworkSummary } from '@/lib/api';

export default function FrameworksPage() {
  const [frameworks, setFrameworks] = useState<FrameworkSummary[]>([]);
  const [selected, setSelected] = useState<FrameworkDetail | null>(null);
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

  return (
    <AppShell title="Compliance Frameworks">
      {error ? <div className="alert alert-error">{error}</div> : null}
      {loading ? <div className="card">Loading frameworks…</div> : null}

      {!loading && frameworks.length === 0 ? (
        <div className="card">No frameworks loaded. Seed the database with `pnpm db:seed`.</div>
      ) : null}

      {frameworks.length > 0 ? (
        <div className="stack">
          <div className="kpi-grid">
            {frameworks.map((fw) => (
              <div key={fw.id} className="card">
                <div className="row-between">
                  <strong>{fw.code}</strong>
                  <span className="mono">{fw.coveragePct}%</span>
                </div>
                <div className="muted">{fw.name}</div>
                <progress className="progress-bar" value={fw.coveragePct} max={100} />
                <div className="row-between">
                  <span className="muted">
                    {fw.coveredCount}/{fw.requirementCount} covered
                  </span>
                  <button type="button" className="btn btn-sm" onClick={() => void selectFramework(fw.id)}>
                    Inspect
                  </button>
                </div>
              </div>
            ))}
          </div>

          {selected ? (
            <div className="card">
              <h2 className="card-title">
                {selected.code} — {selected.name} ({selected.version})
              </h2>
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
                    {selected.requirements.map((r) => (
                      <tr key={r.id}>
                        <td className="mono">{r.code}</td>
                        <td>{r.title}</td>
                        <td>
                          {r.controls.length === 0 ? (
                            <span className="badge badge-critical">Gap</span>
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
