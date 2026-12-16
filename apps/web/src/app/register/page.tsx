'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState, type FormEvent } from 'react';
import { AuthShowcase } from '@/components/AuthShowcase';
import { ApiError, apiFetch, type UserProfile } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

function estimateStrength(pw: string): number {
  if (!pw) return 0;
  let score = 0;
  if (pw.length >= 12) score += 1;
  if (pw.length >= 18) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/[0-9]/.test(pw) || /[^A-Za-z0-9]/.test(pw)) score += 1;
  return Math.min(4, Math.max(1, score));
}

export default function RegisterPage() {
  const router = useRouter();
  const { setUser } = useAuth();
  const [organizationName, setOrganizationName] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const strength = useMemo(() => estimateStrength(password), [password]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const profile = await apiFetch<UserProfile>('/auth/register', {
        method: 'POST',
        body: { organizationName, name, email, password },
      });
      setUser(profile);
      router.replace('/');
    } catch (err) {
      if (err instanceof ApiError && err.fieldErrors.length > 0) {
        setError(err.fieldErrors.map((f) => f.message).join(' '));
      } else {
        setError(err instanceof ApiError ? err.message : 'Unable to create workspace');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-split">
      <AuthShowcase />

      <div className="auth-form-pane">
        <div className="auth-card">
          <h1 className="auth-title">Provision tenant workspace</h1>
          <p className="auth-sub">Create an isolated GRC tenant and primary administrator</p>

          {error ? <div className="alert alert-error">{error}</div> : null}

          <form onSubmit={onSubmit}>
            <div className="field">
              <label htmlFor="org">Organisation / legal entity name</label>
              <input
                id="org"
                className="input"
                required
                maxLength={120}
                placeholder="Acme Global Financial"
                value={organizationName}
                onChange={(e) => setOrganizationName(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="name">Administrator full name</label>
              <input
                id="name"
                className="input"
                required
                maxLength={120}
                placeholder="Elena Vance"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="email">Work email</label>
              <input
                id="email"
                className="input"
                type="email"
                required
                placeholder="elena.vance@company.com"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="password">Master passphrase (12+ characters)</label>
              <div className="input-with-btn">
                <input
                  id="password"
                  className="input"
                  type={showPw ? 'text' : 'password'}
                  required
                  minLength={12}
                  maxLength={128}
                  placeholder="four-random-words-or-strong-phrase"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button type="button" className="btn btn-sm" onClick={() => setShowPw((s) => !s)}>
                  {showPw ? 'Hide' : 'Show'}
                </button>
              </div>
              <div className="pw-meter" aria-hidden="true">
                {[1, 2, 3, 4].map((bar) => {
                  const active = strength >= bar;
                  const tone =
                    !active ? '' : strength <= 1 ? ' pw-bar-weak' : strength <= 2 ? ' pw-bar-fair' : ' pw-bar-strong';
                  return <div key={bar} className={`pw-bar${tone}`} />;
                })}
              </div>
            </div>

            <button type="submit" className="btn btn-primary w-full" disabled={submitting}>
              {submitting ? 'Provisioning isolated tenant…' : 'Create Enterprise Workspace'}
            </button>
          </form>

          <div className="auth-footer">
            Already have a workspace? <Link href="/login">Sign in</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
