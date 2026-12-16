'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { humanize, type PbcStatus } from '@controlmatrix/shared';
import { AppShell } from '@/components/AppShell';
import { Modal } from '@/components/Modal';
import { StatStrip } from '@/components/ui';
import {
  ApiError,
  apiFetch,
  apiUpload,
  type ControlItem,
  type EvidenceItem,
  type Paginated,
  type PbcItem,
  type TenantUser,
} from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function EvidencePage() {
  const { can } = useAuth();
  const canWrite = can('evidence:write');

  const [evidences, setEvidences] = useState<EvidenceItem[]>([]);
  const [pbcs, setPbcs] = useState<PbcItem[]>([]);
  const [controls, setControls] = useState<ControlItem[]>([]);
  const [users, setUsers] = useState<TenantUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadControlId, setUploadControlId] = useState('');
  const [uploadPbcId, setUploadPbcId] = useState('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [pbcOpen, setPbcOpen] = useState(false);
  const [pbcTitle, setPbcTitle] = useState('');
  const [pbcDesc, setPbcDesc] = useState('');
  const [pbcControlId, setPbcControlId] = useState('');
  const [pbcAssigneeId, setPbcAssigneeId] = useState('');
  const [pbcDueDate, setPbcDueDate] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [evRes, pbcRes] = await Promise.all([
        apiFetch<Paginated<EvidenceItem>>('/evidence?pageSize=50'),
        apiFetch<Paginated<PbcItem>>('/pbc?pageSize=50'),
      ]);
      setEvidences(evRes.items);
      setPbcs(pbcRes.items);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load evidence vault');
    } finally {
      setLoading(false);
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

  async function onUpload(e: FormEvent) {
    e.preventDefault();
    if (!uploadFile) {
      setFormError('Please select a file (PDF, PNG, JPEG, CSV, or TXT)');
      return;
    }
    setFormError(null);
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('file', uploadFile);
      if (uploadTitle.trim()) fd.append('title', uploadTitle.trim());
      if (uploadControlId) fd.append('controlId', uploadControlId);
      if (uploadPbcId) fd.append('pbcRequestId', uploadPbcId);

      await apiUpload<EvidenceItem>('/evidence', fd);
      setUploadOpen(false);
      setUploadTitle('');
      setUploadControlId('');
      setUploadPbcId('');
      setUploadFile(null);
      await load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Upload failed');
    } finally {
      setSaving(false);
    }
  }

  async function onCreatePbc(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      await apiFetch('/pbc', {
        method: 'POST',
        body: {
          title: pbcTitle,
          description: pbcDesc || undefined,
          controlId: pbcControlId || null,
          assigneeId: pbcAssigneeId || null,
          dueDate: pbcDueDate || null,
        },
      });
      setPbcOpen(false);
      setPbcTitle('');
      setPbcDesc('');
      setPbcDueDate('');
      await load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to create PBC request');
    } finally {
      setSaving(false);
    }
  }

  async function updatePbcStatus(id: string, status: PbcStatus) {
    setError(null);
    try {
      await apiFetch(`/pbc/${id}`, { method: 'PATCH', body: { status } });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to update PBC status');
    }
  }

  return (
    <AppShell
      title="Tamper-Evident Evidence Vault & PBC"
      subtitle="Magic-byte verified, SHA-256 sealed audit artifacts stored outside web root with Provided-By-Client tracking"
      actions={
        canWrite ? (
          <>
            <button
              type="button"
              className="btn"
              onClick={() => {
                setFormError(null);
                setPbcOpen(true);
              }}
            >
              + Request Evidence (PBC)
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setFormError(null);
                setUploadPbcId('');
                setUploadOpen(true);
              }}
            >
              + Upload Evidence
            </button>
          </>
        ) : null
      }
    >
      {error ? <div className="alert alert-error">{error}</div> : null}

      <StatStrip
        items={[
          { label: 'Sealed Artifacts', value: evidences.length, sub: 'SHA-256 verified' },
          { label: 'Open PBC Requests', value: pbcs.filter((p) => p.status === 'OPEN' || p.status === 'REJECTED').length, sub: 'Awaiting upload' },
          { label: 'Submitted PBCs', value: pbcs.filter((p) => p.status === 'SUBMITTED').length, sub: 'Ready for review' },
          { label: 'Accepted PBCs', value: pbcs.filter((p) => p.status === 'ACCEPTED').length, sub: 'Evidence accepted' },
        ]}
      />

      <div className="stack">
        <div className="card">
          <h2 className="card-title">PBC (Provided By Client) Requests</h2>
          <div className="table-wrap">
            {loading ? (
              <div className="empty-state">Loading…</div>
            ) : pbcs.length === 0 ? (
              <div className="empty-state">No evidence requests open.</div>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Ref</th>
                    <th>Request</th>
                    <th>Assignee</th>
                    <th>Due</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pbcs.map((p) => (
                    <tr key={p.id}>
                      <td className="mono">{p.refId}</td>
                      <td>
                        <strong>{p.title}</strong>
                        {p.control ? <div className="muted">Control: {p.control.refId}</div> : null}
                        {p.evidence ? (
                          <div className="muted">
                            Fulfilled by <span className="mono">{p.evidence.refId}</span> ({p.evidence.originalName})
                          </div>
                        ) : null}
                      </td>
                      <td>{p.assignee?.name ?? 'Unassigned'}</td>
                      <td className="mono">{p.dueDate ? p.dueDate.slice(0, 10) : '—'}</td>
                      <td>
                        <span
                          className={`badge ${
                            p.status === 'ACCEPTED'
                              ? 'badge-low'
                              : p.status === 'SUBMITTED'
                                ? 'badge-blue'
                                : p.status === 'REJECTED'
                                  ? 'badge-critical'
                                  : 'badge-neutral'
                          }`}
                        >
                          {humanize(p.status)}
                        </span>
                      </td>
                      <td>
                        <div className="row">
                          {canWrite && (p.status === 'OPEN' || p.status === 'REJECTED') ? (
                            <button
                              type="button"
                              className="btn btn-sm btn-primary"
                              onClick={() => {
                                setFormError(null);
                                setUploadPbcId(p.id);
                                setUploadControlId(p.control?.id ?? '');
                                setUploadTitle(p.title);
                                setUploadOpen(true);
                              }}
                            >
                              Fulfill
                            </button>
                          ) : null}
                          {canWrite && p.status === 'SUBMITTED' ? (
                            <>
                              <button
                                type="button"
                                className="btn btn-sm btn-primary"
                                onClick={() => void updatePbcStatus(p.id, 'ACCEPTED')}
                              >
                                Accept
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm"
                                onClick={() => void updatePbcStatus(p.id, 'REJECTED')}
                              >
                                Reject
                              </button>
                            </>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className="card">
          <h2 className="card-title">Tamper-Evident Evidence Vault</h2>
          <div className="table-wrap">
            {loading ? (
              <div className="empty-state">Loading…</div>
            ) : evidences.length === 0 ? (
              <div className="empty-state">No evidence artifacts uploaded yet.</div>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Ref</th>
                    <th>Title / File</th>
                    <th>Linked To</th>
                    <th>Size</th>
                    <th>SHA-256 Digest</th>
                    <th>Download</th>
                  </tr>
                </thead>
                <tbody>
                  {evidences.map((ev) => (
                    <tr key={ev.id}>
                      <td className="mono">{ev.refId}</td>
                      <td>
                        <strong>{ev.title}</strong>
                        <div className="muted">
                          {ev.originalName} · Uploaded by {ev.uploadedBy.name}
                        </div>
                      </td>
                      <td className="mono">
                        {ev.control?.refId ?? ev.controlTest?.refId ?? ev.issue?.refId ?? 'General'}
                      </td>
                      <td className="mono">{formatBytes(ev.sizeBytes)}</td>
                      <td className="mono" title={ev.sha256}>
                        {ev.sha256.slice(0, 14)}…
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
      </div>

      <Modal title="Upload Evidence to Vault" open={uploadOpen} onClose={() => setUploadOpen(false)}>
        {formError ? <div className="alert alert-error">{formError}</div> : null}
        <p className="muted">
          Allowed types: PDF, PNG, JPEG, CSV, TXT (max 10 MB). Content magic bytes are verified server-side and sealed
          with a SHA-256 digest.
        </p>
        <form onSubmit={onUpload}>
          <div className="field">
            <label htmlFor="ev-file">Evidence file</label>
            <input
              id="ev-file"
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.csv,.txt"
              className="input"
              required
              onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
            />
          </div>
          <div className="field">
            <label htmlFor="ev-title">Title (optional)</label>
            <input
              id="ev-title"
              className="input"
              maxLength={200}
              value={uploadTitle}
              onChange={(e) => setUploadTitle(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="ev-ctrl">Linked control (optional)</label>
            <select
              id="ev-ctrl"
              className="select"
              value={uploadControlId}
              onChange={(e) => setUploadControlId(e.target.value)}
            >
              <option value="">None</option>
              {controls.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.refId} — {c.title}
                </option>
              ))}
            </select>
          </div>
          <div className="row">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Sealing & uploading…' : 'Upload & Seal'}
            </button>
            <button type="button" className="btn" onClick={() => setUploadOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      </Modal>

      <Modal title="New PBC Evidence Request" open={pbcOpen} onClose={() => setPbcOpen(false)}>
        {formError ? <div className="alert alert-error">{formError}</div> : null}
        <form onSubmit={onCreatePbc}>
          <div className="field">
            <label htmlFor="pbc-title">Request title</label>
            <input
              id="pbc-title"
              className="input"
              required
              maxLength={200}
              placeholder="Q4 Quarterly User Access Review Sign-off"
              value={pbcTitle}
              onChange={(e) => setPbcTitle(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="pbc-desc">Instructions / population details</label>
            <textarea id="pbc-desc" className="textarea" value={pbcDesc} onChange={(e) => setPbcDesc(e.target.value)} />
          </div>
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="pbc-ctrl">Control</label>
              <select
                id="pbc-ctrl"
                className="select"
                value={pbcControlId}
                onChange={(e) => setPbcControlId(e.target.value)}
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
              <label htmlFor="pbc-user">Assignee</label>
              <select
                id="pbc-user"
                className="select"
                value={pbcAssigneeId}
                onChange={(e) => setPbcAssigneeId(e.target.value)}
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
            <label htmlFor="pbc-due">Due date</label>
            <input id="pbc-due" type="date" className="input" value={pbcDueDate} onChange={(e) => setPbcDueDate(e.target.value)} />
          </div>
          <div className="row">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Creating…' : 'Create Request'}
            </button>
            <button type="button" className="btn" onClick={() => setPbcOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
