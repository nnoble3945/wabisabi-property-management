import { NextResponse } from 'next/server';
import { getWorkspaceContext, canWrite } from '@/lib/auth';
import { databaseConfigured } from '@/lib/db';
import { isTransientSqlError } from '@/lib/sql-resilience.mjs';
import { createMaintenanceTask, listMaintenanceTasks } from '@/lib/maintenance';
import { maintenanceTaskInputSchema, propertyIdSchema } from '@/lib/schemas';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  const auth = await getWorkspaceContext();
  if (!auth) return NextResponse.json({ error:'Unauthorized' }, { status:401 });
  if (!databaseConfigured()) return NextResponse.json({ error:'Database not configured' }, { status:503 });
  const propertyId = new URL(request.url).searchParams.get('propertyId') ?? undefined;
  if (propertyId && !propertyIdSchema.safeParse(propertyId).success)
    return NextResponse.json({ error:'Invalid property ID' }, { status:400 });
  try {
    return NextResponse.json({ tasks: await listMaintenanceTasks(auth,propertyId) });
  } catch (error) {
    console.error('Maintenance list failed',error);
    return isTransientSqlError(error)
      ? NextResponse.json({ error:'Database temporarily unavailable. Retry shortly.' }, { status:503, headers:{ 'Retry-After':'10' } })
      : NextResponse.json({ error:'Unable to load maintenance tasks' }, { status:500 });
  }
}

export async function POST(request: Request) {
  const auth = await getWorkspaceContext();
  if (!auth) return NextResponse.json({ error:'Unauthorized' }, { status:401 });
  if (!databaseConfigured()) return NextResponse.json({ error:'Database not configured' }, { status:503 });
  let data: unknown;
  try { data = await request.json(); }
  catch { return NextResponse.json({ error:'Invalid JSON' }, { status:400 }); }
  const parsed = maintenanceTaskInputSchema.safeParse(data);
  if (!parsed.success) return NextResponse.json({ error:'Invalid maintenance task', details:parsed.error.flatten() }, { status:400 });
  try {
    if (!canWrite(auth)) return NextResponse.json({ error:'Forbidden' }, { status:403 });
    const task = await createMaintenanceTask(parsed.data,auth);
    if (!task) return NextResponse.json({ error:'Property or equipment unavailable' }, { status:404 });
    return NextResponse.json({ task }, { status:201 });
  } catch (error) {
    console.error('Maintenance create failed',error);
    return isTransientSqlError(error)
      ? NextResponse.json({ error:'Database temporarily unavailable. Retry shortly.' }, { status:503, headers:{ 'Retry-After':'10' } })
      : NextResponse.json({ error:'Unable to create maintenance task' }, { status:500 });
  }
}
