import { redirect } from 'next/navigation';
import Sidebar from '@/components/Sidebar';
import MaintenanceRegister from '@/components/MaintenanceRegister';
import RetryDatabaseButton from '@/components/RetryDatabaseButton';
import { isAuthorized } from '@/lib/auth';
import { databaseConfigured } from '@/lib/db';
import { isTransientSqlError } from '@/lib/sql-resilience.mjs';
import { listProperties, type PropertyRecord } from '@/lib/properties';
import { listMaintenanceTasks, type MaintenanceTaskRecord } from '@/lib/maintenance';
import { propertyIdSchema } from '@/lib/schemas';

export const dynamic = 'force-dynamic';

export default async function MaintenancePage({
  searchParams,
}: { searchParams:Promise<{propertyId?:string}> }) {
  if (!(await isAuthorized())) redirect('/unauthorized');
  const query = await searchParams;
  const requestedId = query.propertyId && propertyIdSchema.safeParse(query.propertyId).success
    ? query.propertyId : '';

  const configured = databaseConfigured();
  let properties:PropertyRecord[] = [];
  let tasks:MaintenanceTaskRecord[] = [];
  let error:'transient'|'permanent'|null = null;
  if (configured) {
    try {
      [properties,tasks] = await Promise.all([listProperties(),listMaintenanceTasks()]);
    } catch (err) {
      console.error('Maintenance page data error',err);
      error = isTransientSqlError(err) ? 'transient' : 'permanent';
    }
  }
  const initialPropertyId = properties.some(p=>p.PropertyId === requestedId) ? requestedId : '';

  return (
    <div className="app-shell">
      <Sidebar />
      <main id="main-content" className="content">
        <div className="topbar"><span>Wabi Sabi / Maintenance</span><span className="user-pill">PRIVATE ACCOUNT</span></div>
        <header className="page-heading">
          <div>
            <div className="eyebrow">PROPERTY OPERATIONS</div>
            <h1>Maintenance</h1>
            <p>Track repairs and upkeep for every property, from planned work to completion.</p>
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
          <MaintenanceRegister tasks={tasks} properties={properties}
            initialPropertyId={initialPropertyId} today={new Date().toISOString().slice(0,10)} />
        )}
        <footer className="footer">Wabi Sabi Property Management · Secure personal portfolio workspace</footer>
      </main>
    </div>
  );
}
