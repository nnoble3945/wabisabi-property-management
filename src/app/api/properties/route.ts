import { NextResponse } from 'next/server';
import { getWorkspaceContext, canWrite } from '@/lib/auth';
import { isTransientSqlError } from '@/lib/sql-resilience.mjs';
import { databaseConfigured } from '@/lib/db';
import { createProperty, listProperties } from '@/lib/properties';
import { createPropertySchema } from '@/lib/schemas';

export const runtime = 'nodejs';

export async function GET() {
  const auth = await getWorkspaceContext();
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!databaseConfigured()) return NextResponse.json({ error: 'Database not configured' }, { status: 503 });
  try {
    return NextResponse.json({ properties: await listProperties(auth) });
  } catch (error) {
    console.error('Property query failed', error);
    if (isTransientSqlError(error)) {
      return NextResponse.json({ error: 'Database temporarily unavailable. Please retry shortly.' }, { status: 503, headers: { 'Retry-After': '10' } });
    }
    return NextResponse.json({ error: 'Unable to load properties' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = await getWorkspaceContext();
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!databaseConfigured()) return NextResponse.json({ error: 'Database not configured' }, { status: 503 });

  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }); }
  const parsed = createPropertySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid property data', details: parsed.error.flatten() }, { status: 400 });
  }
  try {
    if (!canWrite(auth) || auth.accessMode !== 'ALL') return NextResponse.json({ error:'Forbidden' }, { status:403 });
    const property = await createProperty(parsed.data,auth);
    return NextResponse.json({ property }, { status: 201 });
  } catch (error) {
    console.error('Property insert failed', error);
    if (isTransientSqlError(error)) {
      return NextResponse.json({ error: 'Database temporarily unavailable. Please retry shortly.' }, { status: 503, headers: { 'Retry-After': '10' } });
    }
    return NextResponse.json({ error: 'Unable to create property' }, { status: 500 });
  }
}
