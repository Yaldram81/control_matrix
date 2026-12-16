'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ATTESTATION_TYPES, humanize, type AttestationType } from '@controlmatrix/shared';
import { AppShell } from '@/components/AppShell';
import { Modal } from '@/components/Modal';
import { StatStrip } from '@/components/ui';
import { ApiError, apiFetch, type AttestationCampaignItem, type TenantUser } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

const DEFAULT_STATEMENT =
  'I certify that all key internal controls under my responsibility operated as designed during the reporting period, and that any known deficiencies or fraud indicators have been disclosed.';

export default function AttestationsPage() {
  const { can } = useAuth();
  const canManage = can('attestation:manage');

  const [campaigns, setCampaigns] = useState<AttestationCampaignItem[]>([]);
  const [users, setUsers] = useState<TenantUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [type, setType] = useState<AttestationType>('SOX_302');
  const [periodLabel, setPeriodLabel] = useState('2026-Q4');
  const [statement, setStatement] = useState(DEFAULT_STATEMENT);
  const [dueDate, setDueDate] = useState('');
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);

  const [signTarget, setSignTarget] = useState<AttestationCampaignItem | null>(null);
  const [decision, setDecision] = useState<'ATTESTED' | 'ATTESTED_WITH_EXCEPTIONS' | 'DECLINED'>('ATTESTED');
  const [responseNotes, setResponseNotes] = useState('');

  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await apiFetch<AttestationCampaignItem[]>('/attestations');
      setCampaigns(list);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load attestation campaigns');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (canManage) {
      apiFetch<TenantUser[]>('/users')
        .then((u) => {
          const active = u.filter((x) => x.isActive);
          setUsers(active);
          setSelectedUserIds(active.map((x) => x.id));
        })
        .catch(() => undefined);
    }
  }, [canManage]);

  function toggleRecipient(id: string) {
    setSelectedUserIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      await apiFetch('/attestations', {
        method: 'POST',
        body: {
          title,
          type,
          periodLabel,
          statement,
          dueDate: dueDate || null,
          recipientIds: selectedUserIds,
          status: 'ACTIVE',
        },
      });
      setCreateOpen(false);
      setTitle('');
      setDueDate('');
      await load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to launch campaign');
    } finally {
      setSaving(false);
    }
  }

  async function onSign(e: FormEvent) {
    e.preventDefault();
    if (!signTarget) return;
    setFormError(null);
    setSaving(true);
    try {
      await apiFetch(`/attestations/${signTarget.id}/respond`, {
        method: 'POST',
        body: { decision, responseNotes: responseNotes || undefined },
      });
      setSignTarget(null);
      setResponseNotes('');
      setDecision('ATTESTED');
      await load();
    } catch (err) {
      if (err instanceof ApiError && err.fieldErrors.length > 0) {
        setFormError(err.fieldErrors.map((f) => f.message).join(' '));
      } else {
        setFormError(err instanceof ApiError ? err.message : 'Unable to submit attestation');
      }
    } finally {
      setSaving(false);
    }
  }

  async function closeCampaign(id: string) {
    setError(null);
    try {
      await apiFetch(`/attestations/${id}/status`, { method: 'PATCH', body: { status: 'CLOSED' } });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to close campaign');
    }
  }

  return (
    <AppShell
      title="Attestations & SOX 302 Sub-Certifications"
      subtitle="Bottom-up executive & control-owner certifications sealed with SHA-256 digital signature digests"
      actions={
        canManage ? (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setFormError(null);
              setCreateOpen(true);
            }}
          >
            + Launch Campaign
          </button>
        ) : null
      }
    >
      {error ? <div className="alert alert-error">{error}</div> : null}

      <StatStrip
        items={[
          { label: 'Active Campaigns', value: campaigns.filter((c) => c.status === 'ACTIVE').length, sub: `${campaigns.length} total` },
          {
            label: 'Total Sign-Offs',
            value: campaigns.reduce((acc, c) => acc + c.stats.completed, 0),
            sub: 'Cryptographically signed',
          },
          {
            label: 'Pending Responses',
            value: campaigns.reduce((acc, c) => acc + c.stats.pending, 0),
            sub: 'Awaiting certification',
          },
          {
            label: 'Disclosed Exceptions',
            value: campaigns.reduce((acc, c) => acc + c.stats.exceptions, 0),
            sub: 'Qualified / declined',
          },
        ]}
      />

      {loading ? (
        <div className="card">Loading campaigns…</div>
      ) : campaigns.length === 0 ? (
        <div className="card empty-state">
          No attestation campaigns launched yet. Launch a SOX 302 sub-certification or control owner attestation campaign.
        </div>
      ) : (
        <div className="stack">
          {campaigns.map((c) => (
            <div key={c.id} className="card">
              <div className="row-between toolbar">
                <div>
                  <span className="badge badge-blue mono">{c.refId}</span>{' '}
                  <strong>{c.title}</strong>{' '}
                  <span className="badge badge-neutral">{humanize(c.type)}</span>{' '}
                  <span className="mono muted">{c.periodLabel}</span>
                </div>
                <div className="row">
                  {c.status === 'ACTIVE' && c.myItem?.decision === 'PENDING' ? (
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() => {
                        setFormError(null);
                        setDecision('ATTESTED');
                        setResponseNotes('');
                        setSignTarget(c);
                      }}
                    >
                      Sign My Attestation
                    </button>
                  ) : null}
                  {canManage && c.status === 'ACTIVE' ? (
                    <button type="button" className="btn btn-sm" onClick={() => void closeCampaign(c.id)}>
                      Close Campaign
                    </button>
                  ) : null}
                </div>
              </div>

              <p className="muted">{c.statement}</p>

              <div className="toolbar">
                <div className="row-between">
                  <span className="muted">
                    Completion: {c.stats.completed}/{c.stats.total} ({c.stats.completionPct}%)
                    {c.stats.exceptions > 0 ? ` · ${c.stats.exceptions} exception(s)/declined` : ''}
                  </span>
                  <span className={`badge ${c.status === 'ACTIVE' ? 'badge-low' : 'badge-neutral'}`}>
                    {humanize(c.status)}
                  </span>
                </div>
                <progress className="progress-bar" value={c.stats.completionPct} max={100} />
              </div>

              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Recipient</th>
                      <th>Role</th>
                      <th>Decision</th>
                      <th>Signed At</th>
                      <th>Signature Digest</th>
                    </tr>
                  </thead>
                  <tbody>
                    {c.items.map((item) => (
                      <tr key={item.id}>
                        <td>
                          <strong>{item.recipient.name}</strong>
                          {item.responseNotes ? <div className="muted">{item.responseNotes}</div> : null}
                        </td>
                        <td>{humanize(item.recipient.role)}</td>
                        <td>
                          <span
                            className={`badge ${
                              item.decision === 'ATTESTED'
                                ? 'badge-low'
                                : item.decision === 'PENDING'
                                  ? 'badge-neutral'
                                  : 'badge-critical'
                            }`}
                          >
                            {humanize(item.decision)}
                          </span>
                        </td>
                        <td className="mono">{item.signedAt ? new Date(item.signedAt).toLocaleString() : '—'}</td>
                        <td className="mono" title={item.signatureHash ?? undefined}>
                          {item.signatureHash ? `${item.signatureHash.slice(0, 14)}…` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal title="Launch Attestation Campaign" open={createOpen} onClose={() => setCreateOpen(false)}>
        {formError ? <div className="alert alert-error">{formError}</div> : null}
        <form onSubmit={onCreate}>
          <div className="field">
            <label htmlFor="a-title">Campaign title</label>
            <input
              id="a-title"
              className="input"
              required
              placeholder="Q4 2026 SOX 302 Sub-Certification"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="a-type">Campaign type</label>
              <select
                id="a-type"
                className="select"
                value={type}
                onChange={(e) => setType(e.target.value as AttestationType)}
              >
                {ATTESTATION_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {humanize(t)}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="a-period">Period</label>
              <input
                id="a-period"
                className="input"
                required
                value={periodLabel}
                onChange={(e) => setPeriodLabel(e.target.value)}
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="a-due">Due date</label>
            <input id="a-due" type="date" className="input" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="a-stmt">Certification statement</label>
            <textarea
              id="a-stmt"
              className="textarea"
              required
              value={statement}
              onChange={(e) => setStatement(e.target.value)}
            />
          </div>
          <div className="field">
            <label>Recipients ({selectedUserIds.length} selected)</label>
            <div className="stack">
              {users.map((u) => (
                <label key={u.id} className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={selectedUserIds.includes(u.id)}
                    onChange={() => toggleRecipient(u.id)}
                  />
                  {u.name} ({humanize(u.role)})
                </label>
              ))}
            </div>
          </div>
          <div className="row">
            <button type="submit" className="btn btn-primary" disabled={saving || selectedUserIds.length === 0}>
              {saving ? 'Launching…' : 'Launch Campaign'}
            </button>
            <button type="button" className="btn" onClick={() => setCreateOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      </Modal>

      <Modal title={`Sign Attestation — ${signTarget?.refId ?? ''}`} open={Boolean(signTarget)} onClose={() => setSignTarget(null)}>
        {formError ? <div className="alert alert-error">{formError}</div> : null}
        <p>{signTarget?.statement}</p>
        <form onSubmit={onSign}>
          <div className="field">
            <label htmlFor="s-dec">Certification decision</label>
            <select
              id="s-dec"
              className="select"
              value={decision}
              onChange={(e) => setDecision(e.target.value as 'ATTESTED' | 'ATTESTED_WITH_EXCEPTIONS' | 'DECLINED')}
            >
              <option value="ATTESTED">Attest (Fully Compliant)</option>
              <option value="ATTESTED_WITH_EXCEPTIONS">Attest with Exceptions</option>
              <option value="DECLINED">Decline to Certify</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="s-notes">Disclosure / notes (required if exceptions or declined)</label>
            <textarea
              id="s-notes"
              className="textarea"
              value={responseNotes}
              onChange={(e) => setResponseNotes(e.target.value)}
            />
          </div>
          <div className="row">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Signing…' : 'Submit Cryptographically Signed Attestation'}
            </button>
            <button type="button" className="btn" onClick={() => setSignTarget(null)}>
              Cancel
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
