import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import Sidebar from '@/components/Sidebar';
import RetryDatabaseButton from '@/components/RetryDatabaseButton';
import { isTransientSqlError } from '@/lib/sql-resilience.mjs';
import PropertyEquipment from '@/components/PropertyEquipment';
import { listPropertyAssets, type PropertyAssetRecord } from '@/lib/property-assets';
import { listMaintenanceTasks, type MaintenanceTaskRecord } from '@/lib/maintenance';
import CreatePropertyForm from '@/components/CreatePropertyForm';
import MortgageEquitySection from '@/components/MortgageEquitySection';
import ValuationHistorySection from '@/components/ValuationHistorySection';
import { listMortgages, listValuations, type MortgageRecord, type ValuationRecord } from '@/lib/finances';
import { getSessionIdentity, getWorkspaceContext } from '@/lib/auth';
import { databaseConfigured } from '@/lib/db';
import { getProperty } from '@/lib/properties';
import { propertyIdSchema } from '@/lib/schemas';
import { getPropertyTypeLabel, money } from '@/lib/labels.mjs';

export const dynamic = 'force-dynamic';

export default async function PropertyDetails({ params }: { params: Promise<{ id: string }> }) {
  const auth = await getWorkspaceContext();
  if (!auth) redirect((await getSessionIdentity()) ? '/unauthorized' : '/signin');
  const { id } = await params;
  if (!propertyIdSchema.safeParse(id).success) notFound();

  if (!databaseConfigured()) {
    return <main className="center-panel"><div className="notice error">Azure SQL is not configured.</div></main>;
  }
  let property;
  try {
    property = await getProperty(id,auth);
  } catch (error) {
    console.error('Property detail error', error);
    if (isTransientSqlError(error)) {
      return <main className="center-panel"><div className="notice" role="status"><strong>Database temporarily unavailable</strong><p>Azure SQL may be resuming after inactivity. Please try again shortly.</p><RetryDatabaseButton /></div></main>;
    }
    return <main className="center-panel"><div className="notice error" role="alert">Unable to load this property. Check Azure SQL connectivity and server logs.</div></main>;
  }
  if (!property) notFound();
  let mortgages: MortgageRecord[] = [];
  let valuations: ValuationRecord[] = [];
  let financeError = false;
  try {
    [mortgages, valuations] = await Promise.all([listMortgages(id), listValuations(id)]);
  } catch (error) {
    console.error('Mortgage and equity data error', error);
    financeError = true;
  }

  let assets: PropertyAssetRecord[] = [];
  let assetTasks: MaintenanceTaskRecord[] = [];
  let equipmentError = false;
  try {
    [assets, assetTasks] = await Promise.all([listPropertyAssets(auth, id), listMaintenanceTasks(auth, id)]);
  } catch (error) {
    console.error('Property equipment error', error);
    equipmentError = true;
  }

  const acquired = property.AcquisitionDate
    ? new Date(`${property.AcquisitionDate}T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' })
    : 'Not recorded';

  return (
    <div className="app-shell">
      <Sidebar canManage={auth.role === 'OWNER'} />
      <main id="main-content" className="content">
        <div className="topbar">
          <Link className="property-back-link" href="/">Wabi Sabi / Portfolio</Link>
          <span className="user-pill">PRIVATE ACCOUNT</span>
        </div>
        <header className="page-heading">
          <div>
            <h1>{property.Name}</h1>
            <p>{property.AddressLine1}, {property.City}, {property.State} {property.PostalCode}</p>
          </div>
        </header>
        <div className="profile-layout">
          <section className="panel">
            <h2>Property information</h2>
            <dl className="profile-grid">
              <div><dt>Property type</dt><dd>{getPropertyTypeLabel(property.PropertyType)}</dd></div>
              <div><dt>Display name</dt><dd>{property.Name}</dd></div>
              <div><dt>Street address</dt><dd>{property.AddressLine1}</dd></div>
              <div><dt>City</dt><dd>{property.City}</dd></div>
              <div><dt>State</dt><dd>{property.State}</dd></div>
              <div><dt>ZIP code</dt><dd>{property.PostalCode}</dd></div>
              <div><dt>Acquisition date</dt><dd>{acquired}</dd></div>
              <div><dt>Purchase price</dt><dd>{property.PurchasePrice == null ? 'Not recorded' : money(property.PurchasePrice)}</dd></div>
            </dl>
          </section>
          <section className="panel">
            <div className="profile-edit-heading">
              <div><h2>Manage profile</h2></div>
              {auth.role !== 'VIEWER' && <CreatePropertyForm key={property.PropertyId} property={property} />}
            </div>
          </section>
          <section className="panel">
            <div className="profile-edit-heading">
              <div><h2>Maintenance</h2></div>
              <Link className="primary-button maintenance-property-link" href={'/maintenance?propertyId=' + property.PropertyId}>
                View maintenance tasks
              </Link>
            </div>
          </section>
        </div>
        {equipmentError
          ? <div className="notice error" role="alert">Unable to load equipment and warranties. <RetryDatabaseButton /></div>
          : <PropertyEquipment propertyId={id} assets={assets} tasks={assetTasks} canEdit={auth.role !== 'VIEWER'} />}
        {financeError
          ? <div className="notice error" role="alert">
              <strong>Mortgage and equity records unavailable</strong>
              <p>Check that sql/002_mortgage_equity.sql has been applied, and review the server logs.</p>
              <RetryDatabaseButton />
            </div>
          : <>
              <MortgageEquitySection canEdit={auth.role !== 'VIEWER'} propertyId={id} mortgages={mortgages} valuation={valuations[0] ?? null} />
              <ValuationHistorySection canEdit={auth.role !== 'VIEWER'} propertyId={id} valuations={valuations} />
            </>
        }

      </main>
    </div>
  );
}
