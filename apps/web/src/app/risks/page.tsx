'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  humanize,
  RISK_CATEGORIES,
  RISK_STATUSES,
  RISK_TREATMENTS,
  type RiskCategory,
  type RiskStatus,
  type RiskTreatment,
} from '@controlmatrix/shared';
import { AppShell } from '@/components/AppShell';
import { Modal } from '@/components/Modal';
import { RatingBadge } from '@/components/RatingBadge';
import { ApiError, apiFetch, type Paginated, type RiskItem, type TenantUser } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

interface RiskFormState {
  title: string;
  description: string;
  category: RiskCategory;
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
  ownerId: '',
  likelihood: 3,
  impact: 3,
  residualLikelihood: '',
  residualImpact: '',
  treatment: 'MITIGATE',
  status: 'OPEN',
};

export default function RisksPage() {
  const { can } = useAuth();
  const canWrite = can('risk:write');

  const [risks, setRisks] = useState<RiskItem[]>([]);
  const [users, setUsers] = useState<TenantUser[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RiskItem | null>(null);
  const [form, setForm] = useState<RiskFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [archiving, setArchiving] = useState<RiskItem | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
      const res = await apiFetch<Paginated<RiskItem>>(`/risks${qs}`);
      setRisks(res.items);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load risks');
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (can('user:read')) {
      apiFetch<TenantUser[]>('/users')
        .then((u) => setUsers(u.filter((x) => x.isActive)))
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
      } else {
        await apiFetch('/risks', { method: 'POST', body: payload });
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
      setArchiving(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to archive risk');
      setArchiving(null);
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell
      title="Risk Register"
      actions={
        canWrite ? (
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            + New Risk
          </button>
        ) : null
      }
    >
      {error ? <div className="alert alert-error">{error}</div> : null}

      <div className="card">
        <div className="row-between toolbar">
          <input
            type="search"
            className="input search-input"
            placeholder="Search by ref ID or title…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search risks"
          />
          <span className="muted">{risks.length} risk(s)</span>
        </div>

        <div className="table-wrap">
          {loading ? (
            <div className="empty-state">Loading risks…</div>
          ) : risks.length === 0 ? (
            <div className="empty-state">No risks recorded yet.</div>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Ref</th>
                  <th>Title</th>
                  <th>Category</th>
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
                    <td>{humanize(r.category)}</td>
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

      <Modal title="Archive Risk" open={Boolean(archiving)} onClose={() => setArchiving(null)}>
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
