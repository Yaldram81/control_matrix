'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { humanize, type Permission } from '@controlmatrix/shared';
import { maskEmail } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useTheme } from '@/lib/theme-context';
import { CommandPalette } from './CommandPalette';
import {
  IconAi,
  IconAttest,
  IconAudit,
  IconBrand,
  IconCcm,
  IconChain,
  IconChevronLeft,
  IconChevronRight,
  IconControl,
  IconDashboard,
  IconFramework,
  IconIssue,
  IconKri,
  IconLogOut,
  IconMoon,
  IconOrg,
  IconPolicy,
  IconPortal,
  IconReg,
  IconRisk,
  IconSearch,
  IconSun,
  IconTest,
  IconUsers,
  IconVault,
  IconVendor,
} from './Icons';
import { SkeletonDashboard } from './ui';

interface NavItem {
  href: string;
  label: string;
  icon: ReactNode;
  permission?: Permission;
}

interface NavSection {
  group: string;
  items: NavItem[];
}

const NAV_SECTIONS: NavSection[] = [
  {
    group: 'Overview',
    items: [
      { href: '/', label: 'Executive Center', icon: <IconDashboard size={17} /> },
      { href: '/org', label: 'Org & Processes', icon: <IconOrg size={17} />, permission: 'org:read' },
    ],
  },
  {
    group: 'Risk & Controls',
    items: [
      { href: '/risks', label: 'Risk Register', icon: <IconRisk size={17} />, permission: 'risk:read' },
      { href: '/controls', label: 'Control Library & RCM', icon: <IconControl size={17} />, permission: 'control:read' },
      { href: '/kris', label: 'Key Risk Indicators', icon: <IconKri size={17} />, permission: 'risk:read' },
      { href: '/frameworks', label: 'Frameworks (9)', icon: <IconFramework size={17} />, permission: 'framework:read' },
    ],
  },
  {
    group: 'Continuous Assurance',
    items: [
      { href: '/ccm', label: 'Continuous Monitoring', icon: <IconCcm size={17} />, permission: 'ccm:read' },
      { href: '/tests', label: 'Control Testing', icon: <IconTest size={17} />, permission: 'test:read' },
      { href: '/evidence', label: 'Evidence Vault & PBC', icon: <IconVault size={17} />, permission: 'evidence:read' },
    ],
  },
  {
    group: 'Governance & Audit',
    items: [
      { href: '/issues', label: 'Issues & Remediation', icon: <IconIssue size={17} />, permission: 'issue:read' },
      { href: '/engagements', label: 'Internal Audit', icon: <IconAudit size={17} />, permission: 'engagement:read' },
      { href: '/attestations', label: 'Attestations (302)', icon: <IconAttest size={17} />, permission: 'attestation:read' },
      { href: '/policies', label: 'Policies & Waivers', icon: <IconPolicy size={17} />, permission: 'policy:read' },
    ],
  },
  {
    group: 'Ecosystem & AI',
    items: [
      { href: '/vendors', label: 'Vendor Risk (TPRM)', icon: <IconVendor size={17} />, permission: 'vendor:read' },
      { href: '/regchange', label: 'Regulatory Horizon', icon: <IconReg size={17} />, permission: 'regchange:read' },
      { href: '/portal', label: 'Auditor Portal', icon: <IconPortal size={17} />, permission: 'portal:read' },
      { href: '/ai', label: 'GRC AI Copilot', icon: <IconAi size={17} />, permission: 'ai:use' },
    ],
  },
  {
    group: 'Trust & Admin',
    items: [
      { href: '/audit', label: 'Immutable Audit Trail', icon: <IconChain size={17} />, permission: 'audit:read' },
      { href: '/users', label: 'Users & Access', icon: <IconUsers size={17} />, permission: 'user:read' },
    ],
  },
];

function initialsFor(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

export function AppShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const { user, loading, can, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const pathname = usePathname();
  const router = useRouter();

  const [collapsed, setCollapsed] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login');
    }
  }, [loading, user, router]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (loading || !user) {
    return (
      <div className="content">
        <SkeletonDashboard />
      </div>
    );
  }

  const activeSection =
    NAV_SECTIONS.find((sec) => sec.items.some((i) => i.href === pathname))?.group ?? 'Workspace';

  return (
    <div className="shell">
      <aside className={`sidebar${collapsed ? ' sidebar-collapsed' : ''}`}>
        <div className="brand">
          <div className="brand-lockup">
            <div className="brand-mark">
              <IconBrand size={19} />
            </div>
            {!collapsed ? (
              <div className="brand-text">
                <div className="brand-title">ControlMatrix</div>
                <div className="brand-sub" title={user.tenant.name}>
                  {user.tenant.name}
                </div>
              </div>
            ) : null}
          </div>
          <button
            type="button"
            className="rail-toggle"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <IconChevronRight size={14} /> : <IconChevronLeft size={14} />}
          </button>
        </div>

        <nav className="nav-scroll" aria-label="Primary GRC navigation">
          {NAV_SECTIONS.map((sec) => {
            const visible = sec.items.filter((item) => !item.permission || can(item.permission));
            if (visible.length === 0) return null;
            return (
              <div key={sec.group} className="nav-group">
                {!collapsed ? <div className="nav-group-label">{sec.group}</div> : null}
                <div className="nav-list">
                  {visible.map((item) => {
                    const active = pathname === item.href;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        title={collapsed ? item.label : undefined}
                        className={`nav-link${active ? ' nav-link-active' : ''}`}
                      >
                        {item.icon}
                        {!collapsed ? <span className="nav-link-label">{item.label}</span> : null}
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="user-card">
            <div className="avatar" title={user.name}>
              {initialsFor(user.name)}
            </div>
            {!collapsed ? (
              <div className="user-meta">
                <div className="user-name">{user.name}</div>
                <div className="user-email">
                  {humanize(user.role)} · {maskEmail(user.email)}
                </div>
              </div>
            ) : null}
          </div>
          <button
            type="button"
            className="btn btn-ghost-dark btn-sm"
            onClick={() => void logout()}
            title="Sign out"
          >
            <IconLogOut size={14} />
            {!collapsed ? <span>Sign out</span> : null}
          </button>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="topbar-left">
            <div className="breadcrumbs">
              <span>{user.tenant.name}</span>
              <span className="breadcrumb-sep">/</span>
              <span>{activeSection}</span>
            </div>
            <h1 className="topbar-title">{title}</h1>
            {subtitle ? <div className="muted">{subtitle}</div> : null}
          </div>

          <div className="topbar-right">
            <button
              type="button"
              className="cmd-trigger"
              onClick={() => setCmdOpen(true)}
              aria-label="Open command palette"
            >
              <IconSearch size={14} />
              <span>Jump or search…</span>
              <span className="kbd">Ctrl K</span>
            </button>

            <div className="trust-pill" title="PostgreSQL Row-Level Security & SHA-256 Hash-Chained Audit Log Active">
              <span className="pulse-dot" />
              <span>RLS · SHA-256 Verified</span>
            </div>

            <button
              type="button"
              className="icon-btn"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            >
              {theme === 'dark' ? <IconSun size={16} /> : <IconMoon size={16} />}
            </button>
          </div>
        </header>

        <main className="content">
          {actions ? (
            <div className="page-actions-bar">
              <div className="muted">
                Signed in as <strong>{humanize(user.role)}</strong>
              </div>
              <div className="row">{actions}</div>
            </div>
          ) : null}
          {children}
        </main>
      </div>

      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />
    </div>
  );
}
