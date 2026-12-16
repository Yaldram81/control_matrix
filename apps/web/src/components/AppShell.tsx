'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { humanize, type Permission } from '@controlmatrix/shared';
import { maskEmail } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

interface NavItem {
  href: string;
  label: string;
  permission?: Permission;
}

const NAV_ITEMS: NavItem[] = [
  { href: '/', label: 'Dashboard' },
  { href: '/org', label: 'Org & Processes', permission: 'org:read' },
  { href: '/risks', label: 'Risk Register', permission: 'risk:read' },
  { href: '/controls', label: 'Control Library', permission: 'control:read' },
  { href: '/ccm', label: 'Continuous Monitoring', permission: 'ccm:read' },
  { href: '/kris', label: 'Key Risk Indicators', permission: 'risk:read' },
  { href: '/tests', label: 'Control Testing', permission: 'test:read' },
  { href: '/issues', label: 'Issues & Remediation', permission: 'issue:read' },
  { href: '/attestations', label: 'Attestations (302)', permission: 'attestation:read' },
  { href: '/engagements', label: 'Internal Audit', permission: 'engagement:read' },
  { href: '/policies', label: 'Policies & Waivers', permission: 'policy:read' },
  { href: '/vendors', label: 'Vendor Risk (TPRM)', permission: 'vendor:read' },
  { href: '/regchange', label: 'Regulatory Changes', permission: 'regchange:read' },
  { href: '/evidence', label: 'Evidence Vault & PBC', permission: 'evidence:read' },
  { href: '/frameworks', label: 'Frameworks', permission: 'framework:read' },
  { href: '/portal', label: 'Auditor Portal', permission: 'portal:read' },
  { href: '/ai', label: 'GRC AI Assistant', permission: 'ai:use' },
  { href: '/audit', label: 'Audit Trail', permission: 'audit:read' },
  { href: '/users', label: 'Users & Roles', permission: 'user:read' },
];

export function AppShell({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
  const { user, loading, can, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login');
    }
  }, [loading, user, router]);

  if (loading || !user) {
    return (
      <div className="auth-wrap">
        <div className="card">Loading workspace…</div>
      </div>
    );
  }

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-title">ControlMatrix</div>
          <div className="brand-sub">{user.tenant.name}</div>
        </div>

        <nav className="nav" aria-label="Main navigation">
          {NAV_ITEMS.filter((item) => !item.permission || can(item.permission)).map((item) => {
            const active = pathname === item.href;
            return (
              <Link key={item.href} href={item.href} className={`nav-link${active ? ' nav-link-active' : ''}`}>
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="user-meta">
            <div className="user-name">{user.name}</div>
            <div className="user-email">{maskEmail(user.email)}</div>
            <div className="user-email">{humanize(user.role)}</div>
          </div>
          <button type="button" className="btn btn-ghost-dark" onClick={() => void logout()}>
            Sign out
          </button>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div>
            <h1 className="topbar-title">{title}</h1>
            <div className="topbar-org">{user.tenant.name}</div>
          </div>
          {actions ? <div className="row">{actions}</div> : null}
        </header>
        <main className="content">{children}</main>
      </div>
    </div>
  );
}
