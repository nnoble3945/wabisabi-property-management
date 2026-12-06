'use client';

import {useState} from 'react';
import {useRouter} from 'next/navigation';
import type {MemberRecord,PropertyChoice,WorkspaceRecord} from '@/lib/access-admin';

type Provider='aad'|'google';
type Role='OWNER'|'EDITOR'|'VIEWER';
type Mode='ALL'|'SELECTED';
type Form = {provider:Provider;subject:string;displayName:string;role:Role;accessMode:Mode;propertyIds:string[]};
const empty:Form={provider:'google',subject:'',displayName:'',role:'VIEWER',accessMode:'ALL',propertyIds:[]};

export default function AccessConsole({members,properties,workspaces,isPlatformAdmin}:{
  members:MemberRecord[];properties:PropertyChoice[];workspaces:WorkspaceRecord[];isPlatformAdmin:boolean;
}) {
  const router=useRouter();
  const [draft,setDraft]=useState<Form>(empty);
  const [editing,setEditing]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState<string|null>(null);
  const [notice,setNotice]=useState<string|null>(null);
  const [newWorkspace,setNewWorkspace]=useState({name:'',provider:'google' as Provider,subject:'',displayName:''});

  function edit(member:MemberRecord) {
    setEditing(true);
    setDraft({
      provider:member.provider as Provider,subject:member.providerSubject,
      displayName:member.displayName,role:member.role,accessMode:member.accessMode,
      propertyIds:member.propertyIds ? member.propertyIds.split(',') : [],
    });
    setError(null);setNotice(null);
  }
  function reset() {setEditing(false);setDraft(empty);}
  async function save(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault();if(busy)return;setBusy(true);setError(null);setNotice(null);
    try {
      const response=await fetch('/api/admin/members',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({...draft,propertyIds:draft.accessMode==='ALL'?[]:draft.propertyIds}),
      });
      if(!response.ok){const result=await response.json().catch(()=>({}));throw new Error(result.error||'Unable to save access');}
      reset();setNotice('User access saved.');router.refresh();
    }catch(e){setError(e instanceof Error?e.message:'Unable to save access');}
    finally{setBusy(false);}
  }
  async function revoke(member:MemberRecord) {
    if(busy)return;
    if(!window.confirm('Revoke access for '+member.displayName+'?'))return;
    setBusy(true);setError(null);setNotice(null);
    try{
      const response=await fetch('/api/admin/members/'+encodeURIComponent(member.userId),{method:'DELETE'});
      if(!response.ok){const body=await response.json().catch(()=>({}));throw new Error(body.error||'Unable to revoke access');}
      setNotice('User access revoked.');router.refresh();
    }catch(e){setError(e instanceof Error?e.message:'Unable to revoke access');}
    finally{setBusy(false);}
  }
  async function createWorkspace(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault();if(busy)return;setBusy(true);setError(null);setNotice(null);
    try {
      const response=await fetch('/api/admin/workspaces',{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(newWorkspace),
      });
      if(!response.ok){const body=await response.json().catch(()=>({}));throw new Error(body.error||'Unable to create workspace');}
      setNewWorkspace({name:'',provider:'google',subject:'',displayName:''});
      setNotice('Workspace created. The new owner can now sign in.');router.refresh();
    }catch(e){setError(e instanceof Error?e.message:'Unable to create workspace');}
    finally{setBusy(false);}
  }

  return <div className="access-console">
    <section className="panel">
      <h2>Workspace members</h2>
      <p>Users can access only the properties assigned to them. Use the provider identity code associated with the account, not its email address.</p>
      <div className="access-member-list">
        {members.map(member=><article key={member.userId} className="access-member">
          <div><strong>{member.displayName}</strong>
            <p>{member.provider==='aad'?'Microsoft':member.provider==='google'?'Google':member.provider}
              {' · '}{member.role.toLowerCase()}{' · '}{member.isActive?'Active':'Revoked'}</p>
            <p className="access-subject">{member.providerSubject}</p>
            <p>{member.accessMode==='ALL'?'All properties':
              (member.propertyIds?member.propertyIds.split(',').length:0)+' selected properties'}</p>
          </div>
          <div className="access-actions">
            <button className="text-button" disabled={busy} onClick={()=>edit(member)}>Edit</button>
            {member.role!=='OWNER' && member.isActive &&
              <button className="text-button" disabled={busy} onClick={()=>void revoke(member)}>Revoke</button>}
          </div>
        </article>)}
      </div>
    </section>

    <section className="panel access-editor-panel">
      <h2>{editing?'Edit user access':'Add workspace member'}</h2>
      <form onSubmit={save} className="access-form">
        <label>Display name
          <input required minLength={2} maxLength={150} value={draft.displayName}
            onChange={e=>setDraft(p=>({...p,displayName:e.target.value}))}/>
        </label>
        <label>Sign-in provider
          <select value={draft.provider} disabled={editing}
            onChange={e=>setDraft(p=>({...p,provider:e.target.value as Provider}))}>
            <option value="aad">Microsoft</option><option value="google">Google</option>
          </select>
        </label>
        <label className="access-full">Provider identity code
          <input required minLength={4} maxLength={250} autoComplete="off"
            value={draft.subject} readOnly={editing}
            onChange={e=>setDraft(p=>({...p,subject:e.target.value}))}/>
        </label>
        <label>Role
          <select value={draft.role} disabled={editing && draft.role==='OWNER'}
            onChange={e=>setDraft(p=>({...p,role:e.target.value as Role}))}>
            <option value="OWNER" disabled={!editing || draft.role!=='OWNER'}>Owner</option>
            <option value="EDITOR">Editor</option><option value="VIEWER">Viewer</option>
          </select>
        </label>
        <label>Property access
          <select value={draft.accessMode} disabled={draft.role==='OWNER'}
            onChange={e=>setDraft(p=>({...p,accessMode:e.target.value as Mode}))}>
            <option value="ALL">All properties</option><option value="SELECTED">Selected properties</option>
          </select>
        </label>
        {draft.accessMode==='SELECTED'&&<fieldset className="access-full access-properties">
          <legend>Accessible properties</legend>
          {properties.map(p=><label key={p.propertyId}>
            <input type="checkbox" checked={draft.propertyIds.includes(p.propertyId)}
              onChange={e=>setDraft(prev=>({...prev,propertyIds:e.target.checked
                ? [...prev.propertyIds,p.propertyId]
                : prev.propertyIds.filter(x=>x!==p.propertyId)}))}/>
            {p.name}
          </label>)}
        </fieldset>}
        <div className="access-actions access-full">
          <button className="primary-button" type="submit" disabled={busy}>{busy?'Saving…':'Save access'}</button>
          {editing && <button type="button" className="text-button" onClick={reset} disabled={busy}>Cancel</button>}
        </div>
      </form>
    </section>
    {isPlatformAdmin&&<section className="panel access-editor-panel">
      <h2>Create separate workspace</h2>
      <p>The new owner manages their own properties. Creating the workspace does not grant you application access to them.</p>
      <form onSubmit={createWorkspace} className="access-form">
        <label>Workspace name<input required maxLength={120} value={newWorkspace.name}
          onChange={e=>setNewWorkspace(p=>({...p,name:e.target.value}))}/></label>
        <label>Owner display name<input required maxLength={150} value={newWorkspace.displayName}
          onChange={e=>setNewWorkspace(p=>({...p,displayName:e.target.value}))}/></label>
        <label>Owner sign-in provider<select value={newWorkspace.provider}
          onChange={e=>setNewWorkspace(p=>({...p,provider:e.target.value as Provider}))}>
          <option value="aad">Microsoft</option><option value="google">Google</option>
        </select></label>
        <label>Owner identity code<input required value={newWorkspace.subject} maxLength={250}
          onChange={e=>setNewWorkspace(p=>({...p,subject:e.target.value}))}/></label>
        <div className="access-full"><button className="primary-button" type="submit" disabled={busy}>Create workspace</button></div>
      </form>
      <p>Existing workspaces: {workspaces.map(w=>w.name).join(', ')}</p>
    </section>}
    {error&&<p role="alert" className="notice error">{error}</p>}
    {notice&&<p role="status" className="notice">{notice}</p>}
  </div>;
}
