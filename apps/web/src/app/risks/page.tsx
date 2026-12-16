'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  humanize,
  RISK_CATEGORIES,
  RISK_STATUSES,
  RISK_TREATMENTS,
  riskReduction,
  type RiskCategory,
  type RiskStatus,
  type RiskTreatment,
} from '@controlmatrix/shared';
import { AppShell } from '@/components/AppShell';
import { IconDownload, IconPlus, IconRisk } from '@/components/Icons';
import { Modal } from '@/components/Modal';
import { RatingBadge } from '@/components/RatingBadge';
import { SkeletonTable, StatStrip, useToast } from '@/components/ui';
import {
  ApiError,
  apiFetch,
  type BusinessProcessItem,
  type Paginated,
  type RiskItem,
  type TenantUser,
} from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

interface RiskFormState {
  title: string;
  description: string;
  category: RiskCategory;
  processId: string;
  ownerId: string;
  likelihood: number;
  impact: number;
  residualLikelihood: string;
  residualImpact: string;
  treatment: RiskTreatment;
  status: RiskStatus;
}

const EMPTY_FORM: RiskFormState = {
  title: '',
  description: '',
  category: 'OPERATIONAL',
  processId: '',
  ownerId: '',
  likelihood: 3,
  impact: 3,
  residualLikelihood: '',
  residualImpact: '',
  treatment: 'MITIGATE',
  status: 'OPEN',
};

const SAMPLE_RISK_CSV =
  'Title,Category,Likelihood,Impact,ResidualLikelihood,ResidualImpact,Treatment,Status,ProcessCode\n' +
  '"Unauthorised wire transfer",FRAUD,4,5,2,4,MITIGATE,OPEN,\n' +
  '"Unpatched internet-facing server",IT,4,4,2,3,MITIGATE,OPEN,';

export default function RisksPage() {
  const { can } = useAuth();
  const { notify } = useToast();
  const canWrite = can('risk:write');

  const [risks, setRisks] = useState<RiskItem[]>([]);
  const [users, setUsers] = useState<TenantUser[]>([]);
  const [processes, setProcesses] = useState<BusinessProcessItem[]>([]);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RiskItem | null>(null);
  const [form, setForm] = useState<RiskFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [archiving, setArchiving] = useState<RiskItem | null>(null);

  const [importOpen, setImportOpen] = useState(false);
  const [csvText, setCsvText] = useState(SAMPLE_RISK_CSV);
  const [importResult, setImportResult] = useState<{ imported: number; errors: Array<{ row: number; message: string }> } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (categoryFilter) params.set('category', categoryFilter);
      if (statusFilter) params.set('status', statusFilter);
      const qs = params.toString() ? `?${params.toString()}` : '';
      const res = await apiFetch<Paginated<RiskItem>>(`/risks${qs}`);
      setRisks(res.items);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load risks');
    } finally {
      setLoading(false);
    }
  }, [search, categoryFilter, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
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
  }, [can]);

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setModalOpen(true);
  }

  function openEdit(r: RiskItem) {
    setEditing(r);
    setForm({
      title: r.title,
      description: r.description ?? '',
      category: r.category,
      processId: r.processId ?? '',
      ownerId: r.ownerId ?? '',
      likelihood: r.likelihood,
      impact: r.impact,
      residualLikelihood: r.residualLikelihood ? String(r.residualLikelihood) : '',
      residualImpact: r.residualImpact ? String(r.residualImpact) : '',
      treatment: r.treatment,
      status: r.status,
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
        category: form.category,
        processId: form.processId || null,
        ownerId: form.ownerId || null,
        likelihood: Number(form.likelihood),
        impact: Number(form.impact),
        residualLikelihood: form.residualLikelihood ? Number(form.residualLikelihood) : null,
        residualImpact: form.residualImpact ? Number(form.residualImpact) : null,
        treatment: form.treatment,
        status: form.status,
      };
      if (editing) {
        await apiFetch(`/risks/${editing.id}`, { method: 'PATCH', body: payload });
        notify(`Updated ${editing.refId}`);
      } else {
        await apiFetch('/risks', { method: 'POST', body: payload });
        notify('Created new risk in register');
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      if (err instanceof ApiError && err.fieldErrors.length > 0) {
        setFormError(err.fieldErrors.map((f) => f.message).join(' '));
      } else {
        setFormError(err instanceof ApiError ? err.message : 'Unable to save risk');
      }
    } finally {
      setSaving(false);
    }
  }

  async function confirmArchive() {
    if (!archiving) return;
    setSaving(true);
    try {
      await apiFetch(`/risks/${archiving.id}`, { method: 'DELETE' });
      notify(`Archived ${archiving.refId}`);
      setArchiving(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to archive risk');
      setArchiving(null);
    } finally {
      setSaving(false);
    }
  }

  async function onImport(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setImportResult(null);
    setSaving(true);
    try {
      const res = await apiFetch<{ imported: number; errors: Array<{ row: number; message: string }> }>(
        '/rcm/import/risks',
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

  const criticalHigh = risks.filter((r) => {
    const rating = r.residualRating ?? r.inherentRating;
    return rating === 'CRITICAL' || rating === 'HIGH';
  }).length;
  const unmitigated = risks.filter((r) => (r._count?.controls ?? 0) === 0).length;
  const reductions = risks
    .map((r) => riskReduction(r.inherentScore, r.residualScore))
    .filter((v): v is number => v !== null);
  const avgReduction =
    reductions.length > 0 ? `${Math.round(reductions.reduce((a, b) => a + b, 0) / reductions.length)}%` : '—';

  return (
    <AppShell
      title="Enterprise Risk Register"
      subtitle="5×5 inherent-to-residual risk scoring, appetite tracking, and control mitigation coverage"
      actions={
        <>
          <a href="/api/rcm/export?scope=risks" className="btn">
            <IconDownload size={15} />
            <span>Export CSV</span>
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
                <span>New Risk</span>
              </button>
            </>
          ) : null}
        </>
      }
    >
      {error ? <div className="alert alert-error">{error}</div> : null}

      <StatStrip
        items={[
          { label: 'Active Risks', value: risks.length, sub: 'In current view' },
          { label: 'Critical & High', value: criticalHigh, sub: 'Net residual exposure' },
          { label: 'Unmitigated', value: unmitigated, sub: 'Zero linked controls' },
          { label: 'Avg Risk Reduction', value: avgReduction, sub: 'Inherent → Residual' },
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
              aria-label="Search risks"
            />
            <select
              className="select search-input"
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="">All categories</option>
              {RISK_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {humanize(c)}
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
              {RISK_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {humanize(s)}
                </option>
              ))}
            </select>
          </div>
          <span className="muted">{risks.length} risk(s)</span>
        </div>

        <div className="table-wrap">
          {loading ? (
            <div className="card">
              <SkeletonTable rows={6} />
            </div>
          ) : risks.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">
                <IconRisk size={20} />
              </div>
              <div className="empty-title">No risks match your current filter</div>
              <div>Adjust your search/category filters or log a new enterprise risk.</div>
            </div>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Ref</th>
                  <th>Title</th>
                  <th>Process / Category</th>
                  <th>Inherent</th>
                  <th>Residual</th>
                  <th>Controls</th>
                  <th>Status</th>
                  {canWrite ? <th>Actions</th> : null}
                </tr>
              </thead>
              <tbody>
                {risks.map((r) => (
                  <tr key={r.id}>
                    <td className="mono">{r.refId}</td>
                    <td>
                      <strong>{r.title}</strong>
                      {r.owner ? <div className="muted">Owner: {r.owner.name}</div> : null}
                    </td>
                    <td>
                      {humanize(r.category)}
                      {r.process ? (
                        <div className="muted">
                          <span className="mono">{r.process.code}</span> {r.process.name}
                        </div>
                      ) : null}
                    </td>
                    <td>
                      <RatingBadge rating={r.inherentRating} score={r.inherentScore} />
                    </td>
                    <td>
                      <RatingBadge rating={r.residualRating} score={r.residualScore} />
                    </td>
                    <td>{r._count?.controls ?? 0}</td>
                    <td>
                      <span className="badge badge-neutral">{humanize(r.status)}</span>
                    </td>
                    {canWrite ? (
                      <td>
                        <div className="row">
                          <button type="button" className="btn btn-sm" onClick={() => openEdit(r)}>
                            Edit
                          </button>
                          <button type="button" className="btn btn-sm" onClick={() => setArchiving(r)}>
                            Archive
                          </button>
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

      <Modal title={editing ? `Edit ${editing.refId}` : 'New Risk'} open={modalOpen} onClose={() => setModalOpen(false)}>
        {formError ? <div className="alert alert-error">{formError}</div> : null}
        <form onSubmit={onSubmit}>
          <div className="field">
            <label htmlFor="risk-title">Title</label>
            <input
              id="risk-title"
              className="input"
              required
              maxLength={200}
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </div>

          <div className="field">
            <label htmlFor="risk-desc">Description</label>
            <textarea
              id="risk-desc"
              className="textarea"
              maxLength={5000}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="risk-cat">Category</label>
              <select
                id="risk-cat"
                className="select"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as RiskCategory })}
              >
                {RISK_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {humanize(c)}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="risk-proc">Business process</label>
              <select
                id="risk-proc"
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
          </div>

          <div className="field">
            <label htmlFor="risk-owner">Owner</label>
            <select
              id="risk-owner"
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

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="risk-l">Inherent likelihood (1–5)</label>
              <select
                id="risk-l"
                className="select"
                value={form.likelihood}
                onChange={(e) => setForm({ ...form, likelihood: Number(e.target.value) })}
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="risk-i">Inherent impact (1–5)</label>
              <select
                id="risk-i"
                className="select"
                value={form.impact}
                onChange={(e) => setForm({ ...form, impact: Number(e.target.value) })}
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="risk-rl">Residual likelihood (optional)</label>
              <select
                id="risk-rl"
                className="select"
                value={form.residualLikelihood}
                onChange={(e) => setForm({ ...form, residualLikelihood: e.target.value })}
              >
                <option value="">Not assessed</option>
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="risk-ri">Residual impact (optional)</label>
              <select
                id="risk-ri"
                className="select"
                value={form.residualImpact}
                onChange={(e) => setForm({ ...form, residualImpact: e.target.value })}
              >
                <option value="">Not assessed</option>
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="risk-treat">Treatment</label>
              <select
                id="risk-treat"
                className="select"
                value={form.treatment}
                onChange={(e) => setForm({ ...form, treatment: e.target.value as RiskTreatment })}
              >
                {RISK_TREATMENTS.map((t) => (
                  <option key={t} value={t}>
                    {humanize(t)}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="risk-status">Status</label>
              <select
                id="risk-status"
                className="select"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as RiskStatus })}
              >
                {RISK_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {humanize(s)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="row">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Create risk'}
            </button>
            <button type="button" className="btn" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      </Modal>

      <Modal title="Bulk Import Risks (CSV)" open={importOpen} onClose={() => setImportOpen(false)}>
        {formError ? <div className="alert alert-error">{formError}</div> : null}
        {importResult ? (
          <div className={`alert ${importResult.errors.length === 0 ? 'alert-success' : 'alert-error'}`}>
            Imported {importResult.imported} risk(s).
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
            <label htmlFor="csv-risks">Paste CSV (up to 250 rows)</label>
            <textarea
              id="csv-risks"
              className="textarea mono"
              rows={8}
              required
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
            />
          </div>
          <div className="row">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Importing…' : 'Import Risks'}
            </button>
            <button type="button" className="btn" onClick={() => setImportOpen(false)}>
              Close
            </button>
          </div>
        </form>
      </Modal>

      <Modal title="Archive Risk" variant="dialog" open={Boolean(archiving)} onClose={() => setArchiving(null)}>
        <p>
          Archive <strong>{archiving?.refId}</strong> ({archiving?.title})? Archived risks remain in the audit trail.
        </p>
        <div className="row">
          <button type="button" className="btn btn-danger" disabled={saving} onClick={() => void confirmArchive()}>
            {saving ? 'Archiving…' : 'Confirm archive'}
          </button>
          <button type="button" className="btn" onClick={() => setArchiving(null)}>
            Cancel
          </button>
        </div>
      </Modal>
    </AppShell>
  );
}
