'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { PropertyAssetRecord } from '@/lib/property-assets';
import type { PropertyRecord } from '@/lib/properties';
import type { MaintenanceTaskRecord, MaintenancePriority, MaintenanceStatus } from '@/lib/maintenance';
import { filterMaintenance, isActiveTask, isOverdueTask, summarizeMaintenance } from '@/lib/maintenance-summary.mjs';
import { money } from '@/lib/labels.mjs';

type RepeatOption = 'NONE' | 'QUARTERLY' | 'SEMIANNUAL' | 'ANNUAL' | 'CUSTOM';
type RepeatUnit = NonNullable<MaintenanceTaskRecord['RepeatUnit']>;
const repeatMonths = { QUARTERLY: 3, SEMIANNUAL: 6, ANNUAL: 12 } as const;

type Draft = {
  propertyId:string; assetId:string; title:string; description:string; priority:MaintenancePriority;
  status:MaintenanceStatus; dueDate:string; estimatedCost:string; actualCost:string;
  repeat:RepeatOption; repeatUnit:RepeatUnit; repeatEvery:string; completionNotes:string;
};
const statusOptions: {value:MaintenanceStatus; label:string}[] = [
  { value:'OPEN', label:'Open' }, { value:'IN_PROGRESS', label:'In progress' },
  { value:'BLOCKED', label:'Blocked' }, { value:'COMPLETED', label:'Completed' },
  { value:'CANCELLED', label:'Cancelled' },
];
const statusLabels = Object.fromEntries(statusOptions.map(x => [x.value, x.label])) as Record<MaintenanceStatus,string>;
const priorityOptions: MaintenancePriority[] = ['LOW','MEDIUM','HIGH','URGENT'];

function startingDraft(propertyId:string, task?:MaintenanceTaskRecord):Draft {
  const preset = task?.RepeatUnit === 'MONTH'
    ? (Object.keys(repeatMonths) as Array<keyof typeof repeatMonths>)
      .find(key => repeatMonths[key] === task.RepeatEvery)
    : undefined;
  return {
    propertyId:task?.PropertyId ?? propertyId,
    assetId:task?.AssetId ?? '',
    title:task?.Title ?? '',
    description:task?.Description ?? '',
    priority:task?.Priority ?? 'MEDIUM',
    status:task?.Status ?? 'OPEN',
    dueDate:task?.DueDate ?? '',
    estimatedCost:task?.EstimatedCost == null ? '' : String(task.EstimatedCost),
    actualCost:task?.ActualCost == null ? '' : String(task.ActualCost),
    repeat:task?.RepeatUnit ? preset ?? 'CUSTOM' : 'NONE',
    repeatUnit:task?.RepeatUnit ?? 'MONTH',
    repeatEvery:String(task?.RepeatEvery ?? 1),
    completionNotes:task?.CompletionNotes ?? '',
  };
}
function payloadFromDraft(draft:Draft, canEditRecurrence:boolean) {
  const { repeat, repeatUnit, repeatEvery, completionNotes, ...task } = draft;
  const recurrence = repeat === 'NONE' ? null
    : repeat === 'CUSTOM' ? { unit:repeatUnit, every:Number(repeatEvery) }
    : { unit:'MONTH', every:repeatMonths[repeat] };
  return {
    ...task, assetId:draft.assetId || null, description:draft.description.trim() || null,
    completionNotes:completionNotes.trim() || null,
    ...(canEditRecurrence ? { recurrence } : {}),
    dueDate:draft.dueDate || null,
    estimatedCost:draft.estimatedCost === '' ? null : Number(draft.estimatedCost),
    actualCost:draft.actualCost === '' ? null : Number(draft.actualCost),
  };
}
const formatDate = (date:string) => new Date(date + 'T00:00:00Z')
  .toLocaleDateString('en-US',{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'});
const cost = (amount:number|null) => amount === null ? 'Not recorded' : money(amount);

function TaskEditor({
  properties, assets, propertyId, task, onCancel, onSaved,
}: {
  properties:PropertyRecord[]; assets:PropertyAssetRecord[]; propertyId:string; task?:MaintenanceTaskRecord;
  onCancel:()=>void; onSaved:()=>void;
}) {
  const [draft,setDraft] = useState<Draft>(() => startingDraft(propertyId,task));
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState<string|null>(null);
  const canEditRecurrence = task?.Status !== 'COMPLETED';
  const equipmentOptions = assets.filter(asset => asset.PropertyId === draft.propertyId
    && (!asset.IsArchived || asset.AssetId === task?.AssetId));

  async function save(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(task ? '/api/maintenance/' + encodeURIComponent(task.TaskId) : '/api/maintenance',{
        method:task ? 'PATCH' : 'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify(payloadFromDraft(draft,canEditRecurrence)),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error ?? 'Unable to save task');
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save task');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="maintenance-editor" onSubmit={save}>
      <div className="maintenance-editor-heading">
        <h3>{task ? 'Edit maintenance task' : 'New maintenance task'}</h3>
        <button className="text-button" type="button" onClick={onCancel} disabled={busy}>Cancel</button>
      </div>
      <div className="maintenance-form-grid">
        <label className="maintenance-full-width">Task title
          <input required maxLength={200} minLength={2} value={draft.title}
            onChange={e=>setDraft(p=>({...p,title:e.target.value}))} placeholder="e.g. Service HVAC"/>
        </label>
        <label>Property
          <select required value={draft.propertyId} onChange={e=>setDraft(p=>({...p,propertyId:e.target.value,assetId:''}))}>
            {properties.map(p=><option key={p.PropertyId} value={p.PropertyId}>{p.Name}</option>)}
          </select>
        </label>
        <label>Equipment
          <select value={draft.assetId} onChange={e=>setDraft(p=>({...p,assetId:e.target.value}))}>
            <option value="">None</option>
            {equipmentOptions.map(asset=><option key={asset.AssetId} value={asset.AssetId}>
              {asset.Name}{asset.IsArchived ? ' (archived)' : ''}
            </option>)}
          </select>
        </label>
        <label>Due date
          <input type="date" required={draft.repeat !== 'NONE'} value={draft.dueDate} onChange={e=>setDraft(p=>({...p,dueDate:e.target.value}))}/>
        </label>
        <label>Priority
          <select value={draft.priority} onChange={e=>setDraft(p=>({...p,priority:e.target.value as MaintenancePriority}))}>
            {priorityOptions.map(x=><option key={x} value={x}>{x.charAt(0)+x.slice(1).toLowerCase()}</option>)}
          </select>
        </label>
        <label>Status
          <select value={draft.status} onChange={e=>setDraft(p=>({...p,status:e.target.value as MaintenanceStatus}))}>
            {statusOptions.map(x=><option key={x.value} value={x.value}>{x.label}</option>)}
          </select>
        </label>
        {canEditRecurrence && <label>Repeat
          <select value={draft.repeat} onChange={e=>setDraft(p=>({...p,repeat:e.target.value as RepeatOption}))}>
            <option value="NONE">Does not repeat</option>
            <option value="QUARTERLY">Quarterly</option>
            <option value="SEMIANNUAL">Every 6 months</option>
            <option value="ANNUAL">Annually</option>
            <option value="CUSTOM">Custom interval</option>
          </select>
        </label>}
        {canEditRecurrence && draft.repeat === 'CUSTOM' && <>
          <label>Repeat every
            <input type="number" required min="1" max={draft.repeatUnit === 'WEEKS' ? 520 : 120} step="1"
              value={draft.repeatEvery} onChange={e=>setDraft(p=>({...p,repeatEvery:e.target.value}))}/>
          </label>
          <label>Interval unit
            <select value={draft.repeatUnit} onChange={e=>setDraft(p=>({...p,repeatUnit:e.target.value as RepeatUnit}))}>
              <option value="WEEKS">Weeks</option>
              <option value="MONTH">Months</option>
            </select>
          </label>
        </>}
        <label>Estimated cost ($)
          <input type="number" min="0" step="0.01" value={draft.estimatedCost}
            onChange={e=>setDraft(p=>({...p,estimatedCost:e.target.value}))}/>
        </label>
        <label>Actual cost ($)
          <input type="number" min="0" step="0.01" value={draft.actualCost}
            onChange={e=>setDraft(p=>({...p,actualCost:e.target.value}))}/>
        </label>
        <label className="maintenance-full-width">Description / notes
          <textarea rows={3} maxLength={5000} value={draft.description}
            onChange={e=>setDraft(p=>({...p,description:e.target.value}))}
            placeholder="Inspection finding, repair scope, materials, or follow-up notes"/>
        </label>
        {(draft.status === 'COMPLETED' || draft.completionNotes) && <label className="maintenance-full-width">Completion notes
          <textarea rows={2} maxLength={5000} value={draft.completionNotes}
            onChange={e=>setDraft(p=>({...p,completionNotes:e.target.value}))}/>
        </label>}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="maintenance-editor-actions">
        <button type="submit" className="primary-button" disabled={busy}>
          {busy ? 'Saving…' : task ? 'Save changes' : 'Add maintenance task'}
        </button>
        <button type="button" className="text-button" onClick={onCancel} disabled={busy}>Cancel</button>
      </div>
    </form>
  );
}

export default function MaintenanceRegister({
  tasks, properties, assets, today, initialPropertyId = '', canEdit = true,
}: {
  tasks:MaintenanceTaskRecord[]; properties:PropertyRecord[]; assets:PropertyAssetRecord[]; today:string; initialPropertyId?:string; canEdit?:boolean;
}) {
  const router = useRouter();
  const [propertyId,setPropertyId] = useState(initialPropertyId);
  const [status,setStatus] = useState('ACTIVE');
  const [priority,setPriority] = useState('');
  const [view,setView] = useState<'detailed' | 'compact'>('compact');
  const [adding,setAdding] = useState(false);
  const [editingId,setEditingId] = useState<string|null>(null);
  const [busyId,setBusyId] = useState<string|null>(null);
  const [actionError,setActionError] = useState<string|null>(null);
  const summary = summarizeMaintenance(tasks,today);
  const visible = filterMaintenance(tasks,{propertyId,status,priority,today});
  const equipmentById = new Map(assets.map(asset => [asset.AssetId, asset]));
  const defaultProperty = propertyId || properties[0]?.PropertyId || '';

  async function changeStatus(task:MaintenanceTaskRecord,next:MaintenanceStatus) {
    if (busyId) return;
    setBusyId(task.TaskId);
    setActionError(null);
    try {
      const response = await fetch('/api/maintenance/' + encodeURIComponent(task.TaskId),{
        method:'PATCH',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({ status:next }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error ?? 'Unable to change status');
      }
      router.refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update task');
    } finally {
      setBusyId(null);
    }
  }

  async function deleteTask(task:MaintenanceTaskRecord) {
    if (busyId || !window.confirm('Permanently delete “' + task.Title + '”?')) return;
    setBusyId(task.TaskId);
    setActionError(null);
    try {
      const response = await fetch('/api/maintenance/' + encodeURIComponent(task.TaskId), { method:'DELETE' });
      if (!response.ok && response.status !== 404) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error ?? 'Unable to delete task');
      }
      router.refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to delete task');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="maintenance-register">
      <section className="maintenance-metrics" aria-label="Maintenance summary">
        <div><span>Active tasks</span><strong>{summary.active}</strong></div>
        <div><span>Overdue</span><strong>{summary.overdue}</strong></div>
        <div><span>Completed</span><strong>{summary.completed}</strong></div>
      </section>

      <section className="panel maintenance-panel">
        <div className="panel-heading">
          <div><h2>Maintenance register</h2></div>
          {canEdit && !adding && properties.length > 0 && (
            <button className="primary-button" type="button" onClick={()=>{setEditingId(null);setAdding(true);}}>
              Add task
            </button>
          )}
        </div>
        {adding && (
          <TaskEditor key={'new-' + defaultProperty} properties={properties} assets={assets} propertyId={defaultProperty}
            onCancel={()=>setAdding(false)} onSaved={()=>{setAdding(false);router.refresh();}}/>
        )}

        <div className="maintenance-filters">
          <label>Property
            <select value={propertyId} onChange={e=>setPropertyId(e.target.value)}>
              <option value="">All properties</option>
              {properties.map(p=><option key={p.PropertyId} value={p.PropertyId}>{p.Name}</option>)}
            </select>
          </label>
          <label>Show
            <select value={status} onChange={e=>setStatus(e.target.value)}>
              <option value="ACTIVE">Active</option>
              <option value="OVERDUE">Overdue</option>
              <option value="COMPLETED">Completed</option>
              <option value="CANCELLED">Cancelled</option>
              <option value="ALL">All tasks</option>
            </select>
          </label>
          <label>Priority
            <select value={priority} onChange={e=>setPriority(e.target.value)}>
              <option value="">All priorities</option>
              {priorityOptions.map(option=><option key={option} value={option}>
                {option.charAt(0) + option.slice(1).toLowerCase()}
              </option>)}
            </select>
          </label>
          <label>View
            <select value={view} onChange={e=>setView(e.target.value as typeof view)}>
              <option value="compact">Compact</option>
              <option value="detailed">Detailed</option>
            </select>
          </label>
        </div>

        {actionError && <p className="notice error" role="alert">{actionError}</p>}
        {properties.length === 0
          ? <p className="maintenance-empty">Create a property first to start tracking maintenance.</p>
          : visible.length === 0
            ? <p className="maintenance-empty">No maintenance tasks match these filters.</p>
            : <div className="maintenance-task-list">
                {visible.map(task=>{
                  const editing = editingId === task.TaskId && canEdit;
                  const overdue = isOverdueTask(task,today);
                  let dueStatus = '';
                  if (overdue) dueStatus = ' · Overdue';
                  else if (task.RepeatUnit && isActiveTask(task))
                    dueStatus = task.DueDate === today ? ' · Due today' : ' · Upcoming';

                  const equipment = task.AssetId ? equipmentById.get(task.AssetId) : undefined;
                  const propertyUrl = '/properties/' + task.PropertyId;
                  const dueValue = task.DueDate ? formatDate(task.DueDate) + dueStatus : 'No due date';

                  return (
                    <article key={task.TaskId} className={'maintenance-task-card maintenance-task-card--' + view}
                      aria-busy={busyId === task.TaskId}>
                      <div className="maintenance-task-title">
                        <h3>{task.Title}</h3>
                        <div className="maintenance-badges">
                          <span className={'maintenance-priority priority-' + task.Priority.toLowerCase()}>
                            {task.Priority.toLowerCase()}
                          </span>
                          <span className={'maintenance-status status-' + task.Status.toLowerCase()}>
                            {statusLabels[task.Status]}
                          </span>
                          {view === 'compact' && task.RepeatUnit && <span className="maintenance-status">Recurring</span>}
                        </div>
                      </div>
                      {task.Description && <p className="maintenance-task-description"
                        title={view === 'compact' ? task.Description : undefined}>{task.Description}</p>}
                      {view === 'compact' && <>
                        <div className="maintenance-task-property">
                          <Link href={propertyUrl}>{task.PropertyName}</Link>
                          {equipment && <div>{equipment.Name}</div>}
                        </div>
                        <div className={'maintenance-task-due' + (overdue ? ' maintenance-due-overdue' : '')}>
                          {task.DueDate ? 'Due ' + dueValue : dueValue}
                        </div>
                      </>}
                      {canEdit && !editing && <div className="maintenance-task-actions">
                        <button className="text-button" type="button" disabled={busyId !== null || adding}
                          onClick={()=>setEditingId(task.TaskId)}>Edit</button>
                        <select aria-label={'Change status for ' + task.Title} value="" disabled={busyId !== null || adding}
                          onChange={e=>{
                            if (e.target.value) void changeStatus(task,e.target.value as MaintenanceStatus);
                          }}>
                          <option value="">Change status</option>
                          {statusOptions.filter(option=>option.value !== task.Status).map(option=>{
                            let label = option.label;
                            if (option.value === 'COMPLETED') label = 'Mark complete';
                            if (option.value === 'CANCELLED') label = 'Cancel task';
                            if (option.value === 'OPEN' && !isActiveTask(task)) label = 'Reopen';
                            return <option key={option.value} value={option.value}>{label}</option>;
                          })}
                        </select>
                        <button className="maintenance-delete-button" type="button"
                          aria-label={'Delete ' + task.Title} title="Delete task" disabled={busyId !== null || adding}
                          onClick={()=>void deleteTask(task)}>
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                            strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"/>
                          </svg>
                        </button>
                      </div>}
                      {view === 'detailed' && <>
                        {task.CompletionNotes && <p className="maintenance-description">
                          <strong>Completion notes</strong> {task.CompletionNotes}
                        </p>}
                        <dl className="maintenance-detail-grid">
                          <div><dt>Property</dt><dd><Link href={propertyUrl}>{task.PropertyName}</Link></dd></div>
                          <div><dt>Due</dt><dd className={overdue ? 'maintenance-due-overdue' : undefined}>{dueValue}</dd></div>
                          {task.RepeatUnit && <div><dt>Repeats</dt><dd>
                            Every {task.RepeatEvery} {task.RepeatUnit === 'WEEKS'
                              ? task.RepeatEvery === 1 ? 'week' : 'weeks'
                              : task.RepeatEvery === 1 ? 'month' : 'months'}
                          </dd></div>}
                          {equipment && <div><dt>Equipment</dt><dd>{equipment.Name}</dd></div>}
                          <div><dt>Estimated cost</dt><dd>{cost(task.EstimatedCost)}</dd></div>
                          <div><dt>Actual cost</dt><dd>{cost(task.ActualCost)}</dd></div>
                          {task.CompletedAt && <div><dt>Completed</dt><dd>{formatDate(task.CompletedAt.slice(0,10))}</dd></div>}
                        </dl>
                      </>}
                      {editing && <TaskEditor key={task.TaskId} properties={properties} assets={assets} propertyId={task.PropertyId}
                        task={task} onCancel={()=>setEditingId(null)}
                        onSaved={()=>{setEditingId(null);router.refresh();}}/>}
                    </article>
                  );
                })}
              </div>
        }
      </section>
    </div>
  );
}
