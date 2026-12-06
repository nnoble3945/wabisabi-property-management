'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { MortgageRecord, ValuationRecord } from '@/lib/finances';
import { calculateEquity } from '@/lib/equity.mjs';
import { money } from '@/lib/labels.mjs';

type Draft = {
  lenderName: string;
  originalPrincipal: string;
  interestRatePct: string;
  startDate: string;
  maturityDate: string;
  currentBalance: string;
  balanceAsOfDate: string;
  monthlyPITI: string;
  isActive: boolean;
};

function initial(mortgage?: MortgageRecord): Draft {
  return {
    lenderName: mortgage?.LenderName ?? '',
    originalPrincipal: mortgage?.OriginalPrincipal == null ? '' : String(mortgage.OriginalPrincipal),
    interestRatePct: mortgage?.InterestRatePct == null ? '' : String(mortgage.InterestRatePct),
    startDate: mortgage?.StartDate ?? '',
    maturityDate: mortgage?.MaturityDate ?? '',
    currentBalance: mortgage?.CurrentBalance == null ? '' : String(mortgage.CurrentBalance),
    balanceAsOfDate: mortgage?.BalanceAsOfDate ?? '',
    monthlyPITI: mortgage?.MonthlyPITI == null ? '' : String(mortgage.MonthlyPITI),
    isActive: mortgage?.IsActive ?? true,
  };
}

const nullableNumber = (value: string) => value.trim() === '' ? null : Number(value);
const prettyDate = (value: string | null) =>
  value ? new Date(`${value}T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC' }) : 'Not recorded';

function MortgageEditor({ propertyId, mortgage }: { propertyId: string; mortgage?: MortgageRecord }) {
  const router = useRouter();
  const [expanded, setExpanded] = useState(false);
  const [draft, setDraft] = useState<Draft>(() => initial(mortgage));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function close() {
    setExpanded(false);
    setError(null);
    setDraft(initial(mortgage));
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const payload = {
        ...draft,
        lenderName: draft.lenderName.trim() || null,
        originalPrincipal: nullableNumber(draft.originalPrincipal),
        interestRatePct: nullableNumber(draft.interestRatePct),
        currentBalance: nullableNumber(draft.currentBalance),
        monthlyPITI: nullableNumber(draft.monthlyPITI),
        startDate: draft.startDate || null,
        maturityDate: draft.maturityDate || null,
        balanceAsOfDate: draft.balanceAsOfDate || null,
      };
      const url = mortgage
        ? `/api/properties/${propertyId}/mortgages/${mortgage.MortgageId}`
        : `/api/properties/${propertyId}/mortgages`;
      const response = await fetch(url, {
        method: mortgage ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error ?? 'Unable to save mortgage');
      }
      close();
      router.refresh();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Unable to save mortgage');
    } finally {
      setBusy(false);
    }
  }

  if (!expanded) {
    return <button className="primary-button" type="button" onClick={() => setExpanded(true)}>
      {mortgage ? 'Edit mortgage' : 'Add mortgage'}
    </button>;
  }

  return (
    <form className="new-property mortgage-form" onSubmit={save}>
      <div className="form-header">
        <h3>{mortgage ? 'Edit mortgage' : 'New mortgage'}</h3>
        <button className="text-button" type="button" onClick={close} disabled={busy}>Cancel</button>
      </div>
      <div className="form-grid">
        <label>Lender<input maxLength={150} value={draft.lenderName} onChange={e => setDraft({ ...draft, lenderName: e.target.value })} placeholder="Optional"/></label>
        <label>Original principal ($)<input type="number" min="0" step="0.01" value={draft.originalPrincipal} onChange={e => setDraft({ ...draft, originalPrincipal: e.target.value })}/></label>
        <label>Current balance ($)<input type="number" min="0" step="0.01" value={draft.currentBalance} onChange={e => setDraft({ ...draft, currentBalance: e.target.value })}/></label>
        <label>Balance as of<input type="date" required={draft.currentBalance !== ''} value={draft.balanceAsOfDate} onChange={e => setDraft({ ...draft, balanceAsOfDate: e.target.value })}/></label>
        <label>Interest rate (%)<input type="number" min="0" max="100" step="0.00001" value={draft.interestRatePct} onChange={e => setDraft({ ...draft, interestRatePct: e.target.value })}/></label>
        <label>Monthly PITI ($)<input type="number" min="0" step="0.01" value={draft.monthlyPITI} onChange={e => setDraft({ ...draft, monthlyPITI: e.target.value })}/></label>
        <label>Loan start date<input type="date" value={draft.startDate} onChange={e => setDraft({ ...draft, startDate: e.target.value })}/></label>
        <label>Maturity date<input type="date" value={draft.maturityDate} onChange={e => setDraft({ ...draft, maturityDate: e.target.value })}/></label>
        <label className="full-width finance-checkbox"><input type="checkbox" checked={draft.isActive} onChange={e => setDraft({ ...draft, isActive: e.target.checked })}/> Active mortgage</label>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary-button" type="submit" disabled={busy}>{busy ? 'Saving...' : 'Save mortgage'}</button>
    </form>
  );
}

function ValuationEditor({ propertyId }: { propertyId: string }) {
  const router = useRouter();
  const [expanded, setExpanded] = useState(false);
  const [estimatedValue, setEstimatedValue] = useState('');
  const [asOfDate, setAsOfDate] = useState('');
  const [sourceName, setSourceName] = useState('Owner estimate');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/properties/${propertyId}/valuations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ estimatedValue: Number(estimatedValue), asOfDate, sourceName }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error ?? 'Unable to save property value');
      }
      setExpanded(false);
      setEstimatedValue('');
      setAsOfDate('');
      router.refresh();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Unable to save property value');
    } finally {
      setBusy(false);
    }
  }

  if (!expanded) return <button type="button" className="primary-button" onClick={() => setExpanded(true)}>Record value estimate</button>;
  return (
    <form className="new-property mortgage-form" onSubmit={save}>
      <div className="form-header">
        <h3>Record estimated property value</h3>
        <button type="button" className="text-button" onClick={() => setExpanded(false)} disabled={busy}>Cancel</button>
      </div>
      <div className="form-grid">
        <label>Estimated value ($)<input type="number" required min="0.01" step="0.01" value={estimatedValue} onChange={e => setEstimatedValue(e.target.value)}/></label>
        <label>Value as of<input type="date" required value={asOfDate} onChange={e => setAsOfDate(e.target.value)}/></label>
        <label className="full-width">Source<input required maxLength={100} value={sourceName} onChange={e => setSourceName(e.target.value)} placeholder="Owner estimate, appraisal, etc."/></label>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary-button" disabled={busy} type="submit">{busy ? 'Saving...' : 'Save value estimate'}</button>
    </form>
  );
}

function displayMoney(amount: number | null) {
  return amount === null ? 'Not recorded' : money(amount);
}

export default function MortgageEquitySection({
  propertyId,
  mortgages,
  valuation,
  canEdit = true,
}: { propertyId: string; mortgages: MortgageRecord[]; valuation: ValuationRecord | null; canEdit?:boolean }) {
  const summary = calculateEquity({
    estimatedValue: valuation?.EstimatedValue ?? null,
    mortgages: mortgages.map(m => ({
      currentBalance: m.CurrentBalance,
      monthlyPITI: m.MonthlyPITI,
      isActive: m.IsActive,
    })),
  });
  return (
    <section className="panel finance-panel">
      <div className="panel-heading">
        <div>
          <h2>Mortgages & estimated equity</h2>
          <p>Balances and value estimates are manually entered; equity is an estimate, not an appraisal.</p>
        </div>
      </div>
      <div className="finance-stats">
        <div><span>Latest property value</span><strong>{displayMoney(summary.currentValue)}</strong></div>
        <div><span>Outstanding loan balances</span><strong>{displayMoney(summary.totalRecordedBalance)}</strong></div>
        <div><span>Estimated equity</span><strong>{displayMoney(summary.estimatedEquity)}</strong></div>
        <div><span>Loan-to-value (LTV)</span><strong>{summary.loanToValuePct === null ? 'Not recorded' : `${summary.loanToValuePct.toFixed(2)}%`}</strong></div>
        <div><span>Combined monthly PITI</span><strong>{displayMoney(summary.monthlyPITI)}</strong></div>
      </div>
      <p className="finance-note">
        {valuation ? `Latest value: ${prettyDate(valuation.AsOfDate)} (${valuation.SourceName}). ` : 'No value estimate recorded. '}
        {summary.hasUnrecordedMortgage
          ? 'No mortgage is recorded; equity is withheld until debt status is documented.'
          : summary.hasIncompleteBalances ? 'Add a current balance and date for every active loan to calculate equity.'
          : 'Equity subtracts recorded active loan balances from the latest estimated property value.'}
      </p>
      <div className="finance-actions">
        {canEdit && <ValuationEditor propertyId={propertyId} />}
      </div>

      <div className="finance-subheading"><h3>Mortgage records</h3>{canEdit && <MortgageEditor propertyId={propertyId} />}</div>
      {mortgages.length === 0 && <p>No mortgage records yet. Add a loan to track balances and monthly payments.</p>}
      {mortgages.map(m => (
        <div className="mortgage-record" key={m.MortgageId}>
          <div className="mortgage-record-heading">
            <strong>{m.LenderName || 'Mortgage'} {m.IsActive ? '' : '(Inactive)'}</strong>
            {canEdit && <MortgageEditor key={JSON.stringify(m)} propertyId={propertyId} mortgage={m} />}
          </div>
          <div className="mortgage-grid">
            <span>Current balance <strong>{displayMoney(m.CurrentBalance)}</strong></span>
            <span>As of <strong>{prettyDate(m.BalanceAsOfDate)}</strong></span>
            <span>Interest <strong>{m.InterestRatePct === null ? 'Not recorded' : `${m.InterestRatePct}%`}</strong></span>
            <span>Monthly PITI <strong>{displayMoney(m.MonthlyPITI)}</strong></span>
          </div>
        </div>
      ))}
    </section>
  );
}
