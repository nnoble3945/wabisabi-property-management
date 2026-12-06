import { NextResponse } from 'next/server';
import { getWorkspaceContext, canAccessProperty } from '@/lib/auth';
import { isTransientSqlError } from '@/lib/sql-resilience.mjs';
import { databaseConfigured } from '@/lib/db';
import { editMortgage } from '@/lib/finances';
import { mortgageInputSchema, propertyIdSchema } from '@/lib/schemas';

export const runtime = 'nodejs';
type Context = { params: Promise<{ id: string; mortgageId: string }> };

export async function PATCH(request: Request, context: Context) {
  const auth = await getWorkspaceContext();
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id, mortgageId } = await context.params;
  if (!propertyIdSchema.safeParse(id).success || !propertyIdSchema.safeParse(mortgageId).success) {
    return NextResponse.json({ error: 'Invalid property or mortgage ID' }, { status: 400 });
  }
  if (!databaseConfigured()) return NextResponse.json({ error: 'Database not configured' }, { status: 503 });
  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }); }
  const parsed = mortgageInputSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'Invalid mortgage data', details: parsed.error.flatten() }, { status: 400 });
  try {
    if (!(await canAccessProperty(auth,id,true))) return NextResponse.json({ error:'Mortgage not found on this property' }, { status:404 });
    const mortgage = await editMortgage(id, mortgageId, parsed.data);
    if (!mortgage) return NextResponse.json({ error: 'Mortgage not found on this property' }, { status: 404 });
    return NextResponse.json({ mortgage });
  } catch (error) {
    console.error('Mortgage update failed', error);
    return isTransientSqlError(error)
      ? NextResponse.json({ error: 'Database temporarily unavailable. Please retry shortly.' }, { status: 503, headers: { 'Retry-After': '10' } })
      : NextResponse.json({ error: 'Unable to update mortgage' }, { status: 500 });
  }
}
