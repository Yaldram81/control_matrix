'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AppShell } from '@/components/AppShell';
import { Modal } from '@/components/Modal';
import { StatStrip } from '@/components/ui';
import { ApiError, apiFetch, type OrgEntityItem, type TenantUser } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

export default function OrgPage() {
  const { can } = useAuth();
  const canWrite = can('org:write');

  const [entities, setEntities] = useState<OrgEntityItem[]>([]);
  const [users, setUsers] = useState<TenantUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [entityModal, setEntityModal] = useState(false);
  const [entCode, setEntCode] = useState('');
  const [entName, setEntName] = useState('');
  const [entRegion, setEntRegion] = useState('');

  const [procModal, setProcModal] = useState(false);
  const [procEntityId, setProcEntityId] = useState('');
  const [procCode, setProcCode] = useState('');
  const [procName, setProcName] = useState('');
  const [procOwnerId, setProcOwnerId] = useState('');
  const [procSox, setProcSox] = useState(true);

  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await apiFetch<OrgEntityItem[]>('/org/entities');
      setEntities(list);
      if (list[0] && !procEntityId) setProcEntityId(list[0].id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load organisation hierarchy');
    } finally {
      setLoading(false);
    }
  }, [procEntityId]);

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

  async function onCreateEntity(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      await apiFetch('/org/entities', {
        method: 'POST',
        body: { code: entCode, name: entName, region: entRegion || undefined },
      });
      setEntityModal(false);
      setEntCode('');
      setEntName('');
      setEntRegion('');
      await load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to create entity');
    } finally {
      setSaving(false);
    }
  }

  async function onCreateProcess(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      await apiFetch('/org/processes', {
        method: 'POST',
        body: {
          entityId: procEntityId,
          code: procCode,
          name: procName,
          ownerId: procOwnerId || null,
          inScopeSox: procSox,
        },
      });
      setProcModal(false);
      setProcCode('');
      setProcName('');
      setProcOwnerId('');
      await load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to create business process');
    } finally {
      setSaving(false);
    }
  }

  async function deleteProcess(id: string) {
    setError(null);
    try {
      await apiFetch(`/org/processes/${id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to delete process');
    }
  }

  const totalProcs = entities.reduce((a, e) => a + e.processes.length, 0);
  const soxProcs = entities.reduce((a, e) => a + e.processes.filter((p) => p.inScopeSox).length, 0);

  return (
    <AppShell
      title="Organisation & Business Process Scope"
      subtitle="Legal entities, geographic regions, and SOX / ICFR in-scope business processes"
      actions={
        canWrite ? (
          <>
            <button
              type="button"
              className="btn"
              onClick={() => {
                setFormError(null);
                setEntityModal(true);
              }}
            >
              + Add Entity
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={entities.length === 0}
              onClick={() => {
                setFormError(null);
                if (!procEntityId && entities[0]) setProcEntityId(entities[0].id);
                setProcModal(true);
              }}
            >
              + Add Business Process
            </button>
          </>
        ) : null
      }
    >
      {error ? <div className="alert alert-error">{error}</div> : null}

      <StatStrip
        items={[
          { label: 'Legal Entities', value: entities.length, sub: 'Business units' },
          { label: 'Business Processes', value: totalProcs, sub: 'Mapped to entities' },
          { label: 'In Scope for SOX', value: soxProcs, sub: 'ICFR materiality scope' },
        ]}
      />

      {loading ? (
        <div className="card">Loading hierarchy…</div>
      ) : entities.length === 0 ? (
        <div className="card empty-state">
          No legal entities or business units defined yet. Add an entity first, then map business processes (e.g.
          Order-to-Cash, Procure-to-Pay, IT Change Management).
        </div>
      ) : (
        <div className="stack">
          {entities.map((ent) => (
            <div key={ent.id} className="card">
              <div className="row-between toolbar">
                <div>
                  <span className="badge badge-blue mono">{ent.code}</span> <strong>{ent.name}</strong>
                  {ent.region ? <span className="muted"> · {ent.region}</span> : null}
                </div>
                <span className="muted">{ent.processes.length} process(es)</span>
              </div>

              {ent.processes.length === 0 ? (
                <div className="muted">No processes assigned to this entity yet.</div>
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Code</th>
                        <th>Process</th>
                        <th>SOX Scope</th>
                        <th>Owner</th>
                        <th>Risks / Controls</th>
                        {canWrite ? <th>Actions</th> : null}
                      </tr>
                    </thead>
                    <tbody>
                      {ent.processes.map((p) => (
                        <tr key={p.id}>
                          <td className="mono">{p.code}</td>
                          <td>
                            <strong>{p.name}</strong>
                          </td>
                          <td>
                            {p.inScopeSox ? (
                              <span className="badge badge-blue">In Scope</span>
                            ) : (
                              <span className="badge badge-neutral">Non-SOX</span>
                            )}
                          </td>
                          <td>{p.owner?.name ?? 'Unassigned'}</td>
                          <td className="muted">
                            {p._count?.risks ?? 0} risk(s) · {p._count?.controls ?? 0} control(s)
                          </td>
                          {canWrite ? (
                            <td>
                              <button type="button" className="btn btn-sm" onClick={() => void deleteProcess(p.id)}>
                                Remove
                              </button>
                            </td>
                          ) : null}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal title="Add Legal Entity / Business Unit" open={entityModal} onClose={() => setEntityModal(false)}>
        {formError ? <div className="alert alert-error">{formError}</div> : null}
        <form onSubmit={onCreateEntity}>
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="ent-code">Entity code</label>
              <input
                id="ent-code"
                className="input"
                required
                maxLength={24}
                placeholder="NA-HQ"
                value={entCode}
                onChange={(e) => setEntCode(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="ent-region">Region</label>
              <input
                id="ent-region"
                className="input"
                maxLength={80}
                placeholder="North America"
                value={entRegion}
                onChange={(e) => setEntRegion(e.target.value)}
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="ent-name">Entity name</label>
            <input
              id="ent-name"
              className="input"
              required
              maxLength={120}
              placeholder="Acme North America Inc."
              value={entName}
              onChange={(e) => setEntName(e.target.value)}
            />
          </div>
          <div className="row">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving…' : 'Create Entity'}
            </button>
            <button type="button" className="btn" onClick={() => setEntityModal(false)}>
              Cancel
            </button>
          </div>
        </form>
      </Modal>

      <Modal title="Add Business Process" open={procModal} onClose={() => setProcModal(false)}>
        {formError ? <div className="alert alert-error">{formError}</div> : null}
        <form onSubmit={onCreateProcess}>
          <div className="field">
            <label htmlFor="p-ent">Entity</label>
            <select
              id="p-ent"
              className="select"
              required
              value={procEntityId}
              onChange={(e) => setProcEntityId(e.target.value)}
            >
              {entities.map((ent) => (
                <option key={ent.id} value={ent.id}>
                  {ent.code} — {ent.name}
                </option>
              ))}
            </select>
          </div>
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="p-code">Process code</label>
              <input
                id="p-code"
                className="input"
                required
                maxLength={24}
                placeholder="P2P"
                value={procCode}
                onChange={(e) => setProcCode(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="p-owner">Process owner</label>
              <select
                id="p-owner"
                className="select"
                value={procOwnerId}
                onChange={(e) => setProcOwnerId(e.target.value)}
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
            <label htmlFor="p-name">Process name</label>
            <input
              id="p-name"
              className="input"
              required
              maxLength={120}
              placeholder="Procure to Pay"
              value={procName}
              onChange={(e) => setProcName(e.target.value)}
            />
          </div>
          <label className="checkbox-row">
            <input type="checkbox" checked={procSox} onChange={(e) => setProcSox(e.target.checked)} />
            In scope for SOX / ICFR
          </label>
          <div className="row">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving…' : 'Create Process'}
            </button>
            <button type="button" className="btn" onClick={() => setProcModal(false)}>
              Cancel
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
