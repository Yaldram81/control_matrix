'use client';

import { useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { ApiError, apiFetch, type AuditEventItem, type Paginated } from '@/lib/api';

interface VerifyResult {
  valid: boolean;
  checked: number;
  brokenAtSeq: number | null;
}

export default function AuditPage() {
  const [events, setEvents] = useState<AuditEventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [verify, setVerify] = useState<VerifyResult | null>(null);
  const [verifying, setVerifying] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<Paginated<AuditEventItem>>('/audit-events?pageSize=50');
      setEvents(res.items);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load audit trail');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function runVerify() {
    setVerifying(true);
    setError(null);
    try {
      const res = await apiFetch<VerifyResult>('/audit-events/verify');
      setVerify(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Verification failed');
    } finally {
      setVerifying(false);
    }
  }

  return (
    <AppShell
      title="Immutable Audit Trail"
      actions={
        <>
          <a href="/api/rcm/export?scope=audit" className="btn">
            Export CSV
          </a>
          <button type="button" className="btn btn-primary" disabled={verifying} onClick={() => void runVerify()}>
            {verifying ? 'Verifying…' : 'Verify Hash Chain'}
          </button>
        </>
      }
    >
      {error ? <div className="alert alert-error">{error}</div> : null}

      {verify ? (
        <div className={`alert ${verify.valid ? 'alert-success' : 'alert-error'}`}>
          {verify.valid
            ? `Hash chain intact — verified ${verify.checked} event(s) with zero tampering detected.`
            : `Integrity failure at sequence #${verify.brokenAtSeq} after checking ${verify.checked} event(s).`}
        </div>
      ) : null}

      <div className="card">
        <div className="table-wrap">
          {loading ? (
            <div className="empty-state">Loading audit events…</div>
          ) : events.length === 0 ? (
            <div className="empty-state">No audit events recorded yet.</div>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Seq</th>
                  <th>Timestamp</th>
                  <th>Actor</th>
                  <th>Action</th>
                  <th>Entity</th>
                  <th>SHA-256 Hash</th>
                </tr>
              </thead>
              <tbody>
                {events.map((ev) => (
                  <tr key={ev.id}>
                    <td className="mono">#{ev.seq}</td>
                    <td className="mono">{new Date(ev.createdAt).toLocaleString()}</td>
                    <td>{ev.actorName ?? 'System'}</td>
                    <td className="mono">{ev.action}</td>
                    <td>{ev.entityType}</td>
                    <td className="mono" title={ev.hash}>
                      {ev.hash.slice(0, 14)}…
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </AppShell>
  );
}
