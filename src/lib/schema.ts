import { z } from "zod";

export const TRADES = ["Electrical", "HVAC"] as const;

export const CHANGE_TYPES = [
  "GC / Owner Request",
  "Design Revision",
  "Concealed Condition",
  "Code Requirement",
  "Other Trade Conflict",
] as const;

export const URGENCIES = ["Low", "Medium", "High", "Critical"] as const;

/** Longest accepted value for each free-text field. The form reads these too. */
export const FIELD_LIMITS = {
  companyName: 120,
  projectName: 160,
  submittedBy: 120,
  description: 2_000,
  laborImpact: 1_000,
  materialImpact: 1_000,
  scheduleImpact: 1_000,
  requestedNextStep: 500,
  pmEmail: 254,
} as const;

const text = (field: keyof typeof FIELD_LIMITS, required: string, min = 1) =>
  z
    .string()
    .min(min, required)
    .max(FIELD_LIMITS[field], `Keep this to ${FIELD_LIMITS[field].toLocaleString("en-US")} characters`);

export const fieldReportSchema = z.object({
  companyName: text("companyName", "Company name is required"),
  projectName: text("projectName", "Project name is required"),
  submittedBy: text("submittedBy", "Submitted by is required"),
  trade: z.enum(TRADES),
  changeType: z.enum(CHANGE_TYPES),
  description: text("description", "Describe the changed condition in at least 10 characters", 10),
  laborImpact: text("laborImpact", "Labor impact is required"),
  materialImpact: text("materialImpact", "Material impact is required"),
  scheduleImpact: text("scheduleImpact", "Schedule impact is required"),
  urgency: z.enum(URGENCIES),
  requestedNextStep: text("requestedNextStep", "Requested next step is required"),
  pmEmail: z
    .email("Enter a valid email for the project manager")
    .max(FIELD_LIMITS.pmEmail, "Enter a valid email for the project manager"),
});

export type FieldReport = z.infer<typeof fieldReportSchema>;

export const changeRequestPackageSchema = z.object({
  title: z.string().min(1),
  executiveSummary: z.string().min(1),
  existingCondition: z.string().min(1),
  requestedChange: z.string().min(1),
  laborImpact: z.string().min(1),
  materialImpact: z.string().min(1),
  scheduleImpact: z.string().min(1),
  recommendedNextStep: z.string().min(1),
  customerFacingRequest: z.string().min(1),
  emailDraft: z.string().min(1),
});

export type ChangeRequestPackage = z.infer<typeof changeRequestPackageSchema>;

export type GenerateResponse = {
  source: "groq" | "sample";
  pkg: ChangeRequestPackage;
  /** The visitor was over the live limit, so the sample answered. */
  limited: boolean;
};
