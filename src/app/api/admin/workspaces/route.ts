import { NextResponse } from 'next/server';
import { getWorkspaceContext } from '@/lib/auth';
import { createSeparateWorkspace } from '@/lib/access-admin';
import { createWorkspaceInput } from '@/lib/schemas';

export const runtime='nodejs';
export async function POST(request:Request) {
  const ctx=await getWorkspaceContext();
  if(!ctx?.isPlatformAdmin) return NextResponse.json({error:'Forbidden'},{status:403});
  let data:unknown;
  try {data=await request.json();} catch {return NextResponse.json({error:'Invalid JSON'},{status:400});}
  const parsed=createWorkspaceInput.safeParse(data);
  if(!parsed.success) return NextResponse.json({error:'Invalid workspace data',details:parsed.error.flatten()},{status:400});
  try {
    await createSeparateWorkspace(ctx,{
      ...parsed.data,
      subject:parsed.data.provider==='aad'?parsed.data.subject.toLowerCase():parsed.data.subject,
    });
    return NextResponse.json({created:true},{status:201});
  } catch(error) {
    console.error('Workspace creation failed',error);
    return NextResponse.json({error:'Unable to create workspace. Identity may already be registered.'},{status:409});
  }
}
