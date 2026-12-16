'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { humanize, ROLES, type Role } from '@controlmatrix/shared';
import { AppShell } from '@/components/AppShell';
import { Modal } from '@/components/Modal';
import { StatStrip } from '@/components/ui';
import { ApiError, apiFetch, maskEmail, type TenantUser } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

export default function UsersPage() {
  const { user: currentUser, can } = useAuth();
  const canManage = can('user:manage');

  const [users, setUsers] = useState<TenantUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('CONTROL_OWNER');
  const [password, setPassword] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await apiFetch<TenantUser[]>('/users');
      setUsers(list);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load users');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      await apiFetch('/users', { method: 'POST', body: { name, email, role, password } });
      setModalOpen(false);
      setName('');
      setEmail('');
      setPassword('');
      setRole('CONTROL_OWNER');
      await load();
    } catch (err) {
      if (err instanceof ApiError && err.fieldErrors.length > 0) {
        setFormError(err.fieldErrors.map((f) => f.message).join(' '));
      } else {
        setFormError(err instanceof ApiError ? err.message : 'Unable to create user');
      }
    } finally {
      setSaving(false);
    }
  }

  async function updateUser(id: string, patch: { role?: Role; isActive?: boolean }) {
    setError(null);
    try {
      await apiFetch(`/users/${id}`, { method: 'PATCH', body: patch });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to update user');
    }
  }

  return (
    <AppShell
      title="Users & Role-Based Access Control (RBAC)"
      subtitle="Least-privilege role assignments, PII-masked directory, and instant session revocation on role/status change"
      actions={
        canManage ? (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setFormError(null);
              setModalOpen(true);
            }}
          >
            + Add User
          </button>
        ) : null
      }
    >
      {error ? <div className="alert alert-error">{error}</div> : null}

      <StatStrip
        items={[
          { label: 'Total Accounts', value: users.length, sub: `${users.filter((u) => u.isActive).length} active` },
          { label: 'Administrators', value: users.filter((u) => u.role === 'ADMIN').length, sub: 'Full tenant control' },
          { label: 'Internal Auditors', value: users.filter((u) => u.role === 'AUDITOR').length, sub: 'Testing & audit' },
          { label: 'External Guests', value: users.filter((u) => u.role === 'EXTERNAL_AUDITOR').length, sub: 'Portal-only scope' },
        ]}
      />

      <div className="card">
        <div className="table-wrap">
          {loading ? (
            <div className="empty-state">Loading users…</div>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email (masked)</th>
                  <th>Role</th>
                  <th>Status</th>
                  {canManage ? <th>Actions</th> : null}
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const isSelf = u.id === currentUser?.id;
                  return (
                    <tr key={u.id}>
                      <td>
                        <strong>{u.name}</strong> {isSelf ? <span className="badge badge-blue">You</span> : null}
                      </td>
                      <td className="mono">{maskEmail(u.email)}</td>
                      <td>
                        {canManage && !isSelf ? (
                          <select
                            className="select"
                            aria-label={`Role for ${u.name}`}
                            value={u.role}
                            onChange={(e) => void updateUser(u.id, { role: e.target.value as Role })}
                          >
                            {ROLES.map((r) => (
                              <option key={r} value={r}>
                                {humanize(r)}
                              </option>
                            ))}
                          </select>
                        ) : (
                          humanize(u.role)
                        )}
                      </td>
                      <td>
                        <span className={`badge ${u.isActive ? 'badge-low' : 'badge-neutral'}`}>
                          {u.isActive ? 'Active' : 'Deactivated'}
                        </span>
                      </td>
                      {canManage ? (
                        <td>
                          {!isSelf ? (
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => void updateUser(u.id, { isActive: !u.isActive })}
                            >
                              {u.isActive ? 'Deactivate' : 'Reactivate'}
                            </button>
                          ) : (
                            <span className="muted">—</span>
                          )}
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

      <Modal title="Add Organisation User" open={modalOpen} onClose={() => setModalOpen(false)}>
        {formError ? <div className="alert alert-error">{formError}</div> : null}
        <form onSubmit={onCreate}>
          <div className="field">
            <label htmlFor="u-name">Full name</label>
            <input
              id="u-name"
              className="input"
              required
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="u-email">Work email</label>
            <input
              id="u-email"
              className="input"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="u-role">Role</label>
            <select
              id="u-role"
              className="select"
              value={role}
              onChange={(e) => setRole(e.target.value as Role)}
            >
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {humanize(r)}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="u-pw">Initial password (12+ characters)</label>
            <input
              id="u-pw"
              className="input"
              type="password"
              required
              minLength={12}
              maxLength={128}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <div className="row">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Creating…' : 'Create user'}
            </button>
            <button type="button" className="btn" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
