import { redirect } from 'next/navigation';
import Sidebar from '@/components/Sidebar';
import MaintenanceRegister from '@/components/MaintenanceRegister';
import RetryDatabaseButton from '@/components/RetryDatabaseButton';
import { getSessionIdentity, getWorkspaceContext } from '@/lib/auth';
import { databaseConfigured } from '@/lib/db';
import { isTransientSqlError } from '@/lib/sql-resilience.mjs';
import { listProperties, type PropertyRecord } from '@/lib/properties';
import { listMaintenanceTasks, type MaintenanceTaskRecord } from '@/lib/maintenance';
import { listPropertyAssets, type PropertyAssetRecord } from '@/lib/property-assets';
import { propertyIdSchema } from '@/lib/schemas';

export const dynamic = 'force-dynamic';

export default async function MaintenancePage({
  searchParams,
}: { searchParams:Promise<{propertyId?:string}> }) {
  const auth = await getWorkspaceContext();
  if (!auth) redirect((await getSessionIdentity()) ? '/unauthorized' : '/signin');
  const query = await searchParams;
  const requestedId = query.propertyId && propertyIdSchema.safeParse(query.propertyId).success
    ? query.propertyId : '';

  const configured = databaseConfigured();
  let properties:PropertyRecord[] = [];
  let tasks:MaintenanceTaskRecord[] = [];
  let assets:PropertyAssetRecord[] = [];
  let error:'transient'|'permanent'|null = null;
  if (configured) {
    try {
      [properties,tasks,assets] = await Promise.all([listProperties(auth),listMaintenanceTasks(auth),listPropertyAssets(auth)]);
    } catch (err) {
      console.error('Maintenance page data error',err);
      error = isTransientSqlError(err) ? 'transient' : 'permanent';
    }
  }
  const initialPropertyId = properties.some(p=>p.PropertyId === requestedId) ? requestedId : '';

  return (
    <div className="app-shell">
      <Sidebar canManage={auth.role === 'OWNER'} />
      <main id="main-content" className="content">
        <div className="topbar"><span>Wabi Sabi / Maintenance</span><span className="user-pill">PRIVATE ACCOUNT</span></div>
        <header className="page-heading">
          <div>
            <h1>Maintenance</h1>
          </div>
        </header>
        {!configured && <div className="notice" role="status">Azure SQL is not configured. Connect the database to manage maintenance tasks.</div>}
        {error === 'transient' && (
          <div className="notice" role="status"><strong>Database temporarily unavailable</strong>
            <p>Azure SQL may be resuming after inactivity. Retry the maintenance page.</p><RetryDatabaseButton />
          </div>
        )}
        {error === 'permanent' && (
          <div className="notice error" role="alert"><strong>Unable to load maintenance</strong>
            <p>Check database connectivity and confirm that the MaintenanceTask table from sql/001_init.sql exists.</p>
          </div>
        )}
        {configured && !error && (
          <MaintenanceRegister canEdit={auth.role !== 'VIEWER'} tasks={tasks} properties={properties} assets={assets}
            initialPropertyId={initialPropertyId} today={new Date().toISOString().slice(0,10)} />
        )}

      </main>
    </div>
  );
}
