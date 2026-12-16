'use client';

import { Fragment, useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CONTROL_FREQUENCIES,
  CONTROL_NATURES,
  CONTROL_STATUSES,
  CONTROL_TYPES,
  humanize,
  type ControlFrequency,
  type ControlNature,
  type ControlStatus,
  type ControlType,
} from '@controlmatrix/shared';
import { AppShell } from '@/components/AppShell';
import { IconControl, IconDownload, IconPlus } from '@/components/Icons';
import { Modal } from '@/components/Modal';
import { SkeletonTable, StatStrip, useToast } from '@/components/ui';
import {
  ApiError,
  apiFetch,
  type BusinessProcessItem,
  type ControlDetail,
  type ControlItem,
  type FrameworkDetail,
  type FrameworkSummary,
  type Paginated,
  type RiskItem,
  type TenantUser,
} from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

interface ControlFormState {
  title: string;
  description: string;
  objective: string;
  type: ControlType;
  nature: ControlNature;
  frequency: ControlFrequency;
  isKey: boolean;
  processId: string;
  ownerId: string;
  status: ControlStatus;
}

const EMPTY_FORM: ControlFormState = {
  title: '',
  description: '',
  objective: '',
  type: 'PREVENTIVE',
  nature: 'MANUAL',
  frequency: 'MONTHLY',
  isKey: false,
  processId: '',
  ownerId: '',
  status: 'DRAFT',
};

const SAMPLE_CONTROL_CSV =
  'Title,Type,Nature,Frequency,IsKey,Status,Objective,ProcessCode\n' +
  '"Dual approval on wire payments > $25k",PREVENTIVE,IT_DEPENDENT_MANUAL,DAILY,true,ACTIVE,"Prevent unauthorised disbursements",\n' +
  '"Quarterly IAM access certification",DETECTIVE,MANUAL,QUARTERLY,true,ACTIVE,"Ensure least privilege",';

export default function ControlsPage() {
  const { can } = useAuth();
  const { notify } = useToast();
  const canWrite = can('control:write');

  const [controls, setControls] = useState<ControlItem[]>([]);
  const [users, setUsers] = useState<TenantUser[]>([]);
  const [processes, setProcesses] = useState<BusinessProcessItem[]>([]);
  const [allRisks, setAllRisks] = useState<RiskItem[]>([]);
  const [frameworks, setFrameworks] = useState<FrameworkSummary[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [natureFilter, setNatureFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [importOpen, setImportOpen] = useState(false);
  const [csvText, setCsvText] = useState(SAMPLE_CONTROL_CSV);
  const [importResult, setImportResult] = useState<{ imported: number; errors: Array<{ row: number; message: string }> } | null>(null);

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ControlDetail | null>(null);
  const [selectedRiskId, setSelectedRiskId] = useState('');
  const [selectedFrameworkId, setSelectedFrameworkId] = useState('');
  const [frameworkReqs, setFrameworkReqs] = useState<FrameworkDetail['requirements']>([]);
  const [selectedReqId, setSelectedReqId] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ControlItem | null>(null);
  const [form, setForm] = useState<ControlFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter) params.set('status', statusFilter);
      if (natureFilter) params.set('nature', natureFilter);
      const qs = params.toString() ? `?${params.toString()}` : '';
      const res = await apiFetch<Paginated<ControlItem>>(`/controls${qs}`);
      setControls(res.items);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load controls');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, natureFilter]);

  const loadDetail = useCallback(async (id: string) => {
    try {
      const d = await apiFetch<ControlDetail>(`/controls/${id}`);
      setDetail(d);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load control mappings');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (canWrite) {
      apiFetch<Paginated<RiskItem>>('/risks?pageSize=100')
        .then((r) => setAllRisks(r.items))
        .catch(() => undefined);
      apiFetch<FrameworkSummary[]>('/frameworks')
        .then((f) => setFrameworks(f))
        .catch(() => undefined);
    }
    if (can('user:read')) {
      apiFetch<TenantUser[]>('/users')
        .then((u) => setUsers(u.filter((x) => x.isActive)))
        .catch(() => undefined);
    }
    if (can('org:read')) {
      apiFetch<BusinessProcessItem[]>('/org/processes')
        .then((p) => setProcesses(p))
        .catch(() => undefined);
    }
  }, [can, canWrite]);

  useEffect(() => {
    if (!selectedFrameworkId) {
      setFrameworkReqs([]);
      setSelectedReqId('');
      return;
    }
    apiFetch<FrameworkDetail>(`/frameworks/${selectedFrameworkId}`)
      .then((fw) => {
        setFrameworkReqs(fw.requirements);
        setSelectedReqId(fw.requirements[0]?.id ?? '');
      })
      .catch(() => setFrameworkReqs([]));
  }, [selectedFrameworkId]);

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

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setModalOpen(true);
  }

  function openEdit(c: ControlItem) {
    setEditing(c);
    setForm({
      title: c.title,
      description: c.description ?? '',
      objective: c.objective ?? '',
      type: c.type,
      nature: c.nature,
      frequency: c.frequency,
      isKey: c.isKey,
      processId: c.processId ?? '',
      ownerId: c.ownerId ?? '',
      status: c.status,
    });
    setFormError(null);
    setModalOpen(true);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const payload = {
        title: form.title,
        description: form.description || undefined,
        objective: form.objective || undefined,
        type: form.type,
        nature: form.nature,
        frequency: form.frequency,
        isKey: form.isKey,
        processId: form.processId || null,
        ownerId: form.ownerId || null,
        status: form.status,
      };
      if (editing) {
        await apiFetch(`/controls/${editing.id}`, { method: 'PATCH', body: payload });
        notify(`Updated ${editing.refId}`);
      } else {
        await apiFetch('/controls', { method: 'POST', body: payload });
        notify('Added control to library');
      }
      setModalOpen(false);
      await load();
      if (expandedId && editing?.id === expandedId) await loadDetail(expandedId);
    } catch (err) {
      if (err instanceof ApiError && err.fieldErrors.length > 0) {
        setFormError(err.fieldErrors.map((f) => f.message).join(' '));
      } else {
        setFormError(err instanceof ApiError ? err.message : 'Unable to save control');
      }
    } finally {
      setSaving(false);
    }
  }

  async function linkRisk(controlId: string) {
    if (!selectedRiskId) return;
    await apiFetch(`/controls/${controlId}/risks`, { method: 'POST', body: { riskId: selectedRiskId } });
    setSelectedRiskId('');
    await Promise.all([load(), loadDetail(controlId)]);
  }

  async function unlinkRisk(controlId: string, riskId: string) {
    await apiFetch(`/controls/${controlId}/risks/${riskId}`, { method: 'DELETE' });
    await Promise.all([load(), loadDetail(controlId)]);
  }

  async function linkRequirement(controlId: string) {
    if (!selectedReqId) return;
    await apiFetch(`/controls/${controlId}/requirements`, { method: 'POST', body: { requirementId: selectedReqId } });
    await Promise.all([load(), loadDetail(controlId)]);
  }

  async function unlinkRequirement(controlId: string, reqId: string) {
    await apiFetch(`/controls/${controlId}/requirements/${reqId}`, { method: 'DELETE' });
    await Promise.all([load(), loadDetail(controlId)]);
  }

  async function onImport(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setImportResult(null);
    setSaving(true);
    try {
      const res = await apiFetch<{ imported: number; errors: Array<{ row: number; message: string }> }>(
        '/rcm/import/controls',
        { method: 'POST', body: { csv: csvText } },
      );
      setImportResult(res);
      if (res.imported > 0) await load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Import failed');
    } finally {
      setSaving(false);
    }
  }

  const activeCount = controls.filter((c) => c.status === 'ACTIVE').length;
  const keyCount = controls.filter((c) => c.isKey).length;
  const automatedCount = controls.filter((c) => c.nature === 'AUTOMATED').length;
  const totalMappings = controls.reduce((acc, c) => acc + (c._count?.requirements ?? 0), 0);

  return (
    <AppShell
      title="Control Library & Risk-Control Matrix"
      subtitle="Harmonised Common Control Framework mapped across enterprise risks and compliance standards"
      actions={
        <>
          <a href="/api/rcm/export?scope=rcm" className="btn">
            <IconDownload size={15} />
            <span>Export RCM (CSV)</span>
          </a>
          {canWrite ? (
            <>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setFormError(null);
                  setImportResult(null);
                  setImportOpen(true);
                }}
              >
                Import CSV
              </button>
              <button type="button" className="btn btn-primary" onClick={openCreate}>
                <IconPlus size={15} />
                <span>New Control</span>
              </button>
            </>
          ) : null}
        </>
      }
    >
      {error ? <div className="alert alert-error">{error}</div> : null}

      <StatStrip
        items={[
          { label: 'Controls in View', value: controls.length, sub: `${activeCount} active` },
          { label: 'Key Controls', value: keyCount, sub: 'SOX / primary assurance' },
          {
            label: 'Automation Ratio',
            value: controls.length ? `${Math.round((automatedCount / controls.length) * 100)}%` : '0%',
            sub: `${automatedCount} automated`,
          },
          { label: 'Standard Mappings', value: totalMappings, sub: 'Cross-framework links' },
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
              aria-label="Search controls"
            />
            <select
              className="select search-input"
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">All statuses</option>
              {CONTROL_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {humanize(s)}
                </option>
              ))}
            </select>
            <select
              className="select search-input"
              aria-label="Filter by nature"
              value={natureFilter}
              onChange={(e) => setNatureFilter(e.target.value)}
            >
              <option value="">All natures</option>
              {CONTROL_NATURES.map((n) => (
                <option key={n} value={n}>
                  {humanize(n)}
                </option>
              ))}
            </select>
          </div>
          <span className="muted">{controls.length} control(s)</span>
        </div>

        <div className="table-wrap">
          {loading ? (
            <div className="card">
              <SkeletonTable rows={6} />
            </div>
          ) : controls.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">
                <IconControl size={20} />
              </div>
              <div className="empty-title">No controls match your filter</div>
              <div>Create a new control or import your existing Risk-Control Matrix CSV.</div>
            </div>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Ref</th>
                  <th>Title</th>
                  <th>Type / Nature</th>
                  <th>Frequency</th>
                  <th>Mappings</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {controls.map((c) => {
                  const isOpen = expandedId === c.id;
                  return (
                    <Fragment key={c.id}>
                      <tr>
                        <td className="mono">{c.refId}</td>
                        <td>
                          <strong>{c.title}</strong>{' '}
                          {c.isKey ? <span className="badge badge-blue">Key</span> : null}
                          {c.process ? (
                            <div className="muted">
                              Process: <span className="mono">{c.process.code}</span> {c.process.name}
                            </div>
                          ) : null}
                          {c.owner ? <div className="muted">Owner: {c.owner.name}</div> : null}
                        </td>
                        <td>
                          {humanize(c.type)}
                          <div className="muted">{humanize(c.nature)}</div>
                        </td>
                        <td>{humanize(c.frequency)}</td>
                        <td className="muted">
                          {c._count?.risks ?? 0} risk(s) · {c._count?.requirements ?? 0} req(s)
                        </td>
                        <td>
                          <span className={`badge ${c.status === 'ACTIVE' ? 'badge-low' : 'badge-neutral'}`}>
                            {humanize(c.status)}
                          </span>
                        </td>
                        <td>
                          <div className="row">
                            <button type="button" className="btn btn-sm" onClick={() => toggleExpand(c.id)}>
                              {isOpen ? 'Hide RCM' : 'RCM'}
                            </button>
                            {canWrite ? (
                              <button type="button" className="btn btn-sm" onClick={() => openEdit(c)}>
                                Edit
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                      {isOpen ? (
                        <tr>
                          <td colSpan={7} className="detail-panel">
                            {!detail ? (
                              <span className="muted">Loading mappings…</span>
                            ) : (
                              <div className="two-col">
                                <div>
                                  <strong>Mitigated Risks</strong>
                                  <div className="pill-list">
                                    {detail.risks.length === 0 ? (
                                      <span className="muted">None linked</span>
                                    ) : (
                                      detail.risks.map((r) => (
                                        <span key={r.id} className="pill">
                                          <span className="mono">{r.refId}</span> {r.title}
                                          {canWrite ? (
                                            <button
                                              type="button"
                                              className="pill-remove"
                                              aria-label={`Unlink ${r.refId}`}
                                              onClick={() => void unlinkRisk(c.id, r.id)}
                                            >
                                              ×
                                            </button>
                                          ) : null}
                                        </span>
                                      ))
                                    )}
                                  </div>
                                  {canWrite ? (
                                    <div className="row toolbar-top">
                                      <select
                                        className="select"
                                        aria-label="Select risk to link"
                                        value={selectedRiskId}
                                        onChange={(e) => setSelectedRiskId(e.target.value)}
                                      >
                                        <option value="">Link a risk…</option>
                                        {allRisks.map((r) => (
                                          <option key={r.id} value={r.id}>
                                            {r.refId} — {r.title}
                                          </option>
                                        ))}
                                      </select>
                                      <button
                                        type="button"
                                        className="btn btn-sm btn-primary"
                                        disabled={!selectedRiskId}
                                        onClick={() => void linkRisk(c.id)}
                                      >
                                        Link
                                      </button>
                                    </div>
                                  ) : null}
                                </div>

                                <div>
                                  <strong>Framework Requirements</strong>
                                  <div className="pill-list">
                                    {detail.requirements.length === 0 ? (
                                      <span className="muted">None mapped</span>
                                    ) : (
                                      detail.requirements.map((req) => (
                                        <span key={req.id} className="pill">
                                          <span className="mono">
                                            {req.framework.code} {req.code}
                                          </span>
                                          {canWrite ? (
                                            <button
                                              type="button"
                                              className="pill-remove"
                                              aria-label={`Unmap ${req.code}`}
                                              onClick={() => void unlinkRequirement(c.id, req.id)}
                                            >
                                              ×
                                            </button>
                                          ) : null}
                                        </span>
                                      ))
                                    )}
                                  </div>
                                  {canWrite ? (
                                    <div className="stack">
                                      <select
                                        className="select"
                                        aria-label="Select framework"
                                        value={selectedFrameworkId}
                                        onChange={(e) => setSelectedFrameworkId(e.target.value)}
                                      >
                                        <option value="">Select framework…</option>
                                        {frameworks.map((fw) => (
                                          <option key={fw.id} value={fw.id}>
                                            {fw.code} — {fw.name}
                                          </option>
                                        ))}
                                      </select>
                                      {frameworkReqs.length > 0 ? (
                                        <div className="row">
                                          <select
                                            className="select"
                                            aria-label="Select requirement"
                                            value={selectedReqId}
                                            onChange={(e) => setSelectedReqId(e.target.value)}
                                          >
                                            {frameworkReqs.map((r) => (
                                              <option key={r.id} value={r.id}>
                                                {r.code} — {r.title}
                                              </option>
                                            ))}
                                          </select>
                                          <button
                                            type="button"
                                            className="btn btn-sm btn-primary"
                                            disabled={!selectedReqId}
                                            onClick={() => void linkRequirement(c.id)}
                                          >
                                            Map
                                          </button>
                                        </div>
                                      ) : null}
                                    </div>
                                  ) : null}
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

      <Modal
        title={editing ? `Edit ${editing.refId}` : 'New Control'}
        open={modalOpen}
        onClose={() => setModalOpen(false)}
      >
        {formError ? <div className="alert alert-error">{formError}</div> : null}
        <form onSubmit={onSubmit}>
          <div className="field">
            <label htmlFor="ctrl-title">Title</label>
            <input
              id="ctrl-title"
              className="input"
              required
              maxLength={200}
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </div>

          <div className="field">
            <label htmlFor="ctrl-obj">Control objective</label>
            <input
              id="ctrl-obj"
              className="input"
              maxLength={2000}
              value={form.objective}
              onChange={(e) => setForm({ ...form, objective: e.target.value })}
            />
          </div>

          <div className="field">
            <label htmlFor="ctrl-desc">Description / procedure</label>
            <textarea
              id="ctrl-desc"
              className="textarea"
              maxLength={5000}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="ctrl-type">Type</label>
              <select
                id="ctrl-type"
                className="select"
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value as ControlType })}
              >
                {CONTROL_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {humanize(t)}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="ctrl-nature">Nature</label>
              <select
                id="ctrl-nature"
                className="select"
                value={form.nature}
                onChange={(e) => setForm({ ...form, nature: e.target.value as ControlNature })}
              >
                {CONTROL_NATURES.map((n) => (
                  <option key={n} value={n}>
                    {humanize(n)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="ctrl-freq">Frequency</label>
              <select
                id="ctrl-freq"
                className="select"
                value={form.frequency}
                onChange={(e) => setForm({ ...form, frequency: e.target.value as ControlFrequency })}
              >
                {CONTROL_FREQUENCIES.map((f) => (
                  <option key={f} value={f}>
                    {humanize(f)}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="ctrl-status">Status</label>
              <select
                id="ctrl-status"
                className="select"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as ControlStatus })}
              >
                {CONTROL_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {humanize(s)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="ctrl-proc">Business process</label>
              <select
                id="ctrl-proc"
                className="select"
                value={form.processId}
                onChange={(e) => setForm({ ...form, processId: e.target.value })}
              >
                <option value="">None</option>
                {processes.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.entity?.code ? `${p.entity.code} / ` : ''}
                    {p.code} — {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="ctrl-owner">Control owner</label>
              <select
                id="ctrl-owner"
                className="select"
                value={form.ownerId}
                onChange={(e) => setForm({ ...form, ownerId: e.target.value })}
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

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={form.isKey}
              onChange={(e) => setForm({ ...form, isKey: e.target.checked })}
            />
            Mark as Key Control (SOX / primary compliance control)
          </label>

          <div className="row">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Create control'}
            </button>
            <button type="button" className="btn" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      </Modal>

      <Modal title="Bulk Import Controls (CSV)" open={importOpen} onClose={() => setImportOpen(false)}>
        {formError ? <div className="alert alert-error">{formError}</div> : null}
        {importResult ? (
          <div className={`alert ${importResult.errors.length === 0 ? 'alert-success' : 'alert-error'}`}>
            Imported {importResult.imported} control(s).
            {importResult.errors.length > 0 ? (
              <ul>
                {importResult.errors.map((er, idx) => (
                  <li key={idx}>
                    Row {er.row}: {er.message}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
        <form onSubmit={onImport}>
          <div className="field">
            <label htmlFor="csv-ctrls">Paste CSV (up to 250 rows)</label>
            <textarea
              id="csv-ctrls"
              className="textarea mono"
              rows={8}
              required
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
            />
          </div>
          <div className="row">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Importing…' : 'Import Controls'}
            </button>
            <button type="button" className="btn" onClick={() => setImportOpen(false)}>
              Close
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
