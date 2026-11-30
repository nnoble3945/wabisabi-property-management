'use client';

import { useState, type FormEvent } from 'react';
import type { ValuationRecord } from '@/lib/finances';

type Props = {
  propertyId: string;
  valuation: Pick<ValuationRecord, 'ValuationId' | 'AsOfDate' | 'EstimatedValue' | 'SourceName'>;
  onCancel: () => void;
  onSaved: () => void;
};

// Shared between desktop table and mobile cards, so edits behave identically.
export function ValuationEditForm({ propertyId, valuation, onCancel, onSaved }: Props) {
  const [estimatedValue, setEstimatedValue] = useState(String(valuation.EstimatedValue));
  const [asOfDate, setAsOfDate] = useState(valuation.AsOfDate);
  const [sourceName, setSourceName] = useState(valuation.SourceName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);

    try {
      const response = await fetch(
        '/api/properties/' + encodeURIComponent(propertyId) +
        '/valuations/' + encodeURIComponent(valuation.ValuationId),
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            estimatedValue: Number(estimatedValue),
            asOfDate,
            sourceName: sourceName.trim(),
          }),
        },
      );
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error ?? 'Unable to update valuation');
      }
      onSaved();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Unable to update valuation');
    } finally {
      setBusy(false);
    }
  }

  return (
        <form className="valuation-edit-form" onSubmit={save}
          aria-label={'Edit valuation for ' + valuation.AsOfDate}>
          <div className="valuation-edit-fields">
            <label>
              Estimated property value ($)
              <input type="number" required min="0.01" max="999999999999999" step="0.01"
                value={estimatedValue} disabled={busy}
                onChange={event => setEstimatedValue(event.target.value)} />
            </label>
            <label>
              Value as of
              <input type="date" required value={asOfDate} disabled={busy}
                onChange={event => setAsOfDate(event.target.value)} />
            </label>
            <label>
              Source
              <input type="text" required minLength={2} maxLength={100}
                value={sourceName} disabled={busy}
                onChange={event => setSourceName(event.target.value)} />
            </label>
          </div>
          {error && <p className="error" role="alert">{error}</p>}
          <div className="valuation-edit-actions">
            <button type="submit" className="primary-button" disabled={busy}>
              {busy ? 'Saving…' : 'Save changes'}
            </button>
            <button type="button" className="text-button" disabled={busy} onClick={onCancel}>
              Cancel
            </button>
          </div>
        </form>
  );
}

export default function ValuationEditRow(props: Props) {
  return (
    <tr className="valuation-edit-row">
      <td colSpan={5}><ValuationEditForm {...props} /></td>
    </tr>
  );
}
