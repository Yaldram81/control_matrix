'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { humanize, POLICY_STATUSES, type PolicyStatus } from '@controlmatrix/shared';
import { AppShell } from '@/components/AppShell';
import { Modal } from '@/components/Modal';
import { SegmentedTabs, StatStrip, useToast } from '@/components/ui';
import { ApiError, apiFetch, type PolicyItem, type WaiverItem } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

export default function PoliciesPage() {
  const { user, can } = useAuth();
  const { notify } = useToast();
  const canWrite = can('policy:write');

  const [tab, setTab] = useState<'policies' | 'waivers'>('policies');
  const [policies, setPolicies] = useState<PolicyItem[]>([]);
  const [waivers, setWaivers] = useState<WaiverItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [polOpen, setPolOpen] = useState(false);
  const [polTitle, setPolTitle] = useState('');
  const [polCat, setPolCat] = useState('Information Security');
  const [polSummary, setPolSummary] = useState('');
  const [polContent, setPolContent] = useState('');

  const [waivOpen, setWaivOpen] = useState(false);
  const [waivPolicyId, setWaivPolicyId] = useState('');
  const [waivTitle, setWaivTitle] = useState('');
  const [waivJust, setWaivJust] = useState('');
  const [waivComp, setWaivComp] = useState('');
  const [waivExp, setWaivExp] = useState('2027-03-31');

  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [p, w] = await Promise.all([
        apiFetch<PolicyItem[]>('/policies'),
        apiFetch<WaiverItem[]>('/policies/waivers'),
      ]);
      setPolicies(p);
      setWaivers(w);
      if (p[0] && !waivPolicyId) setWaivPolicyId(p[0].id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load policies');
    } finally {
      setLoading(false);
    }
  }, [waivPolicyId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function onCreatePolicy(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      await apiFetch('/policies', {
        method: 'POST',
        body: { title: polTitle, category: polCat, summary: polSummary || undefined, content: polContent },
      });
      setPolOpen(false);
      setPolTitle('');
      setPolSummary('');
      setPolContent('');
      await load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to create policy');
    } finally {
      setSaving(false);
    }
  }

  async function updatePolicyStatus(id: string, status: PolicyStatus) {
    setError(null);
    try {
      await apiFetch(`/policies/${id}`, { method: 'PATCH', body: { status } });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to update policy');
    }
  }

  async function onRequestWaiver(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      await apiFetch('/policies/waivers', {
        method: 'POST',
        body: {
          policyId: waivPolicyId,
          title: waivTitle,
          justification: waivJust,
          compensatingControls: waivComp,
          expiresAt: waivExp,
        },
      });
      setWaivOpen(false);
      setWaivTitle('');
      setWaivJust('');
      setWaivComp('');
      await load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to submit waiver request');
    } finally {
      setSaving(false);
    }
  }

  async function decideWaiver(id: string, status: 'APPROVED' | 'REJECTED') {
    setError(null);
    try {
      await apiFetch(`/policies/waivers/${id}/decide`, { method: 'POST', body: { status } });
      notify(`Waiver ${status.toLowerCase()}`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to decide waiver');
    }
  }

  const pendingWaivers = waivers.filter((w) => w.status === 'PENDING').length;
  const publishedCount = policies.filter((p) => p.status === 'PUBLISHED').length;

  return (
    <AppShell
      title="Policy Management & Exception Waivers"
      subtitle="Versioned corporate policy lifecycle, control enforcement links, and SoD-governed exception waivers"
      actions={
        <>
          <button
            type="button"
            className="btn"
            disabled={policies.length === 0}
            onClick={() => {
              setFormError(null);
              if (!waivPolicyId && policies[0]) setWaivPolicyId(policies[0].id);
              setWaivOpen(true);
            }}
          >
            + Request Waiver
          </button>
          {canWrite ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setFormError(null);
                setPolOpen(true);
              }}
            >
              + New Policy
            </button>
          ) : null}
        </>
      }
    >
      {error ? <div className="alert alert-error">{error}</div> : null}

      <StatStrip
        items={[
          { label: 'Total Policies', value: policies.length, sub: `${publishedCount} published` },
          { label: 'Pending Waivers', value: pendingWaivers, sub: 'Awaiting SoD decision' },
          { label: 'Approved Waivers', value: waivers.filter((w) => w.status === 'APPROVED').length, sub: 'Time-bounded' },
        ]}
      />

      <SegmentedTabs<'policies' | 'waivers'>
        active={tab}
        onChange={setTab}
        tabs={[
          { id: 'policies', label: 'Governance Policies', count: policies.length },
          { id: 'waivers', label: 'Waivers & Exceptions', count: pendingWaivers },
        ]}
      />

      {tab === 'policies' ? (
        <div className="card">
          <div className="table-wrap">
            {loading ? (
              <div className="empty-state">Loading policies…</div>
            ) : policies.length === 0 ? (
              <div className="empty-state">No corporate policies drafted yet.</div>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Ref</th>
                    <th>Policy</th>
                    <th>Category</th>
                    <th>Version</th>
                    <th>Mapped Controls</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {policies.map((p) => (
                    <tr key={p.id}>
                      <td className="mono">{p.refId}</td>
                      <td>
                        <strong>{p.title}</strong>
                        {p.summary ? <div className="muted">{p.summary}</div> : null}
                      </td>
                      <td>{p.category}</td>
                      <td className="mono">v{p.version}</td>
                      <td className="muted">
                        {p.controls.length === 0
                          ? 'None'
                          : p.controls.map((c) => c.refId).join(', ')}
                      </td>
                      <td>
                        {canWrite ? (
                          <select
                            className="select"
                            aria-label={`Status for ${p.refId}`}
                            value={p.status}
                            onChange={(e) => void updatePolicyStatus(p.id, e.target.value as PolicyStatus)}
                          >
                            {POLICY_STATUSES.map((s) => (
                              <option key={s} value={s}>
                                {humanize(s)}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className={`badge ${p.status === 'PUBLISHED' ? 'badge-low' : 'badge-neutral'}`}>
                            {humanize(p.status)}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      ) : (
        <div className="card">
          <div className="table-wrap">
            {waivers.length === 0 ? (
              <div className="empty-state">No policy exception waivers requested.</div>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Ref</th>
                    <th>Waiver &amp; Compensating Controls</th>
                    <th>Policy</th>
                    <th>Expires</th>
                    <th>Status</th>
                    {canWrite ? <th>Decision</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {waivers.map((w) => (
                    <tr key={w.id}>
                      <td className="mono">{w.refId}</td>
                      <td>
                        <strong>{w.title}</strong>
                        <div className="muted">Requester: {w.requester.name}</div>
                        <div className="muted">Compensating: {w.compensatingControls}</div>
                      </td>
                      <td className="mono">{w.policy.refId}</td>
                      <td className="mono">{w.expiresAt.slice(0, 10)}</td>
                      <td>
                        <span
                          className={`badge ${
                            w.status === 'APPROVED'
                              ? 'badge-low'
                              : w.status === 'REJECTED'
                                ? 'badge-critical'
                                : 'badge-medium'
                          }`}
                        >
                          {humanize(w.status)}
                        </span>
                      </td>
                      {canWrite ? (
                        <td>
                          {w.status === 'PENDING' ? (
                            w.requesterId === user?.id ? (
                              <span className="muted">SoD: needs other approver</span>
                            ) : (
                              <div className="row">
                                <button
                                  type="button"
                                  className="btn btn-sm btn-primary"
                                  onClick={() => void decideWaiver(w.id, 'APPROVED')}
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-sm btn-danger"
                                  onClick={() => void decideWaiver(w.id, 'REJECTED')}
                                >
                                  Reject
                                </button>
                              </div>
                            )
                          ) : (
                            <span className="muted">{w.approver?.name ?? '—'}</span>
                          )}
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      <Modal title="Draft Corporate Policy" open={polOpen} onClose={() => setPolOpen(false)}>
        {formError ? <div className="alert alert-error">{formError}</div> : null}
        <form onSubmit={onCreatePolicy}>
          <div className="field">
            <label htmlFor="pol-t">Policy title</label>
            <input id="pol-t" className="input" required value={polTitle} onChange={(e) => setPolTitle(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="pol-c">Category</label>
            <input id="pol-c" className="input" required value={polCat} onChange={(e) => setPolCat(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="pol-s">Executive summary</label>
            <input id="pol-s" className="input" value={polSummary} onChange={(e) => setPolSummary(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="pol-b">Policy statement &amp; requirements</label>
            <textarea id="pol-b" className="textarea" rows={6} required value={polContent} onChange={(e) => setPolContent(e.target.value)} />
          </div>
          <div className="row">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving…' : 'Create Policy'}
            </button>
            <button type="button" className="btn" onClick={() => setPolOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      </Modal>

      <Modal title="Request Policy Exception / Waiver" open={waivOpen} onClose={() => setWaivOpen(false)}>
        {formError ? <div className="alert alert-error">{formError}</div> : null}
        <form onSubmit={onRequestWaiver}>
          <div className="field">
            <label htmlFor="w-pol">Policy</label>
            <select id="w-pol" className="select" value={waivPolicyId} onChange={(e) => setWaivPolicyId(e.target.value)}>
              {policies.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.refId} — {p.title}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="w-t">Exception title</label>
            <input id="w-t" className="input" required value={waivTitle} onChange={(e) => setWaivTitle(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="w-j">Business justification</label>
            <textarea id="w-j" className="textarea" required value={waivJust} onChange={(e) => setWaivJust(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="w-c">Compensating controls</label>
            <textarea id="w-c" className="textarea" required value={waivComp} onChange={(e) => setWaivComp(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="w-e">Waiver expiry date</label>
            <input id="w-e" type="date" className="input" required value={waivExp} onChange={(e) => setWaivExp(e.target.value)} />
          </div>
          <div className="row">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Submitting…' : 'Submit Waiver Request'}
            </button>
            <button type="button" className="btn" onClick={() => setWaivOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
