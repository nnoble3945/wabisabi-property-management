import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import Sidebar from '@/components/Sidebar';
import AccessConsole from '@/components/AccessConsole';
import {getWorkspaceContext} from '@/lib/auth';
import {listWorkspaceMembers,listWorkspaceProperties,listWorkspaceNames} from '@/lib/access-admin';

export const dynamic='force-dynamic';

export default async function AccessSettings() {
  const auth=await getWorkspaceContext();
  if(!auth) redirect('/unauthorized');
  if(auth.role!=='OWNER') notFound();
  const [members,properties,workspaces]=await Promise.all([
    listWorkspaceMembers(auth),listWorkspaceProperties(auth),listWorkspaceNames(auth),
  ]);
  return <div className="app-shell">
    <Sidebar canManage />
    <main id="main-content" className="content">
      <div className="topbar"><Link href="/">Wabi Sabi / Portfolio</Link><span className="user-pill">PRIVATE ACCOUNT</span></div>
      <header className="page-heading"><div><h1>Users & access</h1>
        <p>{auth.workspaceName}</p></div></header>
      <AccessConsole members={members} properties={properties}
        workspaces={workspaces} isPlatformAdmin={auth.isPlatformAdmin}/>
    </main>
  </div>;
}
