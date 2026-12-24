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


export const maintenancePrioritySchema = z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']);
export const maintenanceStatusSchema = z.enum(['OPEN', 'IN_PROGRESS', 'BLOCKED', 'COMPLETED', 'CANCELLED']);
const maintenanceRecurrenceSchema = z.discriminatedUnion('unit', [
  z.object({ unit: z.literal('WEEKS'), every: z.number().int().min(1).max(520) }).strict(),
  z.object({ unit: z.literal('MONTH'), every: z.number().int().min(1).max(120) }).strict(),
]);

export const maintenanceTaskInputSchema = z.object({
  propertyId: propertyIdSchema,
  assetId: propertyIdSchema.nullable().optional(),
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(5000).nullable(),
  priority: maintenancePrioritySchema,
  status: maintenanceStatusSchema,
  dueDate: nullableDate,
  estimatedCost: nullableMoney,
  actualCost: nullableMoney,
  recurrence: maintenanceRecurrenceSchema.nullable().optional(),
  completionNotes: z.string().trim().max(5000).nullable().optional(),
}).strict().refine(data => !data.recurrence || data.dueDate !== null, {
  path: ['dueDate'], message: 'Enter a due date for a repeating task.',
});

export type MaintenanceTaskInput = z.infer<typeof maintenanceTaskInputSchema>;
export const maintenanceStatusInputSchema = z.object({ status: maintenanceStatusSchema }).strict();
export type MaintenanceStatusInput = z.infer<typeof maintenanceStatusInputSchema>;


const propertyAssetFields = z.object({
  name: z.string().trim().min(1).max(120),
  assetType: z.string().trim().min(1).max(80),
  installedOn: nullableDate,
  warrantyExpiresOn: nullableDate,
  usefulLifeYears: z.number().int().min(1).max(200).nullable(),
}).strict();

export const createPropertyAssetSchema = propertyAssetFields.refine(
  asset => !asset.installedOn || !asset.warrantyExpiresOn || asset.warrantyExpiresOn >= asset.installedOn,
  { path:['warrantyExpiresOn'], message:'Warranty expiration must be on or after installation.' }
);

export const updatePropertyAssetSchema = propertyAssetFields.extend({
  assetId: propertyIdSchema,
  isArchived: z.boolean(),
}).refine(
  asset => !asset.installedOn || !asset.warrantyExpiresOn || asset.warrantyExpiresOn >= asset.installedOn,
  { path:['warrantyExpiresOn'], message:'Warranty expiration must be on or after installation.' }
);

export type PropertyAssetInput = z.infer<typeof createPropertyAssetSchema>;
export type PropertyAssetUpdate = z.infer<typeof updatePropertyAssetSchema>;


const identityProvider = z.enum(['aad','google']);
const identitySubject = z.string().trim().min(4).max(250).regex(/^[^\s<>&]+$/);
const identityBase = z.object({
  provider:identityProvider, subject:identitySubject,
  displayName:z.string().trim().min(2).max(150),
});
export const memberAccessInput = identityBase.extend({
  role:z.enum(['OWNER','EDITOR','VIEWER']),
  accessMode:z.enum(['ALL','SELECTED']),
  propertyIds:z.array(propertyIdSchema).max(100),
}).strict().superRefine((value,ctx)=>{
  if(value.provider==='aad' && !z.guid().safeParse(value.subject).success)
    ctx.addIssue({code:'custom',path:['subject'],message:'Entra subject must be a GUID.'});
  if(value.role==='OWNER' && value.accessMode!=='ALL')
    ctx.addIssue({code:'custom',path:['accessMode'],message:'Owners must access all properties.'});
  if(value.accessMode==='ALL' && value.propertyIds.length)
    ctx.addIssue({code:'custom',path:['propertyIds'],message:'Only selected access uses property IDs.'});
});
export const createWorkspaceInput = identityBase.extend({
  name:z.string().trim().min(2).max(120),
}).strict().superRefine((value,ctx)=>{
  if(value.provider==='aad' && !z.guid().safeParse(value.subject).success)
    ctx.addIssue({code:'custom',path:['subject'],message:'Entra subject must be a GUID.'});
});
