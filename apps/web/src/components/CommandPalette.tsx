'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Permission } from '@controlmatrix/shared';
import { useAuth } from '@/lib/auth-context';
import { useTheme } from '@/lib/theme-context';
import {
  IconAi,
  IconAttest,
  IconAudit,
  IconCcm,
  IconChain,
  IconControl,
  IconDashboard,
  IconDownload,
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

interface CommandEntry {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon: ReactNode;
  permission?: Permission;
  action: () => void;
}

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const { can, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const commands = useMemo<CommandEntry[]>(() => {
    const go = (href: string) => () => {
      onClose();
      router.push(href);
    };
    const dl = (href: string) => () => {
      onClose();
      window.location.href = href;
    };

    return [
      { id: 'nav-dash', group: 'Navigate', label: 'Executive Dashboard', hint: 'Overview', icon: <IconDashboard size={16} />, action: go('/') },
      { id: 'nav-org', group: 'Navigate', label: 'Org & Process Hierarchy', hint: 'SOX Scope', icon: <IconOrg size={16} />, permission: 'org:read', action: go('/org') },
      { id: 'nav-risks', group: 'Navigate', label: 'Risk Register & Heat Map', hint: '5×5 Matrix', icon: <IconRisk size={16} />, permission: 'risk:read', action: go('/risks') },
      { id: 'nav-ctrls', group: 'Navigate', label: 'Control Library & RCM', hint: 'Controls', icon: <IconControl size={16} />, permission: 'control:read', action: go('/controls') },
      { id: 'nav-ccm', group: 'Navigate', label: 'Continuous Control Monitoring (CCM)', hint: 'Automated Rules', icon: <IconCcm size={16} />, permission: 'ccm:read', action: go('/ccm') },
      { id: 'nav-kris', group: 'Navigate', label: 'Key Risk Indicators (KRIs)', hint: 'RAG Thresholds', icon: <IconKri size={16} />, permission: 'risk:read', action: go('/kris') },
      { id: 'nav-tests', group: 'Navigate', label: 'Control Testing & Sampling', hint: 'ToD / ToE', icon: <IconTest size={16} />, permission: 'test:read', action: go('/tests') },
      { id: 'nav-issues', group: 'Navigate', label: 'Issues, Deficiencies & Remediation', hint: 'Action Plans', icon: <IconIssue size={16} />, permission: 'issue:read', action: go('/issues') },
      { id: 'nav-attest', group: 'Navigate', label: 'Attestations & SOX 302', hint: 'Certifications', icon: <IconAttest size={16} />, permission: 'attestation:read', action: go('/attestations') },
      { id: 'nav-eng', group: 'Navigate', label: 'Internal Audit Engagements', hint: 'Workpapers', icon: <IconAudit size={16} />, permission: 'engagement:read', action: go('/engagements') },
      { id: 'nav-pol', group: 'Navigate', label: 'Policies & Exception Waivers', hint: 'Governance', icon: <IconPolicy size={16} />, permission: 'policy:read', action: go('/policies') },
      { id: 'nav-vnd', group: 'Navigate', label: 'Third-Party / Vendor Risk (TPRM)', hint: 'Vendors', icon: <IconVendor size={16} />, permission: 'vendor:read', action: go('/vendors') },
      { id: 'nav-reg', group: 'Navigate', label: 'Regulatory Change Feed', hint: 'DORA / PCI / AI Act', icon: <IconReg size={16} />, permission: 'regchange:read', action: go('/regchange') },
      { id: 'nav-ev', group: 'Navigate', label: 'Tamper-Evident Evidence Vault & PBC', hint: 'SHA-256', icon: <IconVault size={16} />, permission: 'evidence:read', action: go('/evidence') },
      { id: 'nav-fw', group: 'Navigate', label: 'Compliance Frameworks', hint: '9 Standards', icon: <IconFramework size={16} />, permission: 'framework:read', action: go('/frameworks') },
      { id: 'nav-portal', group: 'Navigate', label: 'External Auditor Reliance Portal', hint: 'Guest Scope', icon: <IconPortal size={16} />, permission: 'portal:read', action: go('/portal') },
      { id: 'nav-ai', group: 'Navigate', label: 'Responsible-AI GRC Copilot', hint: 'ISO 42001', icon: <IconAi size={16} />, permission: 'ai:use', action: go('/ai') },
      { id: 'nav-audit', group: 'Navigate', label: 'Immutable SHA-256 Audit Trail', hint: 'Hash Chain', icon: <IconChain size={16} />, permission: 'audit:read', action: go('/audit') },
      { id: 'nav-users', group: 'Navigate', label: 'Users & RBAC Access', hint: 'Admin', icon: <IconUsers size={16} />, permission: 'user:read', action: go('/users') },

      { id: 'act-board', group: 'Quick Actions', label: 'Download Audit Committee Board Pack (.md)', icon: <IconDownload size={16} />, permission: 'engagement:read', action: dl('/api/engagements/board-pack') },
      { id: 'act-rcm', group: 'Quick Actions', label: 'Export Master Risk-Control Matrix (CSV)', icon: <IconDownload size={16} />, permission: 'control:read', action: dl('/api/rcm/export?scope=rcm') },
      {
        id: 'act-theme',
        group: 'Quick Actions',
        label: theme === 'dark' ? 'Switch to Light Workspace Theme' : 'Switch to Dark Workspace Theme',
        icon: theme === 'dark' ? <IconSun size={16} /> : <IconMoon size={16} />,
        action: () => {
          toggleTheme();
          onClose();
        },
      },
      {
        id: 'act-logout',
        group: 'Quick Actions',
        label: 'Sign Out of Workspace',
        icon: <IconLogOut size={16} />,
        action: () => {
          onClose();
          void logout();
        },
      },
    ];
  }, [onClose, router, theme, toggleTheme, logout]);

  const filtered = useMemo(() => {
    const allowed = commands.filter((c) => !c.permission || can(c.permission));
    const q = query.trim().toLowerCase();
    if (!q) return allowed;
    return allowed.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.group.toLowerCase().includes(q) ||
        (c.hint && c.hint.toLowerCase().includes(q)),
    );
  }, [commands, can, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((i) => (filtered.length === 0 ? 0 : (i + 1) % filtered.length));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((i) => (filtered.length === 0 ? 0 : (i - 1 + filtered.length) % filtered.length));
      } else if (e.key === 'Enter' && filtered[activeIndex]) {
        e.preventDefault();
        filtered[activeIndex]!.action();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, filtered, activeIndex, onClose]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="cmd-dialog">
        <div className="cmd-input-row">
          <IconSearch size={17} />
          <input
            autoFocus
            className="cmd-input"
            placeholder="Jump to any GRC workspace, run an export, or toggle theme…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <span className="kbd">ESC</span>
        </div>

        <div className="cmd-list" role="listbox">
          {filtered.length === 0 ? (
            <div className="empty-state">No matching workspace or command.</div>
          ) : (
            filtered.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected={idx === activeIndex}
                className={`cmd-item${idx === activeIndex ? ' cmd-item-active' : ''}`}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={item.action}
              >
                <span className="cmd-item-left">
                  {item.icon}
                  <span>{item.label}</span>
                </span>
                <span className="muted">{item.hint ?? item.group}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
