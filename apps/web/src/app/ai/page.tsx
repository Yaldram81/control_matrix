'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { humanize } from '@controlmatrix/shared';
import { AppShell } from '@/components/AppShell';
import {
  ApiError,
  apiFetch,
  type AiCitation,
  type AiMappingSuggestion,
  type ControlItem,
  type Paginated,
  type RiskItem,
} from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

interface QueryResult {
  aiGenerated: true;
  answer: string;
  citations: AiCitation[];
}

interface DraftResult {
  aiGenerated: true;
  title: string;
  objective: string;
  description: string;
  recommendedType: 'PREVENTIVE' | 'DETECTIVE' | 'CORRECTIVE';
  recommendedNature: 'AUTOMATED' | 'IT_DEPENDENT_MANUAL' | 'MANUAL';
  recommendedFrequency: 'CONTINUOUS' | 'DAILY' | 'MONTHLY' | 'QUARTERLY';
  testOfDesignProcedure: string;
  testOfEffectivenessProcedure: string;
  suggestedMappings: AiMappingSuggestion[];
  citations: AiCitation[];
}

const SAMPLE_PROMPTS = [
  'Summarize executive GRC posture',
  'Show high or unmitigated risks',
  'Which CCM exceptions and Red KRIs are open?',
  'What are our framework coverage gaps?',
  'Show open audit engagements and pending policy waivers',
];

export default function AiAssistantPage() {
  const { can } = useAuth();

  const [tab, setTab] = useState<'query' | 'draft' | 'map'>('query');
  const [risks, setRisks] = useState<RiskItem[]>([]);
  const [controls, setControls] = useState<ControlItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Query state
  const [prompt, setPrompt] = useState(SAMPLE_PROMPTS[0]!);
  const [queryRes, setQueryRes] = useState<QueryResult | null>(null);

  // Draft control state
  const [selectedRiskId, setSelectedRiskId] = useState('');
  const [narrative, setNarrative] = useState('');
  const [draftRes, setDraftRes] = useState<DraftResult | null>(null);

  // Suggest mappings state
  const [selectedControlId, setSelectedControlId] = useState('');
  const [mapRes, setMapRes] = useState<{ controlRef: string; suggestions: AiMappingSuggestion[] } | null>(null);

  useEffect(() => {
    apiFetch<Paginated<RiskItem>>('/risks?pageSize=100')
      .then((r) => {
        setRisks(r.items);
        if (r.items[0]) setSelectedRiskId(r.items[0].id);
      })
      .catch(() => undefined);
    apiFetch<Paginated<ControlItem>>('/controls?pageSize=100')
      .then((c) => {
        setControls(c.items);
        if (c.items[0]) setSelectedControlId(c.items[0].id);
      })
      .catch(() => undefined);
  }, []);

  async function runQuery(e?: FormEvent, overridePrompt?: string) {
    if (e) e.preventDefault();
    const p = overridePrompt ?? prompt;
    if (!p.trim()) return;
    setError(null);
    setBusy(true);
    try {
      const res = await apiFetch<QueryResult>('/ai/query', { method: 'POST', body: { prompt: p } });
      setQueryRes(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Query failed');
    } finally {
      setBusy(false);
    }
  }

  async function runDraft(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBanner(null);
    setBusy(true);
    try {
      const res = await apiFetch<DraftResult>('/ai/draft-control', {
        method: 'POST',
        body: selectedRiskId ? { riskId: selectedRiskId } : { narrative },
      });
      setDraftRes(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Drafting failed');
    } finally {
      setBusy(false);
    }
  }

  async function saveDraftAsControl() {
    if (!draftRes) return;
    setError(null);
    setBanner(null);
    setBusy(true);
    try {
      const created = await apiFetch<{ id: string; refId: string }>('/controls', {
        method: 'POST',
        body: {
          title: draftRes.title,
          objective: draftRes.objective,
          description: `${draftRes.description}\n\n[ToD] ${draftRes.testOfDesignProcedure}\n[ToE] ${draftRes.testOfEffectivenessProcedure}`,
          type: draftRes.recommendedType,
          nature: draftRes.recommendedNature,
          frequency: draftRes.recommendedFrequency,
          isKey: true,
          status: 'DRAFT',
        },
      });
      if (selectedRiskId) {
        await apiFetch(`/controls/${created.id}/risks`, { method: 'POST', body: { riskId: selectedRiskId } });
      }
      setBanner(`Saved AI draft as ${created.refId} (status: DRAFT for human review).`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to save draft control');
    } finally {
      setBusy(false);
    }
  }

  async function runSuggestMappings(e: FormEvent) {
    e.preventDefault();
    if (!selectedControlId) return;
    setError(null);
    setBanner(null);
    setBusy(true);
    try {
      const res = await apiFetch<{ controlRef: string; suggestions: AiMappingSuggestion[] }>('/ai/suggest-mappings', {
        method: 'POST',
        body: { controlId: selectedControlId },
      });
      setMapRes(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Suggestion failed');
    } finally {
      setBusy(false);
    }
  }

  async function applyMapping(requirementId: string, label: string) {
    if (!selectedControlId) return;
    setError(null);
    try {
      await apiFetch(`/controls/${selectedControlId}/requirements`, {
        method: 'POST',
        body: { requirementId },
      });
      setBanner(`Approved and mapped ${label} to ${mapRes?.controlRef}.`);
      setMapRes((prev) =>
        prev ? { ...prev, suggestions: prev.suggestions.filter((s) => s.requirementId !== requirementId) } : prev,
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to apply mapping');
    }
  }

  return (
    <AppShell title="Responsible-AI GRC Assistant">
      <div className="alert alert-success">
        <strong>ISO 42001 Guardrails Active:</strong> Strictly tenant-isolated (zero external training on your data),
        every output is labelled AI-generated with source citations, requires human approval before modifying GRC
        records, and is recorded in the immutable audit log.
      </div>

      {error ? <div className="alert alert-error">{error}</div> : null}
      {banner ? <div className="alert alert-success">{banner}</div> : null}

      <div className="row toolbar">
        <button
          type="button"
          className={`btn${tab === 'query' ? ' btn-primary' : ''}`}
          onClick={() => setTab('query')}
        >
          Natural-Language GRC Query
        </button>
        <button
          type="button"
          className={`btn${tab === 'draft' ? ' btn-primary' : ''}`}
          onClick={() => setTab('draft')}
        >
          Draft Control &amp; Test Procedures
        </button>
        <button
          type="button"
          className={`btn${tab === 'map' ? ' btn-primary' : ''}`}
          onClick={() => setTab('map')}
        >
          Auto-Suggest Framework Mappings
        </button>
      </div>

      {tab === 'query' ? (
        <div className="stack">
          <div className="card">
            <div className="pill-list toolbar">
              {SAMPLE_PROMPTS.map((sp) => (
                <button
                  key={sp}
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setPrompt(sp);
                    void runQuery(undefined, sp);
                  }}
                >
                  {sp}
                </button>
              ))}
            </div>
            <form onSubmit={(e) => void runQuery(e)} className="row">
              <input
                className="input"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Ask about risks, failing controls, CCM exceptions, Red KRIs, or framework gaps…"
                aria-label="GRC query prompt"
              />
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? 'Querying…' : 'Ask'}
              </button>
            </form>
          </div>

          {queryRes ? (
            <div className="card">
              <div className="row-between toolbar">
                <strong>Answer</strong>
                <span className="badge badge-blue">AI-Generated · Cited</span>
              </div>
              <div className="stack">
                {queryRes.answer.split('\n').map((line, i) => (
                  <div key={i}>{line}</div>
                ))}
              </div>
              {queryRes.citations.length > 0 ? (
                <div className="toolbar-top">
                  <strong>Source Citations</strong>
                  <div className="pill-list">
                    {queryRes.citations.map((c, idx) => (
                      <span key={idx} className="pill">
                        <span className="mono">{c.refId}</span> {c.label}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {tab === 'draft' ? (
        <div className="stack">
          <div className="card">
            <form onSubmit={runDraft}>
              <div className="field">
                <label htmlFor="ai-risk">Select an existing Risk (or leave blank to enter a process narrative)</label>
                <select
                  id="ai-risk"
                  className="select"
                  value={selectedRiskId}
                  onChange={(e) => setSelectedRiskId(e.target.value)}
                >
                  <option value="">Custom narrative…</option>
                  {risks.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.refId} — {r.title} ({humanize(r.category)})
                    </option>
                  ))}
                </select>
              </div>
              {!selectedRiskId ? (
                <div className="field">
                  <label htmlFor="ai-nar">Process / risk narrative</label>
                  <textarea
                    id="ai-nar"
                    className="textarea"
                    required
                    placeholder="Describe the business process or risk scenario…"
                    value={narrative}
                    onChange={(e) => setNarrative(e.target.value)}
                  />
                </div>
              ) : null}
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? 'Drafting…' : 'Generate Control & Test Draft'}
              </button>
            </form>
          </div>

          {draftRes ? (
            <div className="card stack">
              <div className="row-between">
                <div>
                  <span className="badge badge-blue">AI-Generated Draft</span>{' '}
                  <strong>{draftRes.title}</strong>
                </div>
                {can('control:write') ? (
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    disabled={busy}
                    onClick={() => void saveDraftAsControl()}
                  >
                    Save as Draft Control
                  </button>
                ) : null}
              </div>
              <div className="muted">
                Recommended: {humanize(draftRes.recommendedType)} · {humanize(draftRes.recommendedNature)} ·{' '}
                {humanize(draftRes.recommendedFrequency)}
              </div>
              <div>
                <strong>Objective:</strong> {draftRes.objective}
              </div>
              <div>
                <strong>Control Activity:</strong> {draftRes.description}
              </div>
              <div>
                <strong>Test of Design (ToD):</strong> {draftRes.testOfDesignProcedure}
              </div>
              <div>
                <strong>Test of Operating Effectiveness (ToE):</strong> {draftRes.testOfEffectivenessProcedure}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {tab === 'map' ? (
        <div className="stack">
          <div className="card">
            <form onSubmit={runSuggestMappings} className="row">
              <select
                className="select"
                aria-label="Select control to map"
                value={selectedControlId}
                onChange={(e) => setSelectedControlId(e.target.value)}
              >
                {controls.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.refId} — {c.title}
                  </option>
                ))}
              </select>
              <button type="submit" className="btn btn-primary" disabled={busy || !selectedControlId}>
                {busy ? 'Analyzing…' : 'Suggest Framework Mappings'}
              </button>
            </form>
          </div>

          {mapRes ? (
            <div className="card">
              <div className="row-between toolbar">
                <strong>Suggested Unmapped Requirements for {mapRes.controlRef}</strong>
                <span className="badge badge-blue">Human Approval Required</span>
              </div>
              {mapRes.suggestions.length === 0 ? (
                <div className="empty-state">No new unmapped requirement suggestions found for this control.</div>
              ) : (
                <table className="table">
                  <thead>
                    <tr>
                      <th>Framework / Code</th>
                      <th>Requirement</th>
                      <th>Confidence</th>
                      <th>Matched Concepts</th>
                      {can('control:write') ? <th>Action</th> : null}
                    </tr>
                  </thead>
                  <tbody>
                    {mapRes.suggestions.map((s) => (
                      <tr key={s.requirementId}>
                        <td className="mono">
                          {s.frameworkCode} {s.requirementCode}
                        </td>
                        <td>{s.requirementTitle}</td>
                        <td>
                          <span className="badge badge-low">{s.confidencePct}%</span>
                        </td>
                        <td className="muted">{s.matchedConcepts.join(', ')}</td>
                        {can('control:write') ? (
                          <td>
                            <button
                              type="button"
                              className="btn btn-sm btn-primary"
                              onClick={() =>
                                void applyMapping(s.requirementId, `${s.frameworkCode} ${s.requirementCode}`)
                              }
                            >
                              Approve &amp; Map
                            </button>
                          </td>
                        ) : null}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          ) : null}
        </div>
      ) : null}
    </AppShell>
  );
}
