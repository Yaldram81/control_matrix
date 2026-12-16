'use client';

import { Fragment, useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ACTION_PLAN_STATUSES,
  humanize,
  ISSUE_SEVERITIES,
  ISSUE_SOURCES,
  ISSUE_STATUSES,
  type ActionPlanStatus,
  type IssueSeverity,
  type IssueSource,
  type IssueStatus,
} from '@controlmatrix/shared';
import { AppShell } from '@/components/AppShell';
import { Modal } from '@/components/Modal';
import { SkeletonTable, StatStrip } from '@/components/ui';
import {
  ApiError,
  apiFetch,
  type ControlItem,
  type IssueDetail,
  type IssueItem,
  type Paginated,
  type TenantUser,
} from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

export default function IssuesPage() {
  const { can } = useAuth();
  const canWrite = can('issue:write');

  const [issues, setIssues] = useState<IssueItem[]>([]);
  const [controls, setControls] = useState<ControlItem[]>([]);
  const [users, setUsers] = useState<TenantUser[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<IssueDetail | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [source, setSource] = useState<IssueSource>('CONTROL_TEST');
  const [severity, setSeverity] = useState<IssueSeverity>('CONTROL_DEFICIENCY');
  const [rootCause, setRootCause] = useState('');
  const [controlId, setControlId] = useState('');
  const [ownerId, setOwnerId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [planTitle, setPlanTitle] = useState('');
  const [planDueDate, setPlanDueDate] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter) params.set('status', statusFilter);
      if (severityFilter) params.set('severity', severityFilter);
      const qs = params.toString() ? `?${params.toString()}` : '';
      const res = await apiFetch<Paginated<IssueItem>>(`/issues${qs}`);
      setIssues(res.items);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load issues');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, severityFilter]);

  const loadDetail = useCallback(async (id: string) => {
    try {
      const d = await apiFetch<IssueDetail>(`/issues/${id}`);
      setDetail(d);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load issue detail');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (canWrite) {
      apiFetch<Paginated<ControlItem>>('/controls?pageSize=100')
        .then((res) => setControls(res.items))
        .catch(() => undefined);
    }
    if (can('user:read')) {
      apiFetch<TenantUser[]>('/users')
        .then((u) => setUsers(u.filter((x) => x.isActive)))
        .catch(() => undefined);
    }
  }, [can, canWrite]);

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
      await apiFetch('/issues', {
        method: 'POST',
        body: {
          title,
          description: description || undefined,
          source,
          severity,
          rootCause: rootCause || undefined,
          controlId: controlId || null,
          ownerId: ownerId || null,
          dueDate: dueDate || null,
        },
      });
      setModalOpen(false);
      setTitle('');
      setDescription('');
      setRootCause('');
      setDueDate('');
      await load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to create issue');
    } finally {
      setSaving(false);
    }
  }

  async function updateIssueStatus(id: string, status: IssueStatus) {
    setError(null);
    try {
      await apiFetch(`/issues/${id}`, { method: 'PATCH', body: { status } });
      await Promise.all([load(), expandedId === id ? loadDetail(id) : Promise.resolve()]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to update issue status');
    }
  }

  async function addActionPlan(issueId: string) {
    if (!planTitle.trim()) return;
    setError(null);
    try {
      await apiFetch(`/issues/${issueId}/action-plans`, {
        method: 'POST',
        body: { title: planTitle.trim(), dueDate: planDueDate || null },
      });
      setPlanTitle('');
      setPlanDueDate('');
      await Promise.all([load(), loadDetail(issueId)]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to add action plan');
    }
  }

  async function updatePlanStatus(issueId: string, planId: string, status: ActionPlanStatus) {
    setError(null);
    try {
      await apiFetch(`/issues/${issueId}/action-plans/${planId}`, { method: 'PATCH', body: { status } });
      await Promise.all([load(), loadDetail(issueId)]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to update action plan');
    }
  }

  function severityClass(sev: IssueSeverity) {
    if (sev === 'MATERIAL_WEAKNESS') return 'badge-critical';
    if (sev === 'SIGNIFICANT_DEFICIENCY') return 'badge-high';
    if (sev === 'CONTROL_DEFICIENCY') return 'badge-medium';
    return 'badge-neutral';
  }

  const openCount = issues.filter((i) => i.status !== 'CLOSED' && i.status !== 'RISK_ACCEPTED').length;
  const sdMwCount = issues.filter(
    (i) =>
      (i.severity === 'SIGNIFICANT_DEFICIENCY' || i.severity === 'MATERIAL_WEAKNESS') &&
      i.status !== 'CLOSED',
  ).length;
  const overdueCount = issues.filter((i) => i.isOverdue).length;

  return (
    <AppShell
      title="Issues, Deficiencies & Remediation"
      subtitle="ICFR & compliance deficiency classification, root-cause tracking, and milestone-gated closure"
      actions={
        canWrite ? (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setFormError(null);
              setModalOpen(true);
            }}
          >
            + Log Issue
          </button>
        ) : null
      }
    >
      {error ? <div className="alert alert-error">{error}</div> : null}

      <StatStrip
        items={[
          { label: 'Open Issues', value: openCount, sub: `${issues.length} total logged` },
          { label: 'SD / Material Weakness', value: sdMwCount, sub: 'High-severity open' },
          { label: 'Overdue SLA', value: overdueCount, sub: 'Past target due date' },
          { label: 'Closed / Remediated', value: issues.filter((i) => i.status === 'CLOSED').length, sub: 'Action plans verified' },
        ]}
      />

      <div className="card">
        <div className="row-between toolbar">
          <div className="row">
            <input
              type="search"
              className="input search-input"
              placeholder="Search by ref ID or title…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search issues"
            />
            <select
              className="select search-input"
              aria-label="Filter by severity"
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
            >
              <option value="">All severities</option>
              {ISSUE_SEVERITIES.map((s) => (
                <option key={s} value={s}>
                  {humanize(s)}
                </option>
              ))}
            </select>
            <select
              className="select search-input"
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">All statuses</option>
              {ISSUE_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {humanize(s)}
                </option>
              ))}
            </select>
          </div>
          <span className="muted">{issues.length} issue(s)</span>
        </div>

        <div className="table-wrap">
          {loading ? (
            <SkeletonTable rows={5} />
          ) : issues.length === 0 ? (
            <div className="empty-state">No issues or deficiencies logged.</div>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Ref</th>
                  <th>Issue</th>
                  <th>Severity</th>
                  <th>Due Date</th>
                  <th>Action Plans</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {issues.map((i) => {
                  const isOpen = expandedId === i.id;
                  return (
                    <Fragment key={i.id}>
                      <tr>
                        <td className="mono">{i.refId}</td>
                        <td>
                          <strong>{i.title}</strong>
                          <div className="muted">
                            {humanize(i.source)}
                            {i.control ? ` · ${i.control.refId}` : ''}
                            {i.owner ? ` · Owner: ${i.owner.name}` : ''}
                          </div>
                        </td>
                        <td>
                          <span className={`badge ${severityClass(i.severity)}`}>{humanize(i.severity)}</span>
                        </td>
                        <td className="mono">
                          {i.dueDate ? i.dueDate.slice(0, 10) : '—'}{' '}
                          {i.isOverdue ? <span className="badge badge-critical">Overdue</span> : null}
                        </td>
                        <td className="muted">
                          {i.actionPlanDone ?? 0}/{i.actionPlanTotal ?? 0} done
                        </td>
                        <td>
                          {canWrite ? (
                            <select
                              className="select"
                              aria-label={`Status for ${i.refId}`}
                              value={i.status}
                              onChange={(e) => void updateIssueStatus(i.id, e.target.value as IssueStatus)}
                            >
                              {ISSUE_STATUSES.map((s) => (
                                <option key={s} value={s}>
                                  {humanize(s)}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="badge badge-neutral">{humanize(i.status)}</span>
                          )}
                        </td>
                        <td>
                          <button type="button" className="btn btn-sm" onClick={() => toggleExpand(i.id)}>
                            {isOpen ? 'Close' : 'Remediation'}
                          </button>
                        </td>
                      </tr>
                      {isOpen ? (
                        <tr>
                          <td colSpan={7} className="detail-panel">
                            {!detail ? (
                              <span className="muted">Loading remediation plans…</span>
                            ) : (
                              <div className="stack">
                                {detail.rootCause ? (
                                  <div>
                                    <strong>Root Cause:</strong> <span className="muted">{detail.rootCause}</span>
                                  </div>
                                ) : null}

                                <div>
                                  <strong>Action Plans</strong>
                                  {detail.actionPlans.length === 0 ? (
                                    <div className="muted">No remediation milestones yet.</div>
                                  ) : (
                                    <table className="table">
                                      <thead>
                                        <tr>
                                          <th>Milestone</th>
                                          <th>Due</th>
                                          <th>Status</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {detail.actionPlans.map((p) => (
                                          <tr key={p.id}>
                                            <td>{p.title}</td>
                                            <td className="mono">{p.dueDate ? p.dueDate.slice(0, 10) : '—'}</td>
                                            <td>
                                              {canWrite ? (
                                                <select
                                                  className="select"
                                                  aria-label={`Status for ${p.title}`}
                                                  value={p.status}
                                                  onChange={(e) =>
                                                    void updatePlanStatus(
                                                      detail.id,
                                                      p.id,
                                                      e.target.value as ActionPlanStatus,
                                                    )
                                                  }
                                                >
                                                  {ACTION_PLAN_STATUSES.map((st) => (
                                                    <option key={st} value={st}>
                                                      {humanize(st)}
                                                    </option>
                                                  ))}
                                                </select>
                                              ) : (
                                                humanize(p.status)
                                              )}
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  )}
                                </div>

                                {canWrite ? (
                                  <div className="row">
                                    <input
                                      className="input search-input"
                                      placeholder="New action plan milestone…"
                                      value={planTitle}
                                      onChange={(e) => setPlanTitle(e.target.value)}
                                    />
                                    <input
                                      type="date"
                                      className="input search-input"
                                      aria-label="Action plan due date"
                                      value={planDueDate}
                                      onChange={(e) => setPlanDueDate(e.target.value)}
                                    />
                                    <button
                                      type="button"
                                      className="btn btn-sm btn-primary"
                                      disabled={!planTitle.trim()}
                                      onClick={() => void addActionPlan(detail.id)}
                                    >
                                      Add Milestone
                                    </button>
                                  </div>
                                ) : null}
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

      <Modal title="Log Issue / Deficiency" open={modalOpen} onClose={() => setModalOpen(false)}>
        {formError ? <div className="alert alert-error">{formError}</div> : null}
        <form onSubmit={onCreate}>
          <div className="field">
            <label htmlFor="i-title">Title</label>
            <input
              id="i-title"
              className="input"
              required
              maxLength={200}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="i-sev">Deficiency classification</label>
              <select
                id="i-sev"
                className="select"
                value={severity}
                onChange={(e) => setSeverity(e.target.value as IssueSeverity)}
              >
                {ISSUE_SEVERITIES.map((s) => (
                  <option key={s} value={s}>
                    {humanize(s)}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="i-src">Source</label>
              <select
                id="i-src"
                className="select"
                value={source}
                onChange={(e) => setSource(e.target.value as IssueSource)}
              >
                {ISSUE_SOURCES.map((s) => (
                  <option key={s} value={s}>
                    {humanize(s)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="i-ctrl">Linked control</label>
              <select
                id="i-ctrl"
                className="select"
                value={controlId}
                onChange={(e) => setControlId(e.target.value)}
              >
                <option value="">None</option>
                {controls.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.refId} — {c.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="i-owner">Remediation owner</label>
              <select
                id="i-owner"
                className="select"
                value={ownerId}
                onChange={(e) => setOwnerId(e.target.value)}
              >
                <option value="">Unassigned</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="field">
            <label htmlFor="i-due">Target remediation date</label>
            <input id="i-due" type="date" className="input" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </div>

          <div className="field">
            <label htmlFor="i-rc">Root cause</label>
            <textarea id="i-rc" className="textarea" value={rootCause} onChange={(e) => setRootCause(e.target.value)} />
          </div>

          <div className="field">
            <label htmlFor="i-desc">Description</label>
            <textarea
              id="i-desc"
              className="textarea"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="row">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving…' : 'Create Issue'}
            </button>
            <button type="button" className="btn" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
