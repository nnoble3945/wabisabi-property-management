import 'server-only';
import { getPool } from '@/lib/db';
import { scopeRequest, propertyScopeSQL, type WorkspaceContext } from '@/lib/auth';

/**
 * One round trip for all active property financial snapshots.
 * Values are owner-maintained estimates, not market-data feeds.
 * The balance aggregate includes ONLY active mortgages.
 */
export type PortfolioFinanceRow = {
  PropertyId: string;
  Name: string;
  PropertyType: 'PRIMARY' | 'LONG_TERM_RENTAL' | 'SHORT_TERM_RENTAL';
  AcquisitionDate: string | null;
  EstimatedValue: number | null;
  ValuationAsOfDate: string | null;
  ValuationSource: string | null;
  ActiveMortgageCount: number;
  MissingBalanceCount: number;
  TotalBalance: number | null;
  OldestBalanceDate: string | null;
};

export async function listPortfolioFinances(ctx:WorkspaceContext): Promise<PortfolioFinanceRow[]> {
  const pool = await getPool();
  const result = await scopeRequest(pool.request(),ctx).query<PortfolioFinanceRow>(`
    SELECT p.PropertyId, p.Name, p.PropertyType,
      CONVERT(varchar(10), p.AcquisitionDate, 23) AS AcquisitionDate,
      v.EstimatedValue,
      CONVERT(varchar(10), v.AsOfDate, 23) AS ValuationAsOfDate,
      v.SourceName AS ValuationSource,
      m.ActiveMortgageCount, m.MissingBalanceCount, m.TotalBalance,
      CONVERT(varchar(10), m.OldestBalanceDate, 23) AS OldestBalanceDate
    FROM dbo.Property AS p
    OUTER APPLY (
      SELECT TOP (1) EstimatedValue, AsOfDate, SourceName
      FROM dbo.PropertyValuation AS pv
      WHERE pv.PropertyId = p.PropertyId
      ORDER BY AsOfDate DESC, CreatedAt DESC, ValuationId DESC
    ) AS v
    OUTER APPLY (
      SELECT
        COUNT(*) AS ActiveMortgageCount,
        COALESCE(SUM(CASE WHEN CurrentBalance IS NULL THEN 1 ELSE 0 END), 0) AS MissingBalanceCount,
        SUM(CurrentBalance) AS TotalBalance,
        MIN(BalanceAsOfDate) AS OldestBalanceDate
      FROM dbo.Mortgage AS mortgage
      WHERE mortgage.PropertyId = p.PropertyId AND mortgage.IsActive = 1
    ) AS m
    WHERE p.IsActive = 1 AND ${propertyScopeSQL}
    ORDER BY p.Name ASC;
  `);
  return result.recordset;
}

/** Active mortgages used for projected principal, not PITI (which includes escrow). */
export type PortfolioMortgageForecastRow = {
  MortgageId: string;
  PropertyId: string;
  CurrentBalance: number | null;
  BalanceAsOfDate: string | null;
  InterestRatePct: number | null;
  MaturityDate: string | null;
};

export async function listPortfolioMortgageForecasts(ctx:WorkspaceContext): Promise<PortfolioMortgageForecastRow[]> {
  const pool = await getPool();
  const result = await scopeRequest(pool.request(),ctx).query<PortfolioMortgageForecastRow>(`
    SELECT m.MortgageId, m.PropertyId, m.CurrentBalance,
      CONVERT(varchar(10), m.BalanceAsOfDate, 23) AS BalanceAsOfDate,
      m.InterestRatePct,
      CONVERT(varchar(10), m.MaturityDate, 23) AS MaturityDate
    FROM dbo.Mortgage AS m
    INNER JOIN dbo.Property AS p ON p.PropertyId = m.PropertyId AND p.IsActive = 1
    WHERE m.IsActive = 1 AND ${propertyScopeSQL};
  `);
  return result.recordset;
}
