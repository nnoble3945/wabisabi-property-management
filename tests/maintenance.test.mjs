import assert from 'node:assert/strict';
import test from 'node:test';
import { filterMaintenance, isActiveTask, isOverdueTask, summarizeMaintenance } from '../src/lib/maintenance-summary.mjs';
import { readFileSync } from 'node:fs';

const task = (id, changes = {}) => ({
  TaskId:id, PropertyId:'home', Title:id, Status:'OPEN', DueDate:null, ...changes,
});
const today = '2026-12-05';

test('only open, in progress and blocked tasks are active', () => {
  assert.equal(isActiveTask(task('a')),true);
  assert.equal(isActiveTask(task('b',{Status:'IN_PROGRESS'})),true);
  assert.equal(isActiveTask(task('c',{Status:'BLOCKED'})),true);
  assert.equal(isActiveTask(task('d',{Status:'COMPLETED'})),false);
  assert.equal(isActiveTask(task('e',{Status:'CANCELLED'})),false);
});

test('due dates compare as ISO dates; today is not overdue', () => {
  assert.equal(isOverdueTask(task('old',{DueDate:'2026-12-04'}),today),true);
  assert.equal(isOverdueTask(task('today',{DueDate:today}),today),false);
  assert.equal(isOverdueTask(task('later',{DueDate:'2026-12-06'}),today),false);
  assert.equal(isOverdueTask(task('none'),today),false);
  assert.equal(isOverdueTask(task('finished',{DueDate:'2026-11-01',Status:'COMPLETED'}),today),false);
  assert.equal(isOverdueTask(task('cancelled',{DueDate:'2026-11-01',Status:'CANCELLED'}),today),false);
});

test('summary calculates active, overdue, completed and scheduled counts', () => {
  const tasks = [
    task('a',{DueDate:'2026-12-01'}),
    task('b',{DueDate:'2026-12-20',Status:'IN_PROGRESS'}),
    task('c',{Status:'BLOCKED'}),
    task('d',{DueDate:'2026-10-01',Status:'COMPLETED'}),
    task('e',{Status:'CANCELLED'}),
  ];
  assert.deepEqual(summarizeMaintenance(tasks,today),{
    total:5,active:3,overdue:1,completed:1,scheduled:2,
  });
  assert.deepEqual(summarizeMaintenance([],today),{
    total:0,active:0,overdue:0,completed:0,scheduled:0,
  });
});

test('register filters by property and status without mutating original tasks', () => {
  const tasks=[
    task('homeOverdue',{DueDate:'2026-12-01'}),
    task('rentalOpen',{PropertyId:'rental',Status:'OPEN'}),
    task('homeDone',{Status:'COMPLETED'}),
    task('rentalBlocked',{PropertyId:'rental',Status:'BLOCKED',DueDate:'2026-11-01'}),
  ];
  assert.deepEqual(filterMaintenance(tasks,{status:'ACTIVE',today}).map(t=>t.TaskId),
    ['homeOverdue','rentalOpen','rentalBlocked']);
  assert.deepEqual(filterMaintenance(tasks,{propertyId:'rental',status:'OVERDUE',today}).map(t=>t.TaskId),
    ['rentalBlocked']);
  assert.deepEqual(filterMaintenance(tasks,{status:'COMPLETED',today}).map(t=>t.TaskId),['homeDone']);
  assert.equal(filterMaintenance(tasks,{status:'ALL',today}).length,4);
  assert.equal(tasks.length,4);
});

const source = path => readFileSync(new URL(path,import.meta.url),'utf8');

test('maintenance endpoints require application authorization and validated requests', () => {
  const list = source('../src/app/api/maintenance/route.ts');
  const update = source('../src/app/api/maintenance/[id]/route.ts');
  for (const body of [list,update]) {
    assert.match(body,/await getWorkspaceContext\(\)/);
    assert.match(body,/databaseConfigured\(\)/);
    assert.match(body,/maintenanceTaskInputSchema\.safeParse/);
  }
  assert.match(update,/propertyIdSchema\.safeParse\(id\)/);
  assert.match(list,/propertyIdSchema\.safeParse\(propertyId\)/);
});

test('new maintenance navigation is wired to register and property profiles', () => {
  const nav=source('../src/components/Sidebar.tsx');
  const register=source('../src/app/maintenance/page.tsx');
  const profile=source('../src/app/properties/[id]/page.tsx');
  const dashboard=source('../src/app/page.tsx');
  assert.match(nav,/href="\/maintenance"/);
  assert.match(register,/<MaintenanceRegister /);
  assert.match(profile,/href=\{'\/maintenance\?propertyId=' \+ property\.PropertyId\}/);
  assert.match(dashboard,/href="\/maintenance" className="stat stat-link"/);
});

test('completion timestamp is set only for completed tasks and cleared on reopen', () => {
  const db=source('../src/lib/maintenance.ts');
  assert.match(db,/WHEN @Status = 'COMPLETED' THEN COALESCE\(t\.CompletedAt, SYSUTCDATETIME\(\)\)/);
  assert.match(db,/ELSE NULL END/);
  assert.match(db,/WHERE t\.TaskId = @TaskId/);
  assert.match(db,/p\.IsActive = 1/);
});

test('maintenance editor uses existing API with status and cost fields', () => {
  const ui=source('../src/components/MaintenanceRegister.tsx');
  assert.match(ui,/method:task \? 'PATCH' : 'POST'/);
  assert.match(ui,/estimatedCost:/);
  assert.match(ui,/actualCost:/);
  assert.match(ui,/Mark complete/);
  assert.match(ui,/Reopen/);
  assert.match(ui,/className="maintenance-filters"/);
});

test('recurrence requires a scheduled date and a valid custom interval', async () => {
  const { maintenanceTaskInputSchema, maintenanceStatusInputSchema } = await import('../src/lib/schemas.ts');
  const input = {
    propertyId: '00000000-0000-0000-0000-000000000001',
    title: 'Service HVAC',
    description: null,
    priority: 'MEDIUM',
    status: 'OPEN',
    dueDate: null,
    estimatedCost: null,
    actualCost: null,
  };
  assert.equal(maintenanceTaskInputSchema.safeParse(input).success, true);
  assert.equal(maintenanceTaskInputSchema.safeParse({ ...input, recurrence: { unit: 'MONTH', every: 3 } }).success, false);

  const dated = { ...input, dueDate: '2026-10-31' };
  for (const recurrence of [{ unit: 'MONTH', every: 3 }, { unit: 'MONTH', every: 6 },
    { unit: 'MONTH', every: 12 }, { unit: 'WEEKS', every: 2 }, null]) {
    assert.equal(maintenanceTaskInputSchema.safeParse({ ...dated, recurrence }).success, true);
  }
  for (const recurrence of [{ unit: 'WEEKS', every: 0 }, { unit: 'MONTH', every: 1.5 },
    { unit: 'MONTH', every: 121 }, { unit: 'DAYS', every: 2 }]) {
    assert.equal(maintenanceTaskInputSchema.safeParse({ ...dated, recurrence }).success, false);
  }
  assert.equal(maintenanceStatusInputSchema.safeParse({ status: 'COMPLETED' }).success, true);
  assert.equal(maintenanceStatusInputSchema.safeParse({ status: 'COMPLETED', dueDate: null }).success, false);
});

test('task completion and next occurrence share a transaction and a unique predecessor', () => {
  const db = source('../src/lib/maintenance.ts');
  const migration = source('../sql/005_maintenance_recurrence.sql');
  const ui = source('../src/components/MaintenanceRegister.tsx');

  assert.equal(db.match(/query<MaintenanceTaskRecord>\(saveTaskBatch/g)?.length, 2);
  assert.match(db, /BEGIN TRANSACTION;[\s\S]*\$\{write\}[\s\S]*\$\{insertNextOccurrence\}[\s\S]*COMMIT TRANSACTION/);
  assert.match(db, /changed\.WasCompleted = 0/);
  assert.match(db, /nextTask\.PreviousTaskId = t\.TaskId/);
  assert.match(migration, /CREATE UNIQUE INDEX UX_MaintenanceTask_PreviousTask[\s\S]*WHERE PreviousTaskId IS NOT NULL/);
  assert.match(db, /DATEADD\(week, t\.RepeatEvery, t\.DueDate\)/);
  assert.match(db, /LEAST\(t\.RepeatDay, DAY\(EOMONTH\(nextMonth\.StartDate\)\)\)/);
  assert.match(db, /DATEFROMPARTS\(YEAR\(t\.DueDate\), MONTH\(t\.DueDate\), 1\)/);
  assert.match(ui, /body:JSON\.stringify\(\{ status:next \}\)/);
});

test('cancelled tasks have their own filter and remain in All tasks', () => {
  const cancelled = task('cancelled', { Status:'CANCELLED', DueDate:'2026-12-01' });
  const open = task('open', { DueDate:'2026-12-01' });
  const tasks = [cancelled,open];
  assert.deepEqual(filterMaintenance(tasks, { status:'CANCELLED', today }), [cancelled]);
  assert.deepEqual(filterMaintenance(tasks, { status:'ACTIVE', today }), [open]);
  assert.deepEqual(filterMaintenance(tasks, { status:'OVERDUE', today }), [open]);
  assert.deepEqual(filterMaintenance(tasks, { status:'ALL', today }), tasks);
});

test('deleting one task preserves its follow-up and the recurrence generation record', () => {
  const route = source('../src/app/api/maintenance/[id]/route.ts').split('export async function DELETE')[1];
  const db = source('../src/lib/maintenance.ts');
  const deletion = db.split('export async function deleteMaintenanceTask')[1];
  const migration = source('../sql/006_maintenance_task_deletion.sql');
  const ui = source('../src/components/MaintenanceRegister.tsx');

  assert.match(route, /getWorkspaceContext[\s\S]*canWrite\(auth\)[\s\S]*propertyIdSchema\.safeParse\(id\)[\s\S]*deleteMaintenanceTask\(id, auth\)/);
  assert.match(deletion, /propertyScopeSQL[\s\S]*HasGeneratedFollowUp = 1[\s\S]*SET PreviousTaskId = NULL[\s\S]*DELETE FROM dbo\.MaintenanceTask WHERE TaskId = @Target[\s\S]*COMMIT TRANSACTION/);
  assert.match(db, /t\.HasGeneratedFollowUp = 0[\s\S]*UPDATE t SET HasGeneratedFollowUp = 1/);
  assert.match(migration, /followUp\.PreviousTaskId = t\.TaskId/);
  assert.match(ui, /window\.confirm\([\s\S]*method:'DELETE'/);
  assert.match(ui, /<option value="CANCELLED">Cancelled<\/option>/);
});

test('priority filters combine with property and status and preserve display order', () => {
  const low = task('low', { Priority:'LOW', DueDate:'2026-12-02' });
  const high = task('high', { Priority:'HIGH', DueDate:'2026-12-04' });
  const olderHigh = task('olderHigh', { Priority:'HIGH', DueDate:'2026-12-01' });
  const other = task('other', { PropertyId:'rental', Priority:'HIGH', DueDate:'2026-12-03' });
  const cancelled = task('cancelledHigh', { Priority:'HIGH', Status:'CANCELLED', DueDate:'2026-12-01' });
  const tasks = [low,high,olderHigh,other,cancelled];
  assert.deepEqual(filterMaintenance(tasks, { propertyId:'home', status:'OVERDUE', priority:'HIGH', today }), [high,olderHigh]);
  assert.deepEqual(filterMaintenance(tasks, { priority:'HIGH', status:'CANCELLED', today }), [cancelled]);
  assert.deepEqual(filterMaintenance(tasks, { priority:'', status:'ALL', today }), tasks);
});
