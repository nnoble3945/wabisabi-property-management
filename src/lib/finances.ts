import 'server-only';
import sql, { type Request } from 'mssql';
import { getPool } from '@/lib/db';
import type { MortgageInput, ValuationInput } from '@/lib/schemas';

export type MortgageRecord = {
  MortgageId: string;
  PropertyId: string;
  LenderName: string | null;
  OriginalPrincipal: number | null;
  InterestRatePct: number | null;
  StartDate: string | null;
  MaturityDate: string | null;
  CurrentBalance: number | null;
  BalanceAsOfDate: string | null;
  MonthlyPITI: number | null;
  IsActive: boolean;
};

export type ValuationRecord = {
  ValuationId: string;
  PropertyId: string;
  EstimatedValue: number;
  AsOfDate: string;
  SourceName: string;
};

const mortgageColumns = `MortgageId, PropertyId, LenderName, OriginalPrincipal, InterestRatePct,
  CONVERT(varchar(10), StartDate, 23) AS StartDate,
  CONVERT(varchar(10), MaturityDate, 23) AS MaturityDate,
  CurrentBalance, CONVERT(varchar(10), BalanceAsOfDate, 23) AS BalanceAsOfDate,
  MonthlyPITI, IsActive`;

function sqlDate(date: string | null): Date | null {
  return date ? new Date(`${date}T00:00:00Z`) : null;
}

function mortgageInputs(request: Request, data: MortgageInput): Request {
  return request
    .input('LenderName', sql.NVarChar(150), data.lenderName)
    .input('OriginalPrincipal', sql.Decimal(19, 2), data.originalPrincipal)
    .input('InterestRatePct', sql.Decimal(8, 5), data.interestRatePct)
    .input('StartDate', sql.Date, sqlDate(data.startDate))
    .input('MaturityDate', sql.Date, sqlDate(data.maturityDate))
    .input('CurrentBalance', sql.Decimal(19, 2), data.currentBalance)
    .input('BalanceAsOfDate', sql.Date, sqlDate(data.balanceAsOfDate))
    .input('MonthlyPITI', sql.Decimal(19, 2), data.monthlyPITI)
    .input('IsActive', sql.Bit, data.isActive);
}

export async function listMortgages(propertyId: string): Promise<MortgageRecord[]> {
  const pool = await getPool();
  const result = await pool.request()
    .input('PropertyId', sql.UniqueIdentifier, propertyId)
    .query<MortgageRecord>(`SELECT ${mortgageColumns} FROM dbo.Mortgage
      WHERE PropertyId = @PropertyId ORDER BY IsActive DESC, StartDate DESC, MortgageId`);
  return result.recordset;
}

export async function addMortgage(propertyId: string, data: MortgageInput): Promise<MortgageRecord> {
  const pool = await getPool();
  const result = await mortgageInputs(pool.request().input('PropertyId', sql.UniqueIdentifier, propertyId), data)
    .query<MortgageRecord>(`
      DECLARE @Created TABLE (MortgageId uniqueidentifier);
      INSERT INTO dbo.Mortgage
        (PropertyId, LenderName, OriginalPrincipal, InterestRatePct, StartDate, MaturityDate,
         CurrentBalance, BalanceAsOfDate, MonthlyPITI, IsActive)
      OUTPUT INSERTED.MortgageId INTO @Created
      VALUES
        (@PropertyId, @LenderName, @OriginalPrincipal, @InterestRatePct, @StartDate, @MaturityDate,
         @CurrentBalance, @BalanceAsOfDate, @MonthlyPITI, @IsActive);
      SELECT ${mortgageColumns} FROM dbo.Mortgage
      WHERE MortgageId IN (SELECT MortgageId FROM @Created);
    `);
  return result.recordset[0];
}

export async function editMortgage(propertyId: string, mortgageId: string, data: MortgageInput): Promise<MortgageRecord | null> {
  const pool = await getPool();
  const result = await mortgageInputs(pool.request()
    .input('PropertyId', sql.UniqueIdentifier, propertyId)
    .input('MortgageId', sql.UniqueIdentifier, mortgageId), data)
    .query<MortgageRecord>(`
      UPDATE dbo.Mortgage SET
        LenderName = @LenderName, OriginalPrincipal = @OriginalPrincipal,
        InterestRatePct = @InterestRatePct, StartDate = @StartDate,
        MaturityDate = @MaturityDate, CurrentBalance = @CurrentBalance,
        BalanceAsOfDate = @BalanceAsOfDate, MonthlyPITI = @MonthlyPITI,
        IsActive = @IsActive, UpdatedAt = SYSUTCDATETIME()
      WHERE PropertyId = @PropertyId AND MortgageId = @MortgageId;
      SELECT ${mortgageColumns} FROM dbo.Mortgage
      WHERE PropertyId = @PropertyId AND MortgageId = @MortgageId;
    `);
  return result.recordset[0] ?? null;
}

/**
 * Latest 100 recorded estimates, newest as-of date first. Same-day estimates
 * remain in insertion order (newest first) so corrections can be distinguished.
 * This is a read-only view; recording estimates remains append-only.
 */
export async function listValuations(propertyId: string): Promise<ValuationRecord[]> {
  const pool = await getPool();
  const result = await pool.request()
    .input('PropertyId', sql.UniqueIdentifier, propertyId)
    .query<ValuationRecord>(`
      SELECT TOP (100) ValuationId, PropertyId, EstimatedValue,
        CONVERT(varchar(10), AsOfDate, 23) AS AsOfDate, SourceName
      FROM dbo.PropertyValuation
      WHERE PropertyId = @PropertyId
      ORDER BY AsOfDate DESC, CreatedAt DESC, ValuationId DESC
    `);
  return result.recordset;
}

export async function getLatestValuation(propertyId: string): Promise<ValuationRecord | null> {
  const pool = await getPool();
  const result = await pool.request()
    .input('PropertyId', sql.UniqueIdentifier, propertyId)
    .query<ValuationRecord>(`
      SELECT TOP 1 ValuationId, PropertyId, EstimatedValue,
        CONVERT(varchar(10), AsOfDate, 23) AS AsOfDate, SourceName
      FROM dbo.PropertyValuation
      WHERE PropertyId = @PropertyId
      ORDER BY AsOfDate DESC, CreatedAt DESC, ValuationId DESC
    `);
  return result.recordset[0] ?? null;
}

export async function recordValuation(propertyId: string, data: ValuationInput): Promise<ValuationRecord> {
  const pool = await getPool();
  const result = await pool.request()
    .input('PropertyId', sql.UniqueIdentifier, propertyId)
    .input('AsOfDate', sql.Date, sqlDate(data.asOfDate))
    .input('EstimatedValue', sql.Decimal(19, 2), data.estimatedValue)
    .input('SourceName', sql.NVarChar(100), data.sourceName)
    .query<ValuationRecord>(`
      DECLARE @Created TABLE (ValuationId uniqueidentifier);
      INSERT INTO dbo.PropertyValuation (PropertyId, AsOfDate, EstimatedValue, SourceName)
      OUTPUT INSERTED.ValuationId INTO @Created
      VALUES (@PropertyId, @AsOfDate, @EstimatedValue, @SourceName);
      SELECT ValuationId, PropertyId, EstimatedValue,
        CONVERT(varchar(10), AsOfDate, 23) AS AsOfDate, SourceName
      FROM dbo.PropertyValuation
      WHERE ValuationId IN (SELECT ValuationId FROM @Created);
    `);
  return result.recordset[0];
}

/**
 * Correct an existing valuation without creating a new historical observation.
 * The property and valuation IDs are both required to prevent cross-property
 * writes. Keep CreatedAt untouched; a correction is not a new observation.
 */
export async function editValuation(
  propertyId: string, valuationId: string, data: ValuationInput,
): Promise<ValuationRecord | null> {
  const pool = await getPool();
  const result = await pool.request()
    .input('PropertyId', sql.UniqueIdentifier, propertyId)
    .input('ValuationId', sql.UniqueIdentifier, valuationId)
    .input('AsOfDate', sql.Date, sqlDate(data.asOfDate))
    .input('EstimatedValue', sql.Decimal(19, 2), data.estimatedValue)
    .input('SourceName', sql.NVarChar(100), data.sourceName)
    .query<ValuationRecord>(`
      DECLARE @Updated TABLE (ValuationId uniqueidentifier);
      UPDATE dbo.PropertyValuation
      SET EstimatedValue = @EstimatedValue,
          AsOfDate = @AsOfDate,
          SourceName = @SourceName
      OUTPUT INSERTED.ValuationId INTO @Updated
      WHERE PropertyId = @PropertyId AND ValuationId = @ValuationId;

      SELECT ValuationId, PropertyId, EstimatedValue,
        CONVERT(varchar(10), AsOfDate, 23) AS AsOfDate, SourceName
      FROM dbo.PropertyValuation
      WHERE ValuationId IN (SELECT ValuationId FROM @Updated);
    `);
  return result.recordset[0] ?? null;
}

/**
 * Permanently remove a mistaken valuation observation on this property only.
 * Callers must authorize requests before reaching this function.
 */
export async function deleteValuation(propertyId: string, valuationId: string): Promise<boolean> {
  const pool = await getPool();
  const result = await pool.request()
    .input('PropertyId', sql.UniqueIdentifier, propertyId)
    .input('ValuationId', sql.UniqueIdentifier, valuationId)
    .query(`
      DELETE FROM dbo.PropertyValuation
      WHERE PropertyId = @PropertyId AND ValuationId = @ValuationId;
    `);
  return result.rowsAffected[0] === 1;
}
