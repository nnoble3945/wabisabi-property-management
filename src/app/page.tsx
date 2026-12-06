import { redirect } from 'next/navigation';
import CreatePropertyForm from '@/components/CreatePropertyForm';
import Sidebar from '@/components/Sidebar';
import PortfolioFinancialOverview from '@/components/PortfolioFinancialOverview';
import RetryDatabaseButton from '@/components/RetryDatabaseButton';
import { isTransientSqlError } from '@/lib/sql-resilience.mjs';
import { isAuthorized } from '@/lib/auth';
import { databaseConfigured } from '@/lib/db';
import { listProperties, type PropertyRecord } from '@/lib/properties';
import { listMaintenanceTasks } from '@/lib/maintenance';
import { listPortfolioFinances, listPortfolioMortgageForecasts, type PortfolioFinanceRow, type PortfolioMortgageForecastRow } from '@/lib/portfolio-financials';
import { getPropertyTypeLabel } from '@/lib/labels.mjs';
import Link from "next/link";

export const dynamic = 'force-dynamic';

function iconFor(type: PropertyRecord['PropertyType']) {
  return type === 'PRIMARY' ? '⌂' : type === 'SHORT_TERM_RENTAL' ? '♧' : '▣';
}

export default async function Dashboard() {
  if (!(await isAuthorized())) redirect('/unauthorized');

  const configured = databaseConfigured();
  let properties: PropertyRecord[] = [];
  let finances: PortfolioFinanceRow[] = [];
  let activeMaintenanceCount: number | null = null;
  let forecastMortgages: PortfolioMortgageForecastRow[] = [];
  let financeError = false;
  let dbError: 'transient' | 'permanent' | null = null;
  if (configured) {
    try { properties = await listProperties(); }
    catch (error) { console.error('Dashboard data error', error); dbError = isTransientSqlError(error) ? 'transient' : 'permanent'; }
    if (!dbError) {
      try { [finances, forecastMortgages] = await Promise.all([listPortfolioFinances(), listPortfolioMortgageForecasts()]); }
      catch (error) { console.error('Portfolio finance data error', error); financeError = true; }
      try {
        const maintenance = await listMaintenanceTasks();
        activeMaintenanceCount = maintenance.filter(task => task.Status !== 'COMPLETED' && task.Status !== 'CANCELLED').length;
      } catch (error) { console.error('Maintenance count error', error); }
    }
  }

  return (
    <div className="app-shell">
      <Sidebar />
      <main id="main-content" className="content">
        <div className="topbar"><span>Wabi Sabi / Portfolio</span><span className="user-pill">PRIVATE ACCOUNT</span></div>
        <header className="page-heading"><div><div className="eyebrow">PORTFOLIO OPERATIONS</div><h1>Your properties</h1><p>One place to track the homes, rentals, and the work that keeps them running.</p></div></header>
        <section className="stats" aria-label="Portfolio summary">
          <div className="stat"><span className="stat-label">Properties</span><strong>{dbError ? '—' : properties.length}</strong><span className="stat-foot">in your portfolio</span></div>
          <Link href="/maintenance" className="stat stat-link"><span className="stat-label">Maintenance</span><strong>{activeMaintenanceCount ?? '—'}</strong><span className="stat-foot">active tasks · Open register</span></Link>
          <div className="stat"><span className="stat-label">Cash flow</span><strong>—</strong><span className="stat-foot">financial module planned</span></div>
        </section>
        {!configured && <div className="notice"><strong>Azure SQL setup required</strong><p>The interface is working, but the database is not connected. Set AZURE_SQL_SERVER and AZURE_SQL_DATABASE after provisioning Azure SQL, then run sql/001_init.sql.</p></div>}
        {dbError === 'transient' && <div className="notice" role="status"><strong>Database temporarily unavailable</strong><p>Azure SQL may be resuming after inactivity. Temporary connection failures are retried automatically. Please try again shortly.</p><RetryDatabaseButton /></div>}
        {dbError === 'permanent' && <div className="notice error" role="alert"><strong>Database connection or schema error</strong><p>Check Azure credentials, firewall/network access, database user permissions, and whether sql/001_init.sql has run. Server logs contain the technical detail.</p></div>}
        <section className="panel property-panel"><div className="panel-heading"><div><h2>Property portfolio</h2><p>Manage your primary home, long-term rental, and cabin.</p></div>{configured && !dbError && <CreatePropertyForm />}</div>
          <div className="property-list">
            {properties.map((p) => <div className="property" key={p.PropertyId}><div className="property-icon">{iconFor(p.PropertyType)}</div><div className="property-details"><Link className="property-name-link" href={`/properties/${p.PropertyId}`}>{p.Name}</Link><span>{p.AddressLine1}, {p.City}, {p.State} {p.PostalCode}</span></div><span className="type-pill">{getPropertyTypeLabel(p.PropertyType)}</span></div>)}
            {properties.length === 0 && !dbError && <div className="empty-state"><div className="empty-icon">⌂</div><strong>No properties added yet</strong><p>{configured && !dbError ? 'Create your first property to start building your portfolio.' : 'Configure Azure SQL to begin storing property records.'}</p></div>}
          </div>
        </section>
        {configured && !dbError && (financeError
          ? <div className="notice error" role="alert"><strong>Portfolio financial information unavailable</strong><p>Property records are still accessible. Check the SQL connection, required mortgage/valuation columns, and server logs.</p><RetryDatabaseButton /></div>
          : <PortfolioFinancialOverview rows={finances} mortgages={forecastMortgages} today={new Date().toISOString().slice(0, 10)} />)}
        <footer className="footer">Wabi Sabi Property Management · Secure personal portfolio workspace</footer>
      </main>
    </div>
  );
}
