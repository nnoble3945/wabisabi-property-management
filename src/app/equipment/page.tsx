import { redirect } from 'next/navigation';
import PropertyEquipment from '@/components/PropertyEquipment';
import RetryDatabaseButton from '@/components/RetryDatabaseButton';
import Sidebar from '@/components/Sidebar';
import { getSessionIdentity, getWorkspaceContext } from '@/lib/auth';
import { databaseConfigured } from '@/lib/db';
import { listMaintenanceTasks } from '@/lib/maintenance';
import { listProperties } from '@/lib/properties';
import { listPropertyAssets } from '@/lib/property-assets';
import { propertyIdSchema } from '@/lib/schemas';
import { isTransientSqlError } from '@/lib/sql-resilience.mjs';

export const dynamic = 'force-dynamic';

export default async function EquipmentPage({
  searchParams,
}: { searchParams: Promise<{ propertyId?: string | string[] }> }) {
  const auth = await getWorkspaceContext();
  if (!auth) redirect((await getSessionIdentity()) ? '/unauthorized' : '/signin');

  const configured = databaseConfigured();
  let register;
  let error: 'transient' | 'permanent' | null = null;
  if (configured) {
    try {
      const [properties, assets, tasks] = await Promise.all([
        listProperties(auth),
        listPropertyAssets(auth),
        listMaintenanceTasks(auth, undefined, { equipmentOnly: true }),
      ]);
      const requestedId = propertyIdSchema.safeParse((await searchParams).propertyId);
      const initialPropertyId = requestedId.success
        ? properties.find(property => property.PropertyId.toLowerCase() === requestedId.data.toLowerCase())?.PropertyId ?? ''
        : '';
      register = { properties, assets, tasks, initialPropertyId };
    } catch (err) {
      console.error('Equipment page data error', err);
      error = isTransientSqlError(err) ? 'transient' : 'permanent';
    }
  }

  return (
    <div className="app-shell">
      <Sidebar canManage={auth.role === 'OWNER'} />
      <main id="main-content" className="content">
        <div className="topbar"><span>Wabi Sabi / Equipment</span><span className="user-pill">PRIVATE ACCOUNT</span></div>
        <header className="page-heading"><div><h1>Equipment</h1></div></header>
        {!configured && <div className="notice" role="status">Azure SQL is not configured.</div>}
        {error === 'transient' && (
          <div className="notice" role="status">
            <strong>Database temporarily unavailable</strong>
            <p>Azure SQL may be resuming after inactivity. Try again shortly.</p>
            <RetryDatabaseButton />
          </div>
        )}
        {error === 'permanent' && (
          <div className="notice error" role="alert">
            <strong>Unable to load equipment</strong>
            <p>Check database connectivity and confirm that sql/007_property_equipment.sql has been applied.</p>
            <RetryDatabaseButton />
          </div>
        )}
        {register && <PropertyEquipment key={register.initialPropertyId} {...register} canEdit={auth.role !== 'VIEWER'} />}
      </main>
    </div>
  );
}
