import { IconBrand, IconCcm, IconChain, IconVault } from './Icons';

const STANDARDS = [
  'SOX 302 / 404',
  'COSO 2013',
  'ISO/IEC 27001',
  'SOC 2 TSC',
  'NIST CSF 2.0',
  'PCI DSS 4.0.1',
  'EU DORA',
  'GDPR',
  'ISO/IEC 42001 AI',
];

export function AuthShowcase() {
  return (
    <aside className="auth-showcase">
      <div>
        <div className="brand-lockup">
          <div className="brand-mark">
            <IconBrand size={20} />
          </div>
          <div className="brand-text">
            <div className="brand-title">ControlMatrix</div>
            <div className="brand-sub">Enterprise GRC &amp; Continuous Assurance</div>
          </div>
        </div>

        <h2 className="auth-headline">
          Test once. Monitor continuously. Prove assurance in real time.
        </h2>
        <p className="auth-lead">
          Unify internal controls, 5×5 risk assessments, automated ERP/IAM/Cloud control monitoring, and
          cryptographically sealed audit workpapers in one zero-trust workspace.
        </p>

        <div className="auth-pillars">
          <div className="auth-pillar">
            <div className="auth-pillar-icon">
              <IconCcm size={18} />
            </div>
            <div>
              <div className="auth-pillar-title">Continuous Control Monitoring (CCM)</div>
              <div className="auth-pillar-desc">
                Automated SoD, terminated-user access, journal entry, and cloud checks feeding live KRI breach alerts.
              </div>
            </div>
          </div>

          <div className="auth-pillar">
            <div className="auth-pillar-icon">
              <IconChain size={18} />
            </div>
            <div>
              <div className="auth-pillar-title">Tamper-Evident SHA-256 Audit Lineage</div>
              <div className="auth-pillar-desc">
                Every risk score, Segregation-of-Duties sign-off, and SOX 302 attestation is hash-chained and verifiable.
              </div>
            </div>
          </div>

          <div className="auth-pillar">
            <div className="auth-pillar-icon">
              <IconVault size={18} />
            </div>
            <div>
              <div className="auth-pillar-title">PostgreSQL Row-Level Tenant Isolation</div>
              <div className="auth-pillar-desc">
                Server-side HttpOnly sessions, double-submit CSRF, magic-byte evidence sealing, and engine-level RLS.
              </div>
            </div>
          </div>
        </div>
      </div>

      <div>
        <div className="nav-group-label">Out-of-the-Box Common Control Framework</div>
        <div className="auth-frameworks">
          {STANDARDS.map((s) => (
            <span key={s} className="auth-fw-chip">
              {s}
            </span>
          ))}
        </div>
      </div>
    </aside>
  );
}
