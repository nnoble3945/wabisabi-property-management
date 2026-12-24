'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { PropertyRecord } from '@/lib/properties';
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

type EquipmentProperty = Pick<PropertyRecord, 'PropertyId' | 'Name'>;

function EquipmentEditor({ propertyId, properties, asset, onClose, onSaved }: {
  propertyId: string;
  properties: EquipmentProperty[];
  asset?: PropertyAssetRecord;
  onClose: () => void;
  onSaved: (propertyId: string) => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const selectedPropertyId = asset?.PropertyId ?? String(fields.get('propertyId') ?? '');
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
      const response = await fetch('/api/properties/' + encodeURIComponent(selectedPropertyId) + '/assets', {
        method: asset ? 'PATCH' : 'POST',
        headers: { 'Content-Type':'application/json' },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        const failure = await response.json().catch(() => ({}));
        throw new Error(failure.error ?? 'Unable to save equipment.');
      }
      router.refresh();
      onSaved(selectedPropertyId);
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
        {!asset && <label>Property
          <select name="propertyId" defaultValue={propertyId} required>
            {properties.map(property => <option key={property.PropertyId} value={property.PropertyId}>{property.Name}</option>)}
          </select>
        </label>}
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

export default function PropertyEquipment({ initialPropertyId, properties, assets, tasks, canEdit }: {
  initialPropertyId: string;
  properties: EquipmentProperty[];
  assets: PropertyAssetRecord[];
  tasks: MaintenanceTaskRecord[];
  canEdit: boolean;
}) {
  const [propertyId, setPropertyId] = useState(initialPropertyId);
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const defaultPropertyId = propertyId || properties[0]?.PropertyId;
  const propertyNames = new Map(properties.map(property => [property.PropertyId, property.Name]));
  const visibleAssets = propertyId ? assets.filter(asset => asset.PropertyId === propertyId) : assets;
  const historyByAsset = new Map<string, MaintenanceTaskRecord[]>();
  for (const task of tasks) {
    if (!task.AssetId) continue;
    const history = historyByAsset.get(task.AssetId) ?? [];
    history.push(task);
    historyByAsset.set(task.AssetId, history);
  }

  return (
    <section className="panel maintenance-panel">
      <div className="panel-heading">
        <h2>Equipment register</h2>
        {canEdit && defaultPropertyId && !adding && <button type="button" className="primary-button"
          onClick={() => { setEditingId(null); setAdding(true); }}>Add equipment</button>}
      </div>
      {canEdit && adding && defaultPropertyId && <EquipmentEditor propertyId={defaultPropertyId}
        properties={properties} onClose={() => setAdding(false)}
        onSaved={selectedPropertyId => {
          if (propertyId) setPropertyId(selectedPropertyId);
          setAdding(false);
        }} />}
      {properties.length > 0 && <div className="maintenance-filters">
        <label>Property
          <select value={propertyId} onChange={event => {
            setPropertyId(event.target.value);
            setEditingId(null);
          }}>
            <option value="">All properties</option>
            {properties.map(property => <option key={property.PropertyId} value={property.PropertyId}>{property.Name}</option>)}
          </select>
        </label>
      </div>}
      {!adding && visibleAssets.length === 0 && <p className="maintenance-empty">
        {properties.length === 0 ? 'No properties available.' : 'No equipment recorded for this selection.'}
      </p>}
      {visibleAssets.length > 0 && <div className="maintenance-task-list">
        {visibleAssets.map(asset => {
          const history = historyByAsset.get(asset.AssetId) ?? [];
          return (
            <article className="property-equipment-card" key={asset.AssetId}>
              <div className="profile-edit-heading">
                <div>
                  <h3>{asset.Name}</h3>
                  <p>{asset.AssetType}{asset.IsArchived ? ' · Archived' : ''}</p>
                  <Link className="maintenance-task-property" href={'/properties/' + asset.PropertyId}>
                    {propertyNames.get(asset.PropertyId)}
                  </Link>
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
              {canEdit && editingId === asset.AssetId && <EquipmentEditor key={asset.AssetId}
                propertyId={asset.PropertyId} properties={properties} asset={asset}
                onClose={() => setEditingId(null)} onSaved={() => setEditingId(null)} />}
            </article>
          );
        })}
      </div>}
    </section>
  );
}
