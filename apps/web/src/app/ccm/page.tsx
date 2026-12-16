'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ANALYTIC_TYPES,
  CONNECTOR_TYPES,
  DATASET_TYPES,
  EXCEPTION_SEVERITIES,
  EXCEPTION_STATUSES,
  humanize,
  RULE_SCHEDULES,
  type AnalyticType,
  type ConnectorType,
  type DatasetType,
  type ExceptionSeverity,
  type ExceptionStatus,
  type RuleSchedule,
} from '@controlmatrix/shared';
import { AppShell } from '@/components/AppShell';
import { IconCcm, IconPlus } from '@/components/Icons';
import { Modal } from '@/components/Modal';
import { SegmentedTabs, SkeletonTable, StatStrip, useToast } from '@/components/ui';
import {
  ApiError,
  apiFetch,
  type AnalyticMeta,
  type ConnectorItem,
  type ControlItem,
  type MonitorExceptionItem,
  type MonitorRuleItem,
  type Paginated,
} from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

type Tab = 'rules' | 'exceptions' | 'connectors';

export default function CcmPage() {
  const { can } = useAuth();
  const { notify } = useToast();
  const canWrite = can('ccm:write');

  const [tab, setTab] = useState<Tab>('rules');
  const [analytics, setAnalytics] = useState<AnalyticMeta[]>([]);
  const [connectors, setConnectors] = useState<ConnectorItem[]>([]);
  const [rules, setRules] = useState<MonitorRuleItem[]>([]);
  const [exceptions, setExceptions] = useState<MonitorExceptionItem[]>([]);
  const [controls, setControls] = useState<ControlItem[]>([]);
  const [statusFilter, setStatusFilter] = useState('');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Create Connector modal
  const [connOpen, setConnOpen] = useState(false);
  const [connName, setConnName] = useState('');
  const [connType, setConnType] = useState<ConnectorType>('ERP_SAP');
  const [connDataset, setConnDataset] = useState<DatasetType>('USER_ENTITLEMENT');
  const [connHost, setConnHost] = useState('');

  // Create Rule modal
  const [ruleOpen, setRuleOpen] = useState(false);
  const [ruleName, setRuleName] = useState('');
  const [ruleControlId, setRuleControlId] = useState('');
  const [ruleAnalytic, setRuleAnalytic] = useState<AnalyticType>('SOD_CONFLICT');
  const [ruleSchedule, setRuleSchedule] = useState<RuleSchedule>('DAILY');
  const [ruleSeverity, setRuleSeverity] = useState<ExceptionSeverity>('HIGH');

  // Triage Exception modal
  const [triageEx, setTriageEx] = useState<MonitorExceptionItem | null>(null);
  const [triageStatus, setTriageStatus] = useState<ExceptionStatus>('INVESTIGATING');
  const [triageJustification, setTriageJustification] = useState('');

  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const exQs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}&pageSize=50` : '?pageSize=50';
      const [an, conns, rls, exs] = await Promise.all([
        apiFetch<AnalyticMeta[]>('/ccm/analytics'),
        apiFetch<ConnectorItem[]>('/ccm/connectors'),
        apiFetch<MonitorRuleItem[]>('/ccm/rules'),
        apiFetch<Paginated<MonitorExceptionItem>>(`/ccm/exceptions${exQs}`),
      ]);
      setAnalytics(an);
      setConnectors(conns);
      setRules(rls);
      setExceptions(exs.items);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load CCM data');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (canWrite) {
      apiFetch<Paginated<ControlItem>>('/controls?pageSize=100')
        .then((res) => {
          setControls(res.items);
          if (res.items[0] && !ruleControlId) setRuleControlId(res.items[0].id);
        })
        .catch(() => undefined);
    }
  }, [canWrite, ruleControlId]);

  async function onCreateConnector(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      await apiFetch('/ccm/connectors', {
        method: 'POST',
        body: { name: connName, type: connType, datasetType: connDataset, endpointHost: connHost || undefined },
      });
      setConnOpen(false);
      setConnName('');
      setConnHost('');
      await load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to create connector');
    } finally {
      setSaving(false);
    }
  }

  async function syncConnector(id: string) {
    setBusyId(id);
    setError(null);
    setBanner(null);
    try {
      const snap = await apiFetch<{ recordCount: number; payloadHash: string }>(`/ccm/connectors/${id}/sync`, {
        method: 'POST',
      });
      const msg = `Synced ${snap.recordCount} normalized record(s) — SHA-256 ${snap.payloadHash.slice(0, 14)}…`;
      setBanner(msg);
      notify(msg);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Sync failed');
    } finally {
      setBusyId(null);
    }
  }

  async function onCreateRule(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      await apiFetch('/ccm/rules', {
        method: 'POST',
        body: {
          name: ruleName,
          controlId: ruleControlId,
          analyticType: ruleAnalytic,
          schedule: ruleSchedule,
          severity: ruleSeverity,
        },
      });
      setRuleOpen(false);
      setRuleName('');
      await load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to create monitor rule');
    } finally {
      setSaving(false);
    }
  }

  async function runRuleNow(rule: MonitorRuleItem) {
    setBusyId(rule.id);
    setError(null);
    setBanner(null);
    try {
      const res = await apiFetch<{
        run: { recordsEvaluated: number; exceptionCount: number; passRate: number; resultHash: string };
        newExceptions: number;
      }>(`/ccm/rules/${rule.id}/run`, { method: 'POST' });
      const msg = `Executed ${rule.refId}: ${res.run.recordsEvaluated} evaluated, ${res.run.exceptionCount} exception(s), health ${res.run.passRate}%`;
      setBanner(
        `${msg} — Lineage ${res.run.resultHash.slice(0, 12)}…`,
      );
      notify(msg);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Rule execution failed');
    } finally {
      setBusyId(null);
    }
  }

  async function onTriageSubmit(e: FormEvent) {
    e.preventDefault();
    if (!triageEx) return;
    setFormError(null);
    setSaving(true);
    try {
      await apiFetch(`/ccm/exceptions/${triageEx.id}`, {
        method: 'PATCH',
        body: { status: triageStatus, justification: triageJustification || undefined },
      });
      setTriageEx(null);
      setTriageJustification('');
      await load();
    } catch (err) {
      if (err instanceof ApiError && err.fieldErrors.length > 0) {
        setFormError(err.fieldErrors.map((f) => f.message).join(' '));
      } else {
        setFormError(err instanceof ApiError ? err.message : 'Unable to triage exception');
      }
    } finally {
      setSaving(false);
    }
  }

  async function escalateToIssue(ex: MonitorExceptionItem) {
    setBusyId(ex.id);
    setError(null);
    setBanner(null);
    try {
      const issue = await apiFetch<{ refId: string }>(`/ccm/exceptions/${ex.id}/escalate`, { method: 'POST' });
      const msg = `Escalated ${ex.refId} to Issue ${issue.refId} for formal remediation.`;
      setBanner(msg);
      notify(msg);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Escalation failed');
    } finally {
      setBusyId(null);
    }
  }

  const openExCount = exceptions.filter((e) => e.status === 'OPEN' || e.status === 'INVESTIGATING').length;
  const measured = rules.filter((r) => r.lastHealth !== null);
  const avgHealth =
    measured.length > 0
      ? `${Math.round(measured.reduce((acc, r) => acc + (r.lastHealth ?? 0), 0) / measured.length)}%`
      : '—';

  return (
    <AppShell
      title="Continuous Control Monitoring (CCM)"
      subtitle="Automated analytics over hash-sealed ERP, IAM, HRIS, ITSM, and Cloud data snapshots"
      actions={
        canWrite ? (
          <>
            <button
              type="button"
              className="btn"
              onClick={() => {
                setFormError(null);
                setConnOpen(true);
              }}
            >
              <IconPlus size={15} />
              <span>Add Connector</span>
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setFormError(null);
                setRuleOpen(true);
              }}
            >
              <IconCcm size={15} />
              <span>New CCM Rule</span>
            </button>
          </>
        ) : null
      }
    >
      {error ? <div className="alert alert-error">{error}</div> : null}
      {banner ? <div className="alert alert-success">{banner}</div> : null}

      <StatStrip
        items={[
          { label: 'Active Monitors', value: rules.length, sub: 'Automated rules' },
          { label: 'Avg Control Health', value: avgHealth, sub: 'Latest run pass rate' },
          { label: 'Open Exceptions', value: openExCount, sub: 'Awaiting triage' },
          { label: 'Data Connectors', value: connectors.length, sub: `${connectors.filter((c) => c.lastSyncAt).length} synced` },
        ]}
      />

      <SegmentedTabs<Tab>
        active={tab}
        onChange={setTab}
        tabs={[
          { id: 'rules', label: 'Monitor Rules & Analytics', count: rules.length },
          { id: 'exceptions', label: 'Exception Triage Queue', count: openExCount },
          { id: 'connectors', label: 'Connectors & Data Feeds', count: connectors.length },
        ]}
      />

      {tab === 'rules' ? (
        <div className="card">
          <div className="table-wrap">
            {loading ? (
              <SkeletonTable rows={4} />
            ) : rules.length === 0 ? (
              <div className="empty-state">
                No automated rules configured. Add a Connector, sync its feed, then create a CCM Rule linked to a Control.
              </div>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Ref</th>
                    <th>Rule &amp; Control</th>
                    <th>Analytic</th>
                    <th>Health</th>
                    <th>Open Exceptions</th>
                    <th>Latest Lineage</th>
                    {canWrite ? <th>Actions</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {rules.map((r) => (
                    <tr key={r.id}>
                      <td className="mono">{r.refId}</td>
                      <td>
                        <strong>{r.name}</strong>
                        <div className="muted">
                          <span className="mono">{r.control.refId}</span> {r.control.title}
                        </div>
                      </td>
                      <td>
                        <span className="badge badge-blue">{humanize(r.analyticType)}</span>
                        <div className="muted">{humanize(r.schedule)}</div>
                      </td>
                      <td>
                        {r.lastHealth === null ? (
                          <span className="badge badge-neutral">Not run</span>
                        ) : (
                          <span
                            className={`badge ${
                              r.lastHealth >= 95 ? 'badge-low' : r.lastHealth >= 80 ? 'badge-medium' : 'badge-critical'
                            }`}
                          >
                            {r.lastHealth}%
                          </span>
                        )}
                      </td>
                      <td>{r.openExceptions}</td>
                      <td className="mono" title={r.latestRun?.resultHash}>
                        {r.latestRun ? (
                          <>
                            {r.latestRun.resultHash.slice(0, 10)}…
                            <div className="muted">{r.latestRun.recordsEvaluated} rec(s)</div>
                          </>
                        ) : (
                          '—'
                        )}
                      </td>
                      {canWrite ? (
                        <td>
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            disabled={busyId === r.id}
                            onClick={() => void runRuleNow(r)}
                          >
                            {busyId === r.id ? 'Running…' : 'Run Now'}
                          </button>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      ) : null}

      {tab === 'exceptions' ? (
        <div className="card">
          <div className="row-between toolbar">
            <select
              className="select search-input"
              aria-label="Filter exceptions by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">All exception statuses</option>
              {EXCEPTION_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {humanize(s)}
                </option>
              ))}
            </select>
            <span className="muted">{exceptions.length} exception(s)</span>
          </div>

          <div className="table-wrap">
            {exceptions.length === 0 ? (
              <div className="empty-state">No CCM exceptions found.</div>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Ref</th>
                    <th>Summary</th>
                    <th>Rule / Control</th>
                    <th>Severity</th>
                    <th>Status</th>
                    {canWrite ? <th>Actions</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {exceptions.map((ex) => (
                    <tr key={ex.id}>
                      <td className="mono">{ex.refId}</td>
                      <td>
                        <strong>{ex.summary}</strong>
                        <div className="muted mono">Key: {ex.recordKey}</div>
                        {ex.justification ? <div className="muted">Note: {ex.justification}</div> : null}
                        {ex.escalatedIssue ? (
                          <div className="muted">
                            Escalated → <span className="mono">{ex.escalatedIssue.refId}</span> (
                            {humanize(ex.escalatedIssue.status)})
                          </div>
                        ) : null}
                      </td>
                      <td>
                        <span className="mono">{ex.rule.refId}</span>
                        <div className="muted">{ex.rule.control.refId}</div>
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            ex.severity === 'CRITICAL'
                              ? 'badge-critical'
                              : ex.severity === 'HIGH'
                                ? 'badge-high'
                                : ex.severity === 'MEDIUM'
                                  ? 'badge-medium'
                                  : 'badge-low'
                          }`}
                        >
                          {ex.severity}
                        </span>
                      </td>
                      <td>
                        <span className="badge badge-neutral">{humanize(ex.status)}</span>
                      </td>
                      {canWrite ? (
                        <td>
                          <div className="row">
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => {
                                setFormError(null);
                                setTriageStatus(ex.status);
                                setTriageJustification(ex.justification ?? '');
                                setTriageEx(ex);
                              }}
                            >
                              Triage
                            </button>
                            {!ex.escalatedIssue && can('issue:write') ? (
                              <button
                                type="button"
                                className="btn btn-sm btn-danger"
                                disabled={busyId === ex.id}
                                onClick={() => void escalateToIssue(ex)}
                              >
                                Escalate
                              </button>
                            ) : null}
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      ) : null}

      {tab === 'connectors' ? (
        <div className="card">
          <div className="table-wrap">
            {connectors.length === 0 ? (
              <div className="empty-state">No data connectors configured yet.</div>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Connector</th>
                    <th>Source Type</th>
                    <th>CDM Dataset</th>
                    <th>Last Snapshot</th>
                    <th>Status</th>
                    {canWrite ? <th>Actions</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {connectors.map((c) => {
                    const snap = c.snapshots[0];
                    return (
                      <tr key={c.id}>
                        <td>
                          <strong>{c.name}</strong>
                          {c.endpointHost ? <div className="muted mono">{c.endpointHost}</div> : null}
                        </td>
                        <td>{humanize(c.type)}</td>
                        <td className="mono">{c.datasetType}</td>
                        <td>
                          {snap ? (
                            <>
                              <span className="mono">{snap.recordCount} rec(s)</span>
                              <div className="muted mono" title={snap.payloadHash}>
                                SHA-256 {snap.payloadHash.slice(0, 12)}…
                              </div>
                            </>
                          ) : (
                            <span className="muted">Never synced</span>
                          )}
                        </td>
                        <td>
                          <span className="badge badge-low">{c.status}</span>
                        </td>
                        {canWrite ? (
                          <td>
                            <button
                              type="button"
                              className="btn btn-sm btn-primary"
                              disabled={busyId === c.id}
                              onClick={() => void syncConnector(c.id)}
                            >
                              {busyId === c.id ? 'Syncing…' : 'Sync Feed'}
                            </button>
                          </td>
                        ) : null}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      ) : null}

      <Modal title="Register Data Connector" open={connOpen} onClose={() => setConnOpen(false)}>
        {formError ? <div className="alert alert-error">{formError}</div> : null}
        <form onSubmit={onCreateConnector}>
          <div className="field">
            <label htmlFor="c-name">Connector name</label>
            <input
              id="c-name"
              className="input"
              required
              placeholder="SAP S/4HANA Production"
              value={connName}
              onChange={(e) => setConnName(e.target.value)}
            />
          </div>
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="c-type">Source system</label>
              <select
                id="c-type"
                className="select"
                value={connType}
                onChange={(e) => setConnType(e.target.value as ConnectorType)}
              >
                {CONNECTOR_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {humanize(t)}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="c-ds">Common Data Model dataset</label>
              <select
                id="c-ds"
                className="select"
                value={connDataset}
                onChange={(e) => setConnDataset(e.target.value as DatasetType)}
              >
                {DATASET_TYPES.map((d) => (
                  <option key={d} value={d}>
                    {humanize(d)}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="field">
            <label htmlFor="c-host">Endpoint host / agent ID (optional, no secrets)</label>
            <input
              id="c-host"
              className="input"
              placeholder="sap-prod.internal.corp"
              value={connHost}
              onChange={(e) => setConnHost(e.target.value)}
            />
          </div>
          <div className="row">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Registering…' : 'Create Connector'}
            </button>
            <button type="button" className="btn" onClick={() => setConnOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      </Modal>

      <Modal title="Create CCM Monitor Rule" open={ruleOpen} onClose={() => setRuleOpen(false)}>
        {formError ? <div className="alert alert-error">{formError}</div> : null}
        <form onSubmit={onCreateRule}>
          <div className="field">
            <label htmlFor="r-name">Rule name</label>
            <input
              id="r-name"
              className="input"
              required
              placeholder="SAP P2P Segregation of Duties Check"
              value={ruleName}
              onChange={(e) => setRuleName(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="r-ctrl">Monitored control</label>
            <select
              id="r-ctrl"
              className="select"
              required
              value={ruleControlId}
              onChange={(e) => setRuleControlId(e.target.value)}
            >
              {controls.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.refId} — {c.title}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="r-an">Pre-built analytic</label>
            <select
              id="r-an"
              className="select"
              value={ruleAnalytic}
              onChange={(e) => setRuleAnalytic(e.target.value as AnalyticType)}
            >
              {ANALYTIC_TYPES.map((a) => {
                const meta = analytics.find((x) => x.type === a);
                return (
                  <option key={a} value={a}>
                    {meta ? meta.label : humanize(a)}
                  </option>
                );
              })}
            </select>
          </div>
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="r-sched">Schedule</label>
              <select
                id="r-sched"
                className="select"
                value={ruleSchedule}
                onChange={(e) => setRuleSchedule(e.target.value as RuleSchedule)}
              >
                {RULE_SCHEDULES.map((s) => (
                  <option key={s} value={s}>
                    {humanize(s)}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="r-sev">Exception severity</label>
              <select
                id="r-sev"
                className="select"
                value={ruleSeverity}
                onChange={(e) => setRuleSeverity(e.target.value as ExceptionSeverity)}
              >
                {EXCEPTION_SEVERITIES.map((s) => (
                  <option key={s} value={s}>
                    {humanize(s)}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="row">
            <button type="submit" className="btn btn-primary" disabled={saving || !ruleControlId}>
              {saving ? 'Creating…' : 'Create Rule'}
            </button>
            <button type="button" className="btn" onClick={() => setRuleOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      </Modal>

      <Modal title={`Triage ${triageEx?.refId ?? ''}`} open={Boolean(triageEx)} onClose={() => setTriageEx(null)}>
        {formError ? <div className="alert alert-error">{formError}</div> : null}
        <p className="muted">{triageEx?.summary}</p>
        <form onSubmit={onTriageSubmit}>
          <div className="field">
            <label htmlFor="tr-status">Disposition</label>
            <select
              id="tr-status"
              className="select"
              value={triageStatus}
              onChange={(e) => setTriageStatus(e.target.value as ExceptionStatus)}
            >
              {EXCEPTION_STATUSES.filter((s) => s !== 'ESCALATED').map((s) => (
                <option key={s} value={s}>
                  {humanize(s)}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="tr-just">Justification (mandatory for False Positive / Suppressed)</label>
            <textarea
              id="tr-just"
              className="textarea"
              value={triageJustification}
              onChange={(e) => setTriageJustification(e.target.value)}
            />
          </div>
          <div className="row">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving…' : 'Save Disposition'}
            </button>
            <button type="button" className="btn" onClick={() => setTriageEx(null)}>
              Cancel
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
