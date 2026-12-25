import { NextResponse } from 'next/server';
import { getWorkspaceContext, canWrite } from '@/lib/auth';
import { databaseConfigured } from '@/lib/db';
import { isTransientSqlError } from '@/lib/sql-resilience.mjs';
import { deleteMaintenanceTask, updateMaintenanceTask } from '@/lib/maintenance';
import { maintenanceStatusInputSchema, maintenanceTaskInputSchema, propertyIdSchema } from '@/lib/schemas';

export const runtime = 'nodejs';
type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  const auth = await getWorkspaceContext();
  if (!auth) return NextResponse.json({ error:'Unauthorized' }, { status:401 });
  const { id } = await context.params;
  if (!propertyIdSchema.safeParse(id).success) return NextResponse.json({ error:'Invalid task ID' }, { status:400 });
  if (!databaseConfigured()) return NextResponse.json({ error:'Database not configured' }, { status:503 });
  let data: unknown;
  try { data = await request.json(); }
  catch { return NextResponse.json({ error:'Invalid JSON' }, { status:400 }); }
  const parsed = maintenanceTaskInputSchema.safeParse(data);
  const statusOnly = maintenanceStatusInputSchema.safeParse(data);
  const update = parsed.success ? parsed.data : statusOnly.data;
  if (!update) return NextResponse.json({ error:'Invalid maintenance task', details:parsed.error?.flatten() }, { status:400 });
  try {
    if (!canWrite(auth)) return NextResponse.json({ error:'Forbidden' }, { status:403 });
    const task = await updateMaintenanceTask(id, update,auth);
    if (!task) return NextResponse.json({ error:'Task, property, or equipment unavailable' }, { status:404 });
    return NextResponse.json({ task });
  } catch (error) {
    console.error('Maintenance update failed',error);
    return isTransientSqlError(error)
      ? NextResponse.json({ error:'Database temporarily unavailable. Retry shortly.' }, { status:503, headers:{ 'Retry-After':'10' } })
      : NextResponse.json({ error:'Unable to update maintenance task' }, { status:500 });
  }
}

export async function DELETE(_request: Request, context: Context) {
  const auth = await getWorkspaceContext();
  if (!auth) return NextResponse.json({ error:'Unauthorized' }, { status:401 });
  if (!canWrite(auth)) return NextResponse.json({ error:'Forbidden' }, { status:403 });
  const { id } = await context.params;
  if (!propertyIdSchema.safeParse(id).success) return NextResponse.json({ error:'Invalid task ID' }, { status:400 });
  if (!databaseConfigured()) return NextResponse.json({ error:'Database not configured' }, { status:503 });
  try {
    if (!await deleteMaintenanceTask(id, auth))
      return NextResponse.json({ error:'Task not found' }, { status:404 });
    return new NextResponse(null, { status:204 });
  } catch (error) {
    console.error('Maintenance delete failed', error);
    return isTransientSqlError(error)
      ? NextResponse.json({ error:'Database temporarily unavailable. Retry shortly.' }, { status:503, headers:{ 'Retry-After':'10' } })
      : NextResponse.json({ error:'Unable to delete maintenance task' }, { status:500 });
  }
}
