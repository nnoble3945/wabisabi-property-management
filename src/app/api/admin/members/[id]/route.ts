import { NextResponse } from 'next/server';
import { getWorkspaceContext, canManageMembers } from '@/lib/auth';
import { revokeWorkspaceMember } from '@/lib/access-admin';
import { propertyIdSchema } from '@/lib/schemas';

export const runtime='nodejs';
export async function DELETE(_request:Request,{params}:{params:Promise<{id:string}>}) {
  const ctx=await getWorkspaceContext();
  if(!ctx || !canManageMembers(ctx)) return NextResponse.json({error:'Forbidden'},{status:403});
  const {id}=await params;
  if(!propertyIdSchema.safeParse(id).success) return NextResponse.json({error:'Invalid user ID'},{status:400});
  try {
    const revoked=await revokeWorkspaceMember(ctx,id);
    return revoked ? new Response(null,{status:204}) : NextResponse.json({error:'User cannot be revoked'},{status:403});
  } catch(error) {
    console.error('Workspace membership revocation failed',error);
    return NextResponse.json({error:'Unable to revoke access'},{status:500});
  }
}
