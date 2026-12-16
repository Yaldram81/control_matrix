'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AppShell } from '@/components/AppShell';
import { Modal } from '@/components/Modal';
import { StatStrip } from '@/components/ui';
import {
  ApiError,
  apiFetch,
  type KriItem,
  type MonitorRuleItem,
  type Paginated,
  type RiskItem,
} from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

export default function KrisPage() {
  const { can } = useAuth();
  const canWrite = can('risk:write');

  const [kris, setKris] = useState<KriItem[]>([]);
  const [risks, setRisks] = useState<RiskItem[]>([]);
  const [rules, setRules] = useState<MonitorRuleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [riskId, setRiskId] = useState('');
  const [ruleId, setRuleId] = useState('');
  const [metricUnit, setMetricUnit] = useState('exceptions');
  const [greenMax, setGreenMax] = useState('0');
  const [amberMax, setAmberMax] = useState('2');

  const [measureTarget, setMeasureTarget] = useState<KriItem | null>(null);
  const [measureVal, setMeasureVal] = useState('');
  const [measureNotes, setMeasureNotes] = useState('');

  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await apiFetch<KriItem[]>('/ccm/kris');
      setKris(list);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load KRIs');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (canWrite) {
      apiFetch<Paginated<RiskItem>>('/risks?pageSize=100')
        .then((r) => {
          setRisks(r.items);
          if (r.items[0] && !riskId) setRiskId(r.items[0].id);
        })
        .catch(() => undefined);
      apiFetch<MonitorRuleItem[]>('/ccm/rules')
        .then((r) => setRules(r))
        .catch(() => undefined);
    }
  }, [canWrite, riskId]);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      await apiFetch('/ccm/kris', {
        method: 'POST',
        body: {
          name,
          riskId,
          monitorRuleId: ruleId || null,
          metricUnit,
          greenMax: Number(greenMax),
          amberMax: Number(amberMax),
        },
      });
      setCreateOpen(false);
      setName('');
      setRuleId('');
      await load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to create KRI');
    } finally {
      setSaving(false);
    }
  }

  async function onMeasure(e: FormEvent) {
    e.preventDefault();
    if (!measureTarget) return;
    setFormError(null);
    setSaving(true);
    try {
      await apiFetch(`/ccm/kris/${measureTarget.id}/measure`, {
        method: 'POST',
        body: { value: Number(measureVal), notes: measureNotes || undefined },
      });
      setMeasureTarget(null);
      setMeasureVal('');
      setMeasureNotes('');
      await load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to record measurement');
    } finally {
      setSaving(false);
    }
  }

  function ragBadge(status: KriItem['status']) {
    if (status === 'RED') return 'badge-critical';
    if (status === 'AMBER') return 'badge-medium';
    return 'badge-low';
  }

  return (
    <AppShell
      title="Key Risk Indicators (KRIs)"
      subtitle="Dynamic risk-appetite telemetry with automated Continuous Control Monitoring feeds"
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
            + New KRI
          </button>
        ) : null
      }
    >
      {error ? <div className="alert alert-error">{error}</div> : null}

      <StatStrip
        items={[
          { label: 'Monitored KRIs', value: kris.length, sub: `${kris.filter((k) => k.monitorRule).length} CCM-bound` },
          { label: 'Red Breaches', value: kris.filter((k) => k.status === 'RED').length, sub: 'Above Amber max' },
          { label: 'Amber Warning', value: kris.filter((k) => k.status === 'AMBER').length, sub: 'Approaching limit' },
          { label: 'Within Appetite', value: kris.filter((k) => k.status === 'GREEN').length, sub: 'Green status' },
        ]}
      />

      <div className="card">
        <div className="table-wrap">
          {loading ? (
            <div className="empty-state">Loading KRIs…</div>
          ) : kris.length === 0 ? (
            <div className="empty-state">
              No Key Risk Indicators defined yet. Bind a KRI to a CCM Rule to automatically trigger RAG breach alerts.
            </div>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Ref</th>
                  <th>Indicator &amp; Risk</th>
                  <th>Thresholds (G / A / R)</th>
                  <th>Current Value</th>
                  <th>Status</th>
                  <th>Source</th>
                  {canWrite ? <th>Actions</th> : null}
                </tr>
              </thead>
              <tbody>
                {kris.map((k) => (
                  <tr key={k.id}>
                    <td className="mono">{k.refId}</td>
                    <td>
                      <strong>{k.name}</strong>
                      <div className="muted">
                        <span className="mono">{k.risk.refId}</span> {k.risk.title}
                      </div>
                    </td>
                    <td className="mono">
                      ≤{k.greenMax} / ≤{k.amberMax} / &gt;{k.amberMax} {k.metricUnit}
                    </td>
                    <td className="mono">
                      {k.currentValue === null ? '—' : `${k.currentValue} ${k.metricUnit}`}
                    </td>
                    <td>
                      <span className={`badge ${ragBadge(k.status)}`}>{k.status}</span>
                    </td>
                    <td className="muted">
                      {k.monitorRule ? (
                        <>
                          Auto: <span className="mono">{k.monitorRule.refId}</span>
                        </>
                      ) : (
                        'Manual'
                      )}
                    </td>
                    {canWrite ? (
                      <td>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => {
                            setFormError(null);
                            setMeasureVal(k.currentValue === null ? '0' : String(k.currentValue));
                            setMeasureTarget(k);
                          }}
                        >
                          Record Value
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

      <Modal title="New Key Risk Indicator" open={createOpen} onClose={() => setCreateOpen(false)}>
        {formError ? <div className="alert alert-error">{formError}</div> : null}
        <form onSubmit={onCreate}>
          <div className="field">
            <label htmlFor="k-name">Indicator name</label>
            <input
              id="k-name"
              className="input"
              required
              placeholder="Open SoD Conflicts in SAP"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="k-risk">Measured risk</label>
            <select
              id="k-risk"
              className="select"
              required
              value={riskId}
              onChange={(e) => setRiskId(e.target.value)}
            >
              {risks.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.refId} — {r.title}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="k-rule">Auto-feed from CCM rule (optional)</label>
            <select id="k-rule" className="select" value={ruleId} onChange={(e) => setRuleId(e.target.value)}>
              <option value="">Manual measurement only</option>
              {rules.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.refId} — {r.name}
                </option>
              ))}
            </select>
          </div>
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="k-green">Green max (≤)</label>
              <input
                id="k-green"
                type="number"
                step="any"
                min={0}
                className="input"
                required
                value={greenMax}
                onChange={(e) => setGreenMax(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="k-amber">Amber max (≤; Red above)</label>
              <input
                id="k-amber"
                type="number"
                step="any"
                min={0}
                className="input"
                required
                value={amberMax}
                onChange={(e) => setAmberMax(e.target.value)}
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="k-unit">Unit</label>
            <input
              id="k-unit"
              className="input"
              required
              value={metricUnit}
              onChange={(e) => setMetricUnit(e.target.value)}
            />
          </div>
          <div className="row">
            <button type="submit" className="btn btn-primary" disabled={saving || !riskId}>
              {saving ? 'Saving…' : 'Create KRI'}
            </button>
            <button type="button" className="btn" onClick={() => setCreateOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        title={`Record Measurement — ${measureTarget?.refId ?? ''}`}
        open={Boolean(measureTarget)}
        onClose={() => setMeasureTarget(null)}
      >
        {formError ? <div className="alert alert-error">{formError}</div> : null}
        <form onSubmit={onMeasure}>
          <div className="field">
            <label htmlFor="m-val">Measured value ({measureTarget?.metricUnit})</label>
            <input
              id="m-val"
              type="number"
              step="any"
              className="input"
              required
              value={measureVal}
              onChange={(e) => setMeasureVal(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="m-notes">Notes</label>
            <textarea
              id="m-notes"
              className="textarea"
              value={measureNotes}
              onChange={(e) => setMeasureNotes(e.target.value)}
            />
          </div>
          <div className="row">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Recording…' : 'Save Measurement'}
            </button>
            <button type="button" className="btn" onClick={() => setMeasureTarget(null)}>
              Cancel
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
