import { NextResponse } from 'next/server';
import { getWorkspaceContext, canAccessProperty } from '@/lib/auth';
import { isTransientSqlError } from '@/lib/sql-resilience.mjs';
import { databaseConfigured } from '@/lib/db';
import { getProperty } from '@/lib/properties';
import { addMortgage, listMortgages } from '@/lib/finances';
import { mortgageInputSchema, propertyIdSchema } from '@/lib/schemas';

export const runtime = 'nodejs';
type Context = { params: Promise<{ id: string }> };
const errorResponse = (error: unknown) => isTransientSqlError(error)
  ? NextResponse.json({ error: 'Database temporarily unavailable. Please retry shortly.' }, { status: 503, headers: { 'Retry-After': '10' } })
  : NextResponse.json({ error: 'Unable to access mortgage records' }, { status: 500 });

export async function GET(_request: Request, context: Context) {
  const auth = await getWorkspaceContext();
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id } = await context.params;
  if (!propertyIdSchema.safeParse(id).success) return NextResponse.json({ error: 'Invalid property ID' }, { status: 400 });
  if (!databaseConfigured()) return NextResponse.json({ error: 'Database not configured' }, { status: 503 });
  try {
    if (!(await getProperty(id,auth))) return NextResponse.json({ error: 'Property not found' }, { status: 404 });
    return NextResponse.json({ mortgages: await listMortgages(id) });
  } catch (error) {
    console.error('Mortgage list failed', error);
    return errorResponse(error);
  }
}

export async function POST(request: Request, context: Context) {
  const auth = await getWorkspaceContext();
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id } = await context.params;
  if (!propertyIdSchema.safeParse(id).success) return NextResponse.json({ error: 'Invalid property ID' }, { status: 400 });
  if (!databaseConfigured()) return NextResponse.json({ error: 'Database not configured' }, { status: 503 });
  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }); }
  const parsed = mortgageInputSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'Invalid mortgage data', details: parsed.error.flatten() }, { status: 400 });
  try {
    if (!(await getProperty(id,auth))) return NextResponse.json({ error: 'Property not found' }, { status: 404 });
    if (!(await canAccessProperty(auth,id,true))) return NextResponse.json({ error:'Property not found' }, { status:404 });
    return NextResponse.json({ mortgage: await addMortgage(id, parsed.data) }, { status: 201 });
  } catch (error) {
    console.error('Mortgage creation failed', error);
    return errorResponse(error);
  }
}
