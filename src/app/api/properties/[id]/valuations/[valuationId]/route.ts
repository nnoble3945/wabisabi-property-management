import { NextResponse } from 'next/server';
import { getWorkspaceContext, canAccessProperty } from '@/lib/auth';
import { isTransientSqlError } from '@/lib/sql-resilience.mjs';
import { databaseConfigured } from '@/lib/db';
import { deleteValuation, editValuation } from '@/lib/finances';
import { propertyIdSchema, valuationInputSchema } from '@/lib/schemas';

export const runtime = 'nodejs';
type Context = { params: Promise<{ id: string; valuationId: string }> };

export async function DELETE(_request: Request, context: Context) {
  const auth = await getWorkspaceContext();
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id, valuationId } = await context.params;
  if (!propertyIdSchema.safeParse(id).success || !propertyIdSchema.safeParse(valuationId).success) {
    return NextResponse.json({ error: 'Invalid property or valuation ID' }, { status: 400 });
  }
  if (!databaseConfigured()) return NextResponse.json({ error: 'Database not configured' }, { status: 503 });

  try {
    if (!(await canAccessProperty(auth,id,true))) return NextResponse.json({ error:'Valuation not found on this property' }, { status:404 });
    const deleted = await deleteValuation(id, valuationId);
    if (!deleted) return NextResponse.json({ error: 'Valuation not found on this property' }, { status: 404 });
    return new Response(null, { status: 204 });
  } catch (error) {
    console.error('Property valuation deletion failed', error);
    return isTransientSqlError(error)
      ? NextResponse.json({ error: 'Database temporarily unavailable. Please retry shortly.' }, { status: 503, headers: { 'Retry-After': '10' } })
      : NextResponse.json({ error: 'Unable to delete property valuation' }, { status: 500 });
  }
}

export async function PATCH(request: Request, context: Context) {
  const auth = await getWorkspaceContext();
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id, valuationId } = await context.params;
  if (!propertyIdSchema.safeParse(id).success || !propertyIdSchema.safeParse(valuationId).success) {
    return NextResponse.json({ error: 'Invalid property or valuation ID' }, { status: 400 });
  }
  if (!databaseConfigured()) return NextResponse.json({ error: 'Database not configured' }, { status: 503 });

  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }); }
  const parsed = valuationInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid value estimate', details: parsed.error.flatten() }, { status: 400 });
  }

  try {
    if (!(await canAccessProperty(auth,id,true))) return NextResponse.json({ error:'Valuation not found on this property' }, { status:404 });
    const valuation = await editValuation(id, valuationId, parsed.data);
    if (!valuation) return NextResponse.json({ error: 'Valuation not found on this property' }, { status: 404 });
    return NextResponse.json({ valuation });
  } catch (error) {
    console.error('Property valuation update failed', error);
    return isTransientSqlError(error)
      ? NextResponse.json({ error: 'Database temporarily unavailable. Please retry shortly.' }, { status: 503, headers: { 'Retry-After': '10' } })
      : NextResponse.json({ error: 'Unable to update property valuation' }, { status: 500 });
  }
}
