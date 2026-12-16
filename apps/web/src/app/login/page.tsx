'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { AuthShowcase } from '@/components/AuthShowcase';
import { ApiError, apiFetch, type UserProfile } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

const DEMO_PERSONAS = [
  { role: 'CAE / Platform Admin', email: 'admin@acmeglobal.demo' },
  { role: 'Senior Internal Auditor', email: 'auditor@acmeglobal.demo' },
  { role: 'Business Control Owner', email: 'owner@acmeglobal.demo' },
  { role: 'External Auditor (Big4)', email: 'external@big4.demo' },
];

export default function LoginPage() {
  const router = useRouter();
  const { setUser } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const profile = await apiFetch<UserProfile>('/auth/login', {
        method: 'POST',
        body: { email, password },
      });
      setUser(profile);
      router.replace(profile.role === 'EXTERNAL_AUDITOR' ? '/portal' : '/');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-split">
      <AuthShowcase />

      <div className="auth-form-pane">
        <div className="auth-card">
          <h1 className="auth-title">Sign in to workspace</h1>
          <p className="auth-sub">Enter your enterprise credentials to access ControlMatrix</p>

          {error ? <div className="alert alert-error">{error}</div> : null}

          <form onSubmit={onSubmit}>
            <div className="field">
              <label htmlFor="email">Work email</label>
              <input
                id="email"
                className="input"
                type="email"
                required
                placeholder="name@company.com"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="password">Password</label>
              <div className="input-with-btn">
                <input
                  id="password"
                  className="input"
                  type={showPw ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setShowPw((s) => !s)}
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                >
                  {showPw ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>

            <button type="submit" className="btn btn-primary w-full" disabled={submitting}>
              {submitting ? 'Authenticating…' : 'Sign in to ControlMatrix'}
            </button>
          </form>

          <div className="demo-persona-box">
            <div className="kpi-label">Local Demo Personas (click to fill email)</div>
            <div className="demo-persona-grid">
              {DEMO_PERSONAS.map((p) => (
                <button
                  key={p.email}
                  type="button"
                  className="persona-chip"
                  onClick={() => setEmail(p.email)}
                >
                  <div className="persona-role">{p.role}</div>
                  <div className="persona-mail">{p.email}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="auth-footer">
            Provisioning a new organisation? <Link href="/register">Create enterprise workspace</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
