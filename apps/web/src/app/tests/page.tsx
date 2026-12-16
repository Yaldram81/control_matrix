'use client';

import { Fragment, useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  humanize,
  ISSUE_SEVERITIES,
  SAMPLE_RESULTS,
  SAMPLING_METHODS,
  TEST_TYPES,
  type IssueSeverity,
  type SampleResult,
  type SamplingMethod,
  type TestType,
} from '@controlmatrix/shared';
import { AppShell } from '@/components/AppShell';
import { Modal } from '@/components/Modal';
import { SkeletonTable, StatStrip, useToast } from '@/components/ui';
import {
  ApiError,
  apiFetch,
  apiUpload,
  type ControlItem,
  type ControlTestDetail,
  type ControlTestItem,
  type Paginated,
} from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

export default function TestsPage() {
  const { user, can } = useAuth();
  const { notify } = useToast();
  const canWrite = can('test:write');
  const canReview = can('test:review');

  const [tests, setTests] = useState<ControlTestItem[]>([]);
  const [controls, setControls] = useState<ControlItem[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ControlTestDetail | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [controlId, setControlId] = useState('');
  const [testType, setTestType] = useState<TestType>('TOE');
  const [periodLabel, setPeriodLabel] = useState('2026-Q4');
  const [procedures, setProcedures] = useState('');
  const [populationSize, setPopulationSize] = useState('50');
  const [sampleSize, setSampleSize] = useState('');
  const [samplingMethod, setSamplingMethod] = useState<SamplingMethod>('RANDOM');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [submitModal, setSubmitModal] = useState<ControlTestDetail | null>(null);
  const [submitConclusion, setSubmitConclusion] = useState<'EFFECTIVE' | 'EFFECTIVE_WITH_EXCEPTIONS' | 'INEFFECTIVE'>('EFFECTIVE');
  const [submitNotes, setSubmitNotes] = useState('');

  const [reviewModal, setReviewModal] = useState<ControlTestDetail | null>(null);
  const [reviewNotes, setReviewNotes] = useState('');

  const [issueModal, setIssueModal] = useState<ControlTestDetail | null>(null);
  const [issueTitle, setIssueTitle] = useState('');
  const [issueSeverity, setIssueSeverity] = useState<IssueSeverity>('CONTROL_DEFICIENCY');
  const [issueRootCause, setIssueRootCause] = useState('');
  const [issueDueDate, setIssueDueDate] = useState('');

  const [evModal, setEvModal] = useState<ControlTestDetail | null>(null);
  const [evTitle, setEvTitle] = useState('');
  const [evFile, setEvFile] = useState<File | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
      const res = await apiFetch<Paginated<ControlTestItem>>(`/tests${qs}`);
      setTests(res.items);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load control tests');
    } finally {
      setLoading(false);
    }
  }, [search]);

  const loadDetail = useCallback(async (id: string) => {
    try {
      const d = await apiFetch<ControlTestDetail>(`/tests/${id}`);
      setDetail(d);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load test workpaper');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (canWrite) {
      apiFetch<Paginated<ControlItem>>('/controls?pageSize=100')
        .then((res) => {
          setControls(res.items);
          if (res.items[0] && !controlId) setControlId(res.items[0].id);
        })
        .catch(() => undefined);
    }
  }, [canWrite, controlId]);

  function toggleExpand(id: string) {
    if (expandedId === id) {
      setExpandedId(null);
      setDetail(null);
    } else {
      setExpandedId(id);
      setDetail(null);
      void loadDetail(id);
    }
  }

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const payload = {
        controlId,
        testType,
        periodLabel,
        procedures: procedures || undefined,
        populationSize: testType === 'TOD' ? 1 : Number(populationSize),
        ...(testType === 'TOE' && sampleSize.trim() ? { sampleSize: Number(sampleSize) } : {}),
        samplingMethod,
      };
      const created = await apiFetch<ControlTestDetail>('/tests', { method: 'POST', body: payload });
      setCreateOpen(false);
      setProcedures('');
      setSampleSize('');
      await load();
      setExpandedId(created.id);
      await loadDetail(created.id);
    } catch (err) {
      if (err instanceof ApiError && err.fieldErrors.length > 0) {
        setFormError(err.fieldErrors.map((f) => f.message).join(' '));
      } else {
        setFormError(err instanceof ApiError ? err.message : 'Unable to create test');
      }
    } finally {
      setSaving(false);
    }
  }

  async function updateSample(testId: string, sampleId: string, patch: { result?: SampleResult; notes?: string }) {
    setError(null);
    try {
      await apiFetch(`/tests/${testId}/samples/${sampleId}`, { method: 'PATCH', body: patch });
      await loadDetail(testId);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to update sample');
    }
  }

  async function onSubmitForReview(e: FormEvent) {
    e.preventDefault();
    if (!submitModal) return;
    setFormError(null);
    setSaving(true);
    try {
      await apiFetch(`/tests/${submitModal.id}/submit`, {
        method: 'POST',
        body: { conclusion: submitConclusion, summaryNotes: submitNotes || undefined },
      });
      const id = submitModal.id;
      setSubmitModal(null);
      setSubmitNotes('');
      await Promise.all([load(), loadDetail(id)]);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to submit test');
    } finally {
      setSaving(false);
    }
  }

  async function onReviewDecision(decision: 'APPROVE' | 'REJECT') {
    if (!reviewModal) return;
    setFormError(null);
    setSaving(true);
    try {
      await apiFetch(`/tests/${reviewModal.id}/review`, {
        method: 'POST',
        body: { decision, reviewNotes: reviewNotes || undefined },
      });
      notify(decision === 'APPROVE' ? `Signed off & locked ${reviewModal.refId}` : `Returned ${reviewModal.refId} for rework`);
      const id = reviewModal.id;
      setReviewModal(null);
      setReviewNotes('');
      await Promise.all([load(), loadDetail(id)]);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to record review');
    } finally {
      setSaving(false);
    }
  }

  async function onRaiseIssue(e: FormEvent) {
    e.preventDefault();
    if (!issueModal) return;
    setFormError(null);
    setSaving(true);
    try {
      await apiFetch('/issues', {
        method: 'POST',
        body: {
          title: issueTitle,
          severity: issueSeverity,
          source: 'CONTROL_TEST',
          controlId: issueModal.controlId,
          controlTestId: issueModal.id,
          rootCause: issueRootCause || undefined,
          dueDate: issueDueDate || null,
        },
      });
      const id = issueModal.id;
      setIssueModal(null);
      setIssueTitle('');
      setIssueRootCause('');
      setIssueDueDate('');
      await Promise.all([load(), loadDetail(id)]);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to raise issue');
    } finally {
      setSaving(false);
    }
  }

  async function onAttachEvidence(e: FormEvent) {
    e.preventDefault();
    if (!evModal || !evFile) return;
    setFormError(null);
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('file', evFile);
      fd.append('controlId', evModal.controlId);
      fd.append('controlTestId', evModal.id);
      if (evTitle.trim()) fd.append('title', evTitle.trim());
      await apiUpload('/evidence', fd);
      const id = evModal.id;
      setEvModal(null);
      setEvTitle('');
      setEvFile(null);
      await Promise.all([load(), loadDetail(id)]);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to upload evidence');
    } finally {
      setSaving(false);
    }
  }

  function badgeForStatus(status: ControlTestItem['status']) {
    if (status === 'APPROVED') return 'badge-low';
    if (status === 'IN_REVIEW') return 'badge-blue';
    if (status === 'REJECTED') return 'badge-critical';
    return 'badge-neutral';
  }

  const approvedCount = tests.filter((t) => t.status === 'APPROVED').length;
  const inReviewCount = tests.filter((t) => t.status === 'IN_REVIEW').length;
  const effectiveCount = tests.filter((t) => t.status === 'APPROVED' && t.conclusion === 'EFFECTIVE').length;

  return (
    <AppShell
      title="Control Testing & AICPA Sampling"
      subtitle="Test of Design (ToD) & Operating Effectiveness (ToE) workpapers with reproducible seeded sampling and SoD sign-off"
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
            + New Control Test
          </button>
        ) : null
      }
    >
      {error ? <div className="alert alert-error">{error}</div> : null}

      <StatStrip
        items={[
          { label: 'Total Workpapers', value: tests.length, sub: 'ToD & ToE tests' },
          { label: 'Awaiting SoD Review', value: inReviewCount, sub: 'Independent sign-off' },
          { label: 'Approved & Locked', value: approvedCount, sub: 'Immutable workpapers' },
          {
            label: 'Effective Pass Rate',
            value: approvedCount ? `${Math.round((effectiveCount / approvedCount) * 100)}%` : '—',
            sub: 'Of signed-off tests',
          },
        ]}
      />

      <div className="card">
        <div className="row-between toolbar">
          <input
            type="search"
            className="input search-input"
            placeholder="Search by ref, period, or control…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search tests"
          />
          <span className="muted">{tests.length} test(s)</span>
        </div>

        <div className="table-wrap">
          {loading ? (
            <SkeletonTable rows={5} />
          ) : tests.length === 0 ? (
            <div className="empty-state">No control tests created yet.</div>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Ref</th>
                  <th>Control</th>
                  <th>Type / Period</th>
                  <th>Sampling</th>
                  <th>Status</th>
                  <th>Conclusion</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {tests.map((t) => {
                  const isOpen = expandedId === t.id;
                  return (
                    <Fragment key={t.id}>
                      <tr>
                        <td className="mono">{t.refId}</td>
                        <td>
                          <span className="mono">{t.control.refId}</span> <strong>{t.control.title}</strong>
                          <div className="muted">
                            Preparer: {t.preparer.name}
                            {t.reviewer ? ` · Reviewer: ${t.reviewer.name}` : ''}
                          </div>
                        </td>
                        <td>
                          <span className="badge badge-neutral">{t.testType}</span>{' '}
                          <span className="mono">{t.periodLabel}</span>
                        </td>
                        <td className="muted">
                          {t.sampleSize} of {t.populationSize} ({humanize(t.samplingMethod)})
                        </td>
                        <td>
                          <span className={`badge ${badgeForStatus(t.status)}`}>{humanize(t.status)}</span>
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              t.conclusion === 'EFFECTIVE'
                                ? 'badge-low'
                                : t.conclusion === 'INEFFECTIVE'
                                  ? 'badge-critical'
                                  : t.conclusion === 'EFFECTIVE_WITH_EXCEPTIONS'
                                    ? 'badge-high'
                                    : 'badge-neutral'
                            }`}
                          >
                            {humanize(t.conclusion)}
                          </span>
                        </td>
                        <td>
                          <button type="button" className="btn btn-sm" onClick={() => toggleExpand(t.id)}>
                            {isOpen ? 'Close' : 'Workpaper'}
                          </button>
                        </td>
                      </tr>
                      {isOpen ? (
                        <tr>
                          <td colSpan={7} className="detail-panel">
                            {!detail ? (
                              <span className="muted">Loading workpaper…</span>
                            ) : (
                              <div className="stack">
                                <div className="row-between">
                                  <div>
                                    <strong>Sampling Seed:</strong> <span className="mono">{detail.samplingSeed}</span>
                                    {detail.procedures ? (
                                      <div className="muted">Procedures: {detail.procedures}</div>
                                    ) : null}
                                    {detail.reviewNotes ? (
                                      <div className="muted">Review notes: {detail.reviewNotes}</div>
                                    ) : null}
                                  </div>
                                  <div className="row">
                                    {can('evidence:write') ? (
                                      <button
                                        type="button"
                                        className="btn btn-sm"
                                        onClick={() => {
                                          setFormError(null);
                                          setEvTitle(`${detail.refId} Workpaper Evidence`);
                                          setEvFile(null);
                                          setEvModal(detail);
                                        }}
                                      >
                                        + Attach Evidence
                                      </button>
                                    ) : null}
                                    {can('issue:write') ? (
                                      <button
                                        type="button"
                                        className="btn btn-sm"
                                        onClick={() => {
                                          setFormError(null);
                                          setIssueTitle(`Exception in ${detail.control.refId} (${detail.periodLabel})`);
                                          setIssueModal(detail);
                                        }}
                                      >
                                        + Raise Issue
                                      </button>
                                    ) : null}
                                    {canWrite && (detail.status === 'IN_PROGRESS' || detail.status === 'PLANNED') ? (
                                      <button
                                        type="button"
                                        className="btn btn-sm btn-primary"
                                        onClick={() => {
                                          setFormError(null);
                                          setSubmitConclusion(
                                            detail.samples.some((s) => s.result === 'FAIL')
                                              ? 'EFFECTIVE_WITH_EXCEPTIONS'
                                              : 'EFFECTIVE',
                                          );
                                          setSubmitModal(detail);
                                        }}
                                      >
                                        Submit for Review
                                      </button>
                                    ) : null}
                                    {canReview && detail.status === 'IN_REVIEW' ? (
                                      <button
                                        type="button"
                                        className="btn btn-sm btn-primary"
                                        disabled={detail.preparerId === user?.id}
                                        title={
                                          detail.preparerId === user?.id
                                            ? 'Segregation of Duties: preparer cannot review own test'
                                            : 'Review and sign off'
                                        }
                                        onClick={() => {
                                          setFormError(null);
                                          setReviewModal(detail);
                                        }}
                                      >
                                        {detail.preparerId === user?.id ? 'Awaiting Independent Reviewer' : 'Review / Sign Off'}
                                      </button>
                                    ) : null}
                                  </div>
                                </div>

                                <table className="table">
                                  <thead>
                                    <tr>
                                      <th>#</th>
                                      <th>Sample Item Reference</th>
                                      <th>Attribute Result</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {detail.samples.map((s) => (
                                      <tr key={s.id}>
                                        <td className="mono">{s.sampleIndex}</td>
                                        <td className="mono">{s.itemRef}</td>
                                        <td>
                                          {canWrite && detail.status === 'IN_PROGRESS' ? (
                                            <select
                                              className="select"
                                              aria-label={`Result for sample ${s.sampleIndex}`}
                                              value={s.result}
                                              onChange={(e) =>
                                                void updateSample(detail.id, s.id, {
                                                  result: e.target.value as SampleResult,
                                                })
                                              }
                                            >
                                              {SAMPLE_RESULTS.map((r) => (
                                                <option key={r} value={r}>
                                                  {humanize(r)}
                                                </option>
                                              ))}
                                            </select>
                                          ) : (
                                            <span
                                              className={`badge ${
                                                s.result === 'PASS'
                                                  ? 'badge-low'
                                                  : s.result === 'FAIL'
                                                    ? 'badge-critical'
                                                    : 'badge-neutral'
                                              }`}
                                            >
                                              {humanize(s.result)}
                                            </span>
                                          )}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>

                                <div className="two-col">
                                  <div>
                                    <strong>Attached Evidence ({detail.evidences.length})</strong>
                                    <div className="pill-list">
                                      {detail.evidences.length === 0 ? (
                                        <span className="muted">No evidence attached</span>
                                      ) : (
                                        detail.evidences.map((ev) => (
                                          <a
                                            key={ev.id}
                                            className="pill"
                                            href={`/api/evidence/${ev.id}/download`}
                                            title={`SHA-256: ${ev.sha256}`}
                                          >
                                            <span className="mono">{ev.refId}</span> {ev.originalName}
                                          </a>
                                        ))
                                      )}
                                    </div>
                                  </div>
                                  <div>
                                    <strong>Linked Issues ({detail.issues.length})</strong>
                                    <div className="pill-list">
                                      {detail.issues.length === 0 ? (
                                        <span className="muted">No issues raised</span>
                                      ) : (
                                        detail.issues.map((iss) => (
                                          <span key={iss.id} className="pill">
                                            <span className="mono">{iss.refId}</span> {iss.title} ({humanize(iss.status)})
                                          </span>
                                        ))
                                      )}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            )}
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <Modal title="New Control Test" open={createOpen} onClose={() => setCreateOpen(false)}>
        {formError ? <div className="alert alert-error">{formError}</div> : null}
        <form onSubmit={onCreate}>
          <div className="field">
            <label htmlFor="t-control">Control</label>
            <select
              id="t-control"
              className="select"
              required
              value={controlId}
              onChange={(e) => setControlId(e.target.value)}
            >
              {controls.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.refId} — {c.title} ({humanize(c.frequency)})
                </option>
              ))}
            </select>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="t-type">Test type</label>
              <select
                id="t-type"
                className="select"
                value={testType}
                onChange={(e) => setTestType(e.target.value as TestType)}
              >
                {TEST_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t === 'TOD' ? 'Test of Design (ToD)' : 'Test of Operating Effectiveness (ToE)'}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="t-period">Audit period</label>
              <input
                id="t-period"
                className="input"
                required
                maxLength={40}
                value={periodLabel}
                onChange={(e) => setPeriodLabel(e.target.value)}
              />
            </div>
          </div>

          {testType === 'TOE' ? (
            <div className="form-grid-2">
              <div className="field">
                <label htmlFor="t-pop">Population size</label>
                <input
                  id="t-pop"
                  type="number"
                  min={1}
                  max={1000000}
                  className="input"
                  required
                  value={populationSize}
                  onChange={(e) => setPopulationSize(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="t-samp">Sample size (blank = AICPA auto)</label>
                <input
                  id="t-samp"
                  type="number"
                  min={1}
                  max={100}
                  className="input"
                  placeholder="Auto by frequency"
                  value={sampleSize}
                  onChange={(e) => setSampleSize(e.target.value)}
                />
              </div>
            </div>
          ) : null}

          <div className="field">
            <label htmlFor="t-method">Sampling method</label>
            <select
              id="t-method"
              className="select"
              value={samplingMethod}
              onChange={(e) => setSamplingMethod(e.target.value as SamplingMethod)}
            >
              {SAMPLING_METHODS.map((m) => (
                <option key={m} value={m}>
                  {humanize(m)}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="t-proc">Test procedures</label>
            <textarea
              id="t-proc"
              className="textarea"
              maxLength={5000}
              value={procedures}
              onChange={(e) => setProcedures(e.target.value)}
            />
          </div>

          <div className="row">
            <button type="submit" className="btn btn-primary" disabled={saving || !controlId}>
              {saving ? 'Generating samples…' : 'Create Test & Generate Samples'}
            </button>
            <button type="button" className="btn" onClick={() => setCreateOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      </Modal>

      <Modal title={`Submit ${submitModal?.refId ?? ''} for Review`} open={Boolean(submitModal)} onClose={() => setSubmitModal(null)}>
        {formError ? <div className="alert alert-error">{formError}</div> : null}
        <form onSubmit={onSubmitForReview}>
          <div className="field">
            <label htmlFor="sub-conc">Conclusion</label>
            <select
              id="sub-conc"
              className="select"
              value={submitConclusion}
              onChange={(e) =>
                setSubmitConclusion(e.target.value as 'EFFECTIVE' | 'EFFECTIVE_WITH_EXCEPTIONS' | 'INEFFECTIVE')
              }
            >
              <option value="EFFECTIVE">Effective</option>
              <option value="EFFECTIVE_WITH_EXCEPTIONS">Effective with exceptions</option>
              <option value="INEFFECTIVE">Ineffective</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="sub-notes">Summary notes</label>
            <textarea
              id="sub-notes"
              className="textarea"
              value={submitNotes}
              onChange={(e) => setSubmitNotes(e.target.value)}
            />
          </div>
          <div className="row">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Submitting…' : 'Submit for Independent Review'}
            </button>
            <button type="button" className="btn" onClick={() => setSubmitModal(null)}>
              Cancel
            </button>
          </div>
        </form>
      </Modal>

      <Modal title={`Review & Sign Off ${reviewModal?.refId ?? ''}`} open={Boolean(reviewModal)} onClose={() => setReviewModal(null)}>
        {formError ? <div className="alert alert-error">{formError}</div> : null}
        <p className="muted">
          Approving permanently locks this test workpaper and records your sign-off in the immutable audit trail.
        </p>
        <div className="field">
          <label htmlFor="rev-notes">Review notes</label>
          <textarea
            id="rev-notes"
            className="textarea"
            value={reviewNotes}
            onChange={(e) => setReviewNotes(e.target.value)}
          />
        </div>
        <div className="row">
          <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void onReviewDecision('APPROVE')}>
            Approve &amp; Lock
          </button>
          <button type="button" className="btn btn-danger" disabled={saving} onClick={() => void onReviewDecision('REJECT')}>
            Return for Rework
          </button>
          <button type="button" className="btn" onClick={() => setReviewModal(null)}>
            Cancel
          </button>
        </div>
      </Modal>

      <Modal
        title={`Raise Issue from ${issueModal?.refId ?? ''}`}
        open={Boolean(issueModal)}
        onClose={() => setIssueModal(null)}
      >
        {formError ? <div className="alert alert-error">{formError}</div> : null}
        <form onSubmit={onRaiseIssue}>
          <div className="field">
            <label htmlFor="ti-title">Issue title</label>
            <input
              id="ti-title"
              className="input"
              required
              maxLength={200}
              value={issueTitle}
              onChange={(e) => setIssueTitle(e.target.value)}
            />
          </div>
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="ti-sev">Deficiency classification</label>
              <select
                id="ti-sev"
                className="select"
                value={issueSeverity}
                onChange={(e) => setIssueSeverity(e.target.value as IssueSeverity)}
              >
                {ISSUE_SEVERITIES.map((s) => (
                  <option key={s} value={s}>
                    {humanize(s)}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="ti-due">Target remediation date</label>
              <input
                id="ti-due"
                type="date"
                className="input"
                value={issueDueDate}
                onChange={(e) => setIssueDueDate(e.target.value)}
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="ti-rc">Root cause</label>
            <textarea
              id="ti-rc"
              className="textarea"
              value={issueRootCause}
              onChange={(e) => setIssueRootCause(e.target.value)}
            />
          </div>
          <div className="row">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Logging…' : 'Create Linked Issue'}
            </button>
            <button type="button" className="btn" onClick={() => setIssueModal(null)}>
              Cancel
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        title={`Attach Evidence to ${evModal?.refId ?? ''}`}
        open={Boolean(evModal)}
        onClose={() => setEvModal(null)}
      >
        {formError ? <div className="alert alert-error">{formError}</div> : null}
        <form onSubmit={onAttachEvidence}>
          <div className="field">
            <label htmlFor="te-file">Evidence file (PDF, PNG, JPEG, CSV, TXT — max 10 MB)</label>
            <input
              id="te-file"
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.csv,.txt"
              className="input"
              required
              onChange={(e) => setEvFile(e.target.files?.[0] ?? null)}
            />
          </div>
          <div className="field">
            <label htmlFor="te-title">Title</label>
            <input
              id="te-title"
              className="input"
              maxLength={200}
              value={evTitle}
              onChange={(e) => setEvTitle(e.target.value)}
            />
          </div>
          <div className="row">
            <button type="submit" className="btn btn-primary" disabled={saving || !evFile}>
              {saving ? 'Uploading…' : 'Upload & Seal'}
            </button>
            <button type="button" className="btn" onClick={() => setEvModal(null)}>
              Cancel
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
