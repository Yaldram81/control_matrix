'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  DATA_ACCESS_LEVELS,
  humanize,
  VENDOR_STATUSES,
  VENDOR_TIERS,
  type DataAccessLevel,
  type VendorStatus,
  type VendorTier,
} from '@controlmatrix/shared';
import { AppShell } from '@/components/AppShell';
import { Modal } from '@/components/Modal';
import { RatingBadge } from '@/components/RatingBadge';
import { StatStrip } from '@/components/ui';
import { ApiError, apiFetch, type VendorItem } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

export default function VendorsPage() {
  const { can } = useAuth();
  const canWrite = can('vendor:write');

  const [vendors, setVendors] = useState<VendorItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Cloud Infrastructure');
  const [tier, setTier] = useState<VendorTier>('TIER_1_CRITICAL');
  const [dataAccess, setDataAccess] = useState<DataAccessLevel>('PII_REGULATED');
  const [hasSoc2, setHasSoc2] = useState(true);
  const [hasIso, setHasIso] = useState(true);
  const [renewalDate, setRenewalDate] = useState('');

  const [assessTarget, setAssessTarget] = useState<VendorItem | null>(null);
  const [secScore, setSecScore] = useState('4');
  const [privScore, setPrivScore] = useState('4');
  const [resScore, setResScore] = useState('4');
  const [compScore, setCompScore] = useState('4');
  const [finScore, setFinScore] = useState('4');
  const [assessSummary, setAssessSummary] = useState('');

  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setVendors(await apiFetch<VendorItem[]>('/vendors'));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load vendors');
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
      await apiFetch('/vendors', {
        method: 'POST',
        body: {
          name,
          category,
          tier,
          dataAccess,
          hasSoc2Report: hasSoc2,
          hasIso27001: hasIso,
          contractRenewalDate: renewalDate || null,
        },
      });
      setCreateOpen(false);
      setName('');
      setRenewalDate('');
      await load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to onboard vendor');
    } finally {
      setSaving(false);
    }
  }

  async function onAssess(e: FormEvent) {
    e.preventDefault();
    if (!assessTarget) return;
    setFormError(null);
    setSaving(true);
    try {
      await apiFetch(`/vendors/${assessTarget.id}/assessments`, {
        method: 'POST',
        body: {
          securityScore: Number(secScore),
          privacyScore: Number(privScore),
          resilienceScore: Number(resScore),
          complianceScore: Number(compScore),
          financialScore: Number(finScore),
          summary: assessSummary || undefined,
        },
      });
      setAssessTarget(null);
      setAssessSummary('');
      await load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to record assessment');
    } finally {
      setSaving(false);
    }
  }

  async function updateStatus(id: string, status: VendorStatus) {
    setError(null);
    try {
      await apiFetch(`/vendors/${id}`, { method: 'PATCH', body: { status } });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to update status');
    }
  }

  return (
    <AppShell
      title="Third-Party / Vendor Risk Management (TPRM)"
      subtitle="Criticality tiering, data-access classification, SOC 2 / ISO 27001 assurance, and 5-domain due-diligence scoring"
      actions={
        canWrite ? (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setFormError(null);
              setCreateOpen(true);
            }}
          >
            + Onboard Vendor
          </button>
        ) : null
      }
    >
      {error ? <div className="alert alert-error">{error}</div> : null}

      <StatStrip
        items={[
          { label: 'Third-Party Vendors', value: vendors.length, sub: `${vendors.filter((v) => v.status === 'ACTIVE').length} active` },
          { label: 'Tier 1 Critical', value: vendors.filter((v) => v.tier === 'TIER_1_CRITICAL').length, sub: 'DORA / key suppliers' },
          { label: 'PII / Regulated Data', value: vendors.filter((v) => v.dataAccess === 'PII_REGULATED').length, sub: 'High sensitivity' },
          { label: 'SOC 2 Verified', value: vendors.filter((v) => v.hasSoc2Report).length, sub: 'Report on file' },
        ]}
      />

      <div className="card">
        <div className="table-wrap">
          {loading ? (
            <div className="empty-state">Loading third-party register…</div>
          ) : vendors.length === 0 ? (
            <div className="empty-state">No third-party vendors registered yet.</div>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Ref</th>
                  <th>Vendor &amp; Category</th>
                  <th>Tier / Data Access</th>
                  <th>Certifications</th>
                  <th>Risk Score</th>
                  <th>Status</th>
                  {canWrite ? <th>Actions</th> : null}
                </tr>
              </thead>
              <tbody>
                {vendors.map((v) => (
                  <tr key={v.id}>
                    <td className="mono">{v.refId}</td>
                    <td>
                      <strong>{v.name}</strong>
                      <div className="muted">{v.category}</div>
                    </td>
                    <td>
                      <span className={`badge ${v.tier === 'TIER_1_CRITICAL' ? 'badge-critical' : 'badge-neutral'}`}>
                        {humanize(v.tier)}
                      </span>
                      <div className="muted">{humanize(v.dataAccess)}</div>
                    </td>
                    <td>
                      <div className="row">
                        {v.hasSoc2Report ? <span className="badge badge-low">SOC 2</span> : null}
                        {v.hasIso27001 ? <span className="badge badge-blue">ISO 27001</span> : null}
                        {!v.hasSoc2Report && !v.hasIso27001 ? <span className="badge badge-high">None on file</span> : null}
                      </div>
                    </td>
                    <td>
                      <RatingBadge rating={v.riskRating} score={v.riskScore} />
                    </td>
                    <td>
                      {canWrite ? (
                        <select
                          className="select"
                          aria-label={`Status for ${v.name}`}
                          value={v.status}
                          onChange={(e) => void updateStatus(v.id, e.target.value as VendorStatus)}
                        >
                          {VENDOR_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {humanize(s)}
                            </option>
                          ))}
                        </select>
                      ) : (
                        humanize(v.status)
                      )}
                    </td>
                    {canWrite ? (
                      <td>
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() => {
                            setFormError(null);
                            setAssessTarget(v);
                          }}
                        >
                          Assess
                        </button>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <Modal title="Onboard Third-Party Vendor" open={createOpen} onClose={() => setCreateOpen(false)}>
        {formError ? <div className="alert alert-error">{formError}</div> : null}
        <form onSubmit={onCreate}>
          <div className="field">
            <label htmlFor="v-name">Vendor name</label>
            <input id="v-name" className="input" required value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="v-cat">Service category</label>
            <input id="v-cat" className="input" required value={category} onChange={(e) => setCategory(e.target.value)} />
          </div>
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="v-tier">Criticality tier</label>
              <select id="v-tier" className="select" value={tier} onChange={(e) => setTier(e.target.value as VendorTier)}>
                {VENDOR_TIERS.map((t) => (
                  <option key={t} value={t}>
                    {humanize(t)}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="v-data">Data classification access</label>
              <select
                id="v-data"
                className="select"
                value={dataAccess}
                onChange={(e) => setDataAccess(e.target.value as DataAccessLevel)}
              >
                {DATA_ACCESS_LEVELS.map((d) => (
                  <option key={d} value={d}>
                    {humanize(d)}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="field">
            <label htmlFor="v-ren">Contract renewal date</label>
            <input id="v-ren" type="date" className="input" value={renewalDate} onChange={(e) => setRenewalDate(e.target.value)} />
          </div>
          <label className="checkbox-row">
            <input type="checkbox" checked={hasSoc2} onChange={(e) => setHasSoc2(e.target.checked)} />
            SOC 2 Type II report obtained
          </label>
          <label className="checkbox-row">
            <input type="checkbox" checked={hasIso} onChange={(e) => setHasIso(e.target.checked)} />
            ISO/IEC 27001 certified
          </label>
          <div className="row">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving…' : 'Onboard Vendor'}
            </button>
            <button type="button" className="btn" onClick={() => setCreateOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        title={`Vendor Due-Diligence Assessment — ${assessTarget?.name ?? ''}`}
        open={Boolean(assessTarget)}
        onClose={() => setAssessTarget(null)}
      >
        {formError ? <div className="alert alert-error">{formError}</div> : null}
        <p className="muted">Score vendor maturity per domain (1 = Weak / High Risk, 5 = Strong / Low Risk).</p>
        <form onSubmit={onAssess}>
          <div className="form-grid-2">
            {[
              ['Security & IAM', secScore, setSecScore],
              ['Data Privacy', privScore, setPrivScore],
              ['Resilience & BCP', resScore, setResScore],
              ['Compliance & Audits', compScore, setCompScore],
              ['Financial Stability', finScore, setFinScore],
            ].map(([label, val, setter]) => (
              <div key={label as string} className="field">
                <label>{label as string} (1–5)</label>
                <select
                  className="select"
                  value={val as string}
                  onChange={(e) => (setter as (v: string) => void)(e.target.value)}
                >
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
          <div className="field">
            <label htmlFor="va-sum">Due-diligence summary</label>
            <textarea id="va-sum" className="textarea" value={assessSummary} onChange={(e) => setAssessSummary(e.target.value)} />
          </div>
          <div className="row">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Scoring…' : 'Submit Assessment'}
            </button>
            <button type="button" className="btn" onClick={() => setAssessTarget(null)}>
              Cancel
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
