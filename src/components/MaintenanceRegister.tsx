'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { PropertyRecord } from '@/lib/properties';
import type { MaintenanceTaskRecord, MaintenancePriority, MaintenanceStatus } from '@/lib/maintenance';
import { filterMaintenance, isOverdueTask, summarizeMaintenance } from '@/lib/maintenance-summary.mjs';
import { money } from '@/lib/labels.mjs';

type Draft = {
  propertyId:string; title:string; description:string; priority:MaintenancePriority;
  status:MaintenanceStatus; dueDate:string; estimatedCost:string; actualCost:string;
};
const statusOptions: {value:MaintenanceStatus; label:string}[] = [
  { value:'OPEN', label:'Open' }, { value:'IN_PROGRESS', label:'In progress' },
  { value:'BLOCKED', label:'Blocked' }, { value:'COMPLETED', label:'Completed' },
  { value:'CANCELLED', label:'Cancelled' },
];
const statusLabels = Object.fromEntries(statusOptions.map(x => [x.value, x.label])) as Record<MaintenanceStatus,string>;
const priorityOptions: MaintenancePriority[] = ['LOW','MEDIUM','HIGH','URGENT'];

function startingDraft(propertyId:string, task?:MaintenanceTaskRecord):Draft {
  return {
    propertyId:task?.PropertyId ?? propertyId,
    title:task?.Title ?? '',
    description:task?.Description ?? '',
    priority:task?.Priority ?? 'MEDIUM',
    status:task?.Status ?? 'OPEN',
    dueDate:task?.DueDate ?? '',
    estimatedCost:task?.EstimatedCost == null ? '' : String(task.EstimatedCost),
    actualCost:task?.ActualCost == null ? '' : String(task.ActualCost),
  };
}
function payloadFromDraft(draft:Draft) {
  return {
    ...draft, description:draft.description.trim() || null,
    dueDate:draft.dueDate || null,
    estimatedCost:draft.estimatedCost === '' ? null : Number(draft.estimatedCost),
    actualCost:draft.actualCost === '' ? null : Number(draft.actualCost),
  };
}
const formatDate = (date:string) => new Date(date + 'T00:00:00Z')
  .toLocaleDateString('en-US',{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'});
const cost = (amount:number|null) => amount === null ? 'Not recorded' : money(amount);

function TaskEditor({
  properties, propertyId, task, onCancel, onSaved,
}: {
  properties:PropertyRecord[]; propertyId:string; task?:MaintenanceTaskRecord;
  onCancel:()=>void; onSaved:()=>void;
}) {
  const [draft,setDraft] = useState<Draft>(() => startingDraft(propertyId,task));
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState<string|null>(null);

  async function save(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(task ? '/api/maintenance/' + encodeURIComponent(task.TaskId) : '/api/maintenance',{
        method:task ? 'PATCH' : 'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify(payloadFromDraft(draft)),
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
          <select required value={draft.propertyId} onChange={e=>setDraft(p=>({...p,propertyId:e.target.value}))}>
            {properties.map(p=><option key={p.PropertyId} value={p.PropertyId}>{p.Name}</option>)}
          </select>
        </label>
        <label>Due date
          <input type="date" value={draft.dueDate} onChange={e=>setDraft(p=>({...p,dueDate:e.target.value}))}/>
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
  tasks, properties, today, initialPropertyId = '',
}: {
  tasks:MaintenanceTaskRecord[]; properties:PropertyRecord[]; today:string; initialPropertyId?:string;
}) {
  const router = useRouter();
  const [propertyId,setPropertyId] = useState(initialPropertyId);
  const [status,setStatus] = useState('ACTIVE');
  const [adding,setAdding] = useState(false);
  const [editingId,setEditingId] = useState<string|null>(null);
  const [busyId,setBusyId] = useState<string|null>(null);
  const [actionError,setActionError] = useState<string|null>(null);
  const summary = summarizeMaintenance(tasks,today);
  const visible = filterMaintenance(tasks,{propertyId,status,today});
  const defaultProperty = propertyId || properties[0]?.PropertyId || '';

  async function changeStatus(task:MaintenanceTaskRecord,next:MaintenanceStatus) {
    if (busyId) return;
    setBusyId(task.TaskId);
    setActionError(null);
    try {
      const response = await fetch('/api/maintenance/' + encodeURIComponent(task.TaskId),{
        method:'PATCH',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({
          propertyId:task.PropertyId, title:task.Title, description:task.Description,
          priority:task.Priority, status:next, dueDate:task.DueDate,
          estimatedCost:task.EstimatedCost, actualCost:task.ActualCost,
        }),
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

  return (
    <div className="maintenance-register">
      <section className="maintenance-metrics" aria-label="Maintenance summary">
        <div><span>Active tasks</span><strong>{summary.active}</strong></div>
        <div><span>Overdue</span><strong>{summary.overdue}</strong></div>
        <div><span>Completed</span><strong>{summary.completed}</strong></div>
      </section>

      <section className="panel maintenance-panel">
        <div className="panel-heading">
          <div><h2>Maintenance register</h2>
            <p>Plan repairs, track progress and keep a record of completed work across your properties.</p>
          </div>
          {!adding && properties.length > 0 && (
            <button className="primary-button" type="button" onClick={()=>{setEditingId(null);setAdding(true);}}>
              + Add task
            </button>
          )}
        </div>
        {adding && (
          <TaskEditor key={'new-' + defaultProperty} properties={properties} propertyId={defaultProperty}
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
              <option value="ALL">All tasks</option>
            </select>
          </label>
        </div>

        {actionError && <p className="notice error" role="alert">{actionError}</p>}
        {properties.length === 0
          ? <p className="maintenance-empty">Create a property first to start tracking maintenance.</p>
          : visible.length === 0
            ? <p className="maintenance-empty">No maintenance tasks match these filters.</p>
            : <div className="maintenance-task-list">
                {visible.map(task=>(
                  <article key={task.TaskId} className="maintenance-task-card">
                    <div className="maintenance-task-heading">
                      <div className="maintenance-task-title">
                        <h3>{task.Title}</h3>
                        <Link href={'/properties/' + task.PropertyId}>{task.PropertyName}</Link>
                      </div>
                      <div className="maintenance-badges">
                        <span className={'maintenance-priority priority-' + task.Priority.toLowerCase()}>{task.Priority.toLowerCase()}</span>
                        <span className={'maintenance-status status-' + task.Status.toLowerCase()}>{statusLabels[task.Status]}</span>
                      </div>
                    </div>
                    {task.Description && <p className="maintenance-description">{task.Description}</p>}
                    <dl className="maintenance-detail-grid">
                      <div><dt>Due</dt><dd className={isOverdueTask(task,today)?'maintenance-due-overdue':undefined}>
                        {task.DueDate ? formatDate(task.DueDate) : 'No due date'}
                        {isOverdueTask(task,today) ? ' · Overdue' : ''}
                      </dd></div>
                      <div><dt>Estimated cost</dt><dd>{cost(task.EstimatedCost)}</dd></div>
                      <div><dt>Actual cost</dt><dd>{cost(task.ActualCost)}</dd></div>
                      {task.CompletedAt && <div><dt>Completed</dt><dd>{formatDate(task.CompletedAt.slice(0,10))}</dd></div>}
                    </dl>
                    {editingId === task.TaskId
                      ? <TaskEditor key={task.TaskId} properties={properties} propertyId={task.PropertyId}
                          task={task} onCancel={()=>setEditingId(null)}
                          onSaved={()=>{setEditingId(null);router.refresh();}}/>
                      : <div className="maintenance-task-actions">
                          <button className="text-button" type="button" disabled={busyId !== null || adding}
                            onClick={()=>setEditingId(task.TaskId)}>Edit</button>
                          {task.Status !== 'COMPLETED' && task.Status !== 'CANCELLED' && (
                            <button className="primary-button" type="button" disabled={busyId !== null || adding}
                              onClick={()=>void changeStatus(task,'COMPLETED')}>
                              {busyId === task.TaskId ? 'Saving…' : 'Mark complete'}
                            </button>
                          )}
                          {task.Status === 'COMPLETED' && (
                            <button className="text-button" type="button" disabled={busyId !== null || adding}
                              onClick={()=>void changeStatus(task,'OPEN')}>Reopen</button>
                          )}
                        </div>}
                  </article>
                ))}
              </div>
        }
      </section>
    </div>
  );
}
