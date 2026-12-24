'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { PropertyAssetRecord } from '@/lib/property-assets';
import type { MaintenanceTaskRecord, MaintenanceStatus } from '@/lib/maintenance';

const statusLabels: Record<MaintenanceStatus, string> = {
  OPEN: 'Open',
  IN_PROGRESS: 'In progress',
  BLOCKED: 'Blocked',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
};

function formatDate(date: string) {
  return new Date(date.slice(0, 10) + 'T00:00:00Z').toLocaleDateString('en-US', { timeZone:'UTC' });
}

function EquipmentEditor({ propertyId, asset, onClose }: {
  propertyId: string;
  asset?: PropertyAssetRecord;
  onClose: () => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const installedOn = String(fields.get('installedOn') || '') || null;
    const warrantyExpiresOn = String(fields.get('warrantyExpiresOn') || '') || null;
    const life = fields.get('usefulLifeYears');
    if (installedOn && warrantyExpiresOn && warrantyExpiresOn < installedOn) {
      setError('Warranty expiration must be on or after installation.');
      return;
    }

    const body = {
      name: fields.get('name'),
      assetType: fields.get('assetType'),
      installedOn,
      warrantyExpiresOn,
      usefulLifeYears: life ? Number(life) : null,
      ...(asset ? { assetId:asset.AssetId, isArchived:fields.get('status') === 'archived' } : {}),
    };
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/properties/' + encodeURIComponent(propertyId) + '/assets', {
        method: asset ? 'PATCH' : 'POST',
        headers: { 'Content-Type':'application/json' },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        const failure = await response.json().catch(() => ({}));
        throw new Error(failure.error ?? 'Unable to save equipment.');
      }
      router.refresh();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save equipment.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="maintenance-editor" onSubmit={save}>
      <div className="maintenance-editor-heading"><h3>{asset ? 'Edit equipment' : 'Add equipment'}</h3></div>
      <div className="maintenance-form-grid">
        <label>Name
          <input name="name" required maxLength={120} defaultValue={asset?.Name} placeholder="e.g. Main water heater" />
        </label>
        <label>Type
          <input name="assetType" required maxLength={80} defaultValue={asset?.AssetType} placeholder="e.g. Plumbing" />
        </label>
        <label>Installed on
          <input name="installedOn" type="date" defaultValue={asset?.InstalledOn ?? ''} />
        </label>
        <label>Warranty expires
          <input name="warrantyExpiresOn" type="date" defaultValue={asset?.WarrantyExpiresOn ?? ''} />
        </label>
        <label>Estimated useful life (years)
          <input name="usefulLifeYears" type="number" min="1" max="200" step="1" defaultValue={asset?.UsefulLifeYears ?? ''} />
        </label>
        {asset && <label>Status
          <select name="status" defaultValue={asset.IsArchived ? 'archived' : 'active'}>
            <option value="active">Active</option>
            <option value="archived">Archived</option>
          </select>
        </label>}
      </div>
      {error && <p className="notice error" role="alert">{error}</p>}
      <div className="maintenance-editor-actions">
        <button type="submit" className="primary-button" disabled={busy}>{busy ? 'Saving…' : 'Save equipment'}</button>
        <button type="button" className="text-button" disabled={busy} onClick={onClose}>Cancel</button>
      </div>
    </form>
  );
}

export default function PropertyEquipment({ propertyId, assets, tasks, canEdit }: {
  propertyId: string;
  assets: PropertyAssetRecord[];
  tasks: MaintenanceTaskRecord[];
  canEdit: boolean;
}) {
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const historyByAsset = new Map<string, MaintenanceTaskRecord[]>();
  for (const task of tasks) {
    if (!task.AssetId) continue;
    const history = historyByAsset.get(task.AssetId) ?? [];
    history.push(task);
    historyByAsset.set(task.AssetId, history);
  }

  return (
    <section className="panel property-equipment">
      <div className="profile-edit-heading">
        <h2>Equipment &amp; warranties</h2>
        {canEdit && !adding && <button type="button" className="primary-button"
          onClick={() => { setEditingId(null); setAdding(true); }}>Add equipment</button>}
      </div>
      {adding && <EquipmentEditor propertyId={propertyId} onClose={() => setAdding(false)} />}
      {!adding && assets.length === 0 && <p>No equipment recorded.</p>}
      {assets.length > 0 && <div className="maintenance-task-list">
        {assets.map(asset => {
          const history = historyByAsset.get(asset.AssetId) ?? [];
          return (
            <article className="property-equipment-card" key={asset.AssetId}>
              <div className="profile-edit-heading">
                <div>
                  <h3>{asset.Name}</h3>
                  <p>{asset.AssetType}{asset.IsArchived ? ' · Archived' : ''}</p>
                </div>
                {canEdit && editingId !== asset.AssetId && <button type="button" className="text-button"
                  aria-label={'Edit ' + asset.Name}
                  onClick={() => { setAdding(false); setEditingId(asset.AssetId); }}>Edit</button>}
              </div>
              <dl className="maintenance-detail-grid">
                <div><dt>Installed</dt><dd>{asset.InstalledOn ? formatDate(asset.InstalledOn) : 'Not recorded'}</dd></div>
                <div><dt>Warranty expires</dt><dd>{asset.WarrantyExpiresOn ? formatDate(asset.WarrantyExpiresOn) : 'Not recorded'}</dd></div>
                <div><dt>Estimated useful life</dt><dd>{asset.UsefulLifeYears ? asset.UsefulLifeYears + (asset.UsefulLifeYears === 1 ? ' year' : ' years') : 'Not recorded'}</dd></div>
              </dl>
              <details className="property-equipment-history">
                <summary>Maintenance history ({history.length})</summary>
                {history.length === 0 ? <p>No linked maintenance tasks.</p> : <ul>
                  {history.map(task => <li key={task.TaskId}>
                    <strong>{task.Title}</strong> · {statusLabels[task.Status]}
                    {task.CompletedAt ? ' ' + formatDate(task.CompletedAt) : task.DueDate ? ' · Due ' + formatDate(task.DueDate) : ''}
                    {task.CompletionNotes && <div>{task.CompletionNotes}</div>}
                  </li>)}
                </ul>}
              </details>
              {editingId === asset.AssetId && <EquipmentEditor key={asset.AssetId}
                propertyId={propertyId} asset={asset} onClose={() => setEditingId(null)} />}
            </article>
          );
        })}
      </div>}
    </section>
  );
}
