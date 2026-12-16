'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { humanize } from '@controlmatrix/shared';
import { AppShell } from '@/components/AppShell';
import { Modal } from '@/components/Modal';
import {
  ApiError,
  apiFetch,
  type AuditorGrantItem,
  type PortalOverview,
  type TenantUser,
} from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

export default function PortalPage() {
  const { can } = useAuth();
  const canManage = can('portal:manage');

  const [overview, setOverview] = useState<PortalOverview | null>(null);
  const [grants, setGrants] = useState<AuditorGrantItem[]>([]);
  const [extUsers, setExtUsers] = useState<TenantUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [grantOpen, setGrantOpen] = useState(false);
  const [firmName, setFirmName] = useState('');
  const [auditorUserId, setAuditorUserId] = useState('');
  const [periodLabel, setPeriodLabel] = useState('FY2026');
  const [expiresAt, setExpiresAt] = useState('2027-03-31');
  const [scopeNotes, setScopeNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const ov = await apiFetch<PortalOverview>('/portal/overview');
      setOverview(ov);
      if (canManage) {
        const [g, u] = await Promise.all([
          apiFetch<AuditorGrantItem[]>('/portal/grants'),
          apiFetch<TenantUser[]>('/users'),
        ]);
        setGrants(g);
        const external = u.filter((x) => x.isActive && x.role === 'EXTERNAL_AUDITOR');
        setExtUsers(external);
        if (external[0] && !auditorUserId) setAuditorUserId(external[0].id);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load auditor portal');
    } finally {
      setLoading(false);
    }
  }, [canManage, auditorUserId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function onCreateGrant(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      await apiFetch('/portal/grants', {
        method: 'POST',
        body: { firmName, auditorUserId, periodLabel, expiresAt, scopeNotes: scopeNotes || undefined },
      });
      setGrantOpen(false);
      setFirmName('');
      setScopeNotes('');
      await load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to create grant');
    } finally {
      setSaving(false);
    }
  }

  async function revokeGrant(id: string) {
    setError(null);
    try {
      await apiFetch(`/portal/grants/${id}/revoke`, { method: 'POST' });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to revoke grant');
    }
  }

  return (
    <AppShell
      title="External Auditor Reliance Portal"
      subtitle="Scoped, read-only reliance package backed by PostgreSQL Row-Level Security and SHA-256 proof"
      actions={
        canManage ? (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setFormError(null);
              setGrantOpen(true);
            }}
          >
            + Grant External Auditor Access
          </button>
        ) : null
      }
    >
      {error ? <div className="alert alert-error">{error}</div> : null}
      {loading ? <div className="card">Loading reliance package…</div> : null}

      {overview ? (
        <div className="stack">
          <div className={`alert ${overview.chainIntegrity.valid ? 'alert-success' : 'alert-error'}`}>
            <strong>Cryptographic Audit Trail Integrity (PostgreSQL RLS Enforced):</strong>{' '}
            {overview.chainIntegrity.valid
              ? `Verified ${overview.chainIntegrity.checked} hash-chained audit event(s) — zero tampering detected.`
              : `Integrity anomaly at sequence #${overview.chainIntegrity.brokenAtSeq}.`}
            {overview.activeGrant ? (
              <div>
                Active Grant: <strong>{overview.activeGrant.firmName}</strong> ({overview.activeGrant.periodLabel},
                expires {overview.activeGrant.expiresAt.slice(0, 10)})
              </div>
            ) : null}
          </div>

          {canManage ? (
            <div className="card">
              <h2 className="card-title">External Audit Firm Access Grants</h2>
              {grants.length === 0 ? (
                <div className="muted">
                  No external auditor grants configured. Create a user with role External Auditor in Users &amp; Roles,
                  then grant scoped access here.
                </div>
              ) : (
                <table className="table">
                  <thead>
                    <tr>
                      <th>Ref</th>
                      <th>Audit Firm &amp; Guest User</th>
                      <th>Period</th>
                      <th>Expires</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {grants.map((g) => (
                      <tr key={g.id}>
                        <td className="mono">{g.refId}</td>
                        <td>
                          <strong>{g.firmName}</strong>
                          <div className="muted">{g.auditorUser.name}</div>
                        </td>
                        <td className="mono">{g.periodLabel}</td>
                        <td className="mono">{g.expiresAt.slice(0, 10)}</td>
                        <td>
                          <span className={`badge ${g.revokedAt ? 'badge-critical' : 'badge-low'}`}>
                            {g.revokedAt ? 'Revoked' : 'Active'}
                          </span>
                        </td>
                        <td>
                          {!g.revokedAt ? (
                            <button type="button" className="btn btn-sm btn-danger" onClick={() => void revokeGrant(g.id)}>
                              Revoke &amp; Kick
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
          ) : null}

          <div className="card">
            <h2 className="card-title">Signed-Off &amp; Locked Control Tests ({overview.approvedTests.length})</h2>
            {overview.approvedTests.length === 0 ? (
              <div className="muted">No approved control tests available yet.</div>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Ref</th>
                    <th>Control</th>
                    <th>Period / Sample</th>
                    <th>Preparer / Reviewer</th>
                    <th>Conclusion</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.approvedTests.map((t) => (
                    <tr key={t.id}>
                      <td className="mono">{t.refId}</td>
                      <td>
                        <span className="mono">{t.control.refId}</span> {t.control.title}
                      </td>
                      <td className="mono">
                        {t.periodLabel} ({t.sampleSize}/{t.populationSize})
                      </td>
                      <td className="muted">
                        {t.preparer.name} → {t.reviewer?.name ?? '—'}
                      </td>
                      <td>
                        <span className={`badge ${t.conclusion === 'EFFECTIVE' ? 'badge-low' : 'badge-high'}`}>
                          {humanize(t.conclusion)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="card">
            <h2 className="card-title">Sealed Evidence Vault ({overview.evidences.length})</h2>
            {overview.evidences.length === 0 ? (
              <div className="muted">No evidence files uploaded yet.</div>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Ref</th>
                    <th>Artifact</th>
                    <th>SHA-256 Digest</th>
                    <th>Download</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.evidences.map((ev) => (
                    <tr key={ev.id}>
                      <td className="mono">{ev.refId}</td>
                      <td>
                        <strong>{ev.title}</strong> <span className="muted">({ev.originalName})</span>
                      </td>
                      <td className="mono" title={ev.sha256}>
                        {ev.sha256.slice(0, 16)}…
                      </td>
                      <td>
                        <a className="btn btn-sm" href={`/api/evidence/${ev.id}/download`}>
                          Download
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      ) : null}

      <Modal title="Grant Scoped External Auditor Access" open={grantOpen} onClose={() => setGrantOpen(false)}>
        {formError ? <div className="alert alert-error">{formError}</div> : null}
        {extUsers.length === 0 ? (
          <p className="muted">
            No active user has the <strong>External Auditor</strong> role yet. Create one in Users &amp; Roles first.
          </p>
        ) : (
          <form onSubmit={onCreateGrant}>
            <div className="field">
              <label htmlFor="g-firm">External audit firm</label>
              <input
                id="g-firm"
                className="input"
                required
                placeholder="Deloitte / PwC / EY / KPMG"
                value={firmName}
                onChange={(e) => setFirmName(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="g-user">Guest auditor account</label>
              <select
                id="g-user"
                className="select"
                value={auditorUserId}
                onChange={(e) => setAuditorUserId(e.target.value)}
              >
                {extUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-grid-2">
              <div className="field">
                <label htmlFor="g-per">Audit period</label>
                <input id="g-per" className="input" required value={periodLabel} onChange={(e) => setPeriodLabel(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="g-exp">Access expiry date</label>
                <input id="g-exp" type="date" className="input" required value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
              </div>
            </div>
            <div className="field">
              <label htmlFor="g-notes">Scope notes</label>
              <textarea id="g-notes" className="textarea" value={scopeNotes} onChange={(e) => setScopeNotes(e.target.value)} />
            </div>
            <div className="row">
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Granting…' : 'Create Access Grant'}
              </button>
              <button type="button" className="btn" onClick={() => setGrantOpen(false)}>
                Cancel
              </button>
            </div>
          </form>
        )}
      </Modal>
    </AppShell>
  );
}
