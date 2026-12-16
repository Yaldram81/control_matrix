'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { HeatMap } from '@/components/HeatMap';
import { ApiError, apiFetch, type DashboardSummary } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

export default function DashboardPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user?.role === 'EXTERNAL_AUDITOR') {
      router.replace('/portal');
      return;
    }
    let active = true;
    apiFetch<DashboardSummary>('/dashboard/summary')
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiError ? err.message : 'Failed to load dashboard');
      });
    return () => {
      active = false;
    };
  }, [user, router]);

  return (
    <AppShell
      title="GRC Overview"
      actions={
        <>
          <a href="/api/engagements/board-pack" className="btn">
            Board Pack (.md)
          </a>
          <a href="/api/rcm/export?scope=rcm" className="btn">
            Export RCM (CSV)
          </a>
          <Link href="/risks" className="btn">
            Manage Risks
          </Link>
          <Link href="/controls" className="btn btn-primary">
            Manage Controls
          </Link>
        </>
      }
    >
      {error ? <div className="alert alert-error">{error}</div> : null}
      {!data && !error ? <div className="card">Loading metrics…</div> : null}

      {data ? (
        <>
          <div className="kpi-grid">
            <div className="card">
              <div className="kpi-label">Total Risks</div>
              <div className="kpi-value">{data.risks.total}</div>
              <div className="kpi-sub">
                {data.risks.open} open · {data.risks.withoutControls} unmitigated
              </div>
            </div>

            <div className="card">
              <div className="kpi-label">Critical / High</div>
              <div className="kpi-value">
                {data.risks.byRating.CRITICAL + data.risks.byRating.HIGH}
              </div>
              <div className="kpi-sub">
                {data.risks.byRating.CRITICAL} critical · {data.risks.byRating.HIGH} high
              </div>
            </div>

            <div className="card">
              <div className="kpi-label">Active Controls</div>
              <div className="kpi-value">{data.controls.active}</div>
              <div className="kpi-sub">
                {data.controls.key} key · {data.controls.draft} draft
              </div>
            </div>

            <div className="card">
              <div className="kpi-label">Control Testing</div>
              <div className="kpi-value">{data.tests.effectivePct}%</div>
              <div className="kpi-sub">
                {data.tests.approved} signed off · {data.tests.inReview} in review
              </div>
            </div>

            <div className="card">
              <div className="kpi-label">Open Issues</div>
              <div className="kpi-value">{data.issues.open}</div>
              <div className="kpi-sub">
                {data.issues.overdue} overdue · {data.issues.significantOrMaterial} SD/MW
              </div>
            </div>

            <div className="card">
              <div className="kpi-label">Evidence Vault</div>
              <div className="kpi-value">{data.evidence.total}</div>
              <div className="kpi-sub">{data.evidence.openPbc} open PBC requests</div>
            </div>

            <div className="card">
              <div className="kpi-label">CCM Control Health</div>
              <div className="kpi-value">
                {data.ccm.avgHealthPct === null ? '—' : `${data.ccm.avgHealthPct}%`}
              </div>
              <div className="kpi-sub">
                {data.ccm.activeRules} rules · {data.ccm.openExceptions} open exceptions
              </div>
            </div>

            <div className="card">
              <div className="kpi-label">KRIs &amp; Attestations</div>
              <div className="kpi-value">{data.ccm.redKris} Red</div>
              <div className="kpi-sub">
                {data.ccm.totalKris} KRIs · {data.ccm.pendingAttestations} pending sign-offs
              </div>
            </div>
          </div>

          <div className="two-col">
            <HeatMap title="Inherent Risk Heat Map" matrix={data.risks.inherentHeatMap} />
            <HeatMap title="Residual Risk Heat Map" matrix={data.risks.residualHeatMap} />
          </div>

          <div className="card">
            <div className="row-between">
              <h2 className="card-title">Framework Coverage (Active Controls)</h2>
              <Link href="/frameworks" className="muted">
                View all requirements
              </Link>
            </div>
            {data.frameworks.length === 0 ? (
              <p className="muted">No frameworks seeded yet. Run `pnpm db:seed` to load standard frameworks.</p>
            ) : (
              <div className="stack">
                {data.frameworks.map((fw) => (
                  <div key={fw.id}>
                    <div className="row-between">
                      <div>
                        <strong>{fw.code}</strong> <span className="muted">— {fw.name}</span>
                      </div>
                      <span className="mono">
                        {fw.coveredCount}/{fw.requirementCount} ({fw.coveragePct}%)
                      </span>
                    </div>
                    <progress className="progress-bar" value={fw.coveragePct} max={100} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      ) : null}
    </AppShell>
  );
}
