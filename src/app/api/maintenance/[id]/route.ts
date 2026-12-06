import { NextResponse } from 'next/server';
import { isAuthorized } from '@/lib/auth';
import { databaseConfigured } from '@/lib/db';
import { isTransientSqlError } from '@/lib/sql-resilience.mjs';
import { updateMaintenanceTask } from '@/lib/maintenance';
import { maintenanceTaskInputSchema, propertyIdSchema } from '@/lib/schemas';

export const runtime = 'nodejs';
type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  if (!(await isAuthorized())) return NextResponse.json({ error:'Unauthorized' }, { status:401 });
  const { id } = await context.params;
  if (!propertyIdSchema.safeParse(id).success) return NextResponse.json({ error:'Invalid task ID' }, { status:400 });
  if (!databaseConfigured()) return NextResponse.json({ error:'Database not configured' }, { status:503 });
  let data: unknown;
  try { data = await request.json(); }
  catch { return NextResponse.json({ error:'Invalid JSON' }, { status:400 }); }
  const parsed = maintenanceTaskInputSchema.safeParse(data);
  if (!parsed.success) return NextResponse.json({ error:'Invalid maintenance task', details:parsed.error.flatten() }, { status:400 });
  try {
    const task = await updateMaintenanceTask(id, parsed.data);
    if (!task) return NextResponse.json({ error:'Task or property not found' }, { status:404 });
    return NextResponse.json({ task });
  } catch (error) {
    console.error('Maintenance update failed',error);
    return isTransientSqlError(error)
      ? NextResponse.json({ error:'Database temporarily unavailable. Retry shortly.' }, { status:503, headers:{ 'Retry-After':'10' } })
      : NextResponse.json({ error:'Unable to update maintenance task' }, { status:500 });
  }
}
