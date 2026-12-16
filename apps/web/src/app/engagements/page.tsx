'use client';

import { Fragment, useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ENGAGEMENT_STATUSES,
  FINDING_SEVERITIES,
  humanize,
  type EngagementStatus,
  type FindingSeverity,
} from '@controlmatrix/shared';
import { AppShell } from '@/components/AppShell';
import { Modal } from '@/components/Modal';
import { StatStrip } from '@/components/ui';
import {
  ApiError,
  apiFetch,
  type BusinessProcessItem,
  type EngagementDetail,
  type EngagementItem,
} from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

export default function EngagementsPage() {
  const { user, can } = useAuth();
  const canWrite = can('engagement:write');

  const [engagements, setEngagements] = useState<EngagementItem[]>([]);
  const [processes, setProcesses] = useState<BusinessProcessItem[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<EngagementDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [auditYear, setAuditYear] = useState('2026');
  const [riskRating, setRiskRating] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'>('HIGH');
  const [processId, setProcessId] = useState('');
  const [budgetHours, setBudgetHours] = useState('80');
  const [scope, setScope] = useState('');

  const [wpOpen, setWpOpen] = useState(false);
  const [wpTitle, setWpTitle] = useState('');
  const [wpProcedures, setWpProcedures] = useState('');
  const [wpObs, setWpObs] = useState('');
  const [wpHours, setWpHours] = useState('8');

  const [fOpen, setFOpen] = useState(false);
  const [fTitle, setFTitle] = useState('');
  const [fSeverity, setFSeverity] = useState<FindingSeverity>('HIGH');
  const [fCondition, setFCondition] = useState('');
  const [fCause, setFCause] = useState('');
  const [fRec, setFRec] = useState('');

  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await apiFetch<EngagementItem[]>('/engagements');
      setEngagements(list);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load engagements');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDetail = useCallback(async (id: string) => {
    try {
      const d = await apiFetch<EngagementDetail>(`/engagements/${id}`);
      setDetail(d);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load engagement detail');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (can('org:read')) {
      apiFetch<BusinessProcessItem[]>('/org/processes')
        .then((p) => setProcesses(p))
        .catch(() => undefined);
    }
  }, [can]);

  function toggleExpand(id: string) {
    if (expandedId === id) {
      setExpandedId(null);
      setDetail(null);
    } else {
      setExpandedId(id);
      setDetail(null);
      void loadDetail(id);
    }
  }

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      await apiFetch('/engagements', {
        method: 'POST',
        body: {
          title,
          auditYear: Number(auditYear),
          riskRating,
          processId: processId || null,
          budgetHours: Number(budgetHours),
          scope: scope || undefined,
        },
      });
      setCreateOpen(false);
      setTitle('');
      setScope('');
      await load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to create engagement');
    } finally {
      setSaving(false);
    }
  }

  async function updateStatus(id: string, status: EngagementStatus) {
    setError(null);
    try {
      await apiFetch(`/engagements/${id}`, { method: 'PATCH', body: { status } });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to update status');
    }
  }

  async function onAddWorkpaper(e: FormEvent) {
    e.preventDefault();
    if (!expandedId) return;
    setFormError(null);
    setSaving(true);
    try {
      await apiFetch(`/engagements/${expandedId}/workpapers`, {
        method: 'POST',
        body: {
          title: wpTitle,
          procedures: wpProcedures || undefined,
          observations: wpObs || undefined,
          hoursSpent: Number(wpHours),
        },
      });
      setWpOpen(false);
      setWpTitle('');
      setWpProcedures('');
      setWpObs('');
      await Promise.all([load(), loadDetail(expandedId)]);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to add workpaper');
    } finally {
      setSaving(false);
    }
  }

  async function approveWorkpaper(engId: string, wpId: string) {
    setError(null);
    try {
      await apiFetch(`/engagements/${engId}/workpapers/${wpId}`, {
        method: 'PATCH',
        body: { status: 'APPROVED' },
      });
      await loadDetail(engId);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to approve workpaper');
    }
  }

  async function onAddFinding(e: FormEvent) {
    e.preventDefault();
    if (!expandedId) return;
    setFormError(null);
    setSaving(true);
    try {
      await apiFetch(`/engagements/${expandedId}/findings`, {
        method: 'POST',
        body: {
          title: fTitle,
          severity: fSeverity,
          condition: fCondition || undefined,
          cause: fCause || undefined,
          recommendation: fRec || undefined,
        },
      });
      setFOpen(false);
      setFTitle('');
      setFCondition('');
      setFCause('');
      setFRec('');
      await Promise.all([load(), loadDetail(expandedId)]);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to add finding');
    } finally {
      setSaving(false);
    }
  }

  async function promoteFinding(engId: string, findingId: string) {
    setError(null);
    setBanner(null);
    try {
      const issue = await apiFetch<{ refId: string }>(`/engagements/${engId}/findings/${findingId}/promote-issue`, {
        method: 'POST',
      });
      setBanner(`Promoted finding to remediation Issue ${issue.refId}.`);
      await loadDetail(engId);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to promote finding');
    }
  }

  return (
    <AppShell
      title="Internal Audit Engagements & Workpapers"
      subtitle="Risk-based annual audit plan, SoD-signed electronic workpapers, findings, and Board Pack reporting"
      actions={
        <>
          <a href="/api/engagements/board-pack" className="btn">
            Download Board Pack (.md)
          </a>
          {canWrite ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setFormError(null);
                setCreateOpen(true);
              }}
            >
              + Plan Audit Engagement
            </button>
          ) : null}
        </>
      }
    >
      {error ? <div className="alert alert-error">{error}</div> : null}
      {banner ? <div className="alert alert-success">{banner}</div> : null}

      <StatStrip
        items={[
          { label: 'Audit Engagements', value: engagements.length, sub: `${engagements.filter((e) => e.status === 'FIELDWORK').length} in fieldwork` },
          {
            label: 'Hours Logged',
            value: `${engagements.reduce((a, e) => a + e.actualHours, 0)} / ${engagements.reduce((a, e) => a + e.budgetHours, 0)}h`,
            sub: 'Actual vs budget',
          },
          {
            label: 'Workpapers',
            value: engagements.reduce((a, e) => a + (e._count?.workpapers ?? 0), 0),
            sub: 'Electronic files',
          },
          {
            label: 'Audit Findings',
            value: engagements.reduce((a, e) => a + (e._count?.findings ?? 0), 0),
            sub: 'IIA 5-attribute findings',
          },
        ]}
      />

      <div className="card">
        <div className="table-wrap">
          {loading ? (
            <div className="empty-state">Loading audit plan…</div>
          ) : engagements.length === 0 ? (
            <div className="empty-state">No internal audit engagements scheduled yet.</div>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Ref</th>
                  <th>Engagement</th>
                  <th>Risk / Year</th>
                  <th>Hours</th>
                  <th>Workpapers / Findings</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {engagements.map((eng) => {
                  const isOpen = expandedId === eng.id;
                  return (
                    <Fragment key={eng.id}>
                      <tr>
                        <td className="mono">{eng.refId}</td>
                        <td>
                          <strong>{eng.title}</strong>
                          <div className="muted">
                            {eng.process ? `${eng.process.code} ${eng.process.name} · ` : ''}
                            Lead: {eng.leadAuditor?.name ?? 'Unassigned'}
                          </div>
                        </td>
                        <td>
                          <span className="badge badge-high">{eng.riskRating}</span>{' '}
                          <span className="mono">{eng.auditYear}</span>
                        </td>
                        <td className="mono">
                          {eng.actualHours} / {eng.budgetHours}h
                        </td>
                        <td className="muted">
                          {eng._count?.workpapers ?? 0} WP · {eng._count?.findings ?? 0} finding(s)
                        </td>
                        <td>
                          {canWrite ? (
                            <select
                              className="select"
                              aria-label={`Status for ${eng.refId}`}
                              value={eng.status}
                              onChange={(e) => void updateStatus(eng.id, e.target.value as EngagementStatus)}
                            >
                              {ENGAGEMENT_STATUSES.map((s) => (
                                <option key={s} value={s}>
                                  {humanize(s)}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="badge badge-neutral">{humanize(eng.status)}</span>
                          )}
                        </td>
                        <td>
                          <button type="button" className="btn btn-sm" onClick={() => toggleExpand(eng.id)}>
                            {isOpen ? 'Close' : 'Open File'}
                          </button>
                        </td>
                      </tr>
                      {isOpen ? (
                        <tr>
                          <td colSpan={7} className="detail-panel">
                            {!detail ? (
                              <span className="muted">Loading audit file…</span>
                            ) : (
                              <div className="stack">
                                {detail.scope ? <div className="muted">Scope: {detail.scope}</div> : null}

                                <div>
                                  <div className="row-between toolbar">
                                    <strong>Electronic Workpapers ({detail.workpapers.length})</strong>
                                    {canWrite ? (
                                      <button
                                        type="button"
                                        className="btn btn-sm btn-primary"
                                        onClick={() => {
                                          setFormError(null);
                                          setWpOpen(true);
                                        }}
                                      >
                                        + Add Workpaper
                                      </button>
                                    ) : null}
                                  </div>
                                  {detail.workpapers.length === 0 ? (
                                    <div className="muted">No workpapers recorded.</div>
                                  ) : (
                                    <table className="table">
                                      <thead>
                                        <tr>
                                          <th>Ref</th>
                                          <th>Title &amp; Observations</th>
                                          <th>Hours</th>
                                          <th>Status</th>
                                          <th>Review</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {detail.workpapers.map((wp) => (
                                          <tr key={wp.id}>
                                            <td className="mono">{wp.refId}</td>
                                            <td>
                                              <strong>{wp.title}</strong>
                                              <div className="muted">Preparer: {wp.preparer.name}</div>
                                              {wp.observations ? <div className="muted">{wp.observations}</div> : null}
                                            </td>
                                            <td className="mono">{wp.hoursSpent}h</td>
                                            <td>
                                              <span className={`badge ${wp.status === 'APPROVED' ? 'badge-low' : 'badge-neutral'}`}>
                                                {humanize(wp.status)}
                                              </span>
                                            </td>
                                            <td>
                                              {canWrite && wp.status !== 'APPROVED' ? (
                                                <button
                                                  type="button"
                                                  className="btn btn-sm btn-primary"
                                                  disabled={wp.preparerId === user?.id}
                                                  title={
                                                    wp.preparerId === user?.id
                                                      ? 'SoD: preparer cannot approve own workpaper'
                                                      : 'Sign off & lock workpaper'
                                                  }
                                                  onClick={() => void approveWorkpaper(detail.id, wp.id)}
                                                >
                                                  {wp.preparerId === user?.id ? 'Needs Reviewer' : 'Approve & Lock'}
                                                </button>
                                              ) : (
                                                <span className="muted">{wp.reviewer?.name ?? '—'}</span>
                                              )}
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  )}
                                </div>

                                <div>
                                  <div className="row-between toolbar">
                                    <strong>Audit Findings ({detail.findings.length})</strong>
                                    {canWrite ? (
                                      <button
                                        type="button"
                                        className="btn btn-sm"
                                        onClick={() => {
                                          setFormError(null);
                                          setFOpen(true);
                                        }}
                                      >
                                        + Log Finding
                                      </button>
                                    ) : null}
                                  </div>
                                  {detail.findings.length === 0 ? (
                                    <div className="muted">No findings logged.</div>
                                  ) : (
                                    <table className="table">
                                      <thead>
                                        <tr>
                                          <th>Ref</th>
                                          <th>Finding</th>
                                          <th>Severity</th>
                                          <th>Issue Link</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {detail.findings.map((f) => (
                                          <tr key={f.id}>
                                            <td className="mono">{f.refId}</td>
                                            <td>
                                              <strong>{f.title}</strong>
                                              {f.recommendation ? (
                                                <div className="muted">Rec: {f.recommendation}</div>
                                              ) : null}
                                            </td>
                                            <td>
                                              <span
                                                className={`badge ${
                                                  f.severity === 'CRITICAL'
                                                    ? 'badge-critical'
                                                    : f.severity === 'HIGH'
                                                      ? 'badge-high'
                                                      : 'badge-medium'
                                                }`}
                                              >
                                                {f.severity}
                                              </span>
                                            </td>
                                            <td>
                                              {f.linkedIssue ? (
                                                <span className="mono">
                                                  {f.linkedIssue.refId} ({humanize(f.linkedIssue.status)})
                                                </span>
                                              ) : canWrite && can('issue:write') ? (
                                                <button
                                                  type="button"
                                                  className="btn btn-sm btn-primary"
                                                  onClick={() => void promoteFinding(detail.id, f.id)}
                                                >
                                                  Promote to Issue
                                                </button>
                                              ) : (
                                                '—'
                                              )}
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  )}
                                </div>
                              </div>
                            )}
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <Modal title="Plan Audit Engagement" open={createOpen} onClose={() => setCreateOpen(false)}>
        {formError ? <div className="alert alert-error">{formError}</div> : null}
        <form onSubmit={onCreate}>
          <div className="field">
            <label htmlFor="e-title">Engagement title</label>
            <input
              id="e-title"
              className="input"
              required
              placeholder="FY26 IT General Controls & Cloud Security Audit"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="e-yr">Audit year</label>
              <input
                id="e-yr"
                type="number"
                className="input"
                required
                value={auditYear}
                onChange={(e) => setAuditYear(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="e-hrs">Budget hours</label>
              <input
                id="e-hrs"
                type="number"
                className="input"
                required
                value={budgetHours}
                onChange={(e) => setBudgetHours(e.target.value)}
              />
            </div>
          </div>
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="e-risk">Audit risk rating</label>
              <select
                id="e-risk"
                className="select"
                value={riskRating}
                onChange={(e) => setRiskRating(e.target.value as 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL')}
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="CRITICAL">Critical</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="e-proc">Audited process</label>
              <select
                id="e-proc"
                className="select"
                value={processId}
                onChange={(e) => setProcessId(e.target.value)}
              >
                <option value="">Enterprise-wide</option>
                {processes.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="field">
            <label htmlFor="e-scope">Scope &amp; objectives</label>
            <textarea id="e-scope" className="textarea" value={scope} onChange={(e) => setScope(e.target.value)} />
          </div>
          <div className="row">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Creating…' : 'Create Engagement'}
            </button>
            <button type="button" className="btn" onClick={() => setCreateOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      </Modal>

      <Modal title="Add Electronic Workpaper" open={wpOpen} onClose={() => setWpOpen(false)}>
        {formError ? <div className="alert alert-error">{formError}</div> : null}
        <form onSubmit={onAddWorkpaper}>
          <div className="field">
            <label htmlFor="wp-t">Workpaper title</label>
            <input id="wp-t" className="input" required value={wpTitle} onChange={(e) => setWpTitle(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="wp-h">Hours spent</label>
            <input
              id="wp-h"
              type="number"
              step="0.5"
              min={0}
              className="input"
              required
              value={wpHours}
              onChange={(e) => setWpHours(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="wp-p">Procedures performed</label>
            <textarea id="wp-p" className="textarea" value={wpProcedures} onChange={(e) => setWpProcedures(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="wp-o">Observations &amp; tick-marks</label>
            <textarea id="wp-o" className="textarea" value={wpObs} onChange={(e) => setWpObs(e.target.value)} />
          </div>
          <div className="row">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving…' : 'Save Workpaper'}
            </button>
            <button type="button" className="btn" onClick={() => setWpOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      </Modal>

      <Modal title="Log Audit Finding" open={fOpen} onClose={() => setFOpen(false)}>
        {formError ? <div className="alert alert-error">{formError}</div> : null}
        <form onSubmit={onAddFinding}>
          <div className="field">
            <label htmlFor="f-t">Finding title</label>
            <input id="f-t" className="input" required value={fTitle} onChange={(e) => setFTitle(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="f-s">Severity</label>
            <select
              id="f-s"
              className="select"
              value={fSeverity}
              onChange={(e) => setFSeverity(e.target.value as FindingSeverity)}
            >
              {FINDING_SEVERITIES.map((s) => (
                <option key={s} value={s}>
                  {humanize(s)}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="f-cond">Condition (what was observed)</label>
            <textarea id="f-cond" className="textarea" value={fCondition} onChange={(e) => setFCondition(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="f-cause">Root cause</label>
            <textarea id="f-cause" className="textarea" value={fCause} onChange={(e) => setFCause(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="f-rec">Recommendation</label>
            <textarea id="f-rec" className="textarea" value={fRec} onChange={(e) => setFRec(e.target.value)} />
          </div>
          <div className="row">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Logging…' : 'Save Finding'}
            </button>
            <button type="button" className="btn" onClick={() => setFOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
