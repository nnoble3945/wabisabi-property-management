import { z } from 'zod';

/* SQL Server uniqueidentifier/NEWSEQUENTIALID values are GUID-shaped, but may not have an RFC UUID version nibble. */
export const propertyIdSchema = z.guid();

export const propertyType = z.enum(['PRIMARY', 'LONG_TERM_RENTAL', 'SHORT_TERM_RENTAL']);

export const createPropertySchema = z.object({
  name: z.string().trim().min(2).max(120),
  type: propertyType,
  addressLine1: z.string().trim().min(3).max(200),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(50),
  postalCode: z.string().trim().min(3).max(20),
  acquisitionDate: z.iso.date().nullable().optional(),
  purchasePrice: z.number().finite().nonnegative().max(999999999999999).nullable().optional(),
}).strict();

export type CreatePropertyInput = z.infer<typeof createPropertySchema>;

const nullableMoney = z.number().finite().nonnegative().max(999999999999999).nullable();
const nullableDate = z.iso.date().nullable();

export const mortgageInputSchema = z.object({
  lenderName: z.string().trim().max(150).nullable(),
  originalPrincipal: nullableMoney,
  interestRatePct: z.number().finite().min(0).max(100).nullable(),
  startDate: nullableDate,
  maturityDate: nullableDate,
  currentBalance: nullableMoney,
  balanceAsOfDate: nullableDate,
  monthlyPITI: nullableMoney,
  isActive: z.boolean(),
}).strict().superRefine((data, ctx) => {
  if ((data.currentBalance === null) !== (data.balanceAsOfDate === null)) {
    ctx.addIssue({ code: 'custom', path: ['balanceAsOfDate'], message: 'Enter both current balance and its as-of date.' });
  }
  if (data.startDate && data.maturityDate && data.maturityDate < data.startDate) {
    ctx.addIssue({ code: 'custom', path: ['maturityDate'], message: 'Maturity must follow the mortgage start date.' });
  }
});

export const valuationInputSchema = z.object({
  estimatedValue: z.number().finite().positive().max(999999999999999),
  asOfDate: z.iso.date(),
  sourceName: z.string().trim().min(2).max(100),
}).strict();

export type MortgageInput = z.infer<typeof mortgageInputSchema>;
export type ValuationInput = z.infer<typeof valuationInputSchema>;


/** Existing dbo.MaintenanceTask fields (migration 001); no schema migration needed. */
export const maintenancePrioritySchema = z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']);
export const maintenanceStatusSchema = z.enum(['OPEN', 'IN_PROGRESS', 'BLOCKED', 'COMPLETED', 'CANCELLED']);
export const maintenanceTaskInputSchema = z.object({
  propertyId: propertyIdSchema,
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(5000).nullable(),
  priority: maintenancePrioritySchema,
  status: maintenanceStatusSchema,
  dueDate: nullableDate,
  estimatedCost: nullableMoney,
  actualCost: nullableMoney,
}).strict();

export type MaintenanceTaskInput = z.infer<typeof maintenanceTaskInputSchema>;
