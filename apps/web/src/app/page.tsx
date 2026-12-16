'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { HeatMap } from '@/components/HeatMap';
import {
  IconAi,
  IconArrowUpRight,
  IconAttest,
  IconCcm,
  IconControl,
  IconDownload,
  IconIssue,
  IconKri,
  IconRisk,
  IconTest,
  IconVault,
} from '@/components/Icons';
import { RadialGauge, RiskSeverityDonut, SkeletonDashboard } from '@/components/ui';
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

  const avgFrameworkPct =
    data && data.frameworks.length > 0
      ? Math.round(data.frameworks.reduce((acc, f) => acc + f.coveragePct, 0) / data.frameworks.length)
      : 0;

  return (
    <AppShell
      title="Executive GRC Command Center"
      subtitle="Real-time internal control posture, 5×5 risk exposure, and continuous assurance telemetry"
      actions={
        <>
          <Link href="/ai" className="btn">
            <IconAi size={15} />
            <span>Ask AI Copilot</span>
          </Link>
          <a href="/api/engagements/board-pack" className="btn">
            <IconDownload size={15} />
            <span>Board Pack (.md)</span>
          </a>
          <a href="/api/rcm/export?scope=rcm" className="btn">
            <IconDownload size={15} />
            <span>Export RCM (CSV)</span>
          </a>
          <Link href="/ccm" className="btn btn-primary">
            <IconCcm size={15} />
            <span>Run Continuous Monitoring</span>
          </Link>
        </>
      }
    >
      {error ? <div className="alert alert-error">{error}</div> : null}
      {!data && !error ? <SkeletonDashboard /> : null}

      {data ? (
        <>
          <section className="hero-banner" aria-label="Continuous Assurance Posture">
            <div>
              <div className="hero-eyebrow">Continuous Assurance Telemetry</div>
              <h2 className="hero-heading">
                {data.controls.active} Active Controls Governing {data.risks.total} Enterprise Risks
              </h2>
              <p className="hero-desc">
                {data.controls.key} SOX / primary key controls active · {data.ccm.activeRules} automated CCM monitors
                evaluating live data feeds · {data.frameworks.length} regulatory &amp; security frameworks mapped under a
                single Common Control Framework.
              </p>
            </div>

            <div className="hero-gauges">
              <div className="radial-item">
                <RadialGauge value={data.controls.automationPct} size={74} strokeWidth={7} tone="indigo" onDark />
                <span className="radial-caption">Automation</span>
              </div>
              <div className="radial-item">
                <RadialGauge value={data.tests.effectivePct} size={74} strokeWidth={7} tone="emerald" onDark />
                <span className="radial-caption">Test Pass Rate</span>
              </div>
              <div className="radial-item">
                <RadialGauge
                  value={data.ccm.avgHealthPct ?? 100}
                  size={74}
                  strokeWidth={7}
                  tone={(data.ccm.avgHealthPct ?? 100) >= 85 ? 'emerald' : 'amber'}
                  onDark
                />
                <span className="radial-caption">CCM Health</span>
              </div>
              <div className="radial-item">
                <RadialGauge value={avgFrameworkPct} size={74} strokeWidth={7} tone="indigo" onDark />
                <span className="radial-caption">Avg Readiness</span>
              </div>
            </div>
          </section>

          <section className="kpi-grid" aria-label="Key GRC Metrics">
            <Link href="/risks" className="kpi-card">
              <div className="kpi-top">
                <span className="kpi-label">Enterprise Risks</span>
                <span className="kpi-icon">
                  <IconRisk size={17} />
                </span>
              </div>
              <div className="kpi-value">{data.risks.total}</div>
              <div className="kpi-sub">
                {data.risks.open} open · {data.risks.withoutControls} unmitigated
              </div>
            </Link>

            <Link href="/risks" className="kpi-card">
              <div className="kpi-top">
                <span className="kpi-label">Critical &amp; High</span>
                <span className="kpi-icon kpi-icon-danger">
                  <IconRisk size={17} />
                </span>
              </div>
              <div className="kpi-value">{data.risks.byRating.CRITICAL + data.risks.byRating.HIGH}</div>
              <div className="kpi-sub">
                {data.risks.byRating.CRITICAL} critical · {data.risks.byRating.HIGH} high residual
              </div>
            </Link>

            <Link href="/controls" className="kpi-card">
              <div className="kpi-top">
                <span className="kpi-label">Control Library</span>
                <span className="kpi-icon kpi-icon-emerald">
                  <IconControl size={17} />
                </span>
              </div>
              <div className="kpi-value">{data.controls.active}</div>
              <div className="kpi-sub">
                {data.controls.key} key controls · {data.controls.draft} in draft
              </div>
            </Link>

            <Link href="/tests" className="kpi-card">
              <div className="kpi-top">
                <span className="kpi-label">Control Testing</span>
                <span className="kpi-icon kpi-icon-emerald">
                  <IconTest size={17} />
                </span>
              </div>
              <div className="kpi-value">{data.tests.effectivePct}%</div>
              <div className="kpi-sub">
                {data.tests.approved} signed off · {data.tests.inReview} awaiting SoD review
              </div>
            </Link>

            <Link href="/ccm" className="kpi-card">
              <div className="kpi-top">
                <span className="kpi-label">CCM Exceptions</span>
                <span className={`kpi-icon ${data.ccm.openExceptions > 0 ? 'kpi-icon-amber' : 'kpi-icon-emerald'}`}>
                  <IconCcm size={17} />
                </span>
              </div>
              <div className="kpi-value">{data.ccm.openExceptions}</div>
              <div className="kpi-sub">
                {data.ccm.activeRules} active rules ·{' '}
                {data.ccm.avgHealthPct === null ? 'awaiting first run' : `${data.ccm.avgHealthPct}% pass rate`}
              </div>
            </Link>

            <Link href="/issues" className="kpi-card">
              <div className="kpi-top">
                <span className="kpi-label">Open Deficiencies</span>
                <span className={`kpi-icon ${data.issues.significantOrMaterial > 0 ? 'kpi-icon-danger' : 'kpi-icon-amber'}`}>
                  <IconIssue size={17} />
                </span>
              </div>
              <div className="kpi-value">{data.issues.open}</div>
              <div className="kpi-sub">
                {data.issues.overdue} overdue · {data.issues.significantOrMaterial} SD / MW
              </div>
            </Link>

            <Link href="/kris" className="kpi-card">
              <div className="kpi-top">
                <span className="kpi-label">KRI Breaches</span>
                <span className={`kpi-icon ${data.ccm.redKris > 0 ? 'kpi-icon-danger' : 'kpi-icon-emerald'}`}>
                  <IconKri size={17} />
                </span>
              </div>
              <div className="kpi-value">{data.ccm.redKris} Red</div>
              <div className="kpi-sub">{data.ccm.totalKris} monitored risk indicators</div>
            </Link>

            <Link href="/attestations" className="kpi-card">
              <div className="kpi-top">
                <span className="kpi-label">302 &amp; Evidence</span>
                <span className="kpi-icon">
                  <IconVault size={17} />
                </span>
              </div>
              <div className="kpi-value">{data.evidence.total}</div>
              <div className="kpi-sub">
                {data.evidence.openPbc} open PBC · {data.ccm.pendingAttestations} pending 302
              </div>
            </Link>
          </section>

          <section className="two-col" aria-label="Risk Heat Maps">
            <HeatMap
              title="Inherent Risk Matrix (5×5)"
              subtitle="Pre-control exposure across likelihood and impact"
              matrix={data.risks.inherentHeatMap}
            />
            <HeatMap
              title="Residual Risk Matrix (5×5)"
              subtitle="Net exposure after mitigating controls"
              matrix={data.risks.residualHeatMap}
            />
          </section>

          <section className="two-col" aria-label="Risk Distribution and Triage Queue">
            <div className="card">
              <div className="row-between toolbar">
                <div>
                  <h2 className="card-title">Net Risk Severity Breakdown</h2>
                  <div className="muted">Distribution across residual (or inherent if unassessed) ratings</div>
                </div>
                <Link href="/risks" className="btn btn-sm">
                  <span>Open Register</span>
                  <IconArrowUpRight size={13} />
                </Link>
              </div>
              <RiskSeverityDonut counts={data.risks.byRating} />
            </div>

            <div className="card">
              <h2 className="card-title">Executive Attention &amp; Triage Queue</h2>
              <div className="triage-list">
                <Link href="/risks" className="triage-item">
                  <div>
                    <strong>Unmitigated Enterprise Risks</strong>
                    <div className="muted">Risks with zero linked active controls in the RCM</div>
                  </div>
                  <span className={`badge ${data.risks.withoutControls > 0 ? 'badge-critical' : 'badge-low'}`}>
                    {data.risks.withoutControls}
                  </span>
                </Link>

                <Link href="/issues" className="triage-item">
                  <div>
                    <strong>Significant Deficiencies &amp; Material Weaknesses</strong>
                    <div className="muted">High-severity ICFR / compliance deficiencies open</div>
                  </div>
                  <span className={`badge ${data.issues.significantOrMaterial > 0 ? 'badge-critical' : 'badge-low'}`}>
                    {data.issues.significantOrMaterial}
                  </span>
                </Link>

                <Link href="/ccm" className="triage-item">
                  <div>
                    <strong>Untriaged Continuous Monitoring Exceptions</strong>
                    <div className="muted">Live anomalies raised by automated CCM rules</div>
                  </div>
                  <span className={`badge ${data.ccm.openExceptions > 0 ? 'badge-high' : 'badge-low'}`}>
                    {data.ccm.openExceptions}
                  </span>
                </Link>

                <Link href="/attestations" className="triage-item">
                  <div>
                    <strong>Pending SOX 302 Sub-Certifications</strong>
                    <div className="muted">Awaiting cryptographic executive / owner sign-off</div>
                  </div>
                  <span className={`badge ${data.ccm.pendingAttestations > 0 ? 'badge-medium' : 'badge-low'}`}>
                    {data.ccm.pendingAttestations}
                  </span>
                </Link>
              </div>
            </div>
          </section>

          <section className="card" aria-label="Multi-Framework Readiness">
            <div className="row-between toolbar">
              <div>
                <h2 className="card-title">Common Control Framework Readiness</h2>
                <div className="muted">Test once, satisfy many — active control coverage across global standards</div>
              </div>
              <Link href="/frameworks" className="btn btn-sm">
                <IconAttest size={14} />
                <span>Inspect Gap Matrix</span>
              </Link>
            </div>

            {data.frameworks.length === 0 ? (
              <p className="muted">No frameworks seeded yet. Run `pnpm db:seed` to load standard frameworks.</p>
            ) : (
              <div className="fw-grid">
                {data.frameworks.map((fw) => (
                  <Link key={fw.id} href="/frameworks" className="fw-card">
                    <div>
                      <div className="mono">
                        <strong>{fw.code}</strong>
                      </div>
                      <div className="muted">{fw.name}</div>
                      <div className="toolbar-top">
                        <span className="badge badge-neutral">
                          {fw.coveredCount} / {fw.requirementCount} reqs
                        </span>
                      </div>
                    </div>
                    <RadialGauge
                      value={fw.coveragePct}
                      size={56}
                      strokeWidth={5}
                      tone={fw.coveragePct >= 75 ? 'emerald' : fw.coveragePct >= 35 ? 'indigo' : 'amber'}
                    />
                  </Link>
                ))}
              </div>
            )}
          </section>
        </>
      ) : null}
    </AppShell>
  );
}
