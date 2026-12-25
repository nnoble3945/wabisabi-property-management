import { NextResponse } from 'next/server';
import { canWrite, getWorkspaceContext } from '@/lib/auth';
import { savePropertyAsset } from '@/lib/property-assets';
import { createPropertyAssetSchema, propertyIdSchema, updatePropertyAssetSchema } from '@/lib/schemas';
import { isTransientSqlError } from '@/lib/sql-resilience.mjs';

export const runtime = 'nodejs';
type Context = { params: Promise<{ id: string }> };

async function save(request: Request, context: Context, editing: boolean) {
  const auth = await getWorkspaceContext();
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!canWrite(auth)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const { id } = await context.params;
  if (!propertyIdSchema.safeParse(id).success)
    return NextResponse.json({ error: 'Invalid property ID' }, { status: 400 });

  let data: unknown;
  try { data = await request.json(); }
  catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }); }

  const schema = editing ? updatePropertyAssetSchema : createPropertyAssetSchema;
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Check the equipment details.' },
      { status: 400 });
  }

  try {
    if (!await savePropertyAsset(auth, id, parsed.data))
      return NextResponse.json({ error: 'Property or equipment record not found' }, { status: 404 });
    return new NextResponse(null, { status: editing ? 204 : 201 });
  } catch (error) {
    console.error('Equipment save failed', error);
    return isTransientSqlError(error)
      ? NextResponse.json({ error: 'Database temporarily unavailable. Retry shortly.' }, { status: 503 })
      : NextResponse.json({ error: 'Unable to save equipment' }, { status: 500 });
  }
}

export function POST(request: Request, context: Context) {
  return save(request, context, false);
}

export function PATCH(request: Request, context: Context) {
  return save(request, context, true);
}
