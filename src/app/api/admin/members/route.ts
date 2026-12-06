import { NextResponse } from 'next/server';
import { getWorkspaceContext, canManageMembers } from '@/lib/auth';
import { saveWorkspaceMember } from '@/lib/access-admin';
import { memberAccessInput } from '@/lib/schemas';
import { isTransientSqlError } from '@/lib/sql-resilience.mjs';

export const runtime='nodejs';
export async function POST(request:Request) {
  const ctx=await getWorkspaceContext();
  if(!ctx || !canManageMembers(ctx)) return NextResponse.json({error:'Forbidden'},{status:403});
  let data:unknown;
  try {data=await request.json();} catch {return NextResponse.json({error:'Invalid JSON'},{status:400});}
  const parsed=memberAccessInput.safeParse(data);
  if(!parsed.success) return NextResponse.json({error:'Invalid user access data',details:parsed.error.flatten()},{status:400});
  try {
    await saveWorkspaceMember(ctx,{
      ...parsed.data,
      subject:parsed.data.provider==='aad' ? parsed.data.subject.toLowerCase() : parsed.data.subject,
    });
    return NextResponse.json({saved:true});
  } catch(error) {
    console.error('Workspace membership update failed',error);
    return NextResponse.json({error:isTransientSqlError(error)?'Database temporarily unavailable':'Unable to save membership. Check the identity and selected properties.'},
      {status:isTransientSqlError(error)?503:409});
  }
}
